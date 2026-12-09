/*
 * 민화투 「판 점수 정산」 문제(docs/60-curriculum-minhwatu.md 4절 ②, M4)의 판정과 글 속 숫자.
 *
 * - 문제 장면(`SettleScene`)은 판 끝 모습이다: 인원과 자리마다 먹은 패. 판이 끝나면 바닥이 비어 48장이 모두 누군가의 먹은 패다.
 * - 엔진 정답(`engineScores`)은 판을 끝내는 마지막 차례 바로 앞 장면(내 손패 한 장, 바닥에 그 달 나머지)을
 *   엔진 장면 함수로 만들고, 그 패를 엔진 `step`에 넣어 판이 끝나며 받은 판 결과 점수다.
 *   엔진은 먹은 패가 48장인지, 달마다 장수가 맞는지 보지 않는다(장면 함수가 아무 먹은 패나 받는다).
 *   그래서 판에서 나올 수 없는 장면은 시험(settle-lessons.test.ts 「실제 판에서 나올 수 있는 장면」)이 거른다.
 *   이 함수가 멈추는 것은 마지막 차례를 만들 수 없을 때(내 먹은 패에 같은 달 둘이나 넷이 없음)와
 *   엔진이 그 패를 받지 않거나(`step` 오류) 판이 끝나지 않을 때, 끝난 먹은 패가 장면과 다를 때뿐이다.
 * - 문제마다 가르치는 개념(`SettleConcept`)을 적는다. 판정 `scoreWith`는 「아는 개념 묶음」으로 한 사람의 판 점수를 센다.
 *   모든 개념을 알면 엔진과 같은 값을 내고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * - 글 속 숫자는 손으로 적지 않는다. 근거 항목(`SettleFact`)이 「대상 이름 + 값」으로 채우고 시험이 엔진으로 다시 센다.
 * - 돈 셈(점당 값)은 넣지 않는다. 이 사이트는 판 점수만 쌓는다.
 */
