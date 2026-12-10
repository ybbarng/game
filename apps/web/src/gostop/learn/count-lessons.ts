/*
 * 고스톱 배우기 「남은 패 세기·확률」 두 단원(docs/60-curriculum-gostop.md 4절 ⑤, G10·G11):
 * 못 본 카드 세기 · 뒤집을 카드와 상대 손패의 확률.
 * 맞고에서 내 차례를 시작할 때 보이는 카드(내 손패·바닥·두 사람의 먹은 패·흔들어 보인 카드)로 달마다 못 본 장수를 세고,
 * 다음 뒤집을 카드가 ○월일 확률, 상대가 ○월을 쥐었을 확률을 셈한다.
 * - 정답은 count-quiz.ts의 판정(`countAnswer`)이 정한다. 모든 개념을 아는 셈은 정확한 셈이다.
 * - 글 속 숫자는 근거 항목(`CountFact`)이 채운다. 시험(count-lessons.test.ts)이 엔진 화면과 늘어놓고 세기로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 */
import { type Month, monthOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { about } from "@/hwatu/learn/count-core";
import { copula, obj, subj, topic, wa } from "@/lib/josa";

import {
  type Asked,
  type CountConcept,
  type CountFact,
  type CountQuiz,
  type CountScene,
  cardsAt,
  countOptionsOf,
  countWith,
  FULL,
  GWANG_IDS,
  isProbability,
  monthAsked,
  quizFact,
  ruleFact,
  toldCount,
  WHERES,
  type Where,
} from "./count-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface CountLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: CountFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const COUNT_STEP_FACTS = new Map<
  CountLesson["steps"][number],
  CountFact[]
>();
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
  theirs: "상대 먹은 패",
  revealed: "흔들어 보인 카드",
};

export const CAPTION = "맞고";

