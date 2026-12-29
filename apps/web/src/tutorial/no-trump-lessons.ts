/*
 * 마이티 고급 3 「노기루다·노프렌드·런」 단원(docs/60-curriculum-mighty.md 고급 3). 돈이 커지는 판 가르기 → 간이 없어 이기는 낮은 카드 →
 * 먼저 지고 선을 되찾기 → 노기루다를 막는 야당 → 런 하기 → 런 막기 → 어느 방법인지 알리지 않는 섞인 문제 → 다른 규칙의 2배 → 정리
 * 차례다. 2배와 4배의 셈은 중급 5(bid-value-lessons.ts)와 입문 8(score-lessons.ts)에서 배웠다.
 *
 * 돈을 묻는 문제의 답은 엔진의 점수 셈으로 정해진다. 나머지 문제는 세 턴이 남고 다섯 손이 보이는 판(no-trump-boards.ts)이고, 정답이
 * 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import { SUIT_SYMBOL } from "@/game/terms";
import { ro, subj } from "@/lib/josa";
import { signedGrouped } from "@/lib/signed";

import { answerSlots, shuffledOrder } from "./answer-slots";
import { sortedHand } from "./basics";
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
import { BID_HANDS, type BidHandId } from "./no-trump-hands";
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

/* ---------- 무엇을 부를까 ---------- */

/**
 * 고수 컴퓨터끼리 두 갈래로 둔 600판(묶음 둘)의 결과. 시험이 기록(no-trump-pairs-a·b.json)과 견준다. `money`는 주공이 한 판에
 * 주고받은 돈의 평균을 화면의 돈으로 적은 것이다
 */
export const NO_TRUMP_MEASURED = {
  flatHigh: {
    front: { won: 507, runs: 50, money: 132 },
    back: { won: 520, runs: 87, money: 83 },
  },
  longBack: {
    front: { won: 519, runs: 87, money: 177 },
    back: { won: 593, runs: 299, money: 210 },
  },
  longAlone: {
    front: { won: 326, runs: 13, money: 29 },
    back: { won: 547, runs: 76, money: 83 },
  },
  friendLong: {
    front: { won: 510, runs: 46, money: 112 },
    back: { won: 595, runs: 223, money: 151 },
  },
  friendShort: {
    front: { won: 229, runs: 2, money: -71 },
    back: { won: 504, runs: 47, money: 56 },
  },
} as const satisfies Record<string, { front: Arm; back: Arm }>;
type Arm = { won: number; runs: number; money: number };

/** 표의 한 줄: 이긴 판, 런, 주공의 돈. 좁은 칸에서 「6장 이상」이 갈리지 않게 줄바꿈 없는 빈칸으로 잇는다 */
const armRow = (name: string, { won, runs, money }: Arm) => [
  name.replace("장 ", "장\xa0"),
  String(won),
  String(runs),
  signedGrouped(money),
];
const ARM_COLUMNS = ["이긴 판", "런", "돈"];
const ARM_CAPTION =
  "고수 컴퓨터끼리 표준 규칙의 공약 13으로 600판씩 둔 결과예요. 돈은 주공이 한 판에 주고받은 화면의 돈(점수의 10배) 평균이에요.";
const LONG_NOTE =
  "평균이라 패마다 다를 수 있어요. 세 판에 한 판쯤은 노기루다로 했을 때 돈이 더 많았어요.";

/**
 * 처음 받은 열 장으로 두 공약을 해 봤을 때 주공의 돈이 더 많았던 쪽과 그쪽이 이긴 판. 네 보기의 참과 거짓은 모두 바로 그 패로 잰
 * 기록(no-trump-hands-a·b.json)에서 나온다. 재 보지 않은 부름은 보기로 두지 않는다.
 * 노프렌드로 할지 묻는 문제는 없다: 재 본 패의 차이가 기준(두 묶음 모두 표준 오차의 세 배)에 못 미쳤다
 */
export interface BidProblem {
  hand: BidHandId;
  right: BidAnswer;
  explain: string;
}
/** 돈이 더 많았던 쪽(앞은 노기루다, 뒤는 가장 많은 무늬를 기루다로)과, 이긴 판이 비슷했는지 그쪽이 훨씬 많았는지 */
export type BidAnswer = `${"front" | "back"}${"Close" | "More"}`;

