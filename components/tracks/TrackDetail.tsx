import Link from "next/link";
import type { Competency, Course, Track } from "@/lib/data/schemas";
import { curriculumTerms, trackCompetencies, trackSources } from "@/lib/roadmap";
import CreateRoadmapButton from "./CreateRoadmapButton";

export default function TrackDetail({ track, competencies, courses }: { track: Track; competencies: Competency[]; courses: Course[] }) {
  const rows = trackCompetencies(competencies, track.track_id);
  const terms = curriculumTerms(courses, track.track_id);
  const hasCourses = courses.some((course) => course.track_id === track.track_id);
  const sources = trackSources(track, competencies, courses);

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-10 sm:py-16">
      <Link href="/find" className="inline-flex min-h-11 items-center rounded text-sm text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-4">트랙 찾기</Link>
      <header className="mt-5 min-w-0 [overflow-wrap:anywhere]">
        <h1 className="text-3xl font-bold text-emerald-950">{track.name}</h1>
        <p className="mt-3 text-sm text-slate-700">{track.college} · {track.day_night} · {track.status}</p>
      </header>
      {track.status === "모집중지" ? (
        <p className="mt-6 rounded-xl bg-amber-50 p-4 text-amber-950">지금은 새로 선택할 수 없는 트랙이에요</p>
      ) : (
        <div className="mt-6"><CreateRoadmapButton track={track} tracks={[track]} /></div>
      )}

      <section className="mt-10">
        <h2 className="text-xl font-bold">전공역량·관련 진로·자격증</h2>
        {rows.length === 0 ? <p className="mt-3 text-slate-600">아직 데이터가 없어요</p> : (
          <ul className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {rows.map((row, index) => (
              <li key={`${row.competency}-${index}`} className="grid min-w-0 gap-3 p-4 [overflow-wrap:anywhere] sm:grid-cols-3">
                <p><span className="font-semibold">역량 · </span>{row.competency}</p>
                <p><span className="font-semibold">관련 진로 · </span>{row.career}</p>
                {row.certificate ? <p><span className="font-semibold">자격증 · </span>{row.certificate}</p> : <span aria-hidden="true" />}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">학년·학기별 교육과정</h2>
        {!hasCourses ? <p className="mt-3 text-slate-600">이 트랙의 교육과정 데이터가 아직 없어요</p> : (
          <div className="mt-4 grid min-w-0 gap-4 sm:grid-cols-2">
            {terms.map((term) => (
              <section key={`${term.year}-${term.semester}`} className="min-w-0 rounded-xl border border-slate-200 p-4 [overflow-wrap:anywhere]">
                <h3 className="font-semibold">{term.label}</h3>
                {term.courses.length === 0 ? <p className="mt-3 text-sm text-slate-500">이 학기 과목 데이터가 없어요</p> : (
                  <ul className="mt-3 divide-y divide-slate-100">
                    {term.courses.map((course, index) => (
                      <li key={`${course.course_code}-${index}`} className="py-3 text-sm">
                        <p>{course.category} · {course.course_name}</p>
                        <p className="mt-1 text-slate-600">과목 코드 {course.course_code} · {course.credits}학점</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-bold">출처·기준일</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {sources.map((item, index) => (
            <li key={`${item.source}-${item.asOf}-${index}`} className="break-all">
              <a href={item.source} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded text-emerald-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">출처<span className="sr-only"> (새 탭)</span></a>
              <span className="ml-2 text-slate-600">기준일 {item.asOf}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
