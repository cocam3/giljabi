import Link from "next/link";
import DemoStartButton from "@/components/DemoStartButton";
import HomeDashboard from "@/components/home/HomeDashboard";
import StepCards from "@/components/home/StepCards";
import { loadPlanRules } from "./(plan)/loadPlanRules";

export default async function Home() {
  const rules = await loadPlanRules();
  // 찾다 추천은 학교 역량 데이터(competencies.csv)가 있어야 동작한다. 없으면 첫 버튼을 로드맵 만들기로 둔다.
  const findReady = rules.ok && rules.data.competencies.length > 0;
  return (
    <main className="pb-16">
      <section className="bg-brand text-white">
        <div className="relative mx-auto max-w-6xl overflow-hidden px-4 py-10 sm:px-8 sm:py-14">
          <div aria-hidden="true" className="pointer-events-none absolute top-1/2 right-6 hidden -translate-y-1/2 md:block">
            <RoadIllustration />
          </div>
          <p className="relative inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-bold">
            <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
            학생성공·전공설계센터 진로로드맵 e-Advisor
          </p>
          <h1 className="relative mt-4 text-3xl leading-tight font-extrabold sm:text-[44px]">
            희망 직무 하나로<br /><span className="text-accent">졸업까지</span> 이어지는 로드맵
          </h1>
          <p className="relative mt-4 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
            {findReady ? "나에게 맞는 1·2트랙을 추천받고, 학기별 계획을 세우고, 졸업요건을 바로 확인해요." : "트랙을 골라 학기별 계획을 세우고, 졸업까지 무엇이 남았는지 바로 확인해요."}
          </p>
          <div className="relative mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
            <Link
              href={findReady ? "/find" : "/plan"}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-accent px-6 py-3 font-extrabold text-brand-strong hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {findReady ? "희망 직무로 시작하기" : "내 로드맵 만들기"}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
            <DemoStartButton variant="onDark" />
          </div>
        </div>
      </section>

      <StepCards />

      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <HomeDashboard rules={rules.ok ? rules.data : null} />
      </div>
    </main>
  );
}

function RoadIllustration() {
  return (
    <svg width="320" height="220" viewBox="0 0 320 220" fill="none">
      <path d="M20 200 C 90 190, 80 120, 150 110 S 240 60, 300 24" stroke="white" strokeOpacity="0.25" strokeWidth="26" strokeLinecap="round" />
      <path d="M20 200 C 90 190, 80 120, 150 110 S 240 60, 300 24" stroke="white" strokeOpacity="0.7" strokeWidth="2.5" strokeDasharray="8 10" strokeLinecap="round" />
      {[[40, 196, "1"], [118, 128, "2"], [196, 92, "3"], [282, 34, "4"]].map(([x, y, label]) => (
        <g key={label as string}>
          <circle cx={x as number} cy={y as number} r="17" fill="white" />
          <text x={x as number} y={(y as number) + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b4da2">{label}</text>
        </g>
      ))}
      <path d="M282 6 v16 M282 6 h18 l-5 5 5 5 h-18" stroke="#ffc240" strokeWidth="3" strokeLinejoin="round" fill="#ffc240" />
    </svg>
  );
}
