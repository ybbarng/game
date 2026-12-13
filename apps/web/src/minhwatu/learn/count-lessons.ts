/*
 * 민화투 배우기 「남은 패 세기」·「뒤집을 카드와 남의 손패 확률」 두 단원(docs/60-curriculum-minhwatu.md 4절 ⑤, M9·M10).
 * 셋이서 하는 민화투에서 내 차례를 시작할 때 보이는 카드(내 손패·바닥·세 사람의 먹은 패)로 달마다 못 본 장수와 점수를 세고,
 * 다음 뒤집을 카드가 ○월일 확률, 남이 ○월을 쥐었을 확률을 셈한다.
 * - 정답과 보기는 count-quiz.ts가 정한다: 보기는 정답과 이름 붙은 틀린 셈이 낸 값뿐이고 작은 값부터 둔다.
 * - 글 속 숫자는 근거 항목(`CountFact`)이 채운다. 시험(count-lessons.test.ts)이 엔진 화면과 늘어놓고 세기로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 * - 장면은 컴퓨터 중수 셋이 둔 판에서 내 차례를 시작할 때 본 것이다. 문제는 개념 짝·지름길 기준을 지나는 것으로 골랐다(시험이 본다).
 */
import {
  cardOf,
  HWATU_DECK,
  KIND_NAMES,
  type Kind,
  type Month,
  monthOf,
} from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, subj, topic } from "@/lib/josa";

import {
  type Asked,
  about,
  type CountFact,
  type CountQuiz,
  type CountScene,
  cardsAt,
  countOptionsOf,
  countWith,
  FULL,
  type MinhwatuCountConcept,
  MONTHS,
  monthAsked,
  probabilityOf,
  quizFact,
  ruleFact,
  toldCount,
  WHERES,
  type Where,
} from "./count-quiz";
import { PLAYERS_LABEL } from "./turn-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface CountLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: CountFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const COUNT_STEP_FACTS = new Map<Explain | Quiz, CountFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const COUNT_STEP_QUIZ = new Map<Quiz, CountQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: CountFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldCount(fact);
  });
  COUNT_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

/** 보이는 곳 이름(그림 줄 이름과 풀이 글이 함께 쓴다) */
export const PLACE_NAME: Record<Where, string> = {
  hand: "내 손패",
  floor: "바닥",
  mine: "내 먹은 패",
  next: "지우 먹은 패",
  last: "하준 먹은 패",
};

export const CAPTION = PLAYERS_LABEL[3];

