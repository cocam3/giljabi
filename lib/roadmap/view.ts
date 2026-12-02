import type { Track } from "@/lib/data/schemas";

export type NewRoadmapInput = {
  name: string;
  track1Id: string;
  track2Id: string | null;
  career: string;
};

export type NewRoadmapErrors = Partial<Record<keyof NewRoadmapInput, string>>;

export function validateNewRoadmapInput(
  input: NewRoadmapInput,
  tracks: Track[],
): { ok: true } | { ok: false; errors: NewRoadmapErrors } {
  const errors: NewRoadmapErrors = {};
  const name = input.name.trim();
  const career = input.career.trim();
  const track1 = tracks.find((track) => track.track_id === input.track1Id);

  if (!name) errors.name = "로드맵 이름을 입력해 주세요.";
  else if (name.length > 40) errors.name = "이름은 40자까지 입력할 수 있어요.";
  if (!track1) errors.track1Id = "운영 중인 트랙을 골라 주세요.";
  else if (track1.status !== "운영") errors.track1Id = "운영 중인 트랙만 고를 수 있어요.";
  if (input.track2Id !== null) {
    const track2 = tracks.find((track) => track.track_id === input.track2Id);
    if (!track2 || track2.status !== "운영") errors.track2Id = "운영 중인 트랙을 골라 주세요.";
    else if (track2.track_id === input.track1Id) errors.track2Id = "1트랙과 다른 트랙을 골라 주세요.";
  }
  if (career.length > 100) errors.career = "희망 진로는 100자까지 입력할 수 있어요.";
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors };
}
