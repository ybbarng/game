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
    "%s: 어디에 두어 틀려도 두 순서의 합과 차이가 안내에 나오고, 정답 곳의 다른 자리면 곳은 맞다고도 알린다",
    (_id, p) => {
      const { rev, big, small, revSum, bigSum, smallSum, gap } =
        compareStory(p);
      const answer = solutionOf(p);
      const [better, worse] = rev.spot.includes(answer)
        ? [rev, big]
        : [big, rev];
      for (const spot of spotsOf(p))
        for (const at of spot) {
          if (at === answer) continue;
          const told = endgameWrong(p, at);
          expect(told?.hint).toContain(`= ${revSum}점`);
          expect(told?.hint).toContain(`${big.label}만 ${bigSum}점`);
          // 작은 후수에 두었으면 두 순서의 차이가 아니라, 그 수가 정답보다 못한 만큼을 말한다
          const third = small.spot.includes(at);
          const top = Math.max(revSum, bigSum);
          expect(told?.hint).toContain(
            third
              ? `${better.label}부터가 ${small.label}부터보다 ${top - smallSum}점 나아요.`
              : `${better.label}부터가 ${worse.label}부터보다 ${gap}점 나아요.`,
          );
          expect(
            told?.hint.includes(
              `후수 ${small.label}부터 두면 흑은 ${small.label}만 ${smallSum}점`,
            ),
          ).toBe(third);
          expect(told?.text !== undefined).toBe(spot.includes(answer));
        }
      expect(rev.size + small.size).toBe(revSum);
    },
  );

  it.each(rows)(
    "%s: 푼 뒤 해설에 두 순서의 합과, 다른 곳부터 둘 때 잃는 점수, 끝까지 둔 수순이 나온다",
    (_id, p) => {
      const { revSum, bigSum, gap } = compareStory(p);
      const { board } = puzzleState(p);
      const text = explainSolved(p, board, solutionOf(p), 1).join("\n");
      expect(text).toContain(`= ${revSum}점이에요.`);
      expect(text).toContain(`${bigSum}점이에요.`);
      expect(text).toContain(`점이라 흑이 ${gap}점 손해예요.`);
      expect(text).toContain(
        (p.line ?? [])
          .map((at, i) => `${i % 2 === 0 ? "흑" : "백"} ${at}`)
          .join(", "),
      );
    },
  );
});
