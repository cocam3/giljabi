"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { currentLinkHref, sectionFor } from "./sections";

/** 학교 스마트자기관리처럼 상단 아래에 붙는 파란 구역 메뉴. 홈에서는 보이지 않는다. */
export default function SectionNav() {
  const pathname = usePathname();
  const section = sectionFor(pathname);
  // 메뉴가 하나뿐인 구역은 띠를 두지 않는다 (휴대폰 첫 화면을 아끼려고)
  if (!section || section.links.length < 2) return null;
  const current = currentLinkHref(section, pathname);
  return (
    <nav aria-label={`${section.label} 메뉴`} className="bg-brand">
      <ul className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:gap-4 sm:px-8">
        {section.links.map((link) => {
          const active = link.href === current;
          return (
            <li key={link.href} className="shrink-0">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex min-h-[52px] items-center px-3 text-[17px] font-bold focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white ${active ? "text-white after:absolute after:inset-x-3 after:bottom-2.5 after:h-0.5 after:bg-white" : "text-white/75 hover:text-white"}`}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
