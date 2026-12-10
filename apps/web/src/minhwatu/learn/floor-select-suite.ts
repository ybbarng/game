// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 기본 전략 「바닥에 둘 때」 장면 고르기(docs/60-curriculum-minhwatu.md M8).
// 판정(strategy-quiz.ts)·굴려 보기·고수 컴퓨터·후보 모으기는 「무엇을 먹을까」와 같은 화투 공용 틀이다. 이 파일은 바닥에 두는
// 수만 보기로 쓰는 갈림과 보기 꼴, 둘이서·셋이서·넷이서 장면, 문제 조합 찾기를 넘긴다.
//
// 문제로 내는 개념은 「남의 약 카드 내주지 않기」(feed) 하나다. 「내 약 카드 지키기」(keep)는 묶음 넷을 만들 수 없어 설명 쪽으로만
// 가르치고, 그 까닭(지름길 기대값 합의 하한)을 후보로 다시 센다(`keepBound`).

import {
  broughtShortcuts,
  hitChance,
  shortcutsFor,
} from "@/hwatu/learn/strategy-pick";
import { collectWith } from "@/hwatu/learn/strategy-pool-suite";
import {
  groupFaults,
  lessonSlots,
  type PlayedScene,
  passesWith,
  type Selector,
  type Picked as SharedPicked,
  type Split,
} from "@/hwatu/learn/strategy-select-suite";

import {
  FLOOR_CONCEPTS,
  FLOOR_LESSON_ID,
  type FloorConcept,
  FULL,
  floorLessonOf,
  floorNaiveAllRight,
  floorShortcutHits,
  floorShortcuts,
  floorSlotSeed,
  keepYaks,
  knowingWithout,
  PICK_MARGIN,
  pickMargin,
  pickWith,
  splittingConcepts,
  valueWith,
} from "./strategy-quiz";
import {
  capturesOf,
  clearGap,
  ME,
  MIN_GAP,
  type Move,
  movesOf,
  sameMove,
  type YakScene,
  yakHave,
} from "./yak-quiz";
import { compareMoves } from "./yak-rollout-suite";
import { expertAgrees, playedScenes, sceneProblems } from "./yak-select-suite";

/** 그 수가 바닥에 카드를 두는가(먹을 바닥 카드가 없다) */
export const places = (scene: YakScene, m: Move) =>
  capturesOf(scene, m).length === 0;

/** 개념마다 아는 판정과 모르는 판정이 갈리는 곳(두 판정 모두 가름 폭이 넉넉하고, 두 수 모두 바닥에 둘 때만) */
export function floorSplitsOf(scene: YakScene): Split<Move, FloorConcept>[] {
  const moves = movesOf(scene);
  if (moves.filter((m) => places(scene, m)).length < 2) return [];
  if (pickMargin(scene, moves, FULL) < PICK_MARGIN) return [];
  const answer = moves[pickWith(scene, moves, FULL)] as Move;
  if (!places(scene, answer)) return [];
  return FLOOR_CONCEPTS.flatMap((concept) => {
    const k = knowingWithout(concept);
    if (pickMargin(scene, moves, k) < PICK_MARGIN) return [];
    const naive = moves[pickWith(scene, moves, k)] as Move;
    if (sameMove(naive, answer) || !places(scene, naive)) return [];
    return [{ concept, answer, naive }];
  });
}

/** 보기 수: 셋(바닥에 두는 수가 둘뿐이면 둘) */
export const FLOOR_OPTION_COUNT = 3;
export const FLOOR_MIN_OPTIONS = 2;

