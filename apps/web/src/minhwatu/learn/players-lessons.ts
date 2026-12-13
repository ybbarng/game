/*
 * 민화투 배우기 고급 판단 「인원에 따라」 단원(docs/60-curriculum-minhwatu.md 4절, M12).
 * - 설명 쪽 → 퀴즈(엔진이 센 숫자) → 컴퓨터와 실전(둘이서·넷이서 미션).
 * - 퀴즈는 본과 내 약 하나의 값 두 개념이다(players-quiz.ts). 보기는 정답과 이름 붙은 틀린 셈이 낸 답뿐이고 차례 없는 보기다.
 *   문제와 화면 차례(공용 `answerSlots`로 정한 정답 자리)는 고르기 도구(players-quiz-suite.ts)가 골랐다. 모든 기준을 지나는
 *   조합이 없어(`pickQuizzes`가 null) 화면 정답 자리 지름길이 가장 적게 걸린 배치(`leastFaultQuizzes`)를 쓰고, 걸린 지름길은
 *   이름 붙은 예외(`PLAYERS_SLOT_EXCEPTION`)다. bench players.strength.ts가 같은 도구로 다시 고른다.
 * - 「인원에 따라 고를 카드가 바뀐다」는 판단 문제는 두지 않았다. 굴려 보기와 고수 컴퓨터가 함께 가리키는 후보는 모두 정답이
 *   「가져오는 카드 점수가 가장 큰 보기」라 지름길 기준을 지키는 묶음을 만들 수 없었다(bench players.strength.ts, 기록
 *   players-bench.json). 그래서 설명 쪽에서만 가르치고, 그 쪽의 조사 숫자는 기록에서 읽는다.
 * - 글 속 숫자는 근거 항목(`PlayersFact`·`RuleFact`·`SurveyFact`)이 채우고 시험(players-lessons.test.ts)이 엔진·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다(규칙 글은 앞 전략 단원과 같은 문장).
 */
import { HWATU_DECK } from "@game/hwatu";
import {
  baseScore,
  createMatch,
  DEAL_SIZES,
  type PlayerCount,
  TOTAL_POINTS,
  YAK_NAMES,
  type YakId,
} from "@game/minhwatu-engine";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import type { MinhwatuBoardScene, MinhwatuLesson } from "../tutorial";
import BENCH from "./players-bench.json";
import { PICK_MARGIN, PLAYERS_LESSON_ID } from "./players-judge";
import {
  answerText,
  asksWho,
  COUNTS,
  PLAYER_WORDS,
  type PlacedQuiz,
  type PlayersFact,
  type PlayersQuiz,
  rulesFor,
  shownOf,
  worthOf,
  yakPoints,
} from "./players-quiz";
import { signed } from "./settle-quiz";
import { type RuleFact, ruleFact, type YakFact } from "./yak-facts";
import { EAT, kindsText, PLACES, SCORE, yaksText } from "./yak-lessons";

/* ───────────────────────── 기록 ───────────────────────── */

type Tally = { knowing: number; naive: number; unclear: number };
type Side = "2" | "4";
/** bench 기록(조사와 판단 문제 찾기 결과) */
export interface PlayersRecord {
  source: string;
  survey: {
    tables: { players: 2 | 4; games: number; seedStart: number }[];
    worlds: number;
    scenes: Record<Side, number>;
    /** 조건 없이 두 어림이 다른 카드를 고르는 장면 수 */
    differs: Record<Side, number>;
    /** 그 가운데 가름 폭·고르기 칸·판 흐름 조건을 지난 장면 수(판 끝까지 견준 장면) */
    splits: Record<Side, number>;
    rollout: Record<Side, Tally>;
    expert: Record<
      Side,
      { knowing: number; naive: number; other: number; split: number }
    >;
    agreed: Record<Side, number>;
  };
  select: {
    tables: { players: 2 | 4; games: number; seedStart: number }[];
    worlds: number;
    problems: number;
    candidates: Record<Side, number>;
    /** 후보 모두에서 맞힐 기대값을 더한 값이 큰 지름길 다섯 */
    strongest: { name: string; hits: number }[];
    /** 후보 모두를 다 맞히는 지름길 */
    alwaysHit: string[];
    /** 정답이 「먹는 카드 점수가 가장 큰 보기」 하나뿐인 후보 수 */
    topScore: number;
    /** 정답이 광을 가져오는(내거나 먹는) 후보 수 */
    bringsGwang: number;
    found: boolean;
    checks: number;
    leaves: number;
    stopped: boolean;
  };
}
export const PLAYERS_RECORD = BENCH as unknown as PlayersRecord;

