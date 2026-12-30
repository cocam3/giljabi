import { expect, test } from "vitest";
import { isCrossOriginWrite } from "@/app/api/_shared/origin";

const request = (url: string, headers: Record<string, string>, method = "POST") => new Request(url, { method, headers });

test.each([
  ["http://0.0.0.0:3000/api/find", "localhost:3000", "http://localhost:3000"],
  ["http://0.0.0.0:3000/api/find", "192.168.0.7:3000", "http://192.168.0.7:3000"],
  ["http://localhost:3000/api/find", "127.0.0.1:3000", "http://127.0.0.1:3000"],
  ["https://giljabi.example/api/find", "giljabi.example", "https://giljabi.example"],
])("%s 를 %s 로 열면 같은 사이트다", (url, host, origin) => {
  expect(isCrossOriginWrite(request(url, { host, origin }))).toBe(false);
});

test.each(["https://evil.example", "https://giljabi.example.evil.example", "https://giljabi.example:8443", "null"])("%s 에서 온 쓰기는 다른 사이트다", (origin) => {
  const headers = { host: "giljabi.example", origin };
  for (const method of ["POST", "PUT", "DELETE"]) expect(isCrossOriginWrite(request("https://giljabi.example/api/me", headers, method))).toBe(true);
  expect(isCrossOriginWrite(request("https://giljabi.example/api/me", headers, "GET"))).toBe(false);
});

test("Origin이 없으면 막지 않고, Host가 없으면 요청 주소와 비교한다", () => {
  expect(isCrossOriginWrite(request("https://giljabi.example/api/me", { host: "giljabi.example" }))).toBe(false);
  expect(isCrossOriginWrite(request("https://giljabi.example/api/me", { origin: "https://giljabi.example" }))).toBe(false);
  expect(isCrossOriginWrite(request("https://giljabi.example/api/me", { origin: "https://evil.example" }))).toBe(true);
});
