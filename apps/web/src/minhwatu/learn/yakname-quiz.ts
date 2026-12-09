/*
 * 민화투 「약 알아보기」 문제(docs/60-curriculum-minhwatu.md 4절 ④, M3 약 퀴즈)의 판정과 글 속 숫자.
 *
 * 문제는 두 꼴이다.
 * - 알아보기(`NameQuiz`): 판이 끝났을 때 내 먹은 패를 보고 이룬 약을 고른다. 답은 엔진 약 판정(`yaksOf`)으로 센다.
 * - 받는 점수(`ReceiveQuiz`): 판 끝 장면(사람마다 먹은 패)에서 내가 이룬 약으로 주고받은 점수. 엔진 판 점수(`scoreRound`)의
 *   약 주고받기(`yakNet`)로 센다. 물음이 약 이름과 점수를 알려 주므로 약을 알아보는 개념에 기대지 않는다.
 * 문제마다 가르치는 개념(`YakNameConcept`)을 적는다. 판정 `answerWith`는 「아는 개념 묶음」으로 답을 센다.
 * 모든 개념을 알면 엔진과 같은 값을 내고(시험이 본다), 개념 하나를 모르면 그 개념 대신 흔히 하는 셈으로 센다.
 * 모르는 셈도 엔진 약 판정을 거친다(규칙을 바꿔 넣거나, 엔진이 낸 약에서 모르는 약을 뺀다).
 */
import { cardOf, HWATU_DECK } from "@game/hwatu";
import {
  type MinhwatuRules,
  type PlayerCount,
  STANDARD_RULES,
  scoreRound,
  YAK_CARDS,
  YAK_MONTH,
  YAK_NAMES,
  type YakId,
  yakList,
  yaksOf,
} from "@game/minhwatu-engine";

import { type EndScene, endSceneOf } from "./turn-quiz";

export const ME = 0;

/** 이 단원이 쓰는 규칙: 인원은 문제대로, 나머지는 사이트 기본 규칙(옵션 화면 처음 값) */
export const rulesFor = (players: PlayerCount): MinhwatuRules => ({
  ...STANDARD_RULES,
  players,
  rounds: 1,
});

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * - month-four: 5·10·12월 넉 장이 약(초약·풍약·비약)(모르면: 같은 달 넉 장 약을 세지 않는다)
 * - ribbon-three: 1·2·3월 붉은 띠(홍단), 6·9·10월 파란 띠(청단)가 약(모르면: 이 두 띠 약을 세지 않는다)
 * - basic-rules: 옵션으로 켜고 끄는 약의 기본 규칙 값. 초단(4·5·7월 띠)은 약이고, 사오동(11월 넉 장)은 약이 아니다
 *   (모르면: 옵션 기본값을 반대로 안다. 초단을 세지 않고 사오동을 센다).
 *   초단·사오동을 따로 개념으로 두지 않는다. 「사오동은 약이 아니다」만 묻는 문제는 답이 늘 「약 없음」·「0점」·「없어요」라
 *   그 개념 묶음은 「없다는 보기를 고른다」 지름길 하나로 모두 풀린다
 * - from-each: 약을 이루면 나머지 사람 한 사람마다 약 점수를 받는다(모르면: 약 점수를 한 번만 받는다)
 */
export type YakNameConcept =
  | "month-four"
  | "ribbon-three"
  | "basic-rules"
  | "from-each";

export const YAKNAME_CONCEPTS: readonly YakNameConcept[] = [
  "month-four",
  "ribbon-three",
  "basic-rules",
  "from-each",
];

export type Knows = ReadonlySet<YakNameConcept>;
export const FULL: Knows = new Set(YAKNAME_CONCEPTS);
export const knowingWithout = (...missing: YakNameConcept[]): Knows =>
  new Set(YAKNAME_CONCEPTS.filter((c) => !missing.includes(c)));

export interface NameQuiz {
  kind: "name";
  concept: YakNameConcept;
  players: PlayerCount;
  /** 판이 끝났을 때 내 먹은 패 */
  pile: string[];
  options: readonly string[];
}

export interface ReceiveQuiz {
  kind: "receive";
  concept: YakNameConcept;
  /** 판 끝 장면: 내가 `yak`을 이뤘고 다른 사람은 약이 없다 */
  scene: EndScene;
  yak: YakId;
  options: readonly string[];
}

