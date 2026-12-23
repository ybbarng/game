import {
  type Action,
  type GameEvent,
  type HeartsScenarioOptions,
  isHeart,
  type PlayerView,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";

import type { Lesson, MissionContext, MissionStatus } from "@/tutorial/types";

import { heartsCountLesson } from "./count-lessons";
import { heartsEndgameLesson } from "./endgame-lessons";
import { heartsLeadLesson } from "./lead-lessons";
import { LEAD_QUIZZES } from "./lead-quiz";
import { heartsMoonShootLesson } from "./moon-shoot-lessons";
import { heartsMoonStopLesson } from "./moon-stop-lessons";
import { heartsOddsLesson } from "./odds-lessons";
import { optionLesson } from "./option-lessons";
import { GIVER_PROBLEM, RECEIVED_PROBLEM, ROUND_PROBLEMS } from "./pass-quiz";
import { heartsReviewLesson } from "./review-lessons";
import { moonLesson, shareQuizzes } from "./score-lessons";
import type { ScoreBoard } from "./score-quiz";
import { heartsShapeLesson } from "./shape-lessons";
import {
  DUCK_QUIZZES,
  HEART_LEAD_QUIZ,
  PLAY_QUIZZES,
  POINTS_QUIZZES,
  WINNER_QUIZZES,
} from "./tutorial-tricks";
import { heartsVoidLesson } from "./void-lessons";

export type HeartsScenario = Omit<HeartsScenarioOptions, "rules"> & {
  /** 점수 문제의 표(네 사람이 먹은 카드와 점수). 그림에만 쓴다 */
  board?: ScoreBoard;
};
export type HeartsLesson = Lesson<
  PlayerView,
  GameEvent,
  HeartsScenario,
  Action
>;
type Context = MissionContext<PlayerView, GameEvent>;

/** 튜토리얼은 윈도우 하트 규칙으로 한다 */
export const HEARTS_TUTORIAL_RULES = WINDOWS_RULES;

/** 내가 낸 첫 카드 */
function myPlay({ view, events }: Context) {
  const played = events.find(
    (e) => e.type === "played" && e.seat === view.seat,
  );
  return played?.type === "played" ? played.card : null;
}

/** 첫 턴이 끝났을 때 내가 먹지 않았으면 성공 */
function dodgedTrick({ view, events }: Context): MissionStatus {
  const won = events.find((e) => e.type === "trickWon");
  if (won?.type !== "trickWon") return null;
  return won.seat === view.seat ? "fail" : "success";
}

export const HEARTS_LESSONS: readonly HeartsLesson[] = [
  {
    id: "goal",
    title: "하트는 어떤 게임?",
    summary: "점수가 붙은 카드를 피하고, 적게 먹은 사람이 이긴다",
    steps: [
      {
        kind: "explain",
        title: "네 명, 13장씩",
        body: [
          "하트는 네 명이 카드 52장을 13장씩 나눠 갖고 하는 카드 게임이에요.",
          "카드 52장은 ♣ 클로버, ◆ 다이아몬드, ♠ 스페이드, ♥ 하트 네 **무늬**가 13장씩이에요.",
          "모두가 한 장씩 내는 한 바퀴를 **턴**이라고 해요. 13턴이면 한 판이 끝나요.",
          "턴에서 가장 높은 카드를 낸 사람이 그 턴의 카드 4장을 모두 **먹어요**. A가 가장 높고 K, Q, J, 10… 2 차례로 낮아져요.",
        ],
      },
      {
        kind: "explain",
        title: "점수는 낮을수록 좋아요",
        body: [
          "먹은 카드 중 **하트는 한 장에 1점**, **스페이드 Q(♠Q)는 혼자 13점**이에요. 나머지 카드는 0점이에요. 점수가 붙은 하트와 스페이드 Q를 **점수 카드**라고 해요.",
          "판마다 점수를 더해 가다가 누군가 **100점 이상**이 되면 게임이 끝나요. 그때 점수가 **가장 낮은** 사람이 이겨요. 가장 낮은 점수가 같은 사람이 여럿이면 함께 이겨요.",
          "그래서 하트는 카드를 먹는 게임이 아니라 **피하는** 게임이에요.",
        ],
        cards: ["H2", "H10", "HA", "SQ"],
      },
      ...shareQuizzes(),
      {
        kind: "explain",
        title: "무늬를 따라 내요",
        body: [
          "턴을 처음 여는 사람을 **선**이라고 해요. 다른 사람은 선이 낸 무늬가 손에 있으면 **반드시 그 무늬를** 내야 해요.",
          "선 무늬 중 **가장 높은 카드**를 낸 사람이 먹어요. 선 무늬가 아닌 카드는 아무리 높아도 이기지 못해요.",
          "선 무늬가 없을 때는 아무 카드나 낼 수 있어요. 이렇게 선 무늬가 아닌 카드를 내는 것을 **버린다**고 해요. 이때가 하트나 스페이드 Q를 **남에게 떠넘길** 기회예요.",
          "턴을 먹은 사람이 다음 턴의 선이 돼요. 선이 다이아몬드를 낸 턴은 줄여서 **다이아몬드 턴**이라고 불러요.",
          "게임 화면에서는 지금 낼 수 있는 카드만 밝게 보여요.",
        ],
      },
      {
        kind: "explain",
        title: "이 턴은 누가 먹나",
        body: [
          "턴을 누가 먹는지는 두 가지만 보면 돼요. 먼저 선이 낸 무늬를 보고, 그 무늬 카드 가운데 가장 높은 카드를 찾아요. 그 카드를 낸 사람이 먹어요.",
          "선의 카드가 가장 높으면 선이 그대로 먹어요. 버린 카드는 A여도 이기지 못해요.",
          "먹은 사람은 그 턴의 점수 카드를 모두 가져가요. 하트가 몇 장인지, 스페이드 Q가 있는지 세면 점수가 나와요.",
        ],
      },
      ...WINNER_QUIZZES.map((q) => q.quiz),
      {
        kind: "quiz",
        question: "한 판에 하트 3장과 스페이드 Q를 먹었어요. 몇 점일까요?",
        options: ["3점", "13점", "16점"],
        ordered: true,
        answer: 2,
        explain: "하트 3장은 3점, 스페이드 Q는 13점이라 모두 16점이에요.",
      },
      ...POINTS_QUIZZES.map((q) => q.quiz),
      {
        kind: "explain",
        title: "첫 턴",
        body: [
          "한 판의 첫 턴은 **클로버 2**를 가진 사람이 클로버 2를 내며 시작해요.",
          "첫 턴에는 무늬가 없어도 하트와 스페이드 Q를 버릴 수 없어요. 손에 하트와 스페이드 Q밖에 없을 때만 예외예요.",
        ],
        cards: ["C2"],
      },
      {
        kind: "quiz",
        question: "한 판의 첫 카드는 무엇일까요?",
        options: ["클로버 2", "클로버 A", "하트 2"],
        answer: 0,
        explain: "클로버 2를 가진 사람이 클로버 2를 내며 첫 턴을 열어요.",
      },
      {
        kind: "explain",
        title: "내가 낼 수 있는 카드",
        body: [
          "남이 먼저 낸 턴에서 내 차례에 낼 수 있는 카드는 네 경우로 나뉘어요.",
          "선 무늬가 손에 있으면 그 무늬만 낼 수 있어요.",
          "선 무늬가 손에 없으면 아무 카드나 버릴 수 있어요.",
          "첫 턴에 선 무늬가 없으면 하트와 스페이드 Q는 빼고 버려요. 손에 하트와 스페이드 Q밖에 없을 때만 무엇이든 낼 수 있어요.",
          "내가 선일 때는 첫 턴이면 클로버 2를 내요. 그 밖에 선이 낼 수 없는 카드는 3단원에서 배워요.",
        ],
      },
      ...PLAY_QUIZZES.map((q) => q.quiz),
      {
        kind: "explain",
        title: "무엇부터 버릴까",
        body: [
          "버릴 기회가 오면 위험한 카드부터 버려요. 많이 해 본 사람들이 권하는 차례는 이래요.",
          "첫째는 스페이드 Q예요. 둘째는 스페이드 A와 K예요. 스페이드 Q가 아직 나오지 않았다면, 스페이드 턴에 이 카드를 냈다가 남이 버린 스페이드 Q까지 먹을 수 있어요.",
          "셋째는 높은 하트, 넷째는 손에 카드가 적은 무늬의 높은 카드예요. 그런 무늬를 빨리 다 내 두면 그 무늬가 나올 때마다 또 버릴 수 있어요.",
          "판마다 사정이 달라서 이 차례가 늘 가장 좋은 것은 아니에요. 그리고 첫 턴에는 하트와 스페이드 Q를 버릴 수 없어요.",
        ],
      },
      {
        kind: "mission",
        title: "하트 떠넘기기",
        objective:
          "다이아몬드 턴인데 나는 다이아몬드가 없어요. **하트를 남에게 떠넘기세요.**",
        hint: "다이아몬드 K를 낸 사람이 이 턴을 먹어요. 하트 A를 내면 그 사람이 1점을 가져가요.",
        scenario: {
          phase: "play",
          leader: 1,
          trick: ["D5", "DK", "D3"],
          hands: [["HA", "C4"], ["C2"], ["C3"], ["C5"]],
        },
        check: (ctx) => {
          const card = myPlay(ctx);
          if (card === null) return null;
          return isHeart(card) ? "success" : "fail";
        },
        success:
          "하트 A가 다이아몬드 K를 낸 사람에게 갔어요. 무늬가 없을 때는 점수 카드를 버릴 기회예요!",
        fail: "클로버를 내면 하트 A가 손에 남아 나중에 내가 먹을 수도 있어요. 무늬가 없을 때 하트를 버려 보세요.",
        solution: [{ type: "play", card: "HA" }],
        mistake: [{ type: "play", card: "C4" }],
      },
    ],
  },
  {
    id: "pass",
    title: "카드 넘기기",
    summary: "판을 시작하기 전에 위험한 카드 3장 넘기기",
    steps: [
      {
        kind: "explain",
        title: "3장씩 넘겨요",
        body: [
          "카드를 받으면 내기 전에 **3장을 골라 다른 사람에게 넘겨요.**",
          "넘기는 방향은 판마다 **왼쪽 → 오른쪽 → 맞은편 → 안 넘김** 차례로 바뀌어요. 네 판이 지나면 다시 왼쪽부터 되풀이해요.",
        ],
      },
      ...ROUND_PROBLEMS.map((p) => p.quiz),
      {
        kind: "explain",
        title: "모두 한꺼번에 넘겨요",
        body: [
          "네 사람이 모두 고른 뒤에 한꺼번에 넘겨요. 그래서 무엇을 받을지 모르는 채로 골라야 하고, 받은 카드를 그 판에 다시 넘길 수는 없어요.",
          "네 사람이 같은 방향으로 넘겨요. 모두 왼쪽 사람에게 넘기는 판이면 나는 오른쪽 사람이 넘긴 3장을 받아요.",
          "새로 받은 카드에는 첫 턴 동안 「받음」 표시가 붙어요.",
        ],
      },
      GIVER_PROBLEM.quiz,
      RECEIVED_PROBLEM.quiz,
      {
        kind: "explain",
        title: "무엇을 넘길까",
        body: [
          "많이 해 본 사람들이 좋다고 정리한 요령을 **정석**이라고 해요. 카드를 넘길 때의 정석은 네 가지예요. 정석은 요령이라 늘 같은 답을 주지는 않아요.",
          "첫째, **스페이드 Q**는 스페이드가 짧으면 넘겨요. 스페이드 Q보다 낮은 스페이드가 3장 이하면 짧은 거예요. 낮은 스페이드가 넉넉하면 스페이드 턴마다 낮은 스페이드를 내며 스페이드 Q를 끝까지 손에 둘 수도 있어요.",
          "둘째, **스페이드 A·K**는 스페이드 Q를 먹게 만드는 카드예요. 스페이드 턴에 A나 K를 낼 수밖에 없으면 남이 버린 스페이드 Q까지 먹게 되거든요. 그래서 스페이드 A·K는 스페이드 Q를 쥐었거나 낮은 스페이드가 적으면 넘겨요.",
        ],
        cards: ["SQ", "SK", "SA"],
      },
      {
        kind: "explain",
        title: "높은 카드와 비울 무늬",
        body: [
          "셋째, Q·K·A 같은 **높은 카드**, 특히 높은 하트를 넘기고 낮은 카드는 남겨요. 낮은 하트는 나중에 하트 턴에서 먹지 않으려고 낼 때 꼭 필요해요.",
          "넷째, 카드가 적은 무늬의 높은 카드를 넘겨 그 무늬를 **비우면**, 그 무늬가 나올 때 점수 카드를 버릴 수 있어요.",
          "넘길 만한 카드가 3장보다 많을 때 무엇부터 넘길지는 정석이 정해 두지 않았어요.",
        ],
        cards: ["HQ", "HK", "HA"],
      },
      {
        kind: "mission",
        title: "위험한 카드 넘기기",
        objective:
          "스페이드 Q·K·A가 있는데 **낮은 스페이드가 없어요.** 이번 판은 왼쪽 사람에게 넘기는 차례예요. **위험한 카드 3장**을 넘기세요.",
        hint: "낮은 스페이드가 없으면 스페이드 Q를 지킬 수 없어요. 스페이드 Q·K·A를 고르세요.",
        scenario: {
          phase: "passing",
          direction: "left",
          fill: true,
          hands: [
            [
              "SQ",
              "SK",
              "SA",
              "C3",
              "C5",
              "C8",
              "D2",
              "D6",
              "D9",
              "DJ",
              "H2",
              "H4",
              "H7",
            ],
            [],
            [],
            [],
          ],
        },
        check: ({ view }) => {
          if (view.myPass === null) return null;
          const risky: Card[] = ["SQ", "SK", "SA"];
          return risky.every((c) => view.myPass?.includes(c))
            ? "success"
            : "fail";
        },
        success:
          "위험한 스페이드를 모두 넘겼어요. 이제 스페이드 턴이 와도 스페이드 Q를 먹을 걱정이 줄었어요!",
        fail: "스페이드 Q를 지킬 낮은 스페이드가 없으니, 스페이드 Q와 그것을 먹게 만드는 K·A를 넘기는 게 안전해요.",
        solution: [{ type: "pass", cards: ["SQ", "SK", "SA"] }],
        mistake: [{ type: "pass", cards: ["C3", "C5", "C8"] }],
      },
    ],
  },
  {
    id: "queen",
    title: "스페이드 Q와 하트 깨기",
    summary: "13점짜리를 피하고, 선일 때 하트를 내도 되는 때",
    steps: [
      {
        kind: "explain",
        title: "하트 깨기",
        body: [
          "누군가 하트를 버리기 전까지는 **선일 때 하트를 낼 수 없어요.** 처음 하트가 나오는 것을 **하트가 깨졌다**고 해요.",
          "하트가 깨진 뒤에는 선일 때도 하트를 내도 돼요. 스페이드 Q가 나온 것은 하트가 깨진 것이 아니에요.",
          "아직 깨지지 않았어도 손에 하트밖에 없으면 예외로 하트를 내도 돼요.",
          "손에 하트와 스페이드 Q만 남았을 때는 이 예외가 아니에요. 하트가 아닌 카드가 있으니, 하트가 깨지기 전이면 스페이드 Q를 내야 해요.",
          "하트와 스페이드 Q밖에 없으면 무엇이든 낼 수 있다는 1단원의 예외는, 남이 먼저 낸 첫 턴에만 쓰는 규칙이에요.",
        ],
      },
      ...LEAD_QUIZZES.map((q) => q.quiz),
      HEART_LEAD_QUIZ.quiz,
      {
        kind: "explain",
        title: "스페이드 Q 피하기",
        body: [
          "스페이드 턴에서 스페이드 Q가 나왔다면, **그보다 낮은 스페이드**를 내서 피하세요. K나 A를 내면 13점을 떠안아요.",
          "스페이드 Q가 아직 안 나왔고 스페이드 Q·K·A가 내 손에 없다면, 내가 선일 때 낮은 스페이드를 내 보세요. 스페이드 Q를 가진 사람도 스페이드를 따라 내야 해서, 스페이드가 Q만 남은 사람은 Q를 낼 수밖에 없어요.",
        ],
        cards: ["SQ", "SK", "S3"],
      },
      {
        kind: "explain",
        title: "아래로 피하기",
        body: [
          "따라 낼 때 지금 이기고 있는 카드보다 낮은 카드를 내서 턴을 먹지 않는 것을 **아래로 피하기**라고 해요.",
          "높은 카드를 미리 내서 손에서 없애는 것을 **털어 낸다**고 해요. 높은 카드를 털어 내면 나중에 먹을 걱정이 줄어요. 그래서 많이 해 본 사람들은 낮은 카드가 여럿이면 그 가운데 가장 높은 카드로 피하라고 권해요.",
        ],
      },
      {
        kind: "explain",
        title: "피할 수 있는지 네 경우로 봐요",
        body: [
          "내가 마지막으로 내는지, 이기고 있는 카드보다 낮은 카드가 있는지로 네 경우가 나뉘어요.",
          "첫째, 마지막이고 낮은 카드가 있으면 그 카드로 피해요. 여럿이면 가장 높은 카드를 내는 것이 권하는 요령이에요.",
          "둘째, 마지막인데 낮은 카드가 없으면 어차피 먹어요. 이때는 가장 높은 카드로 먹어서 털어 내라고 권해요. 점수 카드가 없는 턴이면 먹어도 0점이라 털어 낼 좋은 기회예요.",
          "셋째, 뒤에 낼 사람이 남았고 낮은 카드가 있으면, 그 카드를 내서 확실히 피해요. 뒤에서 더 높은 카드가 나올 수는 있어도 이기고 있는 카드가 낮아지지는 않거든요.",
          "넷째, 뒤에 낼 사람이 남았는데 낮은 카드가 없으면, 먹을지는 뒤에서 무엇이 나오느냐에 달려 있어요. 이때 무엇을 낼지는 정해진 요령이 없어요.",
        ],
      },
      ...DUCK_QUIZZES.map((q) => q.quiz),
      {
        kind: "mission",
        title: "스페이드 Q 피하기",
        objective:
          "스페이드 턴에 누군가 **스페이드 Q**를 냈어요. 나는 스페이드 K와 3이 있어요. **13점을 피하세요.**",
        hint: "스페이드 Q보다 낮은 스페이드 3을 내면, 스페이드 Q를 낸 사람이 그대로 먹어요.",
        scenario: {
          phase: "play",
          leader: 1,
          trick: ["S5", "SQ", "S2"],
          hands: [
            ["SK", "S3", "D4"],
            ["C6", "C7"],
            ["C8", "C9"],
            ["C10", "CJ"],
          ],
        },
        check: dodgedTrick,
        success:
          "스페이드 Q를 낸 사람이 스스로 13점을 먹었어요. 높은 스페이드는 아껴 두세요!",
        fail: "스페이드 K는 스페이드 Q보다 높아서 13점이 나에게 왔어요. 낮은 스페이드로 피해 보세요.",
        solution: [{ type: "play", card: "S3" }],
        mistake: [{ type: "play", card: "SK" }],
      },
    ],
  },
  moonLesson(),
  optionLesson(),
  heartsLeadLesson(),
  heartsShapeLesson(),
  heartsCountLesson(),
  heartsVoidLesson(),
  heartsOddsLesson(),
  heartsEndgameLesson(),
  heartsMoonShootLesson(),
  heartsMoonStopLesson(),
  heartsReviewLesson(),
];
