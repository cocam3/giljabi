// 브라우저가 다른 사이트에서 보낸 쓰기 요청인지 확인한다. Origin이 없는 curl 등은 해당하지 않는다.
export function isCrossOriginWrite(request: Request): boolean {
  if (!["PUT", "POST", "DELETE"].includes(request.method)) return false;
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
}
