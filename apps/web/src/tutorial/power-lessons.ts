/*
 * 마이티 초급 6 「마이티·조커·조커콜 쓰는 때」 단원(docs/60-curriculum-mighty.md 초급 6). 조커를 내야 하는 때 → 조커콜이 하는 일 둘 →
 * 상대편 조커에 외치기 → 외치지 않기 → 마이티가 나오게 하기 → 프렌드의 마이티 → 야당의 조커 → 어느 방법을 쓸지 알리지 않는 섞인
 * 문제 → 첫 턴에 조커 버리기(방 옵션) → 손이 보이지 않을 때 → 정리 차례다.
 *
 * 규칙 문제는 엔진이 정하는 답만 묻는다. 나머지 문제는 세 턴이 남고 다섯 손이 보이는 판(power-boards.ts)에서 공약을 지키거나 막는
 * 하나뿐인 카드를 고른다. 언제 쓰는 것이 나은지는 고수끼리 둔 비교(power-pairs-suite.ts)로 말하고 채점하지 않는다.
 */
import type { Card, Suit } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";

import { exampleRecord, openQuiz, resultLine } from "./endgame-lessons";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  POWER_EXAMPLES,
  POWER_MIXED,
  POWER_PROBLEMS,
  type PowerPage,
  type PowerProblem,
} from "./power-boards";
import { type AsksStandard, asStandard } from "./standard-rules";

/** 정답 화면 자리를 정하는 씨앗이기도 하다(answer-slots.ts). 바꾸면 다른 단원의 정답 자리도 함께 바뀐다 */
export const POWER_LESSON_ID = "save-or-spend";

/* ---------- 규칙 문제 ---------- */

/** 규칙 문제의 개념: 조커를 고를 수 있는 마지막 턴, 마이티와 조커의 차례, 조커콜이 이룬 것, 첫 턴에 버린 조커 */
export type PowerRuleProblem = { explain: string } & AsksStandard &
  (
    | { concept: "deadline"; hand: readonly Card[] }
    | { concept: "order"; hand: readonly Card[] }
    | {
        concept: "called";
        kiruda: Suit;
        /** 선인 나(0번)부터 자리 차례로 낸 카드 */
        cards: readonly Card[];
        /** 주공과 프렌드의 자리. 나머지는 야당 */
        ruling: readonly [declarer: number, friend: number];
        right: CallResult;
      }
    | { concept: "dropped"; cards: readonly Card[]; right: DropResult }
  );

export type CallResult = "both" | "killed" | "own";
/** 이긴 카드: 선이 낸 카드, 조커, 선 무늬에서 가장 높은 카드 */
export type DropResult = "lead" | "joker" | "highest";

export const CALL_RESULTS: Record<CallResult, string> = {
  both: "상대편 조커를 없애고 이 턴도 가져왔어요",
  killed: "상대편 조커만 없애고 이 턴은 내줬어요",
  own: "우리 편 조커를 없앴어요",
};

const PLAYERS = ["나", "민준", "서연", "지호", "하린"];

export const POWER_RULES: Record<
  "limits" | "called" | "dropped",
  readonly PowerRuleProblem[]
> = {
  limits: [
    {
      concept: "deadline",
      standard: true,
      hand: ["JK", "H9", "C5"],
      explain:
        "여덟째 턴에는 세 장이 남아서 조커를 낼지 다른 카드를 낼지 고를 수 있어요. 마지막 턴에는 조커를 낼 수 없어서, 그 뒤로는 고를 수 없어요.",
    },
    {
      concept: "order",
      standard: true,
      hand: ["SA", "JK"],
      explain:
        "조커는 마지막 턴에 낼 수 없으니 아홉째 턴에 조커를 내야 해요. 마이티는 마지막 턴에도 힘이 그대로예요.",
    },
  ],
  called: [
    {
      concept: "called",
      standard: true,
      kiruda: "H",
      cards: ["C3", "C9", "JK", "CQ", "C10"],
      ruling: [0, 3],
      right: "both",
      explain:
        "상대편 서연의 조커가 힘없이 나왔어요. 조커를 빼면 ♣ 가운데 지호의 ♣Q가 가장 높아서, 이 턴도 우리 편이 가져와요.",
    },
    {
      concept: "called",
      kiruda: "S",
      cards: ["C3", "JK", "S6", "C8", "C7"],
      ruling: [0, 1],
      right: "own",
      explain:
        "우리 편 민준의 조커가 힘없이 나와서 없어졌어요. 이 턴도 상대편 서연이 기루다 ♠6으로 간을 쳐서 이겼어요.",
    },
    {
      concept: "called",
      kiruda: "D",
      cards: ["C3", "C6", "C10", "CK", "JK"],
      ruling: [3, 4],
      right: "killed",
      explain:
        "상대편 하린의 조커는 힘없이 나왔지만, 이 턴은 상대편 지호가 ♣K로 이겼어요. 그래도 하린은 이제 조커로 다른 턴을 이길 수 없어요.",
    },
  ],
  dropped: [
    {
      concept: "dropped",
      cards: ["D10", "D7", "JK", "DK", "D4"],
      right: "highest",
      explain:
        "힘이 없는 조커는 가장 약한 카드예요. 나온 ◆ 가운데 가장 높은 ◆K가 이겨요. 조커를 버린 서연은 이 턴을 이기지 못하지만, 뒤의 턴에 조커콜을 당할 조커가 없어요.",
    },
  ],
};

