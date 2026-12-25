import { afterEach, describe, expect, test } from "bun:test";

import {
  createRepositoryPath,
  createRepositoryScopedNumberRouteId,
  describeGitHubError,
  fetchGitHubCommitDiff,
  fetchGitHubPullRequestDiffFiles,
  formatGitHubByteSize,
  formatJapaneseEraDate,
  parseRepositoryRouteId,
  parseRepositoryScopedNumberRouteId,
} from "./github.ts";

const originalFetch = globalThis.fetch;
const pullRequest = { owner: "conao3", name: "github-jtc", number: 7 };

function stubFetch(respond: (url: URL, headers: Headers) => Response): URL[] {
  const requests: URL[] = [];
  globalThis.fetch = Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      requests.push(url);
      return respond(url, new Headers(init?.headers));
    },
    { preconnect: originalFetch.preconnect },
  );
  return requests;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env["VITE_GITHUB_REST_URL"];
});

describe("REST errors", () => {
  const jsonInit = {
    status: 502,
    statusText: "Bad Gateway",
    headers: { "content-type": "application/json" },
  };

  test.each([
    ["the API message", '{"message":"Not Found"}', "Not Found"],
    ["the body when JSON has no message", '{"errors":[]}', '{"errors":[]}'],
    ["the body when JSON is null", "null", "null"],
    ["the body when JSON is malformed", "<html>", "<html>"],
    ["the status when the body is empty", "", "502 Bad Gateway"],
  ])("report %s", async (_name, body, message) => {
    stubFetch(() => new Response(body, jsonInit));
    const error = await fetchGitHubPullRequestDiffFiles("token", pullRequest).catch(
      (reason: unknown) => reason,
    );
    expect(error).toEqual(new Error(message));
  });
});

describe("REST requests", () => {
  test("collect every page with the bearer token", async () => {
    const requests = stubFetch((url, headers) => {
      expect(headers.get("Authorization")).toBe("Bearer token");
      const count = url.searchParams.get("page") === "1" ? 100 : 3;
      return Response.json(Array.from({ length: count }, (_, index) => ({ filename: `${index}` })));
    });
    expect(await fetchGitHubPullRequestDiffFiles("token", pullRequest)).toHaveLength(103);
    expect(requests.map((url) => url.pathname + url.search)).toEqual([
      "/repos/conao3/github-jtc/pulls/7/files?per_page=100&page=1",
      "/repos/conao3/github-jtc/pulls/7/files?per_page=100&page=2",
    ]);
  });

  test("encode the commit ref", async () => {
    const requests = stubFetch(() => Response.json({ sha: "abc", files: [] }));
    expect(await fetchGitHubCommitDiff("token", { owner: "o", name: "n", ref: "a/b" })).toMatchObject({
      sha: "abc",
      files: [],
    });
    expect(requests[0]?.pathname).toBe("/repos/o/n/commits/a%2Fb");
  });

  test.each([
    ["", "https://api.github.com/repos/conao3/github-jtc/pulls/7/files"],
    ["https://ghe.example/api/v3", "https://ghe.example/api/v3/repos/conao3/github-jtc/pulls/7/files"],
    ["https://ghe.example/api/v3/", "https://ghe.example/api/v3/repos/conao3/github-jtc/pulls/7/files"],
  ])("resolve the base URL %p", async (base, expected) => {
    process.env["VITE_GITHUB_REST_URL"] = base;
    const requests = stubFetch(() => Response.json([]));
    await fetchGitHubPullRequestDiffFiles("token", pullRequest);
    expect(`${requests[0]?.origin}${requests[0]?.pathname}`).toBe(expected);
  });
});

describe("route ids", () => {
  test("round-trip", () => {
    expect(parseRepositoryRouteId(createRepositoryPath("conao3/github-jtc"))).toEqual({
      owner: "conao3",
      name: "github-jtc",
    });
    expect(parseRepositoryScopedNumberRouteId(createRepositoryScopedNumberRouteId(pullRequest))).toEqual(
      pullRequest,
    );
  });

  test.each([undefined, "", "owner", "/name", "%/name", "owner/%E0%A4%A"])("reject repository %p", (id) => {
    expect(parseRepositoryRouteId(id)).toBeNull();
  });

  test.each(["o/n", "o/n/0", "o/n/-1", "o/n/1.5", "o/n/0x10", "o/n/1e3", "o/n/%", "%/n/1"])(
    "reject numbered item %p",
    (id) => {
      expect(parseRepositoryScopedNumberRouteId(id)).toBeNull();
    },
  );
});

describe("formatting", () => {
  test.each([
    [new Date(2019, 4, 1), "R1/05/01"],
    [new Date(2019, 3, 30), "H31/04/30"],
    [new Date(1989, 0, 8), "H1/01/08"],
    [new Date(1989, 0, 7), "S64/01/07"],
    [new Date(1926, 11, 24), "1926/12/24"],
    ["invalid", "－"],
    [null, "－"],
  ])("era date %p", (value, expected) => {
    expect(formatJapaneseEraDate(value)).toBe(expected);
  });

  test("byte sizes", () => {
    expect([1023, 1024, 1024 * 1024].map(formatGitHubByteSize)).toEqual(["1023 B", "1.0 KB", "1.0 MB"]);
  });

  test.each([
    ["API rate limit exceeded", "rate_limited"],
    ["Resource not accessible by integration", "permission_denied"],
    ["Not Found", "not_found"],
    ["Failed to fetch", "network"],
    ["other", "unknown"],
  ] as const)("error %p", (message, kind) => {
    expect(describeGitHubError(new Error(message), "title").kind).toBe(kind);
  });
});
