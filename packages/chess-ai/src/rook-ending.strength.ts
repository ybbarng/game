/*
 * 룩 끝내기 방법 확인(docs/26 6절 「룩 끝내기 기초」). 수십만 판을 따라가 `pnpm --filter @game/chess-ai bench`로 돈다.
 * - 필리도르: 표본 판(`philidorStarts`) 모두에서, 방법(`philidorMove`)이 고른 백의 수와 흑이 둘 수 있는 모든 수로 닿는
 *   판을 끝까지 찾아 흑이 이기는 판이 하나도 없는지 본다. 고를 칸이 여럿이면 앞·뒤 고르기 둘 다
 * - 루세나: 위키백과 첫 그림과 같은 꼴(`lucenaCanonical`)에서 방법(`lucenaMove`)이 흑의 모든 응수에 이기는지 보고,
 *   이기지 못한 판을 기록과 맞춘다(아직 닫지 못한 범위, docs/26)
 * 기록 새로 만들기: 방법이나 표본을 바꾸면 `UPDATE=1`로 돌려 찍힌 JSON으로 `rook-ending-proofs.json`을 바꾼다.
 * 아래 「도구」 시험들은 환경 변수를 줄 때만 돈다(방법을 고칠 때 실패 갈래·이기는 수를 찍는다).
 */
import { toFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  playRook,
  type RookEnding,
  rookCells,
  rookKey,
  rookMoves,
  toRookEnding,
} from "./krpkr";
import { buildLucenaTable, lucenaValue } from "./lucena-table";
import {
  lucenaCanonical,
  lucenaMove,
  lucenaStarts,
  philidorMove,
  philidorStarts,
  proveLucena,
  provePhilidor,
  rookOutcome,
} from "./rook-ending";
import RECORD from "./rook-ending-proofs.json";

declare const console: { log(...args: unknown[]): void };
declare const performance: { now(): number };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";
/** 도구 시험을 돌릴 때는 기록 확인을 건너뛴다 */
const TOOL = Boolean(
  process.env.FEN ||
    process.env.ONE ||
    process.env.TABLE ||
    process.env.AUDIT ||
    process.env.TRACE ||
    process.env.SCOPE ||
    process.env.PSCOPE,
);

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

