import type { Metadata } from "next";
import { Suspense } from "react";
import localFont from "next/font/local";
import DemoDataBanner from "@/components/DemoDataBanner";
import AppHeader from "@/components/AppHeader";
import "./globals.css";

// 학교 스마트자기관리시스템과 같은 글꼴(나눔스퀘어)을 저장소의 파일로 싣는다. 바깥 글꼴 서버를 쓰지 않는다.
const nanumSquare = localFont({
  src: [
    { path: "./fonts/NanumSquareR.woff2", weight: "400", style: "normal" },
    { path: "./fonts/NanumSquareB.woff2", weight: "700", style: "normal" },
    { path: "./fonts/NanumSquareEB.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-nanum-square",
  display: "swap",
});

export const metadata: Metadata = {
  title: "길잡이",
  description: "진로에서 졸업까지, 내 전공 설계를 한 곳에서",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={nanumSquare.variable}>
      <body className="min-h-dvh break-keep bg-white font-sans text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only rounded-md bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:outline-2 focus:outline-offset-2 focus:outline-focus"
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