/* ───────────────────────── 근거 항목 ───────────────────────── */

/**
 * 조사 숫자(기록에서 읽는다): 친 판 수(「판」), 내 차례 장면 수, 조건 없이 고를 카드가 달라지는 장면 수, 그 가운데 가름 폭·고르기
 * 칸·판 흐름 조건을 지난 장면 수, 굴려 보기 결과 셋(「개」, 장면 단위). 넷이서는 끝에 4를 붙인다
 */
export type SurveyFact = {
  kind: "survey";
  what:
    | "games"
    | "scenes"
    | "differs"
    | "splits"
    | "knowing"
    | "naive"
    | "unclear"
    | "games4"
    | "scenes4"
    | "differs4"
    | "splits4";
  shown: string;
};

/** 이 단원 글의 근거 항목: 이 단원 셈, 앞 전략 단원 규칙 글의 숫자, 조사 숫자 */
export type Fact = PlayersFact | RuleFact | SurveyFact;
type Say = (fact: Fact) => string;

export const toldFact = (f: Fact) => `**${f.shown}**`;

/** 세 자리마다 쉼표(「20,000」, 기기 언어 설정과 상관없이 같게) */
export const withCommas = (n: number) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const playersFact = {
  deal: (players: PlayerCount, part: "hand" | "floor"): PlayersFact => ({
    kind: part,
    players,
    shown: `${DEAL_SIZES[players][part]}장`,
  }),
  deck: (players: PlayerCount): PlayersFact => ({
    kind: "deck",
    players,
    shown: `${HWATU_DECK.length - DEAL_SIZES[players].hand * players - DEAL_SIZES[players].floor}장`,
  }),
  turns: (players: PlayerCount): PlayersFact => ({
    kind: "turns",
    players,
    shown: `${DEAL_SIZES[players].hand}번`,
  }),
  total: (): PlayersFact => ({ kind: "total", shown: `${TOTAL_POINTS}점` }),
  bon: (players: PlayerCount): PlayersFact => ({
    kind: "bon",
    players,
    shown: `${baseScore(players)}점`,
  }),
  people: (players: PlayerCount): PlayersFact => ({
    kind: "people",
    players,
    shown: `${players}명`,
  }),
  payers: (players: PlayerCount): PlayersFact => ({
    kind: "payers",
    players,
    shown: `${players - 1}명`,
  }),
  yak: (yak: YakId): PlayersFact => ({
    kind: "yak",
    yak,
    shown: `${yakPoints(yak)}점`,
  }),
  worth: (players: PlayerCount, yak: YakId): PlayersFact => ({
    kind: "worth",
    players,
    yak,
    shown: `${worthOf(players, yak)}점`,
  }),
  cards: (quiz: PlayersQuiz): PlayersFact => {
    if (quiz.kind !== "bon-total" && quiz.kind !== "bon-total-who")
      throw new Error("카드 점수가 없는 문제");
    return { kind: "cards", quiz, shown: `${quiz.cards}점` };
  },
  score: (quiz: PlayersQuiz): PlayersFact => ({
    kind: "score",
    quiz,
    shown: signed(shownOf(quiz)),
  }),
  answer: (quiz: PlayersQuiz): PlayersFact => {
    if (asksWho(quiz)) throw new Error("인원 꼴 정답은 숫자가 아니다");
    return { kind: "answer", quiz, shown: answerText(quiz) };
  },
  margin: (): PlayersFact => ({ kind: "margin", shown: `${PICK_MARGIN}점` }),
};

