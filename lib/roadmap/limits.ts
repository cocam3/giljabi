export const MAX_ROADMAPS = 20;
export const MAX_ROADMAP_ITEMS = 200;

export function exceedsLimit({ exists, roadmapCount, previousItemCount, nextItemCount }: {
  exists: boolean;
  roadmapCount: number;
  previousItemCount: number;
  nextItemCount: number;
}): boolean {
  return !exists && roadmapCount >= MAX_ROADMAPS
    || nextItemCount > MAX_ROADMAP_ITEMS && nextItemCount > previousItemCount;
}
