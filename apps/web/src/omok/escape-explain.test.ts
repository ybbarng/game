// 「금지에서 빠져나오기(흑)」 해설(escape.ts)이 금지 자리의 금지 이름(3·3·4·4·장목)에 맞게 말하는지 본다.
// 묶음 문제는 study-escape.test.ts가 본다. 여기서는 장면 고르기(escape-select.strength.ts, 2026-12-13)가 찾은 금지 노림 장면
// 87개 가운데 금지 자리가 장목·4·4인 장면(같은 판에서 이어진 장면은 하나만)을 판으로 두고, 해설이 말하는 꼴을 판에서 따로
// 센다(forbidden-shape-suite.ts). 해설에 넘기는 「정답」은 판의 둘 수 있는 수 가운데 방법 술어가 붙는 수 모두다: 이 장면들은
// 증명하지 않았으니 맞고 틀림이 아니라, 방법마다 해설 줄이 판과 맞는지만 본다.
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  pointAt,
  pointName,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { obj, topic } from "@/lib/josa";
import { toneProblems } from "@/study/tone";

import {
  answerGroups,
  escapeWaysOf,
  explainEscape,
  releaseAt,
  targetReason,
  targetStuck,
  trapLine,
} from "./escape";
import { boardFrom } from "./escape-select-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import { playable } from "./forced-win-suite";
import type { OmokPuzzle } from "./puzzles";

type Escape = Extract<OmokPuzzle, { kind: "escape" }>;

const points = (text: string) => text.split(" ");

/**
 * 금지 자리가 장목·4·4인 장면(흑-백 컴퓨터 단계/흩어 둔 첫 수/씨앗/둔 수). `aim`은 백이 넷을 만들 자리, `target`은 그 다섯 자리.
 * 87장면 가운데 금지 이름이 장목·4·4인 금지 자리는 여섯이다. 2-2/6/102의 40·42수째는 38수째와 같은 금지 자리(I7)가 이어진
 * 장면이라 38수째만 둔다. 2-2/6/725/32는 백이 I8에 두면 다섯 자리가 둘(열린 넷)이라 금지가 없어도 막을 수 없어, 금지 노림
 * 판이 아니고 흑의 지지 않는 수도 없다(해설을 낼 일이 없다)
 */
const SCENES = [
  {
    from: "2-2/6/102/38",
    black: points(
      "E11 J11 F10 I10 J10 G9 H9 I9 J9 G8 H8 J8 K8 K7 J6 K6 L6 M6 I5",
    ),
    white: points(
      "D12 J12 K12 H11 H10 F9 K9 I8 L8 F7 G7 J7 L7 I6 N6 J5 M5 J4 J3",
    ),
    aim: "H7",
    target: "I7",
    reason: "장목",
  },
  {
    from: "1-2/3/502/76",
    black: points(
      "B14 C14 D14 F14 I14 A13 F13 H13 I13 C12 G12 J12 L12 C11 D11 E11 F11 K11 B10 C10 G10 J10 K10 E9 F9 H9 I9 J9 K9 B8 G8 B7 E7 G7 I7 H6 F5 H5",
    ),
    white: points(
      "B15 J15 E14 H14 B13 C13 D13 E13 G13 M13 B12 D12 E12 F12 H12 B11 G11 H11 I11 E10 F10 H10 I10 L10 D9 G9 L9 C8 D8 E8 F8 H8 I8 K8 F7 H7 B6 G6",
    ),
    aim: "L8",
    target: "J8",
    reason: "4·4",
  },
  {
    from: "1-2/3/728/132",
    black: points(
      "E15 A14 D14 A13 C13 D13 E13 G13 H13 L13 A12 F12 J12 N12 A11 B11 D11 E11 G11 K11 D10 I10 J10 K10 M10 N10 A9 D9 F9 G9 I9 L9 M9 C8 E8 H8 I8 M8 D7 I7 K7 L7 M7 N7 B6 C6 F6 G6 H6 J6 C5 D5 H5 M5 N5 E4 F4 I4 K4 G3 H3 J3 N3 H2 J2 L2",
    ),
    white: points(
      "A15 C15 H14 L14 B13 F13 K13 B12 C12 D12 E12 L12 C11 F11 H11 I11 J11 L11 M11 A10 B10 C10 F10 G10 H10 L10 B9 C9 E9 H9 K9 B8 D8 F8 K8 L8 B7 C7 E7 F7 G7 H7 J7 O7 D6 E6 I6 L6 N6 O6 B5 E5 G5 J5 K5 L5 B4 G4 H4 L4 M4 I3 L3 G2 I2 K2",
    ),
    aim: "K6",
    target: "M6",
    reason: "장목",
  },
] as const;

