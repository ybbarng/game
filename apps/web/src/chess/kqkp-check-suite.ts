// 시험 도우미(bench `kqkp.strength.ts`에서만 불러 쓴다): 「퀸 대 폰」 표와 연습·문제 확인.
// 기물 넷 표를 여러 벌 만들어 몇 분 걸린다. 결과는 `kqkp-checked.json`에 남기고 단위 시험이 그 기록과 지금 소스를 견준다.
import {
  buildKqkpSlice,
  KQKP,
  KQKP_SIZE,
  kqkpBoard,
  kqkpExactSlice,
  kqkpShallowSlice,
  type QpLine,
  qpDefense,
  qpFind,
  qpLineText,
  qpPlanLine,
  qpPlay,
  qpStart,
  qpValue,
  setKqkpTable,
  type TbBoard,
  type TbMove,
  tbIndex,
  tbOutcome,
  tbTable,
  tbValid,
} from "@game/chess-ai";
import { squareAt } from "@game/chess-engine";

import { QP_CASES, qpKingNear } from "./kqkp-cases";
import { QP_DRILL_TEXTS, QP_SOURCE } from "./kqkp-drills";
import { qpDrillLines, qpSourceLine } from "./kqkp-lesson";

/** 판을 표 판으로(칸 이름) */
const board = (
  stm: "w" | "b",
  wk: string,
  q: string,
  bk: string,
  p: string,
): TbBoard => ({
  stm,
  wk: squareAt(wk),
  bk: squareAt(bk),
  a: squareAt(q),
  b: squareAt(p),
});

/** 정확한 표(백이 이기는 표와 흑이 이기는 표)로 판의 결과 */
function outcome(s: TbBoard): "win" | "draw" | "loss" {
  const o = tbOutcome(KQKP, s);
  if (o === "draw") return "draw";
  return o.winner === "w" ? "win" : "loss";
}

/**
 * 영어 위키백과 「Queen versus pawn endgame」의 판과 결과: [이름, 차례, 백 킹, 퀸, 흑 킹, 흑 폰, 결과].
 * 폰이 3번째 가로줄(흑 쪽에서 센 6번째 줄)인 판도 있어 기물 넷 전체 표로 본다
 */
export const QP_KNOWN: readonly (readonly [
  string,
  "w" | "b",
  string,
  string,
  string,
  string,
  "win" | "draw",
])[] = [
  ["가운데 폰, 흑 차례(18수 수순)", "b", "b7", "d8", "d2", "e2", "win"],
  ["가운데 폰, 백 킹 d5가 퀸 길을 막음", "w", "d5", "c8", "d2", "e2", "draw"],
  ["비숍 폰, 흑 킹 d3(1.Qg5)", "w", "h5", "g8", "d3", "c2", "win"],
  ["룩 폰, 백 킹 b7", "w", "b7", "d8", "b2", "a2", "draw"],
  ["비숍 폰, 백 킹 e4", "w", "e4", "d8", "b2", "c2", "draw"],
  ["롤리 1763", "w", "g4", "g3", "d1", "c2", "win"],
  ["비숍 폰 f2, 백 킹 e5", "w", "e5", "g8", "e2", "f2", "win"],
  ["반 벨리–레코 1996", "w", "h7", "g8", "a1", "c2", "draw"],
  ["룩 폰, 백 킹 e3(1.Qd2+)", "w", "e3", "d8", "b2", "a2", "win"],
  ["폰 6번째 줄, 흑 차례", "b", "a8", "c8", "f2", "f3", "win"],
  ["폰 6번째 줄, 백 킹이 퀸을 막음", "w", "g7", "b7", "c1", "c3", "draw"],
  ["호로비츠 1957, 백 차례", "w", "g7", "h7", "a1", "c3", "win"],
  ["호로비츠 1957, 흑 차례", "b", "g7", "h7", "a1", "c3", "draw"],
];

const FILES = "abcdefgh";
const sqName = (x: number, r: number) => `${FILES[x]}${r}`;
const steps = (a: number, b: number) =>
  Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));

