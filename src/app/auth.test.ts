import { expect, test } from "bun:test";

import { normalizeRedirectTo } from "./auth.tsx";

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