/** 판이 끝났을 때 내 먹은 패로 이룬 약 점수 합(약 하나의 점수, 받는 사람 수는 곱하지 않는다) */
export interface PointsQuiz {
  kind: "points";
  concept: YakNameConcept;
  players: PlayerCount;
  pile: string[];
  options: readonly string[];
}

/** 먹은 패 여럿(가·나·다) 가운데 약을 이룬 것 고르기. 약을 이룬 패는 많아야 하나 */
export interface PickQuiz {
  kind: "pick";
  concept: YakNameConcept;
  players: PlayerCount;
  piles: string[][];
  options: readonly string[];
}

export type YakNameQuiz = NameQuiz | PointsQuiz | PickQuiz | ReceiveQuiz;

/** 기록(edge-problems.json)에 남기는 꼴: 판 끝 장면은 달마다 글(`endSceneOf` 입력)로 */
export type YakRecord =
  | NameQuiz
  | PointsQuiz
  | PickQuiz
  | {
      kind: "receive";
      concept: YakNameConcept;
      players: PlayerCount;
      months: string[];
      yak: YakId;
      options: string[];
    };

export const yakQuizOf = (r: YakRecord): YakNameQuiz =>
  r.kind === "receive"
    ? {
        kind: "receive",
        concept: r.concept,
        scene: endSceneOf(r.players, r.months),
        yak: r.yak,
        options: r.options,
      }
    : r;

export const NO_YAK = "약 없음";
export const PILE_TAGS = ["가", "나", "다"] as const;
export const NO_PILE = "약을 이룬 패가 없어요";
/** 그 앎으로 약을 이룬 패가 둘 넘으면(보기에 없는 답) */
const MANY_PILES = "약을 이룬 패가 여럿이에요";

const MONTH_YAKS: readonly YakId[] = ["choyak", "pungyak", "biyak"];
const RIBBON_YAKS: readonly YakId[] = ["hongdan", "cheongdan"];

/** 그 앎으로 본 먹은 패의 약과 점수(엔진 약 판정을 거친다: 모르는 약은 규칙을 바꿔 넣거나 엔진이 낸 약에서 뺀다) */
export function yakEntriesWith(
  pile: readonly string[],
  players: PlayerCount,
  knows: Knows,
): { id: YakId; value: number }[] {
  const rules: MinhwatuRules = {
    ...rulesFor(players),
    ...(knows.has("basic-rules") ? {} : { chodan: false, saodong: true }),
  };
  return yaksOf(pile, rules).filter(
    (y) =>
      (knows.has("month-four") || !MONTH_YAKS.includes(y.id)) &&
      (knows.has("ribbon-three") || !RIBBON_YAKS.includes(y.id)),
  );
}

export const yaksWith = (
  pile: readonly string[],
  players: PlayerCount,
  knows: Knows,
): YakId[] => yakEntriesWith(pile, players, knows).map((y) => y.id);

const pointsText = (ys: readonly { value: number }[]) =>
  `${ys.reduce((s, y) => s + y.value, 0)}점`;

/** 약을 이룬 패의 글자(없으면 「없어요」) */
function pickText(
  piles: readonly string[][],
  made: (pile: readonly string[]) => boolean,
): string {
  const hit = piles.flatMap((p, i) => (made(p) ? [PILE_TAGS[i]] : []));
  if (hit.length > 1) return MANY_PILES;
  return hit[0] ?? NO_PILE;
}

/** 약 목록을 보기 글로: 약 이름을 「·」로 잇거나 「약 없음」 */
export const yakText = (ids: readonly YakId[]) =>
  ids.length === 0 ? NO_YAK : ids.map((id) => YAK_NAMES[id]).join("·");

/** 그 앎으로 센 받는 점수: 엔진이 센 내 약 주고받기에서, 한 사람에게서만 받는다고 보면 약 점수 하나 */
export function receiveWith(q: ReceiveQuiz, knows: Knows): number {
  if (knows.has("from-each")) return engineReceive(q);
  return yakValue(q.yak, q.scene.players);
}

/** 엔진으로 센 받는 점수(판 점수 셈의 약 주고받기) */
export function engineReceive(q: ReceiveQuiz): number {
  const scores = scoreRound(q.scene.captured, rulesFor(q.scene.players));
  return scores[ME]?.yakNet ?? Number.NaN;
}

