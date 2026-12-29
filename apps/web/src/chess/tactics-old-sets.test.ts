// @vitest-environment node
// 기존 전술 묶음 여덟(포크·핀·스큐어·발견 공격과 전술 더하기 넷): 대칭으로 같은 판·같은 정답 수를 두 문제로 세지 않는지, 수 겉모습
// 지름길(전술 더하기 둘째 묶음과 같은 표, 빼기 두 번까지)이 묶음 문제의 3분의 2 넘게 맞히지 못하는지 본다. 기준을 못 지키는 묶음은
// 이름 붙인 예외로 두고(고정 규칙 1절, docs/26 6절 「기존 전술 묶음 다시 고르기」, docs/map.json `board-chess-study` next), 기준
// 안으로 들어오면 예외를 지우라고 실패한다. 개념 짝(틀린 생각 술어)은 이 여덟에 아직 없다(같은 절).
import { type Move, parseFen, sanToMove } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { puzzleState, solutionMove } from "./study";
import { MORE_TACTIC_SET_IDS } from "./study-order";
import { chosenLine } from "./tactic-chosen-lines";
import { cleanProblems } from "./tactic-gain";
import { explainTactic } from "./tactics";
import {
  evenTradeHits,
  moveProblem,
  royalCheckHits,
  worstMoveShortcut,
} from "./tactics-ideas-suite";
import { answerKeys, boardKeys } from "./tactics-select-suite";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

/** 기존 전술 묶음(기물을 얻는 문제만, 이중 체크는 메이트 문제라 뺀다) */
const OLD_SET_IDS = [
  "fork",
  "pin",
  "skewer",
  "discovered",
  ...MORE_TACTIC_SET_IDS.filter((id) => id !== "double-check"),
];

const setOf = (id: string) =>
  (CHESS_PUZZLE_SETS.find((s) => s.id === id)?.puzzles ??
    []) as readonly TacticPuzzle[];

/**
 * 수 겉모습 지름길이 3분의 2 넘게 맞히는 묶음(이름 붙은 예외). 판을 처음 고를 때 지름길을 보지 않아, 정답이 거의 다 체크하는 수이거나
 * 「가장 비싼 기물을 잡는 수」다. 기물 셈에 걸린 문제를 다시 고를 때 지름길이 가장 작아지게 골라 핀·스큐어는 기준 안으로 들어왔다.
 * 나머지를 기준 안으로 들이려면 묶음 대부분을 바꿔야 해 따로 한다(지도 할 일)
 */
const SHORTCUT_OVER: Record<string, string> = {
  fork: "6.67/8: 「체크가 아닌 수 빼기 → 흑 기물을 가장 적게 노리는 수 빼기 → 가장 싼 기물을 옮기는 수」(정답이 모두 체크)",
  undermining:
    "7/8: 「잡지 않거나 가장 싼 기물을 잡는 수 빼기 → 체크가 아닌 수 빼기 → 가장 비싼 기물을 잡는 수」(정답이 모두 잡는 수)",
  interference:
    "6/8: 「체크가 아닌 수 빼기 → 가장 비싼 기물을 옮기는 수 빼기 → 가장 앞으로 나가는 수」(정답이 모두 체크)",
};

/**
 * 「값이 같은 기물끼리 바꾸는 잡기를 고른다」가 3분의 2 넘게 맞히는 묶음(이름 붙은 예외, 맞힌 수의 기대값). 첫 잡기가 본전인 것은 두
 * 전술의 뜻에 딸린 것이라(잡기만으로 이득이면 전술이 필요 없다) 판 몇 개를 바꾸는 것만으로는 없애기 어렵다(지도 할 일)
 */
const EVEN_TRADE_OVER: Record<string, string> = {
  undermining: "5.56/8",
  overload: "7.00/8",
};

/**
 * 기물 셈·주된 수순 기준이나 판 조건에 걸려 2026-12-13 다시 고른 문제(docs/26 6절 「기존 전술 묶음 다시 고르기」, bench
 * `tactics-reselect.strength.ts`). 이 문제들은 깔끔한 판 기준(`cleanProblems`)도 지킨다. trapped-4·clearance-4는 둘째 묶음 문제다.
 * discovered-8·9, overload-9, interference-9, intermezzo-9·10은 깊은 읽기에 걸린 문제를 2026-12-28 바꾼 것이다(docs/26 6절 「깊은 읽기」).
 * overload-10~13, intermezzo-11은 묶음의 지름길을 기준 안으로 줄이려고 바꾼 것이다(같은 절 「과부하·중간 수 다시 고르기」).
 * undermining-9, interference-10·11은 기물을 얻고도 지던 문제를 이기는 판으로 바꾼 것이다(같은 절 「기물을 얻고도 지는 판 바꾸기」).
 * interference-1·clearance-4는 깔끔한 판을 못 찾아 예외로 두었다가 2026-12-14 모양부터 짓는 판에서 다시 골랐다(`shaped-boards.test.ts`)
 */
const RESELECTED = [
  "fork-6",
  "pin-5",
  "pin-7",
  "skewer-2",
  "skewer-5",
  "skewer-6",
  "skewer-7",
  "discovered-2",
  "discovered-6",
  "discovered-8",
  "discovered-9",
  "undermining-7",
  "undermining-9",
  "overload-4",
  "overload-9",
  "overload-10",
  "overload-11",
  "overload-12",
  "overload-13",
  "interference-1",
  "interference-9",
  "interference-10",
  "interference-11",
  "intermezzo-4",
  "intermezzo-9",
  "intermezzo-10",
  "intermezzo-11",
  "trapped-4",
  "clearance-4",
];