/* ---------- 쪽 ---------- */

export const POWER_RULE_DATA = new Map<Step, PowerRuleProblem>();
export const POWER_STEP_DATA = new Map<
  Step,
  { problem: PowerProblem; page: PowerPage | "mixed" }
>();

function ruleStep(problem: PowerRuleProblem): Step {
  const { explain } = problem;
  const step = ((): Step => {
    if (problem.concept === "deadline")
      return {
        kind: "quiz",
        question: asStandard(
          problem,
          "조커를 계속 아끼고 있어요. **조커를 낼지 다른 카드를 낼지 고를 수 있는 마지막 턴**은 몇째 턴일까요? 아래는 여덟째 턴을 앞둔 내 손이에요.",
        ),
        cards: [...problem.hand],
        options: ["여덟째 턴", "아홉째 턴", "열째 턴"],
        answer: 0,
        explain,
      };
    if (problem.concept === "order")
      return {
        kind: "quiz",
        question: asStandard(
          problem,
          "기루다는 ♥이고, 두 턴을 남긴 내 손에 마이티와 조커만 있어요. **어떤 차례로 내게 될까요?**",
        ),
        cards: [...problem.hand],
        options: [
          "조커를 먼저 내고 마이티를 마지막에 내요",
          "마이티를 먼저 내고 조커를 마지막에 내요",
          "어느 것을 먼저 낼지 내가 골라요",
        ],
        answer: 0,
        explain,
      };
    if (problem.concept === "called") {
      const { kiruda, cards, ruling, right } = problem;
      const results = Object.keys(CALL_RESULTS) as CallResult[];
      return {
        kind: "quiz",
        question: asStandard(
          problem,
          "내가 ♣3을 내며 조커콜을 외쳤고, 다섯 사람이 표처럼 냈어요. **이 조커콜은 무엇을 했을까요?**",
        ),
        // 이긴 카드는 표시하지 않는다. 누가 이겼는지 따지는 것이 문제다
        record: {
          seats: PLAYERS.map((name, seat) => ({
            name,
            role: ["주공", "프렌드"][ruling.indexOf(seat)] ?? "야당",
          })),
          facts: [`기루다 ${SUIT_SYMBOL[kiruda]}`],
          tricks: [
            {
              leader: 0,
              plays: cards.map((card, seat) => ({ seat, card })),
              leadSuit: "C",
              winner: null,
              called: true,
            },
          ],
          from: 5,
          hand: [],
        },
        options: results.map((r) => CALL_RESULTS[r]),
        answer: results.indexOf(right),
        explain,
      };
    }
    const [lead, joker, highest] = [problem.cards[0], "JK", "DK"] as Card[];
    return {
      kind: "quiz",
      question:
        "첫 턴에 조커를 낼 수는 있지만 힘은 없는 방이에요. 첫 턴에 주공이 ◆10을 냈고, ◆가 없는 서연이 조커를 버렸어요. 아래는 이 턴에 나온 카드예요. **어느 카드가 이겼을까요?**",
      cards: [...problem.cards],
      options: [highest, joker, lead].map((c) =>
        c === "JK" ? "조커" : cardLabel(c as Card),
      ),
      answer: 0,
      explain,
    };
  })();
  POWER_RULE_DATA.set(step, problem);
  return step;
}

