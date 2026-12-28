import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "개인정보처리방침 — 길잡이",
  description: "길잡이가 무엇을 어디에 저장하고, 무엇을 저장하지 않는지 안내해요.",
};

// 개인정보 안내의 원본: docs/SCREENS.md 7·8장, AGENTS.md 4-3.
const savedItems = [
  ["기본 정보 (입학년도, 주야간, 지금 학년·학기)", "이 기기", "계정", "아니요"],
  ["로드맵 목록 (이름, 1·2트랙, 희망 진로, 대표 여부)", "이 기기", "계정", "트랙·희망 진로만"],
  ["로드맵 항목 (학기, 종류, 과목 코드 또는 이름, 학점, 전공 학점을 셀 트랙, 완료 여부, 메모)", "이 기기", "계정", "학기·종류·이름만"],
  ["졸업 후 5년 계획 글", "이 기기", "계정", "아니요 (항상)"],
  ["학기 목표 한 줄", "이 기기", "저장 안 함 (로그인하면 칸이 숨겨져요)", "아니요 (항상)"],
  ["비학점 요건 체크", "이 기기", "계정", "아니요"],
  ["가져온 수", "—", "서버 집계", "숫자만"],
] as const;

export default function PrivacyPage() {
  const headingClass = "text-xl font-semibold text-hsu-950";
  const linkClass = "font-medium text-hsu-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-hsu-700";

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-8 sm:px-8 sm:py-12">
      <header>
        <p className="text-sm font-medium text-hsu-800">길잡이 · 초안</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-hsu-950">개인정보처리방침</h1>
        <p className="mt-3 leading-relaxed text-slate-600">무엇을 어디에 저장하고, 무엇을 저장하지 않는지 안내해요.</p>
      </header>

      <div className="mt-10 space-y-10 break-words text-sm leading-7 text-slate-700">
        <section aria-labelledby="operator-heading" className="space-y-3">
          <h2 id="operator-heading" className={headingClass}>1. 누가 운영하나요?</h2>
          <p>한성대학교 e-Advisor 공모전 출품작, 팀 코캠</p>
          {/* 임솔: 문의 방법을 결정한 뒤 연락할 수 있는 방법을 채워 주세요. */}
          <p>문의 방법: (정하는 중)</p>
        </section>

        <section aria-labelledby="local-heading" className="space-y-3">
          <h2 id="local-heading" className={headingClass}>2. 로그인하지 않으면</h2>
          <p>입력한 기본 정보, 로드맵, 졸업 후 5년 계획, 학기 목표, 비학점 요건 체크는 이 기기의 브라우저 저장소(localStorage)에만 저장해요. 이 내용을 서버나 외부로 보내 저장하지 않아요.</p>
          <p>공개 로드맵을 가져간 수와 신고는 서버로 보내요. 사용 기록은 아래 7번에서 안내해요.</p>
        </section>

        <section aria-labelledby="saved-heading" className="space-y-3">
          <h2 id="saved-heading" className={headingClass}>3. 로그인하면 저장하는 것</h2>
          <p>계정에 저장하는 정보의 저장 위치는 Supabase예요. 저장 항목과 공개 범위는 다음과 같아요.</p>
          <table className="w-full table-fixed border-collapse text-left text-xs leading-6 sm:text-sm">
            <caption className="sr-only">로그인 여부에 따른 저장 위치와 공개 범위</caption>
            <thead className="bg-hsu-50 text-hsu-950">
              <tr>
                <th scope="col" className="w-2/5 border border-slate-200 p-2 align-top sm:p-3">저장 항목</th>
                <th scope="col" className="w-1/5 border border-slate-200 p-2 align-top sm:p-3">로그인 안 함</th>
                <th scope="col" className="w-1/5 border border-slate-200 p-2 align-top sm:p-3">로그인</th>
                <th scope="col" className="w-1/5 border border-slate-200 p-2 align-top sm:p-3">공개하면 남에게 보이나</th>
              </tr>
            </thead>
            <tbody className="bg-white">
              {savedItems.map(([item, local, account, visibility]) => (
                <tr key={item}>
                  <th scope="row" className="border border-slate-200 p-2 align-top font-medium sm:p-3">{item}</th>
                  <td className="border border-slate-200 p-2 align-top sm:p-3">{local}</td>
                  <td className="border border-slate-200 p-2 align-top sm:p-3">{account}</td>
                  <td className="border border-slate-200 p-2 align-top sm:p-3">{visibility}</td>
                </tr>
              ))}
              {/* T-033 수집 코드가 없는 현재 구현을 반영해요. 수집 기능이 바뀌면 7번과 함께 확인해 주세요. */}
              <tr>
                <th scope="row" className="border border-slate-200 p-2 align-top font-medium sm:p-3">사용 기록</th>
                <td className="border border-slate-200 p-2 align-top sm:p-3">모으지 않음</td>
                <td className="border border-slate-200 p-2 align-top sm:p-3">모으지 않음</td>
                <td className="border border-slate-200 p-2 align-top sm:p-3">—</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section aria-labelledby="not-saved-heading" className="space-y-3">
          <h2 id="not-saved-heading" className={headingClass}>4. 저장하지 않는 것</h2>
          <p>학번, 이름, 연락처, 채용공고 원문은 저장하지 않아요.</p>
          <p>이메일은 Supabase 로그인 정보에만 있어요. 앱 데이터에 복사하지 않고, 화면·공개 로드맵·관리자 화면·사용 기록·AI에 보내지 않아요.</p>
        </section>

        <section aria-labelledby="ai-heading" className="space-y-3">
          <h2 id="ai-heading" className={headingClass}>5. 찾다에서 AI를 쓸 때</h2>
          {/* 원본: AGENTS.md 4-2, docs/tasks/T-009-ai-find.md (가리기·부록 A). 유료 등급으로 바꾸면 세 번째 줄을 고쳐 주세요. */}
          <p>찾다에 입력한 희망 직무·관심 분야나 채용공고 글은 트랙 추천을 만들 때만 Google Gemini로 보내요. 길잡이는 채용공고 글을 저장하지 않아요. 추천에서 로드맵을 만들면 입력한 직무만 그 로드맵의 희망 진로로 들어가요.</p>
          <p>학번, 이름, 이메일, 전화번호는 AI에 보내지 않아요. 보내기 전에 글 안의 연락처 같은 개인정보 모양은 가려요.</p>
          <p>지금은 Gemini 무료 등급을 써서, Google이 입력을 자기 서비스 개선에 쓸 수 있어요. 개인정보는 넣지 말아 주세요.</p>
          <p>짧은 시간에 너무 많이 요청하는 것을 막으려고 접속 주소(IP)를 서버 메모리에서 최대 10분만 써요. 저장하거나 기록으로 남기지 않아요.</p>
        </section>

        <section aria-labelledby="public-heading" className="space-y-3">
          <h2 id="public-heading" className={headingClass}>6. 공개 로드맵에서 보이는 것</h2>
          <p>로드맵을 공개하면 항목의 학기·종류·이름과 트랙·희망 진로만 다른 사람에게 보여요. 가져온 수는 숫자로만 보여요.</p>
          <p>졸업 후 5년 계획, 학기 목표, 완료 여부, 메모는 공개하지 않아요. 관리자도 비공개 로드맵 원본을 보지 않아요.</p>
        </section>

        <section aria-labelledby="usage-heading" className="space-y-3">
          <h2 id="usage-heading" className={headingClass}>7. 사용 기록</h2>
          <p>현재 길잡이가 따로 모으는 사용 기록은 없어요.</p>
          <p>다만 앱을 올려 둔 Vercel과 Supabase는 서비스 운영을 위해 접속 기록을 남길 수 있어요.</p>
        </section>

        <section aria-labelledby="deletion-heading" className="space-y-3">
          <h2 id="deletion-heading" className={headingClass}>8. 보관 기간과 지우는 방법</h2>
          {/* 임솔: 보관 기간을 결정한 뒤 채워 주세요. */}
          <p>보관 기간: (정하는 중)</p>
          <p>로그인하지 않고 저장한 정보는 <Link href="/me" className={linkClass}>내 정보</Link> 화면의 “이 기기에 저장된 내 정보 모두 지우기” 버튼으로 지울 수 있어요.</p>
          {/* 임솔: 로그인 계정 삭제 방법을 결정한 뒤 채워 주세요. */}
          <p>계정에 저장한 데이터는 같은 화면의 “내 계정 데이터 모두 지우기” 버튼으로 지울 수 있어요. 로그인 계정 자체를 없애는 방법: (정하는 중)</p>
        </section>

        <section aria-labelledby="revision-heading" className="space-y-3">
          <h2 id="revision-heading" className={headingClass}>9. 기준일과 바뀐 내용</h2>
          <p>기준일: <time dateTime="2026-12-28">2026년 12월 28일</time></p>
          <p>바뀐 내용: 저장 항목에 “전공 학점을 셀 트랙”을, 찾다에 접속 주소 사용 안내를 넣었어요.</p>
        </section>
      </div>
    </main>
  );
}
