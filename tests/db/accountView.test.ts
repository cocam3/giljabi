import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_UNAVAILABLE_MESSAGE, accountErrorMessage, copyRoadmap, countUploadRoadmaps, meResponseToStatus, planUpload, uploadErrorMessage } from "@/lib/db/accountView";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { createLocalRepository, createRoadmap, roadmapSchema, type Roadmap } from "@/lib/roadmap";

const originalId = "10000000-0000-4000-8000-000000000001";
const itemId = "10000000-0000-4000-8000-000000000002";
const now = new Date("2026-12-03T00:00:00.000Z");
function ids() {
  let index = 10;
  return vi.fn(() => `20000000-0000-4000-8000-${String(index++).padStart(12, "0")}`);
}
function fixture(name = "가짜 계획"): Roadmap {
  const roadmap = createRoadmap({ name, track1Id: "FAKE-T01", track2Id: null, career: "테스트" }, { id: originalId, now: new Date("2026-12-01T00:00:00.000Z") });
  return { ...roadmap, isPublic: true, termGoals: { "1-1": "가짜 학기 목표" }, items: [{ id: itemId, term: "1-1", kind: "external", category: "기타", name: "가짜 활동", completed: true, memo: "비공개 메모" }], fiveYearPlan: [{ chips: ["취업"], text: "비공개 계획" }, ...roadmap.fiveYearPlan.slice(1)] };
}

describe("로드맵 복사", () => {
  it("로드맵·모든 항목 ID와 시각을 새로 만들고 비공개로 복사한다", () => {
    const source = fixture();
    const before = structuredClone(source);
    const makeId = ids();
    const copy = copyRoadmap(source, makeId, now);
    expect(copy.id).not.toBe(source.id);
    expect(copy.items[0].id).not.toBe(source.items[0].id);
    expect(makeId).toHaveBeenCalledTimes(2);
    expect(copy).toMatchObject({ name: "가짜 계획 복사본", isPublic: false, createdAt: now.toISOString(), updatedAt: now.toISOString(), fiveYearPlan: source.fiveYearPlan });
    expect(copy.items[0]).toMatchObject({ completed: true, memo: "비공개 메모" });
    expect(copy.termGoals).toEqual(source.termGoals);
    copy.fiveYearPlan[0].text = "수정";
    copy.items[0].memo = "수정";
    expect(source).toEqual(before);
  });

  it.each([37, 38, 40])("%s자 이름은 접미사를 포함한 40자로 줄인다", (length) => {
    expect(copyRoadmap(fixture("가".repeat(length)), ids(), now).name).toBe("가".repeat(36) + " 복사본");
  });

  it.each(["😀".repeat(20), "가".repeat(35) + "😀가가가"]) ("이모지 이름을 UTF-16 쌍 중간에서 자르지 않는다: %s", (name) => {
    const copy = copyRoadmap(fixture(name), ids(), now);
    expect(copy.name.length).toBeLessThanOrEqual(40);
    expect(copy.name.endsWith(" 복사본")).toBe(true);
    expect(copy.name.isWellFormed()).toBe(true);
    expect(roadmapSchema.safeParse(copy).success).toBe(true);
  });

  it("저장해도 기존 대표는 바뀌지 않는다", async () => {
    const repo = createLocalRepository({ storage: { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 } });
    const source = fixture();
    await repo.saveRoadmap(source);
    await repo.saveRoadmap(copyRoadmap(source, ids(), now));
    expect(await repo.getPrimaryRoadmapId()).toBe(source.id);
  });
});

