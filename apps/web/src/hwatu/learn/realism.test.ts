// 화투 공용 「실제 판에서 나올 수 있는 장면」 판정(realism.ts)이 잡을 것을 잡고, 나올 수 있는 배치는 통과시키는지 본다.
import { cardOf, HWATU_DECK } from "@game/hwatu";
import { describe, expect, it } from "vitest";

import {
  boardProblems,
  flowProblems,
  gostopMovable,
  lastTurnProblems,
  monthCountProblems,
  pairGostopPlainPi,
} from "./realism";

const ALL = HWATU_DECK.map((c) => c.id);
const rest = (...used: string[][]) =>
  ALL.filter((id) => !used.flat().includes(id));

describe("달마다 먹은 패", () => {
  it("한 사람이 짝(둘)이나 넷을 먹은 배치는 통과하고, 홀수 장은 잡는다", () => {
    expect(boardProblems({ captured: [["01g", "01p"], []] })).toEqual([]);
    expect(
      boardProblems({ captured: [["01g", "01p", "01q", "01r"], []] }),
    ).toEqual([]);
    expect(boardProblems({ captured: [["08g"], ["04p", "04q"]] })).toEqual([
      "8월 먹은 패 1장",
    ]);
    expect(boardProblems({ captured: [["08g", "08p", "08q"], []] })).toEqual([
      "8월 먹은 패 3장",
    ]);
  });

  it("고스톱은 피 받기로 피만 옮겨 간다: 피는 다른 자리에 있어도 되고, 피가 아닌 카드는 먹은 자리에 남는다", () => {
    const g = (captured: string[][]) =>
      boardProblems({ captured, movable: gostopMovable });
    // 4월 열끗과 4월 피를 내가 먹었고, 그 피를 상대가 받아 갔다
    expect(g([["04a"], ["04p"]])).toEqual([]);
    // 둘을 먹었는데 피가 아닌 카드(열끗·띠)가 두 자리에 있다: 나올 수 없다
    expect(g([["05a"], ["05r"]])).toEqual([
      "5월 2장을 먹었는데 옮겨 갈 수 없는 카드가 2자리에 1·1장",
    ]);
    // 넷을 두 사람이 둘씩 먹었다: 피가 아닌 카드가 두 자리에 하나씩이면 된다
    expect(
      g([
        ["05a", "05p"],
        ["05r", "05q"],
      ]),
    ).toEqual([]);
    // 넷 가운데 피가 아닌 카드 셋(12월 광·열끗·띠)이 두 자리에 둘·하나로 나뉘어도 되고, 쌍피는 어느 자리에 있어도 된다
    expect(
      g([
        ["12g", "12a"],
        ["12r", "12d"],
      ]),
    ).toEqual([]);
    expect(g([["12g", "12a", "12r"], ["12d"]])).toEqual([]);
  });

  it("민화투는 아무것도 옮겨 가지 않는다: 사람마다 한 달에 0·2·4장", () => {
    expect(
      boardProblems({
        captured: [
          ["01g", "01p"],
          ["01q", "01r"],
        ],
      }),
    ).toEqual([]);
    expect(
      boardProblems({ captured: [["01g", "01p", "01q"], ["01r"]] }),
    ).toEqual(["1월 4장을 먹었는데 옮겨 갈 수 없는 카드가 2자리에 3·1장"]);
    expect(boardProblems({ captured: [["02a"], ["02p"]] })).toEqual([
      "2월 2장을 먹었는데 옮겨 갈 수 없는 카드가 2자리에 1·1장",
    ]);
  });
});

describe("일부 자리만 보이는 장면(partial)", () => {
  it("고스톱 한 사람 먹은 패의 8월 광 하나는 된다: 짝이던 피를 다른 사람이 받아 갔다", () => {
    expect(
      boardProblems({
        captured: [["08g", "01g", "01r"]],
        movable: gostopMovable,
        partial: true,
      }),
    ).toEqual([]);
  });

  it("민화투 한 사람 먹은 패의 8월 광 하나는 안 된다: 피도 옮겨 가지 않아 짝이 어디에도 없다", () => {
    expect(boardProblems({ captured: [["08g"]], partial: true })).toEqual([
      "8월 먹은 패를 다른 자리가 채워도 짝이 맞지 않는다",
    ]);
  });

  it("보이는 세 자리에 12월 광·열끗·띠가 하나씩이면 누가 더 먹어도 안 된다", () => {
    expect(
      boardProblems({
        captured: [["12g"], ["12a"], ["12r"]],
        movable: gostopMovable,
        partial: true,
      }),
    ).toEqual(["12월 먹은 패를 다른 자리가 채워도 짝이 맞지 않는다"]);
  });
});

