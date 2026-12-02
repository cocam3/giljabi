import type { Provider } from "../../lib/ai/client";

export interface Price { input: number; output: number; effectiveFrom: string }
export const models: Record<Provider, readonly string[]> = {
  gemini: ["gemini-3.5-flash-lite", "gemini-3.8-flash"],
  anthropic: ["claude-haiku-5-5", "claude-sonnet-5-5"],
  openai: ["gpt-6-luna", "gpt-6.2-sol"],
};

// USD / 1M tokens. 첫 기준일은 가격표 확인일이며 출시일을 뜻하지 않는다.
export const prices: Record<string, readonly Price[]> = {
  "gemini-3.5-flash-lite": [
    // 출처: T-009 부록 A, 2026-11-22 확인, https://ai.google.dev/gemini-api/docs/pricing
    { input: 0.30, output: 2.50, effectiveFrom: "2026-11-22" },
  ],
  "gemini-3.8-flash": [
    // 출처: T-009 부록 A, 2026-11-22 확인, https://ai.google.dev/gemini-api/docs/pricing
    { input: 0.75, output: 3.75, effectiveFrom: "2026-11-22" },
    // 출처: T-009 부록 A의 유일한 예정 변경, 2026-11-22 확인, https://ai.google.dev/gemini-api/docs/pricing
    { input: 1.50, output: 7.50, effectiveFrom: "2027-01-01" },
  ],
  "claude-haiku-5-5": [
    // 출처: T-009 부록 A (입력 100K 이하), 2026-11-22 확인, https://platform.claude.com/docs/en/about-claude/pricing
    { input: 0.10, output: 0.50, effectiveFrom: "2026-11-22" },
  ],
  "claude-sonnet-5-5": [
    // 출처: T-009 부록 A, 2026-11-22 확인, https://platform.claude.com/docs/en/about-claude/pricing
    { input: 2.00, output: 10.00, effectiveFrom: "2026-11-22" },
  ],
  "gpt-6-luna": [
    // 출처: T-009 부록 A, 2026-11-22 확인, https://developers.openai.com/api/docs/pricing
    { input: 0.10, output: 0.50, effectiveFrom: "2026-11-22" },
  ],
  "gpt-6.2-sol": [
    // 출처: T-009 부록 A, 2026-11-22 확인, https://developers.openai.com/api/docs/pricing
    { input: 2.00, output: 10.00, effectiveFrom: "2026-11-22" },
  ],
};

export function priceAt(model: string, date = "2027-01-01"): Price {
  const price = prices[model]?.filter((row) => row.effectiveFrom <= date).at(-1);
  if (!price) throw new Error("해당 모델·날짜에 확인된 가격이 없습니다");
  return price;
}
export function tokenCost(price: Price, inputTokens: number, outputTokens: number): number {
  return (price.input * inputTokens + price.output * outputTokens) / 1_000_000;
}

export function usageCost(model: string, date: string, inputTokens: number, outputTokens: number): number | null {
  // 부록 A에 없는 100K 초과 Haiku 가격을 추측해서 적용하지 않는다.
  if (model === "claude-haiku-5-5" && inputTokens > 100_000) return null;
  return tokenCost(priceAt(model, date), inputTokens, outputTokens);
}
