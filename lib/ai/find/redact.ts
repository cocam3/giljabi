declare const redactedBrand: unique symbol;
export type RedactedText = string & { readonly [redactedBrand]: true };

// 이 함수만 AI 전달용 브랜드 타입을 만든다. 이름 등 별도 학생 정보 필드는 받지 않는다.
export function redact(text: string): { text: RedactedText; changed: boolean } {
  const result = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[가림]")
    .replace(/(?<!\d)(?:0\d{1,2}[- .]?\d{3,4}[- .]?\d{4})(?!\d)/g, "[가림]")
    .replace(/(?<!\d)\d{7,10}(?!\d)/g, "[가림]");
  return { text: result as RedactedText, changed: result !== text };
}
