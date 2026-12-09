/*
 * 고스톱 「한 차례」 문제(docs/60-curriculum-gostop.md 4절 ④, G1·G2·G4의 빈 경우)의 판정과 글 속 숫자.
 *
 * - 문제 장면(`TurnScene`)은 내 차례 하나다: 바닥, 내가 낼 카드, 더미 맨 위(뒤집을 카드), 사람마다 먹은 패.
 *   0번 자리(나)가 낸다. 그림에 없는 카드(내 남은 손패, 상대 손패, 더미 나머지)는 장면이 판의 어디쯤인지(`left`·`before`)로
 *   장수를 정해 남은 카드로 채운다(`sceneDeal`). 그래서 장면은 늘 48장을 모두 쓰고, 시험이 실제 판에서 나올 수 있는지 본다.
 * - 문제마다 가르치는 개념(`TurnConcept`)을 적는다. 판정 `turnWith`는 「아는 개념 묶음」으로 이 차례에 일어나는 일을 센다.
 *   모든 개념을 알면 엔진 `step`과 같은 결과를 내고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`TurnFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import {
  createGostopScenario,
  dealSizes,
  type GameEvent,
  GOSTOP3_RULES,
  type GostopRules,
  type GostopState,
  goThreshold,
  MATGO_RULES,
  scoreCaptured,
  settlementFor,
  step,
} from "@game/gostop-engine";
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";

import { DEFAULT_GUKJIN } from "../settings";

/* ───────────────────────── 장면 ───────────────────────── */

export const ME = 0;

/** 내 차례 하나 */
export interface TurnScene {
  players: 2 | 3;
  /** 이 차례를 시작할 때 내 손패 장수(낼 카드 포함) */
  left: number;
  /** 이번 바퀴에 나보다 먼저 낸 사람 수(0이면 이번 바퀴를 내가 연다) */
  before?: number;
  floor: string[];
  /** 내가 낼 카드 */
  play: string;
  /** 더미 맨 위(이 차례에 뒤집을 카드) */
  flip: string;
  /** 자리마다 먹은 패 */
  captured: string[][];
  /** 바닥 석 장(뻑)을 싼 자리. 적지 않은 석 장은 처음 깔 때부터 있던 것(주인 없음) */
  owners?: Partial<Record<Month, number>>;
  /** 바닥 카드를 골라야 할 때 고를 카드(차례대로). 없으면 바닥에 먼저 놓인 카드 */
  choose?: string[];
  /** 내가 앞에서 고를 부른 횟수와 그때 점수 */
  myGo?: { count: number; score: number };
  /**
   * 그림에 없는 카드 가운데 손패·더미에 들어가고 남은 카드를 이 자리 먹은 패로 둔다(마지막 차례 장면처럼 먹은 패가 많을 때).
   * 그 자리 점수도 기준 아래여야 한다(시험이 본다)
   */
  rest?: number;
}

/** 자리 이름: 맞고는 나·상대, 셋이면 나·지우·하준 */
export function seatName(scene: TurnScene, seat: number): string {
  if (seat === ME) return "나";
  if (scene.players === 2) return "상대";
  return seat === 1 ? "지우" : "하준";
}

export const rulesOf = (scene: TurnScene): GostopRules => ({
  ...(scene.players === 2 ? MATGO_RULES : GOSTOP3_RULES),
  gukjin: DEFAULT_GUKJIN,
});

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 처음 나누는 장수: 손패·바닥·더미 */
export function dealOf(players: 2 | 3) {
  const size = dealSizes(players === 2 ? MATGO_RULES : GOSTOP3_RULES);
  return {
    hand: size.hand,
    floor: size.floor,
    deck: ALL_IDS.length - players * size.hand - size.floor,
  };
}

/** 이 차례를 시작할 때 사람마다 손패 장수와 더미 장수(판의 어디쯤인지로 센다) */
export function countsOf(
  scene: Pick<TurnScene, "players" | "left" | "before">,
): { hands: number[]; deck: number } {
  const n = scene.players;
  const before = scene.before ?? 0;
  const deal = dealOf(n);
  const done = (deal.hand - scene.left) * n + before;
  // 이번 바퀴에 나보다 먼저 낸 사람은 나보다 손패가 한 장 적다(자리 n−before … n−1)
  const hands = Array.from({ length: n }, (_, seat) =>
    seat !== ME && seat >= n - before ? scene.left - 1 : scene.left,
  );
  return { hands, deck: deal.deck - done };
}

