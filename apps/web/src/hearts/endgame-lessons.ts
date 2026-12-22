/*
 * 하트 고급 1 「판 끝 읽기」 단원(docs/60-curriculum-hearts.md 고급 1). 서너 턴이 남고 네 사람의 손이 모두 보이는 판에서, 나머지 셋이
 * 어떻게 내도 내가 가장 적게 먹는 첫 카드를 고른다. 판과 수순은 endgame-scenes.ts에 적어 두고, 먹는 점수는 엔진이 끝까지 둔 판에서
 * 셈한다. 끝까지 읽는 도구(`@game/hearts-ai` endgame.ts)는 시험에서만 부르므로 사용자가 받는 파일에는 들지 않는다.
 */
import {
  type MatchState,
  pendingSeats,
  step as playStep,
  pointsOf,
  viewOf,
} from "@game/hearts-engine";
import { type Card, suitOf } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";
import type { TrickRecord } from "@/tutorial/trick-record";

import {
  ENDGAME_EXAMPLES,
  ENDGAME_PROBLEMS,
  type EndProblem,
  type EndScene,
} from "./endgame-scenes";
import {
  cardsOf,
  type HeartsGame,
  ME,
  recordOf,
  replayGame,
} from "./hearts-record";
import { sortHearts } from "./terms";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

type Step = HeartsLesson["steps"][number];

/* ---------- 판 ---------- */

/** 처음부터 여기까지 둔 판. 한 판을 물음·풀이가 여러 번 읽으므로 한 번만 두고 기억한다 */
const starts = new WeakMap<HeartsGame, MatchState>();
export function startOf(game: HeartsGame): MatchState {
  const state = starts.get(game) ?? replayGame(game);
  starts.set(game, state);
  return state;
}

/** 자리마다 지금까지 먹은 점수 */
export const eatenPoints = ({ round, rules }: MatchState): number[] =>
  round.taken.map((cards) => pointsOf(cards, rules));

/** 여기서부터 그 수순까지 둔 판 */
export function playedOut(game: HeartsGame, line: string): MatchState {
  let state = startOf(game);
  for (const card of cardsOf(line.replaceAll(" / ", " "))) {
    const seat = pendingSeats(state)[0] as number;
    const result = playStep(state, seat, { type: "play", card });
    if (!result.ok) throw new Error(`${line}: ${card} ${result.error}`);
    state = result.state;
  }
  return state;
}

function recordFrom(state: MatchState, from: number): TrickRecord {
  const record = recordOf(viewOf(state, ME));
  return { ...record, from: from + 1, tricks: record.tricks.slice(from) };
}

// 좁은 화면에서 「나 / 3점」으로 갈리지 않게 줄바꿈 없는 빈칸으로 잇는다
const fact = (...parts: string[]) => parts.join("\u00a0");

/** 묻는 판: 네 손과 지금 턴, 자리마다 먹은 점수 */
export function openRecord(game: HeartsGame): TrickRecord {
  const state = startOf(game);
  return {
    ...recordFrom(state, state.round.trickIndex),
    facts: [
      ...eatenPoints(state).map((n, seat) =>
        fact(SEAT_NAMES[seat] as string, `${n}점`),
      ),
      ...(state.round.heartsBroken ? [fact("하트", "깨짐")] : []),
    ],
    open: state.round.hands.map(sortHearts),
  };
}

/** 풀이 표: 고른 카드부터 판 끝까지. 표 위에 턴마다 누가 몇 점을 먹었는지 적는다 */
function lineRecord(game: HeartsGame, end: MatchState): TrickRecord {
  const from = startOf(game).round.trickIndex;
  return {
    ...recordFrom(end, from),
    facts: end.round.tricks.slice(from).map((t, i) => {
      const cards = t.plays.map((p) => p.card);
      return fact(
        `${from + i + 1}턴`,
        SEAT_NAMES[t.winner] as string,
        `${pointsOf(cards, end.rules)}점`,
      );
    }),
  };
}

/* ---------- 글 ---------- */

const TURNS = ["", "마지막 한", "두", "세", "네"];

