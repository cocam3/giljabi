import Link from "next/link";
import type { ReactNode } from "react";

export interface Crumb { label: string; href?: string }

/** 회색 제목 띠: 왼쪽 큰 제목, 오른쪽 위치(홈 › 구역 › 화면). */
export default function PageTitle({ title, crumbs, description, as = "h1", children }: {
  title: string;
  crumbs: Crumb[];
  description?: ReactNode;
  /** 화면 안에 이미 h1 이 있으면 "p" 로 둔다 */
  as?: "h1" | "p";
  children?: ReactNode;
}) {
  const Heading = as;
  return (
    <div className="bg-[#f3f4f8]">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:gap-3 sm:px-8 sm:py-9">
        <div className="min-w-0">
          <Heading className="text-xl font-extrabold tracking-tight text-ink sm:text-[32px]">{title}</Heading>
          {description && <p className="mt-2 hidden max-w-2xl leading-relaxed text-ink-muted sm:block">{description}</p>}
          {children}
        </div>
        <nav aria-label="현재 위치" className="hidden shrink-0 text-sm text-ink-muted sm:block">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="inline-flex items-center hover:text-brand" aria-label="홈">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 11 12 4l9 7M5 10v10h14V10" /></svg>
              </Link>
            </li>
            {crumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">›</span>
                {crumb.href && index < crumbs.length - 1 ? (
                  <Link href={crumb.href} className="hover:text-brand">{crumb.label}</Link>
                ) : (
                  <span aria-current={index === crumbs.length - 1 ? "page" : undefined} className={index === crumbs.length - 1 ? "font-bold text-ink" : undefined}>{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </div>
  );
}
