/*
 * 민화투 「인원에 따라」(docs/60-curriculum-minhwatu.md 4절, M12) 퀴즈의 정답·보기·글 속 숫자.
 *
 * - 개념 둘: **본**(240 ÷ 인원, 엔진 `baseScore`)과 **내 약 하나의 값**(약 점수 × (인원 − 1), 엔진 `scoreRound`의 약 주고받기).
 *   문제 하나는 규칙 하나만 쓴다: 본 문제에는 약이 없고, 약 문제에는 본이 들지 않는다.
 * - 물음 꼴 둘: 점수를 묻는 꼴(본, 판 점수, 약으로 받는·주고받는 점수)과, 엔진이 센 점수를 보이고 몇이서 친 판인지 묻는 꼴.
 * - 정답은 엔진으로 센다. 판 점수 문제의 내 카드 점수는 컴퓨터 중수끼리 둔 판(고정 씨앗)의 끝에서 읽은 값이고, 시험이 그 판을
 *   다시 둬 본다.
 * - 오답은 이름 붙은 틀린 셈(`PLAYERS_WRONG_CALCS`)이 문제의 바탕 값(인원, 카드 점수, 약 점수, 보인 점수)만으로 낸 답뿐이다. 틀린
 *   셈은 정답을 보지 않는다. 틀린 셈의 답이 정답과 같으면 그 문제에서는 그 셈이 틀리지 않은 것이라 보기에 따로 두지 않는다.
 *   보기는 모두 차례 없는 보기다. 이 파일은 원래 차례(점수는 작은 값부터, 인원은 `WHO_ORDER`)만 정하고, 화면 차례는 고르기 도구가
 *   공용 정답 자리 셈(`answerSlots`)으로 정해 단원 글에 남긴다(`PlacedQuiz`).
 */
import {
  baseScore,
  type MinhwatuRules,
  type PlayerCount,
  STANDARD_RULES,
  scoreRound,
  TOTAL_POINTS,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
  yakList,
} from "@game/minhwatu-engine";

import { firstNumberIn } from "@/tutorial/option-shortcuts";

import { signed } from "./settle-quiz";

/** 인원을 바꾼 기본 규칙(한 판) */
export const rulesFor = (players: PlayerCount): MinhwatuRules => ({
  ...STANDARD_RULES,
  players,
  rounds: 1,
});

/** 기본 규칙의 약 점수(엔진 `yakList`) */
export const yakPoints = (yak: YakId): number => {
  const y = yakList(STANDARD_RULES).find((x) => x.id === yak);
  if (!y) throw new Error(`기본 규칙에 없는 약: ${yak}`);
  return y.value;
};

/** 나 혼자 그 약 하나를 이뤘을 때 받는 점수(엔진 `scoreRound`의 약 주고받기) */
export function worthOf(players: PlayerCount, yak: YakId): number {
  const piles: string[][] = Array.from({ length: players }, () => []);
  piles[0] = [...YAK_CARDS[yak]];
  return scoreRound(piles, rulesFor(players))[0]?.yakNet ?? 0;
}

/* ───────────────────────── 개념과 문제 ───────────────────────── */

/**
 * 문제가 가르치는 개념과, 모르면 하는 셈
 * - bon: 본은 240점을 인원으로 나눈 몫이다(모르면: 인원과 상관없이 셋이서 본으로 센다)
 * - worth: 내 약 하나를 이루면 나머지 사람마다 약 점수를 받는다, 곧 약 점수 × (인원 − 1)(모르면: 인원과 상관없이 셋이서처럼
 *   두 사람에게서 받는다고 센다)
 */
export type PlayersQuizConcept = "bon" | "worth";
export const PLAYERS_QUIZ_CONCEPTS: readonly PlayersQuizConcept[] = [
  "bon",
  "worth",
];

/** 셋이서(사이트 기본) 인원: 개념을 모르는 셈이 쓰는 인원 */
export const BASE_PLAYERS: PlayerCount = STANDARD_RULES.players;
export const COUNTS: readonly PlayerCount[] = [2, 3, 4];

