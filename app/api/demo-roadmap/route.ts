import { loadRules } from "@/lib/data/loadRules";
import { generateDemoData } from "@/lib/db/demo/generate";
import { profileSchema, roadmapSchema } from "@/lib/roadmap/schema";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    // 개발용 가짜 CSV로 대체하지 않는다. 로그인·AI·DB 호출 없이 실제 학교 CSV만 읽는다.
    const rules = await loadRules();
    const { roadmap, profile } = generateDemoData(rules, {
      seed: 20261224,
      now: new Date(),
    }).scenarios["third-year-partial"];
    return Response.json({
      roadmap: roadmapSchema.parse(roadmap),
      // 생성 함수의 가상 기본 정보만 전달한다. 실제 학생 정보는 입력받지 않는다.
      profile: profileSchema.parse(profile),
    }, { headers });
  } catch {
    return Response.json({ error: "예시 데이터를 준비하지 못했어요. 학교 데이터를 확인한 뒤 다시 시도해 주세요." }, {
      status: 503,
      headers,
    });
  }
}