const placed = (board: readonly Cell[], at: number, s: 1 | 2): Cell[] => {
  const next = [...board];
  next[at] = s;
  return next;
};

/** 장면을 해설에 넘길 문제 꼴로: 정답 = 방법 술어가 붙는 둘 수 있는 수 모두 */
function asPuzzle(s: (typeof SCENES)[number]): {
  puzzle: Escape;
  board: Cell[];
} {
  const board = boardFrom(s.black, s.white);
  const named = playable(board, 1, "renju")
    .filter(
      (at) =>
        escapeWaysOf(board, at, [pointAt(s.aim)], [pointAt(s.target)]).length >
        0,
    )
    .map(pointName);
  return {
    board,
    puzzle: {
      id: s.from,
      kind: "escape",
      within: 5,
      black: s.black,
      white: s.white,
      answers: named,
      aim: s.aim,
      target: s.target,
      traps: [],
    },
  };
}

const rows = SCENES.map((s) => [s.from, s] as const);

describe("장목·4·4 금지 자리의 해설", () => {
  it.each(rows)(
    "%s: 백이 노린 자리에 두면 사가 되고 그 다섯 자리가 적어 둔 금지이며, 첫 줄이 그 금지 이름을 말한다",
    (_id, s) => {
      const { puzzle, board } = asPuzzle(s);
      const afterAim = placed(board, pointAt(s.aim), 2);
      expect(fivePoints(afterAim, 2, "renju")).toEqual([pointAt(s.target)]);
      expect(targetReason(puzzle, board)).toBe(s.reason);
      // 금지 이름을 따로 센다: 장목은 흑 줄이 여섯 이상, 4·4는 사 둘
      const shape = shapeAt(afterAim, s.target);
      if (s.reason === "장목") expect(shape.longest).toBeGreaterThanOrEqual(6);
      else expect(fourCount(shape)).toBe(2);
      expect(explainEscape(puzzle, board)[0]).toContain(
        `흑에게 ${s.reason} 금지라 막을 수 없어요.`,
      );
    },
  );

  it.each(rows)(
    "%s: 3·3에만 맞는 말(4·3, 거짓 금지, 열린 셋)을 하지 않고, 해설 문장은 「~요.」로 끝난다",
    (_id, s) => {
      const { puzzle, board } = asPuzzle(s);
      const text = explainEscape(puzzle, board);
      for (const line of text) {
        expect(line).not.toContain("4·3");
        expect(line).not.toContain("거짓 금지");
        expect(line).not.toContain("열린 셋");
        expect(line).not.toContain("3·3");
      }
      expect(toneProblems(text)).toEqual([]);
    },
  );

  it.each(rows.filter(([, s]) => s.reason === "장목"))(
    "%s: 장목 자리는 흑이 둘 수 있는 어느 수 뒤에도 흑 줄이 여섯 이상인 금지로 남고, 해설이 그것을 말한다",
    (_id, s) => {
      const { puzzle, board } = asPuzzle(s);
      for (const r of playable(board, 1, "renju")) {
        if (r === pointAt(s.target)) continue;
        const after = placed(board, r, 1);
        const shape = shapeAt(after, s.target);
        expect(shape.longest, pointName(r)).toBeGreaterThanOrEqual(6);
        expect(shape.five, pointName(r)).toEqual([]);
        expect(
          forbiddenReason(after, pointAt(s.target), 1, "renju"),
          pointName(r),
        ).toBe("장목");
      }
      expect(targetStuck(puzzle, board)).toBe(true);
      expect(explainEscape(puzzle, board)[1]).toBe(
        `${s.target}에 흑이 두면 흑 돌이 여섯 이상 이어져요. 장목 자리는 다섯을 함께 만들 때만 둘 수 있는데, 이 판에서는 흑이 어디에 두어도 ${topic(s.target)} 흑의 다섯 자리가 되지 않아 금지가 풀리지 않아요.`,
      );
      // 장목 판의 정답 갈래는 노린 자리 차지뿐이다
      expect(answerGroups(puzzle, board).map((g) => g.way)).toEqual(
        puzzle.answers.length > 0 ? ["take"] : [],
      );
    },
  );

  it("4·4 판: 꼴 바꾸기 수 뒤 금지 자리는 사 하나이거나 다섯 자리이고, 해설이 수마다 그 꼴을 말한다", () => {
    const s = SCENES.find((x) => x.reason === "4·4");
    if (!s) throw new Error("4·4 장면이 없다");
    const { puzzle, board } = asPuzzle(s);
    const groups = answerGroups(puzzle, board);
    const text = explainEscape(puzzle, board);
    // 이 판에는 사 하나로 바꾸는 수(J13·F4)와 다섯 자리로 바꾸는 수(J11·G5, 흑이 J8을 다섯 자리로 하는 사를 만든다)가 함께 있다
    expect(
      groups.map((g) => `${g.way}/${g.release ?? ""}/${g.names.join("·")}`),
    ).toEqual(["take//L8", "reshape/four/J13·F4", "reshape/five/J11·G5"]);
    for (const g of groups) {
      if (g.way === "take") continue;
      const line = text.find((l) => l.startsWith(`${g.names.join("·")}:`));
      for (const name of g.names) {
        const shape = shapeAt(placed(board, pointAt(name), 1), s.target);
        if (g.release === "four") {
          expect(fourCount(shape), name).toBe(1);
          expect(shape.five, name).toEqual([]);
        } else expect(shape.five.length, name).toBeGreaterThan(0);
      }
      if (g.release === "four")
        expect(line).toContain(
          `${s.target}에 흑이 막으러 둘 때 사가 하나만 생겨요. 사가 하나면 4·4가 아니라`,
        );
      else
        expect(line).toContain(
          `${topic(s.target)} 흑의 다섯 자리가 돼요. 다섯을 만드는 수는 금지가 아니라, 백은 ${obj(s.target)} 먼저 막아야 해요.`,
        );
    }
  });

  it("4·4 판: 방법에 맞는데 지는 수를 짚는 줄도 금지 이름과 바뀐 꼴에 맞게 말한다", () => {
    const s = SCENES.find((x) => x.reason === "4·4");
    if (!s) throw new Error("4·4 장면이 없다");
    const { puzzle, board } = asPuzzle(s);
    const clause = (at: string) =>
      trapLine(puzzle, board, { at, white: s.aim, within: 5 });
    expect(releaseAt(board, pointAt("J13"), pointAt(s.target))).toBe("four");
    expect(clause("J13")).toContain(
      `흑이 J13에 두면 ${s.target}에 사가 하나만 생기게 바뀌지만,`,
    );
    expect(releaseAt(board, pointAt("G5"), pointAt(s.target))).toBe("five");
    expect(clause("G5")).toContain(
      `흑이 G5에 두면 ${topic(s.target)} 흑의 다섯 자리가 되지만,`,
    );
    expect(clause("L8")).toContain(
      "흑이 L8에 두면 백이 사를 만들 자리를 차지하지만,",
    );
  });
});
