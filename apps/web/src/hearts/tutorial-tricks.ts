/*
 * 하트 배우기의 「이 턴을 누가 먹나」·낼 수 있는 카드·아래로 피하기 퀴즈(docs/60-curriculum-hearts.md 초급 2·3, 3절 차례 1).
 * 답과 해설의 사실(누가 먹는지, 몇 점인지, 낼 수 있는 카드, 먹지 않는 카드)은 손으로 쓰지 않고
 * 엔진 `trickWinner`·`pointsOf`·`playableCards`로 정한다. 「무엇을 버리는 게 좋은가」 같은 정석은 채점하지 않고 해설로만 둔다.
 */
import {
  heartsDeck,
  isHeart,
  isPenaltyCard,
  playableCards,
  pointsOf,
  type Trick,
  trickWinner,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, rankPower, type Suit, suitOf } from "@game/mighty-engine";

import { DEFAULT_BOT_NAMES } from "@/game/bot-names";
import { cardLabel, SUIT_NAME } from "@/game/terms";
import { copula, obj, ro, subj, topic } from "@/lib/josa";
import type { HeartsLesson, HeartsScenario } from "./tutorial";

const RULES = WINDOWS_RULES;

/** 자리 이름. 0은 나, 1·2·3은 튜토리얼 미션과 같은 컴퓨터 이름 */
export const SEAT_NAMES: readonly string[] = [
  "나",
  ...DEFAULT_BOT_NAMES.slice(0, 3),
];

/** 퀴즈 장면: 선 자리, 선부터 낸 카드, (내 차례면) 내 손패 */
export interface TrickScene {
  leader: number;
  plays: Card[];
  hand?: Card[];
  /** 한 판의 첫 턴인가 */
  first?: boolean;
  heartsBroken?: boolean;
  /** 앞 턴에서 ♠Q가 나왔나(내가 선인 장면) */
  queenOut?: boolean;
}

type Quiz = Extract<HeartsLesson["steps"][number], { kind: "quiz" }>;

export interface SceneQuiz {
  scene: TrickScene;
  quiz: Quiz;
  /** 보기가 카드 묶음이면 보기마다의 카드(시험이 엔진 결과와 맞춘다) */
  choices?: Card[][];
}

export function seatOf(scene: TrickScene, index: number): number {
  return (scene.leader + index) % SEAT_NAMES.length;
}

export function trickOf(scene: TrickScene, cards = scene.plays): Trick {
  return {
    leader: scene.leader,
    plays: cards.map((card, i) => ({ seat: seatOf(scene, i), card })),
  };
}

/** 장면 그림용(배우기 화면의 `Scene`이 그린다) */
export function toScenario(scene: TrickScene): HeartsScenario {
  return {
    phase: "play",
    leader: scene.leader,
    trick: [...scene.plays],
    hands: [scene.hand ? [...scene.hand] : [], [], [], []],
    ...(scene.heartsBroken ? { heartsBroken: true } : {}),
  };
}

const names = (cards: readonly Card[]) => cards.map(cardLabel).join("·");
const suitWord = (suit: Suit) => SUIT_NAME[suit];
const highest = (cards: readonly Card[]) =>
  [...cards].sort((a, b) => rankPower(b) - rankPower(a))[0] as Card;

/** 보기 가운데 맞는 것이 하나뿐이면 그 번호. 아니면 -1(퀴즈 시험이 잡는다) */
function onlyIndex(flags: readonly boolean[]): number {
  const hits = flags.flatMap((f, i) => (f ? [i] : []));
  return hits.length === 1 ? (hits[0] as number) : -1;
}

function sameSet(a: readonly Card[], b: readonly Card[]): boolean {
  return a.length === b.length && a.every((c) => b.includes(c));
}

/** 다 낸 턴을 엔진으로 읽은 결과: 먹는 자리와 점수 */
export function trickResult(scene: TrickScene) {
  const winner = trickWinner(trickOf(scene));
  return { winner, points: pointsOf(scene.plays, RULES) };
}

