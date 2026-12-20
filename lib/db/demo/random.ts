// 호출마다 독립적인 상태를 갖는다. 외부 난수·시각에 의존하지 않는다.
export function createRandom(seed: number): () => number {
  if (!Number.isSafeInteger(seed)) throw new Error("시드는 안전한 정수여야 해요");
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

export function pick<T>(random: () => number, values: readonly T[]): T {
  if (!values.length) throw new Error("고를 항목이 없어요");
  return values[randomInt(random, 0, values.length - 1)];
}

export function shuffle<T>(random: () => number, values: readonly T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(random, 0, index);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
