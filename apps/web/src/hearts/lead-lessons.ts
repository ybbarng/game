/*
 * 하트 초급 4 「선을 잡을 때」 단원(docs/60-curriculum-hearts.md 초급 4). 세 턴이 남고 네 사람의 손이 모두 보이는 판에서, 선인 내가
 * 어느 무늬의 어떤 카드로 시작할지 고른다. 물음·풀이·표는 「판 끝 읽기」(endgame-lessons.ts)와 같은 틀을 쓰고, 판과 수순은
 * lead-scenes.ts에 적어 둔다.
 */
import { lazyLesson } from "@/tutorial/lazy-lesson";

import {
  answerRecord,
  openQuizStep,
  openRecord,
  playedOut,
  questionOf,
  resultLine,
} from "./endgame-lessons";
import { LEAD_EXAMPLES, LEAD_PROBLEMS, type LeadProblem } from "./lead-scenes";
import type { HeartsLesson } from "./tutorial";

type Step = HeartsLesson["steps"][number];

/** 퀴즈 쪽이 어느 판인지. 시험이 읽는다 */
export const LEAD_STEP_DATA = new Map<Step, LeadProblem>();

function quizStep(problem: LeadProblem): Step {
  const step = openQuizStep(problem, questionOf, resultLine);
  LEAD_STEP_DATA.set(step, problem);
  return step;
}

type ExampleKey = keyof typeof LEAD_EXAMPLES;

const shownRecord = (key: ExampleKey) => answerRecord(LEAD_EXAMPLES[key]);

