import Link from "next/link";

const steps = [
  {
    href: "/find",
    title: "찾다",
    description: "희망 직무·채용공고로 1·2트랙 추천",
    icon: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  },
  {
    href: "/roadmaps",
    title: "둘러보기",
    description: "다른 학생 공개 로드맵",
    icon: <><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M3 19c0-3 2.5-5 5-5s5 2 5 5M11 19c0-3 2.5-5 5-5s5 2 5 5" /></>,
  },
  {
    href: "/plan",
    title: "짜다",
    description: "학기별 교과·비교과 계획",
    icon: <><rect x="4" y="5" width="16" height="15" rx="1.5" /><path d="M4 10h16M9 5v15M8 3v4M16 3v4" /></>,
  },
  {
    href: "/guard",
    title: "지키다",
    description: "이번 학기 현황 체크",
    icon: <><path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>,
  },
  {
    href: "/tracks/bigdata",
    title: "트랙 정보",
    description: "트랙별 과목·이수 체계",
    icon: <><path d="M4 6h16M4 12h16M4 18h10" /></>,
  },
];

export default function StepCards() {
  return (
    <section aria-label="바로가기" className="border-b border-line bg-page">
      <ul className="mx-auto grid max-w-6xl grid-cols-3 gap-y-6 px-4 py-8 sm:grid-cols-5 sm:px-8">
        {steps.map(({ href, title, description, icon }) => (
          <li key={href}>
            <Link href={href} className="group flex flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus">
              <span aria-hidden="true" className="grid size-16 place-items-center rounded-full border border-line bg-white text-ink transition-colors group-hover:border-brand group-hover:text-brand sm:size-[76px]">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
              </span>
              <span className="mt-3 font-bold text-ink group-hover:text-brand">{title}</span>
              <span className="mt-1 hidden text-xs text-ink-muted sm:block">{description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
