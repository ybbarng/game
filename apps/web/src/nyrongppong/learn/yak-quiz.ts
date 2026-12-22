/*
 * 나이롱뽕 「약일까?」 문제 묶음(docs/60-curriculum-nyrongppong.md 2절 N3, 4절 ③)의 판정과 글 속 숫자.
 *
 * - 문제 장면은 내 손패와 그 손패가 된 때(더미에서 가져와 여섯 장, 선이 처음 받은 여섯 장, 뽕한 뒤)다.
 *   엔진 판정(`engineVerdict`)은 그 순간의 판 상태를 엔진으로 만들고(뽕한 뒤 장면은 응답 창에서 엔진 `step`으로
 *   뽕까지 불러서) 약 내기를 엔진 `step`에 넣는다. 받으면 판 결과의 약, 받지 않으면 「약을 낼 수 없어요」다.
 * - 엔진이 장면을 받지 않아 멈추는 경우: 같은 달 다섯 장 이상(`sceneOf`), 뽕할 짝이 없는 뽕(엔진이 뽕을 받지 않음),
 *   손패가 장면이 말한 때의 꼴이 아닌 상태(가져온 뒤 여섯 장이 아님, 선인데 버릴 차례가 아님, 뽕한 뒤 버릴 차례가 아님).
 *   손패·뽕 묶음·버린 패·더미 장수가 실제 판에서 나올 수 있는지는 엔진이 보지 않아 시험(yak-lessons.test.ts)이 거른다.
 * - 문제마다 가르치는 개념(`YakConcept`)을 적는다. 판정 `verdictWith`는 「아는 개념 묶음」으로 약을 가린다.
 *   모든 개념을 알면 엔진과 같고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 가린다.
 * - 정답은 모든 개념을 아는 판정과 같은 보기 하나다(`yakAnswer`).
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`YakFact`)이 「대상 이름 + 값」으로 채우고 시험이 다시 센다.
 */
import { HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import {
  createMatch,
  createNyrongppongScenario,
  findYak,
  handSum,
  handValue,
  monthCounts,
  type NyrongppongState,
  STANDARD_RULES,
  step,
  YAK_INFO,
  YAK_NAMES,
  type Yak,
  type YakKind,
} from "@game/nyrongppong-engine";

import { topic } from "@/lib/josa";

/* ───────────────────────── 장면 ───────────────────────── */

/** 손패가 된 때 */
export type YakTiming =
  /** 더미에서 가져와 여섯 장이 됐다(손패 마지막 카드가 방금 가져온 카드) */
  | "drawn"
  /** 내가 선이라 처음 받은 여섯 장이다(아직 아무도 버리지 않았다) */
  | "dealer"
  /** 남이 버린 카드로 뽕해 내려놓고, 이제 버릴 차례다 */
  | "afterPpong";

/** 내 손패(와 뽕한 뒤라면 방금 내려놓은 뽕 묶음) */
export interface YakScene {
  hand: string[];
  /** 뽕한 뒤: 방금 내려놓은 뽕 묶음(맨 앞이 남이 버린 카드) */
  meld?: string[];
  timing: YakTiming;
}

/** 문제를 적는 꼴: 카드 대신 달 숫자로 적고 `sceneOf`가 카드를 나눠 준다 */
export interface YakSpec {
  hand: Month[];
  /** 뽕한 뒤: 뽕한 달(그 달 석 장이 뽕 묶음) */
  meld?: Month;
  timing: YakTiming;
}

const DECK_IDS = HWATU_DECK.map((c) => c.id);

/** 달 숫자로 적은 장면에 실제 카드를 나눠 준다(달마다 덱 차례로, 넉 장을 넘으면 멈춘다) */
export function sceneOf(spec: YakSpec): YakScene {
  const pools = new Map<number, string[]>();
  for (const c of HWATU_DECK)
    pools.set(c.month, [...(pools.get(c.month) ?? []), c.id]);
  const take = (m: Month) => {
    const id = pools.get(m)?.shift();
    if (!id) throw new Error(`${m}월 카드가 넉 장을 넘는다`);
    return id;
  };
  const meld =
    spec.meld === undefined ? undefined : [spec.meld, spec.meld, spec.meld];
  return {
    ...(meld ? { meld: meld.map(take) } : {}),
    hand: spec.hand.map(take),
    timing: spec.timing,
  };
}

/** 장면에 없는 카드(덱 차례) */
function restOf(scene: YakScene): string[] {
  const used = new Set([...scene.hand, ...(scene.meld ?? [])]);
  return DECK_IDS.filter((id) => !used.has(id));
}

/** 이 단원이 쓰는 규칙: 이 사이트 기본 규칙(약 점수는 옵션이 없는 고정 값이다) */
export const YAK_RULES = STANDARD_RULES;

/** 넷이 하는 기본 판에서 남은 셋의 손패 장수 */
const OTHERS = 3;
const OTHER_HAND = 5;

/**
 * 약을 낼지 정하는 순간의 판 상태(0번 자리가 나, 내 차례·버릴 차례).
 * - 가져와 여섯 장: 한 바퀴 돌아 버린 패가 넉 장 있고, 더미 맨 위가 방금 가져올 카드다(장면 함수가 가져온다)
 * - 선의 첫 여섯 장: 버린 패 없이 남은 셋이 다섯 장씩, 나머지는 더미
 * - 뽕한 뒤: 3번 자리가 방금 버린 카드에 응답 창이 열린 상태에서 엔진 `step`으로 뽕을 부른다
 */
export function declareState(scene: YakScene): NyrongppongState {
  const rest = restOf(scene);
  const take = (n: number) => rest.splice(0, n);
  const rules = YAK_RULES;
  switch (scene.timing) {
    case "dealer": {
      const others = Array.from({ length: OTHERS }, () => take(OTHER_HAND));
      return createNyrongppongScenario({
        rules,
        hands: [scene.hand, ...others],
        deck: rest,
        turn: 0,
      });
    }
    case "drawn": {
      const drawn = scene.hand.at(-1);
      if (!drawn) throw new Error("가져온 카드가 없다");
      const others = Array.from({ length: OTHERS }, () => take(OTHER_HAND));
      const pile = take(OTHERS + 1);
      return createNyrongppongScenario({
        rules,
        hands: [scene.hand.slice(0, -1), ...others],
        pile,
        deck: [drawn, ...rest],
        turn: 0,
      });
    }
    case "afterPpong": {
      const [card, ...pair] = scene.meld ?? [];
      if (!card || pair.length === 0) throw new Error("뽕 묶음이 없다");
      // 내려놓을 짝 말고 그 달 카드는 남에게 한 장도 주지 않는다(뽕할 사람은 나 하나)
      const free = rest.filter((id) => monthOf(id) !== monthOf(card));
      const others = Array.from({ length: OTHERS }, () =>
        free.splice(0, OTHER_HAND),
      );
      const pile = free.splice(0, OTHERS + 1);
      const deck = [
        ...free,
        ...rest.filter((id) => monthOf(id) === monthOf(card)),
      ];
      const open = createNyrongppongScenario({
        rules,
        hands: [[...pair, ...scene.hand], ...others],
        pile,
        deck,
        openCall: { from: OTHERS, card },
      });
      const called = step(open, 0, { type: "call" });
      if (!called.ok)
        throw new Error(`엔진이 뽕을 받지 않는다: ${called.error}`);
      return called.state;
    }
  }
}

/** 판정 결과: 낼 수 있는 약과 점수, 낼 수 없으면 null */
export type Verdict = { kind: YakKind; value: number } | null;

/** 엔진으로 약 내기를 해 본 결과 */
export function engineVerdict(scene: YakScene): Verdict {
  const state = declareState(scene);
  if (state.turn !== 0 || state.phase !== "discard")
    throw new Error(`내가 버릴 차례가 아니다: ${state.phase}`);
  const result = step(state, 0, { type: "declare" });
  if (!result.ok) return null;
  const end = result.state.result?.end;
  if (end?.kind !== "yak") throw new Error("약 내기로 판이 끝나지 않았다");
  return { kind: end.yak.kind, value: end.yak.value };
}

/* ───────────────────────── 기준 값(엔진으로 잰다) ───────────────────────── */

/** 달마다 그 달 카드(덱 차례). 아래에서 손패 만여 가지마다 여러 번 찾아 미리 나눠 둔다 */
const MONTH_CARDS = new Map<number, string[]>();
for (const c of HWATU_DECK)
  MONTH_CARDS.set(c.month, [...(MONTH_CARDS.get(c.month) ?? []), c.id]);
const monthCards = (m: number): readonly string[] => MONTH_CARDS.get(m) ?? [];

/** 같은 달 넉 장까지 받는 달 숫자 묶음을 모두 늘어놓는다(n장) */
function monthMultisets(n: number): Month[][] {
  const out: Month[][] = [];
  const walk = (from: number, acc: Month[]) => {
    if (acc.length === n) {
      out.push([...acc]);
      return;
    }
    for (let m = from; m <= 12; m++) {
      if (acc.filter((x) => x === m).length >= monthCards(m).length) continue;
      acc.push(m as Month);
      walk(m, acc);
      acc.pop();
    }
  };
  walk(1, []);
  return out;
}

const idsOf = (months: readonly Month[]) => {
  const used = new Map<number, number>();
  return months.map((m) => {
    const k = used.get(m) ?? 0;
    used.set(m, k + 1);
    return monthCards(m)[k] as string;
  });
};

/** 엔진이 약으로 보는 손패 장수 */
export function yakSize(): number {
  // 같은 달 두 장씩 묶은 손패를 늘려 가며 엔진에 넣어 본다
  for (let n = 2; n <= 8; n += 2) {
    const months = Array.from(
      { length: n },
      (_, i) => (Math.floor(i / 2) + 1) as Month,
    );
    if (findYak(idsOf(months))) return n;
  }
  throw new Error("엔진이 약을 받지 않는다");
}

/**
 * 엔진이 약으로 보는 모든 손패(달 숫자)와 그 약. 나이롱뽕 페이지를 열 때 도는 셈이라 한 번만 훑고
 * 기준 값과 줄이 함께 쓴다
 */
let everyYak: { months: Month[]; yak: Yak }[] | undefined;
function everyYakHand(): readonly { months: Month[]; yak: Yak }[] {
  everyYak ??= monthMultisets(yakSize()).flatMap((months) => {
    const yak = findYak(idsOf(months));
    return yak ? [{ months, yak }] : [];
  });
  return everyYak;
}

/** 10 부족·60 이상의 기준 값: 엔진이 그 약으로 보는 여섯 장 합의 가장 큰 값·가장 작은 값 */
export function yakLines(): { under: number; over: number } {
  let under = -1;
  let over = Number.POSITIVE_INFINITY;
  for (const { months, yak } of everyYakHand()) {
    const sum = months.reduce((a, b) => a + b, 0);
    if (yak.kind === "under10") under = Math.max(under, sum);
    if (yak.kind === "over60") over = Math.min(over, sum);
  }
  return { under, over };
}

/** 엔진이 줄로 보는 여섯 달(시작 달 차례) */
export function straightRuns(): { months: Month[]; value: number }[] {
  return everyYakHand().flatMap(({ months, yak }) =>
    yak.kind === "straight" ? [{ months: [...months], value: yak.value }] : [],
  );
}

/**
 * 약 모양을 이루는 같은 달 장수: 네 장 또이의 큰 묶음(넉 장), 또이또이 큰 묶음(석 장), 짝(두 장).
 * 엔진에 모양을 넣어 그 약이 되는 장수를 찾는다
 */
export function shapeCounts(): { four: number; triple: number; pair: number } {
  const size = yakSize();
  const kindOf = (counts: number[]) => {
    // 한 달 카드 수를 넘는 모양은 판에 없다
    if (counts.some((c) => c > monthCards(5).length)) return undefined;
    const months = counts.flatMap((c, i) =>
      Array.from({ length: c }, () => (i * 2 + 5) as Month),
    );
    return findYak(idsOf(months))?.kind;
  };
  let four = 0;
  let triple = 0;
  let pair = 0;
  for (let k = 1; k < size; k++) {
    if (kindOf([k, size - k]) === "fourPair") four = Math.max(four, k);
    if (size % k === 0 && k > 1 && kindOf(Array(size / k).fill(k)) === "ttoi") {
      if (size / k === 2) triple = k;
      else pair = k;
    }
  }
  if (!four || !triple || !pair) throw new Error("약 모양을 찾지 못했다");
  return { four, triple, pair };
}

/* ───────────────────────── 개념과 아는 판정 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 모양
 * - ttoi-pairs: 같은 달 두 장씩 세 묶음은 또이또이(모르면: 약으로 보지 않는다)
 * - ttoi-triples: 같은 달 석 장씩 두 묶음도 또이또이(모르면: 약으로 보지 않는다)
 * - four-pair: 같은 달 넉 장 + 다른 달 두 장은 네 장 또이(모르면: 넉 장을 짝 둘로 나눠 또이또이로 본다)
 * - four-needs-four: 네 장 또이는 같은 달이 넉 장이어야 한다(모르면: 석 장 + 짝도 네 장 또이로 본다)
 * - four-needs-pair: 네 장 또이는 나머지 두 장도 같은 달이어야 한다(모르면: 넉 장만 있으면 네 장 또이로 본다)
 * - straight: 여섯 달이 이어지면 줄(모르면: 약으로 보지 않는다)
 * - straight-score: 줄 점수는 여섯 장 합만큼 빼기(모르면: 합을 그대로 점수로 받는다)
 * - straight-no-wrap: 12월과 1월은 이어지지 않는다(모르면: 12월 뒤에 1월이 이어진다고 본다)
 * - straight-run: 줄은 여섯 달이 건너뛰지 않고 이어져야 한다(모르면: 달이 모두 다르면 줄로 본다)
 * 합
 * - under10: 여섯 장 합이 기준 이하면 10 부족(모르면: 약으로 보지 않는다)
 * - under10-line: 기준 값도 10 부족에 든다(모르면: 기준보다 작아야 한다고 본다)
 * - over60: 여섯 장 합이 기준 이상이면 60 이상(모르면: 약으로 보지 않는다)
 * - over60-line: 기준 값도 60 이상에 든다(모르면: 기준보다 커야 한다고 본다)
 * - sum-all: 약을 볼 때 여섯 장 합은 자연뽕도 더한다(모르면: 자연뽕인 달을 빼고 더한다)
 * 겹침·때
 * - best-of: 약 여럿에 맞으면 점수가 가장 낮은 약 하나(모르면: 모양 약을 먼저 보고 그것을 받는다)
 * - dealer-first: 선은 처음 받은 여섯 장으로도 약을 낼 수 있다(모르면: 더미에서 가져온 뒤에만 낸다고 본다)
 * - no-yak-after-ppong: 뽕한 뒤에는 손패가 여섯 장이 되지 않아 약을 낼 수 없다(모르면: 뽕 묶음까지 더해 여섯 장으로 본다)
 */
export type YakConcept =
  | "ttoi-pairs"
  | "ttoi-triples"
  | "four-pair"
  | "four-needs-four"
  | "four-needs-pair"
  | "straight"
  | "straight-score"
  | "straight-no-wrap"
  | "straight-run"
  | "under10"
  | "under10-line"
  | "over60"
  | "over60-line"
  | "sum-all"
  | "best-of"
  | "dealer-first"
  | "no-yak-after-ppong";

export const YAK_CONCEPTS: readonly YakConcept[] = [
  "ttoi-pairs",
  "ttoi-triples",
  "four-pair",
  "four-needs-four",
  "four-needs-pair",
  "straight",
  "straight-score",
  "straight-no-wrap",
  "straight-run",
  "under10",
  "under10-line",
  "over60",
  "over60-line",
  "sum-all",
  "best-of",
  "dealer-first",
  "no-yak-after-ppong",
];

/** 합 기준을 가르치는 개념(이 개념의 문제는 기준 값 가까이에 있어야 한다) */
export const LINE_CONCEPTS: ReadonlySet<YakConcept> = new Set([
  "under10",
  "under10-line",
  "over60",
  "over60-line",
  "sum-all",
  "best-of",
]);

export type Knows = ReadonlySet<YakConcept>;
export const FULL: Knows = new Set(YAK_CONCEPTS);
export const knowingWithout = (...missing: YakConcept[]): Knows =>
  new Set(YAK_CONCEPTS.filter((c) => !missing.includes(c)));

export interface Lines {
  under: number;
  over: number;
}
/** 엔진으로 잰 기준 값(처음 쓸 때 한 번 잰다) */
let measured: Lines | null = null;
export const YAK_LINES = (): Lines => {
  measured ??= yakLines();
  return measured;
};

/** 판정이 보는 여섯 장: 뽕한 뒤 장면을 모르는 셈은 뽕 묶음까지 더한다 */
function cardsWith(scene: YakScene, knows: Knows): string[] {
  return scene.timing === "afterPpong" && !knows.has("no-yak-after-ppong")
    ? [...(scene.meld ?? []), ...scene.hand]
    : scene.hand;
}

/** 아는 개념으로 맞는 약을 모두 찾는다(모양 약 먼저, 그다음 합 약) */
export function matchesWith(
  cards: readonly string[],
  knows: Knows,
  lines: Lines = YAK_LINES(),
): { kind: YakKind; value: number }[] {
  if (cards.length !== yakSize()) return [];
  const shapes: { kind: YakKind; value: number }[] = [];
  const shape = [...monthCounts(cards).values()].sort((a, b) => b - a).join("");
  const sum = handSum(cards);
  if (shape === "42") {
    if (knows.has("four-pair")) shapes.push({ kind: "fourPair", value: -50 });
    else if (knows.has("ttoi-pairs")) shapes.push({ kind: "ttoi", value: 0 });
  }
  if (
    shape === "411" &&
    knows.has("four-pair") &&
    !knows.has("four-needs-pair")
  )
    shapes.push({ kind: "fourPair", value: -50 });
  if (
    shape === "321" &&
    knows.has("four-pair") &&
    !knows.has("four-needs-four")
  )
    shapes.push({ kind: "fourPair", value: -50 });
  if (shape === "222" && knows.has("ttoi-pairs"))
    shapes.push({ kind: "ttoi", value: 0 });
  if (shape === "33" && knows.has("ttoi-triples"))
    shapes.push({ kind: "ttoi", value: 0 });
  if (shape === "111111" && knows.has("straight")) {
    const months = new Set(cards.map(monthOf));
    const runFrom = (start: number, wrap: boolean) =>
      [0, 1, 2, 3, 4, 5].every((i) => {
        const m = start + i;
        return months.has((wrap ? ((m - 1) % 12) + 1 : m) as Month);
      });
    const starts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const run =
      !knows.has("straight-run") ||
      starts.some((s) => runFrom(s, !knows.has("straight-no-wrap")));
    if (run)
      shapes.push({
        kind: "straight",
        value: knows.has("straight-score") ? -sum : sum,
      });
  }
  const sums: { kind: YakKind; value: number }[] = [];
  const total = knows.has("sum-all") ? sum : handValue(cards);
  if (
    knows.has("under10") &&
    (knows.has("under10-line") ? total <= lines.under : total < lines.under)
  )
    sums.push({ kind: "under10", value: -100 });
  if (
    knows.has("over60") &&
    (knows.has("over60-line") ? total >= lines.over : total > lines.over)
  )
    sums.push({ kind: "over60", value: -100 });
  return [...shapes, ...sums];
}

/** 아는 개념으로 가린 「지금 낼 수 있는 약」. 모든 개념을 알면 엔진(`engineVerdict`)과 같다 */
export function verdictWith(
  scene: YakScene,
  knows: Knows,
  lines: Lines = YAK_LINES(),
): Verdict {
  if (scene.timing === "dealer" && !knows.has("dealer-first")) return null;
  const found = matchesWith(cardsWith(scene, knows), knows, lines);
  if (found.length === 0) return null;
  if (!knows.has("best-of")) return found[0] ?? null;
  return found.reduce((best, y) => (y.value < best.value ? y : best));
}

/* ───────────────────────── 문제 ───────────────────────── */

export interface YakQuiz {
  concept: YakConcept;
  scene: YakScene;
  /** 보기(판정 결과) */
  options: readonly Verdict[];
}

/** 점수 글: 빼기는 글자 「−」로(배우기 약 단원과 같은 꼴) */
export const points = (n: number) => `${n < 0 ? `−${-n}` : n}점`;

/** 「약을 낼 수 없어요」 보기 글 */
export const NO_YAK = "약을 낼 수 없어요";

/** 보기 글: 약 이름과 점수, 낼 수 없으면 「약을 낼 수 없어요」 */
export const verdictText = (v: Verdict) =>
  v ? `${YAK_NAMES[v.kind]} ${points(v.value)}` : NO_YAK;

/** 판정: 그 앎으로 가린 약이 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const yakFits = (
  quiz: YakQuiz,
  option: Verdict,
  knows: Knows,
  lines?: Lines,
) => verdictText(verdictWith(quiz.scene, knows, lines)) === verdictText(option);

export function fittingOptions(
  quiz: YakQuiz,
  knows: Knows,
  lines?: Lines,
): number[] {
  return quiz.options.flatMap((o, i) =>
    yakFits(quiz, o, knows, lines) ? [i] : [],
  );
}

/** 정답 번호: 모든 개념을 아는 판정과 같은 보기가 꼭 하나여야 한다 */
export function yakAnswer(quiz: YakQuiz): number {
  const fit = fittingOptions(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(`정답이 하나가 아니다: ${quiz.concept} → ${fit}`);
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/** 장수 글(「여섯 장」) */
export const COUNT_WORDS = [
  "",
  "한",
  "두",
  "석",
  "넉",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
] as const;
export const cards = (n: number) => `${COUNT_WORDS[n]} 장`;

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이다(시험이 따로 센다).
 * 규칙(설명 쪽)
 * - size: 약이 되는 손패 장수 · start: 선이 아닌 사람이 처음 받는 장수 · count: 약 모양의 같은 달 장수(`of`: four·triple·pair)
 * - line: 10 부족(under)·60 이상(over)의 기준 값 · wrap: 이어지지 않는 마지막 달과 첫 달
 * - rule: 엔진 약 설명(`YAK_INFO`) 글 그대로 · runs: 엔진이 줄로 보는 여섯 달과 점수 모두
 * 풀이(문제 장면)
 * - groups: 손패의 달마다 장수 · months: 손패 달(모두 다를 때) · sum: 여섯 장 합(더하는 달 숫자와 함께)
 * - matches: 맞는 약 모두 · verdict: 엔진으로 약 내기를 해 본 결과(보기 글)
 */
export type YakFact =
  | { kind: "size"; shown: string }
  | { kind: "start"; shown: string }
  | { kind: "count"; of: "four" | "triple" | "pair"; shown: string }
  | { kind: "line"; of: "under" | "over"; shown: string }
  | { kind: "wrap"; shown: string }
  | { kind: "rule"; yak: YakKind; shown: string }
  | { kind: "runs"; shown: string }
  | { kind: "groups"; hand: readonly string[]; shown: string }
  | { kind: "months"; hand: readonly string[]; shown: string }
  | { kind: "sum"; hand: readonly string[]; terms: string; shown: string }
  | { kind: "matches"; hand: readonly string[]; shown: string }
  | { kind: "verdict"; scene: YakScene; shown: string };

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldYak(fact: YakFact): string {
  switch (fact.kind) {
    case "size":
    case "start":
    case "count":
    case "line":
    case "wrap":
      return `**${fact.shown}**`;
    case "rule": {
      // 엔진 글 「모양: 점수」를 「이름은 모양, 점수」로 펼친다(판 끝 점수 단원과 같은 꼴)
      const cut = fact.shown.lastIndexOf(": ");
      const score = fact.shown.slice(cut + 2);
      const range = /^(.*)\((.*)\)$/.exec(score);
      const told = range ? `**${range[1]}**, ${range[2]}` : `**${score}**`;
      return `${topic(`**${YAK_NAMES[fact.yak]}**`)} ${fact.shown.slice(0, cut)}, ${told}`;
    }
    case "runs":
      return fact.shown;
    case "groups":
    case "months":
      return fact.shown;
    case "sum":
      return `${fact.terms} = **${fact.shown}**`;
    case "matches":
      return fact.shown;
    case "verdict":
      return `**${fact.shown}**`;
  }
}

/** 달 목록 글(「3·4·5월」) */
export const monthList = (ids: readonly string[]) =>
  `${[...new Set(ids.map(monthOf))].sort((a, b) => a - b).join("·")}월`;

/** 실제 첫 판에서 선이 아닌 사람이 받는 손패 장수 */
export function startHandSize(): number {
  const { state } = createMatch(YAK_RULES, 1);
  const other = state.hands.find((_, s) => s !== state.dealer);
  if (!other) throw new Error("선이 아닌 자리가 없다");
  return other.length;
}

/** 근거 항목 만들기(값은 엔진으로 센다) */
export const yakFact = {
  size: (): YakFact => ({ kind: "size", shown: cards(yakSize()) }),
  start: (): YakFact => ({ kind: "start", shown: cards(startHandSize()) }),
  count: (of: "four" | "triple" | "pair"): YakFact => ({
    kind: "count",
    of,
    shown: cards(shapeCounts()[of]),
  }),
  line: (of: "under" | "over"): YakFact => ({
    kind: "line",
    of,
    shown: `${YAK_LINES()[of]}`,
  }),
  wrap: (): YakFact => {
    // 엔진이 줄로 보는 여섯 달 가운데 마지막 달과 첫 달이 함께 든 것이 없다
    const runs = straightRuns().map((r) => r.months);
    const months = [...new Set(HWATU_DECK.map((c) => c.month))].sort(
      (a, b) => a - b,
    );
    const first = months[0] as number;
    const last = months.at(-1) as number;
    if (
      runs.some((r) => r.includes(first as Month) && r.includes(last as Month))
    )
      throw new Error("엔진이 마지막 달과 첫 달을 잇는다");
    return { kind: "wrap", shown: `${last}월과 ${first}월` };
  },
  rule: (yak: YakKind): YakFact => {
    const info = YAK_INFO.find((y) => y.kind === yak);
    if (!info) throw new Error(`약 설명이 없다: ${yak}`);
    return { kind: "rule", yak, shown: info.text };
  },
  runs: (): YakFact => ({
    kind: "runs",
    shown: straightRuns()
      .map(
        ({ months, value }) =>
          `${months[0]}~${months.at(-1)}월 **${points(value)}**`,
      )
      .join(", "),
  }),
  groups: (hand: readonly string[]): YakFact => ({
    kind: "groups",
    hand,
    shown: [...monthCounts(hand)]
      .sort(([a], [b]) => a - b)
      .map(([m, n]) => `${m}월 ${cards(n)}`)
      .join(", "),
  }),
  months: (hand: readonly string[]): YakFact => ({
    kind: "months",
    hand,
    shown: monthList(hand),
  }),
  sum: (hand: readonly string[]): YakFact => ({
    kind: "sum",
    hand,
    terms: hand
      .map(monthOf)
      .sort((a, b) => a - b)
      .join(" + "),
    shown: `${handSum(hand)}`,
  }),
  matches: (hand: readonly string[]): YakFact => ({
    kind: "matches",
    hand,
    shown: matchesWith(hand, FULL)
      .map((y) => `**${verdictText(y)}**`)
      .join(", "),
  }),
  verdict: (scene: YakScene): YakFact => ({
    kind: "verdict",
    scene,
    shown: verdictText(engineVerdict(scene)),
  }),
};
