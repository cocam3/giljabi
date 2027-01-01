import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// 개발 서버(next dev -H 0.0.0.0)를 같은 와이파이·핫스폿의 휴대폰에서 열 때 Next 가 개발 자원 요청을 막지 않도록,
// 이 컴퓨터의 LAN IPv4 주소만 허용한다. 와일드카드(192.168.*.*)는 192.168.evil.com 같은 도메인에도 맞아서 쓰지 않는다.
// 개발 서버에서만 쓰이고 배포에는 영향이 없다. 주소가 바뀌면 개발 서버를 다시 켠다.
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((net) => net.family === "IPv4" && !net.internal)
  .map((net) => net.address);

// 다른 사이트가 길잡이를 자기 화면 안에 끼워 넣어 엉뚱한 버튼을 누르게 하는 것을 막는 등 기본 보안 헤더.
// 스크립트·스타일 출처는 제한하지 않는다. Next가 넣는 인라인 스크립트까지 막혀 화면이 깨질 수 있다.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  /* config options here */
  // loadRules의 임의 경로 읽기는 추적하지 않으므로, 모든 서버 라우트에 실제 규칙 CSV만 포함한다.
  outputFileTracingIncludes: {
    "/*": ["./data/rules/*.csv"],
  },
  poweredByHeader: false,
  headers: () => [{ source: "/:path*", headers: securityHeaders }],
  allowedDevOrigins: lanAddresses,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
