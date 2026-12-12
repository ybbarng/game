// 시험 도우미(bench에서만 불러 쓴다): 고스톱 「흔들기·폭탄 할까」(docs/60-curriculum-gostop.md 4절 ⑦, G12) 조사.
//
// 고정 씨앗으로 맞고를 컴퓨터 중수 둘이 둔 첫 판에서, 내 자리가 손패를 낼 차례마다 아래를 컴퓨터 비교로 견준다.
// 못 본 카드는 내 자리에서 보이는 정보로 고르게 채운다(고수 컴퓨터가 고·스톱을 굴려 볼 때와 같은 `determinize`).
// 셈은 「차례·달」마다 한 번이다(흔들 수 있는 카드 석 장을 따로 세지 않는다).
// - 흔들 수 있는 달: 그 달 카드 가운데 손패 차례로 첫 카드를 흔들고 내기와 흔들지 않고 내기(같은 카드라 고르는 일이 없다)
// - 폭탄을 할 수 있는 달: 폭탄과 그 달 카드 한 장만 내기 가운데 가장 나은 것
// - 더미만 뒤집는 차례가 남았을 때: 더미만 뒤집기와 손패 카드 내기 가운데 가장 나은 것. 바닥 카드를 먹을 수 있는 카드가
//   있었는지로 나눈다
// 「가장 나은 것」은 앞 절반 세계로 고르고 뒤 절반 세계로 잰다. 같은 세계로 고르고 재면 우연히 잘 나온 수가 뽑혀 위로
// 치우친다(고른 수의 평균이 실제보다 높게 나온다).
// 「뚜렷하게 낫다」는 문제 기준과 같다: 평균 차이가 0.5점 넘고, 세계마다 낸 차이의 표준오차 세 배를 넘는다.
// 흔들지 않기·폭탄 하지 않기가 뚜렷하게 나은 장면을 찾지 못하면 문제로 낼 수 없다(정답이 늘 「한다」라 지름길로 풀린다).

import { createRng, type RngState } from "@game/core/rng";
import { determinize, greedyDecide } from "@game/gostop-ai";
import {
  type Action,
  createMatch,
  decisionFor,
  type GostopState,
  MATGO_RULES,
  step,
  viewOf,
} from "@game/gostop-engine";
import { type Month, monthOf } from "@game/hwatu";

import {
  type Gap,
  pairGap,
  rollWorlds,
} from "@/hwatu/learn/strategy-select-suite";

import { DEFAULT_GUKJIN } from "../settings";

import type { Tally } from "./go-facts";
import { clearGap } from "./strategy-quiz";
import { rollout } from "./strategy-rollout-suite";

const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };
const ME = 0;

export interface SurveyParams {
  games: number;
  seedStart: number;
  /** 굴려 볼 세계 수(가장 나은 수를 고를 때는 앞 절반으로 고르고 뒤 절반으로 잰다) */
  worlds: number;
}

/** 기록을 만든 값. 첫 시드는 다른 단원과 겹치지 않게 둔다 */
export const SHAKE_SURVEY: SurveyParams = {
  games: 400,
  seedStart: 1_400_000,
  worlds: 400,
};
export const FLIP_SURVEY: SurveyParams = {
  games: 1_500,
  seedStart: 1_500_000,
  worlds: 400,
};

const emptyTally = (): Tally => ({ first: 0, second: 0, unclear: 0 });
function add(t: Tally, g: Gap) {
  if (g.diff > 0 && clearGap(g)) t.first++;
  else if (g.diff < 0 && clearGap({ diff: -g.diff, se: g.se })) t.second++;
  else t.unclear++;
}

/** 수 하나를 두고(먹을 카드를 고르라면 첫 카드) 판 끝까지 */
function applyAction(s: GostopState, a: Action): GostopState {
  let r = step(s, ME, a);
  if (!r.ok) throw new Error(r.error);
  if (r.state.stage === "chooseHand") {
    const card = r.state.pending?.options[0] as string;
    r = step(r.state, ME, { type: "choose", card });
    if (!r.ok) throw new Error(r.error);
  }
  return r.state;
}