describe("다시 고른 문제: 깔끔한 판", () => {
  const all = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
    (p): p is TacticPuzzle => p.kind === "tactic",
  );
  it.each(RESELECTED.map((id) => [id] as const))(
    "%s: 처음부터 공짜로 잡히는 백 기물·첫 받기의 공짜 잡기·승급 직전 폰이 없고, 전술과 상관없는 기물이 둘 이하이며, 중간 수는 체크부터 두는 까닭이 판에서 읽힌다",
    (id) => {
      const p = all.find((x) => x.id === id) as TacticPuzzle;
      const { position } = puzzleState(p);
      expect(
        cleanProblems(position, solutionMove(p), p.tactic, chosenLine(p)),
      ).toEqual([]);
    },
  );
});

describe("기존 전술 묶음: 판", () => {
  it("대칭으로 같은 판(폰이 없으면 돌리기·뒤집기 여덟, 있으면 좌우)을 두 문제로 세지 않고, 한 묶음 안의 대칭으로 같은 정답 수도 없다", () => {
    const seen = new Map<string, string>();
    const same: string[] = [];
    for (const id of OLD_SET_IDS) {
      const answers = new Map<string, string>();
      for (const p of setOf(id)) {
        for (const k of boardKeys(p.fen)) {
          const was = seen.get(k);
          if (was && was !== p.id) same.push(`${was}=${p.id} 판`);
          seen.set(k, p.id);
        }
        for (const k of answerKeys(p.fen, p.solution)) {
          const was = answers.get(k);
          if (was && was !== p.id) same.push(`${was}=${p.id} 정답 수`);
          answers.set(k, p.id);
        }
      }
    }
    expect([...new Set(same)]).toEqual([]);
  });
});

describe("기존 전술 묶음: 수 겉모습 지름길", () => {
  it.each(OLD_SET_IDS)(
    "%s: 가장 많이 맞히는 지름길이 묶음 문제의 3분의 2 넘게 맞히지 못하거나, 넘는 묶음은 이름 붙은 예외다",
    (id) => {
      const problems = setOf(id).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const worst = worstMoveShortcut(problems);
      expect(
        guessMissesEnough(worst.hits, problems.length),
        `${worst.name} ${worst.hits}`,
      ).toBe(!(id in SHORTCUT_OVER));
    },
  );

  it.each(OLD_SET_IDS)(
    "%s: 「값이 같은 기물끼리 바꾸는 잡기를 고른다」가 묶음 문제의 3분의 2 넘게 맞히지 못하거나, 넘는 묶음은 이름 붙은 예외이고 맞힌 수도 적힌 값과 같다",
    (id) => {
      const problems = setOf(id).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const hits = evenTradeHits(problems);
      const over = EVEN_TRADE_OVER[id];
      expect(guessMissesEnough(hits, problems.length), `${hits}`).toBe(!over);
      if (over) expect(`${hits.toFixed(2)}/${problems.length}`).toBe(over);
    },
  );

  it.each(OLD_SET_IDS)(
    "%s: 「흑 킹이나 퀸이 잡을 수 있는 칸에서 하는 체크」도, 나이트가 아닌 기물로 좁힌 것도 묶음 문제의 3분의 2 넘게 맞히지 못한다",
    (id) => {
      const problems = setOf(id).map((p) =>
        moveProblem(puzzleState(p).position, solutionMove(p)),
      );
      const hits = royalCheckHits(problems);
      expect(
        [hits.any, hits.notKnight].map((h) =>
          guessMissesEnough(h, problems.length),
        ),
        JSON.stringify(hits),
      ).toEqual([true, true]);
    },
  );
});

describe("기존 전술 묶음: 되잡지 않는 받기 해설", () => {
  it("되잡지 않는 받기 하나를 주된 수순으로 든 자료(옛 overload-4 판, Kh6)면, 해설이 되잡기가 더 나쁘고 백이 잡은 나이트를 그대로 가진다고 말한다", () => {
    const pos = parseFen("1Q6/1n5k/6b1/pr1n4/8/K1P5/R5B1/8 w - - 0 30");
    const text = explainTactic(
      pos,
      sanToMove(pos, "Bxd5") as Move,
      "overload",
      ["Kh6", "Bxb7"],
      { close: true, retake: ["Rxd5", "Qxb7+", "Kh6", "Qxd5"] },
    );
    // Kh6(640)과 Kg7(650)은 기물 점수로 같아 「가장 좋게」라고 하지 않는다(2026-12-14 HQ 리뷰, `LineMore.close`).
    // 되잡기가 왜 더 나쁜지의 수순은 tactic-line-text.test.ts가 본다
    expect(text.join(" ")).toContain("흑이 d5에서 되잡으면 더 잃어요.");
    expect(text.join(" ")).toContain(
      "흑이 킹(h7)을 h6으로 옮기면(Kh6), 백은 d5에서 잡은 흑 나이트를 그대로 가진 채 백 비숍(d5)이 흑 나이트(b7)를 잡아요(Bxb7).",
    );
    expect(text.join(" ")).not.toContain("가장 좋게");
  });
});
