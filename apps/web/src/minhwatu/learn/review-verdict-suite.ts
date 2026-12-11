// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「복기」 「해설 평가 읽기」 장면 고르기(docs/60-curriculum-minhwatu.md M13).
//
// 고정 씨앗으로 둔 판의 내 차례(선 차례) 장면에서, 다시 보기 해설이 쓰는 셈 그대로 고수 컴퓨터의 수(`explainMinhwatu`와 같은
// 씨앗)와 손패의 다른 수를 견준다. 두 수의 중수 어림 값(`greedyValue`)이 모두 정수이고(글에 반올림 없이 보이게), 정답이 괜찮은
// 수나 아쉬운 수인 장면(`verdictUsable`)을 모은 뒤, 묶음 검사(글 보기 지름길·정답 쏠림·순위 지름길·값을 함께 쓰는 지름길)를 지나는
// 조합을 고른다. 한 판에서 하나만.
// 고른 문제마다 실제 해설 함수의 평가가 바른 셈과 같은지는 bench가 본다(`explainAgrees`).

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

/** 다시 보기 해설이 그 차례에 드는 고수의 수(해설과 같은 씨앗: 판 씨앗 + 1) */
export function commentaryExpert(scene: YakScene, seed: number): Move | null {
  const a = minhwatuExpertBot.decide(viewOfScene(scene), { seed: seed + 1 });
  if (a.type !== "play") return null;
  return a.target ? { card: a.card, target: a.target } : { card: a.card };
}

/** 실제 해설 함수(`explainMinhwatu`)가 그 수에 붙인 평가와 「고수라면」이 든 수가 기록과 같은가 */
export function explainAgrees(c: VerdictCase): boolean {
  const state = worldOf(c.scene, createRng(1));
  const said = explainMinhwatu(
    state,
    { seat: ME, action: toAction(c.mine) },
    null,
    c.game,
    (s) => `${s}`,
  );
  return (
    said.verdict === verdictWith("right", c.mineValue, c.expertValue) &&
    commentaryExpert(c.scene, c.game) !== null &&
    sameMove(commentaryExpert(c.scene, c.game) as Move, c.expert)
  );
}

/** 후보 모으기: 정수 어림 값, 정답이 괜찮은 수나 아쉬운 수인 (내 수, 고수의 수) 짝 모두 */
export function collectVerdict(
  p: VerdictSelectParams,
  log?: (line: string) => void,
): VerdictCase[] {
  const out: VerdictCase[] = [];
  let experts = 0;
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
    experts++;
    const expert = commentaryExpert(s.scene, s.game);
    const e = expert && ints.find((x) => sameMove(x.m, expert));
    if (!e) continue;
    for (const x of ints)
      if (!sameMove(x.m, e.m) && verdictUsable(x.v, e.v))
        out.push({
          game: s.game,
          turn: s.turn,
          scene: s.scene,
          mine: x.m,
          expert: e.m,
          mineValue: x.v,
          expertValue: e.v,
        });
    if (experts % 50 === 0)
      log?.(`고수 ${experts}번 돌림, 후보 ${out.length}개 (판 ${s.game})`);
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
  const pool = collectVerdict(p, log);
  log?.(`해설 평가 후보 ${pool.length}개`);
  return { pool, problems: pickVerdict(p, pool, log) };
}
