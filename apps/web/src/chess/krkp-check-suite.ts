// 시험 도우미(bench `krkp.strength.ts`에서만 불러 쓴다): 「룩 대 폰」 표와 연습·문제 확인.
// 기물 넷 표를 여러 벌(킹+룩 대 킹+폰과 승급 뒤 넷, 이기는 편마다) 만들어 몇 분 걸린다. 결과는 `krkp-checked.json`에 남기고
// 단위 시험이 그 기록과 지금 소스를 견준다.
import {
  buildKrkpFile,
  KRKP,
  KRKP_FILE_SIZE,
  krkpFileBoard,
  krkpFileSlow,
  type RpLine,
  rpDefense,
  rpFind,
  rpLineState,
  rpLineText,
  rpMoves,
  rpPlanLine,
  rpPlay,
  rpStart,
  rpValue,
  setKrkpFileTable,
  type TbBoard,
  type TbMove,
  type TbPiece,
  tbIndex,
  tbOutcome,
  tbTable,
  tbValid,
} from "@game/chess-ai";
import { squareAt } from "@game/chess-engine";

import { RP_CASES, rpCut, rpCutAnswer, rpJudge, rpLooseOf } from "./krkp-cases";
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";
import { rpDrillLines, rpSourceState } from "./krkp-lesson";

declare const console: { log(...args: unknown[]): void };

/** 진행 줄(bench가 어디까지 왔는지) */
const progress = (what: string, started: number) =>
  console.log(
    `룩 대 폰 확인: ${what} (${((performance.now() - started) / 1000).toFixed(1)}초)`,
  );

/** 정확한 표(백이 이기는 표와 흑이 이기는 표)로 판의 결과 */
function outcome(s: TbBoard): "win" | "draw" | "loss" {
  const o = tbOutcome(KRKP, s);
  if (o === "draw") return "draw";
  return o.winner === "w" ? "win" : "loss";
}

const FILES = "abcdefgh";
const sqName = (i: number) => `${FILES[i & 7]}${8 - (i >> 3)}`;

/** 정확한 표에서 폰 세로줄 f의 판만 잘라 연습 표와 같은 판 번호로 둔다 */
function exactFile(full: Uint8Array, f: number): Uint8Array {
  const out = new Uint8Array(KRKP_FILE_SIZE);
  for (let i = 0; i < KRKP_FILE_SIZE; i++) {
    const s = krkpFileBoard(f, i);
    if (tbValid(KRKP, s)) out[i] = full[tbIndex(KRKP, s)] ?? 0;
  }
  return out;
}

/**
 * 판정 규칙(`rpJudge`)이 정확한 표와 맞는 판 수: 백 차례이고 폰이 5~2번째 가로줄인 놓일 수 있는 모든 판에서, 판정이
 * 자르기로 이김·경주로 이김·경주로 비김이라고 한 판을 갈래마다 센다(「unsure」는 세지 않는다).
 * 강의 넷째 갈래(흑 킹이 폰 곁도 아니고 자르지도 못한 판, `rpLooseOf`)는 칸마다 백이 이기는 판 수를 센다(`loose`)
 */
function familyStats(full: Uint8Array) {
  const cell = () => ({ win: 0, total: 0 });
  const out = {
    cut: { agree: 0, total: 0 },
    raceWin: { agree: 0, total: 0 },
    raceDraw: { agree: 0, total: 0 },
    loose: {
      all: cell(),
      three: { none: cell(), "one-two": cell(), three: cell() },
      two: { none: cell(), "one-two": cell(), three: cell() },
    },
  };
  for (let f = 0; f < 8; f++)
    for (let y = 3; y <= 6; y++) {
      const b = y * 8 + f;
      for (let bk = 0; bk < 64; bk++)
        for (let wk = 0; wk < 64; wk++)
          for (let a = 0; a < 64; a++) {
            const s: TbBoard = { stm: "w", wk, bk, a, b };
            if (!tbValid(KRKP, s)) continue;
            const c = {
              id: "",
              wk: sqName(wk),
              r: sqName(a),
              bk: sqName(bk),
              p: sqName(b),
              concept: "cut" as const,
            };
            const win = (full[tbIndex(KRKP, s)] ?? 0) > 0;
            const loose = rpLooseOf(c);
            if (loose) {
              for (const t of [
                out.loose.all,
                out.loose[loose.near][loose.late],
              ]) {
                t.total++;
                if (win) t.win++;
              }
            }
            const j = rpJudge(c);
            if (j === "unsure") continue;
            const key =
              j === "draw" ? "raceDraw" : rpCut(c) ? "cut" : "raceWin";
            out[key].total++;
            if ((j === "win") === win) out[key].agree++;
          }
    }
  return out;
}

