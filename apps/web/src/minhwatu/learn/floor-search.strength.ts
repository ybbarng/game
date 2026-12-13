/*
 * 민화투 「바닥에 둘 때」 같은 달 예외(`FLOOR_SKIPS_SAME_MONTH`)를 없앨 수 있는지 재는 탐색 bench. 기본으로 건너뛰고,
 * `FLOOR_SEARCH=1`을 주면 돈다(인원마다 30만 판이면 이 맥에서 후보 모으기 약 30분, 꼴 세기 약 7분).
 * `FLOOR_SEARCH=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/minhwatu/learn/floor-search.strength.ts`
 * 판 수는 `FLOOR_GAMES`(기본 300000). 10만 판이면 기록과 같은 첫 시드, 그보다 많으면 셋이서·넷이서 첫 시드를 1,000,000·1,300,000으로
 * 옮겨 판 번호가 인원끼리 겹치지 않게 한다.
 *
 * `FLOOR_SEARCH=1`로 둘을 잰다.
 * - 모든 넷: 후보(`collectFloor`)에서 문제로 내는 개념만, 정답이 내가 혼자 모으는 약의 카드인 장면을 빼고, 예외 없이 모든 지름길로
 *   기준(넷의 3분의 2 미만)을 지키는 넷이 있는지 모두 센다. 모든 후보에서 「피한다 ribbon」이 1/2 이상(보기가 셋까지)이라 넷은 그 값이 1/2인
 *   후보를 셋 이상 써야 하니, 그런 후보 셋에 아무 후보 하나를 더한 넷을 모두 본다. 가장 덜 맞히는 넷과 그 넷을 막는 지름길을 찍는다.
 * - 갈림 꼴: 굴려 보기 전에 이 개념이 갈리는 곳마다 정답과 모르는 판정의 카드 종류를 센다. 모르는 판정이 띠를 두지 않거나
 *   정답이 띠인 꼴만 굴려 보고, 정답이 내가 모으는 약의 카드인지 함께 찍는다.
 *
 * 장면 꼴을 바꿔 보는 셈 둘(2026-12-14).
 * - `FLOOR_WIDE=1 FLOOR_POOL=<파일>`: 보기를 둘에서 넷까지, 손패의 다른 카드 수(바닥 카드를 먹는 수도)를 골라 더한 꼴마다 후보로 모아
 *   파일에 둔다(`collectWide`, 30만 판이면 약 33분). 개념이 갈리는 장면 가운데 먹을 수 있는 수가 있는 장면 수와 「내 약 카드 지키기」 하한도 찍는다.
 * - `FLOOR_ANALYZE=1 FLOOR_POOL=<파일> FLOOR_NS=2,3,4,5,6`: 그 후보로 문제 수마다 모든 묶음을 보아(한 판에 하나, 가지치기로 끝까지),
 *   가장 센 지름길이 가장 작은 묶음과 기준을 지나는 묶음 수를 찍는다(수 초).
 */
import { readFileSync, writeFileSync } from "node:fs";

import { YAK_CARDS } from "@game/minhwatu-engine";
import { describe, it } from "vitest";

import {
  broughtShortcuts,
  cardKind,
  hitChance,
  sameMonthShortcuts,
  shortcutsFor,
} from "@/hwatu/learn/strategy-pick";
import { groupFaults, lessonSlots } from "@/hwatu/learn/strategy-select-suite";

import {
  answerKeeps,
  collectFloor,
  FLOOR_SELECT,
  FLOOR_TAUGHT,
  type FloorCandidate,
  type FloorSelectParams,
  floorScenes,
  floorSelector,
  keepBound,
} from "./floor-select-suite";
import { FLOOR_LESSON_ID, floorShortcuts } from "./strategy-quiz";
import { capturesOf, type Move, type YakScene } from "./yak-quiz";

declare const console: { log(...args: unknown[]): void };
declare const process: { env: Record<string, string | undefined> };

