/*
 * 민화투 「나누기와 뒤집기의 여러 경우」 문제(docs/60-curriculum-minhwatu.md 4절 ④, M1의 빈 경우)의 판정과 글 속 숫자.
 *
 * 문제는 넷 꼴이다.
 * - 뒤집기(`FlipQuiz`): 내 차례 하나(바닥·낼 카드·더미 맨 위). 그림에 없는 카드(내 남은 손패, 남의 손패, 더미 나머지)는
 *   장면이 판의 어디쯤인지(`left`·`before`)로 장수를 정해 남은 카드로 채운다(`sceneDeal`). 그래서 장면은 늘 48장을 모두 쓰고,
 *   시험이 실제 판에서 나올 수 있는지 본다. 정답은 그 판을 엔진 `step`으로 둬서 센다.
 * - 나누기(`DealQuiz`): 인원마다 처음 나누는 장수. 엔진 `DEAL_SIZES`로 센다.
 * - 다시 섞기(`RedealQuiz`): 처음 깐 바닥. 엔진이 다시 섞는지는 엔진 판정 `floorHasFour`로 본다.
 * - 선(`DealerQuiz`): 판이 끝난 장면(사람마다 먹은 패)과 앞 판 선. 엔진으로 판을 끝내고 다음 판을 열어 선을 읽는다.
 * 문제마다 가르치는 개념(`TurnConcept`)을 적는다. 판정 `outcomeWith`는 「아는 개념 묶음」으로 답을 센다.
 * 모든 개념을 알면 엔진과 같은 값을 내고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * 글 속 숫자는 손으로 적지 않는다. 근거 항목(`TurnFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 */
import { cardOf, HWATU_DECK, type Month, monthOf } from "@game/hwatu";
import {
  createMinhwatuScenario,
  DEAL_SIZES,
  floorHasFour,
  type GameEvent,
  type MinhwatuRules,
  type MinhwatuState,
  type PlayerCount,
  STANDARD_RULES,
  step,
} from "@game/minhwatu-engine";

// 판 점수 글은 판 점수 단원과 같은 꼴(+20점, −15점, 0점)
import { signed } from "./settle-quiz";

/* ───────────────────────── 장면 ───────────────────────── */

export const ME = 0;
const NAMES = ["나", "지우", "하준", "서연"] as const;
/** 자리 이름: 둘이면 나·상대, 셋·넷이면 나·지우·하준·서연(자리 차례) */
export function seatName(players: PlayerCount, seat: number): string {
  if (seat === ME) return "나";
  if (players === 2) return "상대";
  return NAMES[seat] ?? `${seat}번`;
}

export const PLAYERS_LABEL: Record<PlayerCount, string> = {
  2: "둘이서",
  3: "셋이서",
  4: "넷이서",
};

/** 이 단원이 쓰는 규칙: 인원은 문제대로, 나머지는 사이트 기본 규칙(옵션 화면 처음 값) */
export const rulesFor = (players: PlayerCount): MinhwatuRules => ({
  ...STANDARD_RULES,
  players,
  rounds: 1,
});

const ALL_IDS = HWATU_DECK.map((c) => c.id);

/** 처음 나누는 장수: 손패·바닥·더미(엔진 `DEAL_SIZES`) */
export function dealOf(players: PlayerCount) {
  const size = DEAL_SIZES[players];
  return {
    hand: size.hand,
    floor: size.floor,
    deck: ALL_IDS.length - players * size.hand - size.floor,
  };
}

/** 내 차례 하나(뒤집기 문제) */
export interface FlipScene {
  players: PlayerCount;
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
  /** 바닥 카드를 골라야 할 때 고를 카드(차례대로). 없으면 바닥에 먼저 놓인 카드 */
  choose?: string[];
}

