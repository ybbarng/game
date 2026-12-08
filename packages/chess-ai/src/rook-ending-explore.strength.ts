/*
 * 룩 끝내기 방법을 고칠 때 쓰는 도구(docs/26 6절 「룩 끝내기 기초」). 모두 환경 변수를 줄 때만 돈다.
 * 기록 확인(bench가 늘 도는 시험)은 `rook-ending.strength.ts`에 있다.
 * - 루세나 승패표로 보기: `TABLE`(표 만들기), `AUDIT`(방법이 이기는 판을 버리는 수·맴돌기·쓰인 단계, `TIE=last`),
 *   `WINS`(판 하나의 수 값), `PLAY`(방법과 가장 오래 버티는 흑으로 한 판), `CLASSIFY`·`SHAPE`(이기는 수의 꼴 묶기),
 *   `LEARN`(셀 수 있는 조건 + 꼴 규칙 배우기). `TABLE_CACHE=<폴더>`면 승패표를 파일로 두고 다시 쓴다
 * - 방법 따라가기: `FEN`·`ONE`(판 하나), `TRACE=L|P`(실패 갈래), `SCOPE`(루세나 범위, `MIRROR=1`), `PSCOPE`(필리도르 범위)
 */
import { toFen } from "@game/chess-engine";
import { describe, it } from "vitest";

import {
  attackedBy,
  inCheckSide,
  playRook,
  type RookEnding,
  rookCells,
  rookKey,
  rookMoves,
  toRookEnding,
} from "./krpkr";
import { buildLucenaTable, lucenaValue } from "./lucena-table";
import {
  lucenaDefense,
  lucenaDefinition,
  lucenaMove,
  lucenaStarts,
  lucenaVerdict,
  philidorMove,
  philidorStarts,
  proveLucena,
  provePhilidor,
  rookOutcome,
} from "./rook-ending";

declare const console: { log(...args: unknown[]): void };
declare const performance: { now(): number };
declare const process: { env: Record<string, string | undefined> };

const fen = (s: RookEnding) =>
  toFen({
    board: rookCells(s) as never,
    turn: s.turn,
    castling: "",
    ep: null,
    halfmove: 0,
    fullmove: 1,
  });

const sq = (i: number) => "abcdefgh"[i & 7] + String(8 - (i >> 3));

/** 실패한 갈래를 한 수씩 찍는다(방법을 고칠 때 본다) */
function trace(
  s0: RookEnding,
  move: (s: RookEnding) => { from: number; to: number; rule: string } | null,
  prove: (s: RookEnding) => boolean,
) {
  let s = s0;
  const out: string[] = [fen(s)];
  for (let i = 0; i < 30; i++) {
    const g = move(s);
    if (!g) {
      out.push("수 없음");
      break;
    }
    const a = playRook(s, g);
    const o = rookOutcome(a);
    out.push(`${sq(g.from)}-${sq(g.to)}(${g.rule}) → ${o ?? ""}`);
    if (o !== null) break;
    let next: RookEnding | null = null;
    for (const r of rookMoves(a)) {
      const b = playRook(a, r);
      const ob = rookOutcome(b);
      if (ob === "win") continue;
      if (ob === "hold" || !prove(b)) {
        out.push(`  ...${sq(r.from)}-${sq(r.to)} ${ob ?? ""}`);
        next = ob === null ? b : null;
        if (ob !== null) i = 99;
        break;
      }
    }
    if (!next) break;
    s = next;
  }
  console.log(out.join("\n"));
}

/** (도구) 백 차례 판에서 n수 안에 끝 판(폰 편 이김)에 닿는 백의 수들 */
function winsWithin(
  s: RookEnding,
  n: number,
  memo = new Map<string, boolean>(),
): boolean {
  if (n <= 0) return false;
  const key = `${n}:${fen(s)}`;
  const got = memo.get(key);
  if (got !== undefined) return got;
  let ok = false;
  for (const m of rookMoves(s)) {
    const a = playRook(s, m);
    const o = rookOutcome(a);
    if (o === "win") {
      ok = true;
      break;
    }
    if (o === "hold") continue;
    if (
      rookMoves(a).every((r) => {
        const b = playRook(a, r);
        const ob = rookOutcome(b);
        if (ob === "win") return true;
        if (ob === "hold") return false;
        return winsWithin(b, n - 1, memo);
      })
    ) {
      ok = true;
      break;
    }
  }
  memo.set(key, ok);
  return ok;
}

/** FEN을 룩 끝내기 판으로 */
function fromFen(fenText: string): RookEnding {
  const [rows, turn] = fenText.split(" ") as [string, string];
  const cells = Array<string>(64).fill("");
  let i = 0;
  for (const ch of rows) {
    if (ch === "/") continue;
    if (/\d/.test(ch)) i += Number(ch);
    else cells[i++] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
  }
  return toRookEnding(cells, turn as "w" | "b") as RookEnding;
}

describe("루세나 승패표(도구)", () => {
  it.runIf(process.env.TABLE)(
    "표를 만들고 루세나 꼴 시작 판이 이기는지 센다",
    () => {
      const file = "abcdefgh".indexOf(process.env.TABLE as string);
      const pawn = 8 + file;
      const t0 = performance.now();
      const t = buildLucenaTable(pawn, (w) =>
        console.log(`  ${w} ${((performance.now() - t0) / 1000).toFixed(1)}초`),
      );
      const starts = lucenaStarts(2, 1, 8, 8, 8, 7).filter((s) => s.p === pawn);
      const lost = starts.filter((s) => !lucenaValue(t, s));
      console.log(
        `${process.env.TABLE}폰: 시작 ${starts.length}, 이기지 못하는 판 ${lost.length}, ${((performance.now() - t0) / 1000).toFixed(1)}초`,
      );
      for (const s of lost.slice(0, 10)) console.log(`  ${fen(s)}`);
    },
  );
});

/** 폰 세로줄마다 표를 한 번만 만든다(도구) */
const tables = new Map<number, ReturnType<typeof buildLucenaTable>>();
/** (도구) `TABLE_CACHE=<폴더>`면 표를 그 폴더에 저장해 다음 실행에서 다시 쓴다(기록 확인은 늘 새로 만든다) */
interface CacheFs {
  existsSync(p: string): boolean;
  readFileSync(p: string): Uint8Array;
  writeFileSync(p: string, d: Uint8Array): void;
}
const CACHE = process.env.TABLE_CACHE;
const cacheFs: CacheFs | null = CACHE
  ? ((await import(/* @vite-ignore */ `node:${"fs"}`)) as CacheFs)
  : null;