function openStep(problem: PowerProblem, page: PowerPage | "mixed"): Step {
  const step = openQuiz(problem, true);
  POWER_STEP_DATA.set(step, { problem, page });
  return step;
}
const practice = (page: PowerPage) =>
  POWER_PROBLEMS[page].map((p) => openStep(p, page));

const shown = (page: PowerPage) => exampleRecord(POWER_EXAMPLES[page], true);

/** 그 카드를 냈을 때 여당이 모두 몇 장이고 공약을 지키는지 */
const endOf = (page: PowerPage, move: string) => {
  const { game, lines } = POWER_EXAMPLES[page];
  return resultLine(game, lines[move] as string);
};

/** 손이 보이지 않는 판에서 두 수를 비교한 결과. 방향과 숫자는 시험이 기록(power-pairs-a.json·power-pairs-b.json)과 견준다 */
export const POWER_MEASURED = {
  callFriendJoker:
    "**프렌드 카드가 조커인 판에서 야당은 외치는 쪽이 나았어요.** 외치지 않았을 때보다 여당의 점수 카드가 평균 1.7장 적었어요.",
  callOwnJoker:
    "**프렌드 카드가 조커인 판에서 주공은 외치지 않는 쪽이 나았어요.** 외쳤을 때보다 여당의 점수 카드가 평균 2.0장 많았어요. 주공의 비교는 거의 모두 넷째 턴까지였어요.",
  callUnknownJoker:
    "프렌드 카드가 마이티면 조커가 누구 편에 있는지 몰라요. 이때는 야당이 외치는 것과 외치지 않는 것 가운데 어느 쪽이 나은지 뚜렷하지 않았어요.",
  friendMighty:
    "**프렌드의 마이티**는 야당이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 쓰는 쪽이 나았어요. 아꼈을 때보다 여당의 점수 카드가 평균 0.9장 많았어요. 한 장 이하면 어느 쪽이 나은지 뚜렷하지 않았어요.",
  foeJokerRich:
    "**야당의 조커**는 주공이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 쓰는 쪽이 나았어요. 아꼈을 때보다 여당의 점수 카드가 평균 0.7장 적었어요.",
  foeJokerPoor:
    "나온 점수 카드가 한 장 이하면 야당은 조커를 아끼는 쪽이 나았어요. 조커를 썼을 때보다 여당의 점수 카드가 평균 0.6장 적었어요. 이 비교는 대부분 넷째 턴까지라서, 판의 앞쪽에서만 확인했어요.",
  pullMighty:
    "야당이 선일 때 마이티가 나오게 하려고 마이티 무늬를 내는 방법도 비교했어요. 이 비교도 대부분 넷째 턴까지예요. 그 무늬의 가장 낮은 카드와, 기루다가 아닌 다른 무늬의 가장 낮은 카드 가운데 어느 쪽이 나은지 뚜렷하지 않았어요.",
  dropFoeJoker:
    "♣3과 마이티를 쥔 주공이 ♣A를 부른 판으로, 첫 턴에 조커를 버린 것과 조커를 남기고 가장 낮은 카드를 낸 것을 비교했어요. 주공이 첫 턴부터 조커콜을 외친 판은 뺐어요. **야당은 조커를 버리지 않는 쪽이 나았어요.** 버리면 남겼을 때보다 여당의 점수 카드가 평균 0.7장 많았어요.",
  dropFriendJoker:
    "조커와 ♣A를 함께 쥔 프렌드는 어느 쪽이 나은지 뚜렷하지 않았어요.",
};

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "조커에는 기한이 있어요",
      body: [
        "마이티와 조커는 한 장으로 턴을 이길 수 있지만 한 판에 한 번씩만 써요. 그래서 **어느 턴에 쓰는지가 중요해요.** 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "마이티는 ♠A이고, 기루다가 ♠이면 ◆A예요. 표준 규칙에서는 첫 턴과 마지막 턴에도 낼 수 있어서, 원하는 턴까지 아낄 수 있어요.",
        "조커는 마이티 다음으로 세요. 표준 규칙에서는 **첫 턴과 마지막 턴에 낼 수 없어서**, 끝까지 아낄 수는 없어요.",
      ],
    },
    ...POWER_RULES.limits.map(ruleStep),
    {
      kind: "explain",
      title: "조커콜이 하는 일 두 가지",
      body: [
        "선이 조커콜 카드를 내며 「조커콜!」을 외치면, 조커를 가진 사람은 조커를 내야 하고 그 조커는 힘을 잃어요. 조커콜 카드는 ♣3이고, 기루다가 ♣이면 ♠3이에요.",
        "**첫째, 조커를 없애요.** 외친 턴을 지더라도 그 조커는 이미 나와서, 뒤의 턴을 조커로 이길 수 없어요.",
        "**둘째, 그 턴까지 가져올 수 있어요.** 이것은 우리 편이 그 턴을 이겼을 때만 이루어져요. 조커콜 카드는 낮은 카드라, 외친 사람이 저절로 이기지는 않아요.",
        "없어진 조커가 누구 편의 것이었는지도 봐요. 우리 편의 조커였다면 우리 편이 손해를 봐요.",
      ],
    },
    ...POWER_RULES.called.map(ruleStep),
    {
      kind: "explain",
      title: "상대편의 조커라면 외치기",
      body: [
        "여기부터는 다섯 사람의 손을 모두 펴 놓고, 세 턴이 남은 판을 끝까지 따져 봐요. 모두가 자기 편에 가장 좋은 카드를 낸다고 봐요. 누구의 손에도 없는 카드는 앞 턴에 나왔거나 주공이 묻은 카드예요.",
        "표 위의 「여당 4장」은 여당이 지금까지 얻은 점수 카드 수예요. 표 맨 위 「손」 줄은 다섯 사람에게 남은 카드이고, 이 턴에 이미 카드를 낸 사람은 두 장만 보여요.",
        `이 판의 기루다는 ♥이고, 나는 야당이에요. 상대편 민준이 조커를 쥐고 있고 내게 ♣3이 있어요. **외치면 민준의 조커가 힘없이 나와요.** 이 턴은 여당인 서연이 마이티로 이기지만, 조커와 마이티가 모두 나갔으니 마지막 턴은 내 ♥10이 이겨요. ${endOf("call", "C3!")}`,
        `외치지 않고 ♣3을 내면 민준이 ♣Q로 이기고, 다음 턴도 조커로 이겨요. 마지막 턴은 서연이 마이티로 이겨요. ${endOf("call", "C3")}`,
      ],
      record: shown("call"),
    },
    ...practice("call"),
    {
      kind: "explain",
      title: "우리 편의 조커라면 외치지 않기",
      body: [
        "조커콜 카드를 내면서 외치지 않을 수도 있어요. **우리 편에게 조커가 있으면 외치지 않아요.** 그러면 우리 편이 조커로 이길 수 있어요.",
        `이 판의 기루다는 ♣이고, 나는 주공이에요. 조커콜 카드는 ♠3이고, 프렌드인 민준이 조커를 쥐고 있어요. ♠3을 그냥 내면 민준이 조커로 이겨서 선이 돼요. 다음 턴은 민준의 ♥K가, 마지막 턴은 내 마이티가 이겨요. ${endOf("hold", "S3")}`,
        `외치면 민준의 조커가 힘을 잃어서, ♠Q를 낸 지호가 이 턴을 이겨요. ${endOf("hold", "S3!")}`,
      ],
      record: shown("hold"),
    },
    ...practice("hold"),
    {
      kind: "explain",
      title: "상대편의 마이티가 나오게 하기",
      body: [
        "마이티에는 조커콜 같은 외침이 없어요. 대신 **마이티와 같은 무늬를 선으로 내요.** 마이티를 가진 사람에게 그 무늬의 다른 카드가 없으면, 마이티를 내거나 조커를 내야 해요.",
        "그 무늬의 다른 카드가 있으면 그것을 내고 마이티를 남길 수 있어요.",
        `이 판의 기루다는 ◆이고, 나는 야당이에요. 하린에게 남은 ♠는 마이티뿐이에요. ♠10을 내면 하린이 마이티로 이 턴을 이겨요. 하지만 마이티가 나갔으니, 다음 턴은 같은 야당인 민준이 조커로 이겨요. ${endOf("pull", "S10")}`,
        `♥7을 내면 하린이 마이티를 남겨요. 다음 턴에 민준이 낸 조커가 그 마이티에 져요. ${endOf("pull", "H7")}`,
      ],
      record: shown("pull"),
    },
    ...practice("pull"),
    {
      kind: "explain",
      title: "프렌드의 마이티: 점수가 많은 턴에 쓰기",
      body: [
        "내가 프렌드이고 프렌드 카드가 마이티예요. 야당이 이기고 있는 턴을 내 마이티로만 이길 수 있다면, 쓸지 아낄지 골라야 해요. **먼저 이 턴에 나온 점수 카드를 세어 봐요.**",
        `이 판의 기루다는 ♣예요. 지호가 조커로 이기고 있고, 나온 점수 카드는 ♥10과 ♥K예요. **두 장이나 나왔으니 마이티로 가져와요.** 마이티까지 세 장을 얻어요. ${endOf("mightySpend", "SA")}`,
        `♠8을 내고 마이티를 아끼면 두 장을 내줘요. 다음 턴을 마이티로 이겨도 모자라요. ${endOf("mightySpend", "S8")}`,
      ],
      record: shown("mightySpend"),
    },
    {
      kind: "explain",
      title: "프렌드의 마이티: 아끼는 판",
      body: [
        "이번에도 나는 마이티를 쥔 프렌드예요. 이 판의 기루다는 ♥이고, 하린이 ♣Q로 이기고 있어요. 나온 점수 카드는 ♣Q 한 장이에요.",
        `**이 판은 마이티를 아껴야 더 많이 얻어요.** ♣3을 내고 마이티를 남기면, 다음 턴은 지호가 조커로 두 장을 얻고 마지막 턴에는 내가 마이티로 다섯 장을 얻어요. ${endOf("mightySave", "C3")}`,
        `마이티를 지금 쓰면 마이티까지 두 장을 얻어요. 다음 턴은 이번에도 지호가 조커로 두 장을 얻지만, 마지막 턴은 하린이 ♥K로 이겨요. ${endOf("mightySave", "SA")}`,
        "나온 점수 카드가 적다고 늘 아끼는 것은 아니에요. **아낀 마이티로 더 많은 점수를 얻을 턴이 남았는지** 끝까지 따져서 골라요.",
      ],
      record: shown("mightySave"),
    },
    ...practice("mightySave"),
    ...practice("mightySpend"),
    {
      kind: "explain",
      title: "야당의 조커: 점수가 많은 턴에 쓰기",
      body: [
        "이번에는 내가 조커를 쥔 야당이에요. 프렌드 카드는 마이티이고, 주공이 이기고 있는 턴이에요. **조커는 마이티에 지니, 마이티가 누구에게 있는지도 봐요.**",
        `이 판의 기루다는 ♠이고 마이티는 ◆A예요. 주공인 지호가 ♠3으로 간을 쳐서 이기고 있고, 나온 점수 카드는 ◆Q와 ◆K예요. **두 장이나 나왔고 마이티를 쥔 서연은 이미 카드를 냈으니, 조커로 가져와요.** ${endOf("jokerSpend", "JK")}`,
        `♥Q를 내고 조커를 아끼면 다음 턴에 낸 조커가 서연의 마이티에 져요. ${endOf("jokerSpend", "HQ")}`,
      ],
      record: shown("jokerSpend"),
    },
    {
      kind: "explain",
      title: "야당의 조커: 점수가 적은 턴에는 아끼기",
      body: [
        "이번에도 나는 조커를 쥔 야당이고, 프렌드 카드는 마이티예요. 이 판의 기루다는 ♣이고, 주공인 지호가 ◆Q로 이기고 있어요. 나온 점수 카드는 ◆Q 한 장이에요.",
        `**다음 턴에 조커로 두 장을 가져올 수 있어서 지금은 아껴요.** 이 턴에는 ♠6을 내고, 다음 턴에 남긴 조커로 ◆K와 ♥10을 가져와요. ${endOf("jokerSave", "S6")}`,
        `조커를 지금 쓰면 ◆Q 한 장만 가져오고, 뒤의 두 턴은 서연이 모두 이겨요. ${endOf("jokerSave", "JK")}`,
        "조커는 마지막 턴에 낼 수 없어요. 아낄 때는 **마지막 턴 전에 조커로 이길 턴이 있는지** 함께 봐요.",
      ],
      record: shown("jokerSave"),
    },
    ...practice("jokerSave"),
    ...practice("jokerSpend"),
    {
      kind: "explain",
      title: "어느 방법을 쓸지 고르기",
      body: [
        "지금까지는 문제를 풀기 전에 쓸 방법을 알려 줬어요. 이어지는 네 문제는 **어느 방법을 쓸 판인지부터** 골라요.",
        "표에서 세 가지를 먼저 찾아요. 마이티와 조커를 쥔 사람, 그 사람이 누구 편인지, 이 턴에 이미 나온 카드예요.",
        "고른 방법이 맞는지는 끝까지 따라가서 확인해요.",
      ],
    },
    ...POWER_MIXED.map((p) => openStep(p, "mixed")),
    {
      kind: "explain",
      title: "손이 보이지 않을 때의 조커콜",
      body: [
        "실제 판에서는 다른 사람의 손이 보이지 않아요. 그래서 표준 규칙으로 판을 많이 두어 비교해 봤어요. 같은 판에서 카드 한 장만 다르게 내고, 나머지는 모두 고수 컴퓨터 다섯이 뒀어요. 공약은 모두 13이고, 카드를 다르게 낸 턴은 둘째 턴부터 일곱째 턴 사이예요.",
        "먼저 선이 조커콜 카드를 낼 때 **외친 것과 외치지 않은 것**을 비교했어요. 그 카드를 내는 것이 좋은지는 비교하지 않았어요. 절반이 넘는 판이 둘째 턴이었어요.",
        POWER_MEASURED.callFriendJoker,
        POWER_MEASURED.callOwnJoker,
        POWER_MEASURED.callUnknownJoker,
      ],
    },
    {
      kind: "explain",
      title: "손이 보이지 않을 때의 마이티와 조커",
      body: [
        "이번에는 프렌드 카드가 마이티인 판을 같은 방법으로 비교했어요. 마이티나 조커로만 이길 수 있는 턴에서, 그 카드를 쓴 것과 아끼고 가장 낮은 카드를 낸 것이에요.",
        POWER_MEASURED.friendMighty,
        POWER_MEASURED.foeJokerRich,
        POWER_MEASURED.foeJokerPoor,
        POWER_MEASURED.pullMighty,
      ],
    },
    {
      kind: "explain",
      title: "첫 턴에 조커 버리기",
      body: [
        "**표준 규칙에서는 할 수 없어요.** 첫 턴에도 조커를 낼 수 있지만 그 조커에 힘은 없는 방에서 쓰는 방법이에요. 조커를 낼 수 있는지와 힘이 있는지는 옵션에서 따로 골라요.",
        "그런데도 버리는 것은 조커콜 때문이에요. 조커콜 카드인 ♣3을 쥔 주공이 ♣A를 프렌드로 불렀다면, 첫 턴을 이긴 뒤 둘째 턴에 ♣3을 내며 조커콜을 외칠 수 있어요. 조커는 힘없이 나오고, 그 턴은 프렌드의 ♣A가 이기기 쉬워요.",
        "조커콜로 나온 조커가 힘을 잃는 방에서만 뜻이 있는 방법이에요. 야당은 조커를 첫 턴에 미리 버려서 이 조커콜을 쓸모없게 만들 수 있어요. 대신 조커로 이길 기회도 없어져요.",
        POWER_MEASURED.dropFoeJoker,
        POWER_MEASURED.dropFriendJoker,
      ],
    },
    ...POWER_RULES.dropped.map(ruleStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**조커는 마지막 턴에 낼 수 없으니** 그 전에 쓸 턴을 정해요. 마이티는 마지막 턴까지 아낄 수 있어요.",
        "**조커콜은 조커가 누구 편에 있는지 보고 외쳐요.** 프렌드 카드가 조커인 판에서는 야당은 외치고 주공은 외치지 않는 쪽이 나았어요.",
        "**프렌드의 마이티와 야당의 조커**는 프렌드 카드가 마이티인 판에서 비교했어요. 다른 카드로는 이길 수 없는 턴에 점수 카드가 두 장 이상 나왔을 때 쓰는 쪽이 나았어요. 프렌드는 야당이 이기고 있을 때, 야당은 주공이 이기고 있을 때를 비교했어요. 판의 앞쪽에서 한 장 이하면 야당은 조커를 아끼는 쪽이 나았어요.",
        "**상대편에게 그 무늬가 마이티 한 장만 남았다면**, 그 무늬를 선으로 내서 마이티가 나오게 할 수 있어요.",
        "비교한 결과는 모두 평균이라 판마다 다를 수 있어요. 남은 턴에서 점수 카드를 얼마나 얻을지 따져서 골라요.",
      ],
    },
  ];
}

export const powerLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: POWER_LESSON_ID,
      title: "마이티·조커·조커콜 쓰는 때",
      summary: "센 카드를 지금 쓸지 아낄지, 조커콜을 외칠지 말지 고르기",
    },
    buildSteps,
  );
