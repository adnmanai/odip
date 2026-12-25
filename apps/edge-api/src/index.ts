export interface Env {
  ODIP_DATA?: R2Bucket;
  RANGE_TOKEN_SECRET?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_PRICE_ID?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  JWT_SIGNING_SECRET?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Range, Stripe-Signature",
};

const STRIPE_TOLERANCE_SECONDS = 300;
const RANGE_TOKEN_TTL_SECONDS = 60;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Raw(secret: string, payload: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return new Uint8Array(sig);
}

export async function signHmacSha256(secret: string, payload: string): Promise<string> {
  return bytesToBase64Url(await hmacSha256Raw(secret, payload));
}

export async function verifyStripeSignature(
  secret: string,
  payload: string,
  sigHeader: string | null,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!sigHeader) return false;
  const parts = sigHeader.split(",").map((p) => p.trim());
  let timestamp = "";
  const v1Sigs: string[] = [];
  for (const part of parts) {
    const [k, v] = part.split("=", 2);
    if (k === "t" && v) timestamp = v;
    if (k === "v1" && v) v1Sigs.push(v);
  }
  const tsNum = Number(timestamp);
  if (!timestamp || !Number.isFinite(tsNum) || v1Sigs.length === 0) return false;
  if (Math.abs(nowSeconds - tsNum) > STRIPE_TOLERANCE_SECONDS) return false;

  const expected = bytesToHex(await hmacSha256Raw(secret, `${timestamp}.${payload}`));
  return v1Sigs.some((sig) => timingSafeEqual(sig, expected));
}

export interface EntitlementPayload {
  sub: string;
  tier: "free" | "pro";
  iat: number;
  exp: number;
}

export async function signJwt(secret: string, payload: EntitlementPayload): Promise<string> {
  const enc = new TextEncoder();
  const headerB64 = bytesToBase64Url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payloadB64 = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigB64 = await signHmacSha256(secret, signingInput);
  return `${signingInput}.${sigB64}`;
}