/** 그 화면에서 못 본 카드를 채워 여러 수를 같은 세계로 굴린 세계별 점수 */
function roll(
  s: GostopState,
  actions: readonly Action[],
  worlds: number,
  seed: number,
) {
  const view = viewOf(s, ME);
  return rollWorlds(
    {
      world: (rng: RngState) => {
        const w = determinize(view, rng);
        if (!w) throw new Error("못 본 카드를 채울 수 없다");
        return w;
      },
      apply: applyAction,
      rollout,
    },
    actions,
    worlds,
    seed,
  ).deltas;
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * 한 수(`one`)와 여러 수(`many`) 가운데 가장 나은 수를 견준다. 가장 나은 수는 앞 절반 세계의 평균으로 고르고, 차이는 뒤 절반
 * 세계로 잰다(같은 세계로 고르고 재면 위로 치우친다)
 */
export function vsBest(
  one: readonly number[],
  many: readonly (readonly number[])[],
): Gap {
  const half = Math.floor(one.length / 2);
  const pick = many.reduce((a, b) =>
    sum(b.slice(0, half)) > sum(a.slice(0, half)) ? b : a,
  );
  return pairGap(one.slice(half), pick.slice(half));
}

/** 고정 씨앗으로 둔 첫 판에서 내가 손패를 낼 차례마다 `visit`을 부른다 */
function visitPlays(
  p: SurveyParams,
  visit: (s: GostopState, seed: number) => void,
) {
  for (let g = 0; g < p.games; g++) {
    const seed = p.seedStart + g;
    let s = createMatch(RULES, seed).state;
    const rng = createRng(seed + 1);
    while (s.phase === "play" && s.roundNumber === 1) {
      const seat = s.turn;
      const d = decisionFor(s, seat);
      if (!d) break;
      if (seat === ME && d.kind === "play" && s.stage === "play")
        visit(s, seed);
      const r = step(s, seat, greedyDecide(viewOf(s, seat), rng));
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
  }
}

export interface ShakeSurvey {
  /** 흔들 수 있던 차례·달: 흔들기(앞)와 흔들지 않기(뒤), 같은 카드 */
  shake: Tally;
  /** 폭탄을 할 수 있던 차례·달: 폭탄(앞)과 그 달 한 장 내기 가운데 가장 나은 것(뒤) */
  bomb: Tally;
}

/** 흔들기·폭탄 조사 */
export function surveyShake(p: SurveyParams): ShakeSurvey {
  const out: ShakeSurvey = { shake: emptyTally(), bomb: emptyTally() };
  visitPlays(p, (s, seed) => {
    const d = decisionFor(s, ME);
    if (d?.kind !== "play") return;
    const months = new Set<Month>();
    for (const card of d.shakeable) {
      const month = monthOf(card);
      if (months.has(month)) continue;
      months.add(month);
      const [shaken, plain] = roll(
        s,
        [
          { type: "play", card, shake: true },
          { type: "play", card },
        ],
        p.worlds,
        seed,
      );
      add(out.shake, pairGap(shaken ?? [], plain ?? []));
    }
    for (const month of d.bombs) {
      const singles = (s.hands[ME] ?? []).filter((id) => monthOf(id) === month);
      const [bombed, ...rest] = roll(
        s,
        [
          { type: "bomb", month },
          ...singles.map((card): Action => ({ type: "play", card })),
        ],
        p.worlds,
        seed,
      );
      add(out.bomb, vsBest(bombed ?? [], rest));
    }
  });
  return out;
}

export interface FlipSurvey {
  /** 바닥 카드를 먹을 수 있는 손패가 있을 때: 더미만 뒤집기(앞)와 손패 가운데 가장 나은 카드(뒤) */
  canTake: Tally;
  /** 먹을 수 있는 손패가 없을 때 */
  noTake: Tally;
}

/** 더미만 뒤집는 차례 조사(폭탄을 한 뒤, 손패가 남았을 때) */
export function surveyFlip(p: SurveyParams): FlipSurvey {
  const out: FlipSurvey = { canTake: emptyTally(), noTake: emptyTally() };
  visitPlays(p, (s, seed) => {
    const d = decisionFor(s, ME);
    if (d?.kind !== "play" || !d.flip || d.cards.length === 0) return;
    const [flipped, ...cards] = roll(
      s,
      [
        { type: "flip" },
        ...d.cards.map((card): Action => ({ type: "play", card })),
      ],
      p.worlds,
      seed,
    );
    const canTake = d.cards.some((card) =>
      s.floor.some((id) => monthOf(id) === monthOf(card)),
    );
    add(canTake ? out.canTake : out.noTake, vsBest(flipped ?? [], cards));
  });
  return out;
}
