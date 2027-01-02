/*
 * 룩 끝내기 방법 확인(docs/26 6절 「룩 끝내기 기초」). 수십만 판을 따라가 `pnpm --filter @game/chess-ai bench`로 돈다.
 * - 필리도르: 표본 판(`philidorStarts`) 모두에서, 방법(`philidorMove`)이 고른 백의 수와 흑이 둘 수 있는 모든 수로 닿는
 *   판을 끝까지 찾아 흑이 이기는 판이 하나도 없는지 본다. 고를 칸이 여럿이면 앞·뒤 고르기 둘 다
 * - 루세나: 강의의 루세나 자리(`lucenaDefinition`, 흑 킹이 h쪽인 245판과 그 거울 245판) 모두에서 방법(`lucenaMove`)이
 *   흑의 모든 응수에 맴돌지 않고 이기는지 본다. 고를 칸이 여럿이면 앞·뒤 고르기 둘 다. 승패표로 정의 판이 모두 이기는
 *   판인지, 강의가 범위를 좁힌 까닭(더 넓은 판에서는 방법이 이기지 못하는 판이 있음)도 기록과 맞춘다
 * 기록 새로 만들기: 방법이나 표본을 바꾸면 `UPDATE=1`로 돌려 찍힌 JSON으로 `rook-ending-proofs.json`을 바꾼다.
 * 방법을 고칠 때 쓰는 도구(실패 갈래·이기는 수·점검)는 `rook-ending-explore.strength.ts`에 있다.
 */
import { toFen } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { type RookEnding, rookCells, rookKey, toRookEnding } from "./krpkr";
import { buildLucenaTable, lucenaValue } from "./lucena-table";
import { rookProofSource } from "./proof-source-suite";
import {
  lucenaDefinition,
  lucenaStarts,
  mirrorRook,
  philidorStarts,
  proveLucena,
  provePhilidor,
} from "./rook-ending";
import RECORD from "./rook-ending-proofs.json";

declare const console: { log(...args: unknown[]): void };
declare const performance: { now(): number };
declare const process: { env: Record<string, string | undefined> };

const UPDATE = process.env.UPDATE === "1";

const fen = (s: RookEnding) =>
  toFen({
    board: rookCells(s) as never,
    turn: s.turn,
    castling: "",
    ep: null,
    halfmove: 0,
    fullmove: 1,
  });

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

/** 폰 칸마다 승패표를 한 번만 만든다 */
const tables = new Map<number, ReturnType<typeof buildLucenaTable>>();
function tableFor(pawn: number) {
  let t = tables.get(pawn);
  if (!t) {
    t = buildLucenaTable(pawn);
    tables.set(pawn, t);
  }
  return t;
}

/** 강의가 범위를 좁힌 까닭으로 재는 넓은 범위: 흑 킹 5~8번째 가로줄에서 폰과 세 세로줄 이상, 백 룩 가로줄은 모두 */
const wider = () => lucenaStarts(3, 1, 4, 8, 8, 7);

describe.runIf(!UPDATE)("루세나 승패표", () => {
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
    // 강의의 루세나 자리(490판)는 이 판들이나 그 거울 판 안에 든다
    const keys = new Set(starts.map(rookKey));
    expect(
      lucenaDefinition()
        .filter(
          (s) => !keys.has(rookKey(s)) && !keys.has(rookKey(mirrorRook(s))),
        )
        .map(fen),
    ).toEqual([]);
    console.log(
      `루세나 승패표: 시작 ${starts.length} 모두 이김, ${((performance.now() - t0) / 1000).toFixed(1)}초`,
    );
  });
});

describe("룩 끝내기 방법 확인", () => {
  it.runIf(!UPDATE)(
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
  it.runIf(!UPDATE)(
    "루세나: 강의의 루세나 자리 모두(거울 판 포함)에서 흑이 어떻게 두어도 방법이 이긴다(기록과 같다)",
    () => {
      const starts = lucenaDefinition();
      expect(starts.length).toBe(RECORD.lucena.starts);
      for (const tie of ["first", "last"] as const) {
        const p = proveLucena(starts, tie);
        console.log(
          `루세나 ${tie}: 시작 ${starts.length}, 따라간 판 ${p.nodes}, 실패 ${p.failures.length}, 가장 긴 ${p.longest}`,
        );
        expect(p.failures.map(fen)).toEqual([]);
        expect(p.nodes).toBe(RECORD.lucena.nodes[tie]);
        expect(p.longest).toBe(RECORD.lucena.longest[tie]);
      }
    },
  );
  it.runIf(!UPDATE)(
    "루세나: 강의 범위보다 넓은 판(흑 킹 5~8번째 가로줄, 백 룩 가로줄 모두)에서는 방법이 이기지 못하는 판이 있다(강의가 범위를 좁힌 까닭, 기록과 같다)",
    () => {
      const starts = wider();
      expect(starts.length).toBe(RECORD.lucenaWider.starts);
      for (const tie of ["first", "last"] as const) {
        const p = proveLucena(starts, tie);
        console.log(
          `루세나 넓은 범위 ${tie}: 시작 ${starts.length}, 실패 ${p.failures.length}`,
        );
        expect(p.failures.length).toBe(RECORD.lucenaWider.failures[tie]);
      }
    },
  );
  it.runIf(UPDATE)("기록 새로 만들기", () => {
    const ph = philidorStarts();
    const lu = lucenaDefinition();
    const wide = wider();
    const pf = provePhilidor(ph, "first");
    const pl = provePhilidor(ph, "last");
    const lf = proveLucena(lu, "first");
    const ll = proveLucena(lu, "last");
    console.log(
      JSON.stringify(
        {
          source: rookProofSource(),
          philidor: {
            starts: ph.length,
            nodes: { first: pf.nodes, last: pl.nodes },
            failures: pf.failures.length + pl.failures.length,
          },
          lucena: {
            starts: lu.length,
            nodes: { first: lf.nodes, last: ll.nodes },
            longest: { first: lf.longest, last: ll.longest },
            failures: lf.failures.length + ll.failures.length,
          },
          lucenaWider: {
            starts: wide.length,
            failures: {
              first: proveLucena(wide, "first").failures.length,
              last: proveLucena(wide, "last").failures.length,
            },
          },
        },
        null,
        2,
      ),
    );
  });
});