const ON = process.env.FLOOR_SEARCH === "1";
/** 보기 꼴을 넓혀 후보를 모아 `FLOOR_POOL` 파일에 둔다(`FLOOR_WIDE=1`) */
const WIDE = process.env.FLOOR_WIDE === "1";
const POOL_FILE = process.env.FLOOR_POOL;
/** `FLOOR_POOL` 파일의 후보로 문제 수(`FLOOR_NS`)마다 모든 묶음을 센다(`FLOOR_ANALYZE=1`, 굴려 보기를 다시 하지 않는다) */
const ANALYZE = process.env.FLOOR_ANALYZE === "1";
const GAMES = Number(process.env.FLOOR_GAMES ?? 300_000);
const moved = GAMES > Math.max(...FLOOR_SELECT.tables.map((t) => t.games));
const P: FloorSelectParams = {
  ...FLOOR_SELECT,
  tables: [
    { players: 2, games: GAMES, seedStart: 400_000 },
    { players: 3, games: GAMES, seedStart: moved ? 1_000_000 : 500_000 },
    { players: 4, games: GAMES, seedStart: moved ? 1_300_000 : 600_000 },
  ],
};
const LIMIT = 8 / 3 - 1e-9;

const yakCard = (id: string) =>
  Object.values(YAK_CARDS).some((cs) => cs.includes(id));
const since = (t0: number) => `${Math.round((performance.now() - t0) / 1000)}s`;

/** 넓힌 보기 수: 둘에서 넷 */
const WIDE_OPTIONS = 4;

/**
 * 넓힌 보기 꼴 모두: 정답·모르는 판정의 수에, 손패의 다른 카드 수(바닥 카드를 먹는 수도 넣는다)를 하나도 안 더하거나 넷이 될
 * 때까지 골라 더한 것. 단원의 보기 꼴(`floorOptionsOf`: 바닥에 두는 다른 수 가운데 아는 판정 값이 큰 하나)보다 넓다
 */
function wideOptions(
  answer: Move,
  naive: Move,
  moves: readonly Move[],
): Move[][] {
  const rest = moves.filter(
    (m) => m.card !== answer.card && m.card !== naive.card,
  );
  const out: Move[][] = [];
  const grow = (from: number, picked: Move[]) => {
    out.push([answer, naive, ...picked]);
    if (picked.length === WIDE_OPTIONS - 2) return;
    for (let i = from; i < rest.length; i++) {
      const m = rest[i] as Move;
      if (picked.some((p) => p.card === m.card)) continue;
      grow(i + 1, [...picked, m]);
    }
  };
  grow(0, []);
  return out;
}

/**
 * 넓힌 후보 모으기: 단원의 후보 모으기(`collectFloor`)와 같은 장면·판정·개념 짝·굴려 보기 기준을, 넓힌 보기 꼴마다 따로 본다
 * (한 장면의 모든 수를 굴리는 것은 한 번만). 보기는 정답·모르는 판정의 수가 바닥에 둘 때만 쓴다(단원 물음 「어느 카드를 바닥에
 * 둘까」). 따로 거르지 않는 까닭: 먹을 수 있는 수가 있으면 판정이 먹는 수를 골라 이 개념이 갈리지 않고, 그 수를 아래에서 센다(30만 판에서 0). 이 개념이 갈리는 장면 가운데 바닥 카드를 먹을 수 있는 수가 있는 장면 수도 센다
 */
