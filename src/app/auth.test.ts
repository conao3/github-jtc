import { expect, spyOn, test } from "bun:test";
import { gql } from "@apollo/client";

import { githubApolloClient, setGitHubAccessToken } from "./apollo.ts";
import { loadAuthSession, normalizeRedirectTo } from "./auth.tsx";

test.each(["/", "/profile?a=1#b", "/repositories/a/b?path=c%5Cd", "/issues?next=//x"])(
  "keep the in-app path %p",
  (value) => {
    expect(normalizeRedirectTo(value)).toBe(value);
  },
);

test.each([null, undefined, "", "profile", "https://evil.example", "//evil.example"])(
  "replace %p with the dashboard",
  (value) => {
    expect(normalizeRedirectTo(value)).toBe("/");
  },
);

test.each(["/\\evil.example", "/\t/evil.example", "/\n\\evil.example"])(
  "replace %p, which URL parsing resolves to another origin",
  (value) => {
    expect(normalizeRedirectTo(value)).toBe("/");
  },
);

function mockFetch(respond: () => Promise<Response>) {
  return spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: fetch.preconnect }),
  );
}

test("a mutation that fails with 503 is attempted once", async () => {
  const request = mockFetch(async () => new Response(null, { status: 503 }));
  try {
    const result = await githubApolloClient
      .mutate({
        mutation: gql`
          mutation Save {
            save
          }
        `,
      })
      .catch((error: unknown) => error);
    expect(result).toMatchObject({ statusCode: 503 });
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
  }
});

test.each([
  { status: 0, attempts: 2, clear: false },
  { status: 503, attempts: 2, clear: false },
  { status: 429, attempts: 2, clear: false },
  { status: 403, rateLimited: true, attempts: 1, clear: false },
  { status: 401, attempts: 1, clear: true },
  { status: 403, attempts: 1, clear: true },
  { status: 200, attempts: 1, clear: true },
])("viewer failure %p", async ({ status, rateLimited, attempts, clear }) => {
  const key = "github-jtc.auth-session";
  const session = { provider: "github", accessToken: "test", user: { login: "octocat" } };
  const storage = new Map([[key, JSON.stringify(session)]]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: {
        getItem: (name: string) => storage.get(name) ?? null,
        removeItem: (name: string) => storage.delete(name),
      },
    },
  });
  const request = mockFetch(async () => {
    if (status === 0) throw new TypeError("offline");
    if (status === 200) return Response.json({ errors: [{ message: "Bad credentials" }] });
    return new Response(null, { status, headers: rateLimited ? { "retry-after": "60" } : {} });
  });
  try {
    expect(JSON.stringify(await loadAuthSession())).toBe(JSON.stringify(clear ? null : session));
    expect(storage.get(key)).toBe(clear ? undefined : JSON.stringify(session));
    expect(request).toHaveBeenCalledTimes(attempts);
  } finally {
    request.mockRestore();
    setGitHubAccessToken(undefined);
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
