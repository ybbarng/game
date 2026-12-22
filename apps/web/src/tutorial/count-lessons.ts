/*
 * 마이티 중급 1 「남은 카드 세기」 단원(docs/60-curriculum-mighty.md 중급 1). 장면은 컴퓨터끼리 둔 판에서 내 차례를 골라
 * 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 정답·보기·풀이 속 수는 모두 count-quiz.ts의 셈이다.
 */
import {
  type Card,
  fullDeck,
  isPointCard,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel, kirudaSymbol, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, subj, topic } from "@/lib/josa";

import {
  buriedPoints,
  type CountAsked,
  type CountConcept,
  countOption,
  countOptions,
  countValue,
  kirudaOf,
  ROLES,
  roleCards,
} from "./count-quiz";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { higherThan, inSuit, mixedIn, playsOf } from "./trick-record";

/* ---------- 풀이: 화면에 보이는 사실만으로 셈을 따라간다 ---------- */

const list = (cards: readonly Card[]) => cards.map(cardLabel).join("·");
const suitCards = (suit: Suit) => `${SUIT_SYMBOL[suit]} 카드`;

/** 「모두 13장 − 나온 것 − 내 손 − 묻은 것」 */
function subtraction(
  { record }: RecordScene,
  what: string,
  all: readonly Card[],
  pick: (cards: readonly Card[]) => Card[],
): string {
  const parts = [
    { name: "나온 것", cards: pick(playsOf(record).map((p) => p.card)) },
    { name: "내 손", cards: pick(record.hand) },
    { name: "내가 묻은 것", cards: pick(record.buried ?? []) },
  ].filter((p) => p.cards.length > 0);
  const left = parts.reduce((n, p) => n - p.cards.length, all.length);
  const named = parts.map(
    (p) => `${p.name} ${p.cards.length}장(${list(p.cards)})`,
  );
  return `${topic(what)} 모두 ${all.length}장이에요. ${obj(named.join(", "))} 빼면 ${[all.length, ...parts.map((p) => p.cards.length)].join(" − ")} = ${left}장이에요.`;
}

function mixedNote(scene: RecordScene, suit: Suit): string {
  const mixed = mixedIn(scene.record, suit);
  if (mixed.length === 0) return "";
  const plays = mixed.map(
    (m) => `${m.turn}턴의 ${cardLabel(m.card)}(${SEAT_NAMES[m.seat]})`,
  );
  return ` ${plays.join(", ")}처럼 다른 무늬로 시작한 턴에 나온 카드도 세요.`;
}

/** 여당이 이긴 턴마다 이긴 사람과 점수 카드 */
function wonPoints({ view, record }: RecordScene) {
  return record.tricks.flatMap((t, i) => {
    if (t.winner !== view.declarer && t.winner !== view.friend) return [];
    if (t.winner === null) return [];
    const points = t.plays.map((p) => p.card).filter(isPointCard);
    return [{ turn: i + 1, winner: t.winner, points }];
  });
}

/** 야당이 이긴 턴의 번호. 프렌드가 드러나지 않았으면 누가 야당인지 몰라 비운다 */
const lostTurns = ({ view, record }: RecordScene): number[] =>
  view.friend === null
    ? []
    : record.tricks.flatMap((t, i) =>
        t.winner === null ||
        t.winner === view.declarer ||
        t.winner === view.friend
          ? []
          : [i + 1],
      );

/** 그 카드가 어디에 보이는가(안 보이면 null) */
function placeOf({ record }: RecordScene, card: Card): string | null {
  const turn = record.tricks.findIndex((t) =>
    t.plays.some((p) => p.card === card),
  );
  if (turn >= 0) return `${turn + 1}턴에 나왔어요`;
  if (record.hand.includes(card)) return "내 손에 있어요";
  if (record.buried?.includes(card)) return "내가 묻었어요";
  return null;
}

const placeLine = (scene: RecordScene, card: Card) => {
  const place = placeOf(scene, card);
  return `${topic(cardLabel(card))} ${place ?? "아직 못 봤어요"}.`;
};

