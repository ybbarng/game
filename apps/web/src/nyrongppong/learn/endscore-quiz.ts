/*
 * 나이롱뽕 「판 끝 점수」 문제(docs/60-curriculum-nyrongppong.md 2절 N5, 4절 ②)의 판정과 글 속 숫자.
 *
 * - 문제 장면은 판이 끝난 순간의 손패·뽕 묶음과 끝난 길(스톱·박·약·더미 끝)이다. 엔진 점수(`engineScores`)는
 *   장면 바로 앞 상태를 엔진 장면 함수로 만들고 끝내는 행동(스톱·뽕·약 내기·마지막 버리기)을 엔진 `step`에 넣어
 *   판 결과(`result.scores`)를 받는다. 엔진이 받지 않는 장면(스톱 조건이 안 맞음, 뽕 짝 없음, 약이 아님, 다른 길로 끝남)은
 *   멈춘다. 손패·뽕 묶음 장수는 엔진이 보지 않아 시험(endscore-lessons.test.ts)이 본다.
 * - 문제마다 가르치는 개념(`EndConcept`)을 적는다. 판정 `scoresWith`는 「아는 개념 묶음」으로 자리마다 점수를 센다.
 *   모든 개념을 알면 엔진과 같은 값을 내고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * - 정답은 모든 개념을 아는 셈과 같은 보기 하나다(`endAnswer`). 시험은 같은 판정으로 개념 하나만 모르는 셈이
 *   다른 보기를 고르는지 본다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`EndFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import { HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import {
  canStop,
  createNyrongppongScenario,
  findYak,
  handSum,
  handValue,
  monthCounts,
  type NyrongppongState,
  naturalPpongMonths,
  STANDARD_RULES,
  STOP_PENALTY,
  step,
  YAK_INFO,
  YAK_NAMES,
  type YakKind,
} from "@game/nyrongppong-engine";

import { subj, topic } from "@/lib/josa";

/* ───────────────────────── 장면 ───────────────────────── */

/** 자리 이름. 0번이 나다(넷이 하는 기본 판) */
export const SEAT_NAMES = ["나", "민수", "지은", "현우"] as const;
export const SEATS = SEAT_NAMES.length;

/** 판이 어떻게 끝났나 */
export type Ending =
  /** `seat`가 스톱했다 */
  | { kind: "stop"; seat: number }
  /** `from`이 버린 카드로 `seat`가 뽕해 손패를 모두 털었다(박). 그 카드는 `seat`의 마지막 뽕 묶음 맨 앞 카드다 */
  | { kind: "out"; seat: number; from: number }
  /** `seat`가 여섯 장 약을 냈다 */
  | { kind: "yak"; seat: number }
  /** 더미가 떨어졌다 */
  | { kind: "deckOut" };

/** 판이 끝난 순간: 자리마다 손패와 뽕 묶음 */
export interface EndScene {
  hands: string[][];
  melds: string[][][];
  ending: Ending;
}

/** 문제를 적는 꼴: 카드 대신 달 숫자로 적고 `sceneOf`가 카드를 나눠 준다 */
export interface SceneSpec {
  hands: Month[][];
  melds?: Month[][][];
  ending: Ending;
}

/** 달 숫자로 적은 장면에 실제 카드를 나눠 준다(달마다 덱 차례로, 넉 장을 넘으면 멈춘다) */
export function sceneOf(spec: SceneSpec): EndScene {
  if (spec.hands.length !== SEATS) throw new Error("넷이 하는 장면이 아니다");
  const pools = new Map<number, string[]>();
  for (const c of HWATU_DECK)
    pools.set(c.month, [...(pools.get(c.month) ?? []), c.id]);
  const take = (m: Month) => {
    const id = pools.get(m)?.shift();
    if (!id) throw new Error(`${m}월 카드가 넉 장을 넘는다`);
    return id;
  };
  const melds = spec.hands.map((_, s) =>
    (spec.melds?.[s] ?? []).map((g) => g.map(take)),
  );
  const hands = spec.hands.map((h) => h.map(take));
  return { hands, melds, ending: spec.ending };
}

const replaceAt = <T>(list: readonly T[], i: number, value: T): T[] =>
  list.map((x, j) => (j === i ? value : x));

