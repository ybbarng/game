import { type PlayerView, scoreRound } from "@game/mighty-engine";

/** 아무도 0 밑으로 내려가지 않는 돈. 이 돈으로 점수를 다시 매기면 자리마다 오간 돈이 그대로 남는다 */
const PLENTY = 1_000_000;

/**
 * 이 화면의 판이 시작할 때 자리별 돈. 판 중간을 보지 못하고 연 화면(이어하기, 다시 들어온 방, 다시 보기)이 쓴다.
 * 끝난 판은 화면에 있는 결과로 엔진의 점수 계산을 다시 해 거꾸로 센다. 돈이 0이 된 사람이 있으면 누가 얼마를 덜 냈는지
 * 화면에 없어 빈 목록이다
 */
export function roundStartMoney(view: PlayerView): number[] {
  const { result, declarer, goal, history, money } = view;
  if (!result) return [...money];
  if (declarer === null || !goal || !history || money.some((m) => m <= 0))
    return [];
  const scored = history.scored.reduce((sum, n) => sum + n, 0);
  const again = scoreRound({
    rules: view.rules,
    goal,
    players: view.players,
    declarer,
    friend: view.friend,
    noFriendDeclared: view.friendDeclaration?.kind === "none",
    scoredBySeat: history.scored,
    discardedPoints: result.rulingPoints + result.oppositionPoints - scored,
    money: money.map(() => PLENTY),
  });
  return money.map((m, seat) => m - ((again.money[seat] ?? PLENTY) - PLENTY));
}