/** 보기: 정답·모르는 판정의 수, 그다음은 바닥에 두는 다른 수 가운데 아는 판정 값이 큰 차례 */
export function floorOptionsOf(
  scene: YakScene,
  split: Split<Move, FloorConcept>,
): Move[] {
  const rest = movesOf(scene)
    .filter(
      (m) =>
        m.card !== split.answer.card &&
        m.card !== split.naive.card &&
        places(scene, m),
    )
    .map((m) => ({ m, v: valueWith(scene, m, FULL) }))
    .sort((a, b) => b.v - a.v)
    .map(({ m }) => m);
  return [split.answer, split.naive, ...rest].slice(0, FLOOR_OPTION_COUNT);
}

/** 보기 꼴: 둘 이상, 모두 바닥에 둔다(「어느 카드를 바닥에 둘까」만 묻는다) */
export function floorOptionsOk(
  scene: YakScene,
  options: readonly Move[],
): boolean {
  return (
    options.length >= FLOOR_MIN_OPTIONS &&
    options.every((o) => !o.target && places(scene, o))
  );
}

export type FloorPicked = SharedPicked<YakScene, Move, FloorConcept>;
export type FloorCandidate = Omit<FloorPicked, "at">;

export interface FloorSelectParams {
  /** 인원마다 둬 볼 판 수와 첫 시드(시드가 겹치지 않게) */
  tables: readonly { players: 2 | 3 | 4; games: number; seedStart: number }[];
  worlds: number;
  /** 문제로 내는 「남의 약 카드 내주지 않기」 문제 수 */
  problems: number;
  /** 문제 조합 찾기에서 묶음 검사를 해 볼 부분 조합 수의 상한(넘으면 찾지 못한 것으로 멈춘다) */
  searchLimit: number;
}

/** 문제로 내는 개념 */
export const FLOOR_TAUGHT = "feed" as const satisfies FloorConcept;
/** 「내 약 카드 지키기」 묶음 크기(만들 수 없음을 보이는 하한의 기준) */
export const KEEP_GROUP = 4;

/**
 * 기록(floor-bench.json)을 만든 값: 인원마다 둬 볼 판 수와 첫 시드, 굴릴 세계 수, 문제 수.
 * 첫 시드는 약 막기(70,000부터)·무엇을 먹을까(90,000부터)와 겹치지 않게 인원마다 따로 둔다
 */
export const FLOOR_SELECT: FloorSelectParams = {
  tables: [
    { players: 2, games: 100_000, seedStart: 400_000 },
    { players: 3, games: 100_000, seedStart: 500_000 },
    { players: 4, games: 100_000, seedStart: 600_000 },
  ],
  worlds: 600,
  problems: 4,
  searchLimit: 500_000_000,
};

/** 인원마다 고정 씨앗으로 둔 판의 선 차례 장면. 판 번호는 그 판의 시드(인원끼리 겹치지 않아 굴려 보기 씨앗으로 쓴다) */
export function* floorScenes(
  tables: FloorSelectParams["tables"],
): Generator<PlayedScene<YakScene>> {
  for (const t of tables)
    for (const p of playedScenes(t.games, t.seedStart, t.players))
      yield { ...p, game: t.seedStart + p.game };
}

/**
 * 화투 공용 고르기 틀에 넘기는 셋. 후보 모으기는 두 개념 모두(keep 하한을 세려고), 문제 묶음 검사는 문제로 내는 개념만 본다.
 * 굴려 보기 씨앗은 판 번호(그 판의 시드)
 */
export function floorSelector(
  p: FloorSelectParams,
  concepts: readonly FloorConcept[] = FLOOR_CONCEPTS,
): Selector<YakScene, Move, FloorConcept> {
  const per = (c: FloorConcept) => (c === FLOOR_TAUGHT ? p.problems : 0);
  return {
    concepts,
    perConcept: per,
    lessonOf: floorLessonOf,
    lessonTarget: () => p.problems,
    sceneProblems,
    splits: floorSplitsOf,
    options: floorOptionsOf,
    optionsOk: (options, s) => floorOptionsOk(s, options),
    splitting: (s, options) => splittingConcepts(s, options) as FloorConcept[],
    shortcutHits: floorShortcutHits,
    slotSeed: floorSlotSeed,
    moves: movesOf,
    compare: (s, moves, game) => compareMoves(s, moves, p.worlds, game),
    passes: (c, options) =>
      passesWith(
        c,
        options,
        sameMove,
        (g) => clearGap(g) && Math.round(g.diff * 10) / 10 > MIN_GAP,
      ),
    expertAgrees,
    naiveAllRight: floorNaiveAllRight,
    conceptGroups: true,
  };
}