/** 장면에 없는 카드(덱 차례) */
function restOf(scene: EndScene): string[] {
  const used = new Set([...scene.hands.flat(), ...scene.melds.flat(2)]);
  return HWATU_DECK.map((c) => c.id).filter((id) => !used.has(id));
}

/** 이 단원이 쓰는 규칙: 이 사이트 기본 규칙 */
export const ENDSCORE_RULES = STANDARD_RULES;

/**
 * 장면 바로 앞 상태와 판을 끝내는 행동. 엔진이 그 행동으로 판을 끝내야 한다
 * - 스톱: 스톱한 자리의 차례 시작(가져오기 전)
 * - 박: 털어 낸 자리의 마지막 뽕 묶음 맨 앞 카드를 `from`이 방금 버려 응답 창이 열린 상태
 * - 약: 약을 낸 자리가 여섯 장으로 버릴 차례
 * - 더미 끝: 더미가 빈 채로 마지막 자리(3번)가 장면에 없는 카드 한 장을 버린다(그 카드로 뽕할 수 있는 자리가 없게 고른다)
 */
export function beforeEnd(scene: EndScene): {
  state: NyrongppongState;
  seat: number;
  action: Parameters<typeof step>[2];
} {
  const { hands, melds, ending } = scene;
  const rules = ENDSCORE_RULES;
  switch (ending.kind) {
    case "stop":
      return {
        state: createNyrongppongScenario({
          rules,
          hands,
          melds,
          turn: ending.seat,
        }),
        seat: ending.seat,
        action: { type: "stop" },
      };
    case "yak":
      return {
        state: createNyrongppongScenario({
          rules,
          hands,
          melds,
          turn: ending.seat,
        }),
        seat: ending.seat,
        action: { type: "declare" },
      };
    case "out": {
      const mine = melds[ending.seat] ?? [];
      const last = mine.at(-1);
      if (!last) throw new Error("박인데 뽕 묶음이 없다");
      const [card, ...pair] = last;
      if (!card) throw new Error("빈 뽕 묶음");
      return {
        state: createNyrongppongScenario({
          rules,
          hands: replaceAt(hands, ending.seat, pair),
          melds: replaceAt(melds, ending.seat, mine.slice(0, -1)),
          openCall: { from: ending.from, card },
        }),
        seat: ending.seat,
        action: { type: "call" },
      };
    }
    case "deckOut": {
      const last = SEATS - 1;
      const rest = restOf(scene);
      const card = rest.find((id) =>
        hands.every(
          (h, s) =>
            s === last ||
            h.filter((x) => monthOf(x) === monthOf(id)).length < 2,
        ),
      );
      if (!card) throw new Error("더미 끝에 버릴 카드가 없다");
      return {
        state: createNyrongppongScenario({
          rules,
          hands: replaceAt(hands, last, [...(hands[last] ?? []), card]),
          melds,
          pile: rest.filter((id) => id !== card),
          deck: [],
          turn: last,
        }),
        seat: last,
        action: { type: "discard", card },
      };
    }
  }
}

/** 엔진으로 판을 끝내 받은 자리별 이번 판 점수. 장면이 말한 길로 끝나지 않으면 멈춘다 */
export function engineScores(scene: EndScene): number[] {
  const { state, seat, action } = beforeEnd(scene);
  const result = step(state, seat, action);
  if (!result.ok) throw new Error(`엔진이 받지 않는다: ${result.error}`);
  const end = result.state.result;
  if (!end || end.end.kind !== scene.ending.kind)
    throw new Error(
      `판이 장면이 말한 길로 끝나지 않았다: ${scene.ending.kind}`,
    );
  return end.scores;
}