export function surveyFact(what: SurveyFact["what"]): SurveyFact {
  const r = PLAYERS_RECORD.survey;
  const games = (p: 2 | 4) => r.tables.find((t) => t.players === p)?.games;
  const n = (() => {
    switch (what) {
      case "games":
        return games(2);
      case "games4":
        return games(4);
      case "scenes":
        return r.scenes["2"];
      case "scenes4":
        return r.scenes["4"];
      case "differs":
        return r.differs["2"];
      case "differs4":
        return r.differs["4"];
      case "splits":
        return r.splits["2"];
      case "splits4":
        return r.splits["4"];
      default:
        return r.rollout["2"][what];
    }
  })();
  if (n === undefined) throw new Error(`기록에 없는 조사 숫자: ${what}`);
  const unit = what.startsWith("games") ? "판" : "개";
  return { kind: "survey", what, shown: `${withCommas(n)}${unit}` };
}

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다, 열쇠는 단원의 단계) */
export const PLAYERS_STEP_FACTS = new Map<object, Fact[]>();
/** 단원 설명 쪽 글에 넣은 근거 항목 모두(고르기 도구와 시험이 설명과 인원 묻기 퀴즈 사이 짝을 본다) */
export function explainFactsOf(lesson: { steps: readonly object[] }): Fact[] {
  return lesson.steps.flatMap((s) => {
    if ((s as { kind?: unknown }).kind !== "explain") return [];
    const facts = PLAYERS_STEP_FACTS.get(s);
    if (!facts) throw new Error("근거 항목이 없는 설명 쪽");
    return facts;
  });
}

/** 퀴즈 단계의 판정 자료(열쇠는 단원의 퀴즈 단계) */
export const PLAYERS_STEP_QUIZ = new Map<object, PlayersQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: Fact[] = [];
  const made = make((f) => {
    facts.push(f);
    return toldFact(f);
  });
  PLAYERS_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 설명 쪽 ───────────────────────── */

export { PLAYER_WORDS };

/**
 * 설명에 예로 드는 약: 30점 약(홍단)은 둘이서·셋이서, 20점 약(풍약)은 넷이서 값만 보인다. 인원을 묻는 퀴즈가 쓰는 사실(둘이서
 * 20점 약·넷이서 30점 약의 값)을 설명이 숫자로 보이면 설명을 기억해 개념 없이 풀리기 때문이다(`players-quiz-suite.ts`
 * `explainPairs`, 셋이서 값은 기본 규칙이라 세지 않는다)
 */
export const EXAMPLE_YAK: YakId = "hongdan";
export const EXAMPLE_YAK_PLAYERS: readonly PlayerCount[] = [2, 3];
export const EXAMPLE_SMALL: YakId = "pungyak";
export const EXAMPLE_SMALL_PLAYERS: PlayerCount = 4;

/** 첫 쪽: 손패·바닥·더미, 먹는 법, 카드 점수, 약, 판 점수(앞 전략 단원과 같은 문장) */
const rulesPage = () =>
  collect<Explain>((say) => {
    const yakSay = say as (f: YakFact) => string;
    return {
      kind: "explain",
      title: "카드 점수와 약",
      body: [PLACES, EAT, kindsText(yakSay), ...yaksText(yakSay), SCORE],
    };
  });

const dealPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "인원마다 달라지는 것",
    body: [
      "민화투는 둘이서도, 셋이서도, 넷이서도 쳐요. 이 사이트는 처음에 셋이서로 맞춰져 있고, 민화투 옵션 화면에서 인원을 바꿀 수 있어요.",
      `처음 나누는 장수가 인원마다 달라요. ${COUNTS.map((n) => `${topic(PLAYER_WORDS[n])} 손패 ${say(playersFact.deal(n, "hand"))}·바닥 ${obj(say(playersFact.deal(n, "floor")))} 나누고, 더미는 ${copula(say(playersFact.deck(n)))}.`).join(" ")}`,
      `내 차례마다 손패를 한 장씩 내니, 한 판에서 내 차례는 ${COUNTS.map((n) => `${PLAYER_WORDS[n]} ${say(playersFact.turns(n))}`).join(", ")} 와요.`,
      `**본**은 화투 카드 점수를 모두 더한 ${obj(say(playersFact.total()))} 인원으로 나눈 한 사람 몫이에요. ${COUNTS.map((n) => `${PLAYER_WORDS[n]} 본은 ${copula(say(playersFact.bon(n)))}.`).join(" ")} 판 점수를 셀 때 내 카드 점수에서 그 판 인원의 본을 빼요.`,
    ],
  }));

const worthPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "약 하나의 무게",
    body: [
      `약을 이루면 나머지 사람 한 사람마다 약 점수를 받아요. 곧 받는 점수는 약 점수에 나를 뺀 인원을 곱한 값이라, 같은 약이라도 인원이 많을수록 커요. 예를 들어 ${YAK_NAMES[EXAMPLE_YAK]} 약 점수는 ${copula(say(playersFact.yak(EXAMPLE_YAK)))}. ${EXAMPLE_YAK_PLAYERS.map((n) => (n === 2 ? `${topic(PLAYER_WORDS[n])} 상대 ${say(playersFact.payers(n))}에게서만 받아 ${copula(say(playersFact.worth(n, EXAMPLE_YAK)))}.` : `${topic(PLAYER_WORDS[n])} 나머지 ${say(playersFact.payers(n))}에게서 받아 합쳐 ${copula(say(playersFact.worth(n, EXAMPLE_YAK)))}.`)).join(" ")}`,
      `남이 약을 이루면 나는 그 사람에게 약 점수를 한 번만 내요. 내 약은 여러 사람에게서 받지만, 남의 약에는 인원과 상관없이 ${YAK_NAMES[EXAMPLE_YAK]} 하나에 ${copula(say(playersFact.yak(EXAMPLE_YAK)))}. 그래서 둘이서는 내 약 하나로 받는 점수와 남의 약 하나에 내는 점수가 같고, 셋이서·넷이서는 내 약 하나로 받는 점수가 더 커요.`,
      `광 한 장은 먹기만 하면 인원과 상관없이 카드 점수 ${obj(say(ruleFact.kindPoints("gwang")))} 얻어요. 둘이서는 ${YAK_NAMES[EXAMPLE_YAK]} 하나를 이뤄도 약으로 받는 점수가 ${ro(say(playersFact.worth(2, EXAMPLE_YAK)))}, 광 한 장으로 얻는 카드 점수와 차이가 작아요. ${topic(PLAYER_WORDS[EXAMPLE_SMALL_PLAYERS])} ${YAK_NAMES[EXAMPLE_YAK]}보다 약 점수가 작은 ${YAK_NAMES[EXAMPLE_SMALL]}(${say(playersFact.yak(EXAMPLE_SMALL))}) 하나만 이뤄도 나머지 ${say(playersFact.payers(EXAMPLE_SMALL_PLAYERS))}에게서 받아 합쳐 ${copula(say(playersFact.worth(EXAMPLE_SMALL_PLAYERS, EXAMPLE_SMALL)))}.`,
    ],
  }));

