// 서버 전용 가짜 AI. 응답은 호출한 API에서 실제 AI와 똑같이 검증한다.
import type { Candidates } from "./candidates";
import { isDevFallbackAllowed } from "./devFallback";
import type { RedactedInput } from "./prompt";
import { FindError, type AiFindOutput } from "./schemas";

export function generateDevStructured(candidates: Candidates, source: RedactedInput) {
  if (!isDevFallbackAllowed()) {
    throw new FindError(503, "not_configured", "AI 기능이 아직 설정되지 않았어요");
  }
  const firstSentence = source.jobPosting.match(/^[\s\S]*?(?:[.!?。](?:\s|$)|\n|$)/u)?.[0].trim() ?? "";
  const original = source.jobTitle || firstSentence;
  // 출력 스키마의 80자 상한 안에서 서로게이트 쌍을 보존한다.
  let quote = "";
  for (const char of original) {
    if (quote.length + char.length > 80) break;
    quote += char;
  }
  const json: AiFindOutput = {
    extracted: quote ? [{ label: source.jobTitle ? "입력한 직무" : "공고의 첫 문장", quote }] : [],
    recommendations: [],
  };
  if (quote) {
    for (const track of candidates.tracks.slice(0, 2)) {
      const competency = candidates.competencies.find((row) => row.track_ref === track.ref);
      const course = candidates.courses.find((row) => row.track_ref === track.ref);
      if (!competency) continue;
      json.recommendations.push({
        track_ref: track.ref, fit: "보통",
        matches: [{ extracted_index: 0, competency_ref: competency.ref }],
        course_refs: course ? [course.ref] : [],
      });
    }
  }
  return { json, usage: { inputTokens: 0, outputTokens: 0 }, stopReason: "STOP" };
}