/** 이 차례가 판의 마지막 차례인가(내가 마지막 손패를 내고, 남은 손패가 아무에게도 없다) */
export const isLastTurn = (scene: TurnScene) =>
  countsOf(scene).hands.every((h, seat) => h === (seat === ME ? 1 : 0));

/**
 * 그림에 없는 카드를 채운 판: 내 남은 손패, 다른 사람 손패, 더미 나머지.
 * 남은 카드를 돌아가며 나눠 한 손에 같은 달이 몰리지 않게 한다. `rest`가 있으면 나누고 남은 카드는 그 자리 먹은 패로 간다
 */
export function sceneDeal(scene: TurnScene): {
  hands: string[][];
  deck: string[];
  captured: string[][];
  /** 채우고 남거나 모자란 카드 수(실제 판이면 0) */
  extra: number;
} {
  const used = new Set([
    ...scene.floor,
    scene.play,
    scene.flip,
    ...scene.captured.flat(),
  ]);
  const unused = ALL_IDS.filter((id) => !used.has(id));
  const counts = countsOf(scene);
  const room = [
    ...counts.hands.map((h, seat) => (seat === ME ? h - 1 : h)),
    counts.deck - 1,
  ].map((r) => Math.max(0, r));
  const buckets: string[][] = room.map(() => []);
  let at = 0;
  const left: string[] = [];
  for (const id of unused) {
    let placed = false;
    for (let k = 0; k < buckets.length; k++) {
      const b = (at + k) % buckets.length;
      if ((buckets[b] as string[]).length < (room[b] ?? 0)) {
        (buckets[b] as string[]).push(id);
        at = b + 1;
        placed = true;
        break;
      }
    }
    if (!placed) left.push(id);
  }
  const captured = scene.captured.map((c) => [...c]);
  if (scene.rest !== undefined)
    captured[scene.rest] = [...(captured[scene.rest] ?? []), ...left];
  const missing = room.reduce(
    (n, r, i) => n + r - (buckets[i] as string[]).length,
    0,
  );
  const hands = counts.hands.map((_, seat) =>
    seat === ME
      ? [scene.play, ...(buckets[seat] as string[])]
      : (buckets[seat] as string[]),
  );
  return {
    hands,
    deck: [scene.flip, ...(buckets.at(-1) as string[])],
    captured,
    extra: (scene.rest === undefined ? left.length : 0) + missing,
  };
}

/** 사람마다 이 차례 앞 먹은 패 점수(기본 설정) */
export const scoreOf = (cards: readonly string[]) =>
  scoreCaptured(cards, DEFAULT_GUKJIN).total;

/** 엔진에 넣을 판 상태 */
export function sceneState(scene: TurnScene): GostopState {
  const rules = rulesOf(scene);
  const deal = sceneDeal(scene);
  const base = createGostopScenario({
    rules,
    hands: deal.hands,
    floor: scene.floor,
    deck: deal.deck,
    captured: deal.captured,
  });
  const n = scene.players;
  const goCount = Array.from({ length: n }, () => 0);
  const lastGoScore = Array.from({ length: n }, () => 0);
  const goOrder = Array.from({ length: n }, () => 0);
  if (scene.myGo) {
    goCount[ME] = scene.myGo.count;
    lastGoScore[ME] = scene.myGo.score;
    goOrder[ME] = 1;
  }
  return {
    ...base,
    stacks: base.stacks.map((s) => ({
      month: s.month,
      owner: scene.owners?.[s.month] ?? null,
    })),
    goCount,
    lastGoScore,
    goOrder,
  };
}

/* ───────────────────────── 엔진이 낸 결과 ───────────────────────── */