/**
 * 문제
 * - bon-base: 그 인원의 본
 * - bon-diff: 셋이서 치다가 그 인원으로 바꾸면 본이 몇 점 달라지는지(그 인원의 본 − 셋이서 본)
 * - bon-total: 약이 없는 판이 끝났을 때 내 카드 점수(`cards`)로 판 점수(`game`은 그 판의 씨앗)
 * - bon-who: 판 끝 점수표의 본(그 인원의 본)을 보고 몇이서 친 판인지
 * - bon-total-who: 약이 없는 판 끝의 내 카드 점수와 판 점수(그 인원의 본을 뺀 값)를 보고 몇이서 친 판인지
 * - worth-get: 나 혼자 약 하나(`mine`)를 이뤘을 때 약으로 받는 점수
 * - worth-net: 나는 `mine`을, 다른 한 사람은 `theirs`를 이뤘을 때 약을 주고받아 내 판 점수에 더해지는 점수
 * - worth-who: 나 혼자 약 하나를 이뤄 받은 점수(그 인원의 값)를 보고 몇이서 친 판인지
 */
export type PlayersQuiz =
  | { kind: "bon-base"; players: PlayerCount }
  | { kind: "bon-diff"; players: PlayerCount }
  | { kind: "bon-total"; players: PlayerCount; game: number; cards: number }
  | { kind: "bon-who"; players: PlayerCount }
  | {
      kind: "bon-total-who";
      players: PlayerCount;
      game: number;
      cards: number;
    }
  | { kind: "worth-get"; players: PlayerCount; mine: YakId }
  | { kind: "worth-net"; players: PlayerCount; mine: YakId; theirs: YakId }
  | { kind: "worth-who"; players: PlayerCount; mine: YakId };

export const conceptOf = (q: PlayersQuiz): PlayersQuizConcept =>
  q.kind.startsWith("bon") ? "bon" : "worth";

/** 몇이서 친 판인지 묻는 꼴인가(보기가 인원 글이다) */
export const asksWho = (q: PlayersQuiz) => q.kind.endsWith("-who");

/** 인원 보기 글(원래 차례) */
export const PLAYER_WORDS: Record<PlayerCount, string> = {
  2: "둘이서",
  3: "셋이서",
  4: "넷이서",
};
export const NO_COUNT = "어느 인원도 아니에요";
export const ANY_COUNT = "인원과 상관없어요";
export const WHO_ORDER: readonly string[] = [
  PLAYER_WORDS[2],
  PLAYER_WORDS[3],
  PLAYER_WORDS[4],
  NO_COUNT,
  ANY_COUNT,
];

/** 몇이서 친 판인지 묻는 꼴에서 보인 점수(정답 인원으로 엔진이 센 값) */
export function shownOf(q: PlayersQuiz): number {
  if (q.kind === "bon-who") return baseScore(q.players);
  if (q.kind === "bon-total-who") return q.cards - baseScore(q.players);
  if (q.kind === "worth-who") return worthOf(q.players, q.mine);
  throw new Error("보인 점수가 없는 문제");
}

/** 인원마다 값을 내는 셈으로, 보인 점수가 나오는 인원 글(없으면 「어느 인원도」, 모두면 「인원과 상관없어요」) */
function whoBy(shown: number, valueAt: (n: PlayerCount) => number): string {
  const hits = COUNTS.filter((n) => valueAt(n) === shown);
  if (hits.length === 0) return NO_COUNT;
  if (hits.length === COUNTS.length) return ANY_COUNT;
  if (hits.length > 1) throw new Error("두 인원이 같은 값을 낸다");
  return PLAYER_WORDS[hits[0] as PlayerCount];
}

/** 점수 꼴 정답: 엔진으로 센 값 */
export function answerValue(q: PlayersQuiz): number {
  switch (q.kind) {
    case "bon-base":
      return baseScore(q.players);
    case "bon-diff":
      return baseScore(q.players) - baseScore(BASE_PLAYERS);
    case "bon-total":
      return q.cards - baseScore(q.players);
    case "worth-get":
    case "worth-net": {
      const piles: string[][] = Array.from({ length: q.players }, () => []);
      piles[0] = [...YAK_CARDS[q.mine]];
      if (q.kind === "worth-net") piles[1] = [...YAK_CARDS[q.theirs]];
      return scoreRound(piles, rulesFor(q.players))[0]?.yakNet ?? 0;
    }
    default:
      throw new Error("점수를 묻지 않는 문제");
  }
}

/** 점수 글 꼴: 본·받는 점수는 「80점」, 판 점수·주고받은·달라지는 점수는 빼기표를 붙인 「+15점」·「−10점」(결과 표와 같다) */
export const quizText = (q: PlayersQuiz, n: number) =>
  q.kind === "bon-base" || q.kind === "worth-get" ? `${n}점` : signed(n);

/** 정답 글: 점수 꼴은 엔진 값, 인원 꼴은 문제의 인원(보인 점수를 엔진이 그 인원으로 셌다) */
export const answerText = (q: PlayersQuiz) =>
  asksWho(q) ? PLAYER_WORDS[q.players] : quizText(q, answerValue(q));

