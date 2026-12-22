import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// 개발 서버(next dev -H 0.0.0.0)를 같은 와이파이·핫스폿의 휴대폰에서 열 때 Next 가 개발 자원 요청을 막지 않도록,
// 이 컴퓨터의 LAN IPv4 주소만 허용한다. 와일드카드(192.168.*.*)는 192.168.evil.com 같은 도메인에도 맞아서 쓰지 않는다.
// 개발 서버에서만 쓰이고 배포에는 영향이 없다. 주소가 바뀌면 개발 서버를 다시 켠다.
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((net) => net.family === "IPv4" && !net.internal)
  .map((net) => net.address);

const nextConfig: NextConfig = {
  /* config options here */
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
