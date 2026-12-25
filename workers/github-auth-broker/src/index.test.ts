import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import worker from "./index.ts";

const ORIGIN = "https://conao3.github.io";
const env = { GITHUB_APP_CLIENT_ID: "id", GITHUB_APP_CLIENT_SECRET: "secret", ALLOWED_ORIGINS: ORIGIN };
const validBody = { code: "code", redirectUri: `${ORIGIN}/login/callback`, codeVerifier: "verifier" };
const originalFetch = globalThis.fetch;
let upstreamBodies: string[] = [];
let upstreamResponse: () => Response;

beforeEach(() => {
  upstreamBodies = [];
  upstreamResponse = () => Response.json({ access_token: "token", expires_in: 28_800 });
  globalThis.fetch = Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(input, init);
      expect(request.url).toBe("https://github.com/login/oauth/access_token");
      upstreamBodies.push(await request.text());
      return upstreamResponse();
    },
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function send(
  init: RequestInit = {},
  origin = ORIGIN,
  path = "/api/auth/github/exchange",
): Promise<Response> {
  return worker.fetch(
    new Request(`https://broker.example${path}`, { method: "POST", ...init, headers: { Origin: origin } }),
    env,
  );
}

describe("routing and CORS", () => {
  test("rejects unknown paths, origins and methods", async () => {
    expect((await send({}, ORIGIN, "/")).status).toBe(404);
    expect((await send({}, "https://evil.example")).status).toBe(403);
    expect((await send({ method: "OPTIONS" }, "https://evil.example")).status).toBe(403);
    expect((await send({ method: "GET" })).status).toBe(405);
    expect(upstreamBodies).toEqual([]);
  });

  test("answers preflight for an allowed origin", async () => {
    const response = await send({ method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });
});

describe("exchange", () => {
  test("forwards the code and returns the token", async () => {
    const response = await send({ body: JSON.stringify(validBody) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ accessToken: "token", expiresIn: 28_800 });
    expect(Object.fromEntries(new URLSearchParams(upstreamBodies[0]))).toEqual({
      client_id: "id",
      client_secret: "secret",
      code: "code",
      redirect_uri: validBody.redirectUri,
      code_verifier: "verifier",
    });
  });

  test.each([
    ["{", "Request body must be valid JSON."],
    ["null", "Request body must be a JSON object."],
    ["[]", "Request body must be a JSON object."],
    ['"code"', "Request body must be a JSON object."],
    [JSON.stringify({ ...validBody, code: 123 }), "`code` is required."],
    [JSON.stringify({ ...validBody, code: null }), "`code` is required."],
    [JSON.stringify({ ...validBody, redirectUri: {} }), "`redirectUri` is required."],
    [JSON.stringify({ ...validBody, codeVerifier: ["v"] }), "`codeVerifier` is required."],
  ])("rejects the body %s without contacting GitHub", async (body, message) => {
    const response = await send({ body });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message });
    expect(upstreamBodies).toEqual([]);
  });

  test("relays a GitHub error", async () => {
    upstreamResponse = () =>
      Response.json({ error: "bad_verification_code", error_description: "The code is incorrect." });
    const response = await send({ body: JSON.stringify(validBody) });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "bad_verification_code",
      message: "The code is incorrect.",
    });
  });

  test.each([
    ["an HTML error page", () => new Response("<html>", { status: 502 })],
    ["a null payload", () => new Response("null")],
    ["a null token", () => Response.json({ access_token: null })],
  ])("reports a failed exchange for %s", async (_name, respond) => {
    upstreamResponse = respond;
    const response = await send({ body: JSON.stringify(validBody) });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ message: "GitHub token exchange failed." });
  });
});
