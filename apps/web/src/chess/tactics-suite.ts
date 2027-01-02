// 전술 문제 증명 시험 틀(tactics.test.ts·tactics-more-*.test.ts가 함께 쓴다). 파일마다 2초 안쪽이 되게 전술을 나눠 부른다.
import { evaluate, MATE, see } from "@game/chess-ai";
import {
  legalMoves,
  type Move,
  moveToSan,
  squareName,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { MATERIAL_GAIN_PLIES, MATERIAL_MATE } from "./material-line";
import { CHESS_PUZZLE_SETS, type ChessPuzzle } from "./puzzles";
import { judgeMove, puzzleState, solutionMove } from "./study";
import {
  atMost,
  explainFacts,
  exposedAfter,
  gainProblems,
  hangingAtStart,
  lureGainProblems,
  promotionGuardProblems,
  scoreAfter,
  stalemateReplies,
} from "./tactic-gain";
import {
  explainTactic,
  openedLines,
  TACTIC_NAMES,
  type Tactic,
  tacticsOf,
} from "./tactics";
import { OTHER_READINGS } from "./tactics-ideas-suite";
import MATERIAL_CHECKED from "./tactics-material-checked.json";
import {
  tacticsMaterialSourceCount,
  tacticsMaterialSourceHash,
} from "./tactics-material-hash-suite";

type TacticPuzzle = Extract<ChessPuzzle, { kind: "tactic" }>;

/** 잡는 수가 정답인 전술. 잡기 손익(SEE)이 0 이하여야 한다(공짜·이득 잡기가 아니다) */
const CAPTURING: readonly Tactic[] = ["undermining", "overload"];

/**
 * 정의상 잡는 수가 정답인 전술(엑스레이: 흑 기물 너머 지킴을 믿고 잡기, 데스페라도: 잡힐 기물로 먼저 잡기). 잡기 손익의 조건은
 * 모양 판정(`tactics.ts`)이 정하고, 이득이 모양에서 나오는지는 개념 짝 시험(`tactics-ideas.test.ts`)이 본다
 */
const TAKING: readonly Tactic[] = ["xray", "desperado"];

/**
 * 이 전술들의 문제가 모양대로이고, 엔진으로 읽으면 정답만 기물을 얻는지 본다.
 * only: 정답이 그 전술 판정에만 걸리고 열린 길(`openedLines`)도 없는지까지 본다(전술 더하기 묶음, docs/26 6절)
 * material: 판 값(기물 + 자리 값) 차와 함께, 기물 값만 센 탐색으로도 흑이 어떻게 받든 폰 둘 이상 얻는지, 그 주된 수순에서 전술이
 * 말하는 이득이 일어나는지 본다(자리 값으로 기준을 채우지 않는다, `materialGain`·`lineProblems`). 기물을 얻는 전술 묶음 모두가 쓴다
 */
export function tacticSuite(
  kinds: readonly Tactic[],
  only = false,
  material = false,
) {
  const puzzles = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).filter(
    (p): p is TacticPuzzle => p.kind === "tactic" && kinds.includes(p.tactic),
  );
  const rows = puzzles.map((p) => [p.id, p] as const);

  describe(`체스 전술 문제: ${kinds.map((k) => TACTIC_NAMES[k]).join("·")}`, () => {
    it("전술마다 문제가 있다", () => {
      expect([...new Set(puzzles.map((p) => p.tactic))].sort()).toEqual(
        [...kinds].sort(),
      );
    });

    it.each(rows)(
      "%s: 정답 수가 문제가 말하는 전술 모양이고, 공짜 기물을 잡는 수가 아니다",
      (_id, p) => {
        const { position } = puzzleState(p);
        const move = solutionMove(p);
        if (CAPTURING.includes(p.tactic))
          // 그 칸에서 서로 잡고 되잡기를 끝까지 이어 가면 백은 잡기만으로 얻는 것이 없다
          expect(see(position.board, move)).toBeLessThanOrEqual(0);
        else if (!TAKING.includes(p.tactic))
          expect(position.board[move.to]).toBe("");
        const found = [
          ...new Set(tacticsOf(position, move).map((s) => s.tactic)),
        ];
        if (only) {
          // 다른 전술 판정에는 걸리지 않고, 옮긴 기물이 비켜 열린 길로 새로 노리는 흑 기물도 없다
          expect(found).toEqual([p.tactic]);
          expect(openedLines(position, move).map(squareName)).toEqual([]);
        } else expect(found).toContain(p.tactic);
        expect(explainTactic(position, move, p.tactic)[0]).toContain(
          `(${TACTIC_NAMES[p.tactic]})`,
        );
      },
    );

    if (only || material)
      it.each(rows)(
        "%s: 해설에 쓴 사실(누가 무엇을 지키는지, 지키는 기물 없이 노려지는지, 남아서 잡을 수 있는지, 킹 앞에 묶인 기물이 움직일 수 없는지)이 판과 맞다",
        (_id, p) => {
          const { position } = puzzleState(p);
          expect(explainFacts(position, solutionMove(p), p.tactic)).toEqual([]);
        },
      );

    // 고르기 도구(`tactics-select-suite.ts` `candidateOf`)와 같은 조건: 엑스레이도 흑이 되잡지 않는 받기를 따로 세므로
    // 지키는 기물 없애기·과부하처럼 `gainProblems`를 본다
    if (only)
      it.each(
        rows.filter(([, p]) => [...CAPTURING, "xray"].includes(p.tactic)),
      )(
        "%s: 처음부터 공짜로 노려진 흑 기물이 없고, 흑이 어떻게 되잡아도 이득은 판정이 짚은 대상에서 나온다",
        (_id, p) => {
          const { position } = puzzleState(p);
          expect(hangingAtStart(position)).toEqual([]);
          expect(gainProblems(position, solutionMove(p), p.tactic)).toEqual([]);
        },
      );

    if (only)
      it.each(rows.filter(([, p]) => p.tactic === "decoy"))(
        "%s: 이득은 끌려온 기물을 노리는 수의 대상을 잡아서 난다",
        (_id, p) => {
          const { position } = puzzleState(p);
          expect(lureGainProblems(position, solutionMove(p))).toEqual([]);
        },
      );

    it.each(rows)(
      "%s: 엔진으로 읽으면 정답이 기물을 확실히 얻고(폰 둘 이상), 다른 수는 폰 둘 이상 못하다",
      (_id, p) => {
        const { position } = puzzleState(p);
        const solution = solutionMove(p);
        // 정답 수만 정확한 값을 읽는다
        const best = scoreAfter(position, solution);
        // 메이트 문제가 아니다(메이트가 되면 전술이 아니라 메이트 문제다).
        expect(Math.abs(best)).toBeLessThan(MATE / 2);
        expect(best - evaluate(position.board, "w")).toBeGreaterThanOrEqual(
          200,
        );
        // 다른 모든 수는 정답보다 폰 둘 이상 못하다(곧 정답이 가장 좋은 수이고 2등과 200 이상 차이)
        const others = legalMoves(position).filter(
          (m) => moveToSan(position, m) !== p.solution,
        );
        expect(others.length).toBeGreaterThan(0);
        const close = others
          .filter((m) => !atMost(position, m, best - 200))
          .map((m) => moveToSan(position, m));
        expect(close).toEqual([]);
      },
    );

    // 기물 셈은 문제 하나에 몇 초 걸려 bench(tactics-material.strength.ts)가 세고 기록(tactics-material-checked.json)을 남긴다.
    // 단위 시험은 기록이 지금 소스·문제 판으로 센 것인지와 기록의 값을 본다
    if (material)
      it("기물 셈 기록은 지금 소스 지문과 문제 판·정답·주된 수순으로 센 것이다", () => {
        expect(tacticsMaterialSourceCount()).toBe(9);
        expect(MATERIAL_CHECKED.source).toBe(tacticsMaterialSourceHash());
        const now = rows.map(([, p]) => [
          p.id,
          p.fen,
          p.solution,
          p.line,
          p.more ?? null,
          !!p.picked,
        ]);
        const recorded = rows.map(([id]) => {
          const c = MATERIAL_CHECKED.cases.find((x) => x.id === id);
          const picked = !!c && "picked" in c;
          return [id, c?.fen, c?.solution, c?.line, c?.more, picked];
        });
        expect(recorded).toEqual(now);
      });

    if (material)
      it.each(rows)(
        `%s: 기물 값만 세어 ${MATERIAL_GAIN_PLIES}수 앞까지 모든 받기와 그 뒤 잡기 끝까지 읽어도 정답이 기물을 폰 둘 이상 얻고 메이트로 끝나지 않으며, 흑이 어떻게 받아도 전술이 노린 기물을 잡는 백 수가 폰 둘 이상에 닿고(기록), 해설이 그 주된 수순을 말한다`,
        (id, p) => {
          const c = MATERIAL_CHECKED.cases.find((x) => x.id === id);
          expect(c?.gain).toBeGreaterThanOrEqual(200);
          expect(c?.gain).toBeLessThan(MATERIAL_MATE / 2);
          expect(c?.problems).toEqual([]);
          // 해설이 자료의 주된 수순을 한 줄로 말한다(탐색 없이 셀 수 있어 여기서 본다)
          const { position } = puzzleState(p);
          const text = explainTactic(
            position,
            solutionMove(p),
            p.tactic,
            p.line,
            p.more,
          );
          expect(
            text.some(
              (t) =>
                t.includes(`(${p.line?.[0]})`) &&
                t.includes(p.line?.[1] ?? "?"),
            ),
          ).toBe(true);
          // 흑이 되찾는 수와 다른 받기도 해설이 수로 말한다(자료가 탐색과 같은지는 기록의 `problems`가 본다)
          const said = [
            ...(p.more?.regain ?? []),
            ...(p.more?.others ?? []).map(([r]) => r),
          ].filter((san) => !text.join(" ").includes(san));
          expect(said).toEqual([]);
        },
      );

    if (material)
      it.each(rows)(
        "%s: 처음부터 공짜로 노려진 흑 기물이 없고(중간 수 말고), 정답은 7번째 가로줄 폰의 승급으로도 풀리는 수가 아니며, 흑의 받기가 백을 바로 스테일메이트로 만들지 않고, 정답·주된 수순이 승급이 가까운 흑 폰의 길을 열지 않으며, 갇힌 기물은 정답 뒤 흑이 잡아 이득을 보는 백 기물도 없다",
        (_id, p) => {
          const { position } = puzzleState(p);
          // 중간 수는 「지금 잡으면 이득인 흑 기물」을 두고 체크부터 하는 전술이라 그 기물이 공짜일 수 있다(모양 판정이 본다)
          if (p.tactic !== "intermezzo")
            expect(hangingAtStart(position)).toEqual([]);
          expect(
            OTHER_READINGS.promotion.blind(position, solutionMove(p)),
          ).toBe(false);
          // 흑의 받기가 백을 바로 스테일메이트로 만들지 않는다(스테일메이트 덕에 얻는 판이 아니다)
          expect(stalemateReplies(position, solutionMove(p))).toEqual([]);
          // 정답·주된 수순이 승급이 가까운 흑 폰을 막던 백 기물을 떼지 않는다
          expect(
            promotionGuardProblems(position, solutionMove(p), p.line),
          ).toEqual([]);
          if (p.tactic === "trapped")
            expect(exposedAfter(position, solutionMove(p))).toEqual([]);
        },
      );

    it("정답이 아닌 수는 틀린 것이고, 정답이면 바로 푼 것이다", () => {
      for (const p of puzzles) {
        const state = puzzleState(p);
        const answer = solutionMove(p);
        const wrong = legalMoves(state.position).find(
          (m) => moveToSan(state.position, m) !== p.solution,
        );
        expect(judgeMove(p, state, answer, 0)).toBe("solved");
        expect(judgeMove(p, state, wrong as Move, 0)).toBe("wrong");
      }
    });
  });
}