/** 다 낸 턴의 해설: 선 무늬 → 가장 높은 카드를 낸 사람 → 버린 카드 → 점수 */
function trickExplain(scene: TrickScene): string {
  const { winner, points } = trickResult(scene);
  const suit = suitOf(scene.plays[0] as Card) as Suit;
  const winCard = scene.plays.find(
    (_, i) => seatOf(scene, i) === winner,
  ) as Card;
  const discards = scene.plays.filter((c) => suitOf(c) !== suit);
  const penalty = scene.plays.filter(isPenaltyCard);
  return [
    `선 무늬는 ${copula(suitWord(suit))}.`,
    `${suitWord(suit)} 가운데 가장 높은 ${obj(cardLabel(winCard))} 낸 ${subj(SEAT_NAMES[winner] as string)} 먹어요.`,
    discards.length > 0
      ? `${topic(names(discards))} 선 무늬가 아니라서 이기지 못해요.`
      : "",
    penalty.length > 0
      ? `${subj(names(penalty))} 들어 있어서 ${points}점이에요.`
      : "점수 카드가 없어서 0점이에요.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 「누가 먹나」: 보기는 네 자리 이름(자리 번호 = 보기 번호) */
function winnerQuiz(scene: TrickScene): SceneQuiz {
  return {
    scene,
    quiz: {
      kind: "quiz",
      question: `${subj(SEAT_NAMES[scene.leader] as string)} 선인 턴이에요. 네 사람이 모두 냈어요. 이 턴은 누가 먹을까요?`,
      scene: toScenario(scene),
      options: [...SEAT_NAMES],
      answer: trickResult(scene).winner,
      explain: trickExplain(scene),
    },
  };
}

/** 「몇 점을 먹나」: 이 턴을 먹은 사람이 받는 점수 */
function pointsQuiz(scene: TrickScene, options: readonly number[]): SceneQuiz {
  const labels = options.map((p) => `${p}점`);
  return {
    scene,
    quiz: {
      kind: "quiz",
      question: `${scene.heartsBroken ? "하트가 깨진 뒤예요. " : ""}${subj(SEAT_NAMES[scene.leader] as string)} 선인 턴이에요. 이 턴을 먹는 사람은 몇 점을 받을까요?`,
      scene: toScenario(scene),
      options: labels,
      // 점수 보기는 작은 것부터(화면에서 차례를 깨지 않는다)
      ordered: true,
      answer: labels.indexOf(`${trickResult(scene).points}점`),
      explain: trickExplain(scene),
    },
  };
}

/** 장면에서 내가 지금 낼 수 있는 카드(엔진 `playableCards`) */
export function playableIn(scene: TrickScene): Card[] {
  const hand = scene.hand ?? [];
  return playableCards(
    RULES,
    hand,
    trickOf(scene),
    scene.first ? 0 : 13 - hand.length,
    scene.heartsBroken ?? false,
  );
}

/** 낼 수 있는 카드를 정하는 규칙 갈래(해설 첫 문장과 「모든 경우」 시험이 쓴다) */
export type PlayCase =
  | "leadBroken"
  | "leadClosed"
  | "leadOnlyHearts"
  | "follow"
  | "void"
  | "firstVoidSafe"
  | "firstVoidOnlyPenalty";

export function playCaseOf(scene: TrickScene): PlayCase {
  const hand = scene.hand ?? [];
  const lead = scene.plays[0];
  // 아직 아무도 내지 않았으면 내가 선이다
  if (lead === undefined) {
    if (scene.heartsBroken) return "leadBroken";
    return hand.every(isHeart) ? "leadOnlyHearts" : "leadClosed";
  }
  const suit = suitOf(lead);
  if (hand.some((c) => suitOf(c) === suit)) return "follow";
  if (!scene.first) return "void";
  return hand.some((c) => !isPenaltyCard(c))
    ? "firstVoidSafe"
    : "firstVoidOnlyPenalty";
}

function playRule(scene: TrickScene): string {
  const lead = scene.plays[0];
  const suit = lead ? suitWord(suitOf(lead) as Suit) : "";
  switch (playCaseOf(scene)) {
    case "leadBroken":
      return "앞에서 하트가 나와 이미 깨졌어요. 하트가 깨진 뒤에는 선일 때도 아무 카드나 낼 수 있어요.";
    case "leadClosed":
      return scene.queenOut
        ? "스페이드 Q가 나온 것은 하트가 깨진 것이 아니에요. 아직 하트로 턴을 시작할 수 없어요."
        : "아직 하트가 깨지지 않아서 하트로 턴을 시작할 수 없어요.";
    case "leadOnlyHearts":
      return "아직 하트가 깨지지 않았지만, 손에 하트밖에 없으면 예외로 하트를 낼 수 있어요.";
    case "follow":
      return `손에 ${subj(suit)} 있으면 ${suit}만 낼 수 있어요. 다른 무늬는 버릴 수 없어요.`;
    case "void":
      return `손에 ${subj(suit)} 없으면 아무 카드나 버릴 수 있어요.`;
    case "firstVoidSafe":
      return `첫 턴에는 ${subj(suit)} 없어도 하트와 스페이드 Q를 버릴 수 없어요.`;
    case "firstVoidOnlyPenalty":
      return "첫 턴이지만 손에 하트와 스페이드 Q밖에 없어서 예외로 무엇이든 낼 수 있어요.";
  }
}

/** 「낼 수 있는 카드는?」: 보기는 카드 묶음, 엔진이 낸 묶음과 같은 보기가 답 */
function playQuiz(
  scene: TrickScene,
  question: string,
  options: readonly { label: string; cards: Card[] }[],
): SceneQuiz {
  const playable = playableIn(scene);
  const hand = scene.hand ?? [];
  return {
    scene,
    choices: options.map((o) => o.cards),
    quiz: {
      kind: "quiz",
      question,
      scene: toScenario(scene),
      options: options.map((o) => o.label),
      answer: onlyIndex(options.map((o) => sameSet(o.cards, playable))),
      explain: `${playRule(scene)} 그래서 ${
        playable.length === hand.length
          ? `${hand.length}장 모두`
          : `${names(playable)}만`
      } 낼 수 있어요.`,
    },
  };
}

/** 내가 `card`를 내면 이 턴을 먹나(내가 마지막에 내는 장면) */
export function winsWith(scene: TrickScene, card: Card): boolean {
  return trickWinner(trickOf(scene, [...scene.plays, card])) === 0;
}

/** 지금까지 낸 카드 가운데 이기고 있는 카드 */
function leadingCard(scene: TrickScene): Card {
  const trick = trickOf(scene);
  const seat = trickWinner(trick);
  return trick.plays.find((p) => p.seat === seat)?.card as Card;
}

/** 마지막 자리 아래로 피하기: 먹지 않는 카드 묶음을 고른다 */
function duckQuiz(
  scene: TrickScene,
  options: readonly { label: string; cards: Card[] }[],
): SceneQuiz {
  const playable = playableIn(scene);
  const safe = playable.filter((c) => !winsWith(scene, c));
  const top = leadingCard(scene);
  const suit = suitWord(suitOf(top) as Suit);
  const points = pointsOf(scene.plays, RULES);
  return {
    scene,
    choices: options.map((o) => o.cards),
    quiz: {
      kind: "quiz",
      question: `${scene.heartsBroken ? "하트가 깨진 뒤예요. " : ""}내가 마지막으로 내요. 지금까지 나온 카드에 ${points}점이 들어 있어요. 내면 이 턴을 먹지 않는 카드를 모두 고르면?`,
      scene: toScenario(scene),
      options: options.map((o) => o.label),
      answer: onlyIndex(options.map((o) => sameSet(o.cards, safe))),
      explain: [
        `지금 가장 높은 ${suit} 카드는 ${copula(cardLabel(top))}.`,
        safe.length > 0
          ? `${topic(names(safe))} 그보다 낮아서 내도 먹지 않아요.`
          : `내 ${suit} 카드는 모두 그보다 높아서 무엇을 내도 먹어요.`,
        safe.length > 1
          ? `${safe.length === 2 ? "둘 다" : "모두"} 아래로 피하기예요. 그 가운데 가장 높은 ${ro(cardLabel(highest(safe)))} 피하면 높은 카드를 먼저 털어 낼 수 있어서, 많이 해 본 사람들이 권하는 요령이에요.`
          : safe.length === 0
            ? `어차피 먹는다면 가장 높은 ${ro(cardLabel(highest(playable)))} 먹어서 높은 카드를 털어 내라고 많이 해 본 사람들이 권해요.`
            : "",
      ]
        .filter(Boolean)
        .join(" "),
    },
  };
}

/**
 * 점수 없는 턴을 마지막 자리에서 높은 카드로 먹으면 몇 점인가.
 * 내 선 무늬 카드가 모두 이기는(어차피 먹는) 장면만 쓴다. 아니면 만들 때 실패한다
 */
function cleanTakeQuiz(scene: TrickScene, card: Card): SceneQuiz {
  const points = pointsOf([...scene.plays, card], RULES);
  const playable = playableIn(scene);
  if (!playable.every((c) => winsWith(scene, c)))
    throw new Error("점수 없는 턴 퀴즈: 피할 카드가 있는 장면");
  const top = leadingCard(scene);
  const suit = suitWord(suitOf(top) as Suit);
  const options = ["0점", "1점", "13점"];
  return {
    scene,
    quiz: {
      kind: "quiz",
      question: `내가 마지막으로 내요. ${ro(cardLabel(card))} 이 턴을 먹으면 몇 점을 받을까요?`,
      scene: toScenario(scene),
      options,
      ordered: true,
      answer: options.indexOf(`${points}점`),
      explain: `내 ${suit} 카드는 모두 ${cardLabel(top)}보다 높아서 어차피 먹어요. 점수 카드가 없는 턴이라 ${ro(cardLabel(card))} 먹어도 ${points}점이에요. 내가 마지막이라 뒤에 더 높은 카드가 나올 일도 없으니, 가장 높은 카드를 털어 낼 좋은 기회예요. 먹은 사람은 다음 턴의 선이 되어 남보다 먼저 카드를 내야 해요.`,
    },
  };
}

/**
 * 뒤에 낼 사람이 남았을 때: 뒤 두 사람이 아직 안 나온 어떤 카드를 내든 먹지 않는가.
 * 아직 안 나온 카드에서 두 장을 고르는 모든 경우를 엔진 `trickWinner`로 본다
 */
export function surelySafe(scene: TrickScene, card: Card): boolean {
  const seen = new Set([...scene.plays, ...(scene.hand ?? [])]);
  const unseen = heartsDeck().filter((c) => !seen.has(c));
  for (const x of unseen)
    for (const y of unseen) {
      if (x === y) continue;
      const cards = [...scene.plays, card, x, y];
      if (trickWinner(trickOf(scene, cards)) === 0) return false;
    }
  return true;
}

function secondSeatQuiz(
  scene: TrickScene,
  options: readonly { label: string; cards: Card[] }[],
): SceneQuiz {
  const playable = playableIn(scene);
  const safe = playable.filter((c) => surelySafe(scene, c));
  const unsure = playable.filter((c) => !safe.includes(c));
  const top = leadingCard(scene);
  const behind = SEAT_NAMES.slice(1, 1 + (3 - scene.plays.length)).join("·");
  return {
    scene,
    choices: options.map((o) => o.cards),
    quiz: {
      kind: "quiz",
      question: `내 뒤에 ${subj(behind)} 아직 내지 않았어요. 뒤에서 무엇을 내든 이 턴을 먹지 않는 카드를 모두 고르면?`,
      scene: toScenario(scene),
      options: options.map((o) => o.label),
      answer: onlyIndex(options.map((o) => sameSet(o.cards, safe))),
      explain: [
        `지금 가장 높은 카드는 ${copula(cardLabel(top))}. 뒤에서 더 높은 카드가 나올 수는 있어도, 이기고 있는 카드가 낮아지지는 않아요.`,
        `그래서 ${cardLabel(top)}보다 낮은 ${obj(names(safe))} 내면 뒤에서 무엇이 나와도 먹지 않아요.`,
        unsure.length > 0
          ? `${topic(names(unsure))} 뒤에서 더 높은 ${subj(suitWord(suitOf(top) as Suit))} 나오면 피하고, 안 나오면 먹어요.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    },
  };
}

const set = (...cards: Card[]) => ({ label: names(cards), cards });

// ── 1단원 「하트는 어떤 게임?」: 누가 먹나·몇 점·낼 수 있는 카드 ──────────────

/** 누가 먹나 넷: 따라 낸 사람이 먹음·선이 그대로 먹음·버린 높은 카드는 못 이김·내가 먹음 */
export const WINNER_QUIZZES: readonly SceneQuiz[] = [
  winnerQuiz({ leader: 1, plays: ["D5", "DK", "D3", "D9"] }),
  winnerQuiz({ leader: 3, plays: ["C10", "C4", "C7", "C5"] }),
  winnerQuiz({ leader: 0, plays: ["C6", "SA", "C9", "C3"] }),
  winnerQuiz({ leader: 2, plays: ["S5", "HA", "SJ", "S8"] }),
];

/** 몇 점 셋: 하트만·스페이드 Q만·둘 다 */
export const POINTS_QUIZZES: readonly SceneQuiz[] = [
  pointsQuiz({ leader: 1, plays: ["D4", "HK", "DJ", "H3"] }, [1, 2, 13]),
  pointsQuiz({ leader: 0, plays: ["S9", "SQ", "SK", "S2"] }, [0, 1, 13]),
  pointsQuiz({ leader: 3, plays: ["CJ", "CQ", "SQ", "H7"] }, [1, 13, 14]),
];

const FIRST_TRICK = ["C2", "C5", "CK"] as Card[];

/** 낼 수 있는 카드 넷: 따라 내기·무늬가 없을 때·첫 턴 무늬가 없을 때·첫 턴 점수 카드뿐일 때 */
export const PLAY_QUIZZES: readonly SceneQuiz[] = [
  playQuiz(
    { leader: 1, plays: ["D7", "D2", "DQ"], hand: ["D4", "D10", "HA", "C3"] },
    "다이아몬드 턴이에요. 내 손패에서 낼 수 있는 카드는?",
    [
      set("D4", "D10"),
      set("HA", "C3"),
      { label: "넷 모두", cards: ["D4", "D10", "HA", "C3"] },
    ],
  ),
  playQuiz(
    { leader: 2, plays: ["D6", "D8"], hand: ["SQ", "H5", "C8"] },
    "첫 턴이 아닌 다이아몬드 턴인데 나는 다이아몬드가 없어요. 낼 수 있는 카드는?",
    [
      set("C8"),
      set("SQ", "C8"),
      { label: "셋 모두", cards: ["SQ", "H5", "C8"] },
    ],
  ),
  playQuiz(
    {
      leader: 1,
      plays: FIRST_TRICK,
      first: true,
      hand: [
        "D3",
        "D8",
        "S4",
        "SQ",
        "H2",
        "H3",
        "H4",
        "H6",
        "H7",
        "H9",
        "H10",
        "HJ",
        "HQ",
      ],
    },
    "첫 턴이에요. 나는 클로버가 없어요. 낼 수 있는 카드는?",
    [
      set("D3", "D8", "S4"),
      set("D3", "D8", "S4", "SQ"),
      {
        label: "13장 모두",
        cards: [
          "D3",
          "D8",
          "S4",
          "SQ",
          "H2",
          "H3",
          "H4",
          "H6",
          "H7",
          "H9",
          "H10",
          "HJ",
          "HQ",
        ],
      },
    ],
  ),
  playQuiz(
    {
      leader: 1,
      plays: FIRST_TRICK,
      first: true,
      hand: [
        "SQ",
        "H2",
        "H3",
        "H4",
        "H5",
        "H6",
        "H7",
        "H8",
        "H9",
        "H10",
        "HJ",
        "HQ",
        "HK",
      ],
    },
    "첫 턴이에요. 나는 클로버가 없고 스페이드 Q와 하트뿐이에요. 낼 수 있는 카드는?",
    [
      { label: "스페이드 Q만", cards: ["SQ"] },
      {
        label: "하트만",
        cards: [
          "H2",
          "H3",
          "H4",
          "H5",
          "H6",
          "H7",
          "H8",
          "H9",
          "H10",
          "HJ",
          "HQ",
          "HK",
        ],
      },
      {
        label: "13장 모두",
        cards: [
          "SQ",
          "H2",
          "H3",
          "H4",
          "H5",
          "H6",
          "H7",
          "H8",
          "H9",
          "H10",
          "HJ",
          "HQ",
          "HK",
        ],
      },
    ],
  ),
];

// ── 3단원 「스페이드 Q와 하트 깨기」: 선일 때 낼 수 있는 카드·하트 턴 점수·아래로 피하기 ──

/** 내가 선인 장면: 앞 턴까지 나온 점수 카드만 알려 주고 하트가 깨졌는지는 말하지 않는다 */
function leadQuiz(
  scene: Omit<TrickScene, "leader" | "plays"> & { hand: Card[] },
  before: string,
  options: readonly { label: string; cards: Card[] }[],
): SceneQuiz {
  return playQuiz(
    { ...scene, leader: 0, plays: [] },
    `내가 선이에요. ${before} 낼 수 있는 카드는?`,
    options,
  );
}

/**
 * 선일 때 낼 수 있는 카드 넷: 하트가 깨지기 전·깨진 뒤·♠Q만 나온 뒤·손에 하트뿐일 때.
 * 장면은 엔진으로 둔 판에서 골랐다(`tutorial-tricks.test.ts` `LEAD_ORIGINS`)
 */
export const LEAD_QUIZZES: readonly SceneQuiz[] = [
  leadQuiz(
    { hand: ["D4", "D6", "H4", "HQ", "HA"] },
    "앞 턴까지 점수 카드는 한 장도 나오지 않았어요.",
    [
      set("D4", "D6"),
      set("H4", "HQ", "HA"),
      { label: "5장 모두", cards: ["D4", "D6", "H4", "HQ", "HA"] },
    ],
  ),
  leadQuiz(
    { hand: ["S4", "SQ", "H3", "H9"], heartsBroken: true },
    "앞 턴까지 점수 카드는 하트 두 장만 나왔어요.",
    [
      set("S4", "SQ"),
      set("H3", "H9"),
      { label: "4장 모두", cards: ["S4", "SQ", "H3", "H9"] },
    ],
  ),
  leadQuiz(
    { hand: ["D6", "DJ", "H5", "H6", "HK"], queenOut: true },
    "앞 턴까지 점수 카드는 스페이드 Q만 나왔어요.",
    [
      set("D6", "DJ"),
      set("H5", "H6", "HK"),
      { label: "5장 모두", cards: ["D6", "DJ", "H5", "H6", "HK"] },
    ],
  ),
  leadQuiz(
    { hand: ["H4", "H7", "H8", "H10", "HK"] },
    "앞 턴까지 점수 카드는 한 장도 나오지 않았어요.",
    [
      { label: "가장 낮은 ♥4만", cards: ["H4"] },
      { label: "5장 모두", cards: ["H4", "H7", "H8", "H10", "HK"] },
      { label: "낼 카드가 없어요", cards: [] },
    ],
  ),
];

/** 하트가 깨진 뒤 하트 턴: 네 장이 모두 점수 */
export const HEART_LEAD_QUIZ: SceneQuiz = pointsQuiz(
  { leader: 2, plays: ["H5", "H9", "H2", "H4"], heartsBroken: true },
  [1, 4, 13],
);

/**
 * 아래로 피하기 다섯: 마지막 자리(낮은 카드 여럿·한 장·없음, 점수 없는 턴), 뒤에 낼 사람이 남은 자리
 */
export const DUCK_QUIZZES: readonly SceneQuiz[] = [
  duckQuiz(
    { leader: 1, plays: ["D9", "HQ", "D5"], hand: ["D2", "D6", "D10", "DK"] },
    [set("D2"), set("D2", "D6"), set("D2", "D6", "D10")],
  ),
  duckQuiz(
    {
      leader: 1,
      plays: ["H6", "HJ", "H4"],
      hand: ["H9", "HQ", "HA"],
      heartsBroken: true,
    },
    [set("H9"), set("H9", "HQ"), { label: "없어요", cards: [] }],
  ),
  duckQuiz({ leader: 1, plays: ["C4", "C3", "H8"], hand: ["C9", "CJ", "CA"] }, [
    set("C9"),
    set("C9", "CJ"),
    { label: "없어요", cards: [] },
  ]),
  cleanTakeQuiz(
    { leader: 1, plays: ["C5", "C8", "C3"], hand: ["CA", "CK", "D7"] },
    "CA",
  ),
  secondSeatQuiz({ leader: 3, plays: ["D9"], hand: ["D4", "D7", "DJ"] }, [
    set("D4"),
    set("D4", "D7"),
    set("D4", "D7", "DJ"),
  ]),
];
