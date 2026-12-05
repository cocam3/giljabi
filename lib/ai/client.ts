// 서버 전용 모듈. API Route에서만 호출하고 클라이언트 컴포넌트에서 import하지 않는다.
import { ApiError, GoogleGenAI } from "@google/genai";
import { AsyncLocalStorage } from "node:async_hooks";
import type { RedactedText } from "./find/redact";
import { failedMessage, FindError } from "./find/schemas";

const MODEL = "gemini-3.8-flash";

export type Provider = "gemini" | "anthropic" | "openai";
export type StructuredRequest = { system: string; user: RedactedText; jsonSchema: Record<string, unknown> };
export type StructuredResult = { json: unknown; usage: { inputTokens: number; outputTokens: number }; stopReason: string };
export type StructuredGenerator = (request: StructuredRequest) => Promise<StructuredResult>;
export interface EvaluationClientOptions {
  provider: Provider;
  model: string;
  generate?: StructuredGenerator;
  onRequest?: (request: StructuredRequest) => void;
  onResult?: (result: StructuredResult) => void;
  onError?: (code: string) => void;
}
const evaluationClient = new AsyncLocalStorage<EvaluationClientOptions>();

// 평가 프로세스에서 실제 POST를 감싼다. HTTP 입력이나 환경변수로 회사 선택을 받지 않는다.
export function withEvaluationClient<T>(options: EvaluationClientOptions, task: () => Promise<T>): Promise<T> {
  return evaluationClient.run(options, task);
}

export async function generateStructured({ system, user, jsonSchema }: {
  system: string; user: RedactedText; jsonSchema: Record<string, unknown>;
}): Promise<{
  json: unknown;
  usage: { inputTokens: number; outputTokens: number };
  stopReason: string;
}> {
  const evaluation = evaluationClient.getStore();
  if (evaluation) {
    const request = { system, user, jsonSchema };
    evaluation.onRequest?.(request);
    try {
      const result = await (evaluation.generate
        ? evaluation.generate(request)
        : generateForProvider(request, evaluation.provider, evaluation.model));
      evaluation.onResult?.(result);
      return result;
    } catch (error) {
      evaluation.onError?.(error instanceof FindError ? error.code : "provider_error");
      throw error;
    }
  }
  return generateGemini({ system, user, jsonSchema }, MODEL);
}

async function generateGemini({ system, user, jsonSchema }: StructuredRequest, model: string): Promise<StructuredResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new FindError(503, "not_configured", "AI 기능이 아직 설정되지 않았어요");
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model, contents: user,
      config: {
        systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: jsonSchema,
        httpOptions: { timeout: 20_000, retryOptions: { attempts: 1 } },
        abortSignal: AbortSignal.timeout(20_000), maxOutputTokens: 4096, candidateCount: 1,
        automaticContinuation: false,
      },
    });
    const stopReason = response.promptFeedback?.blockReason
      ? "refusal" : response.candidates?.[0]?.finishReason ?? "missing_finish_reason";
    let json: unknown = undefined;
    // 중단·거절된 텍스트는 읽지도 않는다. 파싱 실패는 호출자가 스키마 실패로 처리한다.
    if (stopReason === "STOP") {
      const raw = response.text ?? "";
      try { json = JSON.parse(raw); }
      catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        json = raw;
      }
    }
    return {
      json, stopReason,
      usage: { inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: (response.usageMetadata?.candidatesTokenCount ?? 0) + (response.usageMetadata?.thoughtsTokenCount ?? 0) },
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new FindError(503, "rate_limit", "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 주세요");
    }
    // SDK 오류 객체·메시지에는 원문이나 키가 포함될 수 있으므로 외부로 전달하지 않는다.
    throw new FindError(502, "provider_error", failedMessage);
  }
}

function parseResult(raw: string, stopReason: string, usage: StructuredResult["usage"]): StructuredResult {
  let json: unknown;
  if (stopReason === "STOP") {
    try { json = JSON.parse(raw); }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      json = raw;
    }
  }
  return { json, stopReason, usage };
}

async function generateForProvider(request: StructuredRequest, provider: Provider, model: string): Promise<StructuredResult> {
  if (provider === "gemini") return generateGemini(request, model);
  const apiKey = process.env[provider === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY"];
  if (!apiKey) throw new FindError(503, "not_configured", "AI 기능이 아직 설정되지 않았어요");
  // SDK import는 이 파일에만 둔다. 비교 SDK는 앱의 기본 Gemini 경로에서 로드하지 않는다.
  if (provider === "anthropic") {
    const { default: Anthropic, RateLimitError } = await import("@anthropic-ai/sdk");
    try {
      const ai = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 0 });
      const response = await ai.messages.create({
        model, system: request.system, messages: [{ role: "user", content: request.user }],
        max_tokens: 4096, output_config: { format: { type: "json_schema", schema: request.jsonSchema } },
      }, { signal: AbortSignal.timeout(20_000) });
      const stopReason = response.stop_reason === "end_turn" ? "STOP"
        : response.stop_reason === "max_tokens" ? "MAX_TOKENS" : response.stop_reason ?? "missing_finish_reason";
      return parseResult(stopReason === "STOP" ? response.content.filter((block) => block.type === "text").map((block) => block.text).join("") : "", stopReason, {
        inputTokens: response.usage.input_tokens + (response.usage.cache_creation_input_tokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0),
        outputTokens: response.usage.output_tokens,
      });
    } catch (error) {
      if (error instanceof RateLimitError) throw new FindError(503, "rate_limit", "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 주세요");
      throw new FindError(502, "provider_error", failedMessage);
    }
  }
  const { default: OpenAI, RateLimitError } = await import("openai");
  try {
    const ai = new OpenAI({ apiKey, timeout: 20_000, maxRetries: 0 });
    const response = await ai.responses.create({
      model, instructions: request.system, input: request.user, store: false, max_output_tokens: 4096,
      text: { format: { type: "json_schema", name: "find_tracks", strict: true, schema: request.jsonSchema } },
    }, { signal: AbortSignal.timeout(20_000) });
    const refusal = response.output.some((item) => item.type === "message" && item.content.some((block) => block.type === "refusal"));
    const stopReason = refusal ? "refusal" : response.status === "completed" ? "STOP"
      : response.incomplete_details?.reason === "max_output_tokens" ? "MAX_TOKENS" : response.status ?? "missing_finish_reason";
    return parseResult(stopReason === "STOP" ? response.output_text : "", stopReason, {
      inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0,
    });
  } catch (error) {
    if (error instanceof RateLimitError) throw new FindError(503, "rate_limit", "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 주세요");
    throw new FindError(502, "provider_error", failedMessage);
  }
}
