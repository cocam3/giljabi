import { describe, expect, it } from "vitest";
import { parseProfileReturnPath } from "@/lib/roadmap/profileForm";

describe("parseProfileReturnPath", () => {
  it.each(["/plan/FAKE-roadmap_123", "/plan/FAKE-roadmap_123/check"])("accepts %s", (value) => {
    expect(parseProfileReturnPath(value)).toBe(value);
  });

  it.each([
    null,
    undefined,
    "",
    "https://example.com/plan/FAKE-1",
    "//example.com/plan/FAKE-1",
    "/plan/FAKE-1\\check",
    "/plan/FAKE-1\n",
    "/plan/FAKE-1/check\r\n",
    "/plan/FAKE-1\t",
    "/plan/FAKE-1\u0000",
    "/plan/FAKE-1\u007f",
    "/me",
    "/plan",
    "/plan/",
    "/plan/FAKE-1/",
    "/plan/FAKE-1/check/extra",
    "/plan/FAKE-1?tab=check",
    "/plan/FAKE-1#check",
    "/plan/../check",
    "/plan/가짜",
    " /plan/FAKE-1",
    "/plan/FAKE-1 ",
    "/plan/FAKE%2F1",
    "%2Fplan%2FFAKE-1",
  ])("rejects %j", (value) => {
    expect(parseProfileReturnPath(value)).toBeNull();
  });
});