const judgePage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "인원에 따라 판단 바꾸기",
    body: [
      "같은 장면이라도 인원이 바뀌면 고를 카드가 바뀔 수 있어요. 둘이서는 내 약을 이뤄도 받는 점수가 셋이서의 반이라, 셋이서라면 내 약 카드를 먹을 장면에서도 둘이서는 광처럼 카드 점수가 큰 카드를 먹는 쪽이 나을 때가 있어요.",
      `이 사이트 컴퓨터끼리 둘이서 친 ${say(surveyFact("games"))}에서, 한 사람을 나로 보고 그 사람 차례가 된 장면 ${obj(say(surveyFact("scenes")))} 살펴봤어요. 손패의 카드마다 그 카드로 먹을 카드 점수에, 내 약에 가까워지는 값과 남의 약을 막는 값을 더해 어림했어요.`,
      `이 어림에서 내 약 값을 둘이서 값 대신 셋이서처럼 두 사람 몫으로 세면 고를 카드가 달라지는 장면이 ${copula(say(surveyFact("differs")))}. 그 가운데 두 어림 모두 고른 카드를 다음 카드보다 ${say(playersFact.margin())} 이상 높게 보고, 먹을 바닥 카드를 따로 고를 일이 없는 장면은 ${copula(say(surveyFact("splits")))}.`,
      `그 장면마다 두 카드를 저마다 내고 판 끝까지 여러 번 쳐 봤어요. 판 점수 평균이 ${say(ruleFact.minGap())} 넘게 높고, 그 차이가 섞기에 따라 흔들리는 크기의 ${say(ruleFact.seTimes())} 넘으면 뚜렷하게 낫다고 봤어요. 둘이서 값으로 고른 카드가 뚜렷하게 나은 장면이 ${say(surveyFact("knowing"))}, 셋이서처럼 고른 카드가 뚜렷하게 나은 장면이 ${say(surveyFact("naive"))}, 차이가 작은 장면이 ${copula(say(surveyFact("unclear")))}.`,
      "판 끝까지 쳐 볼 때는 다른 사람이 이 사이트의 보통 실력 컴퓨터 「중수」처럼 친다고 봤어요. 상대가 다르게 치면 결과가 달라질 수 있어요.",
      `넷이서는 내 약이 셋이서보다 무거워요. 넷이서 친 ${say(surveyFact("games4"))}의 내 차례 장면 ${say(surveyFact("scenes4"))} 가운데, 같은 어림으로 내 약 값을 셋이서처럼 세면 고를 카드가 달라지는 장면은 ${copula(say(surveyFact("differs4")))}. 그 가운데 두 어림 모두 ${say(playersFact.margin())} 이상 높게 보고 먹을 바닥 카드를 따로 고를 일이 없는 장면은 ${copula(say(surveyFact("splits4")))}. 그래서 넷이서는 판 끝까지 쳐 보며 견주지 못했어요.`,
    ],
  }));

/* ───────────────────────── 퀴즈 ───────────────────────── */

/** 약 문제에서 다른 한 사람의 이름(둘이서는 「상대」, 그 밖에는 내 다음 차례 「지우」) */
export const otherName = (players: PlayerCount) =>
  players === 2 ? "상대" : "지우";

/** 약 이름과 점수(「홍단(**30점**)」) */
const yakWithPoints = (yak: YakId, say: Say) =>
  `${YAK_NAMES[yak]}(${say(playersFact.yak(yak))})`;

function questionOf(q: PlayersQuiz, say: Say): string {
  const w = PLAYER_WORDS[q.players];
  switch (q.kind) {
    case "bon-base":
      return `${w} 치는 민화투에서 본은 몇 점일까요?`;
    case "bon-diff":
      return `셋이서 치다가 ${w} 치기로 했어요. 본은 몇 점 늘거나 줄까요?`;
    case "bon-who":
      return `판이 끝나고 나온 점수표에서 본이 ${copula(say(playersFact.bon(q.players)))}. 몇이서 친 판일까요?`;
    case "bon-total-who":
      return `판이 끝났어요. 약을 이룬 사람은 없고, 내 카드 점수는 ${say(playersFact.cards(q))}, 판 점수는 ${copula(say(playersFact.score(q)))}. 몇이서 친 판일까요?`;
    case "worth-who":
      return `나 혼자 ${obj(yakWithPoints(q.mine, say))} 이뤄 약으로 모두 ${obj(say(playersFact.worth(q.players, q.mine)))} 받았어요. 몇이서 친 판일까요?`;
    case "bon-total":
      return `${w} 친 판이 끝났어요. 약을 이룬 사람은 없고, 내 카드 점수는 ${copula(say(playersFact.cards(q)))}. 내 판 점수는 몇 점일까요?`;
    case "worth-get":
      return `${w} 친 판에서 나만 ${obj(`${YAK_NAMES[q.mine]}(${say(playersFact.yak(q.mine))})`)} 이뤘어요. 약으로 받는 점수는 모두 몇 점일까요?`;
    case "worth-net":
      return `${w} 친 판에서 나는 ${obj(`${YAK_NAMES[q.mine]}(${say(playersFact.yak(q.mine))})`)}, ${topic(otherName(q.players))} ${obj(`${YAK_NAMES[q.theirs]}(${say(playersFact.yak(q.theirs))})`)} 이뤘어요. 약을 주고받고 나면 내 판 점수에 약으로 더해지는 점수는 몇 점일까요?`;
  }
}