/** 후보 모으기: 판정·개념 짝·보기 꼴·굴려 보기 기준을 지나는 장면 모두(공용 `collectWith`) */
export function collectFloor(
  p: FloorSelectParams,
  log?: (line: string) => void,
): FloorCandidate[] {
  return collectWith(floorSelector(p), floorScenes(p.tables), log);
}

/**
 * 후보를 찾아보는 차례를 정하는 흔한 지름길. 후보 대부분은 모르는 판정이 띠를 두고 정답은 열끗·광을 두는 꼴이라 이 넷을 많이
 * 맞힌다. 덜 맞히는 후보부터 보면 묶음 검사를 지나는 조합에 빨리 닿는다(차례만 정하고 검사는 공용 `groupFaults`가 한다)
 */
export const COMMON_SHORTCUTS = [
  "피한다 ribbon",
  "고른다 animal",
  "낼 카드 점수가 가장 큰 보기",
  "약 카드를 바닥에 두지 않는 보기",
] as const;

/**
 * 정답 카드가 내가 혼자 모으는 약의 카드인가: 그 약 카드를 내가 이미 한 장 이상 먹었고, 남이 먹지 않아 아직 이룰 수 있다.
 * 설명 쪽 「내 약 카드 지키기」가 말하는 약과 같은 범위다(아무도 먹지 않은 약은 넣지 않는다)
 */
export const answerKeeps = (c: Pick<FloorCandidate, "scene" | "options">) =>
  keepYaks(c.scene, (c.options[0] as Move).card, true).some(
    (y) => yakHave(c.scene.captured[ME] ?? [], y) > 0,
  );

const commonHits = (c: FloorCandidate) => {
  const h = floorShortcutHits([{ options: c.options, at: 0, scene: c.scene }]);
  return COMMON_SHORTCUTS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
};

/**
 * 문제 조합 찾기: 문제로 내는 개념의 후보를 흔한 지름길 맞힌 합이 작은 차례(같으면 판·차례 차례)로 늘어놓고 깊이 우선으로
 * 고른다. 문제를 더할수록 지름길 맞힌 수와 모르는 판정 맞힌 수는 늘기만 하니, 묶음 검사(`groupFaults`, 분모는 다 찬 문제 수)에
 * 걸리는 부분 조합은 거기서 멈춘다. 다 차면 정답 화면 자리(`lessonSlots`)를 정하고 고수 컴퓨터가 정답과 같은 수를 고르는지
 * 본다. 고르지 않는 후보는 빼고 찾기를 이어 간다. 한 판에서 하나만. 결정적이다.
 * 정답 카드가 내가 혼자 모으는 약의 카드(`answerKeeps`)인 장면은 쓰지 않는다: 설명 쪽의 「내 약 카드 지키기」는 그 카드를 쥐라고 하고 「남의
 * 약 카드 내주지 않기」는 그 카드를 두라고 해, 같은 단원 두 개념이 서로 다른 보기를 가리킨다
 */