/** 차례가 끝난 뒤: 고·스톱을 묻는다 / 다음 사람 차례 / 묻지 않고 스톱 / 나가리 / (잘못 아는 셈) 점수가 높은 사람이 이긴다 */
export type After = "goStop" | "next" | "stop" | "nagari" | "higher";

export interface TurnOutcome {
  /** 이 차례에 바닥·더미에서 먹은 카드 수(받은 피는 빼고) */
  eat: number;
  /** 상대들에게서 받은 피 카드 수 */
  pi: number;
  /** 바닥 카드를 골라야 했다 */
  choose: boolean;
  after: After;
  /** 차례 뒤 내 먹은 패 점수 */
  score: number;
}

/** 엔진 `step`으로 이 차례를 둔다(고르기는 장면이 정한 카드, 없으면 먼저 놓인 카드) */
export function engineTurn(scene: TurnScene): {
  state: GostopState;
  events: GameEvent[];
  choose: boolean;
} {
  let state = sceneState(scene);
  const picks = [...(scene.choose ?? [])];
  const events: GameEvent[] = [];
  let choose = false;
  let r = step(state, ME, { type: "play", card: scene.play });
  for (;;) {
    if (!r.ok) throw new Error(r.error);
    events.push(...r.events);
    state = r.state;
    if (state.stage !== "chooseHand" && state.stage !== "chooseFlip") break;
    choose = true;
    const card = picks.shift() ?? (state.pending?.options[0] as string);
    r = step(state, ME, { type: "choose", card });
  }
  return { state, events, choose };
}

export function engineOutcome(scene: TurnScene): TurnOutcome {
  const { state, events, choose } = engineTurn(scene);
  const eat = events.reduce(
    (n, e) => n + (e.type === "captured" && e.seat === ME ? e.cards.length : 0),
    0,
  );
  const pi = events.filter((e) => e.type === "stolen" && e.to === ME).length;
  const ended = events.find((e) => e.type === "roundEnded");
  const after: After =
    state.stage === "goStop"
      ? "goStop"
      : ended?.type === "roundEnded"
        ? ended.settlement.kind === "nagari"
          ? "nagari"
          : "stop"
        : "next";
  return {
    eat,
    pi,
    choose,
    after,
    score: scoreOf(state.captured[ME] ?? []),
  };
}

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 한 차례(G1)
 * - choose-two: 바닥에 같은 달이 둘이면 하나를 골라 먹는다(모르면: 묻지 않고 먼저 놓인 카드를 먹는다)
 * - same-value: 바닥의 같은 달 둘이 값이 같은 피면 고르지 않고 먹는다(모르면: 늘 고른다)
 * - match-three: 바닥에 같은 달이 셋이면 넷째 카드로 넉 장을 다 먹는다(모르면: 하나만 골라 먹는다)
 * - unowned-stack: 처음 깔린 석 장을 먹으면 피를 받지 않는다(모르면: 남의 뻑처럼 받는다)
 * 뻑·쪽·따닥·싹쓸이(G2)
 * - ppeok: 낸 카드로 하나를 먹으려는데 뒤집은 카드도 같은 달이면 석 장이 바닥에 남는다(모르면: 낸 카드로 먹고 뒤집은 카드는 바닥에)
 * - jjok: 바닥에 놓은 카드를 뒤집은 카드가 먹으면 피를 받는다(모르면: 보통 먹기로 본다)
 * - ttadak: 바닥 둘에 셋째를 내고 넷째가 뒤집히면 넉 장을 먹고 피를 받는다(모르면: 보통 먹기 둘로 본다)
 * - stack: 남이 싼 뻑을 넷째 카드로 먹으면 피를 받는다(모르면: 받지 않는다)
 * - self-stack: 내가 싼 뻑을 내가 먹으면(자뻑) 두 배로 받는다(모르면: 남의 뻑과 같이 받는다)
 * - sweep: 차례 끝에 바닥이 비면 피를 받는다(모르면: 받지 않는다)
 * - sweep-last: 판 마지막 차례에 쓸면 받지 않는다(모르면: 받는다)
 * - steal-sum: 피를 받는 일이 한 차례에 겹치면 모두 더한다(모르면: 가장 큰 하나만)
 * - ssang-give: 보통 피가 없으면 쌍피를 준다(모르면: 보통 피만 준다)
 * - no-pi: 피가 하나도 없는 사람은 주지 않는다(모르면: 그래도 받는다고 센다)
 * - each-opponent: 셋이 하면 두 상대에게서 따로 받는다(모르면: 한 사람에게서만)
 * 고·스톱을 묻는 때(G4)
 * - threshold-matgo: 맞고는 7점부터 묻는다(모르면: 셋이서 기준으로 센다)
 * - threshold-three: 셋이서는 3점부터 묻는다(모르면: 맞고 기준으로 센다)
 * - go-higher: 고를 부른 뒤에는 그때 점수보다 올라야 다시 묻는다(모르면: 기준만 넘으면 묻는다)
 * - last-turn-stop: 판 마지막 차례에 점수가 나면 묻지 않고 스톱이다(모르면: 고·스톱을 묻는다)
 * - nagari-end: 마지막 차례까지 아무도 스톱하지 못하면 나가리다(모르면: 점수가 높은 사람이 이긴다)
 */
