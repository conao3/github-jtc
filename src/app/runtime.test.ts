import { afterEach, expect, test } from "bun:test";

import { getGitHubGraphqlUrl, getPublicBasePath } from "./runtime.ts";

afterEach(() => {
  delete process.env["VITE_GITHUB_GRAPHQL_URL"];
  delete process.env["VITE_PUBLIC_BASE_PATH"];
});

test.each([
  ["", "https://api.github.com/graphql"],
  ["  ", "https://api.github.com/graphql"],
  ["https://ghe.example/api/graphql", "https://ghe.example/api/graphql"],
])("GraphQL URL for %p", (value, expected) => {
  process.env["VITE_GITHUB_GRAPHQL_URL"] = value;
  expect(getGitHubGraphqlUrl()).toBe(expected);
});

test.each([
  ["", "/"],
  ["./", "/"],
  ["github-jtc", "/github-jtc/"],
  ["/github-jtc/", "/github-jtc/"],
])("base path for %p", (value, expected) => {
  process.env["VITE_PUBLIC_BASE_PATH"] = value;
  expect(getPublicBasePath()).toBe(expected);
});