/** 스톱 장면이면 엔진이 그 자리에 스톱을 허락하는지(뽕 한 번 이상, 손패 합이 한도 이하) */
export function stopAllowed(scene: EndScene): boolean {
  if (scene.ending.kind !== "stop") return false;
  const { state, seat } = beforeEnd(scene);
  return canStop(state, seat);
}

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 손패 합
 * - natural: 자연뽕(같은 달 석 장 이상)인 달은 손패 합에 세지 않는다(모르면: 그 달도 더한다)
 * - natural-three: 자연뽕은 같은 달 석 장부터다(모르면: 같은 달 두 장(짝)도 뺀다)
 * - meld-free: 뽕해서 내려놓은 카드는 손패가 아니라 세지 않는다(모르면: 뽕 묶음 카드도 더한다)
 * 스톱
 * - natural-stop: 스톱이 성공했는지도 자연뽕을 뺀 손패 합으로 견준다(모르면: 손패 카드를 모두 더한 합으로 견준다)
 * - stop-alone: 스톱은 혼자 가장 낮아야 성공이다(모르면: 같은 사람이 있어도 성공으로 본다)
 * - stop-zero: 스톱에 성공하면 0점이다(모르면: 자기 손패 합을 받는다)
 * - stop-bagaji: 스톱에 실패하면 손패 합에 스톱 바가지를 더한다(모르면: 박 바가지 값을 더한다)
 * 박
 * - out-bagaji: 박을 맞으면 손패 합에 박 바가지를 더한다(모르면: 스톱 바가지 값을 더한다)
 * - out-who: 박 바가지는 그 카드를 버린 사람만 쓴다(모르면: 박한 사람 말고 모두에게 더한다)
 * 약·더미 끝
 * - yak-score: 약을 낸 사람은 손패 합 대신 약 점수를 받는다(모르면: 손패 합을 받는다)
 * - deck-out: 더미가 떨어져 끝나도 모두 손패 합을 받는다(모르면: 무효라 모두 0점으로 본다)
 */
export type EndConcept =
  | "natural"
  | "natural-three"
  | "meld-free"
  | "natural-stop"
  | "stop-alone"
  | "stop-zero"
  | "stop-bagaji"
  | "out-bagaji"
  | "out-who"
  | "yak-score"
  | "deck-out";

export const END_CONCEPTS: readonly EndConcept[] = [
  "natural",
  "natural-three",
  "meld-free",
  "natural-stop",
  "stop-alone",
  "stop-zero",
  "stop-bagaji",
  "out-bagaji",
  "out-who",
  "yak-score",
  "deck-out",
];

export type Knows = ReadonlySet<EndConcept>;
export const FULL: Knows = new Set(END_CONCEPTS);
export const knowingWithout = (...missing: EndConcept[]): Knows =>
  new Set(END_CONCEPTS.filter((c) => !missing.includes(c)));

/** 박 바가지(이 사이트 기본 규칙)와 스톱 바가지 */
const OUT_BAGAJI = ENDSCORE_RULES.bagaji;

/** 아는 셈으로 센 손패 합 */
function valueWith(
  hand: readonly string[],
  melds: readonly (readonly string[])[],
  knows: Knows,
): number {
  let value: number;
  if (!knows.has("natural")) value = handSum(hand);
  else if (knows.has("natural-three")) value = handValue(hand);
  else {
    // 짝(두 장)도 자연뽕으로 빼는 셈
    const counts = monthCounts(hand);
    value = hand
      .filter((id) => (counts.get(monthOf(id)) ?? 0) < 2)
      .reduce((n, id) => n + monthOf(id), 0);
  }
  return knows.has("meld-free") ? value : value + handSum(melds.flat());
}

/** 아는 셈으로 센 자리별 이번 판 점수. 모든 개념을 알면 엔진(`engineScores`)과 같다 */
export function scoresWith(scene: EndScene, knows: Knows): number[] {
  const { hands, melds, ending } = scene;
  const values = hands.map((h, s) => valueWith(h, melds[s] ?? [], knows));
  switch (ending.kind) {
    case "stop": {
      const compare = hands.map((h, s) =>
        knows.has("natural-stop")
          ? (values[s] as number)
          : handSum(h) +
            (knows.has("meld-free") ? 0 : handSum((melds[s] ?? []).flat())),
      );
      const mine = compare[ending.seat] as number;
      const success = compare.every(
        (v, s) =>
          s === ending.seat || (knows.has("stop-alone") ? v > mine : v >= mine),
      );
      const own = values[ending.seat] as number;
      const stopper = success
        ? knows.has("stop-zero")
          ? 0
          : own
        : own + (knows.has("stop-bagaji") ? STOP_PENALTY : OUT_BAGAJI);
      return replaceAt(values, ending.seat, stopper);
    }
    case "out": {
      const bagaji = knows.has("out-bagaji") ? OUT_BAGAJI : STOP_PENALTY;
      return values.map((v, s) =>
        s === ending.seat
          ? 0
          : s === ending.from || !knows.has("out-who")
            ? v + bagaji
            : v,
      );
    }
    case "yak": {
      const yak = findYak(hands[ending.seat] ?? []);
      if (!yak) throw new Error("약이 아닌 여섯 장");
      return knows.has("yak-score")
        ? replaceAt(values, ending.seat, yak.value)
        : values;
    }
    case "deckOut":
      return knows.has("deck-out") ? values : values.map(() => 0);
  }
}

