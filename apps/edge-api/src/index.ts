export interface Env {
  RANGE_TOKEN_SECRET?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  JWT_SIGNING_SECRET?: string;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

async function signHmacSha256(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/v1/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "odip-edge-api",
        timestamp: new Date().toISOString(),
        configured: {
          rangeTokenSecret: Boolean(env.RANGE_TOKEN_SECRET),
          stripeWebhookSecret: Boolean(env.STRIPE_WEBHOOK_SECRET),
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
      if (!body.objectKey) {
        return json({ error: "objectKey is required" }, 400);
      }
      const expiresAt = Math.floor(Date.now() / 1000) + 60;
      const payload = `${body.objectKey}|${body.byteRange ?? "bytes=0-"}|${expiresAt}`;
      const signature = await signHmacSha256(env.RANGE_TOKEN_SECRET, payload);
      return json({ objectKey: body.objectKey, expiresAt, token: signature });
    }

    if (url.pathname === "/api/v1/billing/checkout" && request.method === "POST") {
      return json(
        {
          error: "Billing checkout not yet connected to Stripe",
          requiredSecrets: ["STRIPE_WEBHOOK_SECRET", "STRIPE_SECRET_KEY"],
        },
        501,
      );
    }

    return json({ error: "Not Found", path: url.pathname }, 404);
  },
};