/** 내 자리에서 보이는 카드: 곳마다 한 줄 */
export function countPicture(scene: CountScene): HwatuPicture {
  const rows: PictureRow[] = WHERES.map((w) => ({
    label: PLACE_NAME[w],
    cards: cardsAt(scene, w).map((id) => ({ id })),
  }));
  return { caption: CAPTION, rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

const PLACES =
  "손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**, 엎어 쌓아 둔 나머지 카드를 **더미**라고 해요.";
const EAT =
  "내 차례에는 손패에서 카드 하나를 내고, 더미 맨 위 카드 하나를 뒤집어요. 낸 카드와 뒤집은 카드는 바닥에 같은 달 카드가 있으면 짝을 지어 가져오고, 없으면 바닥에 내려놓아요. 가져온 카드를 **먹은 패**라고 해요.";
const THREE =
  "이 단원은 셋이서 하는 민화투로 셈해요. 함께 치는 두 사람은 지우와 하준이고, 내 다음 차례가 지우, 그다음이 하준이에요.";
const deckText = (say: Say) =>
  `화투 카드는 모두 ${say(ruleFact.total())}이고, 달마다 ${say(ruleFact.perMonth())}씩이에요.`;
const UNSEEN =
  "판을 치는 동안 내 자리에서 앞면이 보이는 카드는 내 손패, 바닥, 세 사람의 먹은 패예요. 지우와 하준이 먹은 패도 앞면이 보여요. 나머지 카드는 지우·하준의 손패나 더미에 엎어져 있어 보이지 않아요. 아직 앞면을 보지 못한 이 카드를 **못 본 카드**라고 해요.";
const COUNT_RULE =
  "그래서 어느 달의 못 본 카드 장수는, 그 달 카드 장수에서 내 손패·바닥·세 사람의 먹은 패에 보이는 그 달 카드를 모두 뺀 수예요.";
const ALL_EATEN =
  "민화투는 판이 끝날 때 바닥이 비어 모든 카드가 누군가의 먹은 패가 돼요. 못 본 카드도 결국 누군가가 먹어요. 못 본 광·열끗이 많으면 앞으로 누군가 먹을 큰 점수가 그만큼 남아 있다는 뜻이에요.";
const pointsText = (say: Say) =>
  `화투 카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류로 나뉘어요. 광은 光 글자가 적힌 카드, 열끗은 동물이나 물건이 그려진 카드, 띠는 긴 띠가 그려진 카드, 피는 그 밖의 흔한 카드예요. 민화투의 **카드 점수**는 광 ${say(ruleFact.kind("01g"))}, 열끗 ${say(ruleFact.kind("02a"))}, 띠 ${say(ruleFact.kind("01r"))}, 피 ${copula(say(ruleFact.kind("01p")))}. 오른쪽 위에 「쌍」 도장이 찍힌 피도 피라서 ${copula(say(ruleFact.kind("11d")))}. ${monthName(say, 9)} 국화의 술잔 카드는 열끗, ${monthName(say, 12)} 비 카드의 띠는 띠로 세요.`;
const POINTS_SUM =
  "달마다 네 장이 어떤 종류인지는 아래 그림처럼 정해져 있어요. 그래서 그 달 네 장에서 보이는 카드를 빼면 못 본 카드가 어떤 종류인지 알 수 있어요. 못 본 카드의 점수는 못 본 카드 하나하나의 카드 점수를 더해요. 장수가 아니라 점수를 더하고, 피는 몇 장이든 점수가 없어요.";
const MIXED =
  "못 본 카드는 지우의 손패, 하준의 손패, 더미에 나뉘어 있어요. 그래서 못 본 카드 장수는 지우 손패 장수, 하준 손패 장수, 더미 장수를 더한 것과 같아요.";

/* ───────────────────────── 문제 글 ───────────────────────── */

const monthName = (say: Say, m: Month) => say(quizFact.month(m));

/** 남의 손패·더미 장수(확률 문제는 물음에 보인다) */
function countsLine(scene: CountScene, say: Say): string {
  return `지우 손패는 ${say(quizFact.hand(scene, 1))}, 하준 손패는 ${say(quizFact.hand(scene, 2))}, 더미는 ${copula(say(quizFact.deck(scene)))}.`;
}

/** 물음 끝 문장. `m`은 부를 때마다 묻는 달 이름을 근거 항목으로 낸다 */
const ASK_TEXT: Record<Asked, (m: () => string) => string> = {
  left: (m) => `아직 못 본 ${m()} 카드는 몇 장일까요?`,
  leftPoints: (m) => `아직 못 본 ${m()} 카드의 카드 점수는 모두 몇 점일까요?`,
  unseen: () => "아직 못 본 카드는 모두 몇 장일까요?",
  flip: (m) => `다음에 뒤집을 카드가 ${m()}일 확률은 얼마일까요?`,
  heldNext: (m) =>
    `내 다음 차례인 지우가 손패에 ${m()} 카드를 하나라도 쥐었을 확률은 얼마일까요?`,
  noneAny: (m) =>
    `지우와 하준 두 사람 모두 손패에 ${m()} 카드를 하나도 쥐지 않았을 확률은 얼마일까요?`,
  heldAny: (m) =>
    `지우와 하준 가운데 누구라도 손패에 ${m()} 카드를 하나라도 쥐었을 확률은 얼마일까요?`,
};

const COUNTING: ReadonlySet<Asked> = new Set(["left", "leftPoints"]);

function questionOf(q: CountQuiz, say: Say): string {
  const lines = [
    "셋이서 하는 민화투에서 내 차례를 시작할 때 내 자리에서 보이는 카드예요.",
  ];
  if (!COUNTING.has(q.asked)) lines.push(countsLine(q.scene, say));
  lines.push(ASK_TEXT[q.asked](() => monthName(say, monthAsked(q))));
  return lines.join(" ");
}

/* ───────────────────────── 풀이 ───────────────────────── */

/** 「내 손패에 **1장**, 바닥에 **1장**」처럼 그 달 카드가 보이는 곳 */
function seenLine(scene: CountScene, m: Month, say: Say): string {
  const parts = WHERES.filter((w) =>
    cardsAt(scene, w).some((id) => monthOf(id) === m),
  ).map((w) => `${PLACE_NAME[w]}에 ${say(quizFact.seen(scene, m, w))}`);
  const head = `${monthName(say, m)} 카드는 ${copula(say(ruleFact.perMonth()))}.`;
  const seen =
    parts.length === 0
      ? `보이는 ${monthName(say, m)} 카드는 없어요.`
      : `${monthName(say, m)} 카드는 ${subj(parts.join(", "))} 보여요.`;
  return `${head} ${seen} 그래서 못 본 ${monthName(say, m)} 카드는 ${copula(say(quizFact.left(scene, m)))}.`;
}

const KINDS: readonly Kind[] = ["gwang", "animal", "ribbon", "pi"];
const KIND_CARD: Record<Kind, string> = {
  gwang: "01g",
  animal: "02a",
  ribbon: "01r",
  pi: "01p",
};

/** 못 본 ○월 카드를 종류마다 장수(그 종류 점수)로 늘어놓고 더한 점수 */
function pointsLine(scene: CountScene, m: Month, say: Say): string {
  const left = countWith(scene, FULL).unseenOf(m);
  const parts = KINDS.flatMap((k) => {
    const one = left.find((id) => cardOf(id).kind === k);
    if (!one) return [];
    return [
      `${KIND_NAMES[k]} ${say(quizFact.leftKind(scene, m, one))}(한 장에 ${say(ruleFact.kind(KIND_CARD[k]))})`,
    ];
  });
  const total = copula(say(quizFact.leftPoints(scene, m)));
  if (parts.length === 0)
    return `못 본 ${monthName(say, m)} 카드가 없으니 카드 점수는 ${total}.`;
  return `못 본 ${monthName(say, m)} 카드를 종류마다 보면 ${copula(parts.join(", "))}. 카드 점수를 더하면 ${total}.`;
}

/** 못 본 카드 장수: 지우·하준 손패와 더미를 더한 것 */
function unseenLine(scene: CountScene, say: Say): string {
  return `못 본 카드는 지우 손패 ${say(quizFact.hand(scene, 1))}, 하준 손패 ${say(quizFact.hand(scene, 2))}, 더미 ${obj(say(quizFact.deck(scene)))} 더한 ${copula(say(quizFact.unseen(scene)))}.`;
}

function explainOf(q: CountQuiz, say: Say): string {
  const { scene } = q;
  if (q.asked === "unseen")
    return `${unseenLine(scene, say)} 지우와 하준의 손패도 내가 앞면을 보지 못한 카드라 더미와 함께 세요.`;
  const m = monthAsked(q);
  const pct = (
    asked: "flip" | "heldNext" | "noneAny" | "heldAny" | "noneNext",
  ) =>
    `${about(probabilityOf(scene, m, asked))}${copula(say(quizFact.percent(scene, m, asked)))}`;
  switch (q.asked) {
    case "left":
      return seenLine(scene, m, say);
    case "leftPoints":
      return [seenLine(scene, m, say), pointsLine(scene, m, say)].join(" ");
    case "flip":
      return [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        `다음에 뒤집을 카드가 ${monthName(say, m)}일 확률은 못 본 ${monthName(say, m)} 카드를 더미 장수가 아니라 못 본 카드 장수로 나눈 ${say(quizFact.fraction(scene, m))}, ${pct("flip")}.`,
      ].join(" ");
    case "heldNext":
      return [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        `지우 손패 ${topic(say(quizFact.hidden(scene, false)))} 모두 내가 모르는 카드예요.`,
        `지우가 ${monthName(say, m)} 카드를 하나도 쥐지 않았을 확률은, 지우 손패를 한 장씩 따져 본다고 생각하고 한 장마다 ${monthName(say, m)} 카드가 아닐 확률을 곱한 ${say(quizFact.chain(scene, m, false))}, ${pct("noneNext")}.`,
        `그래서 하나라도 쥐었을 확률은 ${say(ruleFact.certain())}에서 하나도 쥐지 않았을 확률을 빼서 ${pct("heldNext")}. 카드마다의 확률을 더하지 않아요.`,
      ].join(" ");
    case "noneAny":
    case "heldAny": {
      const lines = [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        `지우와 하준의 손패를 더한 ${topic(say(quizFact.hidden(scene, true)))} 모두 내가 모르는 카드예요. 두 사람의 손패를 한 묶음으로 보고 셈해요.`,
        `두 사람 모두 ${monthName(say, m)} 카드를 하나도 쥐지 않았을 확률은, 이 묶음을 한 장씩 따져 본다고 생각하고 한 장마다 ${monthName(say, m)} 카드가 아닐 확률을 곱한 ${say(quizFact.chain(scene, m, true))}, ${pct("noneAny")}.`,
      ];
      if (q.asked === "heldAny")
        lines.push(
          `그래서 두 사람 가운데 누구라도 하나 이상 쥐었을 확률은 ${say(ruleFact.certain())}에서 두 사람 모두 하나도 쥐지 않았을 확률을 빼서 ${pct("heldAny")}.`,
        );
      return lines.join(" ");
    }
  }
}

function countQuiz(q: CountQuiz): Quiz {
  const options = countOptionsOf(q);
  const answer = options.findIndex((o) => o.calcs.includes("정답"));
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    // 장수·점수·확률 보기는 정답과 틀린 셈이 낸 값을 작은 값부터 둔 차례 있는 보기다(화면은 원래 차례나 거꾸로)
    ordered: true,
    question: questionOf(q, say),
    scene: countPicture(q.scene),
    options: options.map((o) => o.text),
    answer,
    explain: explainOf(q, say),
  }));
  COUNT_STEP_QUIZ.set(made, q);
  return made;
}

