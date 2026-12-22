/*
 * 하트 고급 3 「문 슛 막기와 순위 보며 두기」 단원(docs/60-curriculum-hearts.md 고급 3). 지난 턴 기록에서 아직 문 슛을 할 수 있는
 * 사람을 찾고, 네 손이 모두 보이는 판에서 내 점수가 가장 적은 카드를 고르고, 남은 점수를 누가 먹어야 좋은지 셈한다.
 *
 * 남이 문 슛을 하면 나는 26점이고 그보다 많이 받을 수는 없다. 그래서 세 사람이 어떻게 내도 26점보다 적게 받는 카드가 곧 문 슛이
 * 되지 않는 카드다. 막는 문제, 이미 막힌 문제, 나중에 막는 문제를 모두 「내 점수가 가장 적은 카드」 하나로 묻는다.
 */
import type { MatchState } from "@game/hearts-engine";

import { subj, topic } from "@/lib/josa";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import type { TrickRecord } from "@/tutorial/trick-record";

import {
  answerRecord,
  eatenPoints,
  openQuizStep,
  openRecord,
  playedOut,
  resultLine,
  situationOf,
  startOf,
} from "./endgame-lessons";
import { type HeartsGame, sceneOf } from "./hearts-record";
import {
  bestEater,
  boardOf,
  EATERS,
  explainRank,
  outcomeOf,
  RANK_EXAMPLES,
  RANK_OUTCOMES,
  RANK_PROBLEMS,
  type RankBoard,
  type RankProblem,
  restOf,
  resultFor,
} from "./moon-stop-rank";
import {
  NOTICE_EXAMPLE,
  NOTICE_GAMES,
  STOP_EXAMPLES,
  STOP_PROBLEMS,
  type StopConcept,
  type StopProblem,
} from "./moon-stop-scenes";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

type Step = HeartsLesson["steps"][number];

/** 퀴즈 쪽이 어느 문제인지. 시험이 읽는다 */
export const NOTICE_STEP_DATA = new Map<Step, HeartsGame>();
export const STOP_STEP_DATA = new Map<Step, StopProblem>();
export const RANK_STEP_DATA = new Map<Step, RankProblem>();

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;

/* ---------- 알아채기 ---------- */

export const NOBODY = "아무도 없음";

/** 점수 카드를 먹은 자리 */
export const eatersIn = (game: HeartsGame): number[] =>
  eatenPoints(startOf(game)).flatMap((n, seat) => (n > 0 ? [seat] : []));

function explainNotice(game: HeartsGame): string {
  const { round } = startOf(game);
  const points = eatenPoints(startOf(game));
  const [one = 0, two] = eatersIn(game);
  if (two !== undefined)
    return `점수 카드를 ${subj(nameOf(one))} ${points[one]}점, ${subj(nameOf(two))} ${points[two]}점 먹었어요. 두 사람이 나눠 먹어서 이제 아무도 점수 카드를 모두 먹을 수 없어요. 한 사람이 더 많이 먹었어도 마찬가지예요.`;
  const wins = points.map(
    (_, seat) => round.tricks.filter((t) => t.winner === seat).length,
  );
  const busy = wins.indexOf(Math.max(...wins));
  return `점수 카드를 먹은 사람은 ${nameOf(one)}뿐이에요. 지금은 ${points[one]}점이지만 남은 점수 카드도 모두 먹으면 문 슛이에요. ${topic(nameOf(busy))} 턴을 가장 많이 먹었지만 모두 점수 카드가 없는 턴이었어요. 이미 다른 사람이 점수 카드를 먹었으니 문 슛을 할 수 없어요.`;
}

function noticeStep(game: HeartsGame): Step {
  const [one = 0, two] = eatersIn(game);
  const step: Step = {
    kind: "quiz",
    question:
      "일곱 턴을 두었어요. **아직 문 슛을 할 수 있는 사람은 누구일까요?**",
    options: [...EATERS.map(nameOf), NOBODY],
    answer: two === undefined ? EATERS.indexOf(one as 1) : EATERS.length,
    explain: explainNotice(game),
    record: sceneOf(game).record,
  };
  NOTICE_STEP_DATA.set(step, game);
  return step;
}

