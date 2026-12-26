import type { Metadata } from "next";
import { Suspense } from "react";
import DemoDataBanner from "@/components/DemoDataBanner";
import AppHeader from "@/components/AppHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "길잡이",
  description: "진로에서 졸업까지, 내 전공 설계를 한 곳에서",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <head>
        {/* 학교 스마트자기관리와 같은 나눔스퀘어(네이버 무료 글꼴, OFL). 못 불러오면 맑은 고딕으로 보인다 */}
        <link rel="stylesheet" href="https://hangeul.pstatic.net/hangeul_static/css/nanum-square.css" />
      </head>
      <body className="min-h-dvh break-keep bg-white font-sans text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-lg bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:outline-2 focus:outline-offset-2 focus:outline-focus"
        >
          본문으로 건너뛰기
        </a>
        <Suspense fallback={null}>
          <DemoDataBanner />
        </Suspense>
        <AppHeader />
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  );
}
