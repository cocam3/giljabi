"use client";

import { useState } from "react";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import ClearDataSection from "./ClearDataSection";
import ProfileForm from "./ProfileForm";
import AccountSection from "./AccountSection";

export default function ProfileClient() {
  const repository = useRoadmapRepository();
  const [formVersion, setFormVersion] = useState(0);

  if (!repository) return <p className="mt-8 text-sm text-slate-600">불러오는 중…</p>;

  return (
    <div className="mt-8 space-y-10">
      <AccountSection dataVersion={formVersion} onChanged={() => setFormVersion((version) => version + 1)} />
      <ProfileForm key={formVersion} repository={repository} />
      <ClearDataSection onCleared={() => setFormVersion((version) => version + 1)} />
    </div>
  );
}
