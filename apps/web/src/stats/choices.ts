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
  // 원카드. 외침 묶음(`claims`)은 `chooser`가 안을 본다
  "raceEnd",
  "reshuffle",
  "claims",
]);

/** 무엇을 할지 고른 행동인가. 약속(`commit`)은 숫자야구에서만 사람이 고른 수다 */
export function isChoice(game: string, action: unknown): boolean {
  const { type } = action as { type: string };
  return type === "commit" ? game === "baseball" : !AUTOMATIC.has(type);
}

/**
 * 이 기록에서 `seat` 자리의 것을 누가 골랐나. 그 자리에서 고른 것이 없으면 null이다. 은하에서 결정 시간이 지나 방장 시계가
 * 대신 정한 행동(`late`)도 컴퓨터가 고른 것이다. 원카드 온라인의 외침과 잡기는 여러 자리의 것이 한 묶음(`claims`)으로 온다
 */
export function chooser(
  game: string,
  seat: number,
  entry: KitLoggedAction<unknown>,
): "me" | "bot" | null {
  const { type, late, shouts } = entry.action as {
    type: string;
    late?: true;
    shouts?: readonly { seat: number }[];
  };
  if (type === "claims")
    return shouts?.some((shout) => shout?.seat === seat) ? "me" : null;
  if (entry.seat !== seat || !isChoice(game, entry.action)) return null;
  return entry.bot || late ? "bot" : "me";
}

/** 한 자리에서 고른 것을 누가 골랐는지 센다 */
export class ChoiceCount {
  private mine = 0;
  private bot = 0;

  add(who: ReturnType<typeof chooser>): void {
    if (who === "bot") this.bot++;
    else if (who === "me") this.mine++;
  }

  /** 컴퓨터만 골랐다. 아무도 고른 것이 없으면(차례가 오지 않은 판) 아니다 */
  get botOnly(): boolean {
    return this.bot > 0 && this.mine === 0;
  }
}