describe("고스톱 보통 피 다시 나누기", () => {
  // 종류별 장수로만 짠 정산 장면(이긴 사람 광 넉 장·홍단·띠, 진 사람 비광·보통 피 일곱·5월 열끗)과 진 사람에게 더한 12월 띠·7월 열끗
  const before = [
    ["01g", "03g", "08g", "11g", "01r", "02r", "03r", "09r", "10r"],
    [
      "12g",
      "04p",
      "04q",
      "05p",
      "05q",
      "06p",
      "06q",
      "07p",
      "05a",
      "12r",
      "07a",
    ],
  ];
  const counts = (pile: readonly string[]) =>
    ["gwang", "animal", "ribbon"].map(
      (k) => pile.filter((id) => cardOf(id).kind === k).length,
    );

  it("보통 피의 달을 맞추지 않은 정산 장면은 공용 판정에 걸리고, 다시 나눈 장면은 지난다", () => {
    expect(
      boardProblems({ captured: before, movable: gostopMovable }),
    ).not.toEqual([]);
    const after = pairGostopPlainPi(before);
    expect(boardProblems({ captured: after, movable: gostopMovable })).toEqual(
      [],
    );
  });

  it("자리마다 피가 아닌 카드와 쌍피는 그대로, 보통 피 장수도 그대로다(바뀌는 것은 보통 피의 달뿐)", () => {
    const after = pairGostopPlainPi(before);
    for (const [seat, pile] of before.entries()) {
      const now = after[seat] ?? [];
      expect(now.filter((id) => !/[pq]$/.test(id)).sort()).toEqual(
        pile.filter((id) => !/[pq]$/.test(id)).sort(),
      );
      expect(now.filter((id) => /[pq]$/.test(id))).toHaveLength(
        pile.filter((id) => /[pq]$/.test(id)).length,
      );
      expect(counts(now)).toEqual(counts(pile));
    }
  });

  it("짝을 맞출 수 없으면 오류를 낸다: 12월 광 하나는 보통 피로 짝을 맞출 수 없다", () => {
    expect(() => pairGostopPlainPi([["12g", "01p"], []])).toThrow(
      /짝이 맞게 나눌 수 없다/,
    );
  });
});

describe("판 전체", () => {
  it("판 전체를 주면 48장을 모두 쓰고 겹친 카드가 없어야 한다", () => {
    const mine = ["01g", "01p"];
    expect(boardProblems({ captured: [mine, []], others: rest(mine) })).toEqual(
      [],
    );
    expect(
      boardProblems({ captured: [mine, []], others: rest(mine).slice(1) }),
    ).toEqual(["판 전체 47장"]);
    expect(
      boardProblems({ captured: [mine, ["01g"]], others: rest(mine) }),
    ).toContain("겹친 카드");
  });

  it("판의 마지막 차례에 남은 카드는 달마다 짝수다", () => {
    expect(lastTurnProblems(["01p", "06q", "01g", "06p"])).toEqual([]);
    expect(lastTurnProblems(["01p", "06q", "10r", "01g", "06p"])).toEqual([
      "마지막 차례에 남은 10월 1장",
    ]);
  });
});

describe("판 흐름", () => {
  it("한 자리의 달 수는 먹을 기회 수까지: 넘으면 잡고, 옮겨 온 피의 달은 세지 않는다", () => {
    const pile = ["01g", "01p", "02a", "02p", "03g", "03p"];
    expect(monthCountProblems([pile], [3])).toEqual([]);
    expect(monthCountProblems([pile], [2])).toEqual([
      "0번 자리가 먹을 기회 2번에 3달",
    ]);
    // 고스톱: 받아 온 4월 피는 달 수에 넣지 않는다
    expect(monthCountProblems([[...pile, "04p"]], [3], gostopMovable)).toEqual(
      [],
    );
  });

  it("바닥 + 먹은 패 = 처음 바닥 + 낸·뒤집은 카드: 맞으면 통과하고 어긋나면 잡는다", () => {
    expect(
      flowProblems({ floor: 6, captured: 12, firstFloor: 6, played: 12 }),
    ).toEqual([]);
    expect(
      flowProblems({ floor: 6, captured: 6, firstFloor: 6, played: 12 }),
    ).toEqual(["바닥 6장 + 먹은 패 6장 ≠ 처음 바닥 6장 + 낸·뒤집은 카드 12장"]);
  });
});
