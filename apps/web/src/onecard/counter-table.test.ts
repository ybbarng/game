import {
  isAttackCard,
  isJoker,
  ONECARD_DECK,
  type OnecardCard,
  suitOf,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import {
  COUNTER_COLUMNS,
  COUNTER_TABLE,
  type CounterVerdict,
  rowOf,
  rowRule,
} from "./counter-table";
import { counterScene, playableCards } from "./tutorial/lessons";

/** 이 사이트 기본 규칙의 받아치기(docs/42 12-1, 커리큘럼 입문 3). 엔진이 바뀌면 이 표와 어긋나 실패한다 */
const EXPECTED: Record<string, Record<string, CounterVerdict>> = {
  "2": { "2": "yes", A: "sameSuit", joker: "yes", other: "no" },
  A: { "2": "no", A: "yes", joker: "yes", other: "no" },
  joker: { "2": "no", A: "no", joker: "yes", other: "no" },
};

const ATTACKS = ONECARD_DECK.filter(isAttackCard);

/** 표가 말하는 값: 맨 위 `top` 위에 `card`로 받아칠 수 있나 */
function tableSays(top: OnecardCard, card: OnecardCard): boolean {
  const row = rowOf(top);
  const cell = row?.cells.find((c) => c.column.has(card));
  if (!cell) throw new Error(`${top} 위 ${card} 칸이 없다`);
  if (cell.verdict === "sameSuit")
    return !isJoker(top) && suitOf(card) === suitOf(top);
  return cell.verdict === "yes";
}

describe("받아치기 표", () => {
  it("맨 위 2·A·조커 세 줄, 받아칠 카드 2·A·조커·그 밖 네 칸이고 칸 값은 기본 규칙과 같다", () => {
    const table = Object.fromEntries(
      COUNTER_TABLE.map(({ row, cells }) => [
        row.id,
        Object.fromEntries(cells.map((c) => [c.column.id, c.verdict])),
      ]),
    );
    expect(table).toEqual(EXPECTED);
  });

  it("칸 종류는 덱 54장을 빠짐없이 한 번씩 나눈다(줄은 공격 카드 10장)", () => {
    for (const card of ONECARD_DECK)
      expect(COUNTER_COLUMNS.filter((c) => c.has(card))).toHaveLength(1);
    expect(ATTACKS).toHaveLength(10);
    for (const top of ATTACKS) expect(rowOf(top)).toBeDefined();
  });

  it("모든 공격 카드 × 모든 카드 짝에서 표의 값이 엔진의 낼 수 있는 카드(legalActions)와 같다", () => {
    let pairs = 0;
    for (const top of ATTACKS)
      for (const card of ONECARD_DECK) {
        if (card === top) continue;
        // 한 장만 들면 끝낼 수 없는 카드 규칙이 끼므로 공격 카드가 아닌 카드를 하나 더 든다
        const extra = card === "C3" ? "D4" : "C3";
        const playable = playableCards(counterScene(top, [card, extra]));
        expect(playable.has(card), `${top} 위 ${card}`).toBe(
          tableSays(top, card),
        );
        pairs++;
      }
    expect(pairs).toBe(10 * 53);
  });

  it("줄마다 받아칠 수 있는 카드를 한 문장으로 읽는다", () => {
    expect(COUNTER_TABLE.map(rowRule)).toEqual([
      "2 위에는 아무 2, 같은 무늬 A, 조커로 받아칠 수 있어요.",
      "A 위에는 아무 A, 조커로 받아칠 수 있어요.",
      "조커 위에는 조커로만 받아칠 수 있어요.",
    ]);
  });
});