/** 내 자리에서 보이는 카드: 곳마다 한 줄. 흔들어 보인 카드는 있을 때만 */
export function countPicture(scene: CountScene): HwatuPicture {
  const rows: PictureRow[] = WHERES.filter(
    (w) => w !== "revealed" || (scene.revealed ?? []).length > 0,
  ).map((w) => ({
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
const MATGO =
  "나와 함께 치는 다른 사람을 **상대**라고 하고, 둘이 하는 고스톱을 **맞고**라고 해요. 이 단원은 맞고로 셈해요.";
const UNSEEN =
  "판을 치는 동안 내 자리에서 앞면이 보이는 카드는 내 손패, 바닥, 나와 상대의 먹은 패예요. 나머지 카드는 상대 손패나 더미에 엎어져 있어 보이지 않아요. 아직 앞면을 보지 못한 이 카드를 **못 본 카드**라고 해요.";
const shakeText = (say: Say) =>
  `**흔들기**: 같은 달 카드 ${obj(say(ruleFact.shakeHeld()))} 손에 들고 바닥에 그 달이 없을 때, 그 가운데 하나를 내면서 나머지 ${obj(say(ruleFact.shakeShown()))} 상대에게 보여 주는 것이에요. 상대가 흔들면 나도 그 카드를 보게 돼요.`;
const REVEALED =
  "상대가 흔들어 보인 카드는 상대 손패에 남아 있지만, 앞면을 이미 보았으니 보이는 카드로 쳐요.";
const deckText = (say: Say) =>
  `화투 카드는 모두 ${say(ruleFact.total())}이고, 달마다 ${say(ruleFact.perMonth())}씩이에요.`;
const COUNT_RULE =
  "그래서 어느 달의 못 본 카드 장수는, 그 달 카드 장수에서 내 손패·바닥·나와 상대의 먹은 패·상대가 흔들어 보인 카드에 보이는 그 달 카드를 모두 뺀 수예요.";
const gwangText = (say: Say) =>
  `**광**은 光 글자가 적힌 카드예요. ${GWANG_IDS.map((id) => monthName(say, monthOf(id))).join("·")}에 한 장씩, 모두 ${copula(say(ruleFact.gwangTotal()))}. 못 본 광 장수도 같은 셈으로, 광 장수에서 내 손패·바닥·나와 상대의 먹은 패·상대가 흔들어 보인 카드에 보이는 광을 모두 빼요.`;

/* ───────────────────────── 문제 글 ───────────────────────── */

const monthName = (say: Say, m: Month) => say(quizFact.month(m));

/** 상대 손패·더미 장수(확률 문제는 물음에 보인다) */
function countsLine(scene: CountScene, say: Say): string {
  return `상대 손패는 ${say(quizFact.opp(scene))}, 더미는 ${copula(say(quizFact.deck(scene)))}.`;
}

/** 물음 끝 문장. `m`은 부를 때마다 묻는 달 이름을 근거 항목으로 낸다 */
const ASK_TEXT: Record<
  Exclude<Asked, "heldFromNone">,
  (m: () => string) => string
> = {
  left: (m) => `아직 못 본 ${m()} 카드는 몇 장일까요?`,
  gwang: () => "아직 못 본 광은 몇 장일까요?",
  unseen: () => "못 본 카드는 모두 몇 장일까요?",
  flip: (m) => `다음에 뒤집을 카드가 ${m()}일 확률은 얼마일까요?`,
  held: (m) => `상대가 손패에 ${m()} 카드를 하나라도 쥐었을 확률은 얼마일까요?`,
  none: (m) =>
    `상대가 손패에 ${m()} 카드를 하나도 쥐지 않았을 확률은 얼마일까요?`,
};

function questionOf(q: CountQuiz, say: Say): string {
  const { scene, asked } = q;
  const lines = ["맞고에서 내 차례를 시작할 때 내 자리에서 보이는 카드예요."];
  if ((scene.revealed ?? []).length > 0)
    lines.push(
      "상대는 앞에서 흔들기를 했고, 그림의 흔들어 보인 카드는 지금도 상대 손패에 있어요.",
    );
  if (isProbability(asked) || asked === "unseen")
    lines.push(countsLine(scene, say));
  const m = () => monthName(say, monthAsked(q));
  if (asked === "heldFromNone")
    lines.push(
      `상대가 손패에 ${m()} 카드를 하나도 쥐지 않았을 확률은 ${about(countWith(scene, FULL).none(monthAsked(q)))}${copula(say(quizFact.percent(scene, monthAsked(q), "none")))}. 그러면 하나라도 쥐었을 확률은 얼마일까요?`,
    );
  else lines.push(ASK_TEXT[asked](m));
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

/** 「광은 모두 **5장**이에요. 광은 내 먹은 패에 **1장** … 보여요. 그래서 못 본 광은 **3장**이에요.」 */
function gwangLine(scene: CountScene, say: Say): string {
  const parts = WHERES.filter((w) =>
    cardsAt(scene, w).some((id) => GWANG_IDS.includes(id)),
  ).map((w) => `${PLACE_NAME[w]}에 ${say(quizFact.gwangSeen(scene, w))}`);
  const head = `광은 모두 ${copula(say(ruleFact.gwangTotal()))}.`;
  const seen =
    parts.length === 0
      ? "보이는 광은 없어요."
      : `광은 ${subj(parts.join(", "))} 보여요.`;
  return `${head} ${seen} 그래서 못 본 광은 ${copula(say(quizFact.gwangLeft(scene)))}.`;
}

/** 못 본 카드 장수: 상대 손패(흔들어 보인 카드를 뺀 것)와 더미를 더한 것 */
function unseenLine(scene: CountScene, say: Say): string {
  const opp = say(quizFact.opp(scene));
  const deck = say(quizFact.deck(scene));
  const total = copula(say(quizFact.unseen(scene)));
  if ((scene.revealed ?? []).length === 0)
    return `못 본 카드는 상대 손패 ${wa(opp)} 더미 ${obj(deck)} 더한 ${total}.`;
  return `못 본 카드는 상대 손패 ${opp}에서 흔들어 보인 ${obj(say(quizFact.revealedCount(scene)))} 빼고 더미 ${obj(deck)} 더한 ${total}.`;
}

/** 상대 손패 가운데 내가 모르는 카드 */
function hiddenLine(scene: CountScene, say: Say): string {
  const hidden = say(quizFact.hidden(scene));
  if ((scene.revealed ?? []).length === 0)
    return `상대 손패 ${topic(hidden)} 모두 내가 모르는 카드예요.`;
  return `상대 손패 가운데 흔들어 보인 카드는 알고 있으니, 내가 모르는 카드는 ${copula(hidden)}.`;
}

function explainOf(q: CountQuiz, say: Say): string {
  const { scene } = q;
  const v = countWith(scene, FULL);
  switch (q.asked) {
    case "left":
      return seenLine(scene, monthAsked(q), say);
    case "gwang":
      return gwangLine(scene, say);
    case "heldFromNone": {
      const m = monthAsked(q);
      return [
        `하나라도 쥐었을 확률은 ${say(ruleFact.certain())}에서 물음의 하나도 쥐지 않았을 확률 ${obj(`${about(v.none(m))}${say(quizFact.percent(scene, m, "none"))}`)} 빼서 ${about(v.held(m))}${copula(say(quizFact.percent(scene, m, "held")))}.`,
        "카드마다 쥐었을 확률을 더하면 둘 이상 쥔 경우를 여러 번 세게 돼요.",
      ].join(" ");
    }
    case "unseen": {
      const parts = WHERES.filter((w) => cardsAt(scene, w).length > 0).map(
        (w) => `${PLACE_NAME[w]} ${say(quizFact.place(scene, w))}`,
      );
      return [
        `보이는 카드는 ${copula(parts.join(", "))}.`,
        `화투 ${say(ruleFact.total())}에서 이것을 모두 빼면 못 본 카드는 ${copula(say(quizFact.unseen(scene)))}.`,
        unseenLine(scene, say),
      ].join(" ");
    }
    case "flip": {
      const m = monthAsked(q);
      const p = v.flip(m);
      return [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        `다음에 뒤집을 카드가 ${monthName(say, m)}일 확률은 못 본 ${monthName(say, m)} 카드를 못 본 카드로 나눈 ${say(quizFact.fraction(scene, m))}, ${about(p)}${copula(say(quizFact.percent(scene, m, "flip")))}.`,
      ].join(" ");
    }
    case "none":
    case "held": {
      const m = monthAsked(q);
      const none = v.none(m);
      const lines = [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        hiddenLine(scene, say),
        `상대가 ${monthName(say, m)} 카드를 하나도 쥐지 않았을 확률은, 그 카드를 하나씩 뒤집어 본다고 생각하고 ${monthName(say, m)} 카드가 아닐 확률을 곱한 ${say(quizFact.chain(scene, m))}, ${about(none)}${copula(say(quizFact.percent(scene, m, "none")))}.`,
      ];
      if (q.asked === "held")
        lines.push(
          `그래서 하나라도 쥐었을 확률은 ${say(ruleFact.certain())}에서 하나도 쥐지 않았을 확률을 빼서 ${about(v.held(m))}${copula(say(quizFact.percent(scene, m, "held")))}.`,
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
    // 장수·확률 보기는 정답과 틀린 셈이 낸 값을 작은 값부터 둔 차례 있는 보기다(화면은 원래 차례나 거꾸로)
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
  concept: CountConcept,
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
 * 고정 씨앗으로 둔 맞고 판(흔들기 포함, 폭탄 없음)에서 내 차례를 시작할 때 본 장면. 문제는 개념 짝·이름 붙은 틀린 셈·지름길 기준을
 * 지나는 것으로 골랐다(시험이 같은 함수로 다시 본다). 48장을 모두 쓰는지, 달마다 먹은 패가 짝이 맞는지, 두 사람 모두 고 기준
 * 아래인지, 흔들기가 판의 흐름과 맞는지 시험이 엔진과 화투 공용 판정으로 본다
 */
const scene = (
  hand: string,
  before: 0 | 1,
  floor: string,
  mine: string,
  theirs: string,
  revealed = "",
): CountScene => {
  const ids = (s: string) => (s === "" ? [] : s.split(" "));
  return {
    hand: ids(hand),
    before,
    floor: ids(floor),
    captured: [ids(mine), ids(theirs)],
    ...(revealed === "" ? {} : { revealed: ids(revealed) }),
  };
};

/**
 * 문제 장면 모두(시험이 실제 판에서 나올 수 있는지 본다).
 * 줄마다 내 손패 · 이번 바퀴에 상대가 먼저 냈는지 · 바닥 · 내 먹은 패 · 상대 먹은 패 · 상대가 흔들어 보인 카드
 */
export const COUNT_SCENES = {
  l1: scene(
    "11q 05p",
    0,
    "08q 10q 05q 07a 07r 07q 11d 12a",
    "08a 08g 01g 01q 05a 05r 02p 02q 04a 04r 06p 06r",
    "10p 10a 11p 11g 06a 06q 03p 03r 04p 04q 09q 09a 12r 12g 02a 02r 03q 03g 09p 09r",
  ),
  l2: scene(
    "11p 12a 06q 02a 04q 07a",
    0,
    "04a 04p 12r 02q 06p 03r 08p 11d",
    "09r 09a 10p 10r",
    "03g 03p 11q 11g 09q 09p 07q 07r 01q 01r 05p 05a",
  ),
  l3: scene(
    "05q 10p 11d 12g",
    1,
    "01q 01g 12d 10q 02r 09a 08a 11q",
    "06a 06q 11p 11g 12r 12a 02q 02a 07q 07r 04r 04p 09q 09r 04a 04q 08g 08p 05a 05r",
    "07p 07a 03q 03p 06p 06r",
  ),
  l4: scene(
    "11d 09q 11p 07r 08g 03g 09p 12d 02q",
    0,
    "11q 11g 05p 10q 05a 05q 04r 06a",
    "01p 01q",
    "08p 08q",
  ),
  l5: scene(
    "10q 04a 08a 10a 07p 04p 08p",
    1,
    "03r 01q 07q 01p 02r 10p 11d 06q",
    "02q 02a 06a 06r 09q 09r",
    "12g 12a 05a 05q 08g 08q 11q 11g",
    "11p",
  ),
  l6: scene(
    "02q 01r 04a 03p 10p 05p 03r 08q 04p",
    1,
    "05q 07p 03q 05a 06a 07r 06r 09q 10a 12d",
    "",
    "11q 11p 08a 08g",
  ),
  l7: scene(
    "01r 03g 12r 09p 08g 10q 08a 01g 07p 03r",
    0,
    "10p 06p 03p 07a 04p 07r 04q 07q",
    "",
    "",
  ),
  l8: scene(
    "08g 12a 10r 11d 12r",
    1,
    "07q 10q 05a 05q 05p 12d 04a 03g 11g 08q 08p 08a",
    "09r 09a 09p 09q 10a 10p 02q 02p",
    "06a 06q 11p 11q 06r 06p 07a 07r 01r 01p",
  ),
  l9: scene(
    "08q 02a 02q 04q 12d 04a 06q",
    1,
    "05q 07r 12a 07p 12r 11p 02r 09q",
    "09a 09p 11q 11d 03g 03r",
    "08p 08g 05p 05r 01q 01g 10q 10r",
  ),
  l10: scene(
    "11d 09r 07r 07p 05q 04p 07a 06a",
    1,
    "10a 01p 06q 10r 12r 08q",
    "03q 03g 04q 04a",
    "12a 12d 11g 11p 05p 05r 02r 02p",
  ),
  l11: scene(
    "05q 02r 03r 01p 09a 08q 12g 08g 08p",
    1,
    "04q 01g 04a 10q",
    "11g 11q 06p 06q",
    "07a 07r 11d 11p 09q 09r",
  ),
  l12: scene(
    "03p 12d 10r 11p 07q 01p 08q 03r 02r 05a",
    1,
    "08a 12g 11g 10q 12r 07a 10a 05p 02a 04q",
    "",
    "",
  ),
  l13: scene(
    "04q 09q 01q 06a 02r 03p 12a",
    1,
    "02q 02a 12g 02p 12r 06p 01g 04r",
    "11g 08g 08a 09a 09p",
    "05a 05p 03r 03q 11q 10a 10p 08p 08q",
    "06r 06q",
  ),
  l14: scene(
    "06p 01q 02q 12r 09r 09p 07r 07q",
    1,
    "09a 06a 03r 10a 01p 02r",
    "04q 04r",
    "08a 08p 05r 05p 11d 11g 12g 12a 06r 06q",
  ),
  l15: scene(
    "07a 06p 04r 09a 11q 05a 04a 01q 10a 05p",
    0,
    "08q 08g 07r 03r 11g 05r 03g 02q",
    "",
    "",
  ),
  l16: scene(
    "11q 02r 01g 02a 08g 06a 04p 05r 09a",
    0,
    "09r 04q 09q 11p 12d 02p 08a 05p 06q 07p",
    "",
    "03r 03p",
  ),
  r1: scene(
    "04p 05q 04a 07q 10q 10a 06a 02a 09p",
    0,
    "07r 07a 05p 08a 04q 12d 11d 09a",
    "01q 01g 03g 03p",
    "",
    "11p 11g",
  ),
  r2: scene(
    "09p 03p 11p 06p 09r 02r 08q 01r",
    1,
    "05p 02q 06a 02a 08p 04p 03r 07p",
    "11g 11d 12a 12g 12r 12d",
    "10a 10q 09a 09q",
    "08a 08g",
  ),
  r3: scene(
    "02a 04r 09a 05r 07q 03p 10a 01p",
    1,
    "05a 10p 08a 05p 09p 08p 10r 01r 04q 02r 06r 07p",
    "12r 12d 03g 03q 06a 06p",
    "",
    "01q 01g",
  ),
  r4: scene(
    "08q 10p 12d 05p 01q",
    0,
    "03p 05a 11q 09r 07q 02a",
    "09q 09p 08p 08a 07a 07r 01p 01r 04a 04q 04p",
    "12r 12a 10a 10r 04r 03r 03q 02q 02r 06r 06q",
    "11g 11p",
  ),
  r5: scene(
    "06p 08g 02q 01q 12d 07q 03r 12r",
    1,
    "06a 06q 03g 08q 01r 07p 05r 10a",
    "02a 02r 09r 09a 04q 04a",
    "07r 07a 11p 11g",
    "04r 04p",
  ),
  r6: scene(
    "02a 04r 05r 07q 03p 10a 01p",
    1,
    "05a 08a 05p 08p 10r 01r 04q 07p",
    "12r 12d 03g 03q 06a 06p 06q 06r 09a 09p",
    "02q 02r 10q 10p",
    "01q 01g",
  ),
  s15: scene(
    "06p 08g 03p",
    1,
    "05p 02p 12g 09p 08q 04p",
    "01p 01g 12a 12d 01r 01q 05a 05r 10r 10a 04a 04r 08p 08a",
    "07r 07p 11d 11p 10p 10q 02a 02q 11g 11q 09q 09r 07q 07a 06q 06a 03q 03r",
    "03g",
  ),
  s16: scene(
    "03q 10r 12d 09p 01p 06p 01g 03r",
    1,
    "05p 01q 08q 12a 05r 11d 09r 06a 04a 07r",
    "07p 07q",
    "08p 08a 04r 04p 02p 02q",
    "09a 09q",
  ),
  s17: scene(
    "09p 05q 04q 12d 12g 01r 01p 06q 02a 01g",
    0,
    "08a 02p 06r 05r 11d 06a 03r 03g",
    "",
    "",
  ),
  s18: scene(
    "06p 09r 07p",
    1,
    "12r 09a 02a 04p 07a 10r",
    "09p 09q 04q 04a 10p 10a 05a 05p 03g 03p 07r 07q 03r 03q",
    "05r 05q 02r 02p 08q 08p 11g 11p 01r 01p 06q 06r 08g 08a 11q 11d 12g 12a",
    "01g",
  ),
  s19: scene(
    "07q 08g 06r 07a 03r 11g",
    0,
    "08a 08p 06q 06a 10p 10r 07r 01r",
    "01q 02a 02p 04p 09r 09q 05r 05a",
    "04r 03g 03q 11p 11q 12d 12a 01p",
  ),
  s20: scene(
    "04p 11g 07q 08a 08p 06q",
    0,
    "05p 02r 05r 09a 11q 07r 08g 06a",
    "11d 10r 10a",
    "07p 07a 01q 01g 12r 12g 02p 02a 01r 01p 03q 03r 11p",
  ),
  s21: scene(
    "12g 12a",
    0,
    "01q 02a",
    "08a 08g 03q 08p 08q 07a 07p 06r 06p 09a 09r 05p 05q 07r 07q 11d 11q 11g 11p",
    "05a 05r 06q 06a 09p 01g 01r 02q 02p 03r 03g 09q 10q 10r 03p 04r 04q 10p 10a",
  ),
  s22: scene(
    "01g 09r 12d 12g",
    0,
    "07p 07r 07a 01r 12a 04q 03p 02p 05a 10r",
    "11q 11p 05p 05r 02a 02q 11g 11d 08q 09a 09p",
    "08a 08p 08g 04r 04a 06a 06p 10p 10a 03g 03r",
  ),
  s23: scene(
    "06a 07p 01p",
    0,
    "07a 11g 04q 02q 06r 06p 06q 12d",
    "07r 05q 05p 10p 10q 02r 02p 03r 03g 04a 04r 09r 09q",
    "12a 12r 08g 08q 01r 01q 10a 10r 08p 08a 07q 09a 09p 03q 03p",
    "11d 11p",
  ),
  s24: scene(
    "05a 06p 03p 11g 05q 04p 08p",
    1,
    "11q 11d 02p 06a 03q 06r 07q 12d 05r 04q",
    "08a 08g 10a 10q",
    "01g 01r 04a 04r 12r 12a 09r 09p",
  ),
  s25: scene(
    "06q 10r 02p 01g 03q 06a 08p",
    1,
    "07p 10p 06r 08a 11q 01r 03p 12g",
    "04r 04a 09a 12a 12r 07a 07q",
    "05p 05a 05q 05r 09q 02q 02a",
    "11d 11g",
  ),
  s26: scene(
    "08p 02r",
    0,
    "04q 04r 04p 05a 07p 12a",
    "10a 10p 03p 03q 03r 03g 01p 09r 09p 01q 01g 06r 06p 10r 10q",
    "01r 05r 05q 06q 06a 08q 08g 11g 11q 07a 07q 12d 12r 09a 09q 11p 11d 02a 02q",
    "02p",
  ),
  s27: scene(
    "12g 11q 08a",
    0,
    "07a 07r 05q 08p 03r 06r 02p 11p",
    "11g 11d 10a 10r 03g 03q 02q 02r 04q 04r 01g 01p 10p 10q",
    "04p 04a 08q 08g 06q 06p 01q 01r 09r 09q 05p 05r 12d 12r",
  ),
  s28: scene(
    "02q 11p 11g 05r",
    1,
    "10q 12a 09a 01r 01g 01q 04p 04a 04q 07r",
    "05q 05p 09p 09q 03p 11q 11d 02p 02r 06p 06a 03q 03g",
    "03r 12r 12d 08a 08p 08g 08q 07q 07a 06q 06r",
  ),
  s29: scene(
    "12g 02p 03r 09p 10p 09a 10q",
    1,
    "06r 06q 11q 10a 11g 12d 02r 09q 05a 03q",
    "07r 08a 08q",
    "04r 04a 05p 05r 01q 01r 07p 04p 04q",
  ),
  s30: scene(
    "04p 12r 01g",
    0,
    "12a 01p 04a 06r",
    "12g 12d 07a 07q 05p 05r 09p 09q 10p 10a 11q 11p 08q 08g 08a 08p 03q 02p 02q",
    "11d 11g 03g 10r 10q 05q 05a 09r 09a 01r 01q 04q 04r",
  ),
} satisfies Record<string, CountScene>;
const S = COUNT_SCENES;

/* ───────────────────────── 못 본 카드 세기(G10) ───────────────────────── */

function leftLesson(): CountLesson {
  return {
    id: "count-left",
    title: "못 본 카드 세기",
    summary: "달마다 아직 못 본 카드가 몇 장인지 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "보이는 카드와 못 본 카드",
        body: [PLACES, EAT, MATGO, deckText(say), UNSEEN],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "흔들어 보인 카드",
        body: [shakeText(say), REVEALED, COUNT_RULE],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "못 본 광",
        body: [gwangText(say)],
      })),
      quiz("theirs", "left", S.l1, 6),
      quiz("theirs", "gwang", S.l2),
      quiz("revealed", "gwang", S.r1),
      quiz("floor", "left", S.l3, 2),
      quiz("hand", "left", S.l4, 3),
      quiz("revealed", "gwang", S.r2),
      quiz("theirs", "gwang", S.l5),
      quiz("theirs", "gwang", S.l6),
      quiz("hand", "gwang", S.l7),
      quiz("revealed", "gwang", S.r3),
      quiz("floor", "left", S.l8, 4),
      quiz("theirs", "gwang", S.l9),
      quiz("theirs", "gwang", S.l10),
      quiz("revealed", "gwang", S.r4),
      quiz("hand", "left", S.l11, 8),
      quiz("floor", "gwang", S.l12),
      quiz("theirs", "left", S.l13, 11),
      quiz("theirs", "gwang", S.l14),
      quiz("revealed", "left", S.r5, 4),
      quiz("floor", "gwang", S.l15),
      quiz("hand", "gwang", S.l16),
      quiz("revealed", "gwang", S.r6),
    ],
  };
}

/* ───────────────────────── 확률(G11) ───────────────────────── */

function oddsLesson(): CountLesson {
  return {
    id: "count-odds",
    title: "뒤집을 카드와 상대 손패의 확률",
    summary: "못 본 카드로 다음 뒤집을 카드와 상대가 쥔 카드의 확률을 셈한다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "못 본 카드는 어디에",
        body: [
          PLACES,
          EAT,
          MATGO,
          deckText(say),
          UNSEEN,
          shakeText(say),
          REVEALED,
          COUNT_RULE,
          "못 본 카드는 상대 손패와 더미에 나뉘어 있어요. 상대가 흔들어 보인 카드는 상대 손패에 있지만 이미 보았으니, 상대 손패 가운데 내가 모르는 카드는 흔들어 보인 카드를 뺀 나머지예요. 그래서 못 본 카드 장수는 상대 손패에서 흔들어 보인 카드를 뺀 장수에 더미 장수를 더한 것과 같아요. 흔들기가 없으면 상대 손패 장수와 더미 장수를 더한 것이에요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "다음에 뒤집을 카드",
        body: [
          `어떤 일이 일어날 가능성을 ${say(ruleFact.never())}부터 ${say(ruleFact.certain())}까지로 나타낸 것을 **확률**이라고 해요. 분수로 셈한 확률에 ${obj(say(ruleFact.hundred()))} 곱하면 %로 적은 값이 돼요. 이 단원은 소수점 아래를 반올림해 적어요.`,
          "카드는 섞어서 나눴고, 내 자리에서는 못 본 카드 하나하나가 상대 손패에 있는지 더미의 어디에 있는지 알 수 없어요. 그래서 못 본 카드는 상대 손패와 더미에 고르게 섞여 있다고 봐요. 이 단원은 내 자리에서 보이는 카드만으로 셈하고, 상대가 어떤 카드를 냈는지 보고 손패를 짐작하는 것은 넣지 않아요.",
          "그 달 카드가 더미에 몇 장 있는지는 모르니, 못 본 카드 어느 것이든 더미 맨 위에 있을 가능성이 같다고 보고 셈해요. 그래서 다음에 뒤집을 카드가 어느 달일 확률은, 못 본 그 달 카드 장수를 못 본 카드 장수로 나눈 것이에요. 더미 장수로 나누지 않아요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "상대가 쥐었을 확률",
        body: [
          "상대가 어느 달 카드를 하나도 쥐지 않았을 확률은, 앞의 가정대로 상대 손패 가운데 내가 모르는 카드를 하나씩 뒤집어 본다고 생각하고 셈해요. 첫 카드가 그 달이 아닐 확률은, 못 본 카드 가운데 그 달이 아닌 장수를 못 본 카드 장수로 나눈 분수예요. 이런 분수를 내가 모르는 카드 장수만큼 곱해요.",
          "하나를 뒤집어 볼 때마다 못 본 카드도, 그 달이 아닌 카드도 하나씩 줄어요. 그래서 다음에 곱하는 분수는 위아래가 하나씩 줄어요. 첫 분수를 거듭 곱하면 틀려요.",
          `상대가 그 달 카드를 하나라도 쥐었을 확률은 ${say(ruleFact.certain())}에서 하나도 쥐지 않았을 확률을 빼요. 카드마다의 확률을 더하지 않아요. 둘 이상 쥔 경우를 여러 번 세게 되기 때문이에요.`,
        ],
      })),
      quiz("unseen-hands", "unseen", S.s30),
      quiz("revealed", "held", S.s15, 4),
      quiz("at-least-one", "heldFromNone", S.s16, 6),
      quiz("unseen-hands", "unseen", S.s17),
      quiz("revealed", "none", S.s18, 12),
      quiz("at-least-one", "heldFromNone", S.s19, 4),
      quiz("no-replace", "held", S.s20, 2),
      quiz("no-replace", "none", S.s21, 12),
      quiz("unseen-hands", "unseen", S.s22),
      quiz("revealed", "none", S.s23, 2),
      quiz("at-least-one", "heldFromNone", S.s24, 3),
      quiz("at-least-one", "heldFromNone", S.s25, 10),
      quiz("revealed", "held", S.s26, 4),
      quiz("unseen-hands", "flip", S.s27, 5),
      quiz("no-replace", "none", S.s28, 5),
      quiz("no-replace", "none", S.s29, 6),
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