function tableFor(pawn: number) {
  let t = tables.get(pawn);
  if (!t) {
    const path = `${CACHE}/lucena-${pawn}.bin`;
    if (cacheFs?.existsSync(path)) {
      const all = cacheFs.readFileSync(path);
      const n = all.length / 2;
      t = { pawn, white: all.subarray(0, n), black: all.subarray(n) };
    } else {
      t = buildLucenaTable(pawn);
      if (cacheFs) {
        const all = new Uint8Array(t.white.length * 2);
        all.set(t.white);
        all.set(t.black, t.white.length);
        cacheFs.writeFileSync(path, all);
      }
    }
    tables.set(pawn, t);
  }
  return t;
}

describe("루세나 방법 점검(도구)", () => {
  it.runIf(process.env.AUDIT)(
    "방법이 이기는 판을 버리는 수를 단계별로 센다",
    () => {
      const files = (process.env.AUDIT as string)
        .split("")
        .map((c) => "abcdefgh".indexOf(c));
      const starts = lucenaStarts(
        Number(process.env.GAP ?? 2),
        1,
        Number(process.env.BKROWS ?? 8),
        Number(process.env.BRROWS ?? 8),
        Number(process.env.WRROWS ?? 8),
        7,
      ).filter((s) => files.includes(s.p & 7));
      const seen = new Set<number>();
      const queue: RookEnding[] = [];
      for (const s of starts) {
        const k = rookKey(s);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push(s);
        }
      }
      console.log(
        `시작 판 ${starts.length}, 승패표로 이기지 못하는 시작 판 ${starts.filter((s) => !lucenaValue(tableFor(s.p), s)).length}`,
      );
      const bad = new Map<string, RookEnding[]>();
      const succ = new Map<number, number[]>();
      const used = new Map<string, number>();
      // TIE=last: 고를 칸이 여럿이면 뒤 칸
      const tie = process.env.TIE === "last" ? "last" : "first";
      const move = (s: RookEnding) => lucenaMove(s, tie);
      for (let i = 0; i < queue.length; i++) {
        const s = queue[i] as RookEnding;
        const g = move(s);
        const t = tableFor(s.p);
        if (!g) {
          const list = bad.get("수 없음") ?? [];
          list.push(s);
          bad.set("수 없음", list);
          continue;
        }
        used.set(g.rule, (used.get(g.rule) ?? 0) + 1);
        const a = playRook(s, g);
        const o = rookOutcome(a);
        if (o === "win") continue;
        const v = o === "hold" ? 0 : (lucenaValue(t, a) ?? 1);
        if (!v) {
          const list = bad.get(g.rule) ?? [];
          list.push(s);
          bad.set(g.rule, list);
          continue;
        }
        if (o !== null || a.p < 0 || a.wr < 0 || a.br < 0) continue;
        // 방법의 수 뒤 흑이 아무도 지키지 않는 백 룩을 잡을 수 있는 판(연습 판정이 실패로 보는 판)
        if (
          !attackedBy(a, a.wr, "w") &&
          rookMoves(a).some((m) => m.to === a.wr)
        ) {
          const list = bad.get("룩 내줌") ?? [];
          list.push(s);
          bad.set("룩 내줌", list);
        }
        const next: number[] = [];
        for (const r of rookMoves(a)) {
          const b = playRook(a, r);
          if (rookOutcome(b) !== null || b.p !== s.p || b.wr < 0 || b.br < 0)
            continue;
          const k = rookKey(b);
          next.push(k);
          if (seen.has(k)) continue;
          seen.add(k);
          queue.push(b);
        }
        succ.set(rookKey(s), next);
      }
      console.log(`닿은 판 ${queue.length}`);
      console.log(
        `  쓰인 단계: ${[...used].map(([r, n]) => `${r} ${n}`).join(", ")}`,
      );
      // 맴돌기 검사: 다음 판이 모두 끝나는 판을 거꾸로 지워 가며, 끝까지 지워지지 않는 판(고리에 걸리거나 고리로 가는 판)을 센다
      const pred = new Map<number, number[]>();
      const outLeft = new Map<number, number>();
      for (const [k, next] of succ) {
        const uniq = [...new Set(next)];
        outLeft.set(k, uniq.length);
        for (const n of uniq) {
          const list = pred.get(n) ?? [];
          list.push(k);
          pred.set(n, list);
        }
      }
      const done: number[] = [];
      for (const [k, n] of outLeft) if (n === 0) done.push(k);
      // 버린 수·수 없음 판은 succ에 없어 끝난 판으로 본다(따로 센다)
      for (const s of queue) if (!succ.has(rookKey(s))) done.push(rookKey(s));
      const cleared = new Set<number>();
      while (done.length) {
        const k = done.pop() as number;
        if (cleared.has(k)) continue;
        cleared.add(k);
        for (const p of pred.get(k) ?? []) {
          const n = (outLeft.get(p) as number) - 1;
          outLeft.set(p, n);
          if (n === 0) done.push(p);
        }
      }
      const looping = queue.filter((s) => !cleared.has(rookKey(s)));
      console.log(`맴돌기(끝나지 않는) 판 ${looping.length}`);
      const loopRules = new Map<string, number>();
      for (const s of looping) {
        const r = (move(s) as { rule: string }).rule;
        loopRules.set(r, (loopRules.get(r) ?? 0) + 1);
      }
      console.log(
        `  단계별: ${[...loopRules].map(([r, n]) => `${r} ${n}`).join(", ")}`,
      );
      for (const s of looping.slice(0, Number(process.env.N ?? 3)))
        console.log(`  ${fen(s)}  방법 ${(move(s) as { rule: string }).rule}`);
      for (const [rule, list] of bad) {
        console.log(`${rule}: 이기는 판을 버린 수 ${list.length}`);
        for (const s of list.slice(0, Number(process.env.N ?? 3))) {
          const t = tableFor(s.p);
          const g = move(s) as { from: number; to: number };
          const wins = rookMoves(s)
            .map((m) => {
              const a = playRook(s, m);
              const o = rookOutcome(a);
              const v =
                o === "win" ? 1 : o === "hold" ? 0 : (lucenaValue(t, a) ?? 0);
              return { m, v };
            })
            .filter((x) => x.v > 0)
            .sort((x, y) => x.v - y.v)
            .map((x) => `${sq(x.m.from)}-${sq(x.m.to)}(${x.v})`);
          console.log(
            `  ${fen(s)}  방법 ${sq(g.from)}-${sq(g.to)}  이기는 수 ${wins.join(" ")}`,
          );
        }
      }
    },
  );
});

