import type { KitLoggedAction } from "@/game/kit";

/*
 * 끊긴 동안 컴퓨터가 내 자리를 대신 둔다. 기록에서 내가 고른 것과 컴퓨터가 고른 것을 세어, 컴퓨터만 둔 판과 게임을
 * 가린다(docs/13 「검증이 실패한 게임은 내 기록에 넣지 않는다」).
 */

/** 사람이 고르지 않는 행동: 넘기기, 그만두기, 시계가 남긴 것, 기기가 저절로 내는 값 */
const AUTOMATIC: ReadonlySet<string> = new Set([
  "continue",
  "retire",
  "timeout",
  // 윷놀이·은하의 던지기 값
  "reveal",
  "open",
  "unopened",
  "requestReveal",
  "bidReveal",
  "timeUp",
  // 숫자야구의 답
  "answer",
  // 원카드
  "raceEnd",
  "reshuffle",
  "claims",
]);

/** 무엇을 할지 고른 행동인가. 약속(`commit`)은 숫자야구에서만 사람이 고른 수다 */
export function isChoice(game: string, action: unknown): boolean {
  const { type } = action as { type: string };
  return type === "commit" ? game === "baseball" : !AUTOMATIC.has(type);
}

/** 한 자리에서 고른 것을 누가 골랐는지 센다 */
export class ChoiceCount {
  private mine = 0;
  private bot = 0;

  add(entry: KitLoggedAction<unknown>): void {
    if (entry.bot) this.bot++;
    else this.mine++;
  }

  /** 컴퓨터만 골랐다. 아무도 고른 것이 없으면(차례가 오지 않은 판) 아니다 */
  get botOnly(): boolean {
    return this.bot > 0 && this.mine === 0;
  }
}