/** 이 차례를 시작할 때 지난 차례 수, 사람마다 손패 장수와 더미 장수 */
export function countsOf(
  scene: Pick<FlipScene, "players" | "left" | "before">,
) {
  const n = scene.players;
  const before = scene.before ?? 0;
  const deal = dealOf(n);
  const done = (deal.hand - scene.left) * n + before;
  // 이번 바퀴에 나보다 먼저 낸 사람은 나보다 손패가 한 장 적다(자리 n−before … n−1)
  const hands = Array.from({ length: n }, (_, seat) =>
    seat !== ME && seat >= n - before ? scene.left - 1 : scene.left,
  );
  return { done, hands, deck: deal.deck - done };
}

/**
 * 그림에 없는 카드를 채운 판: 내 남은 손패, 다른 사람 손패, 더미 나머지.
 * 남은 카드를 돌아가며 나눠 한 손에 같은 달이 몰리지 않게 한다
 */
export function sceneDeal(scene: FlipScene): {
  hands: string[][];
  deck: string[];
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
  let left = 0;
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
    if (!placed) left++;
  }
  const missing = room.reduce(
    (n, r, i) => n + r - (buckets[i] as string[]).length,
    0,
  );
  return {
    hands: counts.hands.map((_, seat) =>
      seat === ME
        ? [scene.play, ...(buckets[seat] as string[])]
        : (buckets[seat] as string[]),
    ),
    deck: [scene.flip, ...(buckets.at(-1) as string[])],
    extra: left + missing,
  };
}

/** 엔진에 넣을 판 상태 */
export function sceneState(scene: FlipScene): MinhwatuState {
  const deal = sceneDeal(scene);
  return createMinhwatuScenario({
    rules: rulesFor(scene.players),
    hands: deal.hands,
    floor: scene.floor,
    deck: deal.deck,
    captured: scene.captured,
  });
}

/** 엔진 `step`으로 이 차례를 둔다(고르기는 장면이 정한 카드, 없으면 먼저 놓인 카드) */
export function engineTurn(scene: FlipScene): {
  state: MinhwatuState;
  events: GameEvent[];
} {
  const picks = [...(scene.choose ?? [])];
  const first = sceneState(scene);
  const same = scene.floor.filter((id) => monthOf(id) === monthOf(scene.play));
  const target = same.length === 2 ? (picks.shift() ?? same[0]) : undefined;
  let r = step(first, ME, {
    type: "play",
    card: scene.play,
    ...(target ? { target } : {}),
  });
  const events: GameEvent[] = [];
  for (;;) {
    if (!r.ok) throw new Error(r.error);
    events.push(...r.events);
    if (r.state.phase !== "pick" || r.state.turn !== ME) break;
    const options = r.state.pending?.options ?? [];
    r = step(r.state, ME, {
      type: "pick",
      target: picks.shift() ?? (options[0] as string),
    });
  }
  return { state: r.state, events };
}

/** 엔진이 둔 이 차례: 내가 먹은 카드 수와 차례 뒤 바닥 장수 */
export function engineFlip(scene: FlipScene): { eat: number; floor: number } {
  const { state, events } = engineTurn(scene);
  const eat = events.reduce(
    (n, e) =>
      n +
      ((e.type === "played" || e.type === "flipped" || e.type === "picked") &&
      e.seat === ME
        ? e.took.length
        : 0),
    0,
  );
  return { eat, floor: state.floor.length };
}

/** 판이 끝난 장면(선 문제): 자리마다 먹은 패. 판이 끝나면 바닥이 비어 48장이 모두 누군가의 먹은 패다 */
export interface EndScene {
  players: PlayerCount;
  captured: string[][];
}

/**
 * 달마다 넉 장(카드 자료 차례)을 누구에게 줄지 적은 글로 판 끝 장면을 만든다.
 * `months`는 열두 달, 한 달에 자리 번호 넉 글자. 예: 「0011」은 그 달 첫 두 장이 나, 뒤 두 장이 1번 자리
 */
