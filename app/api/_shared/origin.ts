// 브라우저가 다른 사이트에서 보낸 쓰기 요청인지 확인한다. Origin이 없는 curl 등은 해당하지 않는다.
export function isCrossOriginWrite(request: Request): boolean {
  if (!["PUT", "POST", "DELETE"].includes(request.method)) return false;
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  // 숨긴 출처("null")처럼 주소가 아닌 값은 다른 사이트로 본다.
  if (!URL.canParse(origin)) return true;
  // next dev -H 0.0.0.0 에서는 request.url이 http://0.0.0.0 이라 실제로 연 주소인 Host와 비교한다.
  return new URL(origin).host !== (request.headers.get("host") ?? new URL(request.url).host);
}