/** 내 약 점수를 내는 사람: 둘이서는 「상대 1명에게서」, 그 밖에는 「나머지 3명에게서 저마다」 */
const fromOthers = (players: PlayerCount, say: Say) =>
  players === 2
    ? `상대 ${say(playersFact.payers(players))}에게서`
    : `나머지 ${say(playersFact.payers(players))}에게서 저마다`;

function explainOf(q: PlayersQuiz, say: Say): string {
  const w = PLAYER_WORDS[q.players];
  if (q.kind === "bon-who")
    return `본은 ${obj(say(playersFact.total()))} 인원으로 나눈 몫이에요. ${topic(say(playersFact.bon(q.players)))} ${obj(say(playersFact.total()))} ${subj(say(playersFact.people(q.players)))} 나눈 몫이라 ${copula(w)}.`;
  if (q.kind === "bon-total-who")
    return `약이 없으면 판 점수는 카드 점수에서 본을 뺀 값이에요. 카드 점수 ${say(playersFact.cards(q))}에서 판 점수 ${obj(say(playersFact.score(q)))} 만들려면 빼야 하는 본은 ${copula(say(playersFact.bon(q.players)))}. ${topic(say(playersFact.bon(q.players)))} ${obj(say(playersFact.total()))} ${subj(say(playersFact.people(q.players)))} 나눈 몫이라 ${copula(w)}.`;
  if (q.kind === "worth-who")
    return `약을 이루면 나머지 사람마다 약 점수를 받아요. ${topic(say(playersFact.worth(q.players, q.mine)))} ${YAK_NAMES[q.mine]} 점수 ${obj(say(playersFact.yak(q.mine)))} 나머지 ${say(playersFact.payers(q.players))}에게서 받은 것이라 ${copula(w)}.`;
  const answer = say(playersFact.answer(q));
  switch (q.kind) {
    case "bon-base":
      return `${topic(w)} ${obj(say(playersFact.total()))} ${subj(say(playersFact.people(q.players)))} 나눠 본이 ${copula(answer)}.`;
    case "bon-diff":
      return `셋이서 본은 ${copula(say(playersFact.bon(3)))}. ${w} 본은 ${copula(say(playersFact.bon(q.players)))}. 셋이서 본과의 차이는 ${copula(answer)}.`;
    case "bon-total":
      return `${w} 본은 ${copula(say(playersFact.bon(q.players)))}. 카드 점수 ${say(playersFact.cards(q))}에서 본을 빼면 판 점수는 ${copula(answer)}.`;
    case "worth-get":
      return `${topic(w)} ${fromOthers(q.players, say)} ${YAK_NAMES[q.mine]} 점수 ${obj(say(playersFact.yak(q.mine)))} 받아 모두 ${copula(answer)}.`;
    case "worth-net":
      return `${topic(w)} ${fromOthers(q.players, say)} ${YAK_NAMES[q.mine]} 점수 ${obj(say(playersFact.yak(q.mine)))} 받고, ${otherName(q.players)}의 ${YAK_NAMES[q.theirs]} 점수 ${say(playersFact.yak(q.theirs))}만큼은 내가 내요. 그래서 ${copula(answer)}.`;
  }
}

function playersQuiz({ quiz: q, options }: PlacedQuiz): Quiz {
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    // 보기 차례는 문제 고르기(players-quiz-suite.ts)가 공용 정답 자리 셈으로 정했다. 화면은 그대로 보인다(「나누기와 뒤집기」와 같다)
    ordered: false,
    placed: "문제",
    question: questionOf(q, say),
    options: [...options],
    answer: options.indexOf(answerText(q)),
    explain: explainOf(q, say),
  }));
  PLAYERS_STEP_QUIZ.set(made, q);
  return made;
}

/**
 * 문제(고르기 도구 `leastFaultQuizzes`가 고른 차례, `pickQuizzes`는 조합을 내지 못한다. bench가 같은 도구로 다시 골라 견준다).
 * 본 문제와 약 문제가 번갈아 온다.
 * 판 점수 문제의 `game`은 컴퓨터 중수끼리 친 판의 씨앗이고 `cards`는 그 판 끝의 내 카드 점수다(시험이 다시 둬 본다)
 */