export function endSceneOf(players: PlayerCount, months: string[]): EndScene {
  if (months.length !== 12) throw new Error("열두 달을 다 적어야 한다");
  const captured: string[][] = Array.from({ length: players }, () => []);
  months.forEach((spec, i) => {
    const ids = HWATU_DECK.filter((c) => c.month === i + 1).map((c) => c.id);
    if (spec.length !== 4) throw new Error(`${i + 1}월은 넉 장이다: ${spec}`);
    [...spec].forEach((ch, k) => {
      const pile = captured[Number(ch)];
      if (!pile) throw new Error(`없는 자리 ${ch}`);
      pile.push(ids[k] as string);
    });
  });
  return { players, captured };
}

/** 앞 판 선이 `dealer`일 때 판의 마지막 차례를 두는 자리(선 바로 앞 자리) */
export const lastSeatOf = (players: PlayerCount, dealer: number) =>
  (dealer + players - 1) % players;

/**
 * 엔진으로 판을 끝내고 다음 판을 연다: 판을 끝내는 마지막 차례 바로 앞(마지막 자리 손패 한 장, 바닥에 그 달 나머지)을
 * 엔진 장면 함수로 만들고 그 패를 `step`에 넣는다. 둘째 판까지 하는 규칙으로 두고, 모두 「다음 판」을 누르면 엔진이 연 판의 선을 읽는다
 */
export function engineRound(
  scene: EndScene,
  dealer: number,
): { totals: number[]; next: number } {
  const n = scene.players;
  const last = lastSeatOf(n, dealer);
  const mine = scene.captured[last] ?? [];
  let same: string[] = [];
  for (let month = 1; month <= 12 && same.length === 0; month++) {
    const s = mine.filter((id) => cardOf(id).month === month);
    if (s.length === 2 || s.length === 4) same = s;
  }
  const [card, ...floor] = same as [string, ...string[]];
  if (!card) throw new Error("마지막 자리 먹은 패에 같은 달 둘이나 넷이 없다");
  const base = createMinhwatuScenario({
    rules: rulesFor(n),
    hands: Array.from({ length: n }, (_, seat) =>
      seat === last ? [card] : [],
    ),
    floor,
    deck: [],
    captured: scene.captured.map((c, seat) =>
      seat === last ? c.filter((id) => !same.includes(id)) : [...c],
    ),
  });
  let state: MinhwatuState = {
    ...base,
    rules: { ...base.rules, rounds: 2 },
    dealer,
    turn: last,
  };
  const r = step(state, last, { type: "play", card });
  if (!r.ok) throw new Error(`엔진이 마지막 패를 받지 않았다: ${r.error}`);
  if (!r.state.result) throw new Error("마지막 패를 냈는데 판이 끝나지 않았다");
  const totals = r.state.result.scores.map((s) => s.total);
  state = r.state;
  let next = -1;
  for (let seat = 0; seat < n; seat++) {
    const c = step(state, seat, { type: "continue" });
    if (!c.ok) throw new Error(c.error);
    state = c.state;
    for (const e of c.events) if (e.type === "roundStarted") next = e.dealer;
  }
  return { totals, next };
}

