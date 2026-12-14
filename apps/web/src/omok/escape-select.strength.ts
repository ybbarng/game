/*
 * 「금지에서 빠져나오기(흑)」 장면 고르기(escape-select-suite.ts). 두 가지로 돈다.
 * - 판 모으기: `SEEDS=1-300 LEVELS=2-2,1-2 OPENING=3,6 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/omok/escape-select.strength.ts`
 *   컴퓨터끼리 둔 렌주 판의 흑 차례 장면 가운데 가벼운 거르기(엔진 몰아붙이기 읽기)를 지나고, 흑이 손을 빼면 백이 넷을 만들어
 *   다음 수에 이기며 그 넷의 다섯 자리가 흑에게 금지인 장면을 찍는다.
 * - 다시 가르기: `SCENES=<앞 출력 파일>`을 주면 그 파일의 장면만 다시 가른다.
 * 가르기: 양쪽 모든 수 읽기로 흑의 모든 첫 수를 `WITHIN`(기본 4)수로 가르고, 지지 않는 수마다 방법(escape.ts `escapeWaysOf`)을
 * 붙여 `PICK`(모두 한 방법)이나 `MIXED`(섞임) 줄로 찍는다. 문제로 쓸지는 증명 bench(escape.strength.ts)가 다시 본다.
 * 환경 변수: `SEEDS`(예: 1-40), `LEVELS`(흑-백 단계, 예: 2-2,1-2), `OPENING`(씨앗으로 흩어 둘 첫 수, 쉼표로 여럿), `WITHIN`
 */
import { readFileSync } from "node:fs";

import {
  type Cell,
  forbiddenReason,
  pointAt,
  pointName,
} from "@game/omok-engine";
import { describe, expect, it } from "vitest";

import { escapeWaysOf } from "./escape";
import {
  AIM_MOVES,
  splitBlackMoves,
  whiteFirstMoves,
} from "./escape-proof-suite";
import {
  aimedTargets,
  boardFrom,
  gameScenes,
  looksLikeEscape,
  stonesOf,
} from "./escape-select-suite";
import { fourCount, shapeAt } from "./forbidden-shape-suite";
import { forcedWin } from "./forced-win-suite";
import {
  POINT_TABLE,
  pointChances,
  pointProblem,
} from "./point-shortcut-suite";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const env = process.env;
const [from, to] = (env.SEEDS ?? "1-10").split("-").map(Number) as [
  number,
  number,
];
const LEVELS = (env.LEVELS ?? "2-2")
  .split(",")
  .map((s) => s.split("-").map(Number) as [number, number]);
const OPENINGS = (env.OPENING ?? "4").split(",").map(Number);
const WITHIN = Number(env.WITHIN ?? 4);

/** 장면 하나를 가른다. 금지 노림이 아니면 null */
function classify(board: Cell[], tally: Record<string, number>) {
  const firsts = whiteFirstMoves(board, AIM_MOVES);
  if (firsts.length === 0) return null;
  const targets = aimedTargets(board, firsts);
  if (targets.length === 0) {
    tally["금지 노림 아님"] = (tally["금지 노림 아님"] ?? 0) + 1;
    return null;
  }
  const started = performance.now();
  const split = splitBlackMoves(board, "renju", WITHIN);
  const safe = [...split.wins, ...split.holds];
  const ways = safe.map((name) => ({
    at: name,
    ways: split.wins.includes(name)
      ? ["win"]
      : escapeWaysOf(board, pointAt(name), firsts, targets),
  }));
  const kinds = new Set(ways.map((w) => w.ways.join("+")));
  const tag = kinds.size === 1 ? "PICK" : "MIXED";
  tally[tag] = (tally[tag] ?? 0) + 1;
  return {
    tag,
    within: WITHIN,
    firsts: firsts.map(pointName),
    targets: targets.map(pointName),
    ways,
    ms: Math.round(performance.now() - started),
  };
}

describe.runIf(!env.SCENES && !env.PICKS)(
  "빠져나오기 장면 고르기: 판 모으기",
  () => {
    it("금지 노림이 있는 장면을 가르고 찍는다", () => {
      let seen = 0;
      const tally: Record<string, number> = {};
      const done = new Set<string>();
      for (const levels of LEVELS)
        for (const opening of OPENINGS)
          for (let seed = from; seed <= to; seed++)
            for (const s of gameScenes(levels, seed, opening)) {
              seen++;
              const key = s.board.join("");
              if (done.has(key)) continue;
              done.add(key);
              if (!looksLikeEscape(s.board, 3, tally)) continue;
              const c = classify(s.board, tally);
              if (c)
                console.log(
                  `${c.tag} ${JSON.stringify({ from: s.from, ...c, ...stonesOf(s.board) })}`,
                );
            }
      console.log(
        `장면 ${seen}, 다른 판 ${done.size}, ${JSON.stringify(tally)}`,
      );
      expect(seen).toBeGreaterThan(0);
    });
  },
);