/**
 * 폰 세로줄마다 이기는 판 비율: 흑 폰이 2번째 가로줄, 흑 킹이 폰 옆 구석 쪽(같은 가로줄이나 1번째 가로줄, 룩 폰은 안쪽),
 * 백 킹이 폰에서 킹 걸음 5 이상, 퀸은 아무 칸, 백 차례인 놓일 수 있는 판(정확한 표)
 */
function fileStats(
  exact: Uint8Array,
): Record<string, { wins: number; total: number }> {
  const out: Record<string, { wins: number; total: number }> = {};
  for (let f = 0; f < 8; f++) {
    const p = squareAt(sqName(f, 2));
    const side = f === 0 ? 1 : f === 7 ? -1 : f < 4 ? -1 : 1;
    const bks = [squareAt(sqName(f + side, 2)), squareAt(sqName(f + side, 1))];
    let wins = 0;
    let total = 0;
    for (const bk of bks)
      for (let wk = 0; wk < 64; wk++) {
        if (steps(wk, p) < 5) continue;
        for (let q = 0; q < 64; q++) {
          const s: TbBoard = { stm: "w", wk, bk, a: q, b: p };
          if (!tbValid(KQKP, s)) continue;
          total++;
          const i = (((0 * 64 + wk) * 64 + bk) * 64 + q) * 8 + f;
          if ((exact[i] ?? 0) > 0) wins++;
        }
      }
    out[FILES[f] as string] = { wins, total };
  }
  return out;
}

/**
 * 내 킹 거리 규칙(`kqkp-quiz.ts` `qpTargets`)이 표와 맞는 판 수: 흑 킹 b2(g2)·폰 c2·a2(f2·h2), 퀸 d8·e8·h5(거울 e8·d8·a5),
 * 백 킹은 놓일 수 있는 모든 칸, 백 차례
 */
function zoneStats(exact: Uint8Array) {
  const families: [string, string, string[]][] = [
    ["c2", "b2", ["d8", "e8", "h5"]],
    ["a2", "b2", ["d8", "e8", "h5"]],
    ["f2", "g2", ["e8", "d8", "a5"]],
    ["h2", "g2", ["e8", "d8", "a5"]],
  ];
  return families.flatMap(([p, bk, queens]) =>
    queens.map((q) => {
      let agree = 0;
      let total = 0;
      const misses: string[] = [];
      for (let wk = 0; wk < 64; wk++) {
        const s: TbBoard = {
          stm: "w",
          wk,
          bk: squareAt(bk),
          a: squareAt(q),
          b: squareAt(p),
        };
        if (!tbValid(KQKP, s)) continue;
        total++;
        const near = qpKingNear({ wk: sqName(wk & 7, 8 - (wk >> 3)), p });
        const i = (((0 * 64 + wk) * 64 + s.bk) * 64 + s.a) * 8 + (s.b & 7);
        const win = (exact[i] ?? 0) > 0;
        if (near === win) agree++;
        else misses.push(`${sqName(wk & 7, 8 - (wk >> 3))}${win ? "+" : "="}`);
      }
      return { family: `${p} ${bk} Q${q}`, agree, total, misses };
    }),
  );
}

/** 수순 위 판마다 연습 표와 정확한 표의 값·흑의 수가 같은가(다르면 「n수 백/흑」 목록) */
function lineMismatches(
  line: QpLine,
  game: Uint8Array,
  exact: Uint8Array,
): string[] {
  const bad: string[] = [];
  let st = line.start;
  const both = <T>(f: () => T): [T, T] => {
    setKqkpTable(game);
    const g = f();
    setKqkpTable(exact);
    const e = f();
    setKqkpTable(game);
    return [g, e];
  };
  for (let i = 0; i < line.white.length; i++) {
    const [gw, ew] = both(() => qpValue(st));
    if (gw !== ew) bad.push(`${i + 1}수 백 ${gw}/${ew}`);
    const w = line.white[i] as { from: number; to: number };
    st = qpPlay(st, qpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) break;
    const [gb, eb] = both(() => qpValue(st));
    const [gd, ed] = both(() => qpDefense(st));
    if (gb !== eb || gd?.to !== ed?.to || gd?.promotion !== ed?.promotion)
      bad.push(`${i + 1}수 흑 ${gb}/${eb}`);
    if (gd?.to !== b.to || (gd?.promotion ?? undefined) !== b.promotion)
      bad.push(`${i + 1}수 흑 수순과 다름`);
    st = qpPlay(st, qpFind(st, b.from, b.to, b.promotion) as TbMove);
  }
  return bad;
}

