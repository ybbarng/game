// 시험 도우미(단위 시험·bench에서만 불러 쓴다): 민화투 「인원에 따라」 퀴즈 후보 모음과 고르기(docs/60-curriculum-minhwatu.md M12).
//
// - 후보 모음(`quizBank`): 본 문제(둘이서·넷이서의 본, 셋이서에서 바꾸면 달라지는 본, 약 없이 끝난 판의 판 점수, 점수표의 본이나
//   약 없이 끝난 판의 카드 점수·판 점수를 보고 몇이서 친 판인지)와 약 문제(넷이서 혼자 이룬 약, 둘이서·넷이서 두 사람이 저마다
//   이룬 약, 혼자 이룬 약으로 받은 점수를 보고 몇이서 친 판인지). 판 점수 문제의 내 카드 점수는 컴퓨터 중수끼리 둔 판(고정
//   씨앗)에서 아무도 약을 이루지 못한 판의 끝에서 읽는다. 약 문제의 약 짝은 카드가 겹치지 않는 짝 모두다.
// - 보기가 둘뿐인 후보(틀린 셈이 거의 모두 정답과 같은 답이 되는 꼴, 둘이서 혼자 이룬 약 등)는 찍어도 반을 맞혀 뺀다. 약 이름만
//   다르고 인원·보기·물음 글의 점수가 같은 후보는 첫 것만 둔다. 답이 셋이서인 인원 묻기는 기본 판 규칙만으로 풀려 뺀다(`bankAllows`).
// - 설명 쪽(같은 단원)을 기억해 풀리는 문제(`explainPairs`: 셈하는 바탕인 내 약 하나의 값을 설명이 숫자로 보였거나, 인원 묻기의
//   물음 글 점수가 설명에서 같은 인원과 함께 보인 점수와 같은 것)는 고르기 전에 후보에서 뺀다(`sizedPairs`). 본은 외울 규칙이라
//   설명이 알려도 세지 않는다(HQ 결정 2026-12-13).
// - 고르기(`pickQuizzes`): 문제 수 차례(`PER_CONCEPT_STEPS`)마다 개념 묶음의 모든 조합을 보고(개념마다 인원이 둘 이상 섞인 것만),
//   화면 자리와 상관없는 지름길 검사(보기 글·수·글자 수로 빼고 고르기, 정답 글 쏠림)를 지나고 앞 문제의 풀이·해설을 기억해 풀리는
//   짝이 없는(`mirroredPairs`) 조합끼리 짝지어 본·약을 번갈아 놓는다(짝지은 묶음에서도 `mirroredPairs`를 본다). 그다음 시도마다
//   정답 화면 자리를 공용 셈(`answerSlots`, 씨앗 `minhwatu/players#<시도>`)으로 정하고 나머지 보기를 섞어(「나누기와 뒤집기」와
//   같은 방식, 단원 글은 `placed`로 이 차례를 그대로 보인다), 단원 묶음과 개념 묶음의 모든 지름길(화면 자리 포함)과 단원 화면 정답
//   자리 검사(`lessonSlotGroups`)를 지나는 첫 짝을 고른다. 후보 차례·조합 차례·씨앗이 정해져 있어 결정적이다.
// - 지금 후보로는 어느 문제 수에서도 그런 짝이 없어(`pickQuizzes`가 null), 넷·넷에서 화면 정답 자리 지름길이 가장 적게 걸린
//   배치(`leastFaultQuizzes`)를 단원에 쓰고 걸린 지름길을 이름 붙은 예외(`PLAYERS_SLOT_EXCEPTION`)로 둔다.

import { createRng } from "@game/core/rng";
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import {
  baseScore,
  createMatch,
  type MinhwatuState,
  type PlayerCount,
  pendingSeats,
  step,
  viewOf,
  YAK_CARDS,
  type YakId,
} from "@game/minhwatu-engine";

import {
  answerSlots,
  groupFaultsOf,
  type LessonLike,
  lessonSlotGroups,
  orderFlagFaults,
  shuffledOrder,
} from "@/tutorial/answer-slots";
import {
  answerSpreadFaults,
  optionShortcutHits,
  optionShortcutOk,
} from "@/tutorial/option-shortcuts";

