// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「복기」 「해설 평가 읽기」 장면 고르기(docs/60-curriculum-minhwatu.md M13).
//
// 고정 씨앗으로 둔 판의 내 차례(선 차례) 장면에서, 다시 보기 해설이 쓰는 셈 그대로 고수 컴퓨터의 수와 손패의 다른 수를 견준다.
// 다시 보기 화면은 해설 함수(`explainMinhwatu`)에 걸음 번호를 씨앗으로 넘기고 해설은 그 값 + 1로 고수를 돌린다. 고수의 수는
// 씨앗에 따라 바뀔 수 있어, 걸음 번호 0~20(`REPLAY_STEPS`) 모두에서 고수가 같은 수를 고르는 장면만 쓴다(단원 글이 「고수라면
// 나 카드를 낸다」고 단정하니). 두 수의 중수 어림 값(`greedyValue`)이 모두 정수이고(글에 반올림 없이 보이게), 정답이 괜찮은
// 수나 아쉬운 수인 장면(`verdictUsable`)을 모은 뒤, 묶음 검사(글 보기 지름길·정답 쏠림·순위 지름길·값을 함께 쓰는 지름길)를 지나는
// 조합을 고른다. 한 판에서 하나만.
// 고른 문제마다 실제 해설 함수가 걸음 번호 0~20 모두에서 같은 고수의 수와 같은 평가를 내는지는 bench가 본다(`explainAgrees`).

import { createRng } from "@game/core/rng";
import { greedyValue, minhwatuExpertBot } from "@game/minhwatu-ai";
import { viewOf } from "@game/minhwatu-engine";

import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  RANK_SHORTCUTS,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { explainMinhwatu } from "../kit";
import { plainMoves, reviewScenes } from "./review-select-suite";
import {
  VERDICT_CONCEPT,
  type VerdictCase,
  valueShortcutHits,
  verdictLabel,
  verdictOptions,
  verdictUsable,
  verdictWith,
} from "./review-verdict";
import { ME, type Move, sameMove, type YakScene } from "./yak-quiz";
import { worldOf } from "./yak-rollout-suite";
import { sceneProblems } from "./yak-select-suite";

export interface VerdictSelectParams {
  games: number;
  seedStart: number;
  /** 고를 문제 수 */
  count: number;
}

/** 기록을 만든 값. 첫 시드는 「나쁜 수 찾기」(800,000부터 4만 판)와 겹치지 않게 둔다 */
export const VERDICT_SELECT: VerdictSelectParams = {
  games: 300,
  seedStart: 860_000,
  count: 6,
};

const toAction = (m: Move) => ({
  type: "play" as const,
  card: m.card,
  ...(m.target ? { target: m.target } : {}),
});

/** 내 자리 화면(못 본 카드는 화면에 보이지 않으니 채움과 상관없다) */
const viewOfScene = (scene: YakScene) =>
  viewOf(worldOf(scene, createRng(1)), ME);

/** 그 수의 중수 어림 값(다시 보기 해설과 같은 셈) */
export const greedyOf = (scene: YakScene, m: Move) =>
  greedyValue(viewOfScene(scene), toAction(m));

/** 다시 보기 화면이 해설 함수에 씨앗으로 넘기는 걸음 번호 가운데 보는 범위(0~20) */
export const REPLAY_STEPS = Array.from({ length: 21 }, (_, step) => step);

/** 다시 보기 해설이 그 걸음 번호에서 드는 고수의 수(해설과 같은 셈: 걸음 번호 + 1을 씨앗으로) */
export function commentaryExpert(scene: YakScene, step: number): Move | null {
  const a = minhwatuExpertBot.decide(viewOfScene(scene), { seed: step + 1 });
  if (a.type !== "play") return null;
  return a.target ? { card: a.card, target: a.target } : { card: a.card };
}

/** 걸음 번호 0~20 모두에서 고수가 고르는 같은 수(한 번이라도 다르면 null, 다른 수를 보면 바로 멈춘다) */
export function steadyExpert(scene: YakScene): Move | null {
  let first: Move | null = null;
  for (const step of REPLAY_STEPS) {
    const m = commentaryExpert(scene, step);
    if (!m) return null;
    if (!first) first = m;
    else if (!sameMove(first, m)) return null;
  }
  return first;
}

