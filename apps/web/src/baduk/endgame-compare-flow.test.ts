// 끝내기 역끝내기냐 큰 후수냐(docs/23 바둑): 화면 판정과 틀린 뒤 안내를 본다(판 모양·셈·수순은 endgame-compare.test.ts).
import { pointName } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { endgameWrong } from "./endgame-wrong";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  judgeMove,
  PUZZLE_SIZE,
  puzzleState,
  solutionOf,
  spotsOf,
} from "./study";
import { compareStory, explainSolved } from "./study-explain";

type Endgame = Extract<BadukPuzzle, { kind: "endgame" }>;

const set = (BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-compare")
  ?.puzzles ?? []) as Endgame[];
const rows = set.map((p) => [p.id, p] as const);

describe("역끝내기냐 큰 후수냐: 화면 판정", () => {
  it.each(rows)(
    "%s: 정답에 두면 한 수로 풀리고, 다른 첫 수는 모두 틀린다",
    (_id, p) => {
      const state = puzzleState(p);
      for (const at of spotsOf(p).flat())
        expect(judgeMove(p, state, at, 0), pointName(at, PUZZLE_SIZE)).toBe(
          at === solutionOf(p) ? "solved" : "wrong",
        );
    },
  );

  it.each(rows)(
    "%s: 어디에 두어 틀려도 글자가 적힌 점에 둘 때의 두 순서 합이 안내에 나오고 어느 쪽이 나은지는 말하지 않으며, 정답 곳의 다른 자리면 곳은 맞다고도 알린다",
    (_id, p) => {
      const { rev, big, small, revSum, bigSum, smallSum } = compareStory(p);
      const answer = solutionOf(p);
      for (const spot of spotsOf(p))
        for (const at of spot) {
          if (at === answer) continue;
          const told = endgameWrong(p, at, puzzleState(p).board);
          expect(told?.hint).toContain(
            "글자가 적힌 점에 둔다고 치고 세어 봐요.",
          );
          expect(told?.hint).toMatch(/어느 쪽이 큰지 견줘 봐요\.$/);
          expect(told?.hint).toContain(`= ${revSum}점`);
          expect(told?.hint).toContain(
            `${big.label}에만 먼저 둬 ${bigSum}점이에요.`,
          );
          expect(told?.hint).not.toMatch(/나아요|이득|손해|커요|커서/);
          // 작은 후수에 두었으면 그 순서의 합도 보인다
          expect(
            told?.hint.includes(
              `후수 ${small.label}부터 두면 흑은 ${small.label}에만 먼저 둬 ${smallSum}점`,
            ),
          ).toBe(small.spot.includes(at));
          expect(told?.text !== undefined).toBe(spot.includes(answer));
        }
      expect(rev.size + small.size).toBe(revSum);
    },
  );

  it.each(rows)(
    "%s: 푼 뒤 해설의 첫 항목에 두 순서의 합과, 큰 쪽이 정답이라는 말이 나온다",
    (_id, p) => {
      const { rev, big, revSum, bigSum, revWins } = compareStory(p);
      const { board } = puzzleState(p);
      const text = explainSolved(p, board, solutionOf(p), 1)[0];
      expect(text).toContain(`= ${revSum}점, `);
      expect(text).toContain(`부터 두면 ${bigSum}점이에요.`);
      expect(text).toContain(
        revWins
          ? `${revSum}점이 더 커서 ${rev.label}(${p.solution})부터 막았어요.`
          : `${bigSum}점이 더 커서 ${big.label}(${p.solution})부터 뒀어요.`,
      );
    },
  );
});
