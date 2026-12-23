/*
 * 하트 초급 5 「낮은 카드와 긴 무늬·빈 무늬」 단원(docs/60-curriculum-hearts.md 초급 5). 서너 턴이 남고 네 사람의 손이 모두 보이는
 * 판에서, 무엇을 버리고 무엇을 남길지 고른다. 물음·풀이·표는 「판 끝 읽기」(endgame-lessons.ts)와 같은 틀을 쓰고, 판과 수순은
 * shape-scenes.ts에 적어 둔다.
 */
import { lazyLesson } from "@/tutorial/lazy-lesson";

import {
  answerRecord,
  openQuizStep,
  openRecord,
  playedOut,
  questionOf,
  resultLine,
  startOf,
} from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { ME } from "./hearts-record";
import {
  SHAPE_EXAMPLES,
  SHAPE_PROBLEMS,
  type ShapeProblem,
} from "./shape-scenes";
import type { HeartsLesson } from "./tutorial";

type Step = HeartsLesson["steps"][number];

/** 퀴즈 쪽이 어느 판인지. 시험이 읽는다 */
export const SHAPE_STEP_DATA = new Map<Step, ShapeProblem>();

function quizStep(problem: ShapeProblem): Step {
  const step = openQuizStep(problem, questionOf, (game, end) => {
    const now = end.round.tricks[startOf(game).round.trickIndex];
    const mine = now?.plays.find((p) => p.seat === ME)?.card;
    const ducked = problem.ducked?.[mine as string];
    return `${resultLine(game, end)}${ducked ? ` ${ducked}` : ""}`;
  });
  SHAPE_STEP_DATA.set(step, problem);
  return step;
}

type ExampleKey = keyof typeof SHAPE_EXAMPLES;

const shownRecord = (key: ExampleKey) => answerRecord(SHAPE_EXAMPLES[key]);

