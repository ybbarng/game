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

import { createRng, nextFloat, type RngState } from "@game/core/rng";
import {
  determinize,
  exposure,
  greedyDecide,
  greedyValue,
  playOptions,
  tableOf,
} from "@game/gostop-ai";
import {
  type Action,
  createMatch,
  decisionFor,
  type GostopState,
  type GostopView,
  MATGO_RULES,
  pendingSeats,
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

import type { SurveyParams, Tally } from "./go-facts";
import { clearGap } from "./strategy-quiz";
import { rollout } from "./strategy-rollout-suite";

const RULES = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };
const ME = 0;

export type { SurveyParams };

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

/**
 * 드러난 달을 노리는 상대: 고수의 카드 고르기(`greedyDecide` `careful`)에 내가 흔들어 보인 카드를 쓰는 셈을 더한다.
 * 중수·고수는 보인 카드를 「본 카드」로만 넣어, 그 달 남은 카드가 내 손에 있는데도 「못 본 카드가 없어 바닥에 둬도
 * 안전하다」고 본다. 이 상대는 그 달 카드를 바닥에 남기면 내가 먹는다고 보고(먹힐 때 잃는 값을 다 뺀다), 그 달 바닥 카드를
 * 먼저 먹는 수에는 내가 먹을 값을 더한다
 */
export function revealAwareDecide(view: GostopView, rng: RngState): Action {
  const d = view.decision;
  const shown = new Set<Month>();
  for (let s = 0; s < view.rules.players; s++)
    if (s !== view.mySeat)
      for (const id of view.revealed[s] ?? []) shown.add(monthOf(id));
  if (d?.kind !== "play" || shown.size === 0)
    return greedyDecide(view, rng, true);
  const t = tableOf(view, true);
  let best: Action | null = null;
  let bestValue = -Infinity;
  for (const action of playOptions(view)) {
    let v = greedyValue(view, t, action) + nextFloat(rng) * 0.01;
    if (action.type === "play" && shown.has(monthOf(action.card))) {
      const m = monthOf(action.card);
      const floor = view.floor.filter((id) => monthOf(id) === m);
      if (floor.length === 0) v -= exposure(action.card, t);
      else for (const id of floor) v += exposure(id, t);
    }
    if (v > bestValue) {
      bestValue = v;
      best = action;
    }
  }
  return best ?? { type: "flip" };
}

/**
 * 판 끝까지 두기: 나는 중수, 상대는 드러난 달을 노리는 고수(`revealAwareDecide`). 흔들어 드러난 카드를 상대가 쓸 때의
 * 손해를 보려고 중수끼리 두기(`rollout`)와 따로 잰다
 */
function rolloutVsExpert(state: GostopState, rng: RngState) {
  let s = state;
  for (let guard = 0; guard < 400 && s.phase === "play"; guard++) {
    const seat = pendingSeats(s)[0];
    if (seat === undefined) break;
    const view = viewOf(s, seat);
    const r = step(
      s,
      seat,
      seat === ME ? greedyDecide(view, rng) : revealAwareDecide(view, rng),
    );
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  const result = s.result;
  if (!result) throw new Error("판이 끝나지 않았다");
  return {
    delta: result.deltas[ME] ?? 0,
    win: result.winner === ME,
    bak: false,
  };
}

/** 그 화면에서 못 본 카드를 채워 여러 수를 같은 세계로 굴린 세계별 점수 */
function roll(
  s: GostopState,
  actions: readonly Action[],
  worlds: number,
  seed: number,
  vsExpert = false,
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
      rollout: vsExpert ? rolloutVsExpert : rollout,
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

/** 흔들기·폭탄 조사. `vsExpert`면 굴려 볼 때 상대가 드러난 달을 노리는 고수로 둔다(나는 중수 그대로) */
export function surveyShake(p: SurveyParams, vsExpert = false): ShakeSurvey {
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
        vsExpert,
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
        vsExpert,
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