/** 물음 앞에 알려 주는 것: 남은 턴, 내가 먹은 점수, 내가 선인지 */
export function situationOf(game: HeartsGame): string {
  const state = startOf(game);
  const { trick, trickIndex } = state.round;
  const lead = trick?.plays.length ? "" : " 내가 선이에요.";
  return `${TURNS[13 - trickIndex]} 턴이 남았고, 나는 ${eatenPoints(state)[ME]}점을 먹었어요.${lead}`;
}

export function questionOf({ game }: EndScene): string {
  return `${situationOf(game)} 다른 세 사람이 나에게 가장 많이 먹이려고 낸다면, **무엇을 내야 가장 적게 먹을까요?**`;
}

/** 까닭 뒤에 붙이는 셈: 몇 점을 더 먹어 모두 몇 점인지 */
export function resultLine(game: HeartsGame, end: MatchState): string {
  const before = eatenPoints(startOf(game))[ME] as number;
  const total = end.round.roundPoints?.[ME] as number;
  return total > before
    ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
    : `나는 더 먹지 않아서 그대로 ${total}점이에요.`;
}

/* ---------- 문제 ---------- */

/** 퀴즈 쪽이 어느 판인지. 시험이 읽는다 */
export const ENDGAME_STEP_DATA = new Map<Step, EndProblem>();

function quizStep(problem: EndProblem): Step {
  const step = openQuizStep(problem, questionOf, resultLine);
  ENDGAME_STEP_DATA.set(step, problem);
  return step;
}

/** 네 손이 보이는 판에서 첫 카드를 고르는 퀴즈 쪽. 고른 카드마다 판 끝까지의 표와 까닭을 보인다. 「문 슛 막기」도 쓴다 */
export function openQuizStep<P extends EndScene & Pick<EndProblem, "why">>(
  problem: P,
  questionOf: (problem: P) => string,
  resultLine: (game: HeartsGame, end: MatchState) => string,
): Step {
  const { game, lines, why, answer } = problem;
  const moves = Object.keys(lines) as Card[];
  const at = moves.indexOf(answer as Card);
  // 어느 단원이든 첫 퀴즈를 그릴 때 모든 단원의 보기와 정답을 읽는다(tutorial/lazy-lesson.ts). 그때 판을 두지 않게, 판이
  // 있어야 하는 물음·표·풀이는 그 쪽을 그릴 때 만든다
  const question = once(() => questionOf(problem));
  const record = once(() => openRecord(game));
  const outcomes = once(() =>
    moves.map((m) => {
      const end = playedOut(game, lines[m] as string);
      return {
        text: `${why[m]} ${resultLine(game, end)}`,
        record: lineRecord(game, end),
      };
    }),
  );
  return {
    kind: "quiz",
    options: moves.map(cardLabel),
    // 모두 같은 무늬면 끗수 차례가 보이므로 그 차례를 깨지 않는다
    ...(new Set(moves.map(suitOf)).size === 1 ? { ordered: true } : {}),
    answer: at,
    get question() {
      return question();
    },
    get record() {
      return record();
    },
    get explain() {
      return outcomes()[at]?.text as string;
    },
    get outcomes() {
      return outcomes();
    },
  };
}

/* ---------- 설명 ---------- */

type ExampleKey = keyof typeof ENDGAME_EXAMPLES;
const exampleOf = (key: ExampleKey): EndScene => ENDGAME_EXAMPLES[key];

/** 설명 쪽의 표: 네 손과, 설명이 권하는 카드부터 판 끝까지를 함께 보인다 */
export function answerRecord({ game, lines, answer }: EndScene): TrickRecord {
  const end = playedOut(game, lines[answer] as string);
  return { ...openRecord(game), tricks: lineRecord(game, end).tricks };
}
const shownRecord = (key: ExampleKey) => answerRecord(exampleOf(key));

const endOf = (key: ExampleKey, card: string) => {
  const { game, lines } = exampleOf(key);
  return resultLine(game, playedOut(game, lines[card] as string));
};

