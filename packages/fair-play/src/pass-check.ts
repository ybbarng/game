/** 하트 참가자: 방장 화면이 말하는 내가 넘긴 카드가 내가 고른 것인지 본다 */
import type { PassKept } from "./protocol";

/** 한 판에서 내가 고르고 건넨 자리들 */
export interface PassNotes {
  /** 고를 때마다 하나씩. 이 판에서 고른 것을 기기가 모르면 null */
  picked: readonly (readonly number[])[] | null;
  given: readonly number[] | null;
  /** 건넨 기기. 건네지 않았거나 기기가 모르면 null */
  givenTo: number | null;
  /** 새로고침하기 전에 시작해 탭에서 이어받은 판이다 */
  restored: boolean;
  /** 이어받은 기록을 얼마나 믿을 수 있나. 이어받지 않았거나 예전 자리면 null */
  kept: PassKept | null;
  /** 이 판에서 받은 카드를 열어 봤다. 이어받은 것 없이 돌아온 판에서는 열쇠가 달라 열리지 않는다 */
  opened: boolean;
}

/** `give` 건넨다, `keep` 건네지 않고 짚지도 않는다, `blame` 방장을 짚는다 */
export type PassVerdict = "give" | "keep" | "blame";

export const samePass = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((slot) => b.includes(slot));

export function judgePass({
  told,
  count,
  dealtToMe,
  to,
  notes: { picked, given, givenTo, restored, kept, opened },
  saveLost,
}: {
  /** 방장 화면이 말하는 내가 넘긴 자리. 판이 끝날 때 모두 열려 자리 대신 진짜 카드가 적힌 것은 null */
  told: readonly (number | null)[];
  /** 규칙이 정한 넘기는 장수 */
  count: number;
  dealtToMe: (slot: number) => boolean;
  /** 지금 받을 기기 */
  to: number;
  notes: PassNotes;
  /** 새로고침 전에 탭에 다 남기지 못했다 */
  saveLost: boolean;
}): PassVerdict {
  const slots = told.filter((slot) => slot !== null);
  if (slots.length === 0 && told.length === count) return "keep";
  if (
    slots.length < told.length ||
    slots.length !== count ||
    new Set(slots).size !== count ||
    !slots.every(dealtToMe)
  )
    return "blame";
  const lost = kept === "lost";
  const partial = kept === null && saveLost && restored;
  if (given) {
    if (samePass(given, slots))
      return givenTo === null || givenTo === to ? "give" : "keep";
    return lost || partial ? "keep" : "blame";
  }
  if (lost) return "keep";
  if (picked === null || partial) return "give";
  if (!opened) return "keep";
  if (picked.some((one) => samePass(one, slots))) return "give";
  return kept === "cut" ? "keep" : "blame";
}
