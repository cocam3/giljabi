import { z } from "zod";

export const notices = {
  truncated: "공고가 길어서 앞부분 5,000자만 분석했어요",
  redacted: "개인정보로 보이는 부분을 가리고 분석했어요",
  empty: "입력하신 내용과 맞는 트랙을 찾지 못했어요. 직무를 조금 더 구체적으로 적어 보세요",
} as const;

export class FindError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

export const failedMessage = "추천을 만들지 못했어요. 잠시 뒤 다시 해 주세요";
export const requestMessages = {
  invalidFormat: "입력 형식을 확인해 주세요",
  empty: "빈 값은 입력할 수 없어요",
  tooLong: "입력이 너무 길어요",
  bodyTooLarge: "입력 내용이 너무 길어요",
  required: "희망 직무나 채용공고 중 하나는 입력해 주세요",
  interestsMax: "관심 분야는 5개까지 적을 수 있어요",
  tooMany: "짧은 시간에 요청이 너무 많았어요. 10분쯤 뒤에 다시 해 주세요",
  otherSite: "길잡이 화면에서만 쓸 수 있어요",
} as const;

export function cleanText(value: string): string {
  return Array.from(value).filter((char) => {
    const code = char.codePointAt(0)!;
    return code === 9 || code === 10 || code === 13 || (code >= 32 && (code < 127 || code > 159));
  }).join("").trim();
}

const inputText = (max?: number) => z.string().transform(cleanText)
  .refine((value) => Array.from(value).length >= 1, requestMessages.empty)
  .refine((value) => max === undefined || Array.from(value).length <= max, requestMessages.tooLong);

export const findRequestSchema = z.strictObject({
  jobTitle: inputText(50).optional(),
  jobPosting: inputText().optional(),
  interests: z.array(inputText(20)).max(5, requestMessages.interestsMax).optional(),
}).refine((value) => value.jobTitle || value.jobPosting, {
  message: requestMessages.required,
}).transform((value) => {
  const truncated = Array.from(value.jobPosting ?? "").length > 5000;
  return {
    ...value,
    jobPosting: value.jobPosting === undefined ? undefined : Array.from(value.jobPosting).slice(0, 5000).join(""),
    notices: truncated ? [notices.truncated] : [],
  };
});

const outputText = (max: number) => z.string().min(1).max(max).refine((value) => value.trim().length > 0);
const extractedSchema = z.strictObject({ label: outputText(20), quote: outputText(80) });
export const aiFindOutputSchema = z.strictObject({
  extracted: z.array(extractedSchema).max(8),
  recommendations: z.array(z.strictObject({
    track_ref: z.string().regex(/^T[1-9]\d*$/),
    fit: z.enum(["높음", "보통"]),
    matches: z.array(z.strictObject({
      extracted_index: z.number().int().nonnegative(),
      competency_ref: z.string().regex(/^C[1-9]\d*$/),
    })).min(1).max(4),
    course_refs: z.array(z.string().regex(/^K[1-9]\d*$/)).max(5),
  })).max(3),
});
export type AiFindOutput = z.infer<typeof aiFindOutputSchema>;
export const aiFindJsonSchema = z.toJSONSchema(aiFindOutputSchema);

export const findResponseSchema = z.strictObject({
  recommendations: z.array(z.strictObject({
    track_id: z.string(), track_name: z.string(), college: z.string(),
    fit: z.enum(["높음", "보통"]),
    reasons: z.array(z.strictObject({
      text: z.string(), posting_label: z.string(), posting_quote: z.string(), competency: z.string(), career: z.string(),
    })).min(1).max(4),
    courses: z.array(z.strictObject({
      course_code: z.string(), course_name: z.string(), category: z.string(),
      credits: z.number(), year: z.number().int(), semester: z.number().int(),
    })).max(5),
    sources: z.array(z.url()), as_of: z.iso.date(),
  })).max(3),
  extracted: z.array(extractedSchema).max(8),
  notices: z.array(z.string()),
});
export type FindResponse = z.infer<typeof findResponseSchema>;