const quiz = (
  concept: MinhwatuCountConcept,
  asked: Asked,
  scene: CountScene,
  month?: Month,
): Quiz =>
  countQuiz({
    concept,
    asked,
    scene,
    ...(month === undefined ? {} : { month }),
  });

/* ───────────────────────── 장면 ───────────────────────── */

/*
 * 컴퓨터 중수 셋이 둔 셋이서 한 판에서 내 차례를 시작할 때 본 장면. 시험이 48장을 모두 쓰는지,
 * 달마다 먹은 패가 짝이 맞는지, 바닥·먹은 패 장수가 판의 흐름과 맞는지 엔진과 공용 판정으로 본다
 */
const scene = (
  hand: string,
  before: 0 | 1 | 2,
  floor: string,
  mine: string,
  next: string,
  last: string,
): CountScene => {
  const ids = (s: string) => (s === "" ? [] : s.split(" "));
  return {
    hand: ids(hand),
    before,
    floor: ids(floor),
    captured: [ids(mine), ids(next), ids(last)],
  };
};

/**
 * 문제 장면 모두(시험이 실제 판에서 나올 수 있는지 본다). 이름은 고른 판의 내 차례 번호다.
 * 줄마다 내 손패 · 이번 바퀴에 나보다 먼저 낸 사람 수 · 바닥 · 내 먹은 패 · 지우 먹은 패 · 하준 먹은 패
 */