/** 실제 해설 함수(`explainMinhwatu`)가 걸음 번호 0~20 모두에서 기록과 같은 평가를 붙이고 「고수라면」에 기록의 수를 드는가 */
export function explainAgrees(c: VerdictCase): boolean {
  const state = worldOf(c.scene, createRng(1));
  const right = verdictWith("right", c.mineValue, c.expertValue);
  return REPLAY_STEPS.every((step) => {
    const said = explainMinhwatu(
      state,
      { seat: ME, action: toAction(c.mine) },
      null,
      step,
      (s) => `${s}`,
    );
    const expert = commentaryExpert(c.scene, step);
    return said.verdict === right && !!expert && sameMove(expert, c.expert);
  });
}

/** 후보 모으기에서 센 값: 고수를 돌린 장면, 걸음 번호에 따라 고수의 수가 바뀌어 뺀 장면, 고수의 수가 정수 어림 값이 아니어서 뺀 장면 */
export interface VerdictCollectCounts {
  experts: number;
  unsteady: number;
  noExpert: number;
}

/** 후보 모으기: 정수 어림 값, 걸음 번호 0~20 모두에서 같은 고수의 수, 정답이 괜찮은 수나 아쉬운 수인 (내 수, 고수의 수) 짝 모두 */
export function collectVerdict(
  p: VerdictSelectParams,
  log?: (line: string) => void,
  counts: VerdictCollectCounts = { experts: 0, unsteady: 0, noExpert: 0 },
): VerdictCase[] {
  const out: VerdictCase[] = [];
  for (const s of reviewScenes(p)) {
    if (sceneProblems(s.scene).length > 0) continue;
    const moves = plainMoves(s.scene);
    const values = moves.map((m) => greedyOf(s.scene, m));
    const ints = moves.flatMap((m, i) =>
      Number.isInteger(values[i]) ? [{ m, v: values[i] as number }] : [],
    );
    // 고수를 돌리기 전에 쓸 만한 짝이 하나라도 있는지 본다(고수는 한 수에 1,000판이라 무겁다)
    if (!ints.some((x) => ints.some((y) => x !== y && verdictUsable(x.v, y.v))))
      continue;
    counts.experts++;
    if (counts.experts % 50 === 0)
      log?.(
        `고수 ${counts.experts}번 돌림(걸음 번호가 바뀌면 고수가 달라져 뺀 장면 ${counts.unsteady}), 후보 ${out.length}개 (판 ${s.game})`,
      );
    const expert = steadyExpert(s.scene);
    if (!expert) {
      counts.unsteady++;
      continue;
    }
    const e = ints.find((x) => sameMove(x.m, expert));
    if (!e) {
      counts.noExpert++;
      continue;
    }
    for (const x of ints)
      if (!sameMove(x.m, e.m) && verdictUsable(x.v, e.v))
        out.push({
          concept: VERDICT_CONCEPT,
          game: s.game,
          turn: s.turn,
          scene: s.scene,
          mine: x.m,
          expert: e.m,
          mineValue: x.v,
          expertValue: e.v,
        });
  }
  return out;
}

/** 문제 묶음의 보기 글과 정답 자리(좋은 수부터 차례) */
export const verdictProblem = (c: VerdictCase) => {
  const { options, answer } = verdictOptions(c.mineValue, c.expertValue);
  return { options: options.map(verdictLabel), answer };
};

/**
 * 묶음에서 걸리는 곳(없으면 빈 배열): 평가 이름으로 고르고 빼는 지름길, 한 평가가 정답의 반을 넘는 쏠림, 순위 지름길(가장 좋은·
 * 나쁜 평가, 가운데, k번째). 보기가 차례 있는 평가 이름이라 화면에서는 원래 차례나 거꾸로만 보여, 화면 자리·글자 수로 찍는 지름길과
 * 화면 자리 쏠림은 보지 않고 순위 지름길로 본다(배우기 시험 틀 `tutorial/answer-slots.ts` `groupFaultsOf`와 같다). 경계 값을
 * 모르고 두 값만 보는 지름길(`VALUE_SHORTCUTS`: 부호만 보기, 차이가 크면 더 나쁜 쪽)도 본다
 */
