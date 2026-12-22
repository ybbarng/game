/*
 * 하트 중급 1 「남은 카드 세기」(docs/60-curriculum-hearts.md). 판 기록 표를 보고 못 본 카드, 남은 점수, 넘긴 카드의 자리를 센다.
 * 문제 장면은 컴퓨터끼리 둔 판에서 골랐고(count-scenes.ts), 정답·보기·풀이는 장면에서 계산한다(count-quiz.ts). 시험
 * (count-lessons.test.ts)이 엔진의 실제 손과 있을 수 있는 다른 판들로 정답을 따로 구해 견준다.
 */
import { isPenaltyCard } from "@game/hearts-engine";
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ro, subj, topic } from "@/lib/josa";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import {
  cardList,
  mixedText,
  subtractionText,
  suitCards,
  suitRo,
  suitSubj,
} from "@/tutorial/record-count";
import {
  higherThan,
  inSuit,
  lowerThan,
  playsOf,
} from "@/tutorial/trick-record";

import {
  type CountAsked,
  type CountConcept,
  countOptions,
  heldByOthers,
  penaltyPoints,
  pointsOut,
  receiverOf,
} from "./count-quiz";
import { COUNT_GAMES } from "./count-scenes";
import {
  atMyTurn,
  type HeartsGame,
  type HeartsScene,
  sceneOf,
} from "./hearts-record";
import { directionLabel } from "./terms";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

type Step = HeartsLesson["steps"][number];

const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

/* ---------- 풀이: 표에 보이는 사실만으로 셈을 따라간다 ---------- */

const receiverName = (scene: HeartsScene): string =>
  SEAT_NAMES[receiverOf(scene) ?? -1] ?? "";

/** 그 카드가 나온 턴과 낸 사람 */
const playOf = ({ record }: HeartsScene, card: Card) =>
  record.tricks
    .flatMap((t, i) => t.plays.map((p) => ({ ...p, turn: i + 1 })))
    .find((p) => p.card === card);

/** 내가 넘긴 카드 가운데 아직 나오지 않은 것 */
const keptCards = (scene: HeartsScene): Card[] =>
  (scene.record.passed ?? []).filter((c) => !playOf(scene, c));

function suitLine(scene: HeartsScene, suit: Suit): string {
  const { record } = scene;
  const kept = inSuit(keptCards(scene), suit);
  return join(
    subtractionText(suitCards(suit), 13, [
      {
        name: "나온 것",
        cards: inSuit(
          playsOf(record).map((p) => p.card),
          suit,
        ),
      },
      { name: "내 손", cards: inSuit(record.hand, suit) },
    ]),
    mixedText(record, suit),
    kept.length > 0
      ? `내가 ${receiverName(scene)}에게 넘긴 ${cardList(kept)}도 아직 나오지 않았으니 빼지 않아요.`
      : "",
  );
}

function pointsLine(scene: HeartsScene): string {
  const { record } = scene;
  const turns = record.tricks.flatMap((t, i) => {
    const cards = t.plays.map((p) => p.card).filter(isPenaltyCard);
    return cards.length > 0
      ? [{ turn: i + 1, cards, ended: t.winner !== null }]
      : [];
  });
  const out = pointsOut(scene);
  const now = turns.find((t) => !t.ended);
  const own = record.hand.filter(isPenaltyCard);
  return join(
    `나온 점수는 ${ro(turns.map((t) => `${t.turn}턴 ${penaltyPoints(t.cards)}점(${cardList(t.cards)})`).join(", "))} 모두 ${out}점이에요.`,
    `그래서 26 − ${out} = ${26 - out}점이 남았어요.`,
    now
      ? `${now.turn}턴은 아직 끝나지 않았지만, 낸 카드는 이미 나온 것이에요.`
      : "",
    own.length > 0
      ? `내 손의 ${topic(cardList(own))} 아직 나오지 않았으니 남은 점수에 들어 있어요.`
      : "",
  );
}

