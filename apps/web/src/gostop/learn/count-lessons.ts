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
import { copula, obj, subj, topic, wa } from "@/lib/josa";

import {
  type Asked,
  type CountConcept,
  type CountFact,
  type CountQuiz,
  type CountScene,
  cardsAt,
  countAnswer,
  countWith,
  exactPercent,
  FULL,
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

/* ───────────────────────── 문제 글 ───────────────────────── */

const monthName = (say: Say, m: Month) => say(quizFact.month(m));

/** 상대 손패·더미 장수(확률 문제는 물음에 보인다) */
function countsLine(scene: CountScene, say: Say): string {
  return `상대 손패는 ${say(quizFact.opp(scene))}, 더미는 ${copula(say(quizFact.deck(scene)))}.`;
}

/** 물음 끝 문장. `m`은 부를 때마다 묻는 달 이름을 근거 항목으로 낸다 */
const ASK_TEXT: Record<Asked, (m: () => string) => string> = {
  left: (m) => `아직 못 본 ${m()} 카드는 몇 장일까요?`,
  unseen: () => "못 본 카드는 모두 몇 장일까요?",
  flip: (m) => `다음에 뒤집을 카드가 ${m()}일 확률은 얼마일까요?`,
  ppeok: () => "뻑이 날 확률은 얼마일까요?",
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
  if (asked !== "left") lines.push(countsLine(scene, say));
  const m = () => monthName(say, monthAsked(q));
  if (asked === "ppeok")
    lines.push(
      `내 손패의 ${m()} 카드를 내서 바닥의 같은 달 카드를 먹으려 해요. 뒤집을 카드도 같은 달이면 뻑이에요.`,
    );
  lines.push(ASK_TEXT[asked](m));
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

const about = (p: number) => (exactPercent(p) ? "" : "약 ");

function explainOf(q: CountQuiz, say: Say): string {
  const { scene } = q;
  const v = countWith(scene, FULL);
  switch (q.asked) {
    case "left":
      return seenLine(scene, monthAsked(q), say);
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
    case "flip":
    case "ppeok": {
      const m = monthAsked(q);
      const p = v.flip(m);
      const what =
        q.asked === "ppeok"
          ? `뒤집을 카드가 ${monthName(say, m)}이면 뻑이에요. 그 확률은`
          : `다음에 뒤집을 카드가 ${monthName(say, m)}일 확률은`;
      return [
        seenLine(scene, m, say),
        unseenLine(scene, say),
        `${what} 못 본 ${monthName(say, m)} 카드를 못 본 카드로 나눈 ${say(quizFact.fraction(scene, m))}, ${about(p)}${copula(say(quizFact.percent(scene, m, "flip")))}.`,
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
  const answer = countAnswer(q);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    // 장수·확률 보기는 자료가 일부러 섞어 둔 차례라 화면에서도 섞는다(공용 `tutorial/answer-slots.ts`)
    ordered: false,
    question: questionOf(q, say),
    scene: countPicture(q.scene),
    options: [...q.options],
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
  month: Month | undefined,
  options: string[],
): Quiz =>
  countQuiz({
    concept,
    asked,
    scene,
    ...(month === undefined ? {} : { month }),
    options,
  });

/* ───────────────────────── 장면 ───────────────────────── */

/*
 * 맞고 장면 다섯. 먹은 패는 달마다 짝(둘)이나 넷으로 먹은 것이고(줄마다 한 달), 바닥·손패 장수는 판의 어디쯤인지와 맞는다.
 * 두 사람 모두 고를 부르지 않고 기준 아래인지, 48장을 모두 쓰는지 시험이 엔진으로 본다
 */

/** 손패 일곱 장(넷째 바퀴) */
const EARLY: CountScene = {
  hand: ["01r", "02a", "04q", "06a", "08g", "11p", "12g"],
  floor: ["01p", "03p", "05a", "06p", "09q", "10r", "12r", "07a"],
  captured: [
    [...["03g", "03r"], ...["08a", "08p"], ...["10a", "10q"]],
    [...["04a", "04r"], ...["09a", "09r"], ...["11g", "11q"]],
  ],
};

/** 손패 여섯 장 */
const MIDDLE: CountScene = {
  hand: ["01g", "03p", "05a", "08p", "10r", "12a"],
  floor: ["01p", "04r", "08q", "09a", "11p", "12r"],
  captured: [
    [
      ...["02a", "02p"],
      ...["06r", "06p"],
      ...["03g", "03q"],
      ...["07p", "07q"],
    ],
    [
      ...["04a", "04p"],
      ...["10a", "10p"],
      ...["05r", "05p"],
      ...["09r", "09p"],
      ...["11g", "11q"],
    ],
  ],
};

/** 손패 다섯 장, 이번 바퀴에 상대가 먼저 냈다 */
const LATE: CountScene = {
  hand: ["02r", "06a", "07r", "11g", "12g"],
  before: 1,
  floor: ["02q", "05p", "07a", "10p", "12d", "08a"],
  captured: [
    [
      ...["01g", "01r"],
      ...["03r", "03p"],
      ...["06r", "06p"],
      ...["09a", "09q"],
      ...["04p", "04q"],
      ...["11p", "11q"],
    ],
    [
      ...["01p", "01q"],
      ...["10a", "10q"],
      ...["03g", "03q"],
      ...["05a", "05r"],
      ...["08g", "08p"],
      ...["09r", "09p"],
    ],
  ],
};

/** 손패 다섯 장, 상대가 7월을 흔들었다(낸 7월 피는 바닥에 있다) */
const SHAKEN: CountScene = {
  hand: ["01p", "04a", "08g", "10r", "12r"],
  floor: ["07p", "02a", "05q", "11q", "03r", "09p"],
  captured: [
    [
      ...["01g", "01q"],
      ...["06a", "06p"],
      ...["08a", "08p"],
      ...["09a", "09q"],
      ...["10a", "10p"],
    ],
    [
      ...["02r", "02p"],
      ...["04r", "04p"],
      ...["05a", "05r"],
      ...["06r", "06q"],
      ...["11g", "11p"],
      ...["12g", "12a"],
    ],
  ],
  revealed: ["07a", "07r"],
};

/** 손패 넉 장, 상대가 2월을 흔들었다(낸 2월 열끗은 내가 먹었다) */
const SHAKEN_LATE: CountScene = {
  hand: ["03g", "06p", "10a", "11p"],
  floor: ["01r", "04p", "06q", "09r", "12a", "08q"],
  captured: [
    [
      ...["02a", "02q"],
      ...["05r", "05p"],
      ...["07a", "07q"],
      ...["09a", "09q"],
      ...["12g", "12r"],
      ...["03r", "03q"],
    ],
    [
      ...["01g", "01p"],
      ...["04a", "04q"],
      ...["05a", "05q"],
      ...["08g", "08a"],
      ...["10r", "10p"],
      ...["11g", "11d"],
      ...["07r", "07p"],
    ],
  ],
  revealed: ["02r", "02p"],
};

/** 문제 장면 모두(시험이 실제 판에서 나올 수 있는지 본다) */
export const COUNT_SCENES = {
  EARLY,
  MIDDLE,
  LATE,
  SHAKEN,
  SHAKEN_LATE,
} as const;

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
      quiz("hand", "left", MIDDLE, 5, ["2장", "1장", "0장", "3장"]),
      quiz("floor", "left", SHAKEN, 3, ["4장", "2장", "3장", "1장"]),
      quiz("theirs", "left", LATE, 1, ["2장", "1장", "3장", "0장"]),
      quiz("revealed", "left", SHAKEN, 7, ["1장", "3장", "2장", "0장"]),
      quiz("hand", "left", EARLY, 2, ["4장", "3장", "2장", "1장"]),
      quiz("floor", "left", MIDDLE, 12, ["3장", "1장", "2장", "4장"]),
      quiz("theirs", "left", MIDDLE, 9, ["3장", "2장", "0장", "1장"]),
      quiz("revealed", "left", SHAKEN_LATE, 2, ["2장", "1장", "0장", "4장"]),
      quiz("hand", "left", MIDDLE, 1, ["2장", "3장", "4장", "1장"]),
      quiz("floor", "left", LATE, 5, ["0장", "2장", "1장", "3장"]),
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
          "**뻑**: 낸 카드로 바닥 카드 하나를 먹으려는데 뒤집은 카드도 같은 달이라, 낸 카드·바닥 카드·뒤집은 카드가 모두 바닥에 남는 것이에요. 그래서 뻑이 날 확률은 뒤집을 카드가 낸 카드와 같은 달일 확률이에요.",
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
      quiz("mixed", "unseen", MIDDLE, undefined, [
        "12장",
        "24장",
        "18장",
        "6장",
      ]),
      quiz("flip-ratio", "flip", EARLY, 7, ["8%", "21%", "14%", "30%"]),
      quiz("mixed", "flip", LATE, 2, ["22%", "15%", "8%", "31%"]),
      quiz("no-replace", "none", LATE, 4, ["51%", "46%", "38%", "100%"]),
      quiz("at-least-one", "held", LATE, 7, ["54%", "62%", "46%", "15%"]),
      quiz("flip-ratio", "ppeok", { ...SHAKEN_LATE, play: "06p" }, undefined, [
        "8%",
        "27%",
        "40%",
        "20%",
      ]),
      quiz("mixed", "unseen", SHAKEN, undefined, [
        "15장",
        "10장",
        "13장",
        "20장",
      ]),
      quiz("no-replace", "none", MIDDLE, 3, ["67%", "71%", "33%", "94%"]),
      quiz("revealed-hand", "held", SHAKEN_LATE, 6, [
        "67%",
        "38%",
        "20%",
        "62%",
      ]),
      quiz("at-least-one", "held", EARLY, 5, ["100%", "43%", "27%", "73%"]),
      quiz("flip-ratio", "flip", SHAKEN, 3, ["30%", "8%", "15%", "23%"]),
      quiz("no-replace", "held", MIDDLE, 7, ["51%", "67%", "57%", "43%"]),
      quiz("revealed-hand", "held", SHAKEN, 1, ["38%", "8%", "23%", "77%"]),
      quiz("at-least-one", "held", SHAKEN, 3, ["69%", "58%", "42%", "80%"]),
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