/* ───────────────────────── 문제 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 뒤집기(뒤집은 카드가 방금 낸 카드와 같은 달)
 * - flip-onto: 낸 카드가 바닥에 놓였으면 뒤집은 카드가 그 카드를 먹는다(모르면: 뒤집은 카드도 바닥에 놓는다)
 * - flip-pair: 낸 카드가 바닥 하나를 먹었으면 그 달이 바닥에 없어 뒤집은 카드는 바닥에 놓인다
 *   (모르면: 뒤집은 카드도 방금 먹은 그 달 카드와 함께 먹는다)
 * - flip-choose: 낸 카드가 바닥 둘 가운데 하나를 골라 먹었으면 뒤집은 카드가 남은 하나를 먹는다
 *   (모르면: 그 달은 이미 먹었다고 보고 뒤집은 카드를 바닥에 놓는다)
 * 나누기
 * - deal: 인원마다 나누는 장수가 다르다(둘이서 손패 열·바닥 여덟, 넷이서 손패 다섯·바닥 여덟)(모르면: 셋이서와 같은 장수로 센다)
 * - redeal: 처음 깐 바닥에 같은 달 넉 장이 깔리면 다시 섞어 나눈다(모르면: 어느 바닥이든 그대로 시작한다)
 * 선
 * - dealer: 다음 판 선은 앞 판 1등, 1등이 여럿이면 앞 판 선부터 자리 차례로 보아 먼저 오는 1등(모르면: 앞 판 선이 그대로 선이다).
 *   「1등이 여럿일 때」를 따로 개념으로 두지 않는다. 그 개념만 모르는 셈이 동점 문제를 맞히려면 「1등」만 모르는 셈도 맞혀야 하는데
 *   (같은 단원 다른 개념만 모르면 정답), 그러면 둘 다 모르는 셈(앞 판 선 그대로)도 늘 맞힌다. 대신 동점 문제는 앞 판 선이 1등이
 *   아니고, 「1등 가운데 자리 번호가 앞인 사람」으로 고르면 틀리는 장면만 쓴다(`dealerByNumber`, 시험이 본다)
 */
export type TurnConcept =
  | "flip-onto"
  | "flip-pair"
  | "flip-choose"
  | "deal"
  | "redeal"
  | "dealer";

export const TURN_CONCEPTS: readonly TurnConcept[] = [
  "flip-onto",
  "flip-pair",
  "flip-choose",
  "deal",
  "redeal",
  "dealer",
];

export type Knows = ReadonlySet<TurnConcept>;
export const FULL: Knows = new Set(TURN_CONCEPTS);
export const knowingWithout = (...missing: TurnConcept[]): Knows =>
  new Set(TURN_CONCEPTS.filter((c) => !missing.includes(c)));

export type FlipAsk = "eat" | "floor";
export type DealPart = "hand" | "floor" | "deck";

export type TurnQuiz =
  | {
      kind: "flip";
      concept: TurnConcept;
      scene: FlipScene;
      asked: FlipAsk;
      options: readonly string[];
    }
  | {
      kind: "deal";
      concept: TurnConcept;
      players: PlayerCount;
      part: DealPart;
      options: readonly string[];
    }
  | {
      kind: "redeal";
      concept: TurnConcept;
      players: PlayerCount;
      /** 처음 깐 바닥 후보(가·나·다…). 같은 달 넉 장인 바닥은 많아야 하나 */
      floors: string[][];
      options: readonly string[];
    }
  | {
      kind: "dealer";
      concept: TurnConcept;
      scene: EndScene;
      dealer: number;
      options: readonly string[];
    };

/** 기록(edge-problems.json)에 남기는 꼴: 판 끝 장면은 달마다 글(`endSceneOf` 입력)로 */
export type TurnRecord =
  | Extract<TurnQuiz, { kind: "flip" | "deal" | "redeal" }>
  | {
      kind: "dealer";
      concept: TurnConcept;
      players: PlayerCount;
      months: string[];
      dealer: number;
      options: string[];
    };

export const turnQuizOf = (r: TurnRecord): TurnQuiz =>
  r.kind === "dealer"
    ? {
        kind: "dealer",
        concept: r.concept,
        scene: endSceneOf(r.players, r.months),
        dealer: r.dealer,
        options: r.options,
      }
    : r;

/** 다시 섞기 문제: 바닥 후보 글자와, 어느 바닥도 다시 섞지 않는다는 보기 */
export const FLOOR_TAGS = ["가", "나", "다"] as const;
export const REDEAL_NONE = "모두 그대로 시작해요";