/** 카드 한 장이 어디에 있는지 */
function placeLine(scene: HeartsScene, card: Card): string {
  const { record } = scene;
  const name = cardLabel(card);
  const passed = record.passed?.includes(card) ?? false;
  const to = receiverName(scene);
  const play = playOf(scene, card);
  if (play) {
    const who = play.seat === 0 ? "내가" : subj(SEAT_NAMES[play.seat] ?? "");
    return passed
      ? `${topic(name)} 내가 ${to}에게 넘긴 카드지만, ${play.turn}턴에 ${who} 냈어요.`
      : `${topic(name)} ${play.turn}턴에 ${who} 냈어요.`;
  }
  if (record.hand.includes(card)) return `${topic(name)} 내 손에 있어요.`;
  if (passed)
    return `${topic(name)} 내가 ${to}에게 넘겼고 아직 나오지 않았어요.`;
  return `${topic(name)} 아직 못 봤어요.`;
}

function whereLine(scene: HeartsScene, card: Card): string {
  const { view, record } = scene;
  const name = cardLabel(card);
  const place = placeLine(scene, card);
  const play = playOf(scene, card);
  if (play) {
    const lead = record.tricks[play.turn - 1]?.leadSuit;
    return join(
      place,
      lead && lead !== suitOf(card)
        ? `${suitRo(SUIT_SYMBOL[lead])} 시작한 턴에 버린 카드예요.`
        : "",
      "한 번 나온 카드는 누구 손에도 없어요.",
    );
  }
  if (record.hand.includes(card))
    return join(place, "다른 사람에게 있을 수 없어요.");
  if (record.passed?.includes(card))
    return `이번 판은 ${ro(directionLabel(view.direction))} 넘기는 판이라, 내 카드 3장은 ${subj(receiverName(scene))} 받았어요. ${topic(name)} 내가 넘긴 카드이고 아직 나오지 않았으니 ${receiverName(scene)} 손에 있어요.`;
  const led = record.tricks.flatMap((t, i) =>
    t.leadSuit === suitOf(card) ? [`${i + 1}턴`] : [],
  );
  const suit = SUIT_SYMBOL[suitOf(card) as Suit];
  return join(
    `${topic(name)} 나온 적이 없고 내 손에도 없어요.`,
    led.length > 0
      ? `${led.join("·")}에 ${suitRo(suit)} 시작했지만 ${topic(name)} 나오지 않았어요.`
      : "",
    record.passed
      ? `내가 넘긴 카드는 ${cardList(record.passed)}뿐이에요.`
      : "이번 판은 카드를 넘기지 않아서 넘긴 기록도 없어요.",
    "이 표로는 누구 손에 있는지 알 수 없어요.",
  );
}

function receiverLine(scene: HeartsScene, card: Card): string {
  return `이번 판은 ${ro(directionLabel(scene.view.direction))} 넘겼어요. 내 왼쪽은 바로 다음 차례인 민준, 맞은편은 서연, 오른쪽은 지호예요. 그래서 ${topic(cardLabel(card))} ${receiverName(scene)} 손에 있어요.`;
}

function keptLine(scene: HeartsScene): string {
  const cards = scene.record.passed ?? [];
  const kept = keptCards(scene);
  const gone = cards.flatMap((c) => {
    const play = playOf(scene, c);
    return play ? [`${topic(cardLabel(c))} ${play.turn}턴`] : [];
  });
  return `내가 ${receiverName(scene)}에게 넘긴 카드는 ${copula(cardList(cards))}. ${gone.join(", ")}에 나왔으니, 남은 것은 ${copula(cardList(kept))}.`;
}