/** 수순 위 판마다 연습 표와 정확한 표의 승패·흑의 수가 같은가(다르면 「n수 백/흑」 목록) */
function lineMismatches(
  line: RpLine,
  f: number,
  game: Uint8Array,
  exact: Uint8Array,
): string[] {
  const bad: string[] = [];
  let st = line.start;
  const both = <T>(fn: () => T): [T, T] => {
    setKrkpFileTable(f, game);
    const g = fn();
    setKrkpFileTable(f, exact);
    const e = fn();
    setKrkpFileTable(f, game);
    return [g, e];
  };
  for (let i = 0; i < line.white.length; i++) {
    const [gw, ew] = both(() => rpValue(st) > 0);
    if (gw !== ew) bad.push(`${i + 1}수 백`);
    const w = line.white[i] as { from: number; to: number };
    st = rpPlay(st, rpFind(st, w.from, w.to) as TbMove);
    const b = line.black[i];
    if (!b) break;
    const [gb, eb] = both(() => rpValue(st) > 0);
    const [gd, ed] = both(() => rpDefense(st));
    if (gb !== eb || gd?.to !== ed?.to || gd?.promotion !== ed?.promotion)
      bad.push(`${i + 1}수 흑`);
    if (gd?.to !== b.to || (gd?.promotion ?? undefined) !== b.promotion)
      bad.push(`${i + 1}수 흑 수순과 다름`);
    const mv = rpFind(st, b.from, b.to, b.promotion) as TbMove;
    // 흑이 승급하면 정확한 표(승급 뒤 짜임)로도 백이 이기는가
    if (mv.promotion && outcomeOf(mv) !== "win")
      bad.push(`${i + 1}수 흑 승급 뒤 정확한 표`);
    st = rpPlay(st, mv);
  }
  return bad;
}

/** 흑이 둔 수(승급·잡기로 짜임이 바뀔 수 있다) 뒤 판의 정확한 결과(백 차례) */
function outcomeOf(mv: TbMove): "win" | "draw" | "loss" {
  const o = tbOutcome(mv.material, mv.after);
  if (o === "draw") return "draw";
  return o.winner === "w" ? "win" : "loss";
}

/** 확인 한 벌 */
export function checkKrkp() {
  const started = performance.now();
  const full = tbTable(KRKP, "w").value;
  progress("백이 이기는 정확한 표", started);
  tbTable(KRKP, "b");
  progress("흑이 이기는 정확한 표", started);
  // 빠른 연습 표가 일반 표 만들기와 같은가, 연습 표와 정확한 표가 승패로 갈리는 판 수(세로줄마다)
  const files = [...FILES].map((name, f) => {
    const game = buildKrkpFile(f);
    const slow = krkpFileSlow(f);
    const exact = exactFile(full, f);
    let fastVsSlow = 0;
    let wdl = 0;
    for (let i = 0; i < KRKP_FILE_SIZE; i++) {
      if (game[i] !== slow[i]) fastVsSlow++;
      if ((game[i] ?? 0) > 0 !== (exact[i] ?? 0) > 0) wdl++;
    }
    progress(`${name}줄 연습 표`, started);
    return { file: name, fastVsSlow, gameVsExact: wdl };
  });
  let blackWins = 0;
  for (let f = 0; f < 8; f++)
    for (let i = 0; i < KRKP_FILE_SIZE / 2; i++) {
      const s = krkpFileBoard(f, i);
      if (tbValid(KRKP, s) && outcome(s) === "loss") blackWins++;
    }
  const families = familyStats(full);
  progress("판정 규칙 가족", started);
  // 연습 수순: 연습 표로 수순 만들기를 다시 돌려 같은지, 수순 위에서 두 표가 같은지
  const drills = RP_DRILL_TEXTS.map((d, k) => {
    const f = d.start[3].charCodeAt(0) - 97;
    const game = buildKrkpFile(f);
    setKrkpFileTable(f, game);
    const planned = rpLineText(rpPlanLine(rpStart(...d.start)));
    const line = rpDrillLines()[k] as RpLine;
    // 수순의 첫 룩 수 앞 판에서 정확한 표로 이기는 백 수 모두(연습 2 「룩을 폰 뒤로」는 폰 뒤로 가는 수뿐인지 강의가 말한다)
    // 룩 수가 없는 수순(자르기: 룩은 그 자리에 둔다)은 빈 목록
    const at = line.white.findIndex((m) => m.stage === "rook");
    const before = at < 0 ? null : rpLineState(line, at);
    const rookWins = before
      ? rpMoves(before)
          .filter((mv) => outcomeOf(mv) === "win")
          .map((mv) => `${mv.from === before.s.wk ? "K" : "R"}${sqName(mv.to)}`)
          .sort()
      : [];
    return {
      start: d.start.join(" "),
      planned: planned === d.text,
      moves: line.white.length,
      mismatches: lineMismatches(line, f, game, exactFile(full, f)),
      rookMove: at + 1,
      rookWins,
    };
  });
  progress("연습 수순", started);
  const sources = (Object.keys(RP_SOURCE) as (keyof typeof RP_SOURCE)[]).map(
    (key) => ({
      key,
      expect: RP_SOURCE[key].expect,
      got: outcome(rpSourceState(key).s),
    }),
  );
  // Kamsky–Bacrot 판: 승급 넷마다 정확한 결과(백 차례)
  const kb = rpSourceState("knight").s;
  const knight = (["Q", "R", "B", "N"] as TbPiece[]).map((piece) => {
    const after: TbBoard = { ...kb, stm: "w", b: kb.b + 8 };
    const m = { white: "R" as const, black: piece };
    const o = tbOutcome(m, after);
    return {
      piece,
      got: o === "draw" ? "draw" : o.winner === "w" ? "win" : "loss",
    };
  });
  // 경주 문제는 문제 판(백 차례)의 결과, 자르기 문제는 정답 칸으로 룩을 옮긴 판(흑 차례)의 결과
  const cases = RP_CASES.map((c) => {
    const answer = c.concept === "cut" ? rpCutAnswer(c) : null;
    return {
      id: c.id,
      exact: outcome({
        stm: answer ? "b" : "w",
        wk: squareAt(c.wk),
        bk: squareAt(c.bk),
        a: squareAt(answer ?? c.r),
        b: squareAt(c.p),
      }),
    };
  });
  progress("끝", started);
  return {
    table: { blackWins, files },
    families,
    drills,
    sources,
    knight,
    cases,
  };
}
