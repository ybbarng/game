// 「금지로 이기기(백)」·「금지에서 빠져나오기(흑)」 문제(docs/60-curriculum-omok.md 3-3)를 본다.
// 무거운 증명(상대의 모든 응수, 금지가 없는 규칙과 견주기)은 bench(forbidden-play.strength.ts)가 돌려
// forbidden-play-proof.json에 남긴다. 여기서는 그 기록이 지금 문제·지금 소스로 만든 것인지와,
// 해설이 말하는 사실(어느 자리가 무슨 금지인지, 몇 개가 이어지는지)을 판에서 다시 센다.
import {
  type Cell,
  fivePoints,
  forbiddenReason,
  pointName,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";
import {
  forbiddenPlaySourceCount,
  forbiddenPlaySourceHash,
} from "./forbidden-play-hash-suite";
import PROOF from "./forbidden-play-proof.json";
import { proofKey } from "./forbidden-play-proof-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import { FORBIDDEN_PLAY_PUZZLES, OMOK_PUZZLE_SETS } from "./puzzles";
import {
  escapeThreatLine,
  explainSolved,
  forbiddenPlayKills,
  judgeMove,
  mainLine,
  meOf,
  puzzleState,
} from "./study";

const rows = FORBIDDEN_PLAY_PUZZLES.map((p) => [p.id, p] as const);
const whites = FORBIDDEN_PLAY_PUZZLES.filter((p) => p.asWhite);
const escapes = FORBIDDEN_PLAY_PUZZLES.filter((p) => p.escape);
const WORDS: Record<number, string> = {
  2: "둘",
  3: "셋",
  4: "넷",
  6: "여섯",
  7: "일곱",
  8: "여덟",
};

/** `line`(백·흑 번갈아)을 `upto`번째 수까지 둔 판 */
function playedUpTo(
  start: readonly Cell[],
  line: readonly number[],
  upto: number,
): Cell[] {
  const board = [...start];
  line.slice(0, upto + 1).forEach((at, i) => {
    board[at] = i % 2 === 0 ? 2 : 1;
  });
  return board;
}

describe("문제 묶음", () => {
  it("금지로 이기기는 8~10문제, 빠져나오기는 6~8문제이고 두 묶음이 수 배우기에 있다", () => {
    expect(whites.length).toBeGreaterThanOrEqual(8);
    expect(whites.length).toBeLessThanOrEqual(10);
    expect(escapes.length).toBeGreaterThanOrEqual(6);
    expect(escapes.length).toBeLessThanOrEqual(8);
    const ids = OMOK_PUZZLE_SETS.flatMap((s) => s.puzzles.map((p) => p.id));
    for (const p of FORBIDDEN_PLAY_PUZZLES) expect(ids).toContain(p.id);
  });

  it("금지로 이기기는 흑의 금지 세 가지(3·3·4·4·장목)를 모두 쓴다", () => {
    const reasons = new Set(
      whites.flatMap((p) => forbiddenPlayKills(p).map((k) => k.reason)),
    );
    expect([...reasons].sort()).toEqual(["3·3", "4·4", "장목"].sort());
  });

  it.each(rows)(
    "%s: 내가 둘 차례(백이면 흑이 하나 많다)이고, 아무도 바로 다섯을 만들 수 없다",
    (_id, p) => {
      const state = puzzleState(p);
      expect(state.blackSeat).toBe(meOf(p) === 1 ? 0 : 1);
      expect(fivePoints(state.board, 1, "renju")).toEqual([]);
      expect(fivePoints(state.board, 2, "renju")).toEqual([]);
    },
  );
});

describe("증명 기록(bench)", () => {
  it("기록이 지금 소스로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(forbiddenPlaySourceCount()).toBe(7);
    expect(PROOF.source).toBe(forbiddenPlaySourceHash());
  });

  it("기록이 지금 문제 모두를 차례대로 덮고, 어느 문제에도 걸림이 없다", () => {
    expect(PROOF.puzzles.map((r) => r.key)).toEqual(
      FORBIDDEN_PLAY_PUZZLES.map(proofKey),
    );
    expect(PROOF.puzzles.filter((r) => r.problems.length > 0)).toEqual([]);
  });

  it.each(rows)(
    "%s: 이기는 첫 수는 정답 하나, 상대의 모든 응수에 실패 0, 흑에게 금지가 없으면 백이 이기지 못한다",
    (_id, p) => {
      const r = PROOF.puzzles.find((x) => x.key === proofKey(p));
      expect(r?.firsts).toEqual([p.solution]);
      expect(r?.faster).toEqual([]);
      expect(r?.failures).toBe(0);
      expect(r?.nodes).toBeGreaterThan(0);
      expect(r?.winsWithoutForbidden).toBe(false);
      expect(r?.kills.length).toBeGreaterThan(0);
      expect(r?.kills.every((k) => k.blockedIfPlayable)).toBe(true);
      if (p.escape) expect(r?.threat).toBe(p.escape);
    },
  );
});

