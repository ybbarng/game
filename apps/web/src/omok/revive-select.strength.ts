/*
 * 「되살아나는 셋」으로 이기는 수를 묻는 문제의 장면 찾기(docs/60-curriculum-omok.md 3-3). 쓸 장면이 없었다(2026-12-14).
 * 지금 있는 문제(revive-puzzles.ts)는 이기는 수 대신 판의 사실을 묻는다.
 *
 * 되살아나는 셋(『Renju for Beginners』 2.3절 그림 8 오른쪽 아래): 흑의 셋이 열린 넷이 될 자리가 흑에게 금지라 막혀 있을 때,
 * 흑이 다른 곳에 셋을 만들어 백이 그것을 막게 하는 사이 그 자리가 금지가 아니게 되어 막혔던 셋을 다시 쓴다.
 * 술어(`revives`): 흑 수 `r`가 사 없이 열린 셋을 만들고, 지금 흑에게 금지인 자리 `x`가 `r` 뒤 금지가 아니며 `x`에 두면 열린 넷
 * (다섯 자리 둘)이 생긴다.
 * 문제 조건(standing-rules 1절): 흑이 세 수 안에 반드시 이기는 첫 수(양쪽 모든 수 읽기, forced-win-suite.ts)가 모두 되살아나는
 * 셋이어야 한다(이기는 수만 정답이고, 그 정답이 개념 때문에 풀린다).
 *
 * - 찾기: `SEEDS=21-620 LEVELS=2-2,1-2 OPENING=3,6 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/revive-select.strength.ts`
 *   컴퓨터끼리 둔 렌주 판의 흑 차례 장면에서, 되살아나는 셋인 이기는 수가 있는 장면을 찍는다. 이기는 수가 모두 되살아나는 셋이면 `ONLY`,
 *   아니면 `MIX`.
 * - 가르기: `PICKS=<앞 출력 파일>`을 주면, 되살아나는 셋의 몫이 큰 여덟 장면마다 「금지 자리를 죽은 자리로 보는 풀이」(되살아나는 셋을
 *   모르는 풀이: 금지 자리에 백 돌이 있다고 치고 이기는 수를 찾음)가 이기는 수를 고르는지와, 되살아나는 셋만 정답으로 칠 때의 자리
 *   겉모습 지름길(point-shortcut-suite.ts) 가장 센 값을 찍는다.
 *
 * 2026-12-14 찾기 결과: 2,400판 흑 차례 장면 55,152개(다른 판 54,935)에서 되살아나는 셋이 이기는 장면 34개, 그 가운데 이기는 수가
 * 모두 되살아나는 셋인 장면은 0개다. 몫이 큰 여덟(1/2~2/3)에서도 되살아나는 셋을 모르는 풀이가 여덟 모두에서 이기는 수(1~4개)를
 * 찾고 그 수는 모두 실제로 이기는 수다. 되살아나는 셋만 정답으로 치면 다른 이기는 수가 오답이 되고(정답만 이기는 판이 아니다),
 * 자리 지름길 가장 센 값도 5.47/8로 3분의 2(5.33)를 넘는다.
 */
import { readFileSync } from "node:fs";