export type TurnConcept =
  | "choose-two"
  | "same-value"
  | "match-three"
  | "unowned-stack"
  | "ppeok"
  | "jjok"
  | "ttadak"
  | "stack"
  | "self-stack"
  | "sweep"
  | "sweep-last"
  | "steal-sum"
  | "ssang-give"
  | "no-pi"
  | "each-opponent"
  | "threshold-matgo"
  | "threshold-three"
  | "go-higher"
  | "last-turn-stop"
  | "nagari-end";

export const TURN_CONCEPTS: readonly TurnConcept[] = [
  "choose-two",
  "same-value",
  "match-three",
  "unowned-stack",
  "ppeok",
  "jjok",
  "ttadak",
  "stack",
  "self-stack",
  "sweep",
  "sweep-last",
  "steal-sum",
  "ssang-give",
  "no-pi",
  "each-opponent",
  "threshold-matgo",
  "threshold-three",
  "go-higher",
  "last-turn-stop",
  "nagari-end",
];

export type Knows = ReadonlySet<TurnConcept>;
export const FULL: Knows = new Set(TURN_CONCEPTS);
export const knowingWithout = (...missing: TurnConcept[]): Knows =>
  new Set(TURN_CONCEPTS.filter((c) => !missing.includes(c)));

/** 값이 같은 두 카드(보통 피 둘). 엔진과 같은 기준: 종류·피 값·띠·특별 카드·새 */
export function sameValue(a: string, b: string): boolean {
  const x = cardOf(a);
  const y = cardOf(b);
  return (
    x.kind === y.kind &&
    x.piValue === y.piValue &&
    x.ribbon === y.ribbon &&
    x.special === y.special &&
    x.bird === y.bird
  );
}

const piValue = (id: string) => {
  const c = cardOf(id);
  return c.kind === "pi" ? (c.piValue ?? 1) : 0;
};

