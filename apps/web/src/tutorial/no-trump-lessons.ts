/*
 * 마이티 고급 3 「노기루다·노프렌드·런」 단원(docs/60-curriculum-mighty.md 고급 3). 돈이 커지는 판 가르기 → 간이 없어 이기는 낮은 카드 →
 * 먼저 지고 선을 되찾기 → 노기루다를 막는 야당 → 런 하기 → 런 막기 → 어느 방법인지 알리지 않는 섞인 문제 → 다른 규칙의 2배 → 정리
 * 차례다. 2배와 4배의 셈은 중급 5(bid-value-lessons.ts)와 입문 8(score-lessons.ts)에서 배웠다.
 *
 * 돈을 묻는 문제의 답은 엔진의 점수 셈으로 정해진다. 나머지 문제는 세 턴이 남고 다섯 손이 보이는 판(no-trump-boards.ts)이고, 정답이
 * 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import { subj } from "@/lib/josa";

import { answerSlots, shuffledOrder } from "./answer-slots";
import { exampleRecord, openQuiz, resultLine } from "./endgame-lessons";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  NO_TRUMP_EXAMPLES,
  NO_TRUMP_MIXED,
  NO_TRUMP_PROBLEMS,
  type NoTrumpConcept,
  type NoTrumpProblem,
} from "./no-trump-boards";
import { type AsksStandard, asStandard } from "./standard-rules";

/** 정답 화면 자리를 정하는 씨앗이기도 하다(`placer`) */
export const NO_TRUMP_LESSON_ID = "no-trump";

/* ---------- 돈이 커지는 판 ---------- */

/** 기루다와 프렌드만 다른 세 판 */
export const DEALS = {
  usual: "기루다 ♥, 프렌드와 함께",
  alone: "기루다 ♥, 노프렌드",
  noTrump: "노기루다, 프렌드와 함께",
} as const;
export type Deal = keyof typeof DEALS;

/** 세 판의 공약이 같을 때, 그 사람이 돈을 가장 많이 내는 판은 어느 것인가 */
export interface MoneyProblem extends AsksStandard {
  payer: "야당 한 사람" | "주공";
  goal: number;
  /** 판마다 여당이 얻은 점수 카드 */
  points: Record<Deal, number>;
  right: Deal;
  explain: string;
}

export const MONEY_PROBLEMS: readonly MoneyProblem[] = [
  {
    payer: "야당 한 사람",
    standard: true,
    goal: 15,
    points: { usual: 17, alone: 17, noTrump: 17 },
    right: "noTrump",
    explain:
      "노기루다로 이기면 야당 한 사람이 내는 돈이 2배가 돼요. 노프렌드로 이긴 주공도 많이 받지만, 내는 야당이 네 사람으로 늘어서 그래요. 야당 한 사람이 내는 돈은 그대로예요.",
  },
  {
    payer: "주공",
    goal: 15,
    // 모자란 장수만 보면 프렌드와 함께한 판을, 져도 노기루다가 2배인 줄 알면 노기루다를 고른다
    points: { usual: 10, alone: 12, noTrump: 11 },
    right: "alone",
    explain:
      "진 판의 기본 점수는 공약에 모자란 장수예요. 노프렌드로 진 주공은 네 사람 몫을 혼자 내요. 3장이 모자라니 3 × 4 = 12점이에요. 프렌드와 함께한 두 판의 주공은 두 사람 몫을 내요. 기루다가 ♥인 판은 5장이 모자라 5 × 2 = 10점이에요. 노기루다는 졌을 때 2배가 아니라서, 4장이 모자란 4 × 2 = 8점이에요.",
  },
];

/** 장수가 판마다 다르면 보기에 장수를 함께 적는다 */
const dealOption = ({ points }: MoneyProblem, deal: Deal) =>
  new Set(Object.values(points)).size === 1
    ? DEALS[deal]
    : `${DEALS[deal]}, ${points[deal]}장`;

/* ---------- 쪽 ---------- */

export const NO_TRUMP_MONEY_DATA = new Map<Step, MoneyProblem>();
export const NO_TRUMP_DATA = new Map<
  Step,
  { problem: NoTrumpProblem; page: NoTrumpConcept | "mixed" }
>();

/** 보기를 화면 차례로 놓는다. 단원의 문제를 쪽 차례대로 하나씩 넘긴다 */
type Place = <T>(options: readonly T[], answer: T) => T[];