/**
 * 이름 붙은 틀린 셈. 보기의 오답은 이 셈들이 낸 글뿐이다. 셈마다 그 문제의 바탕 값(인원, 카드 점수, 약 점수, 보인 점수)만
 * 쓰고, 그 셈이 맞지 않는 꼴의 문제면 null
 */
export interface PlayersWrongCalc {
  id: string;
  name: string;
  /** 그 개념만 모르는 셈 */
  concept?: PlayersQuizConcept;
  text: (q: PlayersQuiz) => string | null;
}

/** 본 꼴 문제에서 인원 n명의 본을 `bonOf(n)`으로 셌을 때의 답 */
function withBon(
  q: PlayersQuiz,
  bonOf: (n: PlayerCount) => number,
): string | null {
  switch (q.kind) {
    case "bon-base":
      return quizText(q, bonOf(q.players));
    case "bon-diff":
      return quizText(q, bonOf(q.players) - bonOf(BASE_PLAYERS));
    case "bon-total":
      return quizText(q, q.cards - bonOf(q.players));
    case "bon-who":
      return whoBy(shownOf(q), bonOf);
    case "bon-total-who":
      return whoBy(shownOf(q), (n) => q.cards - bonOf(n));
    default:
      return null;
  }
}

/** 약 꼴 문제에서 내 약 하나를 `payers(n)`명에게서 받고 남의 약 하나에 `paid(n)`명 몫을 낸다고 셌을 때의 답 */
function withYak(
  q: PlayersQuiz,
  payers: (n: PlayerCount) => number,
  paid: (n: PlayerCount) => number = () => 1,
): string | null {
  switch (q.kind) {
    case "worth-get":
      return quizText(q, yakPoints(q.mine) * payers(q.players));
    case "worth-net":
      return quizText(
        q,
        yakPoints(q.mine) * payers(q.players) -
          yakPoints(q.theirs) * paid(q.players),
      );
    case "worth-who":
      return whoBy(shownOf(q), (n) => yakPoints(q.mine) * payers(n));
    default:
      return null;
  }
}

export const PLAYERS_WRONG_CALCS: readonly PlayersWrongCalc[] = [
  {
    id: "bon-three",
    name: "본을 인원과 상관없이 셋이서 본으로 셈",
    concept: "bon",
    text: (q) => withBon(q, () => baseScore(BASE_PLAYERS)),
  },
  {
    id: "bon-others",
    name: "240점을 나머지 사람 수(인원 − 1)로 나눔",
    text: (q) => withBon(q, (n) => TOTAL_POINTS / (n - 1)),
  },
  {
    id: "bon-whole",
    name: "240점을 나누지 않고 본으로 셈",
    text: (q) => withBon(q, () => TOTAL_POINTS),
  },
  {
    id: "bon-none",
    name: "판 점수에서 본을 빼지 않음",
    text: (q) => (q.kind === "bon-total" ? quizText(q, q.cards) : null),
  },
  {
    id: "worth-three",
    name: "내 약을 인원과 상관없이 셋이서처럼 두 사람에게서 받음",
    concept: "worth",
    text: (q) => withYak(q, () => BASE_PLAYERS - 1),
  },
  {
    id: "worth-all",
    name: "내 약을 나까지 인원 모두에게서 받음",
    text: (q) => withYak(q, (n) => n),
  },
  {
    id: "worth-one",
    name: "내 약을 한 사람에게서만 받음",
    text: (q) => withYak(q, () => 1),
  },
  {
    id: "pay-like-mine",
    name: "남의 약도 내 약처럼 나머지 사람 수만큼 냄",
    text: (q) =>
      q.kind === "worth-net"
        ? withYak(
            q,
            (n) => n - 1,
            (n) => n - 1,
          )
        : null,
  },
  {
    id: "pay-none",
    name: "남의 약에 내는 점수를 빼지 않음",
    text: (q) =>
      q.kind === "worth-net"
        ? withYak(
            q,
            (n) => n - 1,
            () => 0,
          )
        : null,
  },
];

/** 그 개념 하나만 모르는 셈의 답(그 개념이 아닌 문제면 정답) */
export function textWithout(
  q: PlayersQuiz,
  concept: PlayersQuizConcept,
): string {
  if (conceptOf(q) !== concept) return answerText(q);
  const calc = PLAYERS_WRONG_CALCS.find((w) => w.concept === concept);
  const t = calc?.text(q);
  if (t === null || t === undefined)
    throw new Error(`모르는 셈이 없는 개념: ${concept}`);
  return t;
}

