/*
 * 턴 게임(마이티·하트) 참가자가 방장의 사건을 어디까지 따를지 정한다. 사건은 게임 끝에 견주지 않지만 화면은 견주므로, 사건이
 * 화면보다 앞서면 따르지 않는다.
 */

/** 두 게임 화면에 모두 있는 것. 단계 이름은 게임마다 다르니 엔진의 타입을 넣어 쓴다 */
export interface ScreenAt<Phase extends string> {
  roundNumber: number;
  phase: Phase;
  trickIndex: number;
}

/** 방장이 보낸 사건이 그때의 화면과 맞지 않는다 */
export const EVENTS_AHEAD = "방장이 화면과 맞지 않는 진행을 보냈어요.";

/** 지금 판 다음 판이 시작했다는 사건을 따라도 되나 */
export function showsRound(
  screen: ScreenAt<string>,
  deal: number,
  started: number,
): boolean {
  return started === deal + 1 && started <= screen.roundNumber;
}

/** 이 턴을 누가 먹었다는 사건을 따라도 되나. 마지막 턴(`last`)이 시작했다는 것만 열쇠를 내게 한다 */
export function showsTrick(
  screen: ScreenAt<string>,
  won: number,
  last: number,
): boolean {
  return won + 1 < last || screen.trickIndex >= last;
}

/**
 * 마지막 턴(`last`)이 정말 시작했나: `seats` 자리가 그 앞 턴까지 낸 카드를 열쇠로 모두 확인했다. `players`는 확인한 카드마다 낸
 * 자리다. 몇 자리인지는 규칙에서 온다. 화면의 단계와 남은 사람은 방장이 적은 것이라 보지 않는다
 */
export function everyonePlayed(
  players: Iterable<number>,
  seats: number,
  last: number,
): boolean {
  const count = new Map<number, number>();
  for (const seat of players) count.set(seat, (count.get(seat) ?? 0) + 1);
  return [...count.values()].filter((n) => n >= last).length >= seats;
}