/* ---------- 막기 ---------- */

const stopQuestion = ({ game }: StopProblem) =>
  `${situationOf(game)} 다른 세 사람이 내 점수를 가장 많이 늘리려고 낸다면, **무엇을 내야 내가 받는 점수가 가장 적을까요?**`;

/** 까닭 뒤에 붙이는 셈: 문 슛이 되면 누가 했는지, 아니면 몇 점을 받는지 */
function stopResult(game: HeartsGame, end: MatchState): string {
  const { moonShooter } = end.round;
  return moonShooter === null
    ? resultLine(game, end)
    : `${subj(nameOf(moonShooter))} 문 슛을 해서 나는 26점을 받아요.`;
}

function stopStep(problem: StopProblem): Step {
  const step = openQuizStep(problem, stopQuestion, stopResult);
  STOP_STEP_DATA.set(step, problem);
  return step;
}

const exampleResult = (key: StopConcept, card: string) => {
  const { game, lines } = STOP_EXAMPLES[key];
  return stopResult(
    game,
    playedOut(game, (lines as Record<string, string>)[card] as string),
  );
};
const exampleRecord = (key: StopConcept): TrickRecord =>
  answerRecord(STOP_EXAMPLES[key]);

/* ---------- 순위 ---------- */

const boardScene = (board: RankBoard) => ({
  phase: "play" as const,
  hands: [],
  board: boardOf(board),
});