import { cardOf, HWATU_DECK, KIND_NAMES, type Kind } from "@game/hwatu";
import {
  baseScore,
  cardPoints,
  createMinhwatuScenario,
  type MinhwatuRules,
  type PlayerCount,
  type SeatScore,
  STANDARD_RULES,
  step,
  YAK_CARDS,
  YAK_DESCRIPTIONS,
  YAK_NAMES,
  type YakId,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";

import { obj, subj } from "@/lib/josa";

/* ───────────────────────── 장면 ───────────────────────── */

/** 판 끝 장면: 자리마다 먹은 패(0번 자리가 나) */
export interface SettleScene {
  players: PlayerCount;
  captured: string[][];
}

/** 장면에서 `seat`의 판 점수를 묻는다 */
export interface SettleAsk {
  scene: SettleScene;
  seat: number;
}

export const ME = 0;
const NAMES = ["나", "지우", "하준", "서연"] as const;
/** 자리 이름: 둘이면 나·상대, 셋·넷이면 나·지우·하준·서연 */
export function seatName(scene: SettleScene, seat: number): string {
  if (seat === ME) return "나";
  if (scene.players === 2) return "상대";
  return NAMES[seat] ?? `${seat}번`;
}
/** 줄 이름 앞에 붙이는 꼴: 내·상대·지우… */
export const seatOwner = (scene: SettleScene, seat: number) =>
  seat === ME ? "내" : seatName(scene, seat);
/** 「지우가」·「내가」 */
export const seatSubj = (scene: SettleScene, seat: number) =>
  seat === ME ? "내가" : subj(seatName(scene, seat));

/** 인원 이름 */
export const PLAYERS_LABEL: Record<PlayerCount, string> = {
  2: "둘이서",
  3: "셋이서",
  4: "넷이서",
};

/** 이 단원이 쓰는 규칙: 인원은 장면대로, 나머지는 사이트 기본 규칙(옵션 화면 처음 값) */
export const rulesOf = (scene: SettleScene): MinhwatuRules => ({
  ...STANDARD_RULES,
  players: scene.players,
  rounds: 1,
});

/** 장면에서 누군가 이룰 수 있는 약 모양(옵션으로 켜고 끄는 것까지)이 있다: 문제에 규칙 설정을 밝힌다 */
export const touchesYak = (scene: SettleScene) =>
  scene.captured.some(
    (c) =>
      yaksOf(c, { ...rulesOf(scene), chodan: true, saodong: true }).length > 0,
  );

/**
 * 달마다 네 장(덱 차례: 광·열끗·띠·피 순서의 그 달 카드)을 누구에게 줄지 적은 글로 장면을 만든다.
 * `months`는 열두 달, 한 달에 자리 번호 넉 글자. 예: 「0011」은 그 달 첫 두 장이 나, 뒤 두 장이 1번 자리
 */
export function sceneOf(players: PlayerCount, months: string[]): SettleScene {
  if (months.length !== 12) throw new Error("열두 달을 다 적어야 한다");
  const captured: string[][] = Array.from({ length: players }, () => []);
  months.forEach((spec, i) => {
    const ids = HWATU_DECK.filter((c) => c.month === i + 1).map((c) => c.id);
    if (spec.length !== 4) throw new Error(`${i + 1}월은 넉 장이다: ${spec}`);
    [...spec].forEach((ch, k) => {
      const seat = Number(ch);
      const pile = captured[seat];
      if (!pile) throw new Error(`없는 자리 ${ch}`);
      pile.push(ids[k] as string);
    });
  });
  return { players, captured };
}

/* ───────────────────────── 엔진 정답 ───────────────────────── */

/** 판을 끝내는 마지막 차례 바로 앞: 내 손패 한 장, 바닥에 내 먹은 패의 그 달 나머지(한 장이나 석 장) */
export function lastTurn(scene: SettleScene): {
  card: string;
  floor: string[];
  before: string[][];
} {
  const mine = scene.captured[ME] ?? [];
  for (let month = 1; month <= 12; month++) {
    const same = mine.filter((id) => cardOf(id).month === month);
    if (same.length !== 2 && same.length !== 4) continue;
    const [card, ...floor] = same as [string, ...string[]];
    return {
      card,
      floor,
      before: scene.captured.map((c, seat) =>
        seat === ME ? c.filter((id) => !same.includes(id)) : [...c],
      ),
    };
  }
  throw new Error(
    "내 먹은 패에 같은 달 둘이나 넷이 없어 마지막 차례를 만들 수 없다",
  );
}

const engineMemo = new WeakMap<SettleScene, SeatScore[]>();

/** 엔진이 판을 끝내며 매긴 자리마다 판 점수 */
export function engineScores(scene: SettleScene): SeatScore[] {
  const memo = engineMemo.get(scene);
  if (memo) return memo;
  const { card, floor, before } = lastTurn(scene);
  const n = scene.players;
  const state = createMinhwatuScenario({
    rules: rulesOf(scene),
    hands: Array.from({ length: n }, (_, seat) => (seat === ME ? [card] : [])),
    floor,
    deck: [],
    captured: before,
  });
  const r = step(state, ME, { type: "play", card });
  if (!r.ok) throw new Error(`엔진이 마지막 패를 받지 않았다: ${r.error}`);
  const result = r.state.result;
  if (!result) throw new Error("마지막 패를 냈는데 판이 끝나지 않았다");
  const sorted = (c: readonly string[]) => [...c].sort().join(",");
  r.state.captured.forEach((c, seat) => {
    if (sorted(c) !== sorted(scene.captured[seat] ?? []))
      throw new Error(`판 끝 ${seat}번 자리 먹은 패가 장면과 다르다`);
  });
  engineMemo.set(scene, result.scores);
  return result.scores;
}

/** 엔진으로 센 정답: 그 자리 판 점수 */
export const engineAnswer = (ask: SettleAsk): number =>
  engineScores(ask.scene)[ask.seat]?.total ?? Number.NaN;

/* ───────────────────────── 개념과 아는 셈 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * 카드와 본
 * - base: 판 점수는 본을 뺀다(모르면: 빼지 않는다)
 * - base-players: 본은 240을 인원수로 나눈 몫(모르면: 인원과 상관없이 셋이서 본)
 * - gukjin: 국진도 열끗이라 카드 점수를 센다(모르면: 쌍피처럼 0점으로 센다)
 * 약
 * - yak-receive: 약을 이루면 나머지 사람 한 사람마다 받는다(모르면: 약 점수를 한 번만 더한다)
 * - yak-players: 받는 사람 수는 인원수에서 나를 뺀 수(모르면: 인원과 상관없이 두 사람에게서)
 * - yak-pay: 남이 약을 이루면 나는 그 약 점수를 낸다(모르면: 남의 약은 내 점수와 상관없다)
 * - yak-pay-each: 남의 약 하나에 내가 내는 것은 그 약 점수 하나(모르면: 그 사람이 받는 모두를 나 혼자 낸다)
 * - yak-cards: 약을 이룬 카드도 카드 점수를 그대로 센다(모르면: 약 카드의 카드 점수는 빼고 약 점수만 센다)
 * - yak-multi: 한 사람이 약을 여럿 이루면 모두 받는다(모르면: 가장 큰 약 하나만)
 * - chodan: 기본 규칙에서 초단도 약이다(모르면: 초단을 약으로 세지 않는다)
 * - saodong: 기본 규칙에서 사오동은 약이 아니다(모르면: 사오동도 약으로 센다)
 */
export type SettleConcept =
  | "base"
  | "base-players"
  | "gukjin"
  | "yak-receive"
  | "yak-players"
  | "yak-pay"
  | "yak-pay-each"
  | "yak-cards"
  | "yak-multi"
  | "chodan"
  | "saodong";

export const SETTLE_CONCEPTS: readonly SettleConcept[] = [
  "base",
  "base-players",
  "gukjin",
  "yak-receive",
  "yak-players",
  "yak-pay",
  "yak-pay-each",
  "yak-cards",
  "yak-multi",
  "chodan",
  "saodong",
];

export type Knows = ReadonlySet<SettleConcept>;
export const FULL: Knows = new Set(SETTLE_CONCEPTS);
export const knowingWithout = (...missing: SettleConcept[]): Knows =>
  new Set(SETTLE_CONCEPTS.filter((c) => !missing.includes(c)));

export const GUKJIN = "09a";

/** 아는 셈으로 센 카드 한 장 점수 */
const cardWith = (id: string, knows: Knows) =>
  id === GUKJIN && !knows.has("gukjin") ? 0 : cardPoints(id);

/** 아는 셈으로 본 한 사람의 약(엔진 `yaksOf`에 아는 대로 고른 규칙을 넣는다) */
export function yaksWith(
  scene: SettleScene,
  seat: number,
  knows: Knows,
): { id: YakId; value: number }[] {
  const rules: MinhwatuRules = {
    ...rulesOf(scene),
    chodan: knows.has("chodan"),
    saodong: !knows.has("saodong"),
  };
  const all = yaksOf(scene.captured[seat] ?? [], rules);
  if (knows.has("yak-multi") || all.length <= 1) return all;
  return [all.reduce((a, b) => (b.value > a.value ? b : a))];
}
const sumOf = (list: readonly { value: number }[]) =>
  list.reduce((s, y) => s + y.value, 0);

/** 아는 셈으로 센 `seat`의 판 점수 */
export function scoreWith(
  scene: SettleScene,
  seat: number,
  knows: Knows,
): number {
  const n = scene.players;
  const mine = scene.captured[seat] ?? [];
  const myYaks = yaksWith(scene, seat, knows);
  let cards = mine.reduce((s, id) => s + cardWith(id, knows), 0);
  if (!knows.has("yak-cards")) {
    const yakCards = new Set(myYaks.flatMap((y) => YAK_CARDS[y.id]));
    for (const id of yakCards) cards -= cardWith(id, knows);
  }
  const receivers = !knows.has("yak-receive")
    ? 1
    : knows.has("yak-players")
      ? n - 1
      : 2;
  const received = sumOf(myYaks) * receivers;
  let paid = 0;
  if (knows.has("yak-pay"))
    for (let other = 0; other < n; other++) {
      if (other === seat) continue;
      paid +=
        sumOf(yaksWith(scene, other, knows)) *
        (knows.has("yak-pay-each") ? 1 : n - 1);
    }
  const base = !knows.has("base")
    ? 0
    : knows.has("base-players")
      ? baseScore(n)
      : baseScore(3);
  return cards + received - paid - base;
}

export const settleWith = (ask: SettleAsk, knows: Knows): number =>
  scoreWith(ask.scene, ask.seat, knows);

/* ───────────────────────── 문제 ───────────────────────── */

export interface SettleQuiz {
  concept: SettleConcept;
  ask: SettleAsk;
  /** 보기(판 점수) */
  options: readonly number[];
}

/** 판 점수 글: +20점, −15점, 0점(결과 표와 같은 빼기표) */
export const signed = (n: number) =>
  n > 0 ? `+${n}점` : n < 0 ? `−${-n}점` : "0점";

/** 판정: 그 앎으로 센 답이 보기와 같은가. 단원 정답과 시험이 함께 쓴다 */
export const settleFits = (
  ask: SettleAsk,
  option: number,
  knows: Knows,
): boolean => settleWith(ask, knows) === option;

export function fittingOptions(quiz: SettleQuiz, knows: Knows): number[] {
  return quiz.options.flatMap((o, i) =>
    settleFits(quiz.ask, o, knows) ? [i] : [],
  );
}

/** 정답 번호: 모든 개념을 아는 셈과 같은 보기가 꼭 하나여야 한다 */
export function settleAnswer(quiz: SettleQuiz): number {
  const fit = fittingOptions(quiz, FULL);
  if (fit.length !== 1)
    throw new Error(
      `정답이 하나가 아니다: ${quiz.concept} ${quiz.options} → ${fit}`,
    );
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

export const points = (n: number) => `${n}점`;
export const KINDS: readonly Kind[] = ["gwang", "animal", "ribbon", "pi"];

/**
 * 규칙 글의 숫자(설명 쪽). 값은 엔진으로 센다
 * - kind: 종류 한 장의 점수 · ssang: 쌍피 한 장 · gukjin: 국진 한 장
 * - deck: 화투 장수와 카드 점수 합 · base: 인원마다 본 · zero: 판 점수 합
 * - yak: 약 이름(조건)과 점수(옵션으로 켤 때의 점수 포함)
 */
export type RuleFact =
  | { kind: "kind"; what: Kind; shown: string }
  | { kind: "ssang"; shown: string }
  | { kind: "gukjin"; shown: string }
  | { kind: "deck"; count: string; shown: string }
  | { kind: "base"; players: PlayerCount; shown: string }
  | { kind: "zero"; shown: string }
  | { kind: "yakName"; yak: YakId; desc: string }
  | { kind: "yakValue"; yaks: YakId[]; shown: string };

/**
 * 문제 글의 숫자. 값은 장면을 엔진으로 센다
 * - cards: `seat`의 카드 점수(종류마다와 모두)
 * - get: `seat`이 이룬 약 하나로 받는 점수(약 점수 × 받는 사람 수)
 * - pay: 남(`owner`)이 이룬 약 하나로 `seat`이 내는 점수
 * - base: 본 · total: 판 점수 셈(카드 + 받은 약 − 낸 약 − 본)
 * - rule: 문제에 밝히는 기본 규칙의 같은 달 넉 장 약 점수
 */
export interface CalcPart {
  name: string;
  shown: string;
}
export type QuizFact =
  | {
      kind: "cards";
      scene: SettleScene;
      seat: number;
      parts: CalcPart[];
      shown: string;
    }
  | {
      kind: "get";
      scene: SettleScene;
      seat: number;
      yak: YakId;
      value: string;
      from: string;
      shown: string;
    }
  | {
      kind: "pay";
      scene: SettleScene;
      seat: number;
      owner: number;
      yak: YakId;
      shown: string;
    }
  | { kind: "baseOf"; scene: SettleScene; shown: string }
  | {
      kind: "total";
      scene: SettleScene;
      seat: number;
      plus: string[];
      minus: string[];
      shown: string;
    }
  | { kind: "rule"; shown: string };

export type SettleFact = RuleFact | QuizFact;

const KIND_SAMPLE: Record<Kind, string> = {
  gwang: "01g",
  animal: "02a",
  ribbon: "01r",
  pi: "01p",
};

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldSettle(fact: SettleFact): string {
  switch (fact.kind) {
    case "kind":
      return `${KIND_NAMES[fact.what]} **${fact.shown}**`;
    case "ssang":
    case "gukjin":
      return `**${fact.shown}**`;
    case "deck":
      return `${obj(`**${fact.count}**`)} 모두 더하면 **${fact.shown}**`;
    case "base":
      return `${PLAYERS_LABEL[fact.players]} 하면 **${fact.shown}**`;
    case "zero":
      return `**${fact.shown}**`;
    case "yakName":
      return `**${YAK_NAMES[fact.yak]}**(${fact.desc})`;
    case "yakValue":
      return `**${fact.shown}**`;
    case "cards": {
      if (fact.parts.length === 0) return `카드 점수는 **${fact.shown}**`;
      if (fact.parts.length === 1)
        return `카드 점수는 ${fact.parts[0]?.name} **${fact.shown}**`;
      return `카드 점수는 ${fact.parts.map((p) => `${p.name} **${p.shown}**`).join(" + ")} = **${fact.shown}**`;
    }
    case "get":
      return `${YAK_NAMES[fact.yak]} **${fact.value}**씩 **${fact.from}**에게서 받아 **${fact.shown}**`;
    case "pay":
      return `${seatOwner(fact.scene, fact.owner) === "내" ? "내" : `${seatName(fact.scene, fact.owner)}의`} ${YAK_NAMES[fact.yak]} **${fact.shown}**`;
    case "baseOf":
      return `본 **${fact.shown}**`;
    case "total": {
      const head = fact.plus.map((x) => `**${x}**`).join(" + ");
      const tail = fact.minus.map((x) => ` − **${x}**`).join("");
      return `${head}${tail} = **${fact.shown}**`;
    }
    case "rule":
      return `**${fact.shown}**`;
  }
}

/* ---------- 규칙 글의 값(엔진으로 센다) ---------- */

const yakValueOf = (yak: YakId): number => {
  const all = yakList({ ...STANDARD_RULES, chodan: true, saodong: true });
  const found = all.find((y) => y.id === yak);
  if (!found) throw new Error(`없는 약 ${yak}`);
  return found.value;
};

export const ruleFact = {
  kind: (what: Kind): RuleFact => ({
    kind: "kind",
    what,
    shown: points(cardPoints(KIND_SAMPLE[what])),
  }),
  ssang: (): RuleFact => ({ kind: "ssang", shown: points(cardPoints("11d")) }),
  gukjin: (): RuleFact => ({
    kind: "gukjin",
    shown: points(cardPoints(GUKJIN)),
  }),
  deck: (): RuleFact => ({
    kind: "deck",
    count: `${HWATU_DECK.length}장`,
    shown: points(HWATU_DECK.reduce((s, c) => s + cardPoints(c.id), 0)),
  }),
  base: (players: PlayerCount): RuleFact => ({
    kind: "base",
    players,
    shown: points(baseScore(players)),
  }),
  zero: (): RuleFact => {
    // 아무 판 끝 장면이나 엔진에 물어 판 점수를 모두 더한다
    const scene = sceneOf(3, Array(12).fill("0011"));
    return {
      kind: "zero",
      shown: `${engineScores(scene).reduce((s, x) => s + x.total, 0)}`,
    };
  },
  yakName: (yak: YakId): RuleFact => ({
    kind: "yakName",
    yak,
    desc: YAK_DESCRIPTIONS[yak],
  }),
  /** 같은 점수인 약들(값이 다르면 멈춘다) */
  yakValue: (...yaks: YakId[]): RuleFact => {
    const values = new Set(yaks.map(yakValueOf));
    if (values.size !== 1) throw new Error(`점수가 다른 약: ${yaks}`);
    return {
      kind: "yakValue",
      yaks,
      shown: points(yakValueOf(yaks[0] as YakId)),
    };
  },
};

/* ---------- 문제 글의 값(엔진으로 센다) ---------- */

const KIND_FIELD = {
  gwang: "gwang",
  animal: "animal",
  ribbon: "ribbon",
} as const;

export const quizFact = {
  cards: (scene: SettleScene, seat: number): QuizFact => {
    const s = engineScores(scene)[seat] as SeatScore;
    return {
      kind: "cards",
      scene,
      seat,
      parts: (["gwang", "animal", "ribbon"] as const)
        .filter((k) => s[KIND_FIELD[k]] > 0)
        .map((k) => ({ name: KIND_NAMES[k], shown: points(s[KIND_FIELD[k]]) })),
      shown: points(s.cards),
    };
  },
  get: (scene: SettleScene, seat: number, yak: YakId): QuizFact => {
    const s = engineScores(scene)[seat] as SeatScore;
    const value = s.yaks.find((y) => y.id === yak)?.value;
    if (value === undefined)
      throw new Error(`${seat}번 자리에 없는 약: ${yak}`);
    const from = scene.players - 1;
    return {
      kind: "get",
      scene,
      seat,
      yak,
      value: points(value),
      from: `${from}명`,
      shown: points(value * from),
    };
  },
  pay: (
    scene: SettleScene,
    seat: number,
    owner: number,
    yak: YakId,
  ): QuizFact => {
    const value = (engineScores(scene)[owner] as SeatScore).yaks.find(
      (y) => y.id === yak,
    )?.value;
    if (value === undefined)
      throw new Error(`${owner}번 자리에 없는 약: ${yak}`);
    return { kind: "pay", scene, seat, owner, yak, shown: points(value) };
  },
  baseOf: (scene: SettleScene): QuizFact => ({
    kind: "baseOf",
    scene,
    shown: points((engineScores(scene)[0] as SeatScore).base),
  }),
  /** 판 점수 셈: 카드 점수 + 받은 약마다 − 낸 약마다 − 본 */
  total: (scene: SettleScene, seat: number): QuizFact => {
    const scores = engineScores(scene);
    const s = scores[seat] as SeatScore;
    const n = scene.players;
    const plus = [
      points(s.cards),
      ...s.yaks.map((y) => points(y.value * (n - 1))),
    ];
    const minus: string[] = [];
    scores.forEach((o, other) => {
      if (other !== seat) for (const y of o.yaks) minus.push(points(y.value));
    });
    minus.push(points(s.base));
    return { kind: "total", scene, seat, plus, minus, shown: signed(s.total) };
  },
  rule: (): QuizFact => ({
    kind: "rule",
    shown: points(STANDARD_RULES.yakScore),
  }),
};