export function pickFloor(
  p: FloorSelectParams,
  pool: readonly FloorCandidate[],
  log?: (line: string) => void,
): FloorPicked[] | null {
  const sel = floorSelector(p, [FLOOR_TAUGHT]);
  const score = new Map(pool.map((c) => [c, commonHits(c)]));
  const cands = pool
    .filter((c) => c.concept === FLOOR_TAUGHT)
    .filter((c) => !answerKeeps(c))
    .sort(
      (a, b) =>
        (score.get(a) ?? 0) - (score.get(b) ?? 0) ||
        a.game - b.game ||
        a.turn - b.turn,
    );
  const agrees = new Map<FloorCandidate, boolean>();
  const expertOk = (c: FloorCandidate) => {
    let ok = agrees.get(c);
    if (ok === undefined) {
      ok = sel.expertAgrees(c.scene, c.options[0] as Move);
      agrees.set(c, ok);
      if (!ok) log?.(`고수 다름: game ${c.game} turn ${c.turn}`);
    }
    return ok;
  };
  log?.(
    `문제 개념 후보 ${cands.length}개(정답이 내가 혼자 모으는 약의 카드인 장면을 뺀 뒤)`,
  );
  const members = (xs: readonly FloorCandidate[]) =>
    xs.map((c) => ({ options: c.options, scene: c.scene, concept: c.concept }));
  // 부분 조합 검사를 더하기로: 후보마다 모든 지름길(모든 후보의 카드에서 만든 이름)의 맞힐 기대값과 두 개념을 모두 모르는 판정이
  // 맞히는지를 한 번만 센다. 묶음에 없는 카드로 만든 지름길은 보기 모두를 고르니(기대값 1 ÷ 보기 수) 넷을 더해도 2를 넘지 않아
  // 기준(넷의 3분의 2)에 걸리지 않는다. 그래서 이 합으로 걸리는 부분 조합은 공용 `groupFaults`로도 걸린다. 다 찬 조합은 공용
  // 검사로 다시 본다
  const problems = cands.map((c) => ({
    options: c.options,
    at: 0,
    scene: c.scene,
  }));
  const shortcuts = [
    ...shortcutsFor<Move>(cands.flatMap((c) => c.options.map((o) => o.card))),
    ...broughtShortcuts(problems, capturesOf),
    ...floorShortcuts(),
  ];
  const hits = problems.map((q) =>
    Float64Array.from(shortcuts, (s) => hitChance(s, q)),
  );
  const naiveRight = cands.map((c) => floorNaiveAllRight(c.scene, c.options));
  /** 넷의 합이 이 값 이상이면 그 지름길이 3분의 1 넘게 틀리지 못한다(`shortcutOk`와 같은 셈) */
  const hitLimit = (p.problems * 2) / 3 - 1e-9;
  const sums = new Float64Array(shortcuts.length);
  /** 묶음 검사를 해 본 부분 조합 수, 끝까지 찬 조합 수 */
  let checks = 0;
  let leaves = 0;
  let stopped = false;
  const dfs = (
    from: number,
    chosen: FloorCandidate[],
    naive: number,
  ): FloorPicked[] | null => {
    if (chosen.length === p.problems) {
      leaves++;
      const sorted = [...chosen].sort((a, b) => a.game - b.game);
      if (
        groupFaults(
          sorted.map((x) => ({ ...x, at: 0 })),
          sel,
          false,
        ).length > 0
      )
        return null;
      const slots = lessonSlots(FLOOR_LESSON_ID, members(sorted), sel);
      if (!slots || !sorted.every(expertOk)) return null;
      return sorted.map((c, i) => ({ ...c, at: slots[i] as number }));
    }
    for (let i = from; i < cands.length; i++) {
      // 남은 후보로 다 채울 수 없으면 더 볼 것이 없다
      if (cands.length - i < p.problems - chosen.length) return null;
      if (stopped) return null;
      const c = cands[i] as FloorCandidate;
      if (agrees.get(c) === false) continue;
      if (chosen.some((x) => x.game === c.game)) continue;
      checks++;
      if (checks % 5_000_000 === 0)
        log?.(`찾는 중: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`);
      if (checks > p.searchLimit) {
        stopped = true;
        return null;
      }
      // 두 개념을 모두 모르는 판정은 묶음의 반 넘게 틀려야 한다
      const nextNaive = naive + (naiveRight[i] ? 1 : 0);
      if (nextNaive >= p.problems / 2) continue;
      const h = hits[i] as Float64Array;
      let ok = true;
      for (let k = 0; k < h.length; k++)
        if ((sums[k] as number) + (h[k] as number) >= hitLimit) {
          ok = false;
          break;
        }
      if (!ok) continue;
      for (let k = 0; k < h.length; k++)
        sums[k] = (sums[k] as number) + (h[k] as number);
      const found = dfs(i + 1, [...chosen, c], nextNaive);
      for (let k = 0; k < h.length; k++)
        sums[k] = (sums[k] as number) - (h[k] as number);
      if (found) return found;
    }
    return null;
  };
  const found = dfs(0, [], 0);
  log?.(
    found
      ? `찾음: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`
      : stopped
        ? `찾기 상한(부분 조합 ${p.searchLimit}개)을 넘어 멈춤: 다 찬 조합 ${leaves}개`
        : `모든 조합을 봤지만 없음: 부분 조합 ${checks}개, 다 찬 조합 ${leaves}개`,
  );
  return found;
}