/** 보기 차례를 단원이 정한다. 까닭은 고급 2(joker-play-lessons.ts `placer`)와 같다 */
function placer(): Place {
  const plays = [...Object.values(NO_TRUMP_PROBLEMS).flat(), ...NO_TRUMP_MIXED];
  const slots = answerSlots(NO_TRUMP_LESSON_ID, [
    ...MONEY_PROBLEMS.map(() => Object.keys(DEALS).length),
    ...plays.map((p) => Object.keys(p.lines).length),
  ]);
  let next = 0;
  return (options, answer) => {
    const i = next++;
    return shuffledOrder(
      `${NO_TRUMP_LESSON_ID}#${i}`,
      options.length,
      options.indexOf(answer),
      slots[i] as number,
    ).map((k) => options[k] as (typeof options)[number]);
  };
}
const PLACED = "노기루다와 런";

function moneyStep(problem: MoneyProblem, place: Place): Step {
  const { payer, goal, points, right, explain } = problem;
  const answer = dealOption(problem, right);
  const placed = place(
    (Object.keys(DEALS) as Deal[]).map((d) => dealOption(problem, d)),
    answer,
  );
  const same = new Set(Object.values(points)).size === 1;
  const step: Step = {
    kind: "quiz",
    question: asStandard(
      problem,
      `세 판 모두 공약은 ${goal}이고, ${same ? `여당이 점수 카드 ${points.usual}장을 얻어서` : "여당이"} ${points[right] >= goal ? "이겼어요" : "졌어요"}. ${same ? "" : "보기 끝에 적은 장수는 여당이 얻은 점수 카드예요. "}**${subj(payer)} 돈을 가장 많이 내는 판은 어느 것일까요?**`,
    ),
    options: placed,
    answer: placed.indexOf(answer),
    placed: PLACED,
    explain,
  };
  NO_TRUMP_MONEY_DATA.set(step, problem);
  return step;
}

function openStep(
  problem: NoTrumpProblem,
  page: NoTrumpConcept | "mixed",
  place: Place,
): Step {
  // 보기와 고른 뒤의 판이 모두 `lines` 차례를 따른다
  const lines = Object.fromEntries(
    place(Object.keys(problem.lines), problem.answer).map((move) => [
      move,
      problem.lines[move] as string,
    ]),
  );
  const step = Object.assign(openQuiz({ ...problem, lines }, true), {
    placed: PLACED,
  });
  NO_TRUMP_DATA.set(step, { problem, page });
  return step;
}

const shown = (page: NoTrumpConcept) =>
  exampleRecord(NO_TRUMP_EXAMPLES[page], true);

/** 그 카드를 냈을 때 여당이 모두 몇 장이고 공약을 지키는지, 런을 하는지 */
const endOf = (page: NoTrumpConcept, move: string) => {
  const { game, lines, run } = NO_TRUMP_EXAMPLES[page];
  return resultLine(game, lines[move] as string, run);
};