/** 아는 셈으로 센 이 차례의 결과 */
export function turnWith(scene: TurnScene, knows: Knows): TurnOutcome {
  const k = (c: TurnConcept) => knows.has(c);
  const deal = sceneDeal(scene);
  const floor = [...scene.floor];
  const picks = [...(scene.choose ?? [])];
  const captures: string[] = [];
  const steals: number[] = [];
  let choose = false;
  const ofMonth = (m: Month) => floor.filter((id) => monthOf(id) === m);
  const take = (ids: readonly string[]) => {
    for (const id of ids) floor.splice(floor.indexOf(id), 1);
  };
  const stackSteal = (m: Month) => {
    const owner = scene.owners?.[m] ?? null;
    const plain = k("stack") ? 1 : 0;
    if (owner === null) return k("unowned-stack") ? 0 : plain;
    if (owner === ME) return k("self-stack") ? 2 * plain : plain;
    return plain;
  };
  /** 같은 달 둘 가운데 먹을 카드 */
  const pickOf = (a: string, b: string) => {
    if (sameValue(a, b)) {
      if (!k("same-value")) choose = true;
      return a;
    }
    if (!k("choose-two")) return a;
    choose = true;
    return picks.shift() ?? a;
  };
  /** 같은 달 석 장: 넉 장을 다 먹는다(모르면 하나만 먹는다) */
  const takeThree = (m: Month, three: string[]): string[] => {
    if (!k("match-three")) {
      take([three[0] as string]);
      return [three[0] as string];
    }
    take(three);
    const s = stackSteal(m);
    if (s > 0) steals.push(s);
    return three;
  };

  // 낸 카드
  const m = monthOf(scene.play);
  let handPair: string[] = [];
  let matched = 0;
  const onFloor = ofMonth(m);
  if (onFloor.length === 0) floor.push(scene.play);
  else if (onFloor.length === 1) {
    take(onFloor);
    handPair = [scene.play, ...onFloor];
    matched = 1;
  } else if (onFloor.length === 2) {
    const c = pickOf(onFloor[0] as string, onFloor[1] as string);
    take([c]);
    handPair = [scene.play, c];
    matched = 2;
  } else {
    const got = takeThree(m, onFloor);
    handPair = [scene.play, ...got];
    matched = got.length;
  }

  // 뒤집은 카드
  const f = scene.flip;
  const fm = monthOf(f);
  const special =
    fm === m &&
    (matched === 0 ? k("jjok") : matched === 1 ? k("ppeok") : k("ttadak"));
  if (special && matched === 0) {
    take([scene.play]);
    captures.push(scene.play, f);
    steals.push(1);
  } else if (special && matched === 1) {
    floor.push(...handPair, f);
    handPair = [];
  } else if (special) {
    const rest = ofMonth(m);
    take(rest);
    captures.push(...handPair, ...rest, f);
    handPair = [];
    steals.push(1);
  } else {
    const fl = ofMonth(fm);
    if (fl.length === 0) floor.push(f);
    else if (fl.length === 1) {
      take(fl);
      captures.push(f, ...fl);
    } else if (fl.length === 2) {
      const c = pickOf(fl[0] as string, fl[1] as string);
      take([c]);
      captures.push(f, c);
    } else captures.push(f, ...takeThree(fm, fl));
  }

  // 차례 마무리
  captures.push(...handPair);
  const last = isLastTurn(scene);
  if (
    floor.length === 0 &&
    captures.length > 0 &&
    k("sweep") &&
    !(last && k("sweep-last"))
  )
    steals.push(1);
  const each = k("steal-sum")
    ? steals.reduce((a, b) => a + b, 0)
    : Math.max(0, ...steals);
  const opponents = Array.from({ length: scene.players }, (_, i) => i).filter(
    (i) => i !== ME && (k("each-opponent") || i === 1),
  );
  const received: string[] = [];
  let pi = 0;
  for (const o of opponents) {
    const theirs = [...(deal.captured[o] ?? [])];
    for (let n = 0; n < each; n++) {
      const plain = theirs.find((id) => piValue(id) === 1);
      const ssang = theirs.find((id) => piValue(id) === 2);
      const card = plain ?? (k("ssang-give") ? ssang : undefined);
      if (card !== undefined) {
        theirs.splice(theirs.indexOf(card), 1);
        received.push(card);
        pi++;
      } else if (!k("no-pi")) pi++;
      else break;
    }
  }

  const score = scoreOf([
    ...(deal.captured[ME] ?? []),
    ...captures,
    ...received,
  ]);
  const other = scene.players === 2 ? GOSTOP3_RULES : MATGO_RULES;
  const knowsThreshold =
    scene.players === 2 ? k("threshold-matgo") : k("threshold-three");
  const threshold = goThreshold(knowsThreshold ? rulesOf(scene) : other);
  const asked =
    score >= threshold && (!k("go-higher") || score > (scene.myGo?.score ?? 0));
  const after: After = asked
    ? last && k("last-turn-stop")
      ? "stop"
      : "goStop"
    : last
      ? k("nagari-end")
        ? "nagari"
        : "higher"
      : "next";
  return { eat: captures.length, pi, choose, after, score };
}

/* ───────────────────────── 문제 ───────────────────────── */

/** 묻는 것: 먹는 카드 수 · 받는 피 수 · 고르는지 · 차례 뒤 */
export type Asked = "eat" | "pi" | "choose" | "after";