function explainOf(scene: RecordScene, asked: CountAsked): string {
  const { view } = scene;
  switch (asked.kind) {
    case "suit": {
      const what =
        asked.suit === kirudaOf(scene) ? "기루다" : suitCards(asked.suit);
      return (
        subtraction(scene, what, inSuit(fullDeck(), asked.suit), (cards) =>
          inSuit(cards, asked.suit),
        ) + mixedNote(scene, asked.suit)
      );
    }
    case "points":
      return subtraction(
        scene,
        "점수 카드",
        fullDeck().filter(isPointCard),
        (cards) => cards.filter(isPointCard),
      );
    case "gap": {
      const goal = view.goal?.score ?? 0;
      const won = wonPoints(scene);
      const buried = buriedPoints(scene);
      const turns = won.map((w) => {
        const role = w.winner === view.declarer ? "주공" : "프렌드";
        const cards =
          w.points.length > 0
            ? `${w.points.length}장(${list(w.points)})`
            : "0장";
        return `${w.turn}턴은 ${subj(role)} 이겨 ${cards}`;
      });
      const numbers = [goal, ...won.map((w) => w.points.length)];
      if (buried > 0) numbers.push(buried);
      const lost = lostTurns(scene);
      return [
        `${copula(turns.join(", "))}.`,
        lost.length > 0
          ? `${lost.join("·")}턴은 야당이 이겨서 세지 않아요.`
          : "",
        buried > 0 ? `묻은 점수 카드 ${buried}장도 여당 것이에요.` : "",
        `그래서 ${numbers.join(" − ")} = ${countValue(scene, asked)}장이 더 필요해요.`,
        scene.record.buried
          ? ""
          : "주공이 묻은 점수 카드가 있으면 그만큼 덜 필요해요.",
      ]
        .filter(Boolean)
        .join(" ");
    }
    case "roles": {
      const cards = roleCards(kirudaOf(scene));
      const lines = ROLES.map((r) => placeLine(scene, cards[r]));
      return `기루다가 ${kirudaSymbol(kirudaOf(scene))}일 때 마이티는 ${cardLabel(cards.마이티)}, 조커콜 카드는 ${copula(cardLabel(cards["조커콜 카드"]))}. ${lines.join(" ")}`;
    }
    case "higher": {
      const higher = higherThan(asked.card);
      const end =
        countOption(countValue(scene, asked)) === "없어요"
          ? ` 그래서 ${subj(cardLabel(asked.card))} 탑이에요.`
          : "";
      return `${cardLabel(asked.card)}보다 높은 카드는 ${copula(list(higher))}. ${higher.map((c) => placeLine(scene, c)).join(" ")}${end}`;
    }
  }
}

function questionOf(scene: RecordScene, asked: CountAsked): string {
  switch (asked.kind) {
    case "suit":
      return asked.suit === kirudaOf(scene)
        ? "아직 못 본 **기루다**는 몇 장일까요?"
        : `아직 못 본 ${topic(`**${suitCards(asked.suit)}**`)} 몇 장일까요?`;
    case "points":
      return "아직 못 본 **점수 카드**는 몇 장일까요?";
    case "gap":
      // 주공이 아니면 묻은 점수 카드를 몰라, 턴에서 가져온 것만으로 묻는다
      return scene.record.buried
        ? "여당이 공약을 채우려면 점수 카드가 **몇 장 더** 필요할까요?"
        : "턴에서 가져온 것만 세면, 여당이 공약을 채우는 데 점수 카드가 **몇 장 더** 필요할까요?";
    case "roles":
      return "마이티, 조커, 조커콜 카드 가운데 **아직 못 본 것**은?";
    case "higher":
      return `내 손의 **${cardLabel(asked.card)}**보다 높은 ${suitCards(suitOf(asked.card) as Suit)} 가운데 아직 못 본 것은?`;
  }
}

/* ---------- 문제 ---------- */

export interface CountProblem {
  concept: CountConcept;
  asked: CountAsked;
  game: RecordGame;
}

/** 이 문제들의 장면. 이름은 고를 때 쓴 판 번호 */
const G2: RecordGame = {
  hands: [
    "HA H6 H9 C6 C10 CQ SQ D7 CK D4",
    "D5 DQ S10 DK C2 SA S9 DA SK D8",
    "D3 CA D6 D2 S5 C8 H7 H3 C9 C4",
    "H2 HJ CJ H10 HK HQ JK H4 C3 S6",
    "C5 S7 DJ S3 S2 H5 D9 C7 S8 SJ",
  ],
  kitty: "H8 D10 S4",
  declarer: 1,
  goal: "D15",
  buried: "C2 H8 S4",
  friend: "JK",
  tricks: ["S9 S5 S6 SJ SQ", "HA SA H3 H10 H5", "DA D2 H2 D9"],
};