/** (도구) 백 수 하나를 둔 뒤 값: 0 못 이김, n 이김까지 반수 + 1(끝 판 이김은 1) */
function moveValue(s: RookEnding, m: { from: number; to: number }): number {
  const a = playRook(s, m as never);
  const o = rookOutcome(a);
  if (o === "win") return 1;
  if (o === "hold") return 0;
  return lucenaValue(tableFor(s.p), a) ?? 0;
}

/**
 * (도구) 백 수의 꼴. 세로줄은 폰 세로줄에서 흑 킹 쪽으로 센 거리(음수는 흑 룩 쪽), 가로줄은 백 기준 번호.
 * 킹: K(가로 걸음, 세로 걸음) 세로 +는 위(승급 쪽). 룩: 세로(같은 세로줄) → 가로줄, 가로(같은 가로줄) → 세로줄 거리
 */
function shapeOf(s: RookEnding, m: { from: number; to: number }): string {
  const pf = s.p & 7;
  const d = Math.sign((s.bk & 7) - pf) || 1;
  if (m.from === s.p) return "폰";
  if (m.to === s.br) return "룩 잡기";
  const rel = (i: number) => ((i & 7) - pf) * d;
  const rank = (i: number) => 8 - (i >> 3);
  if (m.from === s.wk) {
    const dx = ((m.to & 7) - (m.from & 7)) * d;
    const dy = rank(m.to) - rank(m.from);
    return `K(${dx},${dy})`;
  }
  const a = playRook(s, m as never);
  const check = inCheck(a);
  const block =
    inCheck({ ...s, turn: "w" }) && !inCheck({ ...a, turn: "w" })
      ? "막기 "
      : "";
  const tag = check ? "+" : "";
  if ((m.to & 7) === (m.from & 7)) return `${block}R세로→${rank(m.to)}${tag}`;
  return `${block}R가로→${rel(m.to)}${tag}`;
}

/** (도구) 둘 차례 편이 체크인가 */
const inCheck = (s: RookEnding) => inCheckSide(s, s.turn);

/** (도구) 판의 셀 수 있는 조건(흑 킹 쪽을 +로 센 세로줄 거리와 가로줄) */
function featuresOf(s: RookEnding) {
  const pf = s.p & 7;
  const d = Math.sign((s.bk & 7) - pf) || 1;
  const rel = (i: number) => ((i & 7) - pf) * d;
  const rank = (i: number) => 8 - (i >> 3);
  return {
    wk: `${rel(s.wk)},${rank(s.wk)}`,
    bk: `${rel(s.bk)},${rank(s.bk)}`,
    wr: `${rel(s.wr)},${rank(s.wr)}`,
    br: `${rel(s.br)},${rank(s.br)}`,
    pf: String(pf),
    bkf: String(rel(s.bk)),
    bkr: String(rank(s.bk)),
    wrf: String(rel(s.wr)),
    wrr: String(rank(s.wr)),
    brf: String(rel(s.br)),
    brr: String(rank(s.br)),
    /** 흑 킹과 백 룩 사이 세로줄 거리 */
    kr: String(rel(s.bk) - rel(s.wr)),
  };
}

/** (도구) 사람이 판에서 셀 수 있는 조건(숫자). 세로줄은 폰 세로줄에서 흑 킹 쪽으로 센 거리, 가로줄은 백 기준 번호 */
function numsOf(s: RookEnding): Record<string, number> {
  const pf = s.p & 7;
  const d = Math.sign((s.bk & 7) - pf) || 1;
  const rel = (i: number) => ((i & 7) - pf) * d;
  const rank = (i: number) => 8 - (i >> 3);
  const w = { ...s, turn: "w" as const };
  const checked = inCheckSide(w, "w");
  return {
    체크: checked ? ((s.br & 7) === (s.wk & 7) ? 1 : 2) : 0,
    킹승급칸: s.wk === s.p - 8 ? 1 : 0,
    백킹줄: rel(s.wk),
    백킹가로: rank(s.wk),
    흑킹줄: rel(s.bk),
    흑킹가로: rank(s.bk),
    백룩줄: rel(s.wr),
    백룩가로: rank(s.wr),
    흑룩줄: rel(s.br),
    흑룩가로: rank(s.br),
    흑킹룩줄차: rel(s.bk) - rel(s.wr),
    흑킹백킹가로차: rank(s.bk) - rank(s.wk),
    흑룩백킹가로차: rank(s.br) - rank(s.wk),
    흑룩백킹줄차: rel(s.br) - rel(s.wk),
    흑킹백룩거리: Math.max(
      Math.abs((s.bk & 7) - (s.wr & 7)),
      Math.abs((s.bk >> 3) - (s.wr >> 3)),
    ),
    백룩노림: attackedBy(w, s.wr, "b") ? 1 : 0,
    백룩지킴: attackedBy(w, s.wr, "w") ? 1 : 0,
  };
}

/** (도구) 수 하나에 붙는 꼴 이름들(한 수에 여럿) */
function labelsOf(s: RookEnding, m: { from: number; to: number }): string[] {
  const out = [shapeOf(s, m)];
  const rank = (i: number) => 8 - (i >> 3);
  if (m.from === s.wr) {
    const a = playRook(s, m as never);
    if ((m.to & 7) === (m.from & 7)) {
      out.push(`R세로→킹${rank(m.to) - rank(s.wk)}`);
      out.push(`R세로→흑룩${rank(m.to) - rank(s.br)}`);
    }
    if (inCheck(a))
      out.push(
        (m.to & 7) === (s.bk & 7)
          ? "R세로체크"
          : m.to >> 3 === s.bk >> 3
            ? "R가로체크"
            : "R체크",
      );
  }
  return out;
}

/** (도구) 조건 하나: 셀 수 있는 값과 비교 */
interface Atom {
  k: string;
  op: "=" | "≤" | "≥";
  v: number;
}
/** (도구) 규칙: 조건이 모두 맞고 그 꼴의 수가 있으면 그 수 */
interface LearnedRule {
  conds: Atom[];
  label: string;
}
const atomName = (a: Atom) => `${a.k}${a.op}${a.v}`;
const ruleName = (r: LearnedRule) =>
  `${r.conds.map(atomName).join(" 이고 ") || "늘"} → ${r.label}`;