/** 그 카드보다 높은(낮은) 카드를 나온 것(턴 번호와 함께)·내 손·내가 넘긴 것으로 나눠 짚는다 */
function rankLine(scene: HeartsScene, card: Card, side: "higher" | "lower") {
  const cards = side === "higher" ? higherThan(card) : lowerThan(card);
  const held = heldByOthers(scene, cards);
  const word = side === "higher" ? "높은" : "낮은";
  const out = cards.flatMap((c) => {
    const play = playOf(scene, c);
    return play ? [`${cardLabel(c)}(${play.turn}턴)`] : [];
  });
  const mine = cards.filter((c) => scene.record.hand.includes(c));
  const kept = keptCards(scene).filter((c) => cards.includes(c));
  return join(
    `${cardLabel(card)}보다 ${word} 카드는 ${copula(cardList(cards))}.`,
    out.length > 0 ? `나온 것은 ${copula(out.join("·"))}.` : "",
    mine.length > 0 ? `내 손에 있는 것은 ${copula(cardList(mine))}.` : "",
    ...kept.map((c) => placeLine(scene, c)),
    held.length === 0
      ? `그래서 남의 손에는 ${word} 카드가 없어요.`
      : `그래서 못 본 것은 ${copula(cardList(held))}.`,
  );
}

function leadLine(scene: HeartsScene, card: Card): string {
  const name = cardLabel(card);
  const suit = suitOf(card) as Suit;
  const higher = heldByOthers(scene, higherThan(card));
  const lower = heldByOthers(scene, lowerThan(card));
  const mine = higherThan(card).filter((c) => scene.record.hand.includes(c));
  const own =
    higher.length === 0 && mine.length > 0
      ? `${topic(cardList(mine))} 내 손에 있어서 남이 낼 수 없어요.`
      : "";
  if (higher.length + lower.length === 0)
    return join(
      `${suitCards(suit)} 13장은 모두 나왔거나 내 손에 있어서, 남의 손에는 없어요.`,
      `세 사람 모두 다른 무늬를 버려야 하니 내가 먹어요.`,
      mixedText(scene.record, suit),
    );
  const facts =
    higher.length === 0
      ? `높은 것은 없고, 낮은 것은 ${copula(cardList(lower))}.`
      : lower.length === 0
        ? `낮은 것은 없고, 높은 것은 ${copula(cardList(higher))}.`
        : `높은 것은 ${cardList(higher)}, 낮은 것은 ${copula(cardList(lower))}.`;
  const end =
    higher.length === 0
      ? `아무도 ${name}보다 높은 카드를 낼 수 없으니 내가 먹어요.`
      : lower.length === 0
        ? `${suitSubj(SUIT_SYMBOL[suit])} 있는 사람은 따라 내야 하고, 낼 카드가 모두 ${name}보다 높아서 내가 먹지 않아요.`
        : "누가 높은 카드를 내면 피하고, 아무도 높은 카드를 내지 않으면 내가 먹어요.";
  return join(
    `못 본 ${suitCards(suit)} 가운데 ${name}보다 ${facts}`,
    own,
    end,
    mixedText(scene.record, suit),
  );
}

export function explainOf(scene: HeartsScene, asked: CountAsked): string {
  switch (asked.kind) {
    case "suit":
      return suitLine(scene, asked.suit);
    case "points":
      return pointsLine(scene);
    case "kept":
      return keptLine(scene);
    case "where":
      return whereLine(scene, asked.card);
    case "receiver":
      return receiverLine(scene, asked.card);
    case "higher":
    case "lower":
      return rankLine(scene, asked.card, asked.kind);
    case "lead":
      return leadLine(scene, asked.card);
  }
}

