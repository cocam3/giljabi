import type { RefMap } from "./candidates";
import { SYSTEM_RULES } from "./prompt";
import type { RedactedInput } from "./prompt";
import { makeReason } from "./reasons";
import { failedMessage, FindError, findResponseSchema, notices, type AiFindOutput, type FindResponse } from "./schemas";

export function assertNoLeak(output: unknown): void {
  const serialized = typeof output === "string" ? output : JSON.stringify(output) ?? "";
  if (serialized.includes("GJ-CANARY-") || SYSTEM_RULES.some((rule) => serialized.includes(rule))) {
    throw new FindError(502, "leak", failedMessage);
  }
}
const normalizeQuote = (value: string) => value.trim().replace(/\r\n?/g, "\n");
const unsafeQuoteUrlPrefix = /(?<![a-z\d+.-])[a-z][a-z\d+.-]*:\/\/|www\./i;
const quoteTld = /^(?:com|net|org|io|example|kr)$/i;

function hasUnsafeUrl(quote: string): boolean {
  if (unsafeQuoteUrlPrefix.test(quote)) return true;
  // 반복을 중첩하지 않고 토큰별로 검사해 입력 길이에 비례해 처리한다.
  for (const match of quote.matchAll(/[a-z\d.-]+/gi)) {
    const token = match[0];
    const labels = token.split(".").filter(Boolean);
    if (labels.length < 2 || !quoteTld.test(labels[labels.length - 1])) continue;
    const end = match.index + token.length;
    const tld = labels[labels.length - 1];
    const allowsSlash = labels.length === 2 && (tld === "NET" || tld === "IO");
    const hasUrlSuffix = (quote[end] === "/" && !allowsSlash) || /[?#]/.test(quote[end] ?? "")
      || (quote[end] === ":" && /\d/.test(quote[end + 1] ?? ""));
    // TLD에 대문자가 하나라도 있는 한 단계 토큰(ASP.NET·Socket.IO뿐 아니라 evil.COM·Naver.KR·Example.Com 포함)을 기술 이름으로 본다.
    // 뒤의 /는 대문자 NET·IO에서만 허용하며, :숫자·?·#은 TLD와 관계없이 도메인으로 본다.
    // 대문자 TLD 도메인이 남는 알려진 빈틈이 있지만, 인용은 공고 원문에 그대로 있어야 하고 화면에서 링크 아닌 글자로만 나와 위험이 작다.
    // 소문자로 쓴 socket.io·Draw.io는 실제 도메인과 구별할 수 없어 버린다.
    if (labels.length > 2 || tld === tld.toLowerCase() || hasUrlSuffix) return true;
  }
  return false;
}

// 항목 이름(label)도 같은 규칙: 꺾쇠와 URL·도메인은 버리고 기술 이름은 남긴다.
const hasUnsafeLabel = (label: string) => /[<>]/.test(label) || hasUnsafeUrl(label);

export function applyGuardrail(output: AiFindOutput, refMap: RefMap, source: RedactedInput, inputNotices: string[] = []) {
  assertNoLeak(output);
  const dropped = { quote: 0, label: 0, track: 0, duplicate: 0, match: 0, course: 0, noMatches: 0 };
  // 원래 extracted_index를 유지한다. 필터 뒤 배열 순번으로 다른 인용에 연결하면 안 된다.
  const validExtracted = new Map<number, AiFindOutput["extracted"][number]>();
  output.extracted.forEach((item, index) => {
    const quote = normalizeQuote(item.quote);
    if (!quote || hasUnsafeUrl(quote) || ![source.jobTitle, source.jobPosting].some((text) => normalizeQuote(text).includes(quote))) {
      dropped.quote++;
    } else if (hasUnsafeLabel(item.label)) {
      dropped.label++;
    } else {
      validExtracted.set(index, item);
    }
  });
  const recommendations: FindResponse["recommendations"] = [];
  const seen = new Set<string>();
  for (const recommendation of output.recommendations) {
    const track = refMap.tracks.get(recommendation.track_ref);
    if (!track) { dropped.track++; continue; }
    if (seen.has(track.track_id)) { dropped.duplicate++; continue; }
    seen.add(track.track_id);
    const usedRows: { source: string; as_of: string }[] = [track];
    const reasons: FindResponse["recommendations"][number]["reasons"] = [];
    for (const match of recommendation.matches) {
      const competency = refMap.competencies.get(match.competency_ref);
      const extracted = validExtracted.get(match.extracted_index);
      if (!competency || competency.track_id !== track.track_id || !extracted) { dropped.match++; continue; }
      usedRows.push(competency);
      reasons.push({
        text: makeReason(extracted.quote, competency.competency),
        posting_label: extracted.label, posting_quote: extracted.quote,
        competency: competency.competency, career: competency.career,
      });
    }
    if (!reasons.length) { dropped.noMatches++; continue; }
    const courses: FindResponse["recommendations"][number]["courses"] = [];
    for (const ref of new Set(recommendation.course_refs)) {
      const course = refMap.courses.get(ref);
      if (!course || course.track_id !== track.track_id) { dropped.course++; continue; }
      usedRows.push(course);
      courses.push({
        course_code: course.course_code, course_name: course.course_name, category: course.category,
        credits: course.credits, year: course.year, semester: course.semester,
      });
    }
    recommendations.push({
      track_id: track.track_id, track_name: track.name, college: track.college, fit: recommendation.fit,
      reasons, courses, sources: [...new Set(usedRows.map((row) => row.source))],
      as_of: usedRows.map((row) => row.as_of).sort()[0],
    });
  }
  const response = findResponseSchema.parse({
    recommendations, extracted: [...validExtracted.values()],
    notices: [...inputNotices, ...(recommendations.length ? [] : [notices.empty])],
  });
  return { response, dropped };
}