import {
  type Cell,
  fivePoints,
  forbiddenReason,
  pointAt,
  pointName,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { boardFrom, gameScenes, stonesOf } from "./escape-select-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import { forcedWinAfter, playable } from "./forced-win-suite";
import {
  POINT_TABLE,
  pointChances,
  pointProblem,
} from "./point-shortcut-suite";

declare const process: { env: Record<string, string | undefined> };
declare const console: { log(...a: unknown[]): void };

const env = process.env;
/** 흑이 이기는지 보는 수(첫 수 포함): 셋 → 백 막음 → 열린 넷 → 백 → 다섯 */
const WITHIN = Number(env.WITHIN ?? 3);
const LIMIT = 20_000_000;

const put = (b: readonly Cell[], at: number, s: 1 | 2): Cell[] => {
  const n = [...b];
  n[at] = s;
  return n;
};

/** 흑 수 `r`가 되살리는 금지 자리들(위 머리 주석의 술어). 되살아나는 셋이 아니면 빈 배열 */
function revives(board: readonly Cell[], r: number, forb: number[]): number[] {
  const own = shapeAt(board, pointName(r));
  if (fourCount(own) > 0 || own.openThrees.length === 0) return [];
  const after = put(board, r, 1);
  return forb.filter((x) => {
    if (x === r || forbiddenReason(after, x, 1, "renju") !== null) return false;
    const s = shapeAt(after, pointName(x));
    return Object.values(s.fours).some((spots) => (spots ?? []).length === 2);
  });
}

const winsAfter = (board: readonly Cell[], moves: readonly number[]) =>
  moves.filter((m) => forcedWinAfter(board, 1, "renju", m, WITHIN, LIMIT).wins);

describe.runIf(!env.PICKS)("되살아나는 셋 장면 찾기", () => {
  it("되살아나는 셋으로 이기는 장면을 찍는다", () => {
    const [from, to] = (env.SEEDS ?? "1-10").split("-").map(Number) as [
      number,
      number,
    ];
    const levels = (env.LEVELS ?? "2-2")
      .split(",")
      .map((s) => s.split("-").map(Number) as [number, number]);
    const openings = (env.OPENING ?? "4").split(",").map(Number);
    const done = new Set<string>();
    let seen = 0;
    let found = 0;
    for (const lv of levels)
      for (const opening of openings)
        for (let seed = from; seed <= to; seed++)
          for (const s of gameScenes(lv, seed, opening)) {
            seen++;
            const key = s.board.join("");
            if (done.has(key)) continue;
            done.add(key);
            const b = s.board;
            if (fivePoints(b, 1, "renju").length > 0) continue;
            if (fivePoints(b, 2, "renju").length > 0) continue;
            const forb: number[] = [];
            for (let q = 0; q < b.length; q++)
              if (b[q] === 0 && forbiddenReason(b, q, 1, "renju") !== null)
                forb.push(q);
            if (forb.length === 0) continue;
            const legal = playable(b, 1, "renju");
            const rs = legal.filter((r) => revives(b, r, forb).length > 0);
            const winning = winsAfter(b, rs);
            if (winning.length === 0) continue;
            found++;
            const wins = winsAfter(b, legal);
            const only = wins.every((m) => rs.includes(m));
            console.log(
              `${only ? "ONLY" : "MIX"} ${JSON.stringify({
                from: s.from,
                wins: wins.map(pointName),
                revive: winning.map(pointName),
                forbidden: forb.map(pointName),
                ...stonesOf(b),
              })}`,
            );
          }
    console.log(`장면 ${seen}, 다른 판 ${done.size}, 찾은 장면 ${found}`);
    expect(seen).toBeGreaterThan(0);
  });
});

describe.runIf(env.PICKS)("되살아나는 셋 장면 가르기", () => {
  it("모르는 풀이와 지름길 값을 찍는다", () => {
    const rows = readFileSync(env.PICKS as string, "utf8")
      .split("\n")
      .filter((l) => /^(MIX|ONLY) /.test(l))
      .map(
        (l) =>
          JSON.parse(l.slice(l.indexOf("{"))) as {
            from: string;
            wins: string[];
            revive: string[];
            forbidden: string[];
            black: string[];
            white: string[];
          },
      );
    console.log(
      `장면 ${rows.length}, 이기는 수가 모두 되살아나는 셋인 장면 ${rows.filter((r) => r.wins.length === r.revive.length).length}`,
    );
    const share = (r: (typeof rows)[number]) => r.revive.length / r.wins.length;
    const best = [...rows].sort((a, b) => share(b) - share(a)).slice(0, 8);
    const names = POINT_TABLE.names;
    const sums = new Float64Array(names.length);
    for (const r of best) {
      const board = boardFrom(r.black, r.white);
      const c = pointChances(pointProblem(board, r.revive.map(pointAt)));
      for (let k = 0; k < sums.length; k++)
        sums[k] = (sums[k] as number) + (c[k] as number);
      const dead = [...board];
      for (const f of r.forbidden) dead[pointAt(f)] = 2;
      const ignorant = winsAfter(dead, playable(dead, 1, "renju")).map(
        pointName,
      );
      console.log(
        `${r.from}: 이기는 수 ${r.wins.length}, 되살아나는 셋 ${r.revive.length}, 모르는 풀이가 찾는 이기는 수 ${ignorant.length}(실제로 이기는 수 ${ignorant.filter((n) => r.wins.includes(n)).length}, 되살아나는 셋 ${ignorant.filter((n) => r.revive.includes(n)).length})`,
      );
    }
    let k = 0;
    for (let i = 1; i < names.length; i++)
      if ((sums[i] as number) > (sums[k] as number)) k = i;
    console.log(
      `되살아나는 셋만 정답인 여덟 묶음의 가장 센 자리 지름길: ${names[k]} ${(sums[k] as number).toFixed(2)}/${best.length}`,
    );
    expect(rows.length).toBeGreaterThan(0);
  });
});