/** 이 단원 규칙에서 약 점수(엔진 `yakList`) */
export function yakValue(yak: YakId, players: PlayerCount): number {
  const y = yakList(rulesFor(players)).find((x) => x.id === yak);
  if (!y) throw new Error(`기본 규칙에 없는 약: ${yak}`);
  return y.value;
}

export function answerWith(q: YakNameQuiz, knows: Knows): string {
  switch (q.kind) {
    case "name":
      return yakText(yaksWith(q.pile, q.players, knows));
    case "points":
      return pointsText(yakEntriesWith(q.pile, q.players, knows));
    case "pick":
      return pickText(
        q.piles,
        (p) => yakEntriesWith(p, q.players, knows).length > 0,
      );
    case "receive":
      return `${receiveWith(q, knows)}점`;
  }
}

export function engineAnswer(q: YakNameQuiz): string {
  const engine = (pile: readonly string[], players: PlayerCount) =>
    yaksOf(pile, rulesFor(players));
  switch (q.kind) {
    case "name":
      return yakText(engine(q.pile, q.players).map((y) => y.id));
    case "points":
      return pointsText(engine(q.pile, q.players));
    case "pick":
      return pickText(q.piles, (p) => engine(p, q.players).length > 0);
    case "receive":
      return `${engineReceive(q)}점`;
  }
}

export const fittingOptions = (q: YakNameQuiz, knows: Knows): number[] => {
  const a = answerWith(q, knows);
  return q.options.flatMap((o, i) => (o === a ? [i] : []));
};

export function yakNameAnswer(q: YakNameQuiz): number {
  const fit = fittingOptions(q, FULL);
  if (fit.length !== 1)
    throw new Error(`정답이 하나가 아니다: ${q.concept} ${q.options} → ${fit}`);
  return fit[0] as number;
}

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 글 속 숫자. 값은 엔진·카드 자료로 센다
 * - value: 약 점수(기본 규칙, 사오동은 옵션에서 켰을 때 점수) · months: 약 카드의 달 · count: 약 카드 장수
 */
export type YakNameFact =
  | { kind: "value"; yak: YakId; shown: string }
  | { kind: "months"; yak: YakId; shown: string }
  | { kind: "count"; yak: YakId; shown: string }
  | { kind: "receive"; quiz: ReceiveQuiz; shown: string }
  | { kind: "points"; quiz: PointsQuiz; shown: string };

export const toldYakName = (fact: YakNameFact) => `**${fact.shown}**`;

/** 약 카드의 달(같은 달 약은 그 달 하나, 띠 약은 세 달을 「·」로) */
export function yakMonths(yak: YakId): string {
  const month = YAK_MONTH[yak];
  if (month !== undefined) return `${month}월`;
  return `${YAK_CARDS[yak].map((id) => cardOf(id).month).join("·")}월`;
}

export const yakFact = {
  /** 약 점수: 사오동은 기본 규칙에 없어 옵션에서 켠 규칙으로 센다 */
  value: (yak: YakId): YakNameFact => ({
    kind: "value",
    yak,
    shown: `${
      yakList({ ...rulesFor(3), saodong: true }).find((y) => y.id === yak)
        ?.value
    }점`,
  }),
  months: (yak: YakId): YakNameFact => ({
    kind: "months",
    yak,
    shown: yakMonths(yak),
  }),
  count: (yak: YakId): YakNameFact => ({
    kind: "count",
    yak,
    shown: `${YAK_CARDS[yak].length}장`,
  }),
  /** 판 끝 장면에서 내가 약으로 받은 점수(엔진 판 점수의 약 주고받기) */
  receive: (quiz: ReceiveQuiz): YakNameFact => ({
    kind: "receive",
    quiz,
    shown: `${engineReceive(quiz)}점`,
  }),
  /** 먹은 패로 이룬 약의 약 점수 합(엔진 약 판정) */
  points: (quiz: PointsQuiz): YakNameFact => ({
    kind: "points",
    quiz,
    shown: engineAnswer(quiz),
  }),
};

/** 카드 자료 차례(달·종류)로 정렬 */
export const deckOrder = (ids: readonly string[]) => {
  const order = HWATU_DECK.map((c) => c.id);
  return [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b));
};
