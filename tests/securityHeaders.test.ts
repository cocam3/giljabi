import { expect, test } from "vitest";
import nextConfig from "@/next.config";

test("모든 주소에 기본 보안 헤더를 붙이고 서버 종류는 알리지 않는다", async () => {
  expect(nextConfig.poweredByHeader).toBe(false);
  const rules = await nextConfig.headers?.();
  expect(rules?.map((rule) => rule.source)).toEqual(["/:path*"]);
  const headers = Object.fromEntries(rules?.[0].headers.map(({ key, value }) => [key, value]) ?? []);
  expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  expect(headers).toMatchObject({
    "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
  });
});
