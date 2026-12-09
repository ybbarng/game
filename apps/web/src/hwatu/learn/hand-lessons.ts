/*
 * 나이롱뽕 배우기 맨 앞 화투패 익히기: 화투 열두 달(세 게임 공통)과 「손패에서 짝 찾기」(바닥이 없는 게임의 꼴,
 * docs/60-curriculum-nyrongppong.md 0단계). 나이롱뽕 엔진으로 정답을 정하므로 고스톱·민화투가 싣는 card-lessons.ts와 떼어 둔다.
 * 단원은 처음 쓸 때 만든다(`nyrongppongCardLessons()`).
 */
import { cardOf, type Month } from "@game/hwatu";

import { copula } from "@/lib/josa";

import {
  answerText,
  boldIs,
  type CardLesson,
  collect,
  type Explain,
  fact,
  monthListOptions,
  monthsCardLesson,
  once,
  type Quiz,
  quizWith,
  row,
  SAME_MONTH_ONLY,
  tagged,
  tagOptions,
  YES_NO,
} from "./card-lessons";
import type { CardConcept, CardFact } from "./card-quiz";
import { engineBundle, engineNeed, fitsHand, type HandAsk } from "./hand-quiz";

/** 엔진이 정하는 장수: 자연뽕이 되는 같은 달 장수, 뽕을 부를 수 있는 같은 달 장수 */
const bundleFact = (): CardFact => ({
  kind: "bundle",
  shown: `${engineBundle()}장`,
});
const needFact = (): CardFact => ({ kind: "need", shown: `${engineNeed()}장` });

function handPick(
  concept: CardConcept,
  hand: [string, ...string[]],
  options: string[],
): Quiz {
  const [first, ...rest] = hand;
  const ask: HandAsk = {
    kind: "pick",
    cards: rest,
    what: { kind: "pair", hand: first },
  };
  return quizWith(
    fitsHand,
    { concept, ask, options: tagOptions(...options) },
    (say, answer) => {
      const m = cardOf(first).month;
      const none = answer.kind === "tags" && answer.tags.length === 0;
      return {
        question:
          "손패에서 고른 카드와 짝인 카드를 나머지 손패에서 모두 고른 것은 어느 것일까요?",
        scene: {
          rows: [row("고른 카드", [first]), tagged("나머지 손패", rest)],
        },
        explain: none
          ? `나머지 손패에 ${say(fact.month(m))} 카드가 없어서 짝이 없어요. 그림이 닮아도 달이 다르면 짝이 아니에요.`
          : `${boldIs(answerText(ask, answer))}. 고른 카드와 같은 ${say(fact.month(m))} 카드예요.`,
      };
    },
  );
}

function callQuiz(concept: CardConcept, discard: string, hand: string[]): Quiz {
  const ask: HandAsk = { kind: "call", discard, hand };
  return quizWith(
    fitsHand,
    { concept, ask, options: YES_NO },
    (say, answer) => {
      const m = cardOf(discard).month;
      const yes = answer.kind === "yesNo" && answer.yes;
      const held = say(fact.held(hand, m));
      return {
        question:
          "다른 사람이 카드를 버렸어요. 내 손패로 뽕을 부를 수 있을까요?",
        scene: { rows: [row("버린 카드", [discard]), row("내 손패", hand)] },
        explain: `${yes ? "부를 수 있어요" : "부를 수 없어요"}. 버린 카드는 ${copula(say(fact.month(m)))}. ${copula(held)}. 뽕은 버린 카드와 ${say(needFact())} 들고 있어야 불러요.`,
      };
    },
  );
}

function handPairsLesson(): CardLesson {
  const bundleHand = ["04a", "04p", "04q", "10r", "10p"];
  return {
    id: "hwatu-hand-pairs",
    title: "손패에서 짝 찾기",
    summary:
      "카드 값을 알고, 손패 안의 짝과 남이 버린 카드에 맞는 내 짝을 찾는다",
    steps: [
      collect<Explain>(() => ({
        kind: "explain",
        title: "달 숫자가 곧 카드 값",
        body: [
          "나이롱뽕에서는 카드 왼쪽 위 붉은 숫자가 곧 그 카드의 값이에요. 판이 끝나면 손에 남은 카드 값을 더해 점수를 셈해요.",
        ],
        scene: { rows: [row("카드", ["01p", "07a", "12g"])] },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "손패 안의 짝",
        body: [
          "내 손에 든 카드를 **손패**라고 해요. 손패에서 **같은 달** 카드끼리 **짝**이에요. 카드 왼쪽 위 붉은 숫자로 달을 봐요.",
          SAME_MONTH_ONLY,
          `손패에 ${say(bundleFact())} 모인 달은 **자연뽕**이라고 해요. 판이 끝나 손에 남은 카드 값을 더할 때 자연뽕인 달은 더하지 않아요.`,
        ],
        scene: {
          rows: [row("손패", ["04a", "04p", "04q", "10r", "10p", "02a"])],
        },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "남이 버린 카드에 맞추기",
        body: [
          "나이롱뽕에서는 차례마다 손패에서 카드를 버려요.",
          `다른 사람이 버린 카드와 ${say(needFact())} 손패에 들고 있으면 **뽕**을 부를 수 있어요.`,
          "뽕을 부르면 무엇을 하는지는 뽕 단원에서 배워요.",
        ],
        scene: {
          rows: [
            row("버린 카드", ["05p"]),
            row("내 손패", ["05a", "05r", "08a", "10r", "12g"]),
          ],
        },
      })),
      handPick(
        "same-month",
        ["03g", "08g", "03p", "06r", "10p"],
        ["나", "가", "가·나", ""],
      ),
      handPick(
        "same-month",
        ["09a", "06a", "02p", "11p", "05r"],
        ["", "가", "나", "라"],
      ),
      quizWith(
        fitsHand,
        {
          concept: "bundle",
          ask: { kind: "bundle", hand: bundleHand },
          options: monthListOptions([4], [10], [4, 10], []),
        },
        (say, answer) => {
          if (answer.kind !== "monthList")
            throw new Error("달 목록 보기가 아니다");
          return {
            question: "이 손패에서 자연뽕인 달은 어느 것일까요?",
            scene: { rows: [row("손패", bundleHand)] },
            explain: `${answer.months.map((m) => say(fact.month(m as Month))).join(", ")}만 자연뽕이에요. 자연뽕은 손패에 ${say(bundleFact())} 모인 달이에요. ${copula(say(fact.held(bundleHand, 10)))}.`,
          };
        },
      ),
      callQuiz("need-two", "07p", ["07a", "03r", "11p", "12a", "01p"]),
      callQuiz("same-month", "10p", ["10a", "03p", "10r", "06a", "12g"]),
      callQuiz("same-month", "09p", ["02p", "06q", "03r", "11g", "07a"]),
    ],
  };
}

/** 나이롱뽕 배우기 맨 앞 단원(달 숫자만 쓰므로 종류·이름 단원은 열지 않는다) */
export const nyrongppongCardLessons = once((): readonly CardLesson[] => [
  monthsCardLesson(),
  handPairsLesson(),
]);