/** 확인 한 벌 */
export function checkKqkp() {
  const exact = kqkpExactSlice();
  const full = tbTable(KQKP, "w").value;
  const game = buildKqkpSlice();
  const shallow = kqkpShallowSlice();
  let sliceVsFull = 0;
  let gameVsShallow = 0;
  let wdlWhite = 0;
  let wdlBlack = 0;
  let valueOnly = 0;
  let whiteWins = 0;
  let blackLoses = 0;
  let longest = 0;
  const half = KQKP_SIZE / 2;
  for (let i = 0; i < KQKP_SIZE; i++) {
    const e = exact[i] as number;
    const g = game[i] as number;
    const s = kqkpBoard(i);
    const fi = tbIndex(KQKP, {
      stm: s.stm,
      wk: s.wk,
      bk: s.bk,
      a: s.q,
      b: s.p,
    });
    if (e !== full[fi]) sliceVsFull++;
    if (g !== shallow[i]) gameVsShallow++;
    if (e > 0 !== g > 0) {
      if (i < half) wdlWhite++;
      else wdlBlack++;
    } else if (e !== g) valueOnly++;
    if (e > 0) {
      if (i < half) {
        whiteWins++;
        longest = Math.max(longest, e - 1);
      } else blackLoses++;
    }
  }
  // 흑이 이기는 판(정확한 표, 흑이 이기는 표를 따로 만든다)
  tbTable(KQKP, "b");
  let blackWins = 0;
  for (let i = 0; i < KQKP_SIZE; i++) {
    const s = kqkpBoard(i);
    const tb = { stm: s.stm, wk: s.wk, bk: s.bk, a: s.q, b: s.p };
    if (tbValid(KQKP, tb) && outcome(tb) === "loss") blackWins++;
  }
  const known = QP_KNOWN.map(([n, stm, wk, q, bk, p, expect]) => ({
    name: n,
    expect,
    got: outcome(board(stm, wk, q, bk, p)),
  }));
  // 연습 수순: 연습 표로 수순 만들기를 다시 돌려 같은지, 수순 위에서 두 표가 같은지
  setKqkpTable(game);
  const drills = QP_DRILL_TEXTS.map((d, k) => {
    const planned = qpLineText(qpPlanLine(qpStart(...d.start)));
    const line = qpDrillLines()[k] as QpLine;
    return {
      start: d.start.join(" "),
      planned: planned === d.text,
      moves: line.white.length,
      mismatches: lineMismatches(line, game, exact),
    };
  });
  const sources = (Object.keys(QP_SOURCE) as (keyof typeof QP_SOURCE)[]).map(
    (key) => {
      const line = qpSourceLine(key);
      const s = line.start.s;
      return { key, expect: QP_SOURCE[key].expect, got: outcome(s) };
    },
  );
  const cases = QP_CASES.map((c) => ({
    id: c.id,
    exact: outcome(board("w", c.wk, c.q, c.bk, c.p)),
  }));
  setKqkpTable(game);
  return {
    table: {
      sliceVsFull,
      gameVsShallow,
      whiteWins,
      blackLoses,
      longestWhitePlies: longest,
      blackWins,
      gameVsExact: { wdlWhite, wdlBlack, valueOnly },
    },
    known,
    files: fileStats(exact),
    zone: zoneStats(exact),
    drills,
    sources,
    cases,
  };
}