/** 그 앎으로 센 뒤집기 차례: 먹은 카드 수와 차례 뒤 바닥 장수 */
export function flipWith(
  scene: FlipScene,
  knows: Knows,
): { eat: number; floor: number } {
  const k = (c: TurnConcept) => knows.has(c);
  const floor = [...scene.floor];
  const picks = [...(scene.choose ?? [])];
  let eat = 0;
  const ofMonth = (m: Month) => floor.filter((id) => monthOf(id) === m);
  const take = (ids: readonly string[]) => {
    for (const id of ids) floor.splice(floor.indexOf(id), 1);
  };
  /** 바닥에 맞춘다(엔진 `matchOnFloor`와 같은 꼴): 맞출 때 바닥에 있던 같은 달 장수 */
  const match = (card: string): number => {
    const same = ofMonth(monthOf(card));
    if (same.length === 0) {
      floor.push(card);
      return 0;
    }
    const got =
      same.length === 2 ? [picks.shift() ?? (same[0] as string)] : same;
    take(got);
    eat += 1 + got.length;
    return same.length;
  };
  const m = monthOf(scene.play);
  const matched = match(scene.play);
  if (monthOf(scene.flip) !== m) {
    match(scene.flip);
    return { eat, floor: floor.length };
  }
  if (matched === 0) {
    // 낸 카드가 바닥에 놓였다
    if (k("flip-onto")) match(scene.flip);
    else floor.push(scene.flip);
  } else if (matched === 1) {
    // 낸 카드가 바닥 하나를 먹었다: 그 달이 바닥에 없다
    if (k("flip-pair")) match(scene.flip);
    else eat += 1;
  } else if (matched === 2) {
    // 낸 카드가 바닥 둘 가운데 하나를 골라 먹었다: 바닥에 그 달 하나가 남았다
    if (k("flip-choose")) match(scene.flip);
    else floor.push(scene.flip);
  } else throw new Error("바닥 석 장을 다 먹었으면 같은 달이 뒤집힐 수 없다");
  return { eat, floor: floor.length };
}

/** 그 앎으로 센 처음 나누는 장수 */
export function dealWith(players: PlayerCount, part: DealPart, knows: Knows) {
  const knowsIt = players === 3 || knows.has("deal");
  const size = DEAL_SIZES[knowsIt ? players : 3];
  const value =
    part === "hand"
      ? size.hand
      : part === "floor"
        ? size.floor
        : ALL_IDS.length - players * size.hand - size.floor;
  return value;
}

/** 판 점수가 가장 높은 자리들(엔진이 판을 끝내며 매긴 판 점수) */
export function topSeats(scene: EndScene, dealer: number): number[] {
  const { totals } = engineRound(scene, dealer);
  const best = Math.max(...totals);
  return totals.flatMap((t, seat) => (t === best ? [seat] : []));
}

/** 「1등 가운데 자리 번호가 앞인 사람」으로 고르는 잘못 읽기(동점 문제가 이것으로 풀리지 않는지 시험이 본다) */
export const dealerByNumber = (scene: EndScene, dealer: number) =>
  Math.min(...topSeats(scene, dealer));

/** 그 앎으로 본 다음 판 선(판 점수 합계는 엔진으로 센다) */
export function dealerWith(
  scene: EndScene,
  dealer: number,
  knows: Knows,
): number {
  const n = scene.players;
  if (!knows.has("dealer")) return dealer;
  const winners = topSeats(scene, dealer);
  for (let k = 0; k < n; k++) {
    const seat = (dealer + k) % n;
    if (winners.includes(seat)) return seat;
  }
  throw new Error("1등이 없다");
}

/** 그 앎으로 센 답(보기 글) */
export function answerWith(q: TurnQuiz, knows: Knows): string {
  switch (q.kind) {
    case "flip":
      return `${flipWith(q.scene, knows)[q.asked]}장`;
    case "deal":
      return `${dealWith(q.players, q.part, knows)}장`;
    case "redeal":
      return knows.has("redeal")
        ? redealAnswer(q.floors, floorHasFour)
        : REDEAL_NONE;
    case "dealer":
      return seatName(q.scene.players, dealerWith(q.scene, q.dealer, knows));
  }
}

