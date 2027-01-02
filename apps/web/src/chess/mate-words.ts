/**
 * 메이트 문제의 안내와 틀린 수 글. 남은 수(지금 둘 수를 넣어 센다)마다 맞는 말이 달라 한곳에 둔다.
 * 판마다 참인지는 mate-words.test.ts가 엔진으로 본다
 */
import { inCheck, legalMoves, type Position } from "@game/chess-engine";

/** 메이트까지 남은 수를 말로 */
const COUNT: Record<number, string> = { 2: "두 수", 3: "세 수" };

/** 스테일메이트가 된 수의 글. 기본 엔드게임 연습(endgame-words.ts)도 쓴다 */
export const STALEMATE = {
  status: "스테일메이트예요. 비겼어요.",
  hint: "흑이 체크가 아닌데 둘 수 있는 수가 하나도 없으면 비겨요. 체크가 아닌 수를 두기 전에는, 흑이 둘 수 있는 수가 하나라도 남는지 찾아봐요.",
};

/** 메이트 문제의 안내. `at`은 지금까지 둔 내 수 */
export function matePrompt(mateIn: number, at: number): string {
  const left = mateIn - at;
  if (mateIn === 1) return "한 수로 체크메이트하세요.";
  if (left === 1) return "이제 체크메이트하세요.";
  return at === 0
    ? `${COUNT[left]} 만에 메이트: 첫 수를 두세요.`
    : `메이트까지 ${COUNT[left]}: 다음 수를 두세요.`;
}

/**
 * 메이트 문제의 틀린 수 글과 도움말. `after`는 그 수를 둔 판, `at`은 그 앞에 둔 내 수.
 * 앞 수는 체크인 문제도 아닌 문제도 있다. 어느 쪽인지 드러나지 않게 도움말을 똑같이 둔다
 */
export function mateWrong(
  mateIn: number,
  at: number,
  after: Position,
): { status: string; hint: string } {
  if (legalMoves(after).length === 0 && !inCheck(after.board, "b"))
    return STALEMATE;
  const left = mateIn - at;
  if (left === 1)
    return {
      status: "메이트가 아니에요.",
      hint: "체크하면서, 흑이 킹을 피할 수도, 사이를 막을 수도, 체크한 기물을 잡을 수도 없는 수를 찾아요.",
    };
  const next = left === 2 ? "다음 수에" : `그다음 ${COUNT[left - 1]} 안에`;
  return {
    status: `그 수로는 ${at > 0 ? "남은 " : ""}${COUNT[left]} 안에 메이트할 수 없어요.`,
    hint: `수를 두기 전에 흑이 둘 수 있는 답을 하나씩 떠올려요. 어느 답에도 ${next} 메이트할 수 있어야 해요. 체크하는 수와 체크하지 않는 수를 모두 봐요.`,
  };
}