describe.runIf(env.PICKS)("빠져나오기 장면 고르기: 묶음 고르기", () => {
  // 가르기 출력(`PICK`·`MIXED` 줄)에서 정답마다 방법 이름이 붙고(이기는 수·이름 없는 수가 없다), 노린 자리·금지 자리가 하나씩이며,
  // 금지 자리가 3·3이면 해설이 말하는 모양(꼴 바꾸기는 4·3, 거짓 금지는 사 없이 열린 셋 하나 이하)이 맞는 장면만 남긴다
  // (장목·4·4도 남긴다. 2026-12-14부터 해설이 금지 이름에 맞게 말한다). 한 판에서는 장면 하나만.
  // 그 가운데 `SIZE`개 묶음마다 자리 겉모습 지름길(point-shortcut-suite.ts, 단위 시험과 같은 셈)의 가장 센 맞힘을 세어 작은 묶음을 찍는다.
  it("지름길 기준을 지키는 묶음을 찾는다", () => {
    const size = Number(env.SIZE ?? 8);
    const rows = readFileSync(env.PICKS as string, "utf8")
      .split("\n")
      .filter((l) => /^(PICK|MIXED) /.test(l))
      .map(
        (l) =>
          JSON.parse(l.slice(l.indexOf("{"))) as {
            from: string;
            firsts: string[];
            targets: string[];
            ways: { at: string; ways: string[] }[];
            black: string[];
            white: string[];
          },
      );
    const games = new Set<string>();
    const reasons: Record<string, number> = {};
    for (const r of rows)
      for (const t of r.targets) {
        const after = boardFrom(r.black, r.white);
        after[pointAt(r.firsts[0] as string)] = 2;
        const reason = String(forbiddenReason(after, pointAt(t), 1, "renju"));
        reasons[reason] = (reasons[reason] ?? 0) + 1;
      }
    console.log(`금지 자리의 금지 이름: ${JSON.stringify(reasons)}`);
    const kept = rows.filter((r) => {
      if (r.firsts.length !== 1 || r.targets.length !== 1) return false;
      if (r.ways.length === 0) return false;
      if (r.ways.some((w) => w.ways.length === 0 || w.ways.includes("win")))
        return false;
      const board = boardFrom(r.black, r.white);
      const target = r.targets[0] as string;
      const afterAim = boardFrom(r.black, [...r.white, r.firsts[0] as string]);
      // 해설(escape.ts)은 금지 이름(3·3·4·4·장목)과 바뀐 꼴(`releaseAt`)로 줄을 고른다. 3·3일 때만 4·3·거짓 금지 모양을
      // 여기서 다시 센다(장목·4·4 판의 해설은 escape-explain.test.ts가 본다)
      if (forbiddenReason(afterAim, pointAt(target), 1, "renju") === "3·3") {
        if (shapeAt(board, target).openThrees.length < 2) return false;
        for (const w of r.ways) {
          const shape = shapeAt(placed(board, pointAt(w.at)), target);
          if (w.ways.includes("reshape"))
            if (fourCount(shape) !== 1 || shape.openThrees.length < 1)
              return false;
          if (w.ways.includes("pseudo"))
            if (fourCount(shape) !== 0 || shape.openThrees.length > 1)
              return false;
        }
      }
      // 흑에게 금지가 없는 규칙(자유)이면 흑이 쉬어도 백이 정한 수 안에 못 이긴다(위협이 금지 때문이다)
      if (forcedWin(board, 2, "free", WITHIN).wins) return false;
      const game = r.from.split("/").slice(0, 3).join("/");
      if (games.has(game)) return false;
      games.add(game);
      return true;
    });
    const chances = kept.map((r) =>
      pointChances(
        pointProblem(
          boardFrom(r.black, r.white),
          r.ways.map((w) => pointAt(w.at)),
        ),
      ),
    );
    const names = POINT_TABLE.names;
    console.log(
      `남은 장면 ${kept.length}: ${kept.map((r) => r.from).join(" ")}`,
    );
    kept.forEach((r, i) => {
      const c = chances[i] as Float64Array;
      let best = 0;
      for (let k = 1; k < c.length; k++)
        if ((c[k] as number) > (c[best] as number)) best = k;
      console.log(
        `  ${r.from}: 정답 ${r.ways.length}, 방법 ${[...new Set(r.ways.flatMap((w) => w.ways))].join("+")}, 가장 센 지름길 ${names[best]} ${(c[best] as number).toFixed(2)}`,
      );
    });
    {
      const sums = new Float64Array(names.length);
      for (const c of chances)
        for (let k = 0; k < sums.length; k++)
          sums[k] = (sums[k] as number) + (c[k] as number);
      const order = [...sums.keys()].sort(
        (a, b) => (sums[b] as number) - (sums[a] as number),
      );
      console.log(
        `전체 ${kept.length}장면에서 센 지름길: ${order
          .slice(0, 8)
          .map((k) => `${names[k]} ${(sums[k] as number).toFixed(2)}`)
          .join(" / ")}`,
      );
      const single = order.filter((k) => !(names[k] as string).includes("→"));
      console.log(
        `빼기 없는 지름길: ${single
          .slice(0, 8)
          .map((k) => `${names[k]} ${(sums[k] as number).toFixed(2)}`)
          .join(" / ")}`,
      );
    }
    // 묶음 고르기: 가장 센 지름길의 맞힘이 가장 작아지게, 장면을 하나씩 더한 뒤(욕심) 하나씩 맞바꿔 줄인다.
    // 시작 장면을 하나씩 바꿔 가며 되풀이한다(장면 수만큼).
    const worstOf = (pick: readonly number[]) => {
      const sums = new Float64Array(names.length);
      for (const i of pick) {
        const c = chances[i] as Float64Array;
        for (let k = 0; k < sums.length; k++)
          sums[k] = (sums[k] as number) + (c[k] as number);
      }
      let worst = 0;
      for (let k = 1; k < sums.length; k++)
        if ((sums[k] as number) > (sums[worst] as number)) worst = k;
      return { hits: sums[worst] as number, name: names[worst] as string };
    };
    const results = new Map<string, { hits: number; name: string }>();
    for (let s = 0; s < kept.length && size <= kept.length; s++) {
      let pick = [s];
      while (pick.length < size) {
        let best = -1;
        let bestHits = Number.POSITIVE_INFINITY;
        for (let i = 0; i < kept.length; i++) {
          if (pick.includes(i)) continue;
          const h = worstOf([...pick, i]).hits;
          if (h < bestHits) {
            bestHits = h;
            best = i;
          }
        }
        pick.push(best);
      }
      for (let improved = true; improved; ) {
        improved = false;
        const now = worstOf(pick).hits;
        for (let a = 0; a < pick.length && !improved; a++)
          for (let i = 0; i < kept.length && !improved; i++) {
            if (pick.includes(i)) continue;
            const next = pick.map((x, j) => (j === a ? i : x));
            if (worstOf(next).hits < now - 1e-9) {
              pick = next;
              improved = true;
            }
          }
      }
      const key = [...pick].sort((p, q) => p - q).join(",");
      results.set(key, worstOf(pick));
    }
    for (const [key, w] of [...results]
      .sort((a, b) => a[1].hits - b[1].hits)
      .slice(0, 5))
      console.log(
        `묶음 ${w.hits.toFixed(2)}/${size} (${w.name}): ${key
          .split(",")
          .map((i) => kept[Number(i)]?.from)
          .join(" ")}`,
      );
    expect(kept.length).toBeGreaterThan(0);
  });
});

const placed = (board: readonly Cell[], at: number): Cell[] => {
  const next = [...board];
  next[at] = 1;
  return next;
};

describe.runIf(env.SCENES)("빠져나오기 장면 고르기: 다시 가르기", () => {
  it("파일의 장면을 다시 가르고 찍는다", () => {
    const tally: Record<string, number> = {};
    const lines = readFileSync(env.SCENES as string, "utf8")
      .split("\n")
      .filter((l) => l.includes('"black"'));
    for (const line of lines) {
      const scene = JSON.parse(line.slice(line.indexOf("{"))) as {
        from: string;
        black: string[];
        white: string[];
      };
      const c = classify(boardFrom(scene.black, scene.white), tally);
      if (c)
        console.log(
          `${c.tag} ${JSON.stringify({ from: scene.from, ...c, black: scene.black, white: scene.white })}`,
        );
    }
    console.log(JSON.stringify(tally));
    expect(lines.length).toBeGreaterThan(0);
  });
});