export const COUNT_SCENES = {
  t01: scene(
    "02r 06p 07a 08p 09p 11p",
    1,
    "08q 01r 07q 05a 11d 03p",
    "12a 12d",
    "02p 02q",
    "08g 08a 12r 12g",
  ),
  t02: scene(
    "02r 06p 08p 09p 11p",
    1,
    "08q 05a 11d 07p 10q 01g",
    "12a 12d 07a 07q 03r 03p",
    "02p 02q",
    "08g 08a 12r 12g 01p 01r",
  ),
  t05: scene(
    "02r 06p",
    1,
    "07p 11p 06r 10r",
    "12a 12d 07a 07q 03r 03p 06a 06q 08p 08q",
    "02p 02q 09a 09p 11q 11d 10p 10q 04a 04r",
    "08g 08a 12r 12g 01p 01r 03g 03q 05q 05a 01q 01g 05r 05p",
  ),
  t10: scene(
    "01q 04p 10a 10q",
    0,
    "09q 12g",
    "02p 02a 01g 01p 06r 06p 05r 05q",
    "12a 12d 11g 11d 06a 06q 04a 04q",
    "11p 11q 03g 03q 07q 07a",
  ),
  t14: scene(
    "01q 03p 03q 04r 06p 07p 09a",
    1,
    "10a 10p 08q 06q 07q 01r",
    "",
    "",
    "05a 05q",
  ),
  t16: scene(
    "03p 03q 06p 07p 09a",
    1,
    "10a 10p 11d 09p 02p 01p",
    "01q 01r 04r 04a",
    "08a 08q",
    "05a 05q 07a 07q 06a 06q 08g 08p",
  ),
  t18: scene(
    "03p 06p 07p",
    1,
    "11d 05p 07r 02a",
    "01q 01r 04r 04a 09a 09p 10q 10a 03q 03g 10r 10p",
    "08a 08q 02r 02p",
    "05a 05q 07a 07q 06a 06q 08g 08p 01g 01p 04p 04q",
  ),
  t22: scene(
    "01q 03r 05a 07r 11q 12r",
    2,
    "04q 01p 10q 07q",
    "",
    "06p 06a 02a 02q 11g 11p 08p 08q",
    "10a 10r 09r 09a",
  ),
  t24: scene(
    "01q 05a 11q 12r",
    2,
    "10q 07a 02r 09q 03q 08a",
    "07r 07q 03r 03p",
    "06p 06a 02a 02q 11g 11p 08p 08q 04r 04q 01r 01p",
    "10a 10r 09r 09a 12g 12a",
  ),
  t26: scene(
    "05a 12r",
    2,
    "07a 02r 08a 04a",
    "07r 07q 03r 03p 10p 10q",
    "06p 06a 02a 02q 11g 11p 08p 08q 04r 04q 01r 01p 09p 09q 06r 06q",
    "10a 10r 09r 09a 12g 12a 01g 01q 03g 03q 05q 05p 11d 11q",
  ),
  t25: scene(
    "05a 11q 12r",
    2,
    "10q 07a 02r 08a 06q 04a",
    "07r 07q 03r 03p",
    "06p 06a 02a 02q 11g 11p 08p 08q 04r 04q 01r 01p 09p 09q",
    "10a 10r 09r 09a 12g 12a 01g 01q 03g 03q",
  ),
  t49: scene(
    "03r 05p 06q 07p 08p 08q 09r",
    1,
    "11p 11q 01r 06r 04a 02p",
    "",
    "",
    "10q 10a",
  ),
  t52: scene(
    "03r 05p 07p 08q",
    1,
    "11p 06p 04r 02r 12d 07q 03q 10p",
    "06q 06r 09r 09q",
    "01g 01r 11g 11q 02q 02p 08g 08p",
    "10q 10a 04q 04a 07r 07a",
  ),
  t63: scene(
    "01q 03p 03q 05p 07r 09r 11p",
    0,
    "12r 08p 12a 11q 08a 10q",
    "",
    "",
    "",
  ),
  t113: scene(
    "03q 04a 04r 05q 06p 10q",
    0,
    "12r 09r",
    "12d 12g 02a 02p",
    "01r 01q 07r 07a",
    "03r 03p",
  ),
  t124: scene(
    "01r 10r",
    2,
    "04r 11q 03p 10q",
    "05r 05q 03r 03q 04q 04p 02a 02p",
    "06p 06r 02q 02r 05p 05a 12a 12r",
    "09a 09r 08a 08q 08g 08p 09p 09q 10a 10p 11d 11p 01g 01q 07a 07p 06a 06q 07r 07q",
  ),
  t147: scene(
    "01p 02p 03q 05r 07a 09a 11g",
    2,
    "08q 11d 01q 03p 06p 05p",
    "",
    "04a 04p 08a 08p",
    "",
  ),
  t156: scene(
    "06q 08q 09r 11g 12d",
    2,
    "08p 06p 10q 04p",
    "07a 07r 06r 06a 07p 07q",
    "08a 08g 01q 01p 12g 12r",
    "11d 11q 03g 03r 01g 01r",
  ),
  t176: scene(
    "02a 02r 02p 03q 04q 08p",
    2,
    "07p 05p 08q 11p",
    "",
    "03g 03p 10r 10q",
    "12r 12g 09r 09a 04a 04p 01r 01q",
  ),
  t192: scene(
    "02r 03r 06q 10a",
    1,
    "11q 01r 03p 06p",
    "12g 12d 01g 01q 05p 05r",
    "08g 08p 06r 06a 10r 10p 02a 02p",
    "11p 11g 07p 07a 05q 05a 12r 12a",
  ),
  t329: scene(
    "02q 04q 06a 07q 10a 11g 12d",
    0,
    "10q 04a 03p 01g 06r 02r",
    "",
    "",
    "",
  ),
  t757: scene(
    "01r 04q 05p 10p 11p 12a",
    1,
    "06p 03p 06q 06a 02p 01g",
    "03q 03r",
    "11g 11d",
    "07a 07q 09a 09p",
  ),
  t947: scene(
    "02r 03g 03q 09r 09q",
    2,
    "12a 12r 12d 01r",
    "08g 08q 07q 07a",
    "10q 10r 07p 07r 08p 08a 04a 04q",
    "11g 11d 02a 02q 06a 06p",
  ),
} satisfies Record<string, CountScene>;
const S = COUNT_SCENES;