describe("올리기 계획", () => {
  it("빈 목록은 저장할 것이 없다", () => {
    expect(planUpload([], [])).toEqual({ toUpload: [], skipped: 0 });
  });

  it("같은 ID는 내용이 달라도 건너뛰며 덮어쓰지 않는다", () => {
    const source = fixture();
    const account = { ...source, name: "계정에 남길 내용" };
    const makeId = ids();
    expect(planUpload([source], [account], makeId)).toEqual({ toUpload: [], skipped: 1 });
    expect(makeId).not.toHaveBeenCalled();
    expect(account.name).toBe("계정에 남길 내용");
  });

  it("유효한 UUID는 유지하고 공개를 해제하며 원본을 바꾸지 않는다", () => {
    const source = fixture();
    const before = structuredClone(source);
    const makeId = ids();
    const plan = planUpload([source], [], makeId);
    expect(plan.toUpload[0]).toEqual({ ...source, isPublic: false });
    expect(makeId).not.toHaveBeenCalled();
    plan.toUpload[0].fiveYearPlan[0].chips.push("시험");
    expect(source).toEqual(before);
  });

  it("옛 로드맵 ID와 항목 ID만 UUID로 바꾼다", () => {
    const source = fixture(); source.id = "old-roadmap"; source.items[0].id = "old-item";
    const makeId = ids();
    const plan = planUpload([source], [], makeId);
    expect(plan.toUpload[0].id).toBe("20000000-0000-4000-8000-000000000010");
    expect(plan.toUpload[0].items[0].id).toBe("20000000-0000-4000-8000-000000000011");
    expect(source.id).toBe("old-roadmap");
    expect(source.items[0].id).toBe("old-item");
  });

  it("로드맵 ID가 UUID여도 옛 항목 ID를 바꾼다", () => {
    const source = fixture(); source.items[0].id = "old-item";
    const plan = planUpload([source], [], ids());
    expect(plan.toUpload[0].id).toBe(originalId);
    expect(plan.toUpload[0].items[0].id).not.toBe("old-item");
  });

  it("재시도 계획은 이미 저장된 UUID를 건너뛴다", () => {
    const source = fixture(); source.id = "old-roadmap";
    const first = planUpload([source], [], ids());
    expect(planUpload(first.toUpload, first.toUpload, ids())).toEqual({ toUpload: [], skipped: 1 });
  });

  it("혼합 목록과 중복된 로컬 ID를 한 번만 올린다", () => {
    const source = fixture();
    const other = { ...source, id: "old-roadmap" };
    const plan = planUpload([source, other, other], [source], ids());
    expect(plan.toUpload).toHaveLength(1);
    expect(plan.skipped).toBe(2);
  });
});

describe("인증 응답 변환", () => {
  it.each([
    [{ loggedIn: true, isAdmin: false }, { status: "loggedIn", isAdmin: false, devMode: false }],
    [{ loggedIn: true, isAdmin: true, devMode: true }, { status: "loggedIn", isAdmin: true, devMode: true }],
    [{ loggedIn: false, isAdmin: false, devMode: true }, { status: "loggedOut", isAdmin: false, devMode: true }],
    [{ loggedIn: false, isAdmin: true }, { status: "loggedOut", isAdmin: false, devMode: false }],
  ])("%j → %j", (response, expected) => {
    expect(meResponseToStatus(response)).toEqual(expected);
  });
  it.each([null, undefined, { error: "설정 없음" }, { loggedIn: "true", isAdmin: false }, { loggedIn: true }, { loggedIn: true, isAdmin: false, devMode: "true" }])("잘못된 응답 %j는 unavailable", (response) => {
    expect(meResponseToStatus(response)).toEqual({ status: "unavailable", isAdmin: false, devMode: false });
  });
});

describe("올리기 안내", () => {
  it("계정에 없는 고유 ID만 세며 미리 UUID를 만들지 않는다", () => {
    const existing = fixture();
    const pending = { ...existing, id: "old-id" };
    expect(countUploadRoadmaps([existing, pending, pending], [existing])).toBe(1);
    expect(countUploadRoadmaps([existing], [existing])).toBe(0);
    expect(countUploadRoadmaps([], [])).toBe(0);
    expect(countUploadRoadmaps([pending], [])).toBe(1);
  });

  it("unauthorized는 다시 로그인하라는 문구를 보여 준다", () => {
    expect(uploadErrorMessage(new RoadmapStorageError("unauthorized"), 1)).toBe("로그인이 풀렸어요. 다시 로그인해 주세요");
  });

  it("그 밖의 실패는 부분 성공 수와 재시도 안내를 유지한다", () => {
    expect(uploadErrorMessage(new RoadmapStorageError("unavailable"), 2)).toBe("2개를 올린 뒤 완료하지 못했어요. 다시 누르면 이미 올린 로드맵은 건너뛰어요.");
  });
});

describe("계정 읽기 오류 안내", () => {
  const fallbacks = ["올릴 로드맵을 확인하지 못했어요.", "계정의 로드맵 수를 확인하지 못했어요. 다시 시도해 주세요."];

  it.each(fallbacks)("%s: unauthorized는 기존의 다시 로그인 안내를 쓴다", (fallback) => {
    expect(accountErrorMessage(new RoadmapStorageError("unauthorized"), fallback)).toBe("로그인이 풀렸어요. 다시 로그인해 주세요");
  });

  it.each(fallbacks)("%s: 그 밖의 오류는 원래 안내를 유지한다", (fallback) => {
    for (const cause of [new RoadmapStorageError("unavailable"), new RoadmapStorageError("invalid"), new Error("unauthorized"), { code: "unauthorized" }, null]) {
      expect(accountErrorMessage(cause, fallback)).toBe(fallback);
    }
  });

  it("연결 실패 안내는 수정 내용이 이 기기에만 남는다고 알려 준다", () => {
    expect(ACCOUNT_UNAVAILABLE_MESSAGE).toBe("지금은 계정에 연결할 수 없어요. 이 기기에 저장하며 계속 쓸 수 있어요. 지금 고친 내용은 이 기기에만 남고 계정에는 올라가지 않아요.");
  });
});
