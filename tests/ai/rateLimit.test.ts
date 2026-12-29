import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type * as RateLimit from "@/lib/ai/find/rateLimit";

let limit: typeof RateLimit;
const from = (ip?: string) => new Request("https://example.test/api/find", {
  method: "POST", headers: ip ? { "x-forwarded-for": ip } : {},
});
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("VERCEL", "");
  limit = await import("@/lib/ai/find/rateLimit");
});
afterEach(() => vi.unstubAllEnvs());

test("한 주소는 정한 횟수까지만 되고, 막힌 동안에는 남은 초를 알려 준다", () => {
  const start = 1_000_000_000;
  for (let i = 0; i < limit.FIND_LIMIT_PER_CLIENT; i++) expect(limit.takeFindSlot(from("192.0.2.1"), start)).toBeUndefined();
  expect(limit.takeFindSlot(from("192.0.2.1, 198.51.100.9"), start + 60_000)).toBe(540);
  expect(limit.takeFindSlot(from("192.0.2.2"), start + 60_000)).toBeUndefined();
  expect(limit.takeFindSlot(from("192.0.2.1"), start + limit.FIND_WINDOW_MS - 1)).toBe(1);
  expect(limit.takeFindSlot(from("192.0.2.1"), start + limit.FIND_WINDOW_MS)).toBeUndefined();
});

test("주소를 바꿔 가며 불러도 서버 전체 횟수에서 막힌다", () => {
  const start = 1_000_000_000;
  for (let i = 0; i < limit.FIND_LIMIT_TOTAL; i++) expect(limit.takeFindSlot(from(`client-${i}`), start)).toBeUndefined();
  expect(limit.takeFindSlot(from("client-new"), start)).toBe(600);
});

test("주소가 없으면 배포가 아닐 때는 세지 않고 배포에서는 한 묶음으로 센다", () => {
  for (let i = 0; i <= limit.FIND_LIMIT_PER_CLIENT; i++) expect(limit.takeFindSlot(from())).toBeUndefined();
  vi.stubEnv("VERCEL", "1");
  for (let i = 0; i < limit.FIND_LIMIT_PER_CLIENT; i++) expect(limit.takeFindSlot(from())).toBeUndefined();
  expect(limit.takeFindSlot(from())).toBeGreaterThan(0);
});
