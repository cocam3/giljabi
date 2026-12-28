// 찾다(AI) 호출 횟수 제한. 접속 주소(IP)는 서버 메모리에서만 최대 10분 쓰고 저장·기록하지 않는다.
// 서버가 여러 대 뜨면 서버마다 따로 센다. 전체 요금은 Gemini 지출 한도로 한 번 더 막는다.
export const FIND_WINDOW_MS = 10 * 60_000;
// 학교 와이파이는 여러 학생이 같은 주소로 보일 수 있어 한 사람 기준보다 넉넉하게 둔다.
export const FIND_LIMIT_PER_CLIENT = 30;
export const FIND_LIMIT_TOTAL = 150;

let windowStart = 0;
let total = 0;
const counts = new Map<string, number>();

// Vercel이 접속한 주소로 덮어쓰는 헤더다. 로컬 실행과 평가 스크립트에는 없으므로 세지 않는다.
function clientKey(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded || (process.env.VERCEL ? "unknown" : undefined);
}

/** 호출해도 되면 한 번 세고 undefined, 막아야 하면 다시 해도 되는 때까지 남은 초를 돌려준다. */
export function takeFindSlot(request: Request, now = Date.now()): number | undefined {
  const key = clientKey(request);
  if (key === undefined) return undefined;
  if (now - windowStart >= FIND_WINDOW_MS) {
    windowStart = now;
    total = 0;
    counts.clear();
  }
  const used = counts.get(key) ?? 0;
  if (used >= FIND_LIMIT_PER_CLIENT || total >= FIND_LIMIT_TOTAL) {
    return Math.max(1, Math.ceil((windowStart + FIND_WINDOW_MS - now) / 1000));
  }
  counts.set(key, used + 1);
  total++;
  return undefined;
}