/** 다시 섞는 바닥의 글자(없으면 「모두 그대로」). 여럿이면 판정할 수 없다 */
function redealAnswer(
  floors: readonly string[][],
  redeals: (floor: readonly string[]) => boolean,
): string {
  const hit = floors.flatMap((f, i) => (redeals(f) ? [FLOOR_TAGS[i]] : []));
  if (hit.length > 1) throw new Error("다시 섞는 바닥이 둘 넘게 있다");
  return hit[0] ?? REDEAL_NONE;
}

/** 엔진으로 센 답(보기 글) */
export function engineAnswer(q: TurnQuiz): string {
  switch (q.kind) {
    case "flip":
      return `${engineFlip(q.scene)[q.asked]}장`;
    case "deal": {
      const d = dealOf(q.players);
      return `${d[q.part]}장`;
    }
    case "redeal":
      return redealAnswer(q.floors, floorHasFour);
    case "dealer":
      return seatName(q.scene.players, engineRound(q.scene, q.dealer).next);
  }
}

/** 판정: 그 앎으로 센 답과 같은 보기들. 단원 정답과 시험이 함께 쓴다 */
export const fittingOptions = (q: TurnQuiz, knows: Knows): number[] => {
  const a = answerWith(q, knows);
  return q.options.flatMap((o, i) => (o === a ? [i] : []));
};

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
 * - deal: 인원마다 처음 나누는 손패·바닥·더미 장수 · total: 화투 장수 · perMonth: 한 달 카드 장수
 */
export type RuleFact =
  | { kind: "deal"; players: PlayerCount; part: DealPart; shown: string }
  | { kind: "total"; shown: string }
  | { kind: "perMonth"; shown: string };

/**
 * 문제 글의 숫자. 값은 장면을 엔진으로 둬서 센다
 * - eat: 이 차례에 먹은 카드 수 · floor: 차례 뒤 바닥 장수 · month: 장면 속 카드의 달
 * - total: 판 점수(엔진이 판을 끝내며 매긴 값, 부호를 붙인다)
 */
export type QuizFact =
  | { kind: "eat"; scene: FlipScene; shown: string }
  | { kind: "floorAfter"; scene: FlipScene; shown: string }
  | { kind: "month"; card: string; shown: string }
  | {
      kind: "score";
      scene: EndScene;
      dealer: number;
      seat: number;
      shown: string;
    };

export type TurnFact = RuleFact | QuizFact;

/** 근거 항목을 글에 넣는 꼴: 값을 굵게 */
export const toldTurn = (fact: TurnFact) => `**${fact.shown}**`;

export const ruleFact = {
  deal: (players: PlayerCount, part: DealPart): RuleFact => ({
    kind: "deal",
    players,
    part,
    shown: `${dealOf(players)[part]}장`,
  }),
  total: (): RuleFact => ({ kind: "total", shown: `${ALL_IDS.length}장` }),
  perMonth: (): RuleFact => ({
    kind: "perMonth",
    shown: `${ALL_IDS.length / 12}장`,
  }),
};

export const quizFact = {
  eat: (scene: FlipScene): QuizFact => ({
    kind: "eat",
    scene,
    shown: `${engineFlip(scene).eat}장`,
  }),
  floorAfter: (scene: FlipScene): QuizFact => ({
    kind: "floorAfter",
    scene,
    shown: `${engineFlip(scene).floor}장`,
  }),
  month: (card: string): QuizFact => ({
    kind: "month",
    card,
    shown: `${monthOf(card)}월`,
  }),
  score: (scene: EndScene, dealer: number, seat: number): QuizFact => ({
    kind: "score",
    scene,
    dealer,
    seat,
    shown: signed(engineRound(scene, dealer).totals[seat] ?? Number.NaN),
  }),
};
