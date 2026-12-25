"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAccountStatus } from "@/components/account/useAccountStatus";

const menus = [
  { href: "/find", label: "찾다", paths: ["/find", "/roadmaps", "/tracks"] },
  { href: "/plan", label: "짜다", paths: ["/plan"] },
  { href: "/guard", label: "지키다", paths: ["/guard"] },
] as const;

// 하위 화면도 같은 단계에 속하되, 이름의 앞부분만 같은 경로는 제외한다.
export function currentMenuHref(pathname: string): string | null {
  return menus.find(({ paths }) => paths.some((path) => pathname === path || pathname.startsWith(`${path}/`)))?.href ?? null;
}

export default function AppHeaderMenu() {
  const pathname = usePathname();
  const { status } = useAccountStatus();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const current = currentMenuHref(pathname);
  const accountCurrent = pathname === "/me" || pathname.startsWith("/me/");
  const linkClass = "relative inline-flex min-h-11 items-center px-3 py-2 text-[17px] font-bold text-ink hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
  const currentClass = " !text-brand after:absolute after:inset-x-3 after:-bottom-1 after:h-0.5 after:bg-brand";

  useEffect(() => {
    if (!isOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls="app-header-menu"
        onClick={() => setIsOpen((open) => !open)}
        className="col-start-2 row-start-1 inline-flex min-h-11 items-center gap-2 rounded-full border border-brand px-4 py-2 font-bold text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:hidden"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
        메뉴
      </button>
      <nav
        id="app-header-menu"
        aria-label="주요 메뉴"
        className={`${isOpen ? "flex" : "hidden"} col-span-2 min-w-0 flex-col gap-2 border-t border-line pt-3 md:col-span-1 md:flex md:flex-row md:items-center md:gap-6 md:border-0 md:pt-0`}
      >
        {menus.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={current === href ? "page" : undefined}
            onClick={() => setIsOpen(false)}
            className={linkClass + (current === href ? currentClass : "")}
          >
            {label}
          </Link>
        ))}
        <Link
          href="/me"
          aria-current={accountCurrent ? "page" : undefined}
          onClick={() => setIsOpen(false)}
          className={`inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-white hover:bg-hsu-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:ml-auto ${accountCurrent ? "ring-2 ring-hsu-200" : ""}`}
        >
          {status === "loggedIn" ? "내 정보" : "로그인"}
        </Link>
      </nav>
    </>
  );
}
