/*
 * 하트 참가자: 방장 화면이 말하는 내가 넘긴 카드가 내가 고른 것인지 본다. 맞을 때만 받는 사람에게 카드를 여는 값을 건넨다.
 * 새로고침하며 고른 것을 다 남기지 못했을 수 있으면 방장을 짚지 않는다.
 */

/**
 * 이 게임에서 고르고 건넨 것을 기기가 얼마나 기억하나. `all` 새로고침한 적이 없다, `saved` 새로고침 전에 남긴 것을 이어받았다,
 * `partial` 다 남기지 못한 것을 안다
 */
export type Memory = "all" | "saved" | "partial";

/** 한 판에서 넘기려고 고른 자리들(고를 때마다 하나씩)과 이미 건넨 자리들 */
export interface PassNotes {
  picked: readonly (readonly number[])[];
  given: readonly number[] | null;
}

/** `give` 건넨다, `keep` 건네지 않고 짚지도 않는다, `blame` 방장을 짚는다 */
export type PassVerdict = "give" | "keep" | "blame";

export const samePass = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((slot) => b.includes(slot));

export function judgePass({
  told,
  count,
  dealtToMe,
  notes: { picked, given },
  memory,
}: {
  /** 방장 화면이 말하는 내가 넘긴 자리. 판이 끝날 때 모두 열려 자리 대신 진짜 카드가 적힌 것은 null */
  told: readonly (number | null)[];
  /** 규칙이 정한 넘기는 장수 */
  count: number;
  dealtToMe: (slot: number) => boolean;
  notes: PassNotes;
  memory: Memory;
}): PassVerdict {
  const slots = told.filter((slot) => slot !== null);
  if (slots.length < told.length) return "keep";
  if (
    slots.length !== count ||
    new Set(slots).size !== count ||
    !slots.every(dealtToMe)
  )
    return "blame";
  if (given) {
    if (samePass(given, slots)) return "give";
    return memory === "partial" ? "keep" : "blame";
  }
  if (picked.some((one) => samePass(one, slots))) return "give";
  if (memory === "partial") return "give";
  // 남긴 것에 고른 것이 하나도 없으면 이것을 적지 않던 화면이 남긴 것일 수 있다.
  return memory === "saved" && picked.length === 0 ? "give" : "blame";
}
