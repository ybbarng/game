/*
 * 시험 도우미(bench에서만 불러 쓴다): 하트 초급 1 「무엇을 넘길까」 장면 고르기. 정석(pass-book.ts)이 넘길 3장을 하나로 정하는
 * 패를 칸마다 조사해 고수 컴퓨터(`heartsSearchBot`)가 무엇을 넘기는지 센다. 고수는 추측 판을 돌려 무거워 bench
 * (pass-select.strength.ts)로 돌리고 기록(pass-bench.json)에 남긴다. 고르는 기준은 docs/60-curriculum-hearts.md 초급 1.
 *
 * - 씨앗마다 10·J를 뺀 44장에서 13장을 뽑는다. 정석이 닫히고(`passClosed`) 「가장 높은 3장」과 답이 갈리는 패만 본다.
 * - 칸마다 그런 패를 `surveyPerCell`개까지 조사하고, 장면마다 고수 난수 씨앗 `BOT_SEEDS`(1~21)로 21번 넘기게 해 정석과 같은
 *   횟수를 센다(`survey`). 개념 짝(그 칸의 줄만 모르는 풀이는 틀리고 다른 줄만 모르는 풀이는 맞힌다)을 거르기 전에 센다.
 * - 21번 모두 정석과 같고 개념 짝을 지나는 장면이 후보다. 칸마다 후보를 `candidatesPerCell`개까지 모은 뒤, 칸마다 `perCell`개씩
 *   골라 미션 지름길(`passShortcutHits`)이 묶음의 3분의 2를 넘지 않는 첫 조합을 고른다.
 */