export const COUNT_PROBLEMS: Record<
  "suit" | "points" | "gap" | "roles" | "higher",
  readonly CountProblem[]
> = {
  suit: [
    { concept: "hand", asked: { kind: "suit", suit: "D" }, game: G2 },
    {
      concept: "mixed",
      asked: { kind: "suit", suit: "H" },
      game: {
        hands: [
          "H9 D2 C7 C3 HA DJ C9 H3 DA SQ",
          "S2 H4 D9 D7 S8 S9 S6 D10 HQ C5",
          "H2 JK S7 S4 S3 HK D4 H5 H6 CA",
          "CQ D8 D5 CJ SA C2 H8 HJ C8 S5",
          "C10 C6 SJ CK D6 H10 D3 DK C4 DQ",
        ],
        kitty: "SK H7 S10",
        declarer: 2,
        goal: "H13",
        buried: "D4 S3 S4",
        friend: "SA",
        tricks: [
          "CA C2 C4 C3 C5",
          "JK>H H8 H10 H3 H4",
          "HK HJ D3 HA HQ",
          "DA D7 H2 D5 D6",
          "H7 S5 C6 H9 S2",
        ],
      },
    },
    {
      concept: "mixed",
      asked: { kind: "suit", suit: "H" },
      game: {
        hands: [
          "C5 DQ JK SK CJ D6 S2 S5 DJ C2",
          "D5 H6 D8 S8 H10 S6 C9 D9 CA S9",
          "C3 S10 C7 SJ H9 HJ D7 H8 CK S4",
          "C4 HK D2 C10 DK D4 D10 DA C8 HA",
          "C6 CQ H2 H3 SQ S7 S3 H5 HQ H7",
        ],
        kitty: "H4 SA D3",
        declarer: 3,
        goal: "D14",
        buried: "C4 H4 C8",
        friend: "JK",
        tricks: ["HA H2 S2 H6 H8", "DA H3 D6 D5 D7", "DK S3"],
      },
    },
    {
      concept: "buried",
      asked: { kind: "suit", suit: "C" },
      game: {
        hands: [
          "SA H7 D4 CJ SK S6 DK DA S9 C5",
          "D10 C7 D2 S5 S3 CK JK D6 D7 CQ",
          "D9 D3 S2 H10 C8 C9 C10 H2 HA H3",
          "DJ S4 H4 H9 C3 H6 C4 D8 HJ HQ",
          "SQ D5 SJ H5 H8 S10 CA HK C2 S8",
        ],
        kitty: "S7 DQ C6",
        declarer: 0,
        goal: "S13",
        buried: "D4 C5 S6",
        friend: "JK",
        tricks: ["C6 C7 C8 C3 CA", "C2 CJ JK C9 C4", "S5 S2 S4 S8"],
      },
    },
  ],
  points: [
    {
      concept: "hand",
      asked: { kind: "points" },
      game: {
        hands: [
          "S10 D10 C7 HQ D7 SA C6 H2 HJ C8",
          "H8 HA S5 DA D3 SJ CA SK CJ S2",
          "D4 SQ DQ C4 C3 D2 C9 H5 CK C5",
          "H10 DJ JK S6 H6 C2 H7 C10 D8 S9",
          "H4 S4 S8 S3 H9 H3 D6 CQ S7 HK",
        ],
        kitty: "DK D5 D9",
        declarer: 1,
        goal: "S13",
        buried: "H8 D3 D5",
        friend: "JK",
        tricks: ["HA H5 H10 H3 H2", "CA C3 C2 CQ C6", "SK SQ S6 S3"],
      },
    },
    {
      concept: "buried",
      asked: { kind: "points" },
      game: {
        hands: [
          "D4 H10 C6 D6 H4 D9 H3 HA DA H5",
          "D2 H9 CK C7 SA S7 H7 C2 HQ HJ",
          "D5 C5 DJ S2 H6 S5 CQ SQ D10 S8",
          "JK CA C3 C10 D8 S9 CJ DK H2 H8",
          "S4 C9 C4 SK S3 SJ S6 D3 HK DQ",
        ],
        kitty: "C8 D7 S10",
        declarer: 0,
        goal: "H13",
        buried: "S10 C6 C8",
        friend: "SA",
        tricks: ["DA D2 D5 D8 D3", "HA H7 H6 H2 HK", "H10 H9 S2 H8 S3"],
      },
    },
  ],
  gap: [
    {
      concept: "friend",
      asked: { kind: "gap" },
      game: {
        hands: [
          "S5 D4 S6 JK C2 S10 D10 H8 H10 CA",
          "D5 H6 D9 CQ S8 H5 SQ S2 HJ SJ",
          "DQ DK C7 D7 S4 HA C6 H2 C9 C4",
          "HK CK C10 C8 C5 H7 S7 D3 DA SA",
          "CJ HQ DJ H4 D6 C3 H9 D2 S9 D8",
        ],
        kitty: "SK H3 S3",
        declarer: 3,
        goal: "C13",
        buried: "HK H7 H3",
        friend: "JK",
        tricks: [
          "DA D2 D10 D5 D7",
          "CK C3 C2 CQ C4",
          "C10 CJ CA S2 C6",
          "JK>C H5 C7 C5 H4",
        ],
      },
    },
    {
      concept: "buried",
      asked: { kind: "gap" },
      game: {
        hands: [
          "H3 C2 C7 D6 DQ D10 DA D7 CQ D2",
          "C9 DK CK S9 JK H9 H2 HK SK S7",
          "SQ C6 HJ CJ S2 H10 SJ D4 C8 C5",
          "H7 HA S10 D9 DJ H4 H5 D5 D3 C4",
          "C10 S4 S3 H8 S5 H6 S6 CA C3 S8",
        ],
        kitty: "D8 SA HQ",
        declarer: 0,
        goal: "D13",
        buried: "H3 HQ C2",
        friend: "JK",
        tricks: ["C7 C9 CJ C4 CA", "C3! CQ JK C5 DJ", "HA H6 D2 HK H10"],
      },
    },
    {
      concept: "friend",
      asked: { kind: "gap" },
      game: {
        hands: [
          "H8 C6 S6 C9 DA S3 D7 C7 C2 CQ",
          "SA D9 S7 S10 S5 D5 S4 D10 D3 SJ",
          "SK H6 S9 HK HJ H5 DQ CJ JK H7",
          "SQ H9 D8 H3 CA C5 H4 D4 C3 D2",
          "D6 S2 S8 DJ C10 HA C4 H10 CK HQ",
        ],
        kitty: "DK H2 C8",
        declarer: 1,
        goal: "S13",
        buried: "H2 D3 C8",
        friend: "DA",
        tricks: ["D5 DQ D2 D6 DA", "S6 S4 S9 SQ S2", "C3! C4 C6 D9 JK"],
      },
    },
  ],
  roles: [
    {
      concept: "hand",
      asked: { kind: "roles" },
      game: {
        hands: [
          "D8 DA H8 CQ DQ H3 C9 JK D5 C2",
          "D3 D9 S2 CA SA H5 D6 SQ S4 C10",
          "S9 C8 D10 C4 C6 H10 C7 S3 S7 D4",
          "CJ H9 C3 SJ D2 HQ H2 DJ HK H7",
          "S8 DK H4 HA HJ C5 S10 H6 CK S5",
        ],
        kitty: "S6 SK D7",
        declarer: 0,
        goal: "D13",
        buried: "H8 H3 S6",
        friend: "SA",
        tricks: ["C2 C10 C4 CJ CK", "S5 SK S2 S3 SJ"],
      },
    },
    {
      concept: "swap",
      asked: { kind: "roles" },
      game: {
        hands: [
          "H5 C2 D2 DQ C8 D6 D9 CA D3 S10",
          "HA SA H9 CJ S9 H6 D4 D8 DK C7",
          "H7 H3 SJ S6 DJ C10 CK H10 S3 S7",
          "S2 HJ H8 S4 D5 SQ DA S8 D7 SK",
          "D10 C5 C4 C3 JK H4 HK S5 H2 C9",
        ],
        kitty: "C6 HQ CQ",
        declarer: 3,
        goal: "S14",
        buried: "S2 S4 D5",
        friend: "JK",
        tricks: ["C6 C3 C8 CJ CK", "H3 H8 H2 H5 H9", "HA H7 DA HK"],
      },
    },
    {
      concept: "swap",
      asked: { kind: "roles" },
      game: {
        hands: [
          "D10 SK D5 S2 D9 S7 D3 D4 H4 C5",
          "S3 SA C7 C4 C2 HA C6 C10 D8 DQ",
          "CA S6 D7 C9 DK C8 S8 H3 HK HJ",
          "S10 JK D2 DA S9 H10 CJ H8 H5 CK",
          "C3 DJ CQ H6 H9 S5 S4 SJ HQ H7",
        ],
        kitty: "D6 H2 SQ",
        declarer: 1,
        goal: "C13",
        buried: "H2 D6 D8",
        friend: "JK",
        tricks: ["S3! S6 JK S4 S2", "H3 H5 H6 H4 HA", "C10 CA CJ CQ"],
      },
    },
  ],
  higher: [
    { concept: "hand", asked: { kind: "higher", card: "CQ" }, game: G2 },
    {
      concept: "mixed",
      asked: { kind: "higher", card: "D9" },
      game: {
        hands: [
          "SK D5 H3 CJ DK C2 S5 D9 HA C8",
          "S9 C10 S2 C3 S10 HJ H10 SQ C4 HQ",
          "D4 D3 DA C6 D6 CK D2 S7 C7 DQ",
          "SA JK H5 H8 S4 S8 D10 CQ H6 H2",
          "D7 S3 HK H4 H7 H9 C9 CA C5 SJ",
        ],
        kitty: "D8 DJ S6",
        declarer: 2,
        goal: "D13",
        buried: "S6 S7 C6",
        friend: "SA",
        tricks: [
          "C7 CQ CA C2 C3",
          "S3 S5 S9 D2 S4",
          "DA JK D7 DK S2",
          "H2 H4 HA H10 DJ",
          "DQ D10 C5",
        ],
      },
    },
  ],
};