/* ───────────────────────── 문제 ───────────────────────── */

export interface EndQuiz {
  concept: EndConcept;
  scene: EndScene;
  /** 묻는 자리 */
  ask: number;
  /** 보기(점수) */
  options: readonly number[];
}

/** 판정: 그 앎으로 센 점수가 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const endFits = (quiz: EndQuiz, option: number, knows: Knows) =>
  scoresWith(quiz.scene, knows)[quiz.ask] === option;

export function fittingOptions(quiz: EndQuiz, knows: Knows): number[] {
  return quiz.options.flatMap((o, i) => (endFits(quiz, o, knows) ? [i] : []));
}

/** 정답 번호: 모든 개념을 아는 셈과 같은 보기가 꼭 하나여야 한다 */
export function endAnswer(quiz: EndQuiz): number {
  const fit = fittingOptions(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(`정답이 하나가 아니다: ${quiz.concept} → ${fit}`);
  return fit[0] as number;
}

/** 점수 글: 빼기는 글자 「−」로(배우기 약 단원과 같은 꼴) */
export const points = (n: number) => `${n < 0 ? `−${-n}` : n}점`;

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이다(시험이 엔진으로 다시 센다).
 * 규칙(설명 쪽)
 * - bundle: 자연뽕이 되는 같은 달 장수 · pair: 자연뽕이 아니라 그대로 세는 같은 달 장수(짝)
 * - stopLimit: 스톱할 수 있는 손패 합 한도 · stopBagaji: 스톱 바가지 · outBagaji: 박 바가지
 * - yak: 약 `yak`의 점수(보기 여섯 장 `sample`, 줄은 그 달들 `months`)
 * 풀이(문제 장면, 엔진이 센 값)
 * - sum: `who` 자리 손패 합. 자연뽕인 달(`natural`)과 더하는 달 숫자(`terms`)를 함께 보인다
 * - add: `who` 자리 손패 합 `base`에 바가지 `plus`를 더한 이번 판 점수 · score: `who` 자리 이번 판 점수
 */
export type EndFact =
  | { kind: "bundle"; shown: string }
  | { kind: "pair"; shown: string }
  | { kind: "stopLimit"; shown: string }
  | { kind: "stopBagaji"; shown: string }
  | { kind: "outBagaji"; shown: string }
  | {
      kind: "yak";
      yak: YakKind;
      sample: readonly string[];
      months?: string;
      shown: string;
    }
  | {
      kind: "sum";
      who: number;
      hand: readonly string[];
      natural?: string;
      terms: string;
      shown: string;
    }
  | {
      kind: "add";
      who: number;
      base: string;
      plus: string;
      shown: string;
    }
  | { kind: "score"; who: number; shown: string }
  /** 스톱 성공한 사람·박한 사람의 점수 */
  | { kind: "win"; ending: "stop" | "out"; shown: string }
  /** 물음에 보인 약 이름(그 자리 여섯 장으로 엔진이 찾은 약) */
  | { kind: "yakName"; hand: readonly string[]; shown: string }
  /** 약 모양과 점수: 엔진 약 설명(`YAK_INFO`) 글 그대로 */
  | { kind: "yakRule"; yak: YakKind; shown: string };

/** 「나」를 꾸미는 꼴은 「내」 */
export const possessive = (who: number) =>
  who === 0 ? "내" : (SEAT_NAMES[who] as string);

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldEnd(fact: EndFact): string {
  switch (fact.kind) {
    case "bundle":
      return `같은 달 **${fact.shown}** 이상`;
    case "pair":
      return `같은 달 **${fact.shown}**(짝)`;
    // 스톱 한도와 박 바가지는 옵션에서 바꿀 수 있어 기본 규칙 값이라고 밝힌다(스톱 바가지는 고정 값)
    case "stopLimit":
      return `기본 규칙에서 스톱 한도는 **${fact.shown}**`;
    case "stopBagaji":
      return `스톱 바가지는 **${fact.shown}**`;
    case "outBagaji":
      return `기본 규칙에서 박 바가지는 **${fact.shown}**`;
    case "win":
      return fact.ending === "stop"
        ? `스톱 성공은 **${fact.shown}**`
        : `박한 사람은 **${fact.shown}**`;
    case "yakName":
      return `**${fact.shown}**`;
    case "yakRule": {
      // 엔진 글 「모양: 점수」를 「이름은 모양, 점수」로 펼친다
      // 점수 뒤 괄호 풀이(「빼기(−21~−57점)」)는 쉼표 뒤로 떼어 한 낱말이 길어지지 않게 한다(줄바꿈 묶음 12자 상한)
      const cut = fact.shown.lastIndexOf(": ");
      const score = fact.shown.slice(cut + 2);
      const range = /^(.*)\((.*)\)$/.exec(score);
      const told = range ? `**${range[1]}**, ${range[2]}` : `**${score}**`;
      return `${topic(`**${YAK_NAMES[fact.yak]}**`)} ${fact.shown.slice(0, cut)}, ${told}`;
    }
    case "yak":
      return fact.months
        ? `${YAK_NAMES[fact.yak]} ${topic(`**${fact.months}**`)} **${fact.shown}**`
        : `${YAK_NAMES[fact.yak]} **${fact.shown}**`;
    case "sum": {
      const who = possessive(fact.who);
      const lead = fact.natural
        ? `${who} 손패는 ${subj(`**${fact.natural}**`)} 자연뽕이라 빼고 `
        : `${topic(`${who} 손패 합`)} `;
      return `${lead}${fact.terms ? `${fact.terms} = ` : ""}**${fact.shown}**`;
    }
    case "add":
      return `${topic(SEAT_NAMES[fact.who] as string)} ${fact.base} + ${fact.plus} = **${fact.shown}**`;
    case "score":
      return `${topic(SEAT_NAMES[fact.who] as string)} **${fact.shown}**`;
  }
}

/** 달 목록 글(「3·4·5월」) */
export const monthList = (ids: readonly string[]) =>
  `${[...new Set(ids.map(monthOf))].sort((a, b) => a - b).join("·")}월`;

const monthCards = (m: Month) =>
  HWATU_DECK.filter((c) => c.month === m).map((c) => c.id);

/** 엔진이 자연뽕으로 세는 가장 적은 같은 달 장수 */
export function bundleSize(): number {
  const four = monthCards(4);
  for (let k = 1; k <= four.length; k++)
    if (naturalPpongMonths(four.slice(0, k)).length > 0) return k;
  throw new Error("엔진이 자연뽕을 세지 않는다");
}

/**
 * 엔진이 스톱을 허락하는 가장 큰 손패 합: 뽕을 한 번 한 내가 서로 다른 달 두 장을 들고 차례를 맞는 장면을
 * 합이 큰 쪽부터 엔진 `canStop`에 넣어 본다
 */
export function stopLimitOf(): number {
  for (let sum = 23; sum >= 3; sum--)
    for (let a = 1; a < 12; a++) {
      const b = sum - a;
      if (b <= a || b > 12) continue;
      const meld = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find(
        (m) => m !== a && m !== b,
      ) as Month;
      const others = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
        .filter((m) => m !== a && m !== b && m !== meld)
        .slice(0, 5) as Month[];
      const scene = sceneOf({
        hands: [[a as Month, b as Month], others, [], []],
        melds: [[[meld, meld, meld]]],
        ending: { kind: "stop", seat: 0 },
      });
      const state = createNyrongppongScenario({
        rules: ENDSCORE_RULES,
        hands: scene.hands,
        melds: scene.melds,
        turn: 0,
      });
      if (canStop(state, 0)) return sum;
    }
  throw new Error("엔진이 스톱을 허락하지 않는다");
}

/** 엔진으로 끝낸 판에서 그 자리 점수와 손패 합의 차이(바가지) */
function bagajiOf(scene: EndScene, seat: number): number {
  return (
    (engineScores(scene)[seat] as number) - handValue(scene.hands[seat] ?? [])
  );
}

/** 바가지를 재는 장면: 나(1·2월)가 스톱했는데 민수가 1월 두 장으로 더 낮다 */
const STOP_FAIL_SAMPLE: SceneSpec = {
  hands: [
    [1, 2],
    [1, 1],
    [3, 4, 5, 6, 8],
    [8, 9, 10, 11, 12],
  ],
  melds: [[[7, 7, 7]], [[9, 9, 9]]],
  ending: { kind: "stop", seat: 0 },
};
/** 스톱 성공 장면: 민수(3·4월)가 나(1·2월)보다 높다 */
const STOP_WIN_SAMPLE: SceneSpec = {
  ...STOP_FAIL_SAMPLE,
  hands: [
    [1, 2],
    [3, 4],
    [3, 4, 5, 6, 8],
    [8, 9, 10, 11, 12],
  ],
};
/** 박 바가지를 재는 장면: 현우가 버린 6월로 민수가 박했다 */
const OUT_SAMPLE: SceneSpec = {
  hands: [[1, 2, 3, 4, 5], [], [7, 8, 9, 10, 11], [1, 2, 3, 4, 5]],
  melds: [
    [],
    [
      [12, 12, 12],
      [6, 6, 6],
    ],
  ],
  ending: { kind: "out", seat: 1, from: 3 },
};

/** 근거 항목 만들기(값은 엔진으로 센다) */
export const endFact = {
  bundle: (): EndFact => ({ kind: "bundle", shown: `${bundleSize()}장` }),
  pair: (): EndFact => ({ kind: "pair", shown: `${bundleSize() - 1}장` }),
  stopLimit: (): EndFact => ({
    kind: "stopLimit",
    shown: `${stopLimitOf()}`,
  }),
  stopBagaji: (): EndFact => ({
    kind: "stopBagaji",
    shown: points(bagajiOf(sceneOf(STOP_FAIL_SAMPLE), 0)),
  }),
  outBagaji: (): EndFact => ({
    kind: "outBagaji",
    shown: points(bagajiOf(sceneOf(OUT_SAMPLE), 3)),
  }),
  win: (ending: "stop" | "out"): EndFact => ({
    kind: "win",
    ending,
    shown: points(
      ending === "stop"
        ? (engineScores(sceneOf(STOP_WIN_SAMPLE))[0] as number)
        : (engineScores(sceneOf(OUT_SAMPLE))[1] as number),
    ),
  }),
  yakRule: (yak: YakKind): EndFact => {
    const info = YAK_INFO.find((y) => y.kind === yak);
    if (!info) throw new Error(`약 설명이 없다: ${yak}`);
    return { kind: "yakRule", yak, shown: info.text };
  },
  yakName: (hand: readonly string[]): EndFact => {
    const found = findYak(hand);
    if (!found) throw new Error("약이 아닌 여섯 장");
    return { kind: "yakName", hand, shown: YAK_NAMES[found.kind] };
  },
  yak: (yak: YakKind, ids: readonly string[]): EndFact => {
    const found = findYak(ids);
    if (found?.kind !== yak) throw new Error(`${yak} 보기가 아니다`);
    return {
      kind: "yak",
      yak,
      sample: ids,
      ...(yak === "straight" ? { months: monthList(ids) } : {}),
      shown: points(found.value),
    };
  },
  sum: (scene: EndScene, who: number): EndFact => {
    const hand = scene.hands[who] ?? [];
    const natural = naturalPpongMonths(hand);
    const counted = hand
      .map(monthOf)
      .filter((m) => !natural.includes(m))
      .sort((a, b) => a - b);
    return {
      kind: "sum",
      who,
      hand,
      ...(natural.length > 0 ? { natural: `${natural.join("·")}월` } : {}),
      terms: counted.length > 1 ? counted.join(" + ") : "",
      shown: `${handValue(hand)}`,
    };
  },
  add: (scene: EndScene, who: number): EndFact => {
    const base = handValue(scene.hands[who] ?? []);
    const score = engineScores(scene)[who] as number;
    return {
      kind: "add",
      who,
      base: `${base}`,
      plus: `${score - base}`,
      shown: points(score),
    };
  },
  score: (scene: EndScene, who: number): EndFact => ({
    kind: "score",
    who,
    shown: points(engineScores(scene)[who] as number),
  }),
};