function collectWide(
  params: FloorSelectParams,
  log: (line: string) => void,
): { pool: FloorCandidate[]; splitScenes: number; eatScenes: number } {
  const t0 = performance.now();
  const sel = floorSelector(params);
  const pool: FloorCandidate[] = [];
  let splitScenes = 0;
  let eatScenes = 0;
  let rolled = 0;
  for (const played of floorScenes(params.tables)) {
    if (sel.sceneProblems(played.scene).length > 0) continue;
    const splits = sel.splits(played.scene);
    if (splits.length === 0) continue;
    const moves = sel.moves(played.scene);
    splitScenes++;
    if (moves.some((m) => capturesOf(played.scene, m).length > 0)) eatScenes++;
    let compared: FloorCandidate["comparison"] | null = null;
    for (const split of splits) {
      for (const options of wideOptions(split.answer, split.naive, moves)) {
        const sp = sel.splitting(played.scene, options);
        if (sp.length !== 1 || sp[0] !== split.concept) continue;
        if (compared === null && ++rolled % 500 === 0)
          log(`후보 모으는 중: 굴려 본 장면 ${rolled}개, ${since(t0)}`);
        compared ??= sel.compare(played.scene, moves, played.game);
        if (!sel.passes(compared, options, split.concept)) continue;
        pool.push({
          game: played.game,
          turn: played.turn,
          concept: split.concept,
          scene: played.scene,
          options,
          comparison: compared,
        });
      }
    }
  }
  return { pool, splitScenes, eatScenes };
}