export function verdictFaults(cases: readonly VerdictCase[]): string[] {
  const problems = cases.map(verdictProblem);
  // 화면 자리(「화면 첫·마지막 보기」, 「pos k째로」)와 글자 수(「가장 짧은·긴 보기」)로 찍는 지름길
  const byScreen = /pos |화면 |짧은 보기|긴 보기/;
  const hits = [
    ...rankShortcutHits(
      problems.map((q) => ({ rank: q.answer, count: q.options.length })),
    ),
    ...valueShortcutHits(cases),
  ]
    .filter((h) => !guessMissesEnough(h.hits, h.total))
    .map((h) => `${h.name} ${h.hits}/${h.total}`);
  return [
    ...optionShortcutFaults(problems).filter((f) => !byScreen.test(f)),
    ...answerSpreadFaults(problems).filter((f) => f.startsWith("정답 ")),
    ...hits,
  ];
}

/**
 * 조합 고르기: 후보를 판 차례로 보며 깊이 우선으로 `count`개를 채운다(한 판에서 하나만). 다 찬 조합은 묶음 검사를 지나고,
 * 고른 문제마다 실제 해설 함수가 같은 평가를 내야 한다. 결정적이다
 */
export function pickVerdict(
  p: VerdictSelectParams,
  pool: readonly VerdictCase[],
  log?: (line: string) => void,
): VerdictCase[] | null {
  const chosen: VerdictCase[] = [];
  const agrees = new Map<VerdictCase, boolean>();
  let leaves = 0;
  const dfs = (from: number): VerdictCase[] | null => {
    if (chosen.length === p.count) {
      leaves++;
      const faults = verdictFaults(chosen);
      if (faults.length > 0) {
        if (leaves <= 3 || leaves % 10_000 === 0)
          log?.(`다 찬 조합 ${leaves}: ${faults.slice(0, 3).join(", ")}`);
        return null;
      }
      for (const c of chosen) {
        let ok = agrees.get(c);
        if (ok === undefined) {
          ok = explainAgrees(c);
          agrees.set(c, ok);
          if (!ok) log?.(`해설과 다름: ${c.game}/${c.turn}`);
        }
        if (!ok) return null;
      }
      return [...chosen];
    }
    for (let i = from; i < pool.length; i++) {
      const c = pool[i] as VerdictCase;
      if (agrees.get(c) === false) continue;
      if (chosen.some((x) => x.game === c.game)) continue;
      // 더해도 정답 글이 반을 넘거나 순위 지름길이 3분의 2에 닿으면 붙이지 않는다(값은 늘기만 한다)
      const next = [...chosen, c].map(verdictProblem);
      const texts = next.map((q) => q.options[q.answer]);
      if (texts.some((t) => texts.filter((x) => x === t).length > p.count / 2))
        continue;
      const slots = next.map((q) => q.answer);
      if (slots.some((s) => slots.filter((x) => x === s).length > p.count / 2))
        continue;
      if (
        RANK_SHORTCUTS.some((s) => {
          let hits = 0;
          for (const q of next) {
            const picks = s.picks(q.options.length);
            if (picks.includes(q.answer)) hits += 1 / picks.length;
          }
          return hits >= (p.count * 2) / 3 - 1e-9;
        })
      )
        continue;
      if (
        valueShortcutHits([...chosen, c]).some(
          (h) => h.hits >= (p.count * 2) / 3 - 1e-9,
        )
      )
        continue;
      chosen.push(c);
      const found = dfs(i + 1);
      chosen.pop();
      if (found) return found;
      if (leaves > 2_000_000) return null;
    }
    return null;
  };
  const found = dfs(0);
  log?.(
    found ? `찾음: 다 찬 조합 ${leaves}개` : `없음: 다 찬 조합 ${leaves}개`,
  );
  return found;
}

export function selectVerdict(
  p: VerdictSelectParams,
  log?: (line: string) => void,
) {
  const counts: VerdictCollectCounts = {
    experts: 0,
    unsteady: 0,
    noExpert: 0,
  };
  const pool = collectVerdict(p, log, counts);
  log?.(
    `해설 평가 후보 ${pool.length}개(고수를 돌린 장면 ${counts.experts}, 걸음 번호에 따라 고수가 달라 뺀 장면 ${counts.unsteady}, 고수의 수 어림 값이 정수가 아니어서 뺀 장면 ${counts.noExpert})`,
  );
  return { pool, counts, problems: pickVerdict(p, pool, log) };
}