export async function verifyJwt(
  secret: string,
  token: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<EntitlementPayload | null> {
  const segments = token.split(".");
  if (segments.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = segments;
  const expectedSig = await signHmacSha256(secret, `${headerB64}.${payloadB64}`);
  if (!timingSafeEqual(sigB64, expectedSig)) return null;

  try {
    const decoded = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as EntitlementPayload;
    if (!decoded.exp || decoded.exp < nowSeconds) return null;
    if (!decoded.sub || (decoded.tier !== "pro" && decoded.tier !== "free")) return null;
    return decoded;
  } catch {
    return null;
  }
}

function isSafeObjectKey(key: string): boolean {
  if (!key || key.startsWith("/") || key.includes("..") || key.includes("\\")) return false;
  return /^[A-Za-z0-9_./=-]+$/.test(key);
}

function parseByteRange(rangeHeader: string | null): R2Range | undefined {
  if (!rangeHeader) return undefined;
  const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return undefined;
  const start = Number(match[1]);
  if (!match[2]) return { offset: start };
  const end = Number(match[2]);
  if (end < start) return undefined;
  return { offset: start, length: end - start + 1 };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (url.pathname === "/api/v1/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "odip-edge-api",
        timestamp: new Date().toISOString(),
        configured: {
          r2Bound: Boolean(env.ODIP_DATA),
          rangeTokenSecret: Boolean(env.RANGE_TOKEN_SECRET),
          stripeCheckout: Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_ID),
          stripeWebhookSecret: Boolean(env.STRIPE_WEBHOOK_SECRET),
          jwtSigningSecret: Boolean(env.JWT_SIGNING_SECRET),
        },
      });
    }

    if (url.pathname === "/api/v1/tokens/range" && request.method === "POST") {
      if (!env.RANGE_TOKEN_SECRET) {
        return json({ error: "RANGE_TOKEN_SECRET not configured" }, 503);
      }
      const body = (await request.json().catch(() => ({}))) as {
        objectKey?: string;
        byteRange?: string;
      };
      const objectKey = body.objectKey?.replace(/^\/+/, "") ?? "";
      if (!isSafeObjectKey(objectKey)) {
        return json({ error: "Valid objectKey is required" }, 400);
      }
      const byteRange = body.byteRange ?? "bytes=0-";
      const expiresAt = nowSeconds + RANGE_TOKEN_TTL_SECONDS;
      const payload = `${objectKey}|${byteRange}|${expiresAt}`;
      const signature = await signHmacSha256(env.RANGE_TOKEN_SECRET, payload);
      return json({
        objectKey,
        byteRange,
        expiresAt,
        token: signature,
        downloadUrl: `/api/v1/data/${objectKey}?exp=${expiresAt}&token=${signature}`,
      });
    }

    if (url.pathname.startsWith("/api/v1/data/") && request.method === "GET") {
      if (!env.RANGE_TOKEN_SECRET) {
        return json({ error: "RANGE_TOKEN_SECRET not configured" }, 503);
      }
      const objectKey = url.pathname.slice("/api/v1/data/".length);
      if (!isSafeObjectKey(objectKey)) {
        return json({ error: "Invalid objectKey" }, 400);
      }
      const token = url.searchParams.get("token") ?? "";
      const expStr = url.searchParams.get("exp") ?? "";
      const exp = Number(expStr);
      if (!token || !Number.isFinite(exp) || exp < nowSeconds) {
        return json({ error: "Range token missing or expired" }, 401);
      }

      const rangeHeader = request.headers.get("Range") ?? "bytes=0-";
      const expectedSig = await signHmacSha256(
        env.RANGE_TOKEN_SECRET,
        `${objectKey}|${rangeHeader}|${exp}`,
      );
      if (!timingSafeEqual(token, expectedSig)) {
        return json({ error: "Invalid range token signature" }, 403);
      }

      if (!env.ODIP_DATA) {
        return json({ error: "ODIP_DATA R2 bucket not bound" }, 503);
      }

      const r2Range = parseByteRange(request.headers.get("Range"));
      const object = await env.ODIP_DATA.get(objectKey, r2Range ? { range: r2Range } : undefined);
      if (!object) {
        return json({ error: "Object not found", objectKey }, 404);
      }

      const contentType = objectKey.endsWith(".json")
        ? "application/json; charset=utf-8"
        : "application/vnd.apache.parquet";
      const headers = new Headers({
        "Content-Type": contentType,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
        ...CORS_HEADERS,
      });
      if (object.httpEtag) headers.set("ETag", object.httpEtag);

      return new Response(object.body, {
        status: r2Range ? 206 : 200,
        headers,
      });
    }

    if (url.pathname === "/api/v1/billing/checkout" && request.method === "POST") {
      if (!env.STRIPE_SECRET_KEY || !env.STRIPE_PRICE_ID) {
        return json(
          {
            error: "Billing checkout not yet connected to Stripe",
            requiredSecrets: ["STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET"],
          },
          503,
        );
      }
      const body = (await request.json().catch(() => ({}))) as {
        successUrl?: string;
        cancelUrl?: string;
        customerEmail?: string;
      };
      const form = new URLSearchParams({
        mode: "subscription",
        "line_items[0][price]": env.STRIPE_PRICE_ID,
        "line_items[0][quantity]": "1",
        success_url: body.successUrl ?? "https://adnmanai.github.io/odip/?checkout=success",
        cancel_url: body.cancelUrl ?? "https://adnmanai.github.io/odip/?checkout=cancel",
      });
      if (body.customerEmail) form.set("customer_email", body.customerEmail);

      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });
      const stripeJson = (await stripeRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!stripeRes.ok) {
        return json({ error: "Stripe checkout creation failed", detail: stripeJson }, 502);
      }
      return json({ id: stripeJson.id, url: stripeJson.url });
    }

    if (url.pathname === "/api/v1/webhooks/stripe" && request.method === "POST") {
      if (!env.STRIPE_WEBHOOK_SECRET) {
        return json({ error: "STRIPE_WEBHOOK_SECRET not configured" }, 503);
      }
      const rawBody = await request.text();
      const valid = await verifyStripeSignature(
        env.STRIPE_WEBHOOK_SECRET,
        rawBody,
        request.headers.get("Stripe-Signature"),
        nowSeconds,
      );
      if (!valid) {
        return json({ error: "Invalid Stripe webhook signature" }, 400);
      }

      const event = JSON.parse(rawBody) as {
        id?: string;
        type?: string;
        data?: { object?: { customer_email?: string; customer?: string; status?: string } };
      };
      const obj = event.data?.object ?? {};
      const subject = obj.customer_email || obj.customer || event.id || "anonymous";

      if (
        (event.type === "checkout.session.completed" ||
          (event.type === "customer.subscription.updated" && obj.status === "active")) &&
        env.JWT_SIGNING_SECRET
      ) {
        const jwt = await signJwt(env.JWT_SIGNING_SECRET, {
          sub: subject,
          tier: "pro",
          iat: nowSeconds,
          exp: nowSeconds + 30 * 24 * 3600,
        });
        return json({ received: true, eventType: event.type, entitlementToken: jwt });
      }

      return json({ received: true, eventType: event.type ?? "unknown" });
    }

    if (url.pathname === "/api/v1/entitlements/me" && request.method === "GET") {
      const auth = request.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) {
        return json({ authenticated: false, tier: "free" });
      }
      if (!env.JWT_SIGNING_SECRET) {
        return json({ error: "JWT_SIGNING_SECRET not configured" }, 503);
      }
      const payload = await verifyJwt(env.JWT_SIGNING_SECRET, auth.slice(7).trim(), nowSeconds);
      if (!payload) {
        return json({ authenticated: false, error: "Invalid or expired entitlement token" }, 401);
      }
      return json({ authenticated: true, sub: payload.sub, tier: payload.tier, exp: payload.exp });
    }

    return json({ error: "Not Found", path: url.pathname }, 404);
  },
};
