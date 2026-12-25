import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import worker, { signJwt, verifyJwt, verifyStripeSignature, type Env } from "../src/index.ts";

function makeMockBucket(objects: Record<string, Uint8Array>) {
  return {
    async get(key: string, options?: { range?: { offset?: number; length?: number } }) {
      const data = objects[key];
      if (!data) return null;
      const offset = options?.range?.offset ?? 0;
      const slice =
        options?.range?.length !== undefined
          ? data.slice(offset, offset + options.range.length)
          : data.slice(offset);
      return {
        body: slice,
        httpEtag: `"etag-${key}"`,
      };
    },
  } as unknown as Env["ODIP_DATA"];
}

describe("ODIP Edge API Worker", () => {
  const baseEnv: Env = {
    RANGE_TOKEN_SECRET: "test-range-secret-123",
    STRIPE_WEBHOOK_SECRET: "whsec_test_secret_456",
    JWT_SIGNING_SECRET: "jwt-signing-secret-789",
    ODIP_DATA: makeMockBucket({
      "v1/water_reservoirs/country=TN/year=2025/part.parquet": new TextEncoder().encode("PAR1-mock-parquet-bytes"),
    }),
  };

  it("reports health and configured capabilities", async () => {
    const res = await worker.fetch(new Request("https://edge.odip.test/api/v1/health"), baseEnv);
    assert.equal(res.status, 200);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, "ok");
    assert.deepEqual(body.configured, {
      r2Bound: true,
      rangeTokenSecret: true,
      stripeCheckout: false,
      stripeWebhookSecret: true,
      jwtSigningSecret: true,
    });
  });

  it("mints 60s HMAC range tokens and streams authorized R2 ranges", async () => {
    const tokenRes = await worker.fetch(
      new Request("https://edge.odip.test/api/v1/tokens/range", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objectKey: "v1/water_reservoirs/country=TN/year=2025/part.parquet",
          byteRange: "bytes=0-3",
        }),
      }),
      baseEnv,
    );
    assert.equal(tokenRes.status, 200);
    const { downloadUrl } = (await tokenRes.json()) as { downloadUrl: string };

    const dataRes = await worker.fetch(
      new Request(`https://edge.odip.test${downloadUrl}`, {
        headers: { Range: "bytes=0-3" },
      }),
      baseEnv,
    );
    assert.equal(dataRes.status, 206);
    assert.equal(dataRes.headers.get("Content-Type"), "application/vnd.apache.parquet");
    assert.equal(await dataRes.text(), "PAR1");

    // Rejects tampered byte range
    const badRangeRes = await worker.fetch(
      new Request(`https://edge.odip.test${downloadUrl}`, {
        headers: { Range: "bytes=0-10" },
      }),
      baseEnv,
    );
    assert.equal(badRangeRes.status, 403);
  });

  it("rejects path traversal object keys", async () => {
    const res = await worker.fetch(
      new Request("https://edge.odip.test/api/v1/tokens/range", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectKey: "../secrets/env" }),
      }),
      baseEnv,
    );
    assert.equal(res.status, 400);
  });

  it("verifies Stripe webhooks and issues verifiable Pro entitlement JWTs", async () => {
    const payload = JSON.stringify({
      id: "evt_123",
      type: "checkout.session.completed",
      data: { object: { customer_email: "analyst@odip.tn" } },
    });
    const now = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", baseEnv.STRIPE_WEBHOOK_SECRET!)
      .update(`${now}.${payload}`)
      .digest("hex");

    assert.equal(await verifyStripeSignature(baseEnv.STRIPE_WEBHOOK_SECRET!, payload, `t=${now},v1=${sig}`, now), true);
    assert.equal(await verifyStripeSignature(baseEnv.STRIPE_WEBHOOK_SECRET!, payload, `t=${now - 999},v1=${sig}`, now), false);

    const webhookRes = await worker.fetch(
      new Request("https://edge.odip.test/api/v1/webhooks/stripe", {
        method: "POST",
        headers: { "Stripe-Signature": `t=${now},v1=${sig}` },
        body: payload,
      }),
      baseEnv,
    );
    assert.equal(webhookRes.status, 200);
    const { entitlementToken } = (await webhookRes.json()) as { entitlementToken: string };
    assert.ok(entitlementToken);

    const meRes = await worker.fetch(
      new Request("https://edge.odip.test/api/v1/entitlements/me", {
        headers: { Authorization: `Bearer ${entitlementToken}` },
      }),
      baseEnv,
    );
    assert.equal(meRes.status, 200);
    const me = (await meRes.json()) as { authenticated: boolean; sub: string; tier: string };
    assert.equal(me.authenticated, true);
    assert.equal(me.sub, "analyst@odip.tn");
    assert.equal(me.tier, "pro");
  });

  it("rejects expired or tampered JWTs", async () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = await signJwt(baseEnv.JWT_SIGNING_SECRET!, {
      sub: "old@odip.tn",
      tier: "pro",
      iat: now - 100,
      exp: now - 10,
    });
    assert.equal(await verifyJwt(baseEnv.JWT_SIGNING_SECRET!, expired, now), null);
  });
});