describe.runIf(!UPDATE && !TOOL)("루세나 승패표", () => {
  it("위키백과 그림과 맞고, 루세나 정의를 맞춘 백 차례 시작 판 13,720개가 모두 이기는 판이다", () => {
    const t0 = performance.now();
    // 위키백과 「Lucena position」 첫 그림(백 차례, White wins)과 다섯째 줄 다리 그림(이김)
    const first = fromFen("1K1k4/1P6/8/8/8/8/r7/2R5 w");
    const fifth = fromFen("3K4/3P2k1/8/8/8/8/2r5/5R2 w");
    // 같은 문서의 옆 체크 그림(de la Villa, Black to move draws)
    const villa = fromFen("4K3/4P1k1/8/8/8/8/r7/5R2 b");
    expect(lucenaValue(tableFor(first.p), first)).toBeGreaterThan(0);
    expect(lucenaValue(tableFor(fifth.p), fifth)).toBeGreaterThan(0);
    expect(lucenaValue(tableFor(villa.p), villa)).toBe(0);
    const starts = lucenaStarts(2, 1, 8, 8, 8, 7);
    expect(starts.length).toBe(13720);
    expect(
      starts.filter((s) => !lucenaValue(tableFor(s.p), s)).map(fen),
    ).toEqual([]);
    console.log(
      `루세나 승패표: 시작 ${starts.length} 모두 이김, ${((performance.now() - t0) / 1000).toFixed(1)}초`,
    );
  });
});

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
function tableFor(pawn: number) {
  let t = tables.get(pawn);
  if (!t) {
    t = buildLucenaTable(pawn);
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
      const starts = lucenaStarts(2, 1, 8, 8, 8, 7).filter((s) =>
        files.includes(s.p & 7),
      );
      const seen = new Set<number>();
      const queue: RookEnding[] = [];
      for (const s of starts) {
        const k = rookKey(s);
        if (!seen.has(k)) {
          seen.add(k);
          queue.push(s);
        }
      }
      const bad = new Map<string, RookEnding[]>();
      for (let i = 0; i < queue.length; i++) {
        const s = queue[i] as RookEnding;
        const g = lucenaMove(s);
        const t = tableFor(s.p);
        if (!g) {
          const list = bad.get("수 없음") ?? [];
          list.push(s);
          bad.set("수 없음", list);
          continue;
        }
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
      console.log(`닿은 판 ${queue.length}`);
      for (const [rule, list] of bad) {
        console.log(`${rule}: 이기는 판을 버린 수 ${list.length}`);
        for (const s of list.slice(0, Number(process.env.N ?? 3))) {
          const t = tableFor(s.p);
          const g = lucenaMove(s) as { from: number; to: number };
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
    const p = lucena ? proveLucena([s]) : provePhilidor([s]);
    console.log(
      `판 하나: 판 ${p.nodes}, 실패 ${p.failures.length}, 가장 긴 ${p.longest}`,
    );
    if (p.failures.length && lucena)
      trace(
        s,
        (x) => lucenaMove(x),
        (x) => proveLucena([x]).failures.length === 0,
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
  it.runIf(!UPDATE && !TOOL)(
    "필리도르: 표본 판 모두에서 흑이 어떻게 두어도 이기지 못한다(기록과 같다)",
    () => {
      const t = performance.now();
      const starts = philidorStarts();
      expect(starts.length).toBe(RECORD.philidor.starts);
      for (const tie of ["first", "last"] as const) {
        const p = provePhilidor(starts, tie);
        console.log(
          `필리도르 ${tie}: 시작 ${starts.length}, 따라간 판 ${p.nodes}, 실패 ${p.failures.length}, ${((performance.now() - t) / 1000).toFixed(1)}초`,
        );
        expect(p.failures.map(fen)).toEqual([]);
        expect(p.nodes).toBe(RECORD.philidor.nodes[tie]);
      }
    },
  );
  it.runIf(!UPDATE && !TOOL)(
    "루세나: 위키백과 첫 그림 꼴 판에서 증명된 판과 실패한 판이 기록과 같다",
    () => {
      const starts = lucenaCanonical();
      expect(starts.length).toBe(RECORD.lucena.starts);
      for (const tie of ["first", "last"] as const) {
        const p = proveLucena(starts, tie);
        console.log(
          `루세나 ${tie}: 시작 ${starts.length}, 따라간 판 ${p.nodes}, 실패 ${p.failures.length}, 가장 긴 ${p.longest}`,
        );
        expect(p.failures.map(fen)).toEqual(RECORD.lucena.failures[tie]);
        expect(p.longest).toBe(RECORD.lucena.longest[tie]);
      }
    },
  );
  it.runIf(UPDATE)("기록 새로 만들기", () => {
    const ph = philidorStarts();
    const lu = lucenaCanonical();
    const pf = provePhilidor(ph, "first");
    const pl = provePhilidor(ph, "last");
    const lf = proveLucena(lu, "first");
    const ll = proveLucena(lu, "last");
    console.log(
      JSON.stringify(
        {
          philidor: {
            starts: ph.length,
            nodes: { first: pf.nodes, last: pl.nodes },
            failures: pf.failures.length + pl.failures.length,
          },
          lucena: {
            starts: lu.length,
            longest: { first: lf.longest, last: ll.longest },
            failures: {
              first: lf.failures.map(fen),
              last: ll.failures.map(fen),
            },
          },
        },
        null,
        2,
      ),
    );
  });
  it.runIf(process.env.SCOPE)("루세나 범위 재기(도구)", () => {
    const t = performance.now();
    const starts = lucenaStarts(
      Number(process.env.GAP ?? 2),
      Number(process.env.RGAP ?? 1),
      Number(process.env.BKROWS ?? 8),
      Number(process.env.BRROWS ?? 8),
      Number(process.env.WRROWS ?? 8),
      Number(process.env.MAXGAP ?? 7),
    );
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
