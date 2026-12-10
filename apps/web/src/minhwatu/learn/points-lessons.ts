/*
 * 민화투 배우기 「카드 점수 세기」 단원(docs/60-curriculum-minhwatu.md 4절 ⑤, M2 문제 묶음): 판 가운데 내 먹은 패를 보고 카드 점수를 센다.
 * - 정답과 보기는 points-quiz.ts가 정한다: 보기는 정답과 이름 붙은 틀린 셈이 낸 값뿐이고 작은 값부터 둔다.
 * - 글 속 숫자는 근거 항목(`PointsFact`)이 채운다. 시험(points-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 * - 먹은 패는 컴퓨터 중수 셋이 둔 판에서 내 차례를 시작할 때 본 것이다. 문제는 개념 짝·지름길 기준을 지나는 것으로 골랐다(시험이 본다).
 */
import { cardOf } from "@game/hwatu";

import type { Explain, HwatuPicture, Quiz } from "@/hwatu/learn/card-lessons";
import { copula } from "@/lib/josa";

import {
  BI_RIBBON,
  GUKJIN,
  KIND_NAMES,
  KINDS,
  type PointsConcept,
  type PointsFact,
  type PointsQuiz,
  pointsFact,
  pointsOptionsOf,
  toldPoints,
} from "./points-quiz";

export interface PointsLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: PointsFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const POINTS_STEP_FACTS = new Map<Explain | Quiz, PointsFact[]>();
/** 퀴즈 단계의 판정 자료 */
export const POINTS_STEP_QUIZ = new Map<Quiz, PointsQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: PointsFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldPoints(fact);
  });
  POINTS_STEP_FACTS.set(made, facts);
  return made;
}

export const PILE_LABEL = "내 먹은 패";

/** 내 먹은 패 한 줄. 종류마다 나누지 않고 먹은 차례대로(나누면 국진·비띠의 종류를 그림이 알려 준다) */
export function pilePicture(pile: readonly string[]): HwatuPicture {
  return {
    secret: true,
    rows: [{ label: PILE_LABEL, cards: pile.map((id) => ({ id })) }],
  };
}

function explainOf(q: PointsQuiz, say: Say): string {
  const parts = KINDS.filter((k) =>
    q.pile.some((id) => cardOf(id).kind === k),
  ).map(
    (k) =>
      `${KIND_NAMES[k]} ${say(pointsFact.count(q.pile, k))}(한 장에 ${say(pointsFact.kind(k))})`,
  );
  const notes: string[] = [];
  if (q.pile.includes(GUKJIN))
    notes.push("국화의 술잔 카드(국진)는 열끗으로 셌어요.");
  if (q.pile.includes(BI_RIBBON))
    notes.push("비 카드의 띠(비띠)는 띠로 셌어요.");
  if (q.pile.some((id) => (cardOf(id).piValue ?? 1) === 2))
    notes.push("「쌍」 도장이 찍힌 쌍피도 피로 셌어요.");
  return [
    `내 먹은 패는 ${copula(parts.join(", "))}.`,
    ...notes,
    `카드 점수를 모두 더하면 ${copula(say(pointsFact.sum(q.pile)))}.`,
  ].join(" ");
}

function pointsQuiz(q: PointsQuiz): Quiz {
  const options = pointsOptionsOf(q);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    // 점수 보기는 정답과 틀린 셈이 낸 값을 작은 값부터 둔 차례 있는 보기다(화면은 원래 차례나 거꾸로)
    ordered: true,
    question:
      "민화투를 치는 도중 내 차례가 될 때까지 내가 먹은 패예요. 먹은 패의 카드 점수는 모두 몇 점일까요?",
    scene: pilePicture(q.pile),
    options: options.map((o) => o.text),
    answer: options.findIndex((o) => o.calcs.includes("정답")),
    explain: explainOf(q, say),
  }));
  POINTS_STEP_QUIZ.set(made, q);
  return made;
}

const quiz = (concept: PointsConcept, pile: string[]): Quiz =>
  pointsQuiz({ concept, pile });

/**
 * 문제: 가르치는 개념과 내 먹은 패(먹은 차례대로). 컴퓨터 중수 셋이 둔 셋이서 판에서 내 차례를 시작할 때의 먹은 패 가운데,
 * 그 개념만 모르는 셈은 틀리고 다른 개념만 모르는 셈은 맞히며, 보기 지름길·정답 순위가 기준을 지나는 것을 골랐다
 */