/* ───────────────────────── 남은 패 세기(M9) ───────────────────────── */

export const COUNT_LEFT_ID = "count-left";
export const COUNT_ODDS_ID = "count-odds";

function leftLesson(): CountLesson {
  return {
    id: COUNT_LEFT_ID,
    title: "남은 패 세기",
    summary: "달마다 아직 못 본 카드가 몇 장, 몇 점인지 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "보이는 카드와 못 본 카드",
        body: [PLACES, EAT, THREE, deckText(say), UNSEEN, COUNT_RULE],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "못 본 카드의 점수",
        body: [pointsText(say), POINTS_SUM, ALL_EATEN],
        // 달마다 네 장(카드 자료 차례): 못 본 카드가 어떤 종류인지 보이는 카드를 빼서 알아낸다
        scene: {
          rows: MONTHS.map((m) => ({
            label: `${m}월`,
            cards: HWATU_DECK.filter((c) => c.month === m).map((c) => ({
              id: c.id,
            })),
          })),
        },
      })),
      quiz("floor", "left", S.t16, 2),
      quiz("hand", "leftPoints", S.t22, 5),
      quiz("hand", "leftPoints", S.t05, 2),
      quiz("floor", "left", S.t02, 7),
      quiz("theirs", "leftPoints", S.t10, 7),
      quiz("theirs", "leftPoints", S.t18, 5),
      quiz("floor", "leftPoints", S.t01, 1),
      quiz("floor", "leftPoints", S.t24, 7),
      quiz("hand", "leftPoints", S.t14, 4),
      quiz("hand", "leftPoints", S.t26, 5),
      quiz("theirs", "leftPoints", S.t26, 3),
      quiz("theirs", "leftPoints", S.t24, 4),
    ],
  };
}