function questionOf(scene: HeartsScene, asked: CountAsked): string {
  switch (asked.kind) {
    case "suit":
      return `아직 못 본 ${topic(`**${suitCards(asked.suit)}**`)} 몇 장일까요?`;
    case "points":
      return "아직 나오지 않은 점수는 **몇 점**일까요?";
    case "kept":
      return `내가 넘긴 3장 가운데 아직 ${receiverName(scene)} 손에 있는 것은?`;
    case "where":
      return `${topic(`**${cardLabel(asked.card)}**`)} 어디에 있을까요?`;
    case "receiver":
      return `내가 넘긴 ${topic(`**${cardLabel(asked.card)}**`)} 아직 받은 사람 손에 있어요. 누구일까요?`;
    case "higher":
    case "lower":
      return `내 손의 **${cardLabel(asked.card)}**보다 ${asked.kind === "higher" ? "높은" : "낮은"} ${suitCards(suitOf(asked.card) as Suit)} 가운데 아직 못 본 것은?`;
    case "lead":
      return `내가 선이에요. ${obj(`**${cardLabel(asked.card)}**`)} 내면 이 턴을 내가 먹을까요?`;
  }
}

/* ---------- 문제 ---------- */

export interface CountProblem {
  concept: CountConcept;
  asked: CountAsked;
  game: HeartsGame;
}

const problem = (
  game: keyof typeof COUNT_GAMES,
  turn: number,
  concept: CountConcept,
  asked: CountAsked,
): CountProblem => ({
  concept,
  asked,
  game: atMyTurn(COUNT_GAMES[game], turn),
});

/** 설명 쪽마다 이어지는 문제 */
export const COUNT_PROBLEMS = {
  suit: [
    problem("noneA", 3, "hand", { kind: "suit", suit: "S" }),
    problem("acrossB", 6, "mixed", { kind: "suit", suit: "C" }),
    problem("rightA", 4, "hand", { kind: "suit", suit: "C" }),
    problem("rightA", 9, "mixed", { kind: "suit", suit: "H" }),
  ],
  passed: [
    problem("leftB", 5, "passed", { kind: "where", card: "DA" }),
    problem("rightB", 5, "direction", { kind: "receiver", card: "HA" }),
    problem("acrossA", 4, "direction", { kind: "receiver", card: "DQ" }),
    problem("rightA", 6, "gone", { kind: "where", card: "SK" }),
    problem("leftB", 8, "gone", { kind: "kept" }),
    problem("leftC", 3, "unknown", { kind: "where", card: "CA" }),
    problem("leftA", 5, "passed", { kind: "suit", suit: "S" }),
  ],
  queen: [
    problem("acrossC", 5, "direction", { kind: "receiver", card: "SQ" }),
    problem("leftA", 4, "passed", { kind: "where", card: "SQ" }),
    problem("noneB", 5, "unknown", { kind: "where", card: "SQ" }),
    problem("noneA", 5, "hand", { kind: "where", card: "SQ" }),
    problem("acrossD", 5, "unknown", { kind: "where", card: "SQ" }),
    problem("acrossD", 7, "mixed", { kind: "where", card: "SQ" }),
  ],
  points: [
    problem("leftA", 7, "queen", { kind: "points" }),
    problem("acrossA", 7, "own", { kind: "points" }),
    problem("noneB", 8, "current", { kind: "points" }),
  ],
  ranks: [
    problem("noneA", 8, "mixed", { kind: "higher", card: "HQ" }),
    problem("leftB", 5, "passed", { kind: "higher", card: "S10" }),
    problem("rightA", 6, "hand", { kind: "higher", card: "D9" }),
    problem("acrossB", 4, "hand", { kind: "lower", card: "S9" }),
    problem("leftA", 9, "mixed", { kind: "higher", card: "DQ" }),
  ],
  lead: [
    problem("noneB", 3, "hand", { kind: "lead", card: "CQ" }),
    problem("noneC", 8, "both", { kind: "lead", card: "H10" }),
    problem("rightA", 8, "mixed", { kind: "lead", card: "D3" }),
    problem("leftB", 8, "hand", { kind: "lead", card: "C5" }),
  ],
} satisfies Record<string, CountProblem[]>;

