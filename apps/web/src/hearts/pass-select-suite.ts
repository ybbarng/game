/*
 * 시험 도우미(bench에서만 불러 쓴다): 하트 초급 1 「무엇을 넘길까」 장면 고르기. 정석(pass-book.ts)이 넘길 3장을 하나로 정하는
 * 패 가운데 고수 컴퓨터(`heartsSearchBot`)가 같은 3장을 넘기는 것만 고른다(2026-12-13 HQ 정함: 고수 평가가 정석과 다른 장면은
 * 문제로 내지 않는다). 고수는 추측 판을 돌려 무거워 bench(pass-select.strength.ts)로 돌리고 기록(pass-bench.json)에 남긴다.
 *
 * 씨앗마다 높은 카드(Q·K·A) 12장에서 3장, 낮은 카드(2~9) 32장에서 10장을 뽑아 13장을 만들고, 정석이 닫는 패(`passClosed`)만
 * 칸(`passCell`)으로 나눈다. 칸이 쓰는 정석 줄을 모르는 틀린 생각은 틀리고 다른 틀린 생각은 맞히는 패만 쓰고, 칸마다 첫 장면을
 * 고른다. 정석과 고수가 갈린 장면 수도 칸마다 센다.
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
  type RngState,
  shuffleInPlace,
} from "@game/mighty-engine";

import {
  cellConcept,
  isBookPass,
  isHigh,
  isLow,
  PASS_WRONG,
  type PassCell,
  type PassScene,
  passCell,
  passClosed,
} from "./pass-book";

export const PASS_SELECT = {
  /** 찾아볼 씨앗 수 */
  seeds: 4000,
  /** 고수에게 넘기는 난수 씨앗(장면 씨앗에 더한다) */
  botSeed: 7,
};

export const PASS_CELLS: readonly PassCell[] = [
  "queenVoid",
  "queen",
  "void",
  "plain",
];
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
  /** 고수가 넘긴 3장 */
  passed: Card[];
}

export interface PassRecord {
  picks: PassPick[];
  /** 칸마다 정석으로 닫히는 장면 수와 그 가운데 고수가 정석과 다른 3장을 넘긴 수 */
  tally: Record<string, { closed: number; disagreed: number }>;
}

const sample = (rng: RngState, items: readonly Card[], n: number) =>
  shuffleInPlace(rng, [...items]).slice(0, n);

function sceneOf(seed: number): PassScene {
  const rng = createRng(seed);
  const deck = heartsDeck();
  const hand = [
    ...sample(rng, deck.filter(isHigh), 3),
    ...sample(rng, deck.filter(isLow), 10),
  ];
  return {
    hand: shuffleInPlace(rng, hand),
    direction: DIRECTIONS[seed % DIRECTIONS.length] as PassScene["direction"],
  };
}

/** 칸이 쓰는 정석 줄을 모르는 틀린 생각만 틀리고, 다른 줄을 모르는 틀린 생각은 맞힌다 */
export function separates(scene: PassScene, cell: PassCell): boolean {
  return Object.values(PASS_WRONG).every((w) => {
    const right = isBookPass(scene, w.solve(scene));
    if (w.concept === null) return !right;
    return w.concept === cellConcept(cell) ? !right : right;
  });
}

export function selectPass(log: (line: string) => void): PassRecord {
  const picks: PassPick[] = [];
  const tally: PassRecord["tally"] = {};
  for (let seed = 1; seed <= PASS_SELECT.seeds; seed++) {
    const scene = sceneOf(seed);
    if (!passClosed(scene)) continue;
    const cell = passCell(scene);
    if (picks.some((p) => p.cell === cell)) continue;
    if (!separates(scene, cell)) continue;
    const t = tally[cell] ?? { closed: 0, disagreed: 0 };
    tally[cell] = t;
    t.closed++;
    const state = createHeartsScenario({
      rules: WINDOWS_RULES,
      hands: [scene.hand, [], [], []],
      fill: true,
      phase: "passing",
      direction: scene.direction,
    });
    const action = heartsSearchBot.decide(
      viewOf(state, 0),
      createRng(seed + PASS_SELECT.botSeed),
    );
    if (action.type !== "pass" || !isBookPass(scene, action.cards)) {
      t.disagreed++;
      log(`${cell} 씨앗 ${seed}: 고수가 정석과 다름`);
      continue;
    }
    picks.push({
      seed,
      cell,
      direction: scene.direction,
      hand: scene.hand,
      passed: [...action.cards],
    });
    log(`${cell} 씨앗 ${seed}: 고름`);
    if (PASS_CELLS.every((c) => picks.some((p) => p.cell === c))) break;
  }
  picks.sort((a, b) => PASS_CELLS.indexOf(a.cell) - PASS_CELLS.indexOf(b.cell));
  return { picks, tally };
}
