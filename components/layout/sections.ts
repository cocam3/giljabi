// 상단 파란 띠(구역 메뉴)와 페이지 제목 띠가 같이 쓰는 구역 정보.
export interface SectionLink { href: string; label: string; match: string[] }
export interface Section { key: "find" | "plan" | "guard" | "me"; label: string; href: string; links: SectionLink[] }

export const SECTIONS: Section[] = [
  {
    key: "find", label: "찾다", href: "/find",
    links: [
      { href: "/find", label: "트랙 추천", match: ["/find"] },
      { href: "/roadmaps", label: "다른 학생 로드맵", match: ["/roadmaps"] },
      { href: "/tracks/bigdata", label: "트랙 정보", match: ["/tracks"] },
    ],
  },
  {
    key: "plan", label: "짜다", href: "/plan",
    links: [
      { href: "/plan", label: "내 로드맵", match: ["/plan"] },
    ],
  },
  {
    key: "guard", label: "지키다", href: "/guard",
    links: [
      { href: "/guard", label: "이번 학기 현황", match: ["/guard"] },
    ],
  },
  {
    key: "me", label: "내 정보", href: "/me",
    links: [
      { href: "/me", label: "기본 정보", match: ["/me"] },
    ],
  },
];

function under(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function sectionFor(pathname: string): Section | null {
  return SECTIONS.find((section) => section.links.some((link) => link.match.some((path) => under(pathname, path)))) ?? null;
}

export function currentLinkHref(section: Section, pathname: string): string | null {
  return section.links.find((link) => link.match.some((path) => under(pathname, path)))?.href ?? null;
}