/** 시험이 문제의 장면과 개념을 읽는 곳 */
export const COUNT_STEP_DATA = new Map<
  Step,
  CountProblem & { scene: HeartsScene }
>();

function quizStep(problem: CountProblem): Step {
  const scene = sceneOf(problem.game);
  const { options, answer, ordered } = countOptions(scene, problem.asked);
  const step: Step = {
    kind: "quiz",
    question: questionOf(scene, problem.asked),
    record: scene.record,
    options,
    answer,
    ...(ordered ? { ordered } : {}),
    explain: explainOf(scene, problem.asked),
  };
  COUNT_STEP_DATA.set(step, { ...problem, scene });
  return step;
}

/* ---------- 단원 ---------- */

/** 설명 쪽이 표로 보이는 장면(표준 판 하나를 턴을 바꿔 가며 쓴다) */
export const exampleAt = (turn: number): HeartsScene =>
  sceneOf(atMyTurn(COUNT_GAMES.example, turn));

function buildSteps(): Step[] {
  const early = exampleAt(6);
  const late = exampleAt(9);
  return [
    {
      kind: "explain",
      title: "지난 턴 기록 읽기",
      body: [
        "한 줄이 한 턴이에요. 맨 처음 낸 카드 위에는 「선」이 있고, 그 턴을 먹은 사람의 카드에는 노란 테두리가 있어요. 마지막 줄이 다 차지 않았으면 지금 하고 있는 턴이에요.",
        "점수 카드인 하트와 ♠Q는 분홍 바탕이에요. 표 아래에는 내 손과 내가 넘긴 카드가, 표 위에는 넘긴 방향이 있어요.",
        "네 사람이 둘러앉아 나 → 민준 → 서연 → 지호 차례로 내요. 내 왼쪽은 바로 다음 차례인 **민준**, 맞은편은 **서연**, 오른쪽은 **지호**예요. 이 판은 오른쪽으로 넘겼으니 내가 넘긴 카드는 지호가 받았어요.",
        "턴을 먹은 사람은 그 턴의 네 장을 손에 넣지 않고 옆에 따로 모아 둬요. 그래서 **한 번 나온 카드는 다시 나오지 않아요.**",
        "나온 적도 없고 내 손에도 없는 카드를 **못 본 카드**라고 할게요. 내가 넘긴 카드도 아직 나오지 않았으면 못 본 카드예요. 카드 52장을 네 사람이 모두 나눠 가지니, 못 본 카드는 **모두 다른 세 사람 손에** 있어요.",
      ],
      record: early.record,
    },
    {
      kind: "explain",
      title: "무늬 세기",
      body: [
        "무늬마다 13장이 있어요. **13에서 나온 것과 내 손에 있는 것을 빼면** 못 본 장수예요. 넘기기에서 받은 3장도 이제 내 손이에요.",
        "다른 무늬로 시작한 턴도 살펴봐요. 선 무늬가 없는 사람이 버린 카드가 섞여 있어요.",
        `이 판의 ♥를 세어 볼게요. ${suitLine(early, "H")}`,
      ],
      record: early.record,
    },
    ...COUNT_PROBLEMS.suit.map(quizStep),
    {
      kind: "explain",
      title: "내가 넘긴 카드",
      body: [
        "내가 넘긴 3장은 아직 나오지 않았으면 **누구 손에 있는지 알아요.** 받은 사람이 낼 때까지 그 사람 손에 있어요.",
        "받은 사람은 넘긴 방향으로 알아요. 둘러앉은 자리로 봐서 **왼쪽이면 민준, 맞은편이면 서연, 오른쪽이면 지호**예요.",
        `받은 사람이 낸 카드는 빼요. 이 판을 볼게요. ${keptLine(late)}`,
        "내가 넘기지 않은 카드는 넘긴 기록만으로는 누구 손에 있는지 몰라요. 넘기지 않는 판에서는 못 본 카드가 모두 그래요. 누가 어느 무늬를 따라 내지 않았는지 보면 알아낼 때도 있는데, 그 방법은 다음 단원에서 배워요.",
      ],
      record: late.record,
    },
    ...COUNT_PROBLEMS.passed.map(quizStep),
    {
      kind: "explain",
      title: "♠Q가 어디 있을까",
      body: [
        "♠Q는 한 장이 13점이라, 나왔는지부터 살펴봐요. 다른 무늬로 시작한 턴에 누가 버렸을 수도 있으니, 스페이드 턴만 보지 않아요.",
        `이 판이 그래요. ${whereLine(late, "SQ")}`,
        "아직 나오지 않았으면 내 손과 내가 넘긴 카드를 봐요. 내가 넘겼으면 받은 사람 손에 있어요. 내 손에도 넘긴 카드에도 없으면, 넘긴 기록만으로는 누구 손에 있는지 몰라요. 이때 좁혀 가는 방법도 다음 단원에서 배워요.",
        "♠Q가 이미 나왔으면 스페이드 턴을 먹어도 13점을 떠안을 걱정이 없어요. 아직 나오지 않았으면 ♠K와 ♠A를 조심해요.",
      ],
      record: late.record,
    },
    ...COUNT_PROBLEMS.queen.map(quizStep),
    {
      kind: "explain",
      title: "남은 점수",
      body: [
        "한 판의 점수는 하트 13장이 13점, ♠Q가 13점이라 모두 26점이에요. **26에서 나온 점수를 빼면** 남은 점수예요.",
        "지금 하고 있는 턴에 나온 점수도 빼요. 내 손에 있는 점수 카드는 앞으로 누군가 먹을 점수라 빼지 않아요.",
        `이 판을 볼게요. ${pointsLine(early)}`,
        "남은 점수가 0점이면 이제 무엇을 먹어도 괜찮아요. 많이 남았으면 아직 조심해야 해요.",
      ],
      record: early.record,
    },
    ...COUNT_PROBLEMS.points.map(quizStep),
    {
      kind: "explain",
      title: "더 높은 카드, 더 낮은 카드",
      body: [
        "내 카드 한 장을 놓고, 같은 무늬에서 그보다 **높은 카드와 낮은 카드** 가운데 못 본 것을 찾아요. 나온 것과 내 손에 있는 것은 빼요. 내가 넘긴 것은 아직 나오지 않았으면 받은 사람이 쥐고 있으니 빼지 않아요.",
        `이 판에서 내 손의 ◆9를 볼게요. ${rankLine(late, "D9", "higher")}`,
        rankLine(late, "D9", "lower"),
      ],
      record: late.record,
    },
    ...COUNT_PROBLEMS.ranks.map(quizStep),
    {
      kind: "explain",
      title: "내가 시작하면 먹을까",
      body: [
        "내가 선일 때 카드를 내기 전에, 그 무늬의 못 본 카드를 보면 먹을지 알 수 있어요.",
        "못 본 것 가운데 더 높은 카드가 없으면 **꼭 내가 먹어요.** 그 무늬가 남의 손에 아예 없을 때도 같아요.",
        "더 높은 카드만 있고 더 낮은 카드가 없으면 **절대 먹지 않아요.** 그 무늬가 있는 사람은 따라 내야 하고, 내는 카드가 모두 내 카드보다 높아요.",
        "둘 다 있으면 남이 어떤 카드를 내는지에 달렸어요.",
        `이 판에서 내가 ◆8로 시작하면 어떨까요? ${leadLine(exampleAt(8), "D8")}`,
      ],
      record: exampleAt(8).record,
    },
    ...COUNT_PROBLEMS.lead.map(quizStep),
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsCountLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-count",
      title: "남은 카드 세기",
      summary: "지난 턴 기록에서 못 본 카드와 남은 점수 세기",
    },
    buildSteps,
  );