export const AFTER_TEXT: Record<After, string> = {
  goStop: "고·스톱을 물어요",
  next: "다음 사람 차례예요",
  stop: "묻지 않고 스톱해 이겨요",
  nagari: "나가리로 끝나요",
  higher: "점수가 높은 사람이 이겨요",
};
export const CHOOSE_TEXT = {
  yes: "바닥 카드를 골라요",
  no: "고르지 않고 먹어요",
} as const;

/** 결과를 보기 글로 */
export function optionOf(asked: Asked, o: TurnOutcome): string {
  switch (asked) {
    case "eat":
      return `${o.eat}장`;
    case "pi":
      return `${o.pi}장`;
    case "choose":
      return o.choose ? CHOOSE_TEXT.yes : CHOOSE_TEXT.no;
    case "after":
      return AFTER_TEXT[o.after];
  }
}

export interface TurnQuiz {
  concept: TurnConcept;
  scene: TurnScene;
  asked: Asked;
  options: readonly string[];
}

/** 판정: 그 앎으로 센 결과가 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const turnFits = (q: TurnQuiz, option: string, knows: Knows) =>
  optionOf(q.asked, turnWith(q.scene, knows)) === option;

export function fittingOptions(q: TurnQuiz, knows: Knows): number[] {
  return q.options.flatMap((o, i) => (turnFits(q, o, knows) ? [i] : []));
}

/** 정답 번호: 모든 개념을 아는 셈과 같은 보기가 꼭 하나여야 한다 */
export function turnAnswer(q: TurnQuiz): number {
  const fit = fittingOptions(q, FULL);
  if (fit.length !== 1)
    throw new Error(`정답이 하나가 아니다: ${q.concept} ${q.options} → ${fit}`);
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 규칙 글의 숫자. 값은 엔진·카드 자료로 센다
 * - deal: 인원마다 처음 나누는 손패·바닥·더미 장수
 * - perMonth: 한 달 카드 장수 · stackSize: 뻑으로 바닥에 남는 장수 · eatAll: 바닥 석 장을 넷째로 먹을 때 먹는 장수
 * - steal: 경우마다 상대 한 사람에게서 받는 피 장수(엔진 장면으로 센다)
 * - threshold: 인원마다 고·스톱을 묻는 점수
 */
export type StealWhat = "jjok" | "ttadak" | "stack" | "selfStack" | "sweep";
export type RuleFact =
  | {
      kind: "deal";
      players: 2 | 3;
      part: "hand" | "floor" | "deck";
      shown: string;
    }
  | { kind: "perMonth"; shown: string }
  | { kind: "stackSize"; shown: string }
  | { kind: "eatAll"; shown: string }
  | { kind: "steal"; what: StealWhat; shown: string }
  | { kind: "threshold"; players: 2 | 3; shown: string }
  | { kind: "nagari"; run: number; shown: string };

/**
 * 문제 글의 숫자. 값은 장면을 엔진으로 둬서 센다
 * - eat: 이 차례에 먹은 카드 수 · pi: 받은 피 수 · score: 차례 뒤 내 점수
 * - month: 장면 속 카드의 달 · goScore: 내가 고를 부를 때 점수
 */
export type QuizFact =
  | { kind: "eat"; scene: TurnScene; shown: string }
  | { kind: "pi"; scene: TurnScene; shown: string }
  | { kind: "score"; scene: TurnScene; shown: string }
  | { kind: "month"; card: string; shown: string }
  | { kind: "goScore"; scene: TurnScene; shown: string };

export type TurnFact = RuleFact | QuizFact;

/** 근거 항목을 글에 넣는 꼴: 값을 굵게 */
export const toldTurn = (fact: TurnFact) => `**${fact.shown}**`;

/** 규칙 숫자를 엔진에 물어볼 맞고 장면(두 번째 바퀴, 상대 먹은 패에 보통 피가 넉넉하다) */
function probe(patch: Partial<TurnScene>): TurnOutcome {
  return engineOutcome({
    players: 2,
    left: 9,
    floor: [],
    play: "01g",
    flip: "02a",
    captured: [[], ["04p", "04q", "05p", "05q"]],
    ...patch,
  });
}

/** 경우마다 받는 피(상대 한 사람에게서): 엔진 장면을 둬서 센다 */
function stealOf(what: StealWhat): number {
  switch (what) {
    case "jjok":
      // 짝 없는 카드를 내고 같은 달이 뒤집힌다(바닥에 다른 카드가 남아 싹쓸이가 아니다)
      return probe({ floor: ["06p", "07p"], play: "01g", flip: "01p" }).pi;
    case "ttadak":
      return probe({ floor: ["01p", "01q", "07p"], play: "01g", flip: "01r" })
        .pi;
    case "stack":
      return probe({
        floor: ["01p", "01q", "01r", "07p"],
        play: "01g",
        flip: "02a",
        owners: { 1: 1 },
      }).pi;
    case "selfStack":
      return probe({
        floor: ["01p", "01q", "01r", "07p"],
        play: "01g",
        flip: "02a",
        owners: { 1: ME },
      }).pi;
    case "sweep":
      return probe({ floor: ["01p", "02p"], play: "01g", flip: "02a" }).pi;
  }
}

const perMonthCount = () => ALL_IDS.length / 12;

export const ruleFact = {
  deal: (players: 2 | 3, part: "hand" | "floor" | "deck"): RuleFact => ({
    kind: "deal",
    players,
    part,
    shown: `${dealOf(players)[part]}장`,
  }),
  perMonth: (): RuleFact => ({
    kind: "perMonth",
    shown: `${perMonthCount()}장`,
  }),
  /** 뻑: 낸 카드·바닥 카드·뒤집은 카드가 바닥에 남는다 */
  stackSize: (): RuleFact => {
    const { state } = engineTurn({
      players: 2,
      left: 9,
      floor: ["01p", "07p"],
      play: "01g",
      flip: "01q",
      captured: [[], []],
    });
    return {
      kind: "stackSize",
      shown: `${state.floor.filter((id) => monthOf(id) === 1).length}장`,
    };
  },
  eatAll: (): RuleFact => ({
    kind: "eatAll",
    shown: `${probe({ floor: ["01p", "01q", "01r", "07p"], play: "01g", flip: "02a" }).eat}장`,
  }),
  steal: (what: StealWhat): RuleFact => ({
    kind: "steal",
    what,
    shown: `${stealOf(what)}장`,
  }),
  threshold: (players: 2 | 3): RuleFact => ({
    kind: "threshold",
    players,
    shown: `${goThreshold(players === 2 ? MATGO_RULES : GOSTOP3_RULES)}점`,
  }),
  /** 나가리가 `run`판 이어진 뒤 판의 정산 배수 */
  nagari: (run: number): RuleFact => ({
    kind: "nagari",
    run,
    shown: `${settlementFor({ ...sceneState(PROBE_STOP), nagari: run }, ME).nagariDouble}배`,
  }),
};

/** 나가리 배수를 물어볼 판 끝 장면: 내가 광 넉 장으로 스톱했다 */
const PROBE_STOP: TurnScene = {
  players: 2,
  left: 9,
  floor: [],
  play: "05p",
  flip: "06p",
  captured: [["01g", "03g", "08g", "11g"], ["04p"]],
};

export const quizFact = {
  eat: (scene: TurnScene): QuizFact => ({
    kind: "eat",
    scene,
    shown: `${engineOutcome(scene).eat}장`,
  }),
  pi: (scene: TurnScene): QuizFact => ({
    kind: "pi",
    scene,
    shown: `${engineOutcome(scene).pi}장`,
  }),
  score: (scene: TurnScene): QuizFact => ({
    kind: "score",
    scene,
    shown: `${engineOutcome(scene).score}점`,
  }),
  month: (card: string): QuizFact => ({
    kind: "month",
    card,
    shown: `${monthOf(card)}월`,
  }),
  goScore: (scene: TurnScene): QuizFact => ({
    kind: "goScore",
    scene,
    shown: `${sceneState(scene).lastGoScore[ME] ?? 0}점`,
  }),
};