const holds = (a: Atom, x: Record<string, number>) => {
  const v = x[a.k] as number;
  return a.op === "=" ? v === a.v : a.op === "≤" ? v <= a.v : v >= a.v;
};

/** (도구) 배운 규칙 목록으로 고른 수(맞는 규칙이 없으면 null) */
function policyMove(rules: LearnedRule[], s: RookEnding) {
  const x = numsOf(s);
  const moves = rookMoves(s);
  for (let r = 0; r < rules.length; r++) {
    const rule = rules[r] as LearnedRule;
    if (!rule.conds.every((a) => holds(a, x))) continue;
    const m = moves.find((mv) => labelsOf(s, mv).includes(rule.label));
    if (m) return { from: m.from, to: m.to, rule: r };
  }
  return null;
}

const pop32 = (x: number) => {
  let c = x - ((x >>> 1) & 0x55555555);
  c = (c & 0x33333333) + ((c >>> 2) & 0x33333333);
  return (((c + (c >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

/**
 * (도구) 결정 목록 배우기: 남은 판 가운데, 조건(비교 한두 개)이 맞고 그 꼴의 수가 있는 판에서 그 꼴의 수가
 * 모두 이기는 규칙 가운데 가장 많이 덮는 것을 차례로 고른다(틀리는 판이 하나라도 있으면 고르지 않는다).
 * 남은 판 수를 돌려준다
 */
function learnRules(
  states: RookEnding[],
  maxRules: number,
  log = true,
): { rules: LearnedRule[]; left: RookEnding[] } {
  const n = states.length;
  const W = Math.ceil(n / 32);
  const nums = states.map(numsOf);
  const keys = Object.keys(nums[0] as object);
  const good = new Map<string, Uint32Array>();
  const bad = new Map<string, Uint32Array>();
  const set = (m: Map<string, Uint32Array>, k: string, i: number) => {
    let b = m.get(k);
    if (!b) {
      b = new Uint32Array(W);
      m.set(k, b);
    }
    b[i >> 5] = (b[i >> 5] as number) | (1 << (i & 31));
  };
  states.forEach((s, i) => {
    const by = new Map<string, boolean>();
    for (const m of rookMoves(s)) {
      const win = moveValue(s, m) > 0;
      for (const l of labelsOf(s, m)) by.set(l, (by.get(l) ?? true) && win);
    }
    for (const [l, ok] of by) set(ok ? good : bad, l, i);
  });
  const atoms: { a: Atom; bits: Uint32Array }[] = [];
  for (const k of keys) {
    const vals = [...new Set(nums.map((x) => x[k] as number))].sort(
      (a, b) => a - b,
    );
    if (vals.length < 2) continue;
    for (const v of vals)
      for (const op of ["=", "≤", "≥"] as const) {
        if (op !== "=" && (v === vals[0] || v === vals[vals.length - 1]))
          continue;
        if (op === "=" && vals.length === 2 && v === vals[1]) continue;
        const a: Atom = { k, op, v };
        const bits = new Uint32Array(W);
        nums.forEach((x, i) => {
          if (holds(a, x))
            bits[i >> 5] = (bits[i >> 5] as number) | (1 << (i & 31));
        });
        atoms.push({ a, bits });
      }
  }
  const left = new Uint32Array(W);
  for (let i = 0; i < n; i++)
    left[i >> 5] = (left[i >> 5] as number) | (1 << (i & 31));
  let leftCount = n;
  const rules: LearnedRule[] = [];
  for (let r = 0; r < maxRules && leftCount > 0; r++) {
    let top: { rule: LearnedRule; cover: number; mask: Uint32Array } | null =
      null;
    for (const [label, g0] of good) {
      // LABELS=꼴1|꼴2: 그 꼴만 본다
      if (process.env.LABELS && !process.env.LABELS.split("|").includes(label))
        continue;
      const b0 = bad.get(label);
      const G = new Uint32Array(W);
      const B = new Uint32Array(W);
      let gc = 0;
      for (let w = 0; w < W; w++) {
        G[w] = (g0[w] as number) & (left[w] as number);
        B[w] = b0 ? (b0[w] as number) & (left[w] as number) : 0;
        gc += pop32(G[w] as number);
      }
      if (gc <= (top?.cover ?? 0)) continue;
      let bAny = false;
      for (let w = 0; w < W && !bAny; w++) if (B[w]) bAny = true;
      if (!bAny) {
        top = { rule: { conds: [], label }, cover: gc, mask: G.slice() };
        continue;
      }
      // 조건 하나마다 그 조건 안의 good·bad 낱말(0 아닌 것만)
      const per = atoms
        .map(({ a, bits }) => {
          const idx: number[] = [];
          const gw: number[] = [];
          const bw: number[] = [];
          let cover = 0;
          let viol = false;
          for (let w = 0; w < W; w++) {
            const g = (G[w] as number) & (bits[w] as number);
            const b = (B[w] as number) & (bits[w] as number);
            if (g || b) {
              idx.push(w);
              gw.push(g);
              bw.push(b);
              cover += pop32(g);
              if (b) viol = true;
            }
          }
          return { a, bits, idx, gw, bw, cover, viol };
        })
        .filter((x) => x.cover > 0)
        .sort((x, y) => y.cover - x.cover);
      for (const p of per)
        if (!p.viol && p.cover > (top?.cover ?? 0)) {
          const mask = new Uint32Array(W);
          p.idx.forEach((w, i) => {
            mask[w] = p.gw[i] as number;
          });
          top = { rule: { conds: [p.a], label }, cover: p.cover, mask };
        }
      if (process.env.PAIRS === "0") continue;
      for (let i = 0; i < per.length; i++) {
        const p = per[i] as (typeof per)[number];
        if (!p.viol || p.cover <= (top?.cover ?? 0)) continue;
        for (let j = 0; j < per.length; j++) {
          if (j === i) continue;
          const q = per[j] as (typeof per)[number];
          if (q.a.k === p.a.k && q.a.op === "=") continue;
          let cover = 0;
          let ok = true;
          for (let t = 0; t < p.idx.length; t++) {
            const qb = q.bits[p.idx[t] as number] as number;
            if ((p.bw[t] as number) & qb) {
              ok = false;
              break;
            }
            cover += pop32((p.gw[t] as number) & qb);
          }
          if (ok && cover > (top?.cover ?? 0)) {
            const mask = new Uint32Array(W);
            p.idx.forEach((w, t) => {
              mask[w] = (p.gw[t] as number) & (q.bits[w] as number);
            });
            top = { rule: { conds: [p.a, q.a], label }, cover, mask };
          }
        }
      }
    }
    if (!top) break;
    for (let w = 0; w < W; w++)
      left[w] = (left[w] as number) & ~(top.mask[w] as number);
    leftCount = 0;
    for (let w = 0; w < W; w++) leftCount += pop32(left[w] as number);
    rules.push(top.rule);
    if (log)
      console.log(
        `${r + 1}. ${ruleName(top.rule)} (${top.cover}판, 남음 ${leftCount})`,
      );
  }
  const rest = states.filter(
    (_, i) => ((left[i >> 5] as number) >>> (i & 31)) & 1,
  );
  return { rules, left: rest };
}

/** (도구) 규칙 목록으로 시작 판에서 닿는 백 차례 판 모두와, 규칙이 없거나 지는 수를 고른 판 */
function reachUnder(rules: LearnedRule[], starts: RookEnding[]) {
  const seen = new Set<number>();
  const queue: RookEnding[] = [];
  const bad: RookEnding[] = [];
  for (const s of starts) {
    const k = rookKey(s);
    if (!seen.has(k)) {
      seen.add(k);
      queue.push(s);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const s = queue[i] as RookEnding;
    const g = policyMove(rules, s);
    if (!g || moveValue(s, g) === 0) {
      bad.push(s);
      continue;
    }
    const a = playRook(s, g as never);
    if (rookOutcome(a) !== null) continue;
    for (const r of rookMoves(a)) {
      const b = playRook(a, r);
      if (rookOutcome(b) !== null || b.p !== s.p || b.wr < 0 || b.br < 0)
        continue;
      const k = rookKey(b);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(b);
    }
  }
  return { states: queue, bad };
}

describe("루세나 규칙 배우기(도구)", () => {
  it.runIf(process.env.LEARN)(
    "판 조건 + 수의 꼴 규칙을 앞에서부터 골라, 규칙으로 닿는 판까지 덮을 때까지 되풀이한다",
    () => {
      const starts = lucenaStarts(2, 1, 8, 8, 8, 7);
      const maxRules = Number(process.env.MAXRULES ?? 30);
      if (process.env.LEARN === "method") {
        // 지금 방법(lucenaMove)이 닿는 판만 놓고 규칙 몇 개로 덮이는지 잰다
        const seen = new Set<number>();
        const queue: RookEnding[] = [];
        const scoped = lucenaStarts(
          Number(process.env.GAP ?? 2),
          1,
          Number(process.env.BKROWS ?? 8),
          8,
          8,
          7,
        );
        for (const s of scoped)
          if (!seen.has(rookKey(s))) {
            seen.add(rookKey(s));
            queue.push(s);
          }
        for (let i = 0; i < queue.length; i++) {
          const s = queue[i] as RookEnding;
          const g = lucenaMove(s);
          if (!g) continue;
          const a = playRook(s, g);
          if (rookOutcome(a) !== null) continue;
          for (const r of rookMoves(a)) {
            const b = playRook(a, r);
            if (rookOutcome(b) !== null || b.p !== s.p || b.wr < 0 || b.br < 0)
              continue;
            if (!lucenaValue(tableFor(b.p), b)) continue;
            if (seen.has(rookKey(b))) continue;
            seen.add(rookKey(b));
            queue.push(b);
          }
        }
        console.log(`지금 방법이 닿는 이기는 판 ${queue.length}`);
        // 지금 방법의 「퀸 되기」·「룩 잡기」(안전할 때만)가 이기는 판은 먼저 덮는다
        const rest = queue.filter((s) => {
          // PROMO=1: 킹이 승급 칸에 있는 판만
          if (process.env.PROMO && s.wk !== s.p - 8) return false;
          const g = lucenaMove(s);
          // RULE=단계: 방법이 그 단계를 고른 판만
          if (process.env.RULE) return g?.rule === process.env.RULE;
          return !(
            g &&
            (g.rule === "queen" || g.rule === "capture") &&
            moveValue(s, g) > 0
          );
        });
        console.log(`퀸 되기·룩 잡기 뒤 남은 판 ${rest.length}`);
        learnRules(rest, maxRules);
        return;
      }
      const train = new Map<number, RookEnding>();
      for (const s of starts) train.set(rookKey(s), s);
      for (let it = 1; it <= Number(process.env.ITERS ?? 1); it++) {
        const t0 = performance.now();
        const { rules, left } = learnRules(
          [...train.values()],
          maxRules,
          false,
        );
        const { states, bad } = reachUnder(rules, starts);
        let added = 0;
        for (const s of states)
          if (!train.has(rookKey(s))) {
            train.set(rookKey(s), s);
            added++;
          }
        console.log(
          `되풀이 ${it}: 배운 판 ${train.size - added}, 규칙 ${rules.length}, 못 덮은 판 ${left.length}, 닿은 판 ${states.length}, 지는 수·규칙 없음 ${bad.length}, 새 판 ${added}, ${((performance.now() - t0) / 1000).toFixed(0)}초`,
        );
        if (added === 0 || it === Number(process.env.ITERS ?? 1)) {
          rules.forEach((r, i) => {
            console.log(`  ${i + 1}. ${ruleName(r)}`);
          });
          for (const s of [...left, ...bad].slice(
            0,
            Number(process.env.N ?? 5),
          ))
            console.log(`  남음 ${fen(s)}`);
        }
        if (added === 0 && bad.length === 0) break;
      }
    },
  );
});

describe("루세나 실패 까닭(도구)", () => {
  it.runIf(process.env.WHY)(
    "증명이 실패로 센 판에서, 공용 판정이 실패로 보는 첫 자리까지 흑의 갈래를 따라간다",
    () => {
      for (const f of (process.env.WHY as string).split(";")) {
        let s = fromFen(`${f.trim()} w`);
        const line: string[] = [];
        for (let i = 0; i < 30; i++) {
          const g = lucenaMove(s);
          if (!g) {
            line.push("수 없음");
            break;
          }
          const v = lucenaVerdict(s, g);
          line.push(`${fen(s)}  ${sq(g.from)}-${sq(g.to)} ${g.rule} → ${v}`);
          if (v !== "next") break;
          const a = playRook(s, g);
          const bad = rookMoves(a)
            .map((r) => playRook(a, r))
            .find(
              (b) =>
                rookOutcome(b) === null && proveLucena([b]).failures.length > 0,
            );
          if (!bad) {
            line.push("(실패 갈래 없음: 맴돌기나 깊이 상한)");
            break;
          }
          s = bad;
        }
        console.log(line.join("\n"));
      }
    },
  );
});

describe("루세나 흑 응수 시간(도구)", () => {
  it.runIf(process.env.DEFENSE_TIME)(
    "강의 범위 판에서 무작위 수 3~5개를 둔 흑 차례 판마다 lucenaDefense 한 번의 시간과 상한에 닿은 비율을 잰다",
    () => {
      const times: number[] = [];
      let worst = "";
      let worstMs = 0;
      let hits = 0;
      const budget = Number(process.env.BUDGET ?? 4000);
      const samples = Number(process.env.SAMPLES ?? 500);
      // 씨앗을 고정한 난수(mulberry32): 언제 돌려도 같은 판들
      let seed = Number(process.env.SEED ?? 20261209) >>> 0;
      const rand = () => {
        seed = (seed + 0x6d2b79f5) >>> 0;
        let t = seed;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const starts = lucenaDefinition();
      // 시작 판에서 백·흑 번갈아 무작위 수 3~5개(반수)를 두고, 흑 차례 판이면 lucenaDefense를 한 번 부른다
      while (times.length < samples) {
        let s = starts[Math.floor(rand() * starts.length)] as RookEnding;
        const plies = 3 + Math.floor(rand() * 3);
        let ok = true;
        for (let k = 0; k < plies; k++) {
          const moves = rookMoves(s);
          if (!moves.length) {
            ok = false;
            break;
          }
          s = playRook(s, moves[Math.floor(rand() * moves.length)] as never);
          if (rookOutcome(s) !== null || s.p < 0 || s.wr < 0 || s.br < 0) {
            ok = false;
            break;
          }
        }
        // 흑 차례 판만(백이 마지막 수를 둔 판)
        if (!ok || s.turn !== "b") continue;
        const info = { hitBudget: false };
        const t0 = performance.now();
        lucenaDefense(s, budget, info);
        const dt = performance.now() - t0;
        if (info.hitBudget) hits++;
        if (dt > worstMs) {
          worstMs = dt;
          worst = fen(s);
        }
        times.push(dt);
      }
      times.sort((x, y) => x - y);
      const at = (q: number) =>
        (times[Math.floor((times.length - 1) * q)] as number).toFixed(1);
      console.log(
        `lucenaDefense ${times.length}번(무작위 수 3~5개): 가운데 ${at(0.5)}ms, 99% ${at(0.99)}ms, 가장 김 ${at(1)}ms, 상한 ${budget}판에 닿음 ${hits}번(${((hits / times.length) * 100).toFixed(1)}%)`,
      );
      console.log(`  가장 느린 판: ${worst}`);
    },
  );
});

describe("루세나 한 판 두기(도구)", () => {
  it.runIf(process.env.PLAY)(
    "방법과 가장 오래 버티는 흑으로 끝까지 둔다",
    () => {
      let s = fromFen(`${(process.env.PLAY as string).trim()} w`);
      for (let i = 0; i < 30; i++) {
        const g = lucenaMove(s);
        if (!g) break;
        const a = playRook(s, g);
        const o = rookOutcome(a);
        console.log(
          `${fen(s)}  ${sq(g.from)}-${sq(g.to)} ${g.rule}${o ? ` → ${o}` : ""}`,
        );
        if (o !== null) break;
        const r = lucenaDefense(a);
        if (!r) break;
        s = playRook(a, r);
        console.log(`    흑 ${sq(r.from)}-${sq(r.to)}`);
        if (rookOutcome(s) !== null) break;
      }
    },
  );
});

describe("루세나 판 하나의 수 값(도구)", () => {
  it.runIf(process.env.WINS)(
    "판마다 백 수의 값을 찍는다(작을수록 빨리 이김)",
    () => {
      for (const f of (process.env.WINS as string).split(";")) {
        const s = fromFen(`${f.trim()} w`);
        const list = rookMoves(s)
          .map((m) => ({ m, v: moveValue(s, m) }))
          .filter((x) => x.v > 0)
          .sort((x, y) => x.v - y.v)
          .map((x) => `${sq(x.m.from)}-${sq(x.m.to)}(${x.v})`);
        console.log(
          `${f.trim()}  방법 ${(() => {
            const g = lucenaMove(s);
            return g ? `${sq(g.from)}-${sq(g.to)} ${g.rule}` : "없음";
          })()}  이기는 수 ${list.join(" ")}`,
        );
      }
    },
  );
});

describe("루세나 이기는 수 꼴(도구)", () => {
  it.runIf(process.env.CLASSIFY)("판 묶음마다 이기는 수의 꼴을 센다", () => {
    const starts = lucenaStarts(2, 1, 8, 8, 8, 7);
    // 묶는 열쇠: CLASSIFY=wk,bk 처럼 featuresOf 항목 이름을 쉼표로(없으면 하나로)
    const keys = (process.env.CLASSIFY as string)
      .split(",")
      .filter((k) => k !== "all") as (keyof ReturnType<typeof featuresOf>)[];
    const groups = new Map<
      string,
      { n: number; some: Map<string, number>; every: Map<string, number> }
    >();
    for (const s of starts) {
      const f = featuresOf(s);
      const key = keys.map((k) => `${k}=${f[k]}`).join(" ") || "전체";
      let g = groups.get(key);
      if (!g) {
        g = { n: 0, some: new Map(), every: new Map() };
        groups.set(key, g);
      }
      g.n++;
      const by = new Map<string, boolean[]>();
      for (const m of rookMoves(s)) {
        const sh = shapeOf(s, m);
        const list = by.get(sh) ?? [];
        list.push(moveValue(s, m) > 0);
        by.set(sh, list);
      }
      for (const [sh, list] of by) {
        if (list.some(Boolean)) g.some.set(sh, (g.some.get(sh) ?? 0) + 1);
        if (list.every(Boolean)) g.every.set(sh, (g.every.get(sh) ?? 0) + 1);
      }
    }
    // SHAPE=꼴: 그 꼴로 이기는 수가 없는 판이 조건 값마다 몇인지(지는 판이 몰리는 조건 찾기)
    const want = process.env.SHAPE;
    if (want) {
      const fails = starts.filter((s) => {
        if (process.env.ONLY_KEY) {
          const f = featuresOf(s) as Record<string, string>;
          const [k, v] = process.env.ONLY_KEY.split("=") as [string, string];
          if (!v.split("|").includes(f[k] as string)) return false;
        }
        return !rookMoves(s).some(
          (m) => shapeOf(s, m) === want && moveValue(s, m) > 0,
        );
      });
      console.log(`${want}: 이기지 못하는 판 ${fails.length}`);
      const all = Object.keys(featuresOf(starts[0] as RookEnding));
      for (const k of all) {
        const tot = new Map<string, number>();
        const bad = new Map<string, number>();
        for (const s of starts)
          tot.set(
            (featuresOf(s) as Record<string, string>)[k] as string,
            (tot.get((featuresOf(s) as Record<string, string>)[k] as string) ??
              0) + 1,
          );
        for (const s of fails) {
          const v = (featuresOf(s) as Record<string, string>)[k] as string;
          bad.set(v, (bad.get(v) ?? 0) + 1);
        }
        if (bad.size > 12) continue;
        console.log(
          `  ${k}: ${[...bad]
            .sort()
            .map(([v, n]) => `${v}=${n}/${tot.get(v)}`)
            .join(" ")}`,
        );
      }
      for (const s of fails.slice(0, Number(process.env.N ?? 5)))
        console.log(`  ${fen(s)}`);
      return;
    }
    for (const [key, g] of [...groups].sort()) {
      const always = [...g.every]
        .filter(([, n]) => n === g.n)
        .map(([sh]) => sh);
      const top = [...g.some]
        .sort((a, b) => b[1] - a[1])
        .slice(0, Number(process.env.N ?? 6))
        .map(([sh, n]) => `${sh} ${n}`);
      console.log(
        `${key} (${g.n}판) 늘: ${always.join(" ") || "-"} | 많이: ${top.join(", ")}`,
      );
    }
  });
});

describe("룩 끝내기 방법 확인", () => {
  it.runIf(process.env.FEN)("이기는 수 찾기", () => {
    const pos = (process.env.FEN as string).split(" ");
    const cells = Array<string>(64).fill("");
    let i = 0;
    for (const ch of pos[0] as string) {
      if (ch === "/") continue;
      if (/\d/.test(ch)) i += Number(ch);
      else
        cells[i++] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
    }
    const s = toRookEnding(cells, pos[1] as "w" | "b") as RookEnding;
    const n = Number(process.env.DEPTH ?? 4);
    if (process.env.HOLD) {
      // 지키는 쪽 차례: 수마다 폰 편이 n수 안에 이기는지
      const memo = new Map<string, boolean>();
      for (const m of rookMoves(s)) {
        const a = playRook(s, m);
        const o = rookOutcome(a);
        const lost = o === "win" || (o === null && winsWithin(a, n, memo));
        console.log(
          `${sq(m.from)}-${sq(m.to)}: ${o === "hold" ? "비김" : lost ? "짐" : `${n}수 안에 지지 않음`}`,
        );
      }
      return;
    }
    if (process.env.GUIDE) {
      const g = process.env.GUIDE === "P" ? philidorMove(s) : lucenaMove(s);
      console.log(
        `방법: ${g ? `${sq(g.from)}-${sq(g.to)} ${g.rule}` : "없음"} / 둘 수 ${rookMoves(
          s,
        )
          .map((m) => `${sq(m.from)}-${sq(m.to)}`)
          .join(" ")}`,
      );
      return;
    }
    if (process.env.PV) {
      // 가장 빨리 이기는 수와 가장 오래 버티는 흑의 수를 이어 찍는다
      const memo = new Map<string, boolean>();
      const minWin = (b: RookEnding) => {
        for (let k = 1; k <= n; k++) if (winsWithin(b, k, memo)) return k;
        return 99;
      };
      let cur = s;
      const line: string[] = [];
      for (let ply = 0; ply < 12; ply++) {
        let bestM: { m: { from: number; to: number }; k: number } | null = null;
        for (const m of rookMoves(cur)) {
          const a = playRook(cur, m);
          const o = rookOutcome(a);
          let k = 99;
          if (o === "win") k = 0;
          else if (o === null)
            k = Math.max(
              ...rookMoves(a).map((r) => {
                const b = playRook(a, r);
                const ob = rookOutcome(b);
                return ob === "win" ? 0 : ob === "hold" ? 99 : minWin(b);
              }),
            );
          if (!bestM || k < bestM.k) bestM = { m, k };
        }
        if (!bestM || bestM.k >= 99) break;
        line.push(`${sq(bestM.m.from)}-${sq(bestM.m.to)}`);
        const a = playRook(cur, bestM.m);
        if (rookOutcome(a) === "win") break;
        let worst: { b: RookEnding; k: number; r: string } | null = null;
        for (const r of rookMoves(a)) {
          const b = playRook(a, r);
          const ob = rookOutcome(b);
          const k = ob === "win" ? 0 : minWin(b);
          if (!worst || k > worst.k)
            worst = { b, k, r: `${sq(r.from)}-${sq(r.to)}` };
        }
        if (!worst) break;
        line.push(`(${worst.r})`);
        cur = worst.b;
      }
      console.log(`이김 줄: ${line.join(" ")}`);
      return;
    }
    const memo = new Map<string, boolean>();
    for (const m of rookMoves(s)) {
      const a = playRook(s, m);
      const o = rookOutcome(a);
      const win =
        o === "win" ||
        (o === null &&
          rookMoves(a).every((r) => {
            const b = playRook(a, r);
            const ob = rookOutcome(b);
            return ob === "win" || (ob === null && winsWithin(b, n - 1, memo));
          }));
      if (win) console.log(`이김 ${n}수 안: ${sq(m.from)}-${sq(m.to)}`);
    }
  });
  it.runIf(process.env.ONE)("판 하나 확인", () => {
    const pos = (process.env.ONE as string).split(" ");
    const cells = Array<string>(64).fill("");
    let i = 0;
    for (const ch of pos[0] as string) {
      if (ch === "/") continue;
      if (/\d/.test(ch)) i += Number(ch);
      else
        cells[i++] = (ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase();
    }
    const s = toRookEnding(cells, "w") as RookEnding;
    const lucena = s.pawn === "w";
    // TIE=last: 고르는 칸이 여럿일 때 뒤 칸을 고른다
    const tie = process.env.TIE === "last" ? "last" : "first";
    const p = lucena ? proveLucena([s], tie) : provePhilidor([s], tie);
    console.log(
      `판 하나: 판 ${p.nodes}, 실패 ${p.failures.length}, 가장 긴 ${p.longest}`,
    );
    if (p.failures.length && lucena)
      trace(
        s,
        (x) => lucenaMove(x, tie),
        (x) => proveLucena([x], tie).failures.length === 0,
      );
  });
  it.runIf(process.env.TRACE === "L")("루세나 실패 갈래", () => {
    const starts = lucenaStarts(
      Number(process.env.GAP ?? 2),
      Number(process.env.RGAP ?? 1),
      Number(process.env.BKROWS ?? 8),
      Number(process.env.BRROWS ?? 8),
      Number(process.env.WRROWS ?? 8),
      Number(process.env.MAXGAP ?? 7),
    );
    const p = proveLucena(starts);
    const ok = (s: RookEnding) => proveLucena([s]).failures.length === 0;
    for (const f of p.failures.slice(0, Number(process.env.N ?? 2)))
      trace(f, (s) => lucenaMove(s), ok);
  });
  it.runIf(process.env.TRACE === "P")("필리도르 실패 갈래", () => {
    const starts = philidorStarts(
      Number(process.env.EVERY ?? 97),
      0,
      (process.env.FILES ?? "0,1,2,3").split(",").map(Number),
    );
    // 시작 판에서 실패 판까지 수순을 찍으려고 부모를 기억하며 다시 찾는다
    const parent = new Map<number, { from: number; line: string }>();
    const seen = new Set<number>();
    const queue: RookEnding[] = [];
    for (const s of starts) {
      const k = rookKey(s);
      if (!seen.has(k)) {
        seen.add(k);
        queue.push(s);
        parent.set(k, { from: -1, line: fen(s) });
      }
    }
    const pathOf = (k: number) => {
      const out: string[] = [];
      let at = k;
      while (at !== -1) {
        const p = parent.get(at);
        if (!p) break;
        out.unshift(p.line);
        at = p.from;
      }
      return out.join("\n");
    };
    let shown = 0;
    for (
      let i = 0;
      i < queue.length && shown < Number(process.env.N ?? 2);
      i++
    ) {
      const s = queue[i] as RookEnding;
      const k = rookKey(s);
      const g = philidorMove(s);
      if (!g) {
        console.log(`${pathOf(k)}\n수 없음\n`);
        shown++;
        continue;
      }
      const a = playRook(s, g);
      const o = rookOutcome(a);
      const head = `${sq(g.from)}-${sq(g.to)}(${g.rule})`;
      if (o === "hold") continue;
      if (o === "win") {
        console.log(`${pathOf(k)}\n${head} → 짐\n`);
        shown++;
        continue;
      }
      for (const r of rookMoves(a)) {
        const b = playRook(a, r);
        const ob = rookOutcome(b);
        if (ob === "hold") continue;
        const line = `${head} ...${sq(r.from)}-${sq(r.to)}`;
        if (ob === "win") {
          console.log(`${pathOf(k)}\n${line} → 짐\n`);
          shown++;
          break;
        }
        const kb = rookKey(b);
        if (seen.has(kb)) continue;
        seen.add(kb);
        parent.set(kb, { from: k, line: `${line}  ${fen(b)}` });
        queue.push(b);
      }
    }
  });
  it.runIf(process.env.SCOPE)("루세나 범위 재기(도구)", () => {
    const t = performance.now();
    // MIRROR=1: 좌우 거울 판(흑 킹이 a쪽)
    const flipFile = (i: number) => (i < 0 ? i : (i & ~7) | (7 - (i & 7)));
    const mirrorIf = (s: RookEnding): RookEnding =>
      process.env.MIRROR
        ? {
            ...s,
            wk: flipFile(s.wk),
            wr: flipFile(s.wr),
            bk: flipFile(s.bk),
            br: flipFile(s.br),
            p: flipFile(s.p),
          }
        : s;
    const starts = lucenaStarts(
      Number(process.env.GAP ?? 2),
      Number(process.env.RGAP ?? 1),
      Number(process.env.BKROWS ?? 8),
      Number(process.env.BRROWS ?? 8),
      Number(process.env.WRROWS ?? 8),
      Number(process.env.MAXGAP ?? 7),
    ).map(mirrorIf);
    for (const tie of ["first", "last"] as const) {
      const p = proveLucena(starts, tie);
      console.log(
        `루세나 ${tie}: 시작 ${starts.length}, 판 ${p.nodes}, 실패 ${p.failures.length}, 가장 긴 ${p.longest}, ${((performance.now() - t) / 1000).toFixed(1)}초`,
      );
      for (const f of p.failures.slice(0, 8)) console.log(`  ${fen(f)}`);
      // 흑 룩 가로줄마다 실패 수(방법을 고칠 때 본다)
      const byRank = new Map<number, [number, number]>();
      for (const s of starts) {
        const r = 8 - (s.br >> 3);
        const v = byRank.get(r) ?? [0, 0];
        v[1]++;
        byRank.set(r, v);
      }
      for (const f of p.failures) {
        const v = byRank.get(8 - (f.br >> 3)) as [number, number];
        v[0]++;
      }
      console.log(
        `  흑 룩 가로줄별 실패/시작: ${[...byRank]
          .sort((a, b) => a[0] - b[0])
          .map(([r, [x, n]]) => `${r}:${x}/${n}`)
          .join(" ")}`,
      );
    }
  });
  it.runIf(process.env.PSCOPE)("필리도르 범위 재기(도구)", () => {
    const t = performance.now();
    const every = Number(process.env.EVERY ?? 97);
    const files = (process.env.FILES ?? "0,1,2,3").split(",").map(Number);
    const kings: [number, number][] = process.env.KINGS
      ? [
          [-1, 7],
          [1, 7],
          [-1, 6],
          [0, 6],
          [1, 6],
        ]
      : [[0, 7]];
    const loose = (process.env.LOOSE ?? "").split(",");
    const ranks = (process.env.RANKS ?? "4").split(",").map(Number);
    const starts = philidorStarts(
      every,
      0,
      files,
      kings,
      {
        rank3: loose.includes("rank3"),
        attack: loose.includes("attack"),
      },
      ranks,
    );
    for (const tie of ["first", "last"] as const) {
      // 실패한 판(닿은 판 가운데 방법이 지는 판)을 넉넉히 센다
      const p = provePhilidor(starts, tie, 1_000_000);
      console.log(
        `필리도르 ${tie}: 시작 ${starts.length}, 판 ${p.nodes}, 실패 ${p.failures.length}, ${((performance.now() - t) / 1000).toFixed(1)}초`,
      );
      for (const f of p.failures.slice(0, 8)) console.log(`  ${fen(f)}`);
    }
  });
});