describe("민화투 바닥에 둘 때 같은 달 예외 탐색(FLOOR_SEARCH=1일 때만)", () => {
  it.runIf(ON)("기준을 지키는 넷이 있는지 모든 넷을 본다", () => {
    const t0 = performance.now();
    let seen = 0;
    const pool = collectFloor(P, () => {
      if (++seen % 500 === 0)
        console.log(`후보 모으는 중: 굴려 본 장면 ${seen}개, ${since(t0)}`);
    });
    const feed = pool.filter(
      (c) => c.concept === FLOOR_TAUGHT && !answerKeeps(c),
    );
    const problems = feed.map((c) => ({
      options: c.options,
      at: 0,
      scene: c.scene,
    }));
    // 장면 고르기(`pickCombo`)와 같은 지름길: 모든 후보의 카드·가져오는 카드, 같은 달 빼고 고르기, 이 단원이 더한 것
    const shortcuts = [
      ...shortcutsFor<Move>(feed.flatMap((c) => c.options.map((o) => o.card))),
      ...sameMonthShortcuts<Move, YakScene>(capturesOf),
      ...broughtShortcuts(problems, capturesOf),
      ...floorShortcuts(),
    ];
    const hits = problems.map((q) =>
      Float64Array.from(shortcuts, (s) => hitChance(s, q)),
    );
    const rib = shortcuts.findIndex((s) => s.name === "피한다 ribbon");
    const halfSet = new Set<number>();
    const half = hits.flatMap((h, i) => ((h[rib] as number) < 1 ? [i] : []));
    for (const i of half) halfSet.add(i);
    // 단원 후보(`collectFloor`)는 보기가 셋까지라 1이 아닌 후보는 1/2 이상이다. 1인 후보를 둘 쓰면 2 + 1/2 × 2 = 3 > 8/3이라, 넷은 1/2인 후보를 셋 이상 쓴다
    if (hits.some((h) => (h[rib] as number) < 0.5))
      throw new Error(
        "「피한다 ribbon」이 1/2 아래인 후보가 있어 셈의 전제가 깨졌다",
      );
    console.log(
      `후보 ${pool.length}개, 문제 개념 후보 ${feed.length}개, 지름길 ${shortcuts.length}가지, 「피한다 ribbon」이 1/2인 후보 ${half.length}개, ${since(t0)}`,
    );
    const K = shortcuts.length;
    const s3 = new Float64Array(K);
    let best = Number.POSITIVE_INFINITY;
    let bestSet: number[] = [];
    let under = 0;
    let passed = 0;
    const sel = floorSelector(P, [FLOOR_TAUGHT]);
    for (let a = 0; a < half.length; a++) {
      if (a % 20 === 0)
        console.log(`넷 세는 중: 첫 후보 ${a}/${half.length}, ${since(t0)}`);
      for (let b = a + 1; b < half.length; b++)
        for (let c = b + 1; c < half.length; c++) {
          const three = [half[a], half[b], half[c]] as number[];
          // 지름길 값은 더할수록 늘기만 하니, 셋만으로 기준과 지금까지의 가장 작은 값을 함께 넘으면 넷째를 볼 것이 없다
          const stop = Math.max(best, LIMIT);
          let m3 = 0;
          for (let k = 0; k < K; k++) {
            s3[k] = three.reduce((n, i) => n + (hits[i]?.[k] as number), 0);
            if ((s3[k] as number) > m3) m3 = s3[k] as number;
          }
          if (m3 >= stop) continue;
          for (let d = 0; d < hits.length; d++) {
            if (three.includes(d)) continue;
            // 넷째도 1 아래인 후보면 차례가 뒤인 것만(같은 넷을 두 번 보지 않게)
            if (halfSet.has(d) && d < (three[2] as number)) continue;
            const h = hits[d] as Float64Array;
            const cut = Math.max(best, LIMIT);
            let m = 0;
            for (let k = 0; k < K && m < cut; k++) {
              const v = (s3[k] as number) + (h[k] as number);
              if (v > m) m = v;
            }
            if (m >= cut) continue;
            if (m < best) {
              best = m;
              bestSet = [...three, d];
            }
            if (m >= LIMIT) continue;
            under++;
            const members = [...three, d]
              .map((i) => feed[i] as FloorCandidate)
              .sort((x, y) => x.game - y.game);
            if (new Set(members.map((x) => x.game)).size < 4) continue;
            if (
              groupFaults(
                members.map((x) => ({ ...x, at: 0 })),
                sel,
                false,
              ).length > 0
            )
              continue;
            if (!lessonSlots(FLOOR_LESSON_ID, members, sel)) continue;
            passed++;
          }
        }
    }
    const blockers = shortcuts
      .map((s, k) => ({
        name: s.name,
        v: bestSet.reduce((n, i) => n + (hits[i]?.[k] as number), 0),
      }))
      .sort((x, y) => y.v - x.v)
      .slice(0, 6);
    if (bestSet.length === 0)
      console.log(
        "「피한다 ribbon」이 1 아래인 후보가 셋보다 적거나, 모든 넷이 셋만으로 기준에 걸려 볼 넷이 없다",
      );
    else {
      console.log(
        `가장 덜 맞히는 넷: 가장 센 지름길 ${best.toFixed(3)}(기준 8/3 미만), ${bestSet.map((i) => `${feed[i]?.game}판 ${feed[i]?.turn}째`).join(", ")}`,
      );
      for (const b of blockers) console.log(`  ${b.v.toFixed(3)} ${b.name}`);
    }
    console.log(
      `모든 지름길로 8/3 미만인 넷 ${under}개, 한 판 하나·묶음 검사·정답 자리까지 지나는 넷 ${passed}개, ${since(t0)}`,
    );
  });

  it.runIf(ANALYZE)("문제 수마다 가장 덜 맞히는 묶음을 모두 본다", () => {
    const t0 = performance.now();
    const pool: FloorCandidate[] = JSON.parse(
      readFileSync(POOL_FILE as string, "utf8"),
    );
    // 보기가 많은 후보(지름길이 덜 맞히는 쪽)부터 보아 작은 값에 빨리 닿게 한다
    const feed = pool
      .filter((c) => c.concept === FLOOR_TAUGHT && !answerKeeps(c))
      .sort(
        (a, b) =>
          b.options.length - a.options.length ||
          a.game - b.game ||
          a.turn - b.turn,
      );
    const problems = feed.map((c) => ({
      options: c.options,
      at: 0,
      scene: c.scene,
    }));
    // `FLOOR_SKIP_SAME=1`이면 단원 예외처럼 같은 달 빼고 고르기를 빼고 센다(이 셈이 묶음을 찾아내는지 보는 확인용:
    // 그 조건에서는 지금 단원의 넷이 있으니 기준을 지나는 묶음이 0개면 셈이 틀린 것이다)
    const skipSame = process.env.FLOOR_SKIP_SAME === "1";
    const shortcuts = [
      ...shortcutsFor<Move>(feed.flatMap((c) => c.options.map((o) => o.card))),
      ...(skipSame ? [] : sameMonthShortcuts<Move, YakScene>(capturesOf)),
      ...broughtShortcuts(problems, capturesOf),
      ...floorShortcuts(),
    ];
    const K = shortcuts.length;
    const hits = problems.map((q) =>
      Float64Array.from(shortcuts, (s) => hitChance(s, q)),
    );
    // i번 뒤 후보만의 지름길별 가장 작은 값(뒤로 갈수록 보기가 적어 값이 크다)
    const tailMin: Float64Array[] = [];
    tailMin[hits.length] = new Float64Array(K).fill(Number.POSITIVE_INFINITY);
    for (let i = hits.length - 1; i >= 0; i--) {
      const next = tailMin[i + 1] as Float64Array;
      const h = hits[i] as Float64Array;
      tailMin[i] = Float64Array.from({ length: K }, (_, k) =>
        Math.min(next[k] as number, h[k] as number),
      );
    }
    // 볼 문제 수(`FLOOR_NS`, 쉼표로, 기본 2·3·4)
    const counts = (process.env.FLOOR_NS ?? "2,3,4").split(",").map(Number);
    for (const n of counts) {
      const limit = (n * 2) / 3 - 1e-9;
      const sel = floorSelector(
        { ...FLOOR_SELECT, tables: P.tables, problems: n },
        [FLOOR_TAUGHT],
      );
      let best = Number.POSITIVE_INFINITY;
      let bestSet: number[] = [];
      let under = 0;
      let passed = 0;
      const chosen: number[] = [];
      const sums: Float64Array[] = Array.from(
        { length: n + 1 },
        () => new Float64Array(K),
      );
      // 지름길 값은 더할수록 늘기만 하니, 일부만으로 기준과 지금까지의 가장 작은 값을 함께 넘으면 더 붙이지 않는다
      const dfs = (from: number) => {
        const depth = chosen.length;
        if (depth === n) {
          const m = Math.max(...(sums[depth] as Float64Array));
          if (m < best) {
            best = m;
            bestSet = [...chosen];
          }
          if (m >= limit) return;
          under++;
          const members = chosen
            .map((i) => feed[i] as FloorCandidate)
            .sort((x, y) => x.game - y.game);
          if (
            groupFaults(
              members.map((x) => ({ ...x, at: 0 })),
              sel,
              false,
            ).length > 0
          )
            return;
          if (lessonSlots(FLOOR_LESSON_ID, members, sel)) passed++;
          return;
        }
        const prev = sums[depth] as Float64Array;
        const next = sums[depth + 1] as Float64Array;
        for (let i = from; i < hits.length; i++) {
          const game = (feed[i] as FloorCandidate).game;
          if (chosen.some((j) => (feed[j] as FloorCandidate).game === game))
            continue;
          const h = hits[i] as Float64Array;
          const cut = Math.max(best, limit);
          let m = 0;
          // 남은 자리는 i번 뒤 후보로 채우니, 자리마다 적어도 그 후보들의 가장 작은 값이 더해진다
          const rem = n - depth - 1;
          const after = tailMin[i + 1] as Float64Array;
          for (let k = 0; k < K && m < cut; k++) {
            const v = (prev[k] as number) + (h[k] as number);
            next[k] = v;
            const low = rem > 0 ? v + rem * (after[k] as number) : v;
            if (low > m) m = low;
          }
          if (m >= cut) continue;
          chosen.push(i);
          dfs(i + 1);
          chosen.pop();
        }
      };
      dfs(0);
      console.log(
        `문제 ${n}개: 가장 센 지름길이 가장 작은 묶음 ${best.toFixed(3)}(기준 ${((n * 2) / 3).toFixed(3)} 미만), ${bestSet.map((i) => `${feed[i]?.game}판 ${feed[i]?.turn}째 보기 ${feed[i]?.options.length}`).join(", ")}, 기준 아래 ${under}개, 묶음 검사·정답 자리까지 지남 ${passed}개, ${since(t0)}`,
      );
      for (const b of shortcuts
        .map((s, k) => ({
          name: s.name,
          v: bestSet.reduce((x, i) => x + (hits[i]?.[k] as number), 0),
        }))
        .sort((x, y) => y.v - x.v)
        .slice(0, 4))
        console.log(`  ${b.v.toFixed(3)} ${b.name}`);
    }
  });

  it.runIf(WIDE)("보기 꼴을 넓혀 후보를 모아 파일에 둔다", () => {
    if (!POOL_FILE) throw new Error("FLOOR_POOL에 후보를 둘 경로를 준다");
    const t0 = performance.now();
    const { pool, splitScenes, eatScenes } = collectWide(P, (line) =>
      console.log(line),
    );
    writeFileSync(POOL_FILE, JSON.stringify(pool));
    const sizes = new Map<string, number>();
    for (const c of pool) {
      const eats = c.options.filter(
        (o) => capturesOf(c.scene, o).length > 0,
      ).length;
      const k = `${c.concept} ${c.scene.captured.length}명 보기 ${c.options.length} 먹는 수 ${eats}`;
      sizes.set(k, (sizes.get(k) ?? 0) + 1);
    }
    console.log(
      `후보 ${pool.length}개, 개념이 갈리는 장면 ${splitScenes}개 가운데 바닥 카드를 먹을 수 있는 수가 있는 장면 ${eatScenes}개, ${since(t0)}`,
    );
    for (const [k, v] of [...sizes].sort()) console.log(`  ${k}: ${v}`);
    console.log(`keep 하한 ${JSON.stringify(keepBound(pool))}`);
  });

  it.runIf(ON)("굴려 보기 전 갈림 꼴을 세고 드문 꼴만 굴려 본다", () => {
    const t0 = performance.now();
    const sel = floorSelector(P);
    const tally = new Map<string, number>();
    const odd: Omit<FloorCandidate, "comparison">[] = [];
    let scenes = 0;
    for (const p of floorScenes(P.tables)) {
      if (++scenes % 500_000 === 0)
        console.log(`꼴 세는 중: 장면 ${scenes}개, ${since(t0)}`);
      if (sel.sceneProblems(p.scene).length > 0) continue;
      for (const split of sel.splits(p.scene)) {
        if (split.concept !== FLOOR_TAUGHT) continue;
        const options = sel.options(p.scene, split);
        if (!sel.optionsOk(options, p.scene, split.concept)) continue;
        const sp = sel.splitting(p.scene, options);
        if (sp.length !== 1 || sp[0] !== FLOOR_TAUGHT) continue;
        const a = options[0]?.card as string;
        const n = options[1]?.card as string;
        const key = `정답 ${cardKind(a)}${yakCard(a) ? "(약 카드)" : ""} / 모르는 판정 ${cardKind(n)}${yakCard(n) ? "(약 카드)" : ""} / ${p.scene.captured.length}명`;
        tally.set(key, (tally.get(key) ?? 0) + 1);
        if (cardKind(n) !== "ribbon" || cardKind(a) === "ribbon")
          odd.push({ ...p, concept: split.concept, options });
      }
    }
    console.log(`장면 ${scenes}개, ${since(t0)}`);
    for (const [k, v] of [...tally].sort((x, y) => y[1] - x[1]))
      console.log(`  ${k}: ${v}`);
    let keeps = 0;
    let passed = 0;
    for (const c of odd) {
      if (answerKeeps(c)) {
        keeps++;
        continue;
      }
      const cmp = sel.compare(c.scene, sel.moves(c.scene), c.game);
      if (sel.passes(cmp, c.options, c.concept)) passed++;
    }
    console.log(
      `드문 꼴 ${odd.length}개: 정답이 내가 모으는 약의 카드 ${keeps}개, 나머지 가운데 굴려 보기 기준을 넘은 것 ${passed}개, ${since(t0)}`,
    );
  });
});