function rankStep(problem: RankProblem): Step {
  const { eater } = problem;
  const step: Step = {
    kind: "quiz",
    question: `이 판에서 지금까지 먹은 카드와 지난 판까지의 점수예요. 아직 ${restOf(problem)}점이 남았어요. ${
      eater === undefined
        ? "남은 점수를 한 사람이 모두 먹는다면, **누가 먹는 것이 나에게 가장 좋을까요?**"
        : `**${subj(nameOf(eater))} 남은 점수를 모두 먹으면 어떻게 될까요?**`
    }`,
    scene: boardScene(problem),
    ...(eater === undefined
      ? {
          options: EATERS.map(nameOf),
          answer: EATERS.indexOf(bestEater(problem)),
        }
      : {
          options: [...RANK_OUTCOMES],
          ordered: true as const,
          answer: RANK_OUTCOMES.indexOf(outcomeOf(resultFor(problem, eater))),
        }),
    explain: explainRank(problem),
  };
  RANK_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 단원 ---------- */

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "문 슛을 노리는 사람 알아채기",
      body: [
        "문 슛은 점수 카드를 모두 먹어야 해요. 그래서 **지금까지 나온 점수 카드를 한 사람이 혼자 먹었으면 그 사람만** 문 슛을 할 수 있어요. 두 사람 이상이 나눠 먹었으면 그 판에는 문 슛이 없어요. 점수 카드가 아직 하나도 나오지 않았으면 누구든 할 수 있어요.",
        "표에서 분홍 바탕은 점수 카드, 노란 테두리는 그 턴을 먹은 카드예요. 분홍 카드가 있는 턴마다 누가 먹었는지 봐요. 점수 카드가 없는 턴은 아무리 많이 먹어도 상관없어요.",
        "이 판에서는 4턴의 ♥J와 ♠Q, 6턴의 ♥K를 모두 민준이 먹었어요. 15점을 혼자 먹었으니 민준은 아직 문 슛을 할 수 있어요.",
        "**한 사람이 점수를 혼자 쌓고 있으면 막을 준비를 해요.** 피할 수 있는 턴도 높은 카드로 먹거나 높은 하트로 시작한다면, 일부러 노리는 것일 수 있어요. 노리지 않았더라도 모두 먹으면 문 슛이에요.",
      ],
      record: sceneOf(NOTICE_EXAMPLE).record,
    },
    ...NOTICE_GAMES.map(noticeStep),
    {
      kind: "explain",
      title: "세 사람이 어떻게 내도 막히는 카드",
      body: [
        "이제 문 슛을 막는 카드를 골라 볼게요. 실제 판에서는 남의 손을 다 알 수 없지만, 여기서는 끝까지 따져 보도록 네 사람의 손을 모두 보여 줄게요. 표 맨 위 「손」 줄이 남은 카드, 표 위의 점수가 지금까지 먹은 점수예요.",
        "나머지 두 사람도 26점은 받기 싫어해요. 하지만 문 슛을 알아채지 못하거나, 막을 카드가 없을 수 있어요. 그래서 **두 사람이 막아 줄 것이라고 믿지 않고, 세 사람이 어떻게 내도 내 점수가 가장 적은 카드**를 찾아요.",
        "점수는 기본 규칙으로 세요. 남이 문 슛을 하면 나는 26점이에요. 어떻게 내도 26점보다 적게 받는 카드라면 문 슛이 틀림없이 막히는 카드예요.",
      ],
      record: openRecord(STOP_EXAMPLES.eat.game),
    },
    {
      kind: "explain",
      title: "내가 먹어서 막기",
      body: [
        "한 사람이 점수를 혼자 먹고 있을 때, 다른 누구든 점수 카드를 한 장만 먹으면 문 슛은 막혀요. **지금 피하면 나중에 틀림없이 막을 수 없을 때는, 피할 수 있어도 일부러 먹어요.**",
        `앞에서 본 판이에요. 지호가 혼자 5점을 먹었고 ♥K로 시작했어요. ♥A는 하트로 시작한 턴에서 누구도 이길 수 없어서, 틀림없이 내가 먹어요. 하트 네 장을 먹지만 문 슛은 막혀요. ${exampleResult("eat", "HA")}`,
        `♥2로 피하면 지호가 먹고, 다음 턴도 지호가 시작해요. 지호의 ◆Q, ♠Q, ♣A를 이길 카드가 아무에게도 없어서 ♥A를 쓸 기회가 없어요. ${exampleResult("eat", "H2")}`,
      ],
      record: exampleRecord("eat"),
    },
    {
      kind: "explain",
      title: "이미 막혔으면 피하기",
      body: [
        "일부러 먹기 전에 **지금까지 누가 점수를 먹었는지** 표 위에서 확인해요. 두 사람 이상이 먹었으면 문 슛은 이미 막혔어요. 한 사람이 아무리 많이 먹었어도, 이제는 내 점수만 줄이면 돼요.",
        `이 판에서 서연은 16점을 먹었어요. 하지만 민준이 5점, 지호가 1점을 먹어서 문 슛은 없어요. ♣7로 서연의 ♣8을 피하고, ♣9와 ♣10은 서연이 시작하는 뒤 두 턴에 버려요. ${exampleResult("already", "C7")}`,
        `막으려고 ♣10으로 먹으면, 괜히 점수만 늘어요. ${exampleResult("already", "C10")}`,
      ],
      record: exampleRecord("already"),
    },
    {
      kind: "explain",
      title: "더 싸게 막을 턴 기다리기",
      body: [
        "문 슛을 막는 데는 점수 카드 한 장이면 돼요. 이번 턴에 점수가 많이 나왔으면, **나중에 더 적은 점수로 틀림없이 막을 수 있는지** 먼저 따져요. 그럴 수 있으면 이번 턴은 피해요.",
        "**세 사람이 어떻게 내도, 점수를 혼자 먹은 사람 말고 나나 다른 누군가가 뒤 턴에 점수 카드를 먹게 되면** 기다려도 돼요. 그 사람이 낼 하트를 내 높은 하트로 이길 때도 그렇고, 나나 다른 사람이 다른 무늬로 먹는 턴에 하트가 버려질 때도 그래요. 그렇게 될지 틀림없지 않으면 지금 막아요.",
        `이 판에서는 지호가 혼자 20점을 먹었어요. ♥3으로 피하면 지호가 먹고 ◆5와 ♥2가 남아요. 지호가 ◆5로 시작하면 민준이 더 높은 ◆를 낼 수밖에 없으니, 나는 ♥J를 버려서 막아요. ♥2로 시작하면 ♥J로 먹어서 막아요. ${exampleResult("later", "H3")}`,
        `지금 ♥J로 먹으면 문 슛은 막히지만 하트 네 장이 한꺼번에 와요. 다음에 ♥3으로 시작하면 지호는 ♥2를 내서 또 내가 먹어요. ${exampleResult("later", "HJ")}`,
      ],
      record: exampleRecord("later"),
    },
    ...STOP_PROBLEMS.turn.map(stopStep),
    {
      kind: "explain",
      title: "막을 하트 남기기",
      body: [
        "선 무늬가 없어서 버릴 때는 **누가 먹는 턴인지**부터 봐요. 문 슛을 할 수 있는 사람이 먹는 턴이면, 막을 하트는 버리지 않고 남겨요.",
        "그 사람에게 하트가 남아 있으면 언젠가 그 하트를 내야 해요. 그때까지 **♥A처럼 남은 하트 가운데 가장 높은 하트를 들고 있으면** 그 턴을 내가 먹어서 막아요. 내 하트보다 높은 하트도 그 사람에게 있으면, 그 하트로 시작한 턴에 대신 낼 낮은 하트까지 두 장을 남겨요.",
        `이 판은 지호가 혼자 23점을 먹었고, 이번 턴도 지호가 ♣9로 먹어요. 지호에게는 ♥8이 남았어요. ♥2를 버리고 ♥A를 남기면, 지호가 ♥8을 낼 때 ♥A로 먹어요. ${exampleResult("keep", "H2")}`,
        `♥A를 버리면 남은 ♥2로는 ♥8을 이길 수 없어요. ${exampleResult("keep", "HA")}`,
        `막는 턴을 먹으면 다음에는 내가 선이에요. ♠6을 버리면 문 슛은 막히지만, ♥A로 먹은 뒤 ♥2로 시작한 턴까지 내가 먹어요. ${exampleResult("keep", "S6")}`,
      ],
      record: exampleRecord("keep"),
    },
    {
      kind: "explain",
      title: "다른 사람에게 하트 버리기",
      body: [
        "**문 슛을 할 수 없는 사람이 먹는 턴이면 하트를 한 장 버려요.** 그 사람이 먹어도 문 슛은 막히고, 내 점수는 늘지 않아요. 하트가 여러 장이면 나중에 내가 먹게 될 높은 하트를 버려요. ♠Q도 점수 카드라, 버리면 똑같이 막혀요.",
        "아직 낼 사람이 남았으면 그 사람의 손까지 봐요. 문 슛을 할 수 있는 사람이 먹게 될 수도 있으면 막힌 것이 아니에요.",
        `이 판은 민준이 혼자 23점을 먹었고 ♠7로 시작했지만, 서연이 ♠A를 냈어요. 내가 마지막이라 틀림없이 서연이 먹어요. ♥3을 버리면 서연이 1점을 먹어서 막혀요. ${exampleResult("give", "H3")}`,
        `◆6을 버리고 ♥3을 남기면, 서연이 ♥2로 시작할 때 ♥3을 낼 수밖에 없어요. 민준이 ♥6으로 남은 하트 세 장을 먹어요. ${exampleResult("give", "D6")} 서연이 ♠J나 ◆Q로 시작해 도와주면 막을 수도 있지만, 그럴 것이라고 믿지 않고 따져요.`,
      ],
      record: exampleRecord("give"),
    },
    ...STOP_PROBLEMS.discard.map(stopStep),
    {
      kind: "explain",
      title: "내 점수가 가장 낮을 때",
      body: [
        "점수를 더했을 때 누군가 100점 이상이면 게임이 끝나고, 점수가 가장 낮은 사람이 이겨요. 그래서 누군가 100점에 가까우면, 남은 점수를 누가 먹는지에 따라 게임이 끝나기도 하고 이어지기도 해요.",
        "**내 점수가 가장 낮으면, 다른 사람이 100점 이상이 되어 게임이 끝나는 쪽이 좋아요.** 게임이 이어지면 다음 판에서 뒤집힐 수 있기 때문이에요.",
        "100점에 가깝다고 모두 끝나지는 않아요. **지금 점수에 남은 점수를 더해 봐요.** 이 점수판은 8점이 남았어요. 지호는 78점에 이 판의 16점을 더해 94점이라, 모두 먹으면 102점이 되어 게임이 끝나요. 그러면 49점인 내가 이겨요. 민준이나 서연이 먹으면 100점 이상인 사람이 없어서 이어져요.",
        "버릴 카드가 여럿일 때 참고해요. 컴퓨터끼리 여러 게임을 두어 보니, 순위까지 보며 둔다고 1등이 눈에 띄게 늘지는 않았어요. 내가 받을 점수를 줄이는 것이 먼저예요.",
      ],
      scene: boardScene(RANK_EXAMPLES.lowest),
    },
    {
      kind: "explain",
      title: "내 점수가 가장 낮지 않을 때",
      body: [
        "지금 나보다 점수가 낮은 사람이 있고, 남은 점수를 더해도 그 사람이 나보다 낮다면 게임이 끝날 때 내가 져요. **그럴 때는 아무도 100점 이상이 되지 않아 게임이 이어지는 쪽이 좋아요.** 다음 판에서 따라잡을 수 있어요.",
        "이 점수판은 11점이 남았고, 지금 나는 53점, 지호는 39점이에요. 91점인 민준이나 92점인 서연이 모두 먹으면 게임이 끝나고 지호가 이겨요. 지호가 먹으면 50점이 되고 게임이 이어져요.",
        "**남은 점수로 1등이 바뀌는지도 봐요.** 나보다 낮던 사람이 점수를 먹어 나보다 높아지면, 게임이 끝날 때 내가 가장 낮을 수 있어요. 누군가 이미 100점 이상이면 이 판으로 게임이 끝나니, 그때는 그렇게 되어야 내가 이겨요.",
        "내가 이기면서 끝나는 것이 가장 좋고, 게임이 이어지는 것이 다음이고, 내가 지면서 끝나는 것이 가장 나빠요. 남은 점수를 먹는 사람마다 셋 가운데 어느 쪽인지 셈해요.",
      ],
      scene: boardScene(RANK_EXAMPLES.behind),
    },
    ...RANK_PROBLEMS.map(rankStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**나온 점수 카드를 한 사람이 혼자 먹었는지 봐요.** 그 사람만 문 슛을 할 수 있어요. 두 사람 이상이 먹었으면 이미 막혔으니 내 점수만 줄여요.",
        "**지금 피하면 나중에 틀림없이 막을 수 없을 때는 일부러 먹어요.** 나중에 더 적은 점수로 틀림없이 막을 수 있으면 기다려요.",
        `**버릴 때는 누가 먹는 턴인지 봐요.** 문 슛을 할 수 있는 사람이 먹으면 막을 하트를 남기고, 다른 사람이 틀림없이 먹으면 하트나 ♠Q를 버려요.`,
        "**누군가 100점에 가까우면 순위도 봐요.** 남은 점수를 먹는 사람마다, 게임이 끝나는지와 그때 누가 가장 낮은지 셈해요. 내가 이기며 끝나는 쪽이 가장 좋고, 그럴 수 없으면 게임이 이어지는 쪽이 좋아요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsMoonStopLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-moon-stop",
      title: "문 슛 막기와 순위 보며 두기",
      summary:
        "문 슛을 노리는 사람을 알아채고 막기, 남은 점수를 누가 먹어야 좋은지 셈하기",
    },
    buildSteps,
  );