/** keep 묶음이 막히는 두 지름길 */
export const KEEP_BLOCKERS = ["고른다 animal", "피한다 ribbon"] as const;

/**
 * keep 묶음 넷을 만들 수 없음을 보이는 하한. 묶음은 두 개념을 모두 모르는 판정이 반 넘게 틀려야 하니(맞힌 수 < 넷 ÷ 2) 그
 * 판정이 맞히는 후보는 넷 가운데 하나까지다. 후보 하나에서 두 지름길(`KEEP_BLOCKERS`)이 맞힐 기대값의 합을 `sum`이라 하면,
 * 넷의 합은 적어도 (그 판정이 틀리는 후보의 `sum` 최솟값) × 3 + (모든 후보의 최솟값)이다. 두 지름길이 저마다 넷의 3분의 2
 * 미만이려면 합이 8/3 × 2 미만이어야 하니, 하한이 그 이상이면 어떤 넷도 묶음 검사를 지나지 못한다
 */
export function keepBound(pool: readonly FloorCandidate[]): {
  wrongMin: number;
  anyMin: number;
  bound: number;
  limit: number;
} {
  const keep = pool.filter((c) => c.concept === "keep");
  const sum = (c: FloorCandidate) => {
    const h = floorShortcutHits([
      { options: c.options, at: 0, scene: c.scene },
    ]);
    return KEEP_BLOCKERS.reduce((n, k) => n + (h.get(k) ?? 0), 0);
  };
  const wrong = keep.filter((c) => !floorNaiveAllRight(c.scene, c.options));
  const wrongMin = Math.min(...wrong.map(sum));
  const anyMin = Math.min(...keep.map(sum));
  const n = KEEP_GROUP;
  return {
    wrongMin,
    anyMin,
    bound: wrongMin * (n - 1) + anyMin,
    limit: ((n * 2) / 3) * KEEP_BLOCKERS.length,
  };
}

/** 장면 고르기 전체: 후보 모으기, keep 하한, 문제 조합 */
export function selectFloor(
  p: FloorSelectParams,
  log?: (line: string) => void,
): {
  pool: FloorCandidate[];
  keep: ReturnType<typeof keepBound>;
  problems: FloorPicked[] | null;
} {
  let seen = 0;
  const pool = collectFloor(p, (line) => {
    // 굴려 본 장면마다 한 줄이 나오니 100개마다 하나만 넘긴다
    if (++seen % 100 === 0)
      log?.(`후보 모으는 중: 굴려 본 장면 ${seen}개, ${line}`);
  });
  log?.(`후보 ${pool.length}개 모음`);
  return { pool, keep: keepBound(pool), problems: pickFloor(p, pool, log) };
}