/** 600판에서 이긴 판의 차이가 이만큼까지면 비슷하다고 말한다 */
export const CLOSE_WINS = 30;

export const bidOptions = ({
  hand,
}: Pick<BidProblem, "hand">): Record<BidAnswer, string> => {
  const back = `기루다 ${SUIT_SYMBOL[BID_HANDS[hand].kiruda]}`;
  return {
    frontClose: "노기루다, 이긴 판은 비슷함",
    frontMore: "노기루다, 이긴 판도 많음",
    backClose: `${back}, 이긴 판은 비슷함`,
    backMore: `${back}, 이긴 판도 많음`,
  };
};

/** 하나를 풀고 다른 하나를 짐작하지 않게 떨어뜨려 놓는다: 앞의 것은 긴 무늬를 말하는 두 쪽 뒤, 뒤의 것은 「노프렌드가 드문 까닭」 뒤 */
export const BID_PROBLEMS = [
  {
    hand: "flat",
    right: "frontClose",
    explain:
      "가장 많은 무늬도 세 장이고, A·K·조커가 모두 다섯 장이에요. 기루다로 할 만큼 긴 무늬가 없어서, 이긴 판이 노기루다 534판, 기루다 537판으로 비슷했어요. 그래서 이겼을 때 2배를 받는 노기루다의 돈이 더 많았어요.",
  },
  {
    hand: "longOne",
    right: "backMore",
    explain:
      "◆가 A와 K까지 여섯 장이에요. 하지만 선을 되찾아 올 카드가 ♣A 한 장뿐이라, 노기루다로는 넘어간 선을 되찾기 어려워요. 이긴 판이 노기루다 415판, 기루다 588판으로 크게 벌어져서, 노기루다가 이겼을 때 2배를 받아도 기루다의 돈이 더 많았어요. 런도 ◆를 기루다로 했을 때 더 많았어요.",
  },
] as const satisfies readonly BidProblem[];

/* ---------- 쪽 ---------- */

export const NO_TRUMP_MONEY_DATA = new Map<Step, MoneyProblem>();
export const NO_TRUMP_BID_DATA = new Map<Step, BidProblem>();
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
    ...BID_PROBLEMS.map((p) => Object.keys(bidOptions(p)).length),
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