/** 설명 판에서 그 카드로 시작했을 때 몇 점을 먹는지 */
const endOf = (key: ExampleKey, card: string) => {
  const { game, lines } = LEAD_EXAMPLES[key];
  const line = (lines as Record<string, string>)[card] as string;
  return resultLine(game, playedOut(game, line));
};

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "선이 고르는 것",
      body: [
        "선은 이번 턴의 무늬까지 골라요. 어느 무늬의 어떤 카드로 시작하는지에 따라, 점수 카드를 내가 먹기도 하고 남이 먹기도 해요.",
        "실제 판에서는 남의 손이 보이지 않아요. 여기서는 고르는 까닭을 알아보기 쉽게, 세 턴이 남은 판에서 네 사람의 손을 모두 보여 줄게요. 표 맨 위 「손」 줄이 저마다 남은 카드이고, 표 위에는 지금까지 먹은 점수를 적었어요.",
        "카드는 선부터 표의 오른쪽으로 차례로 내고, 지호 다음은 나예요. 벌써 두 사람 이상이 점수 카드를 먹은 판이라 문 슛은 나오지 않아요.",
        "**다른 세 사람이 나에게 가장 많이 먹이려고 낸다고 보고 골라요.** 그렇게 보아도 적게 먹는 카드라면, 세 사람이 무엇을 내도 안심할 수 있어요.",
        "여기서 배우는 요령은 모두 서너 턴이 남았을 때 도움이 돼요. 늘 가장 적게 먹는 것은 아니지만, 평균으로는 적게 먹어요.",
      ],
      record: openRecord(LEAD_EXAMPLES.low.game),
    },
    {
      kind: "explain",
      title: "낮은 카드로 시작하기",
      body: [
        "**시작한 무늬가 있는 사람 가운데 한 명이라도 내 카드보다 높은 카드만 있으면, 그 턴은 내가 먹지 않아요.** 이런 카드를 **남이 먹을 카드**라고 할게요. 선이면 남이 먹을 카드로 시작하는 것이 기본이에요.",
        "낮은지는 숫자만 보지 말고 **남에게 남은 같은 무늬와 견줘요.** 8도 남은 카드보다 낮으면 먹지 않고, 나만 가진 무늬라면 2로 시작해도 내가 먹어요.",
        `이 판에서 ♣8로 시작하면 아래 표처럼 흘러요. 왼쪽 숫자는 몇 번째 턴인지, 노란 테두리는 그 턴을 먹은 카드, 분홍 바탕은 점수 카드예요. 민준은 ♣가 ♣10뿐이라 이번 턴을 먹고, 나는 뒤 두 턴에 ◆8과 ◆9를 버려요. ${endOf("low", "C8")}`,
        `숫자가 같은 ◆8로 시작하면 달라요. 다른 ◆는 서연의 ◆5뿐이라 내가 먹고, 지호가 거기에 ♠Q를 버려요. ${endOf("low", "D8")}`,
      ],
      record: shownRecord("low"),
    },
    ...LEAD_PROBLEMS.low.map(quizStep),
    {
      kind: "explain",
      title: "남에게 없는 무늬",
      body: [
        "**내가 시작한 무늬가 없는 사람은 그 턴에 점수 카드를 버릴 수 있어요.** 그 턴을 내가 먹으면 버린 점수도 내가 먹어요.",
        "그래서 **누군가에게 없는 무늬로는 되도록 시작하지 않아요.** 다만 내가 먹지 않을 만큼 낮은 카드라면, 버린 점수도 남에게 가니 괜찮아요.",
        `이 판에서 ◆는 나만 가지고 있어요. ◆3으로 시작하면 민준은 ♠Q를, 서연과 지호는 ♥를 버려요. ${endOf("void", "D3")}`,
        `♣는 지호만 더 가지고 있고, 지호의 ♣4와 ♣Q는 모두 ♣3보다 높아요. ♣3으로 시작하면 민준과 서연이 무엇을 버려도 지호가 먹어요. ${endOf("void", "C3")}`,
        "실제 판에서는 앞에서 누가 어느 무늬를 따라 내지 않았는지 봐 둬요. 따라 내지 않은 사람에게는 그 무늬가 없어요.",
      ],
      record: shownRecord("void"),
    },
    ...LEAD_PROBLEMS.void.map(quizStep),
    {
      kind: "explain",
      title: "하트로 시작할 때",
      body: [
        "하트가 깨진 뒤에는 하트로도 시작할 수 있지만, 하트로 시작한 턴에는 점수가 꼭 나와요. 그래서 **남이 먹을 다른 무늬가 있으면, 높은 하트 대신 그것으로 시작해요.** 높은 하트는 남이 시작한 다른 무늬 턴에 버려요.",
        `이 판에서 ♣4로 시작하면 지호가 먹고, 뒤 두 턴에 ♥4와 ♥Q를 버려요. ${endOf("hearts", "C4")}`,
        `♥Q로 시작하면 민준이 ♥2로 피해서 내 ♥Q와 함께 내가 먹어요. ${endOf("hearts", "HQ")}`,
        "**남이 먹을 하트로는 시작해도 괜찮아요.** 하트를 다 쓰면, 남이 하트로 시작한 턴에 위험한 카드를 버릴 수 있어요.",
        "남이 먹을 하트도, 남이 먹을 다른 무늬도 있으면 내 하트 수를 봐요. **하트가 여러 장이면 다른 무늬로, 한 장뿐이면 하트로 시작해요.**",
      ],
      record: shownRecord("hearts"),
    },
    ...LEAD_PROBLEMS.hearts.map(quizStep),
    {
      kind: "explain",
      title: "낮은 스페이드로 ♠Q 끌어내기",
      body: [
        "♠Q가 남의 손에 남아 있으면, 내가 먹는 턴마다 13점이 버려질 수 있어요. ♠Q를 남이 먹고 나면 그럴 걱정이 없어요.",
        "♠Q가 내 손에 없을 때, ♠Q보다 낮은 ♠로 시작해 ♠Q를 쥔 사람이 ♠Q를 낼 수밖에 없게 만드는 것을 **퀸 사냥**이라고 해요. 내 카드가 ♠Q보다 낮으니 나온 ♠Q는 다른 사람이 먹어요.",
        "**♠Q·♠K·♠A가 모두 내 손에 없고 낮은 ♠가 있을 때** 퀸 사냥을 하기 좋아요.",
        `이 판에서 ♠3으로 시작하면, 남은 ♠가 ♠Q뿐인 민준이 ♠Q를 내고 그대로 먹어요. ${endOf("hunt", "S3")}`,
        `◆8로 시작하면 서연이 ◆2로 피해서 내가 먹고, 민준은 거기에 ♠Q를 버려요. ${endOf("hunt", "D8")}`,
      ],
      record: shownRecord("hunt"),
    },
    {
      kind: "explain",
      title: "♠Q를 쥔 사람이 버틸 때",
      body: [
        "♠Q를 쥔 사람에게 다른 ♠가 있으면, 그것을 내고 ♠Q를 남길 수 있어요. **퀸 사냥은 그 사람에게 남은 ♠가 ♠Q뿐일 때 틀림없이 통해요.** 그때는 한 장뿐인 하트가 있어도 낮은 ♠로 먼저 시작해요.",
        "그 사람이 버틸 수 있고 남이 먹을 다른 카드도 있으면 내 ♠ 수를 봐요. **내 ♠가 한 장뿐이면 낮은 ♠로 시작해요.** 세 턴이 남았고 내 ♠가 여러 장이면 남이 먹을 다른 카드로 시작해요.",
        "그 사람이 버틸 수 있고 남이 먹을 다른 카드가 없으면, **♠Q를 쥔 사람에게 있는 다른 무늬로 시작해요.** 그 사람도 그 무늬를 따라 내야 해서, 내가 먹어도 그 턴에는 ♠Q를 버리지 못해요.",
        `이 판에서 ♠6으로 시작하면 서연이 ♠A를 내고 버텨요. 마지막 턴은 ♥Q로 시작할 수밖에 없어서 내가 먹고, 서연이 거기에 ♠Q를 버려요. ${endOf("keep", "S6")}`,
        `♣Q로 시작하면 내가 먹고, 민준이 ♥A를 버려요. 하지만 서연은 ♣7을 내야 해서 ♠Q를 버리지 못해요. 다음 턴에 ♠6으로 시작하면 서연에게 남은 ♠가 ♠A와 ♠Q뿐이라 내가 먹지 않아요. 마지막 턴에는 ♥Q로 3점을 먹어요. ${endOf("keep", "CQ")}`,
      ],
      record: shownRecord("keep"),
    },
    ...LEAD_PROBLEMS.hunt.map(quizStep),
    {
      kind: "explain",
      title: "♠A나 ♠K가 있을 때",
      body: [
        "♠Q가 남의 손에 남아 있을 때 **♠A나 ♠K로 시작하면 ♠Q를 내가 먹기 쉬워요.** ♠A보다 높은 ♠는 없고, ♠K보다 높은 ♠는 ♠A뿐이기 때문이에요.",
        "그래서 **♠가 ♠A나 ♠K뿐이면 남이 먹을 다른 무늬로 시작해요.** ♠A와 ♠K는 남이 시작한 다른 무늬 턴에 버려요.",
        `이 판에서 ♠A로 시작하면 민준이 ♠Q를 내고, 그 턴을 내가 먹어요. ${endOf("high", "SA")}`,
        `◆4로 시작하면 지호가 더 높은 ◆로 먹고, 뒤 두 턴에 ♠K와 ♠A를 버려요. ${endOf("high", "D4")}`,
        "♠Q가 이미 나왔으면 ♠A와 ♠K도 다른 무늬의 높은 카드와 같아요.",
      ],
      record: shownRecord("high"),
    },
    ...LEAD_PROBLEMS.high.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**남이 먹을 카드로 시작해요.** 숫자가 낮아도 나만 가진 무늬면 내가 먹어요. 누군가에게 없는 무늬는 되도록 피하지만, 남이 먹을 카드라면 괜찮아요.",
        "**높은 하트로는 되도록 시작하지 않아요.** 남이 먹을 하트로는 시작해도 괜찮아요. 남이 먹을 다른 무늬도 있으면, 하트가 여러 장일 때는 다른 무늬로, 한 장뿐일 때는 하트로 시작해요.",
        "**♠Q가 남의 손에 있고 ♠K·♠A가 내 손에 없으면, 한 장뿐인 하트보다도 낮은 ♠로 먼저 시작해요.** ♠Q를 쥔 사람에게 다른 ♠도 있으면 달라요. 남이 먹을 다른 카드가 없으면 그 사람에게 있는 다른 무늬로 시작하고, 세 턴이 남았고 내 ♠가 여러 장이면 남이 먹을 다른 카드로 시작해요.",
        "**♠Q가 남의 손에 있고 내 ♠가 ♠A나 ♠K뿐이면 남이 먹을 다른 무늬로 시작해요.** ♠A와 ♠K는 남이 시작한 다른 무늬 턴에 버려요.",
        "서너 턴이 남았을 때 도움이 되는 요령이에요. 판마다 사정이 달라서 늘 가장 좋은 것은 아니에요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsLeadLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-lead",
      title: "선을 잡을 때",
      summary: "선일 때 어느 무늬의 어떤 카드로 시작할지 고르기",
    },
    buildSteps,
  );