describe("해설이 말하는 금지 자리", () => {
  it.each(rows)(
    "%s: 짚은 자리는 그 판에서 흑에게 금지이고, 해설의 까닭(열린 셋 둘·사 둘·이어진 돌 수)을 판에서 다시 센다",
    (_id, p) => {
      const start = [...puzzleState(p).board];
      const line = p.asWhite ? mainLine(p) : escapeThreatLine(p);
      const text = explainSolved(p).join("\n");
      const kills = forbiddenPlayKills(p);
      expect(kills.length).toBeGreaterThan(0);
      for (const k of kills) {
        const board = playedUpTo(start, line, line.indexOf(k.by));
        if (k.via !== undefined) board[k.via] = 2;
        expect(forbiddenReason(board, k.at, 1, "renju")).toBe(k.reason);
        const shape = shapeAt(board, pointName(k.at));
        // 해설 문장: 「(자리)…흑이 두면 (판에서 센 모양) 금지」
        const count = (n: number) =>
          n === 2 ? "둘" : `둘 넘게\\(${WORDS[n]}\\)`;
        const said =
          k.reason === "3·3"
            ? `열린 셋이 ${count(shape.openThrees.length)} 생겨 3·3`
            : k.reason === "4·4"
              ? `사가 ${count(fourCount(shape))} 생겨 4·4`
              : `흑 돌이 ${WORDS[shape.longest]} 이어져 장목`;
        if (k.reason === "3·3")
          expect(shape.openThrees.length).toBeGreaterThanOrEqual(2);
        if (k.reason === "4·4")
          expect(fourCount(shape)).toBeGreaterThanOrEqual(2);
        if (k.reason === "장목")
          expect(shape.longest).toBeGreaterThanOrEqual(6);
        const name = pointName(k.at);
        // 다음 넷을 노리는 줄(next)은 금지 이름만, 까닭은 그 넷을 실제로 둔 줄(five)이 말한다.
        expect(text).toMatch(
          k.kind === "next"
            ? new RegExp(
                `그 넷을 막을 ${name}[은는] 흑에게 ${k.reason} 금지 자리`,
              )
            : new RegExp(
                `${name}[은는] 흑이 두면 ${said} 금지|${name}에 두면 ${said} 금지`,
              ),
        );
        if (k.kind === "next")
          expect(kills.some((f) => f.kind === "five" && f.at === k.at)).toBe(
            true,
          );
      }
    },
  );
});

describe("연습 판정", () => {
  it.each(rows)(
    "%s: 바른 수순을 연습 판정에 물으면 마지막 수만 「다섯」, 그 앞은 「다음」이다",
    (_id, p) => {
      const line = mainLine(p);
      expect(line).toHaveLength(2 * p.moves - 1);
      const board = [...puzzleState(p).board];
      const me = meOf(p);
      line.forEach((move, i) => {
        if (i % 2 === 0) {
          expect(judgeMove(p, board, move, i / 2)).toBe(
            i === line.length - 1 ? "solved" : "next",
          );
          board[move] = me;
        } else board[move] = me === 1 ? 2 : 1;
      });
    },
  );

  it.each(rows)("%s: 정답이 아닌 첫 수는 틀렸다고 한다", (_id, p) => {
    const { board } = puzzleState(p);
    const solution = mainLine(p)[0];
    const wrong = board.findIndex((c, at) => c === 0 && at !== solution);
    expect(judgeMove(p, board, wrong, 0)).toBe("wrong");
  });
});