function buildSteps(): Step[] {
  return [
    {
      kind: "explain",
      title: "네 손이 모두 보일 때",
      body: [
        "서너 턴만 남으면 남은 카드가 몇 장 되지 않아서, 내 카드마다 판이 어떻게 끝나는지 따져 볼 수 있어요. 실제 판에서는 누가 무엇을 들었는지 다 알 수 없지만, 여기서는 따지는 연습을 하도록 네 사람의 손을 모두 보여 줄게요.",
        "표 맨 위 「손」 줄이 네 사람에게 남은 카드예요. 표 위에는 저마다 지금까지 먹은 점수를 적었어요. 벌써 두 사람 이상이 점수 카드를 먹은 판이라 문 슛은 나오지 않아요.",
        "카드는 선부터 표의 오른쪽으로 차례로 내고, 지호 다음은 나예요. 이번 턴에 이미 나온 카드는 「손」 줄 아래에 따로 보여 줄게요. 그 줄의 빈칸은 아직 내지 않은 사람이에요.",
      ],
      record: openRecord(ENDGAME_EXAMPLES.first.game),
    },
    {
      kind: "explain",
      title: "가장 나쁜 경우까지 따지기",
      body: [
        "**내 카드마다, 다른 세 사람이 나에게 가장 많이 먹이려고 내면 몇 점을 먹는지 판 끝까지 따라가요.** 그 점수가 가장 적은 카드를 고르고 끝까지 잘 따져 내면, 세 사람이 어떻게 내도 그보다 많이 먹지 않아요.",
        "실제 판에서는 세 사람도 저마다 자기 점수를 줄이려고 내요. 그래서 따져 본 것보다 적게 먹을 때도 많아요. 그래도 가장 나쁜 경우로 따지면, 남이 무엇을 낼지 맞히지 못해도 안전한 카드를 고를 수 있어요.",
        `앞에서 본 판은 내가 선이에요. ♠3을 내면 아래 표처럼 흘러요. 왼쪽 숫자는 몇 번째 턴인지, 노란 테두리는 그 턴을 먹은 카드, 분홍 바탕은 점수 카드예요. 서연은 하나 남은 ♠인 ♠Q를 낼 수밖에 없어서 그 13점을 직접 먹어요. ${endOf("first", "S3")}`,
        `♥5로 시작하면 민준이 ♥4를 내서 내가 먹게 되고, 서연은 거기에 ♠Q를 버려요. ${endOf("first", "H5")}`,
      ],
      record: shownRecord("first"),
    },
    {
      kind: "explain",
      title: "낮은 카드로 선 넘기기",
      body: [
        "선이 되면 내 카드로 턴을 시작해야 해요. 이때 **남이 먹을 카드로 시작해서 다음 선을 남에게 주는 것**을 **선을 넘긴다**고 할게요. 선을 넘기면, 남이 시작한 무늬가 나에게 없을 때 점수 카드를 버릴 수 있어요.",
        "낮은 카드로 시작한다고 늘 선이 넘어가지는 않아요. **그 무늬를 가진 사람에게 더 높은 카드만 있어야** 틀림없이 넘어가요. 더 낮은 카드도 있으면 그것을 내서 아래로 피하기를 할 수 있어요.",
        "**선이 다시 돌아오는지도 봐요.** 가장 낮은 카드를 먼저 쓰면, 남은 높은 카드로 다음 턴을 먹고 선이 될 때가 있어요. 그럴 때는 높은 카드를 먼저 쓰고 낮은 카드로 나중에 선을 넘기는 쪽도 따져요.",
        `이 판에서 ♥7을 내면 ♥3을 낼 수 있는 민준은 피하지만, 서연은 하나 남은 ♥9로 먹어요. 뒤 두 턴에는 ♣10을 버리고, ♣6으로 지호의 ♣8을 아래로 피해요. ${endOf("back", "H7")}`,
        `가장 낮은 ♣6을 먼저 내면 지호가 ♣7로 먹고 ♣8로 다시 시작해요. 그 턴을 ♣10으로 먹고, 마지막 턴에는 ♥7로도 먹어요. ${endOf("back", "C6")}`,
      ],
      record: shownRecord("back"),
    },
    ...ENDGAME_PROBLEMS.exit.map(quizStep),
    {
      kind: "explain",
      title: "나만 가진 무늬",
      body: [
        "한 무늬를 여러 장 오래 들고 있으면 다른 사람의 그 무늬가 먼저 떨어져요. **나만 가진 무늬로 시작하면 아무리 낮은 카드여도 내가 먹어요.** 따라 낼 사람이 없어서 선도 넘어가지 않고, 다른 사람들은 점수 카드를 버릴 수 있어요.",
        "반대로 선이 되지만 않으면 나만 가진 무늬는 안전해요. 남이 그 무늬로 시작할 수 없어서, 다른 무늬 턴에 버리면 돼요. 그래서 **나만 가진 무늬가 있으면 선이 되지 않게** 해요.",
        `이 판에서 ◆는 나만 가지고 있고, 이번 턴은 서연이 ♥10으로 먹어요. 나를 선으로 만들 수 있는 카드는 ♣8이라 지금 버려요. 뒤에 남이 시작한 턴에 ◆5와 ◆7을 버려요. ${endOf("long", "C8")}`,
        `◆5를 버리면 서연이 ♣4로 시작한 턴을 ♣8로 먹고 선이 돼요. 마지막 턴에 ◆7로 시작하면 ♠Q까지 먹어요. ${endOf("long", "D5")}`,
      ],
      record: shownRecord("long"),
    },
    ...ENDGAME_PROBLEMS.long.map(quizStep),
    {
      kind: "explain",
      title: "마지막 턴의 점수",
      body: [
        "하트와 ♠Q를 끝까지 들고 있던 사람은 마지막 턴에 그것을 낼 수밖에 없어요. 그래서 **마지막 턴에는 점수가 많이 모이기 쉬워요.** 마지막 턴에 누가 선이 되는지, 내 마지막 카드가 먹는지까지 따져요.",
        `이 판에서 ♥J는 남은 ♥ 가운데 가장 높아서, 남이 ♥로 시작하면 먹게 돼요. 지금 ♥J로 시작해서 4점을 먹으면 ♠7과 ◆9가 남아요. 다음 턴에 ♠7로 선을 넘기고, 마지막 턴에는 ◆9를 버려요. ${endOf("last", "HJ")}`,
        `♠7로 선부터 넘기면 이번 턴은 0점이에요. 하지만 민준이 ♥8로 시작하면 ♥J로 4점을 먹고, 마지막 턴까지 ◆9로 먹어요. ${endOf("last", "S7")}`,
        "**언젠가 먹을 높은 카드라면 먼저 털어 내고, 낮은 카드를 남겨 선을 넘기는 쪽이 나을 때가 있어요.** 지금 먹는 점수와 나중에 먹을 점수를 더해서 비교해요.",
      ],
      record: shownRecord("last"),
    },
    {
      kind: "explain",
      title: "피하지 않고 먹을 때",
      body: [
        "남이 시작한 턴에서도 같아요. 아래로 피하기를 할 수 있어도 일부러 먹는 것이 나을 때가 있어요.",
        `이 판에서 ♥10으로 먹으면 이번 턴에 4점을 먹어요. 대신 낮은 ♥4가 남아서 다음 턴에 선을 넘기고, 마지막 턴에는 ◆5로 지호의 ◆9를 아래로 피해요. ♠Q는 지호가 먹어요. ${endOf("take", "H10")}`,
        `♥4로 피하면 이번 턴은 지호가 먹어요. 하지만 지호가 마지막 턴을 ♥9로 시작하면 ♥10으로 먹게 되고, 민준은 거기에 ♠Q를 버려요. ${endOf("take", "H4")}`,
        "먼저 먹는 것이 늘 좋지는 않아요. **먹으면 선이 나에게 와서,** 남은 카드로 나중에 또 먹게 될 때는 아래로 피하는 쪽이 나아요. 두 쪽을 모두 끝까지 따져 보고 정해요.",
      ],
      record: shownRecord("take"),
    },
    ...ENDGAME_PROBLEMS.last.map(quizStep),
    {
      kind: "explain",
      title: "♠Q를 버릴 턴",
      body: [
        "♠Q를 들고 있으면 **남이 먹는 턴에 버려야** 13점이 남에게 가요.",
        "**남에게 ♠가 남아 있으면 서둘러요.** 그 사람이 ♠로 시작하면, ♠가 ♠Q 한 장뿐인 나는 그것을 낼 수밖에 없어요. 더 높은 ♠가 없으면 내가 먹어요.",
        `이 판은 서연이 ◆J로 시작했고 나에게는 ◆가 없어요. 지금 ♠Q를 버리면 서연이 먹어요. ${endOf("dump", "SQ")}`,
        `가장 높은 ♣K부터 버리면 서연이 ♠J로 시작해요. 나는 ♠Q를 낼 수밖에 없고 그대로 먹어요. ${endOf("dump", "CK")}`,
      ],
      record: shownRecord("dump"),
    },
    {
      kind: "explain",
      title: "선일 때 ♠Q를 들고 있으면",
      body: [
        "내가 선이면 카드를 버릴 수 없어요. 남에게 ♠K나 ♠A가 없으면 ♠Q로 시작한 턴은 내가 먹어요. 그래서 **선부터 넘기고, 남이 시작한 턴에 ♠Q를 버려요.**",
        "**한 사람이라도 남은 ♠가 ♠K나 ♠A뿐이면, ♠Q로 시작해도 내가 먹지 않아요.** 그 사람은 더 낮은 ♠가 없어서 피할 수 없기 때문이에요.",
        `이 판에서 ♣4로 시작하면 서연이 하나 남은 ♣J로 먹어요. 서연에게는 ◆만 남아서, 다음 두 턴에 ♠5와 ♠Q를 버릴 수 있어요. ${endOf("pass", "C4")}`,
        `♠Q로 바로 시작하면 세 사람 모두 더 높은 ♠가 없어서 내가 먹어요. ${endOf("pass", "SQ")}`,
        "낮은 카드로 선을 넘겨도 남은 높은 카드 때문에 선이 다시 돌아올 수 있어요. 그 높은 카드로 시작한 턴에 점수 카드가 나올 수 없으면, **0점인 턴을 먼저 먹어 높은 카드를 털어 내고** 그다음에 선을 넘겨요.",
      ],
      record: shownRecord("pass"),
    },
    ...ENDGAME_PROBLEMS.queen.map(quizStep),
    {
      kind: "explain",
      title: "♠Q보다 먼저 버릴 카드",
      body: [
        "♠를 나만 가지고 있으면 남이 ♠로 시작할 수 없어요. 그때 **나를 선으로 만들 카드가 따로 있으면 그것부터 버려요.** 선이 되지 않으면 ♠Q는 다음에 남이 시작한 턴에 버릴 수 있어요.",
        `이 판에서 ♠는 나만 가지고 있고, 이번 턴은 서연이 ◆Q로 먹어요. ♥10을 버리면 뒤 두 턴에 먹을 카드가 없어서, ♠9와 ♠Q를 차례로 버려요. ${endOf("keep", "H10")}`,
        `♠Q부터 버리면 13점은 서연에게 가지만 ♥10이 남아요. 서연이 ♥9로 시작하면 ♥10으로 먹고, 마지막 턴에는 나만 가진 ♠9로 또 먹어요. ${endOf("keep", "SQ")}`,
      ],
      record: shownRecord("keep"),
    },
    ...ENDGAME_PROBLEMS.keep.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**내 카드마다 판 끝까지 따라가요.** 세 사람이 나에게 가장 많이 먹이려고 낸다고 보고, 먹는 점수가 가장 적은 카드를 골라요.",
        "**내가 선이면** 남이 먹을 수밖에 없는 카드로 선을 넘겨요. 넘긴 선이 다시 돌아오지 않는지도 봐요.",
        "**나만 가진 무늬가 있으면** 선이 되지 않게, 나를 선으로 만들 카드부터 버려요.",
        "**마지막 턴의 점수까지 세요.** 언젠가 먹을 높은 카드를 먼저 털어 내고 낮은 카드를 남기는 쪽이 나은지 비교해요.",
        "**♠Q는 남이 먹는 턴에 버려요.** 남에게 ♠가 남아 있으면 서둘러 버려요. 내가 선이고 남에게 ♠K나 ♠A가 없으면 선부터 넘겨요. ♠가 나에게만 있으면 나를 선으로 만들 카드부터 버려요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsEndgameLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-endgame",
      title: "판 끝 읽기",
      summary:
        "네 손이 모두 보이는 마지막 서너 턴을 따져 가장 적게 먹는 카드 고르기",
    },
    buildSteps,
  );