export const PLAYERS_QUIZZES: readonly PlacedQuiz[] = [
  {
    quiz: { kind: "bon-base", players: 4 },
    options: ["240점", "80점", "60점"],
  },
  {
    quiz: { kind: "worth-net", players: 4, mine: "choyak", theirs: "pungyak" },
    options: ["+40점", "+60점", "+20점", "0점"],
  },
  {
    quiz: { kind: "bon-diff", players: 4 },
    options: ["0점", "−20점", "−40점"],
  },
  {
    quiz: { kind: "worth-net", players: 4, mine: "choyak", theirs: "hongdan" },
    options: ["+60점", "−10점", "+10점", "−30점", "+50점", "+30점"],
  },
  {
    quiz: { kind: "bon-total", players: 2, game: 1_800_129, cards: 95 },
    options: ["+95점", "−25점", "+15점", "−145점"],
  },
  {
    quiz: { kind: "worth-who", players: 2, mine: "choyak" },
    options: ["둘이서", "어느 인원도 아니에요", "인원과 상관없어요"],
  },
  {
    quiz: { kind: "bon-total", players: 4, game: 1_900_019, cards: 50 },
    options: ["+50점", "−30점", "−190점", "−10점"],
  },
  {
    quiz: { kind: "worth-who", players: 4, mine: "hongdan" },
    options: ["어느 인원도 아니에요", "셋이서", "넷이서"],
  },
];

/* ───────────────────────── 미션 ───────────────────────── */

/** 미션 장면을 만드는 씨앗(그 인원으로 처음 나눈 판) */
export const MISSION_SEEDS: Record<2 | 4, number> = { 2: 11, 4: 12 };

/** 미션 장면: 고정 씨앗으로 그 인원이 처음 나눈 손패·바닥·더미. 선부터 자리 차례로 옮겨 내가 선이다(손패 줄 수가 판 인원이다) */
export function missionDeal(players: 2 | 4): MinhwatuBoardScene {
  const s = createMatch(rulesFor(players), MISSION_SEEDS[players]).state;
  const hands = Array.from({ length: players }, (_, i) => [
    ...(s.hands[(s.dealer + i) % players] ?? []),
  ]);
  return { hands, floor: [...s.floor], deck: [...s.deck] };
}

const mission = (players: 2 | 4): MinhwatuLesson["steps"][number] => ({
  kind: "mission",
  title: `${PLAYER_WORDS[players]} 한 판`,
  objective: `가장 쉬운 단계인 입문 컴퓨터 ${players === 2 ? "하나와" : "셋과"} ${PLAYER_WORDS[players]} **한 판을 끝까지** 해 보세요.`,
  hint:
    players === 2
      ? "둘이서는 내 약을 이뤄도 상대 한 사람에게서만 받아요."
      : "넷이서는 내 약을 이루면 세 사람에게서 받아요.",
  scenario: missionDeal(players),
  check: ({ events }) =>
    events.some((e) => e.type === "roundEnded") ? "success" : null,
  success: `${PLAYER_WORDS[players]} 한 판을 끝냈어요! 판 끝 점수표에서 본과 약 점수를 확인해 보세요.`,
  fail: "",
});

/* ───────────────────────── 단원 ───────────────────────── */

export { PLAYERS_LESSON_ID };

/** 그 문제들로 만든 단원(고르기 도구가 화면 정답 자리를 보려고 부른다) */
export function playersLessonWith(
  quizzes: readonly PlacedQuiz[],
): MinhwatuLesson {
  return {
    id: PLAYERS_LESSON_ID,
    title: "인원에 따라",
    summary: "둘이서·넷이서 본과 약의 무게를 알고 판단을 바꾼다",
    steps: [
      rulesPage(),
      dealPage(),
      worthPage(),
      judgePage(),
      ...quizzes.map(playersQuiz),
      mission(2),
      mission(4),
    ],
  };
}

/** 「인원에 따라」 단원(처음 쓸 때 한 번 만든다) */
let made: MinhwatuLesson | null = null;
export function playersLessonOnce(): MinhwatuLesson {
  made ??= playersLessonWith(PLAYERS_QUIZZES);
  return made;
}
