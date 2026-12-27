import Link from "next/link";
import type { Track } from "@/lib/data/schemas";

/** 트랙 상세 위에 두는 다른 트랙 바로가기. 학교 데이터에 있는 트랙만 보여 준다. */
export default function TrackSwitcher({ tracks, currentId }: { tracks: readonly Track[]; currentId: string }) {
  return (
    <nav aria-label="다른 트랙 보기" className="border-b border-line bg-white">
      <ul className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3 sm:px-8">
        {tracks.map((track) => {
          const current = track.track_id === currentId;
          return (
            <li key={track.track_id} className="shrink-0">
              <Link
                href={`/tracks/${encodeURIComponent(track.track_id)}`}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${current ? "border-brand bg-brand text-white" : "border-line text-ink hover:border-brand hover:text-brand"}`}
              >
                {track.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
