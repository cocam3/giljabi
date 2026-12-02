// 서버 전용 모듈. API Route에서만 호출하고 클라이언트 컴포넌트에서 import하지 않는다.
import { ApiError, GoogleGenAI } from "@google/genai";
import type { RedactedText } from "./find/redact";
import { failedMessage, FindError } from "./find/schemas";

const MODEL = "gemini-3.8-flash";

export async function generateStructured({ system, user, jsonSchema }: {
  system: string; user: RedactedText; jsonSchema: Record<string, unknown>;
}): Promise<{
  json: unknown;
  usage: { inputTokens: number; outputTokens: number };
  stopReason: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new FindError(503, "not_configured", "AI 기능이 아직 설정되지 않았어요");
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL, contents: user,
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
      usage: { inputTokens: response.usageMetadata?.promptTokenCount ?? 0, outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0 },
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new FindError(503, "rate_limit", "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 주세요");
    }
    // SDK 오류 객체·메시지에는 원문이나 키가 포함될 수 있으므로 외부로 전달하지 않는다.
    throw new FindError(502, "provider_error", failedMessage);
  }
}
