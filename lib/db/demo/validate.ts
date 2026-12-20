import type { RuleData } from "../../data/schemas";
import { profileSchema, roadmapSchema } from "../../roadmap/schema";
import type { DemoData } from "./generate";

const forbiddenKeys = new Set(["email", "studentId", "student_id", "phone", "phoneNumber", "phone_number", "fullName", "full_name", "affiliation"]);

function checkKeys(value: unknown, namedObjects: ReadonlySet<object>): void {
  if (Array.isArray(value)) {
    for (const child of value) checkKeys(child, namedObjects);
  } else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      // 스키마의 로드맵 제목·활동 이름만 허용한다. 사람의 name 필드는 허용하지 않는다.
      if (forbiddenKeys.has(key) || (key === "name" && !namedObjects.has(value))) {
        throw new Error(`예시 데이터에 금지된 개인정보 키가 있어요: ${key}`);
      }
      checkKeys(child, namedObjects);
    }
  }
}

export function validateDemoData(rules: RuleData, data: DemoData): void {
  // zod가 알 수 없는 키를 제거하기 전에 원본을 검사한다.
  const roadmaps = [...Object.values(data.scenarios).map(({ roadmap }) => roadmap), ...data.publicRoadmaps.map(({ roadmap }) => roadmap)];
  const namedObjects = new Set<object>();
  for (const roadmap of roadmaps) {
    namedObjects.add(roadmap);
    for (const item of roadmap.items) if (item.kind !== "course") namedObjects.add(item);
  }
  checkKeys(data, namedObjects);
  const ids = new Set<string>();
  const claimId = (id: string) => {
    if (ids.has(id)) throw new Error(`중복 ID가 있어요: ${id}`);
    ids.add(id);
  };
  for (const scenario of Object.values(data.scenarios)) profileSchema.parse(scenario.profile);
  const entries = [
    ...Object.values(data.scenarios).map(({ roadmap }) => ({ roadmap, publicEntry: false })),
    ...data.publicRoadmaps.map(({ roadmap, copyCount }) => {
      if (!Number.isSafeInteger(copyCount) || copyCount < 0) throw new Error("가져간 수가 올바르지 않아요");
      return { roadmap, publicEntry: true };
    }),
  ];
  for (const { roadmap: raw, publicEntry } of entries) {
    const roadmap = roadmapSchema.parse(raw);
    claimId(roadmap.id);
    if (roadmap.isPublic !== publicEntry) throw new Error("예시 로드맵의 공개 설정이 올바르지 않아요");
    const trackIds = [roadmap.track1Id, roadmap.track2Id].filter((id) => id !== null);
    if (new Set(trackIds).size !== trackIds.length || trackIds.some((id) => !rules.tracks.some((track) => track.track_id === id && track.status === "운영"))) {
      throw new Error("운영 중인 서로 다른 트랙만 사용할 수 있어요");
    }
    if (publicEntry && (roadmap.fiveYearPlan.some((entry) => entry.text || entry.chips.length) || roadmap.items.some((item) => "memo" in item))) {
      throw new Error("공개 예시에는 5년 계획 글·메모를 넣을 수 없어요");
    }
    const codes = new Set<string>();
    for (const item of roadmap.items) {
      claimId(item.id);
      if (item.kind !== "course") continue;
      if (codes.has(item.courseCode)) throw new Error(`중복 과목이 있어요: ${item.courseCode}`);
      codes.add(item.courseCode);
      if (!trackIds.includes(item.trackId)) throw new Error("로드맵 트랙에 없는 과목이에요");
      if (!rules.courses.some((row) => row.track_id === item.trackId && row.course_code === item.courseCode
        && row.course_name === item.courseName && row.credits === item.credits)) {
        throw new Error(`CSV와 다른 과목 코드·학점·과목명이 있어요: ${item.courseCode}`);
      }
    }
  }
}
