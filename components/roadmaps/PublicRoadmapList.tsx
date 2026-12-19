"use client";

import { useSearchParams } from "next/navigation";
import { useRef } from "react";
import type { Track } from "@/lib/data/schemas";
import PublicRoadmapResults from "./PublicRoadmapResults";

export default function PublicRoadmapList({ tracks, notices }: { tracks: Track[]; notices: string[] }) {
  const params = useSearchParams();
  const navigationFocusRef = useRef<string | null>(null);
  const query = new URLSearchParams();
  for (const key of ["trackA", "trackB", "career", "type"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return <PublicRoadmapResults key={query.toString()} query={query.toString()} tracks={tracks} notices={notices} navigationFocusRef={navigationFocusRef} />;
}