import { heartsSearchBot } from "@game/hearts-ai";
import {
  createHeartsScenario,
  heartsDeck,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import {
  type Card,
  createRng,
  rankPower,
  shuffleInPlace,
} from "@game/mighty-engine";

import {
  highFirst,
  isBookPass,
  isHigh,
  isLow,
  PASS_WRONG,
  type PassCell,
  type PassScene,
  passCell,
  passClosed,
  passShortcutHits,
} from "./pass-book";

export const PASS_SELECT = {
  /** 찾아볼 씨앗 수 */
  seeds: 60000,
  /** 칸마다 조사할 장면 수의 상한 */
  surveyPerCell: 60,
  /** 칸마다 모을 후보 수의 상한 */
  candidatesPerCell: 4,
  /** 칸마다 미션으로 고를 장면 수 */
  perCell: 2,
};

/** 고수에게 넘기는 난수 씨앗 21개 */
export const BOT_SEEDS: readonly number[] = Array.from(
  { length: 21 },
  (_, i) => i + 1,
);

export const PASS_CELLS: readonly PassCell[] = ["queen", "spadeAK", "hearts"];
/**
 * 미션으로 쓸 수 있는 칸: 고수의 다수 의견이 정석과 같은 칸(docs/60-curriculum-hearts.md 초급 1의 조사). ♠Q만 칸은 고수가
 * 넘긴 3장 가운데 정석보다 「그 밖」이 많아 뺀다(마이티 초급과 같은 기준: 고수 답 가운데 가장 많은 것이 정석인 칸만).
 * 기록의 `survey`로 시험이 다시 확인한다
 */
export const GRADED_CELLS: readonly PassCell[] = ["spadeAK", "hearts"];
const DIRECTIONS: readonly PassScene["direction"][] = [
  "left",
  "right",
  "across",
];

export interface PassPick {
  seed: number;
  cell: PassCell;
  direction: PassScene["direction"];
  hand: Card[];
}

/** 칸마다: 조사한 장면 수, 고수가 정석과 같은 3장을 넘긴 횟수(장면 × 21번), 21번 모두 같았던 장면 수, 그 가운데 개념 짝을 지난 수 */
export interface PassSurvey {
  scenes: number;
  agree: number;
  /** 고수가 넘긴 3장의 종류별 횟수(`passKind`) */
  dist: Record<string, number>;
  runs: number;
  stable: number;
  separated: number;
}

export interface PassRecord {
  picks: PassPick[];
  survey: Record<string, PassSurvey>;
  /** 고른 미션 묶음에서 지름길마다 맞힌 수 */
  shortcuts: Record<string, number>;
}

function sceneOf(seed: number): PassScene {
  const rng = createRng(seed);
  const deck = heartsDeck().filter((c) => isHigh(c) || isLow(c));
  return {
    hand: shuffleInPlace(rng, [...deck]).slice(0, 13),
    direction: DIRECTIONS[seed % DIRECTIONS.length] as PassScene["direction"],
  };
}

/** 「가장 높은 3장」이 하나로 정해지고(셋째와 넷째 카드의 숫자가 다르다) 정석 답과 갈린다 */
function differsFromTop(scene: PassScene): boolean {
  const sorted = [...scene.hand].sort(highFirst);
  if (rankPower(sorted[2] as Card) === rankPower(sorted[3] as Card))
    return false;
  return !isBookPass(scene, sorted.slice(0, 3));
}

/** 칸의 줄을 모르는 틀린 생각만 틀리고, 다른 줄을 모르는 틀린 생각은 맞힌다 */
export function separates(scene: PassScene, cell: PassCell): boolean {
  return Object.values(PASS_WRONG).every((w) => {
    if (w.concept === null) return true;
    const right = isBookPass(scene, w.solve(scene));
    return w.concept === cell ? !right : right;
  });
}

/**
 * 고수가 넘긴 3장의 종류: 정석, 이름 붙은 틀린 생각 가운데 같은 것(그 이름), 그 밖. 정석과 같은 것이 먼저다
 */
export function passKind(scene: PassScene, cards: readonly Card[]): string {
  if (isBookPass(scene, cards)) return "정석";
  const same = (xs: readonly Card[]) =>
    xs.length === cards.length && xs.every((c) => cards.includes(c));
  const named = Object.entries(PASS_WRONG).find(([, w]) =>
    same(w.solve(scene)),
  );
  return named ? named[0] : "그 밖";
}

function kindsOf(scene: PassScene): string[] {
  const state = createHeartsScenario({
    rules: WINDOWS_RULES,
    hands: [scene.hand, [], [], []],
    fill: true,
    phase: "passing",
    direction: scene.direction,
  });
  return BOT_SEEDS.map((b) => {
    const action = heartsSearchBot.decide(viewOf(state, 0), createRng(b));
    return action.type === "pass" ? passKind(scene, action.cards) : "그 밖";
  });
}

/** 칸마다 `perCell`개씩 고른 조합 가운데 지름길이 묶음의 3분의 2를 넘지 않는 첫 조합 */
function chooseGroup(candidates: Map<PassCell, PassPick[]>): PassPick[] {
  const choose = (xs: PassPick[], k: number): PassPick[][] =>
    k === 0
      ? [[]]
      : xs.flatMap((x, i) =>
          choose(xs.slice(i + 1), k - 1).map((rest) => [x, ...rest]),
        );
  let groups: PassPick[][] = [[]];
  for (const cell of GRADED_CELLS) {
    const xs = candidates.get(cell) ?? [];
    const k = Math.min(PASS_SELECT.perCell, xs.length);
    groups = groups.flatMap((g) => choose(xs, k).map((c) => [...g, ...c]));
  }
  const ok = (g: PassPick[]) =>
    [...passShortcutHits(g).values()].every(
      (h) => g.length - h > g.length / 3 + 1e-9,
    );
  return groups.find(ok) ?? [];
}

export function selectPass(log: (line: string) => void): PassRecord {
  const survey: Record<string, PassSurvey> = {};
  const candidates = new Map<PassCell, PassPick[]>();
  for (let seed = 1; seed <= PASS_SELECT.seeds; seed++) {
    const scene = sceneOf(seed);
    if (!passClosed(scene) || !differsFromTop(scene)) continue;
    const cell = passCell(scene);
    const s = survey[cell] ?? {
      scenes: 0,
      agree: 0,
      dist: {},
      runs: 0,
      stable: 0,
      separated: 0,
    };
    survey[cell] = s;
    if (s.scenes >= PASS_SELECT.surveyPerCell) {
      if (
        PASS_CELLS.every(
          (c) => (survey[c]?.scenes ?? 0) >= PASS_SELECT.surveyPerCell,
        )
      )
        break;
      continue;
    }
    s.scenes++;
    const kinds = kindsOf(scene);
    for (const k of kinds) s.dist[k] = (s.dist[k] ?? 0) + 1;
    const agree = kinds.filter((k) => k === "정석").length;
    s.agree += agree;
    s.runs += BOT_SEEDS.length;
    log(`${cell} 씨앗 ${seed}: 고수 ${agree}/${BOT_SEEDS.length}`);
    if (agree !== BOT_SEEDS.length) continue;
    s.stable++;
    if (!GRADED_CELLS.includes(cell) || !separates(scene, cell)) continue;
    s.separated++;
    const list = candidates.get(cell) ?? [];
    if (list.length < PASS_SELECT.candidatesPerCell)
      list.push({ seed, cell, direction: scene.direction, hand: scene.hand });
    candidates.set(cell, list);
  }
  const picks = chooseGroup(candidates);
  return {
    picks,
    survey,
    shortcuts: Object.fromEntries(passShortcutHits(picks)),
  };
}