/** 퀴즈 단계마다 판정 자료(시험이 읽는다) */
export const COUNT_STEP_DATA = new Map<
  Step,
  CountProblem & { scene: RecordScene }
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

/* ---------- 설명 ---------- */

/** 설명이 함께 쓰는 판. 넷째 턴 내 차례와, 그 뒤 다섯째 턴 내 차례 */
const EXAMPLE: RecordGame = {
  hands: [
    "HJ HQ H10 H4 D7 HK C9 C6 H7 S8",
    "SQ D2 SA CA D8 DQ CK S7 C8 C3",
    "H3 DA SJ D6 JK CQ CJ H8 S2 C7",
    "S10 SK S9 HA C4 C10 D5 C5 C2 D3",
    "S6 H6 DK DJ S3 D4 D10 S4 H9 D9",
  ],
  kitty: "S5 H2 H5",
  declarer: 1,
  goal: "C14",
  buried: "H2 H5 D2",
  friend: "JK",
  tricks: ["S5 S2 S9 S3 S8", "HA H6 H4 C3 H3", "CA C7 C2 D4 C6", "CK JK C4 S4"],
};
export const exampleNow = () => sceneOf(EXAMPLE);
export const EXAMPLE_LATER_GAME: RecordGame = {
  ...EXAMPLE,
  tricks: [...EXAMPLE.tricks.slice(0, -1), "CK JK C4 S4 C9", "DA D3 D9"],
};
export const exampleLater = () => sceneOf(EXAMPLE_LATER_GAME);