/** 설명 판에서 그 카드를 냈을 때 몇 점을 먹는지 */
const endOf = (key: ExampleKey, card: string) => {
  const { game, lines }: EndScene = SHAPE_EXAMPLES[key];
  return resultLine(game, playedOut(game, lines[card] as string));
};

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "무엇을 버리고 무엇을 남길까",
      body: [
        "남이 시작한 무늬가 나에게 없으면 아무 카드나 버릴 수 있어요. 이때 무엇을 남기는지에 따라 뒤 턴에 먹는 점수가 달라져요.",
        "실제 판에서는 남의 손이 보이지 않아요. 여기서는 까닭을 알아보기 쉽게, 이번 턴까지 서너 턴이 남은 판에서 네 사람의 손을 모두 보여 줄게요. 표 맨 위 「손」 줄이 저마다 남은 카드이고, 그 아래는 이번 턴에 이미 나온 카드예요. 카드는 선부터 표의 오른쪽으로 차례로 내고, 지호 다음은 나예요.",
        "**카드가 높은지 낮은지는 남에게 남은 같은 무늬와 견줘요.** 이 단원에서는 남은 것이 모두 내 카드보다 높으면 낮은 카드, 하나라도 내 카드보다 낮으면 높은 카드라고 할게요. 그래서 5가 높은 카드일 때도, Q가 낮은 카드일 때도 있어요. 남에게 그 무늬가 하나도 없으면 숫자가 낮아도 그 카드로 시작한 내가 먹어요.",
        "이 판에서 내 ◆9는 서연의 ◆3보다 높은 카드예요. 내 ♣3은 지호의 ♣5보다, 내 ♠3은 민준의 ♠10보다 낮은 카드예요.",
        "다른 세 사람이 나에게 가장 많이 먹이려고 낸다고 보고 골라요. 벌써 두 사람 이상이 점수 카드를 먹은 판이라 문 슛은 나오지 않아요.",
      ],
      record: openRecord(SHAPE_EXAMPLES.low.game),
    },
    {
      kind: "explain",
      title: "낮은 카드는 남겨요",
      body: [
        "**버릴 때는 높은 카드를 버리고 낮은 카드를 남겨요.** 낮은 카드는 남이 그 무늬로 시작해도 아래로 피하기를 할 수 있어요. 높은 카드를 남기면 그 무늬 턴을 내가 먹기 쉬워요. 먹으면 다음 턴도 내가 시작해야 해요.",
        "손에 ♠Q가 있거나, ♠Q가 아직 나오지 않았는데 ♠A나 ♠K가 있으면 1단원에서 배운 대로 그것부터 버려요. 이 단원의 판에는 그런 카드가 없어요.",
        `높은 ◆9를 버리면 아래 표처럼 흘러요. 왼쪽 숫자는 몇 번째 턴인지, 노란 테두리는 그 턴을 먹은 카드, 분홍 바탕은 점수 카드예요. 뒤 두 턴에 ♣3과 ♠3을 내요. ♠Q는 서연이 먹어요. ${endOf("low", "D9")}`,
        `낮은 ♣3을 버리면 ◆9가 남아요. 지호가 ◆5로 시작한 턴을 ◆9로 먹고, 민준이 거기에 ♠Q를 버려요. ${endOf("low", "C3")}`,
      ],
      record: shownRecord("low"),
    },
    ...SHAPE_PROBLEMS.low.map(quizStep),
    {
      kind: "explain",
      title: "마지막까지 남길 낮은 카드",
      body: [
        "턴을 먹으면 다음 선이 돼요. 선은 카드를 버릴 수 없고, 가진 카드로 턴을 시작해야 해요.",
        "이때 남이 먹을 카드로 시작해서 다음 선을 남에게 주는 것을 **선을 넘긴다**고 해요. **낮은 카드가 한 장 남아 있고 남에게도 그 무늬가 있으면, 마지막 몇 턴에도 선을 넘길 수 있어요.** 낮은 하트도 마찬가지예요.",
        `이 판은 내가 선이고, 낮은 카드는 ♥3뿐이에요. ♥3으로 시작하면 서연이 ♥Q로 먹고, 뒤 두 턴에 ◆9와 ♣K를 버려요. ♠Q는 서연이 먹어요. ${endOf("exit", "H3")}`,
        `♣K는 남은 ♣ 가운데 가장 높은 카드예요. ♣K로 시작하면 내가 먹고, 서연이 거기에 ♠Q를 버려요. ${endOf("exit", "CK")}`,
      ],
      record: shownRecord("exit"),
    },
    {
      kind: "explain",
      title: "낮은 하트도 남겨요",
      body: [
        "버릴 기회가 오면 1점짜리 하트부터 버리고 싶어져요. 높은 하트라면 버려요. 하지만 **낮은 하트는 점수 카드라도 남기고, 다른 무늬의 높은 카드를 버려요.**",
        "낮은 하트는 하트 턴을 아래로 피할 때도, 마지막 몇 턴에 선을 넘길 때도 쓰여요. **일찍 다 써 버리면 나중에 하트 턴을 먹기 쉬워요.**",
        `이 판에서 ♥4와 ♥5는 모두 낮은 카드이고, ◆9는 서연의 ◆3보다 높은 카드예요. ◆9를 버리면 뒤 두 턴에 ♥4와 ♥5를 버려요. ${endOf("heart", "D9")}`,
        `♥5를 버리면 ◆9가 남아요. 서연이 ◆3으로 시작한 턴을 ◆9로 먹고, 민준이 거기에 ♥Q를 버려요. ${endOf("heart", "H5")}`,
      ],
      record: shownRecord("heart"),
    },
    ...SHAPE_PROBLEMS.heart.map(quizStep),
    {
      kind: "explain",
      title: "빈 무늬는 버릴 기회",
      body: [
        "내 손에 한 장도 없는 무늬를 **빈 무늬**라고 할게요. 남이 빈 무늬로 시작하면 그 턴은 먹지 않고, 위험한 카드를 버릴 수 있어요.",
        "그래서 **높은 카드가 여럿이면, 그 무늬가 한 장뿐인 것부터 버려요.** 빈 무늬가 하나 늘어서 버릴 기회가 또 생겨요. 한 장뿐이어도 낮은 카드라면 남겨요.",
        "1단원에서는 높은 하트부터 버렸지만, 서너 턴이 남았을 때는 **한 장뿐인 높은 카드가 먼저예요.** 하트가 여러 장이면 판마다 다르지만, 평균으로는 이 차례가 적게 먹어요. 한 장뿐인 높은 카드가 여럿이면 하트부터, 하트가 없으면 남에게 더 높은 카드가 적게 남은 것부터 버려요.",
        `이 판에서 세 장은 모두 높은 카드이고, ◆는 ◆8 한 장뿐이에요. ◆8을 버리면 ◆가 빈 무늬가 돼요. 서연이 ◆로 시작하는 뒤 두 턴에 ♥9와 ♥7을 버려요. ♠Q는 서연이 먹어요. ${endOf("empty", "D8")}`,
        `♥9를 버리면 ◆8이 남아요. 서연이 ◆6으로 시작한 턴을 ◆8로 먹고, 지호가 거기에 ♠Q를 버려요. ${endOf("empty", "H9")}`,
      ],
      record: shownRecord("empty"),
    },
    {
      kind: "explain",
      title: "선일 때 무늬 비우기",
      body: [
        "내가 선이면 버릴 수 없으니, 버릴 때와 달리 남이 먹을 카드를 먼저 써서 선을 넘겨요. 같은 무늬가 있는 사람 가운데 한 명이라도 내 카드보다 높은 카드만 있으면 남이 먹을 카드예요. **그런 카드가 여러 무늬에 있으면, 한 장뿐인 무늬로 시작해요.** 그러면 그 무늬가 빈 무늬가 돼요.",
        "한 장뿐인 무늬가 여럿이면 하트부터 시작하고, 하나도 없으면 하트는 뒤로 미뤄요. 다만 낮은 ♠로 ♠Q를 끌어낼 수 있으면 그것이 먼저예요.",
        `이 판에서 ♣4와 ◆3은 모두 남이 먹을 낮은 카드이고, ◆는 ◆3 한 장뿐이에요. ◆3으로 시작하면 지호가 ◆4로 먹고, ◆는 빈 무늬가 돼요. 뒤 두 턴에 ♣J와 ♣4를 버려요. ♠Q는 서연이 먹어요. ${endOf("lead", "D3")}`,
        `♣4로 시작해도 민준이 먹지만, 높은 ♣J가 남아서 빈 무늬가 되지 않아요. 민준이 ♣9로 시작한 턴을 ♣J로 먹어요. 그때까지 지호가 ◆를 모두 버려서, 마지막 턴의 ◆3까지 먹고 거기에 ♠Q가 버려져요. ${endOf("lead", "C4")}`,
      ],
      record: shownRecord("lead"),
    },
    ...SHAPE_PROBLEMS.empty.map(quizStep),
    {
      kind: "explain",
      title: "긴 무늬의 위험",
      body: [
        "한 무늬가 손에 여러 장 모여 있으면 그 무늬를 **긴 무늬**라고 할게요. 서너 장만 남은 손에서는 두 장이어도 긴 무늬예요. 긴 무늬는 좀처럼 비지 않아서, 판 끝까지 손에 남기 쉬워요.",
        "**높은 카드만 있는 긴 무늬는 위험해요.** 그 무늬로 시작하면 내가 먹기 쉽고, 먹으면 다음 턴도 내가 시작해야 해요. 선을 남에게 넘기지 못해서 여러 턴을 잇달아 먹을 수 있어요.",
        "**낮은 카드가 섞인 긴 무늬는 달라요.** 낮은 카드로 시작하면 선을 넘길 수 있어요.",
        `이 판은 내가 선이고, ♣에는 높은 ♣K와 높은 ♣Q만 있어요. 낮은 ◆2로 시작하면 지호가 ◆6으로 먹고, 뒤 두 턴에 ♣K와 ♣Q를 버려요. ♠Q는 민준이 먹어요. ${endOf("long", "D2")}`,
        `♣K로 시작하면 서연이 ♣6으로 피해서 내가 먹어요. 뒤 두 턴도 내가 시작해서 모두 먹어요. ♠Q는 내가 먹어요. ${endOf("long", "CK")}`,
      ],
      record: shownRecord("long"),
    },
    {
      kind: "explain",
      title: "긴 무늬에 낮은 카드만 남기기",
      body: [
        "한 장뿐인 높은 카드가 없으면 1단원의 차례대로 가장 높은 하트부터 버려요. 높은 하트도 없으면, **높은 카드와 낮은 카드가 섞인 무늬를 찾아 높은 카드를 버려요.** 낮은 카드만 남은 무늬는 여러 장이어도 아래로 피하기 쉬워요.",
        "높은 카드만 여러 장인 무늬도 있으면 어느 쪽부터 버릴지는 판마다 달라요. 남에게 더 낮은 카드가 한 장뿐이면 섞인 무늬는 급하지 않아요.",
        "섞인 무늬도 없으면 가장 높은 카드를 버려요. 손에 낮은 카드만 있으면 무엇을 버려도 더 먹지 않아요.",
        `이 판에서 ♠6과 ♠J는 모두 높은 카드이고, ♣에는 높은 ♣8과 낮은 ♣4가 섞여 있어요. ♣8은 지호의 ♣6과 ♣7보다 높은 카드예요. ♣8을 버리면 지호가 ♣6으로 시작한 턴을 ♣4로 피하고, 그다음 턴에 ♠J를 버려요. 마지막 턴만 ♠6으로 먹어요. ♠Q는 지호가 먹어요. ${endOf("mixed", "C8")}`,
        `♠J를 버리면 높은 ♠6이 남고, ♣에도 높은 ♣8이 남아요. 지호가 ♣6으로 시작한 턴을 ♣8로 먹고, 서연이 거기에 ♠Q를 버려요. ${endOf("mixed", "SJ")} 그 턴을 ♣4로 피했다면 모두 17점이에요.`,
      ],
      record: shownRecord("mixed"),
    },
    ...SHAPE_PROBLEMS.mixed.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**버릴 때는 높은 카드를 버리고 낮은 카드를 남겨요.** 높은지 낮은지는 남에게 남은 같은 무늬와 견줘요. 낮은 하트는 점수 카드라도 남겨요.",
        "**맨 먼저 ♠Q를 버려요. ♠Q가 아직 나오지 않았으면 ♠A와 ♠K도 버려요. 그다음은 한 장뿐인 높은 카드, 높은 하트, 섞인 무늬의 높은 카드, 가장 높은 카드 차례예요.** 한 장뿐인 높은 카드가 여럿이면 하트부터, 하트가 없으면 남에게 더 높은 카드가 적게 남은 것부터 버려요. 손에 낮은 카드만 있으면 아무거나 버려요.",
        "**내가 선이고 남이 먹을 카드가 여러 무늬에 있으면, 하트여도 한 장뿐인 무늬로 시작해요.** 한 장뿐인 무늬가 없으면 하트는 뒤로 미루고, 낮은 ♠로 ♠Q를 끌어낼 수 있으면 그것이 먼저예요. 높은 카드만 있는 긴 무늬로 시작하면 여러 턴을 잇달아 먹을 수 있어요.",
        "서너 턴이 남았을 때 도움이 되는 요령이에요. 판마다 사정이 달라서 늘 가장 좋은 것은 아니에요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsShapeLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-shape",
      title: "낮은 카드와 긴 무늬·빈 무늬",
      summary: "판 끝에 적게 먹도록 버릴 카드와 남길 카드 고르기",
    },
    buildSteps,
  );