/** 단원에 두는 문제 하나: 문제와 화면 차례의 보기(고르기 도구가 공용 정답 자리 셈으로 정했다) */
export interface PlacedQuiz {
  quiz: PlayersQuiz;
  options: string[];
}

export interface PlayersOption {
  text: string;
  /** 이 글을 낸 셈(정답이면 「정답」) */
  calcs: string[];
}

/** 점수 글의 값(「+15점」·「−10점」·「80점」) */
export const valueOfText = (text: string) =>
  Number(text.replace("−", "-").replace(/[+,점]/g, ""));

/** 보기: 정답과 틀린 셈이 낸 글. 같은 글은 하나로 합치고, 점수 꼴은 작은 값부터, 인원 꼴은 `WHO_ORDER` 차례 */
export function quizOptionsOf(q: PlayersQuiz): PlayersOption[] {
  const out = new Map<string, PlayersOption>();
  const add = (text: string, calc: string) => {
    const o = out.get(text);
    if (o) o.calcs.push(calc);
    else out.set(text, { text, calcs: [calc] });
  };
  add(answerText(q), "정답");
  for (const w of PLAYERS_WRONG_CALCS) {
    const t = w.text(q);
    if (t !== null) add(t, w.id);
  }
  const all = [...out.values()];
  return asksWho(q)
    ? all.sort((a, b) => WHO_ORDER.indexOf(a.text) - WHO_ORDER.indexOf(b.text))
    : all.sort((a, b) => valueOfText(a.text) - valueOfText(b.text));
}

/**
 * 물음 글에 나오는 점수(부호 없는 크기). 「문제 글의 수를 그대로 쓴 보기 빼기」 지름길이 쓴다. 시험이 물음 글의 숫자와 같은지 본다
 */
export function questionNumbers(q: PlayersQuiz): number[] {
  switch (q.kind) {
    case "bon-base":
    case "bon-diff":
      return [];
    case "bon-total":
      return [q.cards];
    case "bon-who":
      return [shownOf(q)];
    case "bon-total-who":
      return [q.cards, Math.abs(shownOf(q))];
    case "worth-get":
      return [yakPoints(q.mine)];
    case "worth-net":
      return [yakPoints(q.mine), yakPoints(q.theirs)];
    case "worth-who":
      return [yakPoints(q.mine), shownOf(q)];
  }
}

/** 보기 글의 점수 크기(점수 글이 아니면 null, 공용 지름길 셈과 같은 셈으로 읽는다) */
export const optionNumber = (text: string): number | null => {
  const n = firstNumberIn(text);
  // 물음 글의 점수(`questionNumbers`)는 부호 없는 크기라, 보기도 크기로 견준다(「−10점」 보기와 물음의 10이 같은 수)
  return n === null ? null : Math.abs(n);
};

/** 그 글과 같은 보기 자리 모두 */
export const fitting = (options: readonly string[], text: string) =>
  options.flatMap((o, i) => (o === text ? [i] : []));

/* ───────────────────────── 글 속 숫자 ───────────────────────── */

/**
 * 글 속 숫자
 * - hand·floor·deck: 그 인원의 처음 손패·바닥·더미 장수(엔진 `DEAL_SIZES`) · turns: 판에서 내 차례 수(손패 장수와 같다)
 * - total: 48장 카드 점수 합(엔진 `TOTAL_POINTS`) · bon: 그 인원의 본(엔진 `baseScore`)
 * - yak: 약 점수(엔진 `yakList`) · people: 인원 · payers: 내 약을 내는 사람 수(인원 − 1) · worth: 내 약 하나의 값(엔진 `scoreRound`)
 * - cards: 판 점수 문제의 내 카드 점수 · score: 인원을 묻는 판 점수 문제가 보이는 판 점수 · answer: 점수 꼴 정답 보기 글
 */
export type PlayersFact =
  | {
      kind: "hand" | "floor" | "deck" | "turns" | "bon" | "people" | "payers";
      players: PlayerCount;
      shown: string;
    }
  | { kind: "total" | "margin"; shown: string }
  | { kind: "yak"; yak: YakId; shown: string }
  | { kind: "worth"; players: PlayerCount; yak: YakId; shown: string }
  | { kind: "cards" | "score"; quiz: PlayersQuiz; shown: string }
  | { kind: "answer"; quiz: PlayersQuiz; shown: string };

export { YAK_NAMES };
