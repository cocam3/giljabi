import type { Profile, Roadmap, RoadmapItem } from "./schema";
import { termStatus, type TermKey, type TermStatus } from "./terms";
import { termLabel, visibleTermsWithItems } from "./view";

export type ChecklistGroupKey = "course" | "extracurricular" | "academic" | "external";

export interface ChecklistGroup {
  key: ChecklistGroupKey;
  label: string;
  items: RoadmapItem[];
}

export interface TermChecklist {
  term: TermKey;
  label: string;
  status: TermStatus;
  groups: ChecklistGroup[];
  total: number;
  done: number;
  credits: { planned: number; completed: number };
}

export function currentTermKey(profile: Profile): TermKey {
  return `${profile.currentYear}-${profile.currentSemester}`;
}

export function termChoices(roadmap: Roadmap, profile: Profile): TermKey[] {
  // 이번 학기는 항상 보이는 정규 학기라 별도로 추가할 필요가 없다.
  void profile;
  return visibleTermsWithItems(roadmap.showSeasonal, roadmap);
}

export function termChecklist(roadmap: Roadmap, term: TermKey, profile: Profile): TermChecklist {
  const status = termStatus(term, profile);
  if (status === null) {
    throw new Error("학기를 확인하려면 기본 정보가 필요해요.");
  }

  const groups: Record<ChecklistGroupKey, ChecklistGroup> = {
    course: { key: "course", label: "교과", items: [] },
    extracurricular: { key: "extracurricular", label: "비교과", items: [] },
    academic: { key: "academic", label: "학사제도", items: [] },
    external: { key: "external", label: "교외활동", items: [] },
  };
  const credits = { planned: 0, completed: 0 };
  let total = 0;
  let done = 0;

  for (const item of roadmap.items) {
    if (item.term !== term) continue;
    total++;
    if (item.completed) done++;
    if (item.kind === "course" || item.kind === "otherCourse") {
      groups.course.items.push(item);
      credits.planned += item.credits;
      if (item.completed) credits.completed += item.credits;
    } else {
      groups[item.kind].items.push(item);
    }
  }

  return {
    term,
    label: termLabel(term),
    status,
    groups: Object.values(groups).filter((group) => group.items.length > 0),
    total,
    done,
    credits,
  };
}

export function termProgressText(done: number, total: number): string {
  return total === 0 ? "이번 학기 계획 없음" : `${total}개 중 ${done}개 완료`;
}