import { minhwatuLessons } from "../tutorial";
import { explainFactsOf, type Fact as LessonFact } from "./players-lessons";
import {
  answerText,
  answerValue,
  asksWho,
  BASE_PLAYERS,
  COUNTS,
  conceptOf,
  optionNumber,
  PLAYERS_QUIZ_CONCEPTS,
  type PlacedQuiz,
  type PlayersQuiz,
  type PlayersQuizConcept,
  questionNumbers,
  quizOptionsOf,
  rulesFor,
  shownOf,
  worthOf,
  yakPoints,
} from "./players-quiz";

/** 고정 씨앗으로 중수끼리 판 하나를 끝까지 둔 끝 상태 */
export function playedEnd(players: PlayerCount, seed: number): MinhwatuState {
  let s = createMatch(rulesFor(players), seed).state;
  const rng = createRng(seed + 1);
  for (let guard = 0; guard < 400 && s.result === null; guard++) {
    const seat = pendingSeats(s)[0];
    if (seat === undefined) break;
    const r = step(
      s,
      seat,
      minhwatuIntermediateBot.decide(viewOf(s, seat), rng),
    );
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  if (!s.result) throw new Error("판이 끝나지 않았다");
  return s;
}

/**
 * 판 점수 문제를 찾는 판: 인원마다 첫 씨앗과 문제 수. 둘이서·넷이서는 후보를 넓히려고 여섯 판을 본다(2026-12-13, 앞 문제를
 * 기억해 풀리는 짝을 막은 뒤 조합이 모자라 넓힘). 판마다 물음 글의 카드 점수·판 점수가 달라 판 점수를 묻는 꼴과 몇이서 친
 * 판인지 묻는 꼴 모두 판마다 남는다(넷이서 몇이서는 이름 붙은 틀린 셈이 모두 「어느 인원도 아니에요」로 모여 보기가 둘뿐이라
 * 남지 않고, 셋이서 몇이서는 `bankAllows`가 뺀다)
 */
export const BON_GAMES: readonly {
  players: PlayerCount;
  seedStart: number;
  count: number;
}[] = [
  { players: 2, seedStart: 1_800_000, count: 6 },
  { players: 3, seedStart: 1_850_000, count: 3 },
  { players: 4, seedStart: 1_900_000, count: 6 },
];

/**
 * 아무도 약을 이루지 못한 판을 씨앗 차례로 `count`개(내 카드 점수가 앞에서 고른 판과 같으면 건너뛴다). 판마다 판 점수를 묻는
 * 꼴과 몇이서 친 판인지 묻는 꼴 둘을 낸다
 */
export function bonTotals(
  players: PlayerCount,
  seedStart: number,
  count: number,
): PlayersQuiz[] {
  const games: { game: number; cards: number }[] = [];
  for (let seed = seedStart; games.length < count; seed++) {
    if (seed > seedStart + 1_000) throw new Error("약 없는 판을 찾지 못했다");
    const end = playedEnd(players, seed);
    const scores = end.result?.scores ?? [];
    if (scores.some((x) => x.yaks.length > 0)) continue;
    const cards = scores[0]?.cards ?? 0;
    if (games.some((g) => g.cards === cards)) continue;
    games.push({ game: seed, cards });
  }
  return (["bon-total", "bon-total-who"] as const).flatMap((kind) =>
    games.map((g) => ({ kind, players, ...g })),
  );
}

/** 약 문제에 쓰는 약(기본 규칙의 약 여섯) */
const YAKS: readonly YakId[] = [
  "choyak",
  "pungyak",
  "biyak",
  "hongdan",
  "cheongdan",
  "chodan",
];
const disjoint = (a: YakId, b: YakId) =>
  !YAK_CARDS[a].some((id) => YAK_CARDS[b].includes(id));

/**
 * 후보로 둘 수 있는 꼴인가. 답이 셋이서인 인원 묻기(본·판 점수·약으로 몇이서)는 기본 판(셋이서) 규칙만으로 풀려 이 단원 개념이
 * 필요 없어 뺀다(HQ 결정 2026-12-13). 둘이서·넷이서를 묻는 것만 둔다
 */
export const bankAllows = (q: PlayersQuiz) =>
  !(asksWho(q) && q.players === BASE_PLAYERS);

/** 후보 모음(차례: 본 문제, 약 문제). 보기가 셋 이상인 것만 */
export function quizBank(): PlayersQuiz[] {
  const bon: PlayersQuiz[] = [
    ...COUNTS.map((players) => ({ kind: "bon-base", players }) as const),
    ...COUNTS.map((players) => ({ kind: "bon-diff", players }) as const),
    ...BON_GAMES.flatMap((g) => bonTotals(g.players, g.seedStart, g.count)),
    ...COUNTS.map((players) => ({ kind: "bon-who", players }) as const),
  ];
  const worth: PlayersQuiz[] = [
    ...COUNTS.flatMap((players) =>
      YAKS.map((mine) => ({ kind: "worth-get", players, mine }) as const),
    ),
    ...COUNTS.flatMap((players) =>
      YAKS.flatMap((mine) =>
        YAKS.filter((theirs) => theirs !== mine && disjoint(mine, theirs)).map(
          (theirs) => ({ kind: "worth-net", players, mine, theirs }) as const,
        ),
      ),
    ),
    ...COUNTS.flatMap((players) =>
      YAKS.map((mine) => ({ kind: "worth-who", players, mine }) as const),
    ),
  ];
  // 셋이서 점수 꼴 문제는 그 개념을 모르는 셈(셋이서 값)이 정답과 같아 개념 짝을 지킬 수 없으니 그 셈이 정답과 같은 문제를 뺀다.
  // 약 이름만 다르고 인원·보기·물음 글의 점수가 같은 문제는 첫 것만 둔다(약 차례는 `YAKS`). 물음 글의 점수가 다르면(넷이서 초약
  // 60점·홍단 90점으로 몇이서) 기억해 풀리는 짝이 달라 따로 둔다(2026-12-13 후보 넓힘)
  const seen = new Set<string>();
  return [...bon, ...worth].filter((q) => {
    if (!bankAllows(q)) return false;
    const options = quizOptionsOf(q);
    if (options.length < 3) return false;
    const own = options.find((o) => o.calcs.includes("정답"));
    if (own?.calcs.some((c) => c === `${conceptOf(q)}-three`)) return false;
    const key = `${q.kind} ${q.players} ${questionNumbers(q).join("/")} ${options.map((o) => o.text).join(",")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** 퀴즈 하나의 보기와 정답 자리(화면 차례를 정하기 전의 원래 차례), 물음 글에 나온 점수 */
export function optionsShown(q: PlayersQuiz): Shown {
  const options = quizOptionsOf(q).map((o) => o.text);
  return {
    options,
    answer: options.indexOf(answerText(q)),
    asked: questionNumbers(q),
  };
}

export type Shown = {
  options: readonly string[];
  answer: number;
  /** 물음 글에 나온 점수(「문제 글의 수를 그대로 쓴 보기 빼기」가 쓴다) */
  asked: readonly number[];
};

/** 화면 자리를 보는 지름길 이름(화면 차례를 정하기 전에는 세지 않는다) */
const byPosition = (name: string) => /(^|→ )(pos |화면 )/.test(name);

/** 「문제 글의 수를 그대로 쓴 보기 빼기」 지름길 이름 머리 */
export const ASKED_PREFIX = "문제 글의 수를 그대로 쓴 보기 빼기";

/**
 * 「문제 글의 수를 그대로 쓴 보기 빼기」를 한 뒤의 문제: 물음 글에 나온 점수와 크기가 같은 보기를 화면 차례를 지킨 채 뺀다.
 * 정답이 빠지면 그 문제는 어느 지름길도 맞히지 못한다(정답 자리 -1)
 */
export function withoutAsked(p: Shown): Shown {
  const options = p.options.filter((o) => {
    const n = optionNumber(o);
    return n === null || !p.asked.includes(n);
  });
  const answer = p.options[p.answer] as string;
  return { options, answer: options.indexOf(answer), asked: p.asked };
}

/**
 * 묶음 하나의 지름길 검사(「나누기와 뒤집기」 단원과 같은 셈): 보기 글·수(가장 작은·큰, k번째)·화면 자리·글자 수로 빼고 고르기,
 * 정답 자리·정답 글 쏠림과 차례가 모두 3분의 2에 못 미친다(여럿이면 기대값). 이 단원은 물음 글에 점수가 나와, 그 수를 그대로 쓴
 * 보기를 먼저 빼고 위 지름길을 쓰는 풀이(`ASKED_PREFIX`)도 본다. 보기는 모두 차례 없는 보기다. `positions`가 false면 화면 자리를
 * 보는 지름길과 정답 자리 쏠림은 빼고 본다(화면 차례를 정하기 전)
 */
export function groupShortcutFaults(
  problems: readonly Shown[],
  positions = true,
): string[] {
  const out: string[] = [];
  const hitsOf = (ps: readonly Shown[], prefix: string) => {
    for (const [name, hits] of optionShortcutHits(ps))
      if (!positions && byPosition(name)) continue;
      else if (!optionShortcutOk(hits, problems.length))
        out.push(`${prefix}${name} ${hits.toFixed(2)}/${problems.length}`);
  };
  hitsOf(problems, "");
  const reduced = problems.map(withoutAsked);
  if (
    reduced.some(
      (r, i) => r.options.length < (problems[i]?.options.length ?? 0),
    )
  )
    // 정답이 빠진 문제는 맞힐 수 없으니 묶음에서 빼고 센다(분모는 그대로 묶음 문제 수)
    hitsOf(
      reduced.filter((r) => r.answer >= 0),
      `${ASKED_PREFIX} → `,
    );
  for (const f of answerSpreadFaults(problems))
    if (positions || f.startsWith("정답 「")) out.push(f);
  return out;
}

/** 단원 묶음과 개념 묶음의 지름길 검사(`shown`은 문제마다 보기와 정답 자리) */
export function quizFaults(
  qs: readonly PlayersQuiz[],
  shown: readonly Shown[] = qs.map(optionsShown),
  positions = true,
): string[] {
  return [
    ...groupShortcutFaults(shown, positions).map((f) => `단원: ${f}`),
    ...PLAYERS_QUIZ_CONCEPTS.flatMap((c) =>
      groupShortcutFaults(
        shown.filter((_, i) => conceptOf(qs[i] as PlayersQuiz) === c),
        positions,
      ).map((f) => `${c}: ${f}`),
    ),
  ];
}

/** 배우기 목록에서 이 단원을 `lesson`으로 바꾼 목록 */
const withLesson = (lesson: LessonLike): LessonLike[] =>
  minhwatuLessons().map((l) => (l.id === lesson.id ? lesson : l));

/** 단원 화면 정답 자리 검사(배우기 공용 `lessonSlotGroups`, 목록에 끼워 이 단원 묶음만) */
export function lessonFaults(lesson: LessonLike): string[] {
  const quizzes = lesson.steps.flatMap((s) =>
    s.kind === "quiz"
      ? [
          {
            options: s.options ?? [],
            answer: s.answer ?? 0,
            ...(s.ordered === undefined ? {} : { ordered: s.ordered }),
          },
        ]
      : [],
  );
  return [
    ...orderFlagFaults("인원에 따라", quizzes),
    ...lessonSlotGroups("민화투", withLesson(lesson))
      .filter((g) => g.name.startsWith(`민화투 ${lesson.id}`))
      .flatMap(groupFaultsOf),
  ];
}

function* combos<T>(xs: readonly T[], k: number, from = 0): Generator<T[]> {
  if (k === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= xs.length - k; i++)
    for (const rest of combos(xs, k - 1, i + 1)) yield [xs[i] as T, ...rest];
}

/*
 * 같은 단원 안에서 앞 문제의 답·해설을 기억해 인원을 묻는 문제(`*-who`)를 그 셈 없이 푸는 길을 막는다. 「같은 사실」은 정답만이 아니라
 * 그 문제의 풀이·해설이 드러내는 사실이다.
 * - 사실: 본(인원 → 본), 내 약 하나의 값(인원·약 점수 → 받는 점수). 약은 이름이 아니라 약 점수로 본다(점수가 같으면 셈도 답도 같다).
 *   예: 넷이서 혼자 초약이면 60점(정답) ↔ 혼자 초약으로 60점이면 몇이서, 셋이서에서 둘이서로 바꾸면 본이 몇 점(해설에 둘이서 본
 *   120점) ↔ 본이 120점이면 몇이서
 * - 점수와 인원: 인원을 묻는 문제의 물음 글 점수가 다른 문제에서 같은 인원과 함께 드러난 점수(정답이나 해설 값)와 같으면 개념 없이
 *   「60점이면 넷이서」로 맞힌다(넷이서 본 60점 ↔ 초약으로 60점이면 몇이서)
 */

/** 풀이·해설이 드러내는 사실 하나: 열쇠(본은 인원, 약은 인원·약 점수)와 그 인원, 그 값 */
interface Fact {
  key: string;
  players: PlayerCount;
  value: number;
}
const bonFact = (players: PlayerCount): Fact => ({
  key: `본 ${players}`,
  players,
  value: baseScore(players),
});
const worthFact = (players: PlayerCount, yak: YakId): Fact => ({
  key: `약 하나의 값 ${players} ${yakPoints(yak)}`,
  players,
  value: worthOf(players, yak),
});

/**
 * 그 문제의 풀이·해설이 드러내는 사실(본·내 약 하나의 값). 셋이서 값(셋이서 본 80점, 셋이서 약 값)은 기본 판 규칙이라 규칙
 * 단원에서 이미 배워 드러난 사실로 세지 않는다(HQ 결정 2026-12-13, 「셋이서 본은 80점」을 보이는 해설도 짝을 만들지 않는다)
 */
function factsOf(q: PlayersQuiz): Fact[] {
  return allFactsOf(q).filter((f) => f.players !== BASE_PLAYERS);
}

function allFactsOf(q: PlayersQuiz): Fact[] {
  switch (q.kind) {
    case "bon-base":
    case "bon-total":
    case "bon-who":
    case "bon-total-who":
      return [bonFact(q.players)];
    case "bon-diff":
      // 해설이 셋이서 본과 그 인원의 본을 함께 보인다
      return [bonFact(BASE_PLAYERS), bonFact(q.players)];
    case "worth-get":
    case "worth-net":
    case "worth-who":
      // 주고받는 셈의 해설도 내 약을 몇 명에게서 저마다 받는지 보인다
      return [worthFact(q.players, q.mine)];
  }
}

/** 그 문제의 풀이·해설이 드러내는 사실 열쇠 */
export const revealedFacts = (q: PlayersQuiz): string[] =>
  factsOf(q).map((f) => f.key);

const scoreKey = (players: PlayerCount, n: number) => `${players}명 ${n}점`;

/**
 * 그 문제가 인원과 함께 드러내는 점수: 인원을 묻는 문제는 물음 글의 점수, 그 밖은 정답 값, 그리고 해설의 본·내 약 하나의 값
 * (셋이서 값은 `factsOf`가 뺀다)
 */
export function revealedScores(q: PlayersQuiz): string[] {
  const own = asksWho(q) ? shownOf(q) : answerValue(q);
  return [
    ...new Set([
      ...factsOf(q).map((f) => scoreKey(f.players, f.value)),
      scoreKey(q.players, own),
    ]),
  ];
}

/** 인원을 묻는 문제의 바탕 사실(풀려면 알아야 하는 것, 인원을 묻지 않으면 null) */
export function baseFactOf(q: PlayersQuiz): string | null {
  switch (q.kind) {
    case "bon-who":
    case "bon-total-who":
      return bonFact(q.players).key;
    case "worth-who":
      return worthFact(q.players, q.mine).key;
    default:
      return null;
  }
}

/**
 * 한 묶음 안에서 인원을 묻는 문제가 다른 문제의 답·해설을 기억해 풀리는 짝(없으면 빈 배열). 바탕 사실이 다른 문제가 드러낸 사실과
 * 같거나(「사실」), 물음 글 점수가 다른 문제에서 같은 인원과 함께 드러난 점수와 같으면(「점수」) 짝이다
 */
export function mirroredPairs(qs: readonly PlayersQuiz[]): string[] {
  const out: string[] = [];
  qs.forEach((w, i) => {
    const base = baseFactOf(w);
    if (base === null) return;
    const shown = scoreKey(w.players, shownOf(w));
    qs.forEach((q, j) => {
      if (i === j) return;
      if (revealedFacts(q).includes(base))
        out.push(`사실: ${q.kind}→${w.kind} ${base}`);
      else if (revealedScores(q).includes(shown))
        out.push(`점수: ${q.kind}→${w.kind} ${shown}`);
    });
  });
  return out;
}

/**
 * 설명 쪽이 드러내는 사실과 점수(`revealedFacts`·`revealedScores`와 같은 꼴). 설명 글의 근거 항목 가운데 인원과 함께 보인 내 약
 * 하나의 값(셈하는 개념)만 센다. 본(120·80·60)은 외울 규칙이라 설명이 알려도 세지 않고(HQ 결정 2026-12-13), 셋이서 값은
 * `factsOf`처럼 뺀다. 인원 없이 보인 약 점수·카드 점수·장수는 인원을 가리키지 않아 세지 않는다
 */
export interface Told {
  facts: string[];
  scores: string[];
}
export function explainRevealed(facts: readonly LessonFact[]): Told {
  const fs = facts
    .flatMap((f): Fact[] =>
      f.kind === "worth" ? [worthFact(f.players, f.yak)] : [],
    )
    .filter((f) => f.players !== BASE_PLAYERS);
  return {
    facts: [...new Set(fs.map((f) => f.key))],
    scores: [...new Set(fs.map((f) => scoreKey(f.players, f.value)))],
  };
}

/** `build`가 만든 단원(퀴즈 없이)의 설명 쪽이 드러내는 사실과 점수 */
export const toldBy = (build: (qs: readonly PlacedQuiz[]) => LessonLike) =>
  explainRevealed(explainFactsOf(build([])));

/**
 * 문제가 설명 쪽을 기억해 풀리는 짝(없으면 빈 배열). 점수를 묻든 인원을 묻든, 그 문제를 셈하는 바탕인 내 약 하나의 값(주고받기는
 * 받는 쪽)을 설명이 숫자로 드러냈으면 「설명 사실」이다(예: 설명 「넷이서 풍약 60점」 ↔ 넷이서 초약을 주고받는 점수, 설명 「넷이서
 * 홍단 90점」 ↔ 혼자 홍단으로 90점이면 몇이서). 인원을 묻는 문제는 물음 글 점수가 설명에서 같은 인원과 함께 보인 점수와 같아도
 * 「설명 점수」다(퀴즈끼리 짝 `mirroredPairs`와 같다)
 */
export function explainPairs(qs: readonly PlayersQuiz[], told: Told): string[] {
  return qs.flatMap((q) => {
    const fact = factsOf(q).find((f) => told.facts.includes(f.key));
    if (fact) return [`설명 사실: ${q.kind} ${fact.key}`];
    if (!asksWho(q)) return [];
    const shown = scoreKey(q.players, shownOf(q));
    return told.scores.includes(shown) ? [`설명 점수: ${q.kind} ${shown}`] : [];
  });
}

/** 후보 가운데 설명 쪽을 기억해 풀리지 않는 것(고르기 도구가 조합을 보기 전에 거른다) */
export const explainAllowed = (bank: readonly PlayersQuiz[], told: Told) =>
  bank.filter((q) => explainPairs([q], told).length === 0);

/** 개념마다 고를 문제 수(처음 찾는 크기) */
export const PER_CONCEPT = 4;

/**
 * 개념마다 고를 문제 수를 찾는 차례. 넷·넷에서 모든 검사를 지나는 조합이 없으면 기준은 그대로 두고 문제 수를 줄여 이 차례로 찾고,
 * 처음 통과하는 것을 쓴다(HQ 결정 2026-12-13). 본·약 개념이 모두 남게 둘 다 둘 이상이다. 어디에서도 없으면 고정 규칙 1절
 * 「기준을 지키지 못하는 단원은 시험에 이름 붙인 예외와 `docs/map.json` 할 일로만 둔다」를 따른다(`leastFaultQuizzes`)
 */
export const PER_CONCEPT_STEPS: readonly { bon: number; worth: number }[] = [
  { bon: 4, worth: 4 },
  { bon: 3, worth: 3 },
  { bon: 3, worth: 4 },
  { bon: 4, worth: 3 },
  { bon: 2, worth: 4 },
  { bon: 4, worth: 2 },
];

/** 정답 화면 자리 씨앗(시도 번호를 붙인다) */
export const SLOT_SEED = "minhwatu/players";
/**
 * 짝마다 정답 자리를 찾아볼 시도 수. 지름길이 「−10점」을 −10으로 읽게 된 뒤로 40번 안에는 모든 검사를 지나는 배치가 없어
 * 400번으로 늘렸다(기준은 그대로, 찾는 횟수만)
 */
export const SLOT_TRIES = 400;

/**
 * 문제들의 화면 차례: 공용 셈(`answerSlots`, 씨앗 `<SLOT_SEED>#<시도>`)이 정답 자리를 고르게, 차례 규칙 없이 정하고, 나머지 보기는
 * 문제마다 씨앗으로 섞는다(`shuffledOrder`). 「나누기와 뒤집기」 단원과 같은 방식이다
 */
export function placeQuizzes(
  qs: readonly PlayersQuiz[],
  attempt: number,
): PlacedQuiz[] {
  const seed = `${SLOT_SEED}#${attempt}`;
  const base = qs.map(optionsShown);
  const slots = answerSlots(
    seed,
    base.map((b) => b.options.length),
  );
  return qs.map((quiz, i) => {
    const b = base[i] as Shown;
    const order = shuffledOrder(
      `${seed}/${i}`,
      b.options.length,
      b.answer,
      slots[i] as number,
    );
    return { quiz, options: order.map((k) => b.options[k] as string) };
  });
}

/** 화면 차례의 보기와 정답 자리 */
export const placedShown = (p: PlacedQuiz): Shown => ({
  options: p.options,
  answer: p.options.indexOf(answerText(p.quiz)),
  asked: questionNumbers(p.quiz),
});

/** 본·약 묶음을 번갈아 놓는다(한쪽이 먼저 떨어지면 나머지를 뒤에 잇는다) */
const interleave = (
  b: readonly PlayersQuiz[],
  w: readonly PlayersQuiz[],
): PlayersQuiz[] =>
  Array.from({ length: Math.max(b.length, w.length) }, (_, i) => [
    ...(i < b.length ? [b[i] as PlayersQuiz] : []),
    ...(i < w.length ? [w[i] as PlayersQuiz] : []),
  ]).flat();

/**
 * 고르기(파일 머리 주석). 문제 수 차례(`PER_CONCEPT_STEPS`)마다 개념 묶음 조합 가운데 화면 자리와 상관없는 검사를 지나는 것끼리
 * 짝지어 본·약을 번갈아 놓고, 단원 묶음도 그 검사를 지나면 정답 화면 자리를 시도마다 정해 화면 차례로 모든 검사(단원·개념 묶음
 * 지름길, `build`로 만든 단원 글의 화면 정답 자리 검사)를 한다. 처음 통과하는 크기의 첫 조합, 없으면 null
 */
export function pickQuizzes(
  bank: readonly PlayersQuiz[],
  build: (qs: readonly PlacedQuiz[]) => LessonLike,
  steps: readonly { bon: number; worth: number }[] = PER_CONCEPT_STEPS,
): {
  problems: PlacedQuiz[];
  checks: number;
  size: { bon: number; worth: number };
} | null {
  let checks = 0;
  for (const size of steps) {
    const r = pickSized(bank, build, size);
    checks += r.checks;
    if (r.problems) return { problems: r.problems, checks, size };
  }
  return null;
}

/**
 * 이 단원의 이름 붙은 예외(HQ 결정 2026-12-13): 문제 수 차례(`PER_CONCEPT_STEPS`) 어디에서도 모든 검사를 지나는 조합이 없어,
 * 짝 없음·셋이서 결정 둘·화면 자리와 상관없는 지름길 검사는 지킨 채 넷·넷을 쓰고 화면 정답 자리 지름길만 예외로 둔다. 그
 * 검사를 지나는 짝마다 정답 자리를 시도해 걸린 지름길(단원·개념 묶음, 단원 화면 정답 자리)이 가장 적은 배치를 고른다(같으면
 * 먼저 센 것). 시험이 걸린 지름길 이름과 값을 고정하고 나아지면 실패한다(`docs/map.json` 민화투 할 일)
 */
export function leastFaultQuizzes(
  bank: readonly PlayersQuiz[],
  build: (qs: readonly PlacedQuiz[]) => LessonLike,
  size: { bon: number; worth: number } = {
    bon: PER_CONCEPT,
    worth: PER_CONCEPT,
  },
): { problems: PlacedQuiz[]; faults: string[] } | null {
  let best: { problems: PlacedQuiz[]; faults: string[] } | null = null;
  for (const qs of sizedPairs(bank, build, size))
    for (let t = 0; t < SLOT_TRIES; t++) {
      const placed = placeQuizzes(qs, t);
      const faults = [
        ...quizFaults(qs, placed.map(placedShown)),
        ...lessonFaults(build(placed)),
      ];
      if (best === null || faults.length < best.faults.length)
        best = { problems: placed, faults };
    }
  return best;
}

/**
 * 이름 붙은 예외의 값(`leastFaultQuizzes`가 고른 배치에서 걸린 화면 정답 자리 지름길, 모두 약 묶음 넷 가운데 셋). 시험이 단원
 * 문제로 센 값과 같은지 본다. 나아지면(걸린 것이 줄면) 시험이 실패하니 이 목록과 docs/60 M12를 고친다
 */
export const PLAYERS_SLOT_EXCEPTION: readonly string[] = [
  "worth: 가장 긴 보기 빼기 → 「인원과 상관없어요」 빼기 → 화면 마지막 보기 3.00/4",
  "worth: 「어느 인원도 아니에요」 빼기 → 가장 긴 보기 빼기 → 화면 마지막 보기 3.00/4",
  "worth: 「어느 인원도 아니에요」 빼기 → 「인원과 상관없어요」 빼기 → 화면 마지막 보기 3.00/4",
  "worth: 「어느 인원도 아니에요」 빼기 → 「셋이서」 빼기 → 화면 첫 보기 3.00/4",
  "worth: 「인원과 상관없어요」 빼기 → 가장 긴 보기 빼기 → 화면 마지막 보기 3.00/4",
  "worth: 「인원과 상관없어요」 빼기 → 「어느 인원도 아니에요」 빼기 → 화면 마지막 보기 3.00/4",
  "worth: 「셋이서」 빼기 → 「어느 인원도 아니에요」 빼기 → 화면 첫 보기 3.00/4",
  "worth: 문제 글의 수를 그대로 쓴 보기 빼기 → 「어느 인원도 아니에요」 빼기 → 「셋이서」 빼기 → 화면 첫 보기 3.00/4",
  "worth: 문제 글의 수를 그대로 쓴 보기 빼기 → 「셋이서」 빼기 → 「어느 인원도 아니에요」 빼기 → 화면 첫 보기 3.00/4",
];

/**
 * 그 크기에서 짝 없음과 화면 자리와 상관없는 검사를 지나는 본·약 짝(번갈아 놓은 문제들). `build`가 만든 단원의 설명 쪽을 기억해
 * 풀리는 문제(`explainPairs`)는 처음부터 후보에서 뺀다. 두 고르기 도구가 모두 이것으로 후보를 받아, 설명 쪽 짝 검사를 빠뜨릴 수 없다
 */
export function* sizedPairs(
  bank: readonly PlayersQuiz[],
  build: (qs: readonly PlacedQuiz[]) => LessonLike,
  size: { bon: number; worth: number },
): Generator<PlayersQuiz[]> {
  const allowed = explainAllowed(bank, toldBy(build));
  const sets = (c: PlayersQuizConcept) => {
    const out: PlayersQuiz[][] = [];
    // 인원이 바뀌면 값이 달라진다는 것을 묻는 단원이라, 개념마다 인원이 둘 이상 섞인 묶음만 쓴다. 앞 문제의 풀이·해설을 기억해
    // 풀리는 짝(`mirroredPairs`)은 함께 두지 않는다(개념 안에서 먼저 거르고, 개념을 건너는 점수 짝은 짝지은 묶음에서 거른다)
    for (const set of combos(
      allowed.filter((q) => conceptOf(q) === c),
      size[c],
    ))
      if (
        new Set(set.map((q) => q.players)).size >= 2 &&
        mirroredPairs(set).length === 0 &&
        groupShortcutFaults(set.map(optionsShown), false).length === 0
      )
        out.push(set);
    return out;
  };
  const worths = sets("worth");
  for (const b of sets("bon"))
    for (const w of worths) {
      const qs = interleave(b, w);
      if (mirroredPairs(qs).length > 0) continue;
      if (groupShortcutFaults(qs.map(optionsShown), false).length > 0) continue;
      yield qs;
    }
}

function pickSized(
  bank: readonly PlayersQuiz[],
  build: (qs: readonly PlacedQuiz[]) => LessonLike,
  size: { bon: number; worth: number },
): { problems: PlacedQuiz[] | null; checks: number } {
  let checks = 0;
  for (const qs of sizedPairs(bank, build, size))
    for (let t = 0; t < SLOT_TRIES; t++) {
      checks++;
      const placed = placeQuizzes(qs, t);
      if (quizFaults(qs, placed.map(placedShown)).length > 0) continue;
      if (lessonFaults(build(placed)).length > 0) continue;
      return { problems: placed, checks };
    }
  return { problems: null, checks };
}
