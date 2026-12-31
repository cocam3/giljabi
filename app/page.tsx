import Link from "next/link";
import DemoStartButton from "@/components/DemoStartButton";
import HomeDashboard from "@/components/home/HomeDashboard";
import StepCards from "@/components/home/StepCards";
import TermStrip from "@/components/home/TermStrip";
import { generateDemoData } from "@/lib/db/demo/generate";
import type { RuleData } from "@/lib/data";
import type { TermKey } from "@/lib/roadmap";
import { loadPlanRules } from "./(plan)/loadPlanRules";

export default async function Home() {
  const rules = await loadPlanRules();
  // 찾다 추천은 학교 역량 데이터(competencies.csv)가 있어야 동작한다. 없으면 첫 버튼을 로드맵 만들기로 둔다.
  const findReady = rules.ok && rules.data.competencies.length > 0;
  // 첫 화면의 트랙 목록과 숫자는 data/rules 에서 읽는다. 이름이나 숫자를 화면에 적어 두지 않는다.
  const data = rules.ok
    ? {
        tracks: rules.data.tracks.filter((track) => track.status === "운영"),
        courseCount: new Set(rules.data.courses.map((course) => course.course_code)).size,
        asOf: rules.data.courses.reduce((latest, course) => (course.as_of > latest ? course.as_of : latest), ""),
        fromSchoolSite: [...rules.data.tracks, ...rules.data.courses].every((row) => row.source.startsWith("https://www.hansung.ac.kr/")),
      }
    : null;
  const example = rules.ok ? loadExample(rules.data) : null;
  return (
    <main className="pb-16">
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem] md:items-start">
          <div className="min-w-0">
            <p className="text-sm font-bold text-brand">학생성공·전공설계센터 진로로드맵 e-Advisor</p>
            <h1 className="mt-2 text-3xl leading-tight font-extrabold text-ink sm:text-[40px]">
              희망 직무 하나로<br /><span className="text-brand">졸업까지</span> 이어지는 로드맵
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              {findReady ? "나에게 맞는 1·2트랙을 추천받고, 학기별 계획을 세우고, 졸업요건을 바로 확인해요." : "트랙을 골라 학기별 계획을 세우고, 졸업까지 무엇이 남았는지 바로 확인해요."}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start">
              <Link
                href={findReady ? "/find" : "/plan"}
                className="inline-flex min-h-12 items-center justify-center rounded-md bg-brand px-6 py-3 font-bold text-white hover:bg-hsu-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
              >
                {findReady ? "희망 직무로 시작하기" : "내 로드맵 만들기"}
              </Link>
              <DemoStartButton variant="outline" />
            </div>
          </div>
          {data && data.tracks.length > 0 && (
            <section aria-labelledby="home-data" className="hidden border border-line border-t-2 border-t-ink bg-white text-sm md:block">
              <h2 id="home-data" className="border-b border-line bg-page px-4 py-2 font-bold text-ink">지금 쓸 수 있는 트랙</h2>
              <ul className="divide-y divide-line">
                {data.tracks.map((track) => (
                  <li key={track.track_id}>
                    <Link href={`/tracks/${encodeURIComponent(track.track_id)}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-ink hover:bg-brand-soft hover:text-brand focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                      <span className="min-w-0 font-bold">{track.name}</span>
                      <span className="shrink-0 text-xs text-ink-muted">{track.college}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="border-t border-line px-4 py-2 text-xs leading-relaxed text-ink-muted">
                교과목 {data.courseCount}개 · 기준일 {data.asOf}
                {data.fromSchoolSite && <><br />출처: 한성대학교 누리집</>}
              </p>
            </section>
          )}
        </div>
        </div>
      </section>
      {example && <TermStrip roadmap={example.roadmap} trackNames={example.trackNames} currentTerm={example.currentTerm} />}

      <StepCards />

      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <HomeDashboard rules={rules.ok ? rules.data : null} />
      </div>
    </main>
  );
}

// 홈의 학기 띠에 쓰는 예시 로드맵. [로그인 없이 바로 써 보기]로 여는 것과 같은 씨앗값으로 만든다.
function loadExample(rules: RuleData) {
  try {
    const { roadmap, profile } = generateDemoData(rules, { seed: 20261224, now: new Date("2026-12-24T00:00:00Z") }).scenarios["third-year-partial"];
    const name = (id: string | null) => (id ? rules.tracks.find((track) => track.track_id === id)?.name ?? null : null);
    const trackNames = [name(roadmap.track1Id), name(roadmap.track2Id)].filter(Boolean).join(" + ");
    return { roadmap, trackNames, currentTerm: `${profile.currentYear}-${profile.currentSemester}` as TermKey };
  } catch {
    return null;
  }
}