function bidStep(problem: BidProblem, place: Place): Step {
  const { hand, right, explain } = problem;
  const { cards, kiruda } = BID_HANDS[hand];
  const options = bidOptions(problem);
  const placed = place(Object.values(options), options[right]);
  const step: Step = {
    kind: "quiz",
    question: `처음 받은 열 장이에요. 고수 컴퓨터끼리 이 패로 표준 규칙의 공약 13을 노기루다와 기루다 ${ro(SUIT_SYMBOL[kiruda])} 600판씩 뒀어요. **주공의 돈이 평균 더 많았던 쪽과, 그쪽이 이긴 판 수로 맞는 것은 무엇일까요?** ${CLOSE_WINS}판 안의 차이는 비슷한 것으로 봐요.`,
    cards: sortedHand(cards, kiruda),
    options: placed,
    answer: placed.indexOf(options[right]),
    placed: PLACED,
    explain,
  };
  NO_TRUMP_BID_DATA.set(step, problem);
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
        "노기루다에는 간, 곧 선이 낸 무늬가 없을 때 기루다를 내서 이기는 일이 없어요. **그래서 선이 낸 무늬가 다른 사람에게 없으면 낮은 카드도 이겨요.** 선이 낸 무늬가 아닌 카드로 이기는 길은 마이티와 조커뿐이에요.",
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
        "런의 2배는 공약을 지켰을 때만 붙어요. 공약을 놓치면 돈을 받지 못하고 내야 해요. 그래서 런을 노리기 전에 공약을 놓칠 위험이 얼마나 되는지도 따져 봐요.",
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
      title: "노기루다가 나았던 패",
      body: [
        "공약을 부를 때는 내 열 장만 보여요. 그래서 고수 컴퓨터끼리 같은 패로 한 번은 노기루다를, 한 번은 가장 많은 무늬를 기루다로 부르며 비교해 봤어요. 모두 공약 13이라, 더 높은 공약에서도 그런지는 몰라요.",
        "**A와 K, 조커를 모두 더해 다섯 장 이상이고 가장 많은 무늬도 네 장 이하인 패는, 노기루다로 했을 때 주공의 돈이 평균 더 많았어요.** 이런 패는 150번에 한 번쯤 와요.",
        "이긴 판은 조금 적었지만, 이겼을 때 받는 돈이 2배라서 평균이 높아졌어요.",
        "가장 많은 무늬가 다섯 장이거나, 네 장 이하여도 A·K·조커가 서너 장뿐인 패도 비교해 봤어요. 노기루다가 낫다는 뚜렷한 결과는 없었어요. 그런 패는 「공약 어림하기」에서 배운 대로 가장 많은 무늬를 기루다로 봐요.",
      ],
      table: {
        caption: ARM_CAPTION,
        columns: ["부른 것", ...ARM_COLUMNS],
        rows: [
          armRow("노기루다", NO_TRUMP_MEASURED.flatHigh.front),
          armRow("기루다", NO_TRUMP_MEASURED.flatHigh.back),
        ],
        note: "평균이라 패마다 다를 수 있어요. 600판 가운데 207판은 기루다로 했을 때 돈이 더 많았어요.",
      },
    },
    {
      kind: "explain",
      title: "긴 무늬는 기루다로",
      body: [
        "「공약 어림하기」에서는 한 무늬가 길고 높으면서 선을 되찾아 올 카드가 여럿일 때 노기루다를 거는 것이 정석이라고 배웠어요. 되찾아 올 카드는 다른 무늬의 A나 마이티·조커예요.",
        "한 무늬가 A와 K까지 여섯 장 이상인 패는 대부분 그런 카드가 한 장 이하예요. 이런 패로 비교해 보니, **긴 무늬를 기루다로 했을 때 주공의 돈이 평균 더 많았어요.** 노기루다로는 상대에게 넘어간 선을 되찾기 어려워서 진 판이 많았어요.",
        "긴 무늬가 ♠인 패는 비교하지 않았어요. 기루다가 ♠이면 마이티가 ◆A로 바뀌기 때문이에요.",
      ],
      table: {
        caption: ARM_CAPTION,
        columns: ["부른 것", ...ARM_COLUMNS],
        rows: [
          armRow("노기루다", NO_TRUMP_MEASURED.longAlone.front),
          armRow("기루다", NO_TRUMP_MEASURED.longAlone.back),
        ],
        note: LONG_NOTE,
      },
    },
    {
      kind: "explain",
      title: "되찾아 올 카드가 여럿일 때",
      body: [
        "이번에는 정석대로, 긴 무늬에 선을 되찾아 올 카드도 두 장 이상인 드문 패예요. 노기루다로도 대부분 이겼어요. 그런데 기루다로 하면 절반이 런이었고, 런도 2배예요.",
        "**어느 쪽이 나은지는 뚜렷하지 않았어요.** 300판씩 두 번 비교했더니 두 번 모두 기루다 쪽의 돈이 더 많았어요. 하지만 판마다 돈이 크게 달라서, 한 번은 우연히 생길 수도 있는 차이였어요.",
        "이런 패라면 노기루다로 공약을 지킬 만한지, 긴 무늬를 기루다로 해서 런까지 할 만한지 둘 다 생각해 봐요.",
        "고수 컴퓨터가 노기루다로 두는 솜씨가 모자랐을 수도 있어요. 사람끼리 두면 결과가 다를 수 있어요.",
      ],
      table: {
        caption: ARM_CAPTION,
        columns: ["부른 것", ...ARM_COLUMNS],
        rows: [
          armRow("노기루다", NO_TRUMP_MEASURED.longBack.front),
          armRow("기루다", NO_TRUMP_MEASURED.longBack.back),
        ],
        note: LONG_NOTE,
      },
    },
    bidStep(BID_PROBLEMS[0], place),
    {
      kind: "explain",
      title: "노프렌드가 드문 까닭",
      body: [
        "프렌드의 정석에서는 마이티·조커·기루다 A를 모두 쥐면 노프렌드도 고를 수 있다고 배웠어요. 이런 패로 비교해 보니, **프렌드를 불렀을 때 주공의 돈이 평균 더 많았어요.** 기루다가 여섯 장 이상이어도 그랬어요.",
        "프렌드로는 기루다 K를 불렀어요. 기루다 K가 이미 나에게 있으면 다른 무늬의 A를 불렀어요.",
        "프렌드가 없으면 프렌드가 이겨 줄 턴이 없어지고, 야당은 네 사람으로 늘어요. 그래서 이긴 판과 런이 모두 줄었어요. 졌을 때는 네 사람 몫을 혼자 내요.",
        "고수 컴퓨터끼리 선거부터 둔 4,000판에서도 노프렌드는 13판뿐이었어요.",
      ],
      table: {
        caption: `${ARM_CAPTION} 장수는 바닥 카드를 묻은 뒤의 기루다예요.`,
        columns: ["프렌드", ...ARM_COLUMNS],
        rows: [
          armRow("6장 이상, 없음", NO_TRUMP_MEASURED.friendLong.front),
          armRow("6장 이상, 있음", NO_TRUMP_MEASURED.friendLong.back),
          armRow("5장 이하, 없음", NO_TRUMP_MEASURED.friendShort.front),
          armRow("5장 이하, 있음", NO_TRUMP_MEASURED.friendShort.back),
        ],
        note: "평균이라 패마다 다를 수 있어요. 기루다가 여섯 장 이상일 때는 600판 가운데 212판이 혼자 했을 때 돈이 더 많았어요.",
      },
    },
    bidStep(BID_PROBLEMS[1], place),
    {
      kind: "explain",
      title: "2배가 더 붙는 방",
      body: [
        "방의 옵션에 따라 2배가 붙는 판이 더 있어요. 표준 규칙에서는 꺼져 있어요. 앞의 비교는 표준 규칙으로 한 것이라, 이런 방에서는 결과가 다를 수 있어요.",
        "**노프렌드 2배**가 켜진 방에서는 주공이 프렌드를 부를 때 노프렌드로 정하고 이기면 야당 한 사람이 내는 돈도 2배예요. 네 사람 몫에 2배가 겹쳐서, 프렌드가 있을 때의 4배를 받아요.",
        "백런은 야당이 점수 카드를 공약 장수만큼, 또는 그보다 많이 가져간 판이에요. 몇 장부터 백런인지는 방마다 달라요. **백런 2배**가 켜진 방에서는 이때 여당이 내는 돈이 2배예요. 이런 방에서는 이미 진 판이어도 여당이 한 장이라도 더 가져와 백런을 피할 까닭이 있어요.",
      ],
    },
    {
      kind: "explain",
      title: "정리: 무엇을 부를까",
      body: [
        "**돈은** 노기루다나 런으로 이기면 2배예요. 노프렌드는 이겨도 져도 주공이 네 사람 몫을 받거나 내요.",
        "아래는 고수 컴퓨터끼리 표준 규칙의 공약 13으로 둔 판의 평균이에요.",
        "**노기루다는** A·K·조커를 모두 더해 다섯 장 이상이고 가장 많은 무늬도 네 장 이하일 때 나았어요. ♠ 말고 다른 무늬가 A와 K까지 여섯 장 이상이고 선을 되찾아 올 카드가 한 장 이하면, 그 무늬를 기루다로 하는 쪽이 나았어요. 되찾아 올 카드가 두 장 이상이면 어느 쪽이 나은지 뚜렷하지 않았어요.",
        "**그 밖의 패는** 「공약 어림하기」에서 배운 대로 가장 많은 무늬를 기루다로 봐요.",
        "**프렌드는** 마이티·조커·기루다 A를 모두 쥐었을 때도 부르는 쪽이 나았어요.",
      ],
    },
    {
      kind: "explain",
      title: "정리: 어떻게 둘까",
      body: [
        "**노기루다의 주공이면** 다른 사람에게 없는 무늬의 카드로 이겨요. 져야 할 턴은 먼저 지고, 선을 되찾을 카드를 남겨요.",
        "**노기루다의 야당이면** 나에게만 남은 무늬의 카드로 이겨요. 그런 카드가 없으면 주공에게 없고 같은 야당이 이길 수 있는 무늬를 내서 선을 넘겨요.",
        "**런을 할 때는** 질 카드를 같은 편이 이기는 턴에 버려요. 런을 노릴 때는 공약을 놓칠 위험도 함께 따져요. **런을 막을 때는** 이길 카드를 끝까지 남겨요. 같은 야당이 이기고 있고 내 뒤에 이길 여당이 없으면 점수 카드를 실어요.",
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