function buildSteps(): Step[] {
  const place = placer();
  const practice = (page: NoTrumpConcept) =>
    NO_TRUMP_PROBLEMS[page].map((p) => openStep(p, page, place));
  return [
    {
      kind: "explain",
      title: "돈이 커지는 판 셋",
      body: [
        "기루다 없이 하는 **노기루다**, 프렌드 없이 하는 **노프렌드**, 점수 카드 20장을 모두 가져오는 **런**은 돈이 커지는 판이에요. 커지는 방식은 두 가지예요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "**노기루다와 런은 이겼을 때 2배예요.** 야당 한 사람이 내는 돈이 2배가 돼요. 런은 공약이 20이 아니어도 돼요. 졌을 때는 노기루다도 2배가 아니에요. 노기루다로 런까지 하면 2배가 두 번 겹쳐서 4배예요.",
        "**노프렌드는 주공의 몫이 커져요.** 프렌드가 있으면 주공은 야당 두 사람 몫을 받거나 내요. 혼자 하면 네 사람 몫을 받거나 내요.",
        "그래서 노프렌드는 졌을 때 내는 돈도 함께 커져요.",
      ],
    },
    ...MONEY_PROBLEMS.map((p) => moneyStep(p, place)),
    {
      kind: "explain",
      title: "노기루다에서는 낮은 카드도 이겨요",
      body: [
        "여기부터는 세 턴이 남고 다섯 사람의 손이 모두 보이는 판을 끝까지 따져 봐요. 모두가 자기 편에 가장 좋은 카드를 낸다고 봐요.",
        "노기루다에는 간이 없어요. **그래서 선이 낸 무늬가 다른 사람에게 없으면 낮은 카드도 이겨요.** 선이 낸 무늬가 아닌 카드로 이기는 길은 마이티와 조커뿐이에요.",
        `이 판에서 나는 주공이고, 마이티와 조커는 이미 나왔어요. ♠는 나에게만 남았어요. ♠9를 내면 이 턴을 이겨요. ${endOf("long", "S9")}`,
        `♥7을 내면 민준이 ♥J로 이겨요. 같은 야당이 이기는 턴이라, 지호가 남긴 ♥K는 나오지 않아요. 그 뒤로는 내가 선이 되지 못해서, 마지막 턴에 ♠9를 내도 소용없어요. ${endOf("long", "H7")}`,
        `◆Q를 내면 하린이 ◆K로 이겨요. 그 뒤로는 하린이 ♣로 이어 가서, 남긴 ♠9는 이길 기회가 없어요. ${endOf("long", "DQ")}`,
      ],
      record: shown("long"),
    },
    ...practice("long"),
    {
      kind: "explain",
      title: "먼저 지고 선 되찾기",
      body: [
        "낮은 카드가 이기려면 그 무늬의 높은 카드가 먼저 나와야 해요. 그러려면 한 턴을 져야 할 때가 있어요. **그때는 선을 되찾을 카드를 손에 남겨 두고 져요.**",
        `이 판은 노기루다이고, 나는 주공이에요. ◆9를 내면 하린이 ◆Q로 이겨요. 다음 턴은 하린의 ♥9를 ♥K로 이겨서 선을 되찾아요. 이제 ◆는 나에게만 있어서 마지막 턴은 ◆10이 이겨요. ${endOf("back", "D9")}`,
        `♥K를 먼저 내면 이 턴은 이겨요. 다음 턴은 하린이 ◆Q로 이기는데, 선을 되찾을 카드가 없어요. 마지막 턴도 하린이 ♥10으로 이겨요. ${endOf("back", "HK")}`,
        `◆10을 내도 하린의 ◆Q가 나와요. 하지만 점수 카드인 ◆10까지 하린이 가져가요. ${endOf("back", "D10")}`,
        "어차피 질 카드라면, 상대편 손에 그 무늬가 남아 있을 때 내요. 그 무늬가 떨어진 상대편은 다른 무늬의 점수 카드를 실을 수 있어요.",
      ],
      record: shown("back"),
    },
    ...practice("back"),
    {
      kind: "explain",
      title: "노기루다 막기",
      body: [
        "이번에는 야당인 내가 선이에요. 주공이 선이면 자기가 이길 수 있는 무늬를 골라 내요. 야당이 선이면 주공도 야당이 고른 무늬를 따라야 하고, 그 무늬가 없어도 노기루다라서 간을 칠 수 없어요. **그러니 주공에게 없고 같은 야당이 이길 수 있는 무늬를 내서, 같은 야당이 선을 잡게 해요.**",
        `이 판은 노기루다예요. 주공인 지호에게는 ♣가 없어요. ♣5를 내면 민준이 ♣K로 이겨요. 지호는 다음 턴에야 ◆K로 이겨요. ${endOf("away", "C5")}`,
        `♥7을 내면 지호가 ♥Q로 이겨요. 다음 턴도 지호가 ◆K로 이겨요. ${endOf("away", "H7")}`,
        "여기서는 주공에게 없는 무늬를 표의 「손」에서 찾으면 돼요. 손이 보이지 않는 판에서는 앞 턴의 기록을 봐요. 마이티나 조커가 아닌 카드로 선 무늬를 따라 내지 않았으면 그 무늬가 없어요.",
      ],
      record: shown("away"),
    },
    ...practice("away"),
    {
      kind: "explain",
      title: "런 하기",
      body: [
        "런은 점수 카드를 모두 가져와야 해요. 표준 규칙에서는 주공이 묻은 점수 카드도 여당의 것으로 세요. 그래서 **점수 카드를 하나도 빼앗기지 않는 차례**를 찾아요. 점수 카드가 없는 턴은 져도 돼요.",
        `이 판의 기루다는 ◆이고, 나는 주공이에요. 지금까지 나온 점수 카드는 모두 여당이 얻었어요. 프렌드인 지호가 ♣9로 이기고 있어요. ♠8을 버리면 내 손에는 이길 카드만 남아요. 다음 턴에 지호가 ♣10을 내면, 버릴 카드가 없으니 ◆8로 간을 쳐요. 마지막 턴은 마이티로 이겨요. ${endOf("run", "S8")}`,
        `◆8로 이 턴에 간을 치면 우리 편이 이기고 있던 턴에 기루다를 쓴 거예요. 마지막 턴에는 남긴 ♠8이 민준의 ♠K에 져요. 마이티를 먼저 써도 ♠8이 남는 것은 같아요. ${endOf("run", "D8")}`,
        "같은 편이 이기고 있으면 질 카드를 먼저 버리고, 이길 카드는 뒤에 남겨요. 내가 선이면 같은 편이 이길 수 있는 무늬를 내요. 그 턴에 상대의 높은 카드까지 나오면 뒤의 턴도 이기기 쉬워요.",
      ],
      record: shown("run"),
    },
    ...practice("run"),
    {
      kind: "explain",
      title: "런 막기",
      body: [
        "야당은 공약을 막지 못했어도 할 일이 남아요. **점수 카드를 하나만 가져와도 런이 깨져요.** 그러면 런 때문에 붙는 2배가 없어져요.",
        `이 판의 기루다는 ◆이고, 나는 야당이에요. 주공인 하린이 마이티로 이기고 있어요. 이 턴은 이길 수 없으니 ♠2를 버려요. 다음 턴에는 ♣A를 버려요. ♣A는 빼앗겨도 괜찮아요. 하린은 마지막 턴에 ♠9를 내요. 그때 남긴 ♠K로 이기면, 점수 카드인 ♠K를 야당이 가져와서 런이 깨져요. ${endOf("stop", "S2")}`,
        `♠K를 내면 마이티에 져서 빼앗겨요. 마지막 턴은 하린이 ♠9로 이겨요. ${endOf("stop", "SK")}`,
        "뒤의 턴을 이길 수 있는 카드는 끝까지 남겨요. 같은 야당이 이기고 있고 내 뒤에 이길 여당이 없으면, 점수 카드를 실어도 돼요.",
      ],
      record: shown("stop"),
    },
    ...practice("stop"),
    {
      kind: "explain",
      title: "어느 방법을 쓸지 고르기",
      body: [
        "지금까지는 문제를 풀기 전에 쓸 방법을 알려 줬어요. 이어지는 다섯 문제는 **어느 방법을 쓸 판인지부터** 골라요.",
        "표에서 기루다가 있는지, 내가 여당인지 야당인지 먼저 봐요. 그다음에는 물음이 공약을 말하는지 런을 말하는지 봐요.",
      ],
    },
    ...NO_TRUMP_MIXED.map((p) => openStep(p, "mixed", place)),
    {
      kind: "explain",
      title: "2배가 더 붙는 방",
      body: [
        "방의 옵션에 따라 2배가 붙는 판이 더 있어요. 표준 규칙에서는 꺼져 있어요.",
        "**노프렌드 2배**가 켜진 방에서는 주공이 프렌드를 부를 때 노프렌드로 정하고 이기면 야당 한 사람이 내는 돈도 2배예요. 네 사람 몫에 2배가 겹쳐서, 프렌드가 있을 때의 4배를 받아요.",
        "백런은 야당이 점수 카드를 공약 장수만큼, 또는 그보다 많이 가져간 판이에요. 몇 장부터 백런인지는 방마다 달라요. **백런 2배**가 켜진 방에서는 이때 여당이 내는 돈이 2배예요. 이런 방에서는 이미 진 판이어도 여당이 한 장이라도 더 가져와 백런을 피할 까닭이 있어요.",
      ],
    },
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**돈은** 노기루다나 런으로 이기면 2배예요. 노프렌드는 이겨도 져도 주공이 네 사람 몫을 받거나 내요.",
        "**노기루다의 주공이면** 다른 사람에게 없는 무늬의 카드로 이겨요. 져야 할 턴은 먼저 지고, 선을 되찾을 카드를 남겨요.",
        "**노기루다의 야당이면** 나에게만 남은 무늬의 카드로 이겨요. 그런 카드가 없으면 주공에게 없고 같은 야당이 이길 수 있는 무늬를 내서 선을 넘겨요.",
        "**런을 할 때는** 질 카드를 같은 편이 이기는 턴에 버려요. **런을 막을 때는** 이길 카드를 끝까지 남겨요. 같은 야당이 이기고 있고 내 뒤에 이길 여당이 없으면 점수 카드를 실어요.",
      ],
    },
  ];
}

export const noTrumpLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: NO_TRUMP_LESSON_ID,
      title: "노기루다·노프렌드·런",
      summary: "돈이 커지는 판 가르기, 노기루다로 두고 막기, 런 하고 막기",
    },
    buildSteps,
  );
