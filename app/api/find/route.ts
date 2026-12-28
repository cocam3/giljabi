// 서버 전용 API. 입력 원문·SDK 오류 객체는 기록하거나 저장하지 않는다.
import { RulesValidationError, type RuleData } from "@/lib/data";
import { generateStructured } from "@/lib/ai/client";
import { devAiNotice, isDevFallbackAllowed, loadFindRules } from "@/lib/ai/find/devFallback";
import { generateDevStructured } from "@/lib/ai/find/devClient";
import { buildCandidates } from "@/lib/ai/find/candidates";
import { applyGuardrail, assertNoLeak } from "@/lib/ai/find/guardrail";
import { buildPrompt } from "@/lib/ai/find/prompt";
import { takeFindSlot } from "@/lib/ai/find/rateLimit";
import { redact } from "@/lib/ai/find/redact";
import { aiFindJsonSchema, aiFindOutputSchema, failedMessage, FindError, findRequestSchema, notices, requestMessages } from "@/lib/ai/find/schemas";
import { isCrossOriginWrite } from "../_shared/origin";

let rulesPromise: ReturnType<typeof loadFindRules> | undefined;
function getRules() {
  rulesPromise ??= loadFindRules();
  return rulesPromise;
}

async function readBody(request: Request): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let body = "";
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      const text = done ? decoder.decode() : decoder.decode(value, { stream: true });
      length += Array.from(text).length;
      if (length > 50_000) {
        await reader.cancel();
        throw new FindError(413, "body_too_large", requestMessages.bodyTooLarge);
      }
      body += text;
      if (done) return body;
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const started = Date.now();
  let inputLength = 0;
  let errorCode: string | undefined;
  let dropped: ReturnType<typeof applyGuardrail>["dropped"] | undefined;
  let retryAfter: number | undefined;
  try {
    if (isCrossOriginWrite(request)) throw new FindError(403, "forbidden", requestMessages.otherSite);
    const body = await readBody(request);
    inputLength = Array.from(body).length;
    let raw: unknown;
    try { raw = JSON.parse(body); }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new FindError(400, "invalid_json", requestMessages.invalidFormat);
    }
    const parsed = findRequestSchema.safeParse(raw);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message;
      const knownMessage = Object.values(requestMessages).some((value) => value === message);
      throw new FindError(400, "invalid_input", knownMessage && message ? message : requestMessages.invalidFormat);
    }
    const input = parsed.data;
    const jobTitle = redact(input.jobTitle ?? "");
    const jobPosting = redact(input.jobPosting ?? "");
    const interests = (input.interests ?? []).map(redact);
    const inputNotices: string[] = [...input.notices];
    if ([jobTitle, jobPosting, ...interests].some((value) => value.changed)) inputNotices.push(notices.redacted);
    const useDevAi = !process.env.GEMINI_API_KEY && isDevFallbackAllowed();
    if (!process.env.GEMINI_API_KEY && !useDevAi) throw new FindError(503, "not_configured", "AI 기능이 아직 설정되지 않았어요");
    let rules: RuleData;
    try {
      const loaded = await getRules();
      rules = loaded.rules;
      inputNotices.unshift(...loaded.notices);
      if (useDevAi) inputNotices.push(devAiNotice);
    }
    catch (error) {
      if (!(error instanceof RulesValidationError)) throw error;
      const missing = error.issues.some((issue) => issue.message === "파일이 없습니다");
      throw new FindError(503, missing ? "missing_data" : "invalid_data",
        missing ? "학교 데이터가 아직 없어요" : "학교 데이터를 확인하고 있어요. 잠시 뒤 다시 해 주세요");
    }
    const { candidates, refMap } = buildCandidates(rules);
    if (!candidates.tracks.length || !candidates.competencies.length || !candidates.courses.length) {
      throw new FindError(503, "missing_data", "학교 데이터가 아직 없어요");
    }
    const prompt = buildPrompt(candidates, {
      jobTitle: jobTitle.text, jobPosting: jobPosting.text, interests: interests.map((value) => value.text),
    });
    // 요금이 드는 AI를 부르기 직전에만 센다. 입력 오류나 개발용 가짜 AI는 세지 않는다.
    if (!useDevAi) {
      retryAfter = takeFindSlot(request);
      if (retryAfter !== undefined) throw new FindError(429, "too_many_requests", requestMessages.tooMany);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = useDevAi ? generateDevStructured(candidates, prompt.source)
        : await generateStructured({ system: prompt.system, user: prompt.user, jsonSchema: aiFindJsonSchema });
      if (result.stopReason !== "STOP") {
        const knownReasons = ["MAX_TOKENS", "refusal", "SAFETY", "RECITATION", "CONTINUATION", "missing_finish_reason"];
        const reason = knownReasons.includes(result.stopReason) ? result.stopReason : "other";
        throw new FindError(502, `generation_stopped_${reason}`, failedMessage);
      }
      assertNoLeak(result.json);
      const output = aiFindOutputSchema.safeParse(result.json);
      if (!output.success) continue;
      const guarded = applyGuardrail(output.data, refMap, prompt.source, inputNotices);
      dropped = guarded.dropped;
      return Response.json(guarded.response, { headers: { "Cache-Control": "no-store" } });
    }
    throw new FindError(502, "invalid_output", failedMessage);
  } catch (error) {
    const failure = error instanceof FindError ? error : new FindError(502, "internal_error", failedMessage);
    errorCode = failure.code;
    const headers = new Headers({ "Cache-Control": "no-store" });
    if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
    return Response.json({ error: failure.message }, { status: failure.status, headers });
  } finally {
    console.info("find", { durationMs: Date.now() - started, inputLength, dropped, error: errorCode });
  }
}