const PROBLEMS: readonly [PointsConcept, string][] = [
  ["bi-ribbon", "12r 12a 04a 04p 01g 01q 07q 07a 09q 09p 08g 08p"],
  ["gukjin", "08g 08p 04p 04q 11g 11p 09r 09a 10a 10q"],
  ["gukjin", "05a 05q 10a 10p 09a 09r 11p 11q 03q 03r 11d 11g"],
  ["gukjin", "09r 09a 04r 04p 06r 06q 11q 11p"],
  ["bi-ribbon", "02r 02a 05r 05a 10a 10r 07a 07q 10q 10p 12r 12d 07r 07p"],
  ["bi-ribbon", "03g 03r 05r 05a 02a 02q 07a 07q 12r 12d 07r 07p"],
  ["gukjin", "04a 04p 08g 08p 03r 03g 11d 11p 06r 06q 01r 01p 09a 09p 07r 07p"],
  ["gukjin", "03g 03r 09a 09q 07r 07q 06r 06p 07p 07a 10r 10a"],
  ["bi-ribbon", "12r 12g 02a 02p 08a 08g 04a 04p 10a 10q 06r 06p"],
  ["bi-ribbon", "12r 12g 11q 11p 02r 02p"],
  ["bi-ribbon", "07a 07r 10r 10p 01p 01q 03q 03r 12d 12r 11q 11d"],
  ["gukjin", "09a 09q 05a 05p 02q 02r"],
];

export const POINTS_LESSON_ID = "points-count";

function pointsLesson(): PointsLesson {
  return {
    id: POINTS_LESSON_ID,
    title: "카드 점수 세기",
    summary: "먹은 패를 보고 카드 점수를 더한다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "종류마다 점수",
        body: [
          "민화투는 화투 카드로 하는 게임이에요. 화투 카드는 열두 달마다 네 장씩이고, 카드 왼쪽 위 숫자가 그 카드의 달이에요. 손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**이라고 해요.",
          "치는 사람이 돌아가며 손패에서 카드를 한 장씩 내요. 내가 낼 차례가 되면 손패에서 카드 하나를 내고, 바닥에 같은 달 카드가 있으면 짝을 지어 가져와요. 이렇게 가져온 카드를 **먹은 패**라고 해요.",
          "화투 카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류로 나뉘어요. 광은 光 글자가 적힌 카드, 열끗은 동물이나 물건이 그려진 카드, 띠는 긴 띠가 그려진 카드, 피는 그 밖의 흔한 카드예요.",
          `민화투는 먹은 패의 종류마다 점수를 매겨요. 이것을 **카드 점수**라고 해요. 광은 ${say(pointsFact.kind("gwang"))}, 열끗은 ${say(pointsFact.kind("animal"))}, 띠는 ${say(pointsFact.kind("ribbon"))}, 피는 ${copula(say(pointsFact.kind("pi")))}.`,
          `화투 ${say(pointsFact.cards())}의 카드 점수를 다 더하면 ${copula(say(pointsFact.total()))}.`,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "헷갈리기 쉬운 카드",
        body: [
          `피 가운데 오른쪽 위에 「쌍」 도장이 찍힌 카드를 **쌍피**라고 해요. 쌍피도 피라서 ${copula(say(pointsFact.kind("pi")))}. 다른 화투 게임인 고스톱에서는 피를 장수로 세지만, 민화투는 피를 몇 장 먹어도 점수가 없어요.`,
          `국화 그림 카드 가운데 술잔이 그려진 카드를 **국진**이라고 해요. 고스톱에서는 쌍피로 쓰기도 하지만, 민화투에서는 열끗이라 ${copula(say(pointsFact.kind("animal")))}.`,
          `비 그림 카드 가운데 띠가 그려진 카드를 **비띠**라고 해요. 글씨가 적힌 띠도 있지만 비띠에는 글씨가 없어요. 그래도 띠라서 ${copula(say(pointsFact.kind("ribbon")))}.`,
        ],
        scene: {
          rows: [
            { label: "쌍피", cards: [{ id: "11d" }, { id: "12d" }] },
            { label: "국진", cards: [{ id: GUKJIN }] },
            { label: "비띠", cards: [{ id: BI_RIBBON }] },
          ],
        },
      })),
      ...PROBLEMS.map(([concept, pile]) => quiz(concept, pile.split(" "))),
    ],
  };
}

let made: PointsLesson | null = null;
export function pointsLessonOnce(): PointsLesson {
  made ??= pointsLesson();
  return made;
}
