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
const unsafeLabel = /[<>]|(?:[a-z][a-z\d+.-]*:\/\/)|www\.|\b[a-z\d-]+\.(?:com|net|org|io|example|kr)\b/i;
const unsafeQuoteUrl = /(?:[a-z][a-z\d+.-]*:\/\/)|www\.|\b[a-z\d-]+\.(?:com|net|org|io|example|kr)\b/i;

export function applyGuardrail(output: AiFindOutput, refMap: RefMap, source: RedactedInput, inputNotices: string[] = []) {
  assertNoLeak(output);
  const dropped = { quote: 0, label: 0, track: 0, duplicate: 0, match: 0, course: 0, noMatches: 0 };
  // 원래 extracted_index를 유지한다. 필터 뒤 배열 순번으로 다른 인용에 연결하면 안 된다.
  const validExtracted = new Map<number, AiFindOutput["extracted"][number]>();
  output.extracted.forEach((item, index) => {
    const quote = normalizeQuote(item.quote);
    if (!quote || unsafeQuoteUrl.test(quote) || ![source.jobTitle, source.jobPosting].some((text) => normalizeQuote(text).includes(quote))) {
      dropped.quote++;
    } else if (unsafeLabel.test(item.label)) {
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