/* ───────────────────────── 확률(M10) ───────────────────────── */

function oddsLesson(): CountLesson {
  return {
    id: COUNT_ODDS_ID,
    title: "뒤집을 카드와 남의 손패 확률",
    summary: "못 본 카드로 다음 뒤집을 카드와 남이 쥔 카드의 확률을 셈한다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "못 본 카드는 어디에",
        body: [PLACES, EAT, THREE, deckText(say), UNSEEN, COUNT_RULE, MIXED],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "다음에 뒤집을 카드",
        body: [
          `어떤 일이 일어날 가능성을 ${say(ruleFact.never())}부터 ${say(ruleFact.certain())}까지로 나타낸 것을 **확률**이라고 해요. 분수로 셈한 확률에 ${obj(say(ruleFact.hundred()))} 곱하면 %로 적은 값이 돼요. 이 단원은 소수점 아래를 반올림해 적어요.`,
          "카드는 섞어서 나눴고, 내 자리에서는 못 본 카드 하나하나가 누구 손패에 있는지 더미의 어디에 있는지 알 수 없어요. 그래서 못 본 카드는 지우 손패, 하준 손패, 더미에 고르게 섞여 있다고 봐요. 이 단원은 내 자리에서 보이는 카드만으로 셈하고, 남이 어떤 카드를 냈는지 보고 손패를 짐작하는 것은 넣지 않아요.",
          "못 본 카드가 고르게 섞여 있다고 보니, 못 본 카드 어느 것이든 더미 맨 위에 있을 가능성이 같아요. 그래서 다음에 뒤집을 카드가 어느 달일 확률은, 못 본 그 달 카드 장수를 못 본 카드 장수로 나눈 것이에요. 더미 장수로 나누지 않아요. 더미에 그 달 카드가 몇 장 섞였는지는 알 수 없고, 지우·하준의 손패에 있을 수도 있기 때문이에요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "남이 쥐었을 확률",
        body: [
          "남이 어느 달 카드를 하나도 쥐지 않았을 확률은, 못 본 카드가 고르게 섞여 있다고 보고 그 사람 손패를 한 장씩 따져 본다고 생각하고 셈해요. 첫 장이 그 달이 아닐 확률은, 못 본 카드 가운데 그 달이 아닌 장수를 못 본 카드 장수로 나눈 분수예요. 이런 분수를 손패 장수만큼 곱해요.",
          "한 장을 따져 볼 때마다 못 본 카드도, 그 달이 아닌 카드도 하나씩 줄어요. 그래서 다음에 곱하는 분수는 위아래가 하나씩 줄어요. 첫 분수를 거듭 곱하면 틀려요.",
          `남이 그 달 카드를 하나라도 쥐었을 확률은 ${say(ruleFact.certain())}에서 하나도 쥐지 않았을 확률을 빼요. 카드마다의 확률을 더하지 않아요. 둘 이상 쥔 경우를 여러 번 세게 되기 때문이에요.`,
          "지우와 하준 두 사람을 함께 물으면, 두 사람의 손패를 한 묶음으로 보고 셈해요. 곱하는 분수의 개수가 두 사람 손패 장수를 더한 만큼이에요. 내 다음 차례 한 사람 손패만 보면 틀려요. 모르는 손패가 많을수록 누군가 쥐었을 확률이 올라가요.",
        ],
      })),
      quiz("unseen-hands", "unseen", S.t63),
      quiz("unseen-hands", "flip", S.t124, 12),
      quiz("at-least-one", "heldNext", S.t192, 4),
      quiz("all-hands", "noneAny", S.t156, 2),
      quiz("unseen-hands", "unseen", S.t113),
      quiz("at-least-one", "heldNext", S.t329, 7),
      quiz("all-hands", "heldAny", S.t52, 10),
      quiz("unseen-hands", "flip", S.t176, 6),
      quiz("all-hands", "noneAny", S.t25, 2),
      quiz("at-least-one", "heldNext", S.t947, 5),
      quiz("unseen-hands", "unseen", S.t49),
      quiz("all-hands", "heldAny", S.t147, 8),
      quiz("at-least-one", "heldNext", S.t757, 1),
      quiz("all-hands", "noneAny", S.t16, 3),
    ],
  };
}

/** 두 단원(처음 쓸 때 한 번 만든다) */
let made: Record<"left" | "odds", CountLesson> | null = null;
function countLessons() {
  made ??= { left: leftLesson(), odds: oddsLesson() };
  return made;
}
export const countLeftLesson = () => countLessons().left;
export const countOddsLesson = () => countLessons().odds;
export const allCountLessons = (): readonly CountLesson[] => [
  countLeftLesson(),
  countOddsLesson(),
];
export const COUNT_LESSON_IDS = [COUNT_LEFT_ID, COUNT_ODDS_ID] as const;