function buildSteps(): Step[] {
  const now = exampleNow();
  const later = exampleLater();
  return [
    {
      kind: "explain",
      title: "지난 턴 기록 읽기",
      body: [
        "한 줄이 한 턴이에요. 맨 처음 낸 카드 위에는 「선」이 있고, 턴을 이긴 카드에는 노란 테두리가 있어요. 마지막 줄이 다 차지 않았으면 지금 하고 있는 턴이고, 다 찼으면 다음 턴을 시작하기 전이에요.",
        "조커로 시작한 턴에는 「선 ♥」처럼 부른 무늬가 함께 있고, 조커콜을 외친 턴에는 「선」 대신 「조커콜」이 있어요.",
        "나온 적도 없고, 내 손에도 없고, 내가 묻지도 않은 카드를 **못 본 카드**라고 할게요. 못 본 카드를 세면 남이 아직 무엇을 낼 수 있는지 알 수 있어요.",
        "못 본 카드가 모두 남의 손에 있는 것은 아니에요. 주공이 묻은 3장은 주공만 알아서, 주공이 아니면 그 3장도 못 본 카드에 섞여 있어요.",
      ],
      record: now.record,
    },
    {
      kind: "explain",
      title: "무늬 세기",
      body: [
        "무늬마다 13장이 있어요. **13에서 나온 것과 내 손에 있는 것을 빼면** 못 본 장수예요. 조커는 어느 무늬에도 들지 않아요.",
        "다른 무늬로 시작한 턴도 살펴봐요. 선 무늬가 없는 사람이 낸 카드가 섞여 있어요. 간을 치며 낸 기루다도 있고, 다른 무늬 카드도 있어요.",
        "기루다부터 세어 볼게요. 못 본 기루다가 없으면 이제 아무도 내 카드를 기루다로 이기지 못해요. 남아 있으면 누군가 간을 칠 수 있어요.",
        `이 판의 기루다는 ♣예요. ${explainOf(now, { kind: "suit", suit: "C" })}`,
        "내가 주공이면 **내가 묻은 카드도** 빼요. 그 카드는 이제 누구도 내지 못해요.",
      ],
      record: now.record,
    },
    ...COUNT_PROBLEMS.suit.map(quizStep),
    {
      kind: "explain",
      title: "점수 카드 세기",
      body: [
        "못 본 점수 카드가 많으면 남은 턴에서 오갈 점수가 아직 많다는 뜻이에요.",
        "점수 카드(10·J·Q·K·A)는 모두 20장이에요. 무늬를 셀 때처럼 **20에서 나온 것, 내 손, 내가 묻은 것을 빼요.**",
        `이 판에서도 세어 볼게요. ${explainOf(now, { kind: "points" })}`,
      ],
      record: now.record,
    },
    ...COUNT_PROBLEMS.points.map(quizStep),
    {
      kind: "explain",
      title: "공약까지 몇 장 더 필요한가",
      body: [
        "몇 장이 더 필요한지 알면 이번 턴의 점수 카드를 꼭 가져와야 하는지 가늠할 수 있어요.",
        "**주공과 프렌드가 이긴 턴**의 점수 카드를 더하면 여당이 지금까지 가져온 장수예요. 공약에서 그만큼 빼면 앞으로 더 가져와야 할 장수예요. 아직 끝나지 않은 턴은 세지 않아요.",
        "프렌드가 누구인지 밝혀지면, 밝혀지기 전에 그 사람이 이긴 턴도 여당 것으로 세요. 아직 모르면 주공이 이긴 턴만 확실해요.",
        "주공이 묻은 점수 카드도 여당 것이에요. 몇 장을 묻었는지는 주공만 알아요.",
        `이 판의 공약은 14예요. ${explainOf(later, { kind: "gap" })}`,
      ],
      record: later.record,
    },
    ...COUNT_PROBLEMS.gap.map(quizStep),
    {
      kind: "explain",
      title: "마이티·조커·조커콜 카드",
      body: [
        "이 세 장은 나왔는지를 늘 기억해요. 마이티와 조커가 모두 나오면 그 뒤로는 기루다가 가장 세요.",
        "조커콜 카드는 조커가 나오기 전까지만 쓸모가 있어요. 조커가 이미 나왔으면 조커콜을 외쳐도 부를 조커가 없어요.",
        "마이티는 ♠A이고 **기루다가 ♠이면 ◆A**예요. 조커콜 카드는 ♣3이고 **기루다가 ♣이면 ♠3**이에요.",
        explainOf(later, { kind: "roles" }),
      ],
      record: later.record,
    },
    ...COUNT_PROBLEMS.roles.map(quizStep),
    {
      kind: "explain",
      title: "그 무늬에서 가장 센 카드",
      body: [
        "어떤 무늬에서 아직 나오지 않은 카드 가운데 가장 센 카드를 **탑**이라고 해요. A가 나오면 K가, K까지 나오면 Q가 탑이에요.",
        "내 카드보다 높은 카드를 하나씩 짚어 봐요. 모두 나왔거나 내 손에 있거나 내가 묻었으면, 그 무늬에서는 내 카드를 이길 카드가 남에게 없어요. 이런 카드는 탑이 아니어도 탑처럼 쓸 수 있어요.",
        `이 판의 ♥를 볼게요. ${explainOf(later, { kind: "higher", card: "HK" })}`,
        "탑도 마이티, 조커, 기루다에는 질 수 있어요. 이 셋이 남았는지는 앞에서 배운 대로 따로 확인해요.",
        "혼자 할 때 내 카드에 마우스를 올리면, 아직 나오지 않은 더 높은 카드가 보여요. 휴대폰에서는 카드를 한 번 누르면 보여요. 먼저 세어 보고 견줘 봐요. 그 안에는 내 손에 있는 카드도 들어 있어요.",
      ],
      record: later.record,
      terms: ["top"],
    },
    ...COUNT_PROBLEMS.higher.map(quizStep),
  ];
}

export const countLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: "count",
      title: "남은 카드 세기",
      summary: "지난 턴 기록에서 아직 못 본 카드 세기",
    },
    buildSteps,
  );
