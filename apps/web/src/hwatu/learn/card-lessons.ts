/*
 * 화투패 익히기 단원(docs/60-curriculum-gostop.md 0단계). 고스톱·민화투·나이롱뽕 배우기 목록 맨 앞에 같은 단원을 둔다.
 * - 고스톱·민화투: 화투 열두 달 · 광·열끗·띠·피 · 이름 있는 카드 · 같은 달 짝 찾기(바닥에서)
 * - 나이롱뽕: 화투 열두 달(끝에 「달 숫자가 곧 카드 값」 한 쪽) · 손패에서 짝 찾기(바닥이 없는 게임의 꼴)
 * 같은 id의 단원은 진도를 함께 쓴다(hwatu/learn/kit.tsx). 퀴즈 정답은 card-quiz.ts의 판정(`answerIndex`)이 정하고,
 * 글 속 숫자는 근거 항목(`CardFact`)이 채운다(card-lessons.test.ts가 다시 센다).
 */
import { cardOf, HWATU_DECK, type Month } from "@game/hwatu";

import { copula, josaOf, subj, topic, wa } from "@/lib/josa";
import type { Lesson } from "@/tutorial/types";

import {
  type Answer,
  type Ask,
  answerIndex,
  type CardConcept,
  type CardFact,
  type CardQuiz,
  type CardSet,
  cardsIn,
  engineBundle,
  engineNeed,
  type KindLabel,
  MONTHS,
  monthList,
  monthsIn,
  PICTURED,
  TAGS,
  type Tag,
  tagOf,
  toldCard,
} from "./card-quiz";

/* ───────────────────────── 그림 ───────────────────────── */

export interface PictureCard {
  id: string;
  /** 보기 글자(가·나…) */
  tag?: Tag;
  /** 왼쪽 위 달 숫자를 가린다 */
  hideMonth?: boolean;
}

export interface PictureRow {
  /** 줄 이름(「3월 벚꽃」, 「손패」) */
  label?: string;
  cards: PictureCard[];
}

/** 설명·퀴즈에 보이는 카드 그림. `secret`이면 화면 읽기 이름에 카드 이름(답)을 넣지 않는다 */
export interface HwatuPicture {
  rows: PictureRow[];
  secret?: boolean;
}

/** 설명·퀴즈만 있는 단원(미션이 없어 판 화면·사건·행동은 쓰지 않는다) */
export type CardLesson = Lesson<unknown, unknown, HwatuPicture, unknown>;
type Step = CardLesson["steps"][number];
type Explain = Extract<Step, { kind: "explain" }>;
type Quiz = Extract<Step, { kind: "quiz" }>;

/* ───────────────────────── 근거 항목 ───────────────────────── */

type Say = (fact: CardFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const STEP_FACTS = new Map<Step, CardFact[]>();
/** 퀴즈 단계의 판정 자료 */
export const STEP_QUIZ = new Map<Step, CardQuiz>();

function collect<T extends Step>(make: (say: Say) => T): T {
  const facts: CardFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldCard(fact);
  });
  STEP_FACTS.set(made, facts);
  return made;
}

const perMonth = () => HWATU_DECK.length / MONTHS.length;
const fact = {
  total: (): CardFact => ({ kind: "total", shown: `${HWATU_DECK.length}장` }),
  span: (): CardFact => ({
    kind: "span",
    shown: `${Math.min(...MONTHS)}월부터 ${Math.max(...MONTHS)}월까지`,
  }),
  perMonth: (): CardFact => ({ kind: "perMonth", shown: `${perMonth()}장` }),
  floorMax: (): CardFact => ({
    kind: "floorMax",
    shown: `${perMonth() - 1}장`,
  }),
  count: (set: CardSet): CardFact => ({
    kind: "count",
    set,
    shown: `${cardsIn(set).length}장`,
  }),
  monthsOf: (set: CardSet): CardFact => ({
    kind: "monthsOf",
    set,
    shown: monthList(monthsIn(set)),
  }),
  monthsWithout: (set: CardSet): CardFact => ({
    kind: "monthsWithout",
    set,
    shown: monthList(MONTHS.filter((m) => !monthsIn(set).includes(m))),
  }),
  month: (month: Month): CardFact => ({
    kind: "month",
    month,
    shown: `${month}월`,
  }),
  range: (from: Month, to: Month): CardFact => ({
    kind: "range",
    from,
    to,
    shown: `${from}월부터 ${to}월까지`,
  }),
  bundle: (): CardFact => ({ kind: "bundle", shown: `${engineBundle()}장` }),
  need: (): CardFact => ({ kind: "need", shown: `${engineNeed()}장` }),
  held: (hand: readonly string[], month: Month): CardFact => ({
    kind: "held",
    hand,
    month,
    shown: `${hand.filter((id) => cardOf(id).month === month).length}장`,
  }),
};

/** 굵은 글씨 표시를 뺀 글(그림 줄 이름) */
const plain = (text: string) => text.replace(/\*\*/g, "");

/** 달 한 줄: 「3월 벚꽃」 이름과 그 달 카드 모두 */
function monthRow(month: Month, say: Say): PictureRow {
  return {
    label: plain(say(fact.month(month))),
    cards: HWATU_DECK.filter((c) => c.month === month).map((c) => ({
      id: c.id,
    })),
  };
}

const row = (label: string, ids: readonly string[]): PictureRow => ({
  label,
  cards: ids.map((id) => ({ id })),
});
const idsOf = (set: CardSet) => cardsIn(set).map((c) => c.id);

/** 고르기 퀴즈 그림: 카드마다 보기 글자 */
function tagged(
  label: string | undefined,
  cards: readonly string[],
  hideMonth = false,
): PictureRow {
  return {
    ...(label ? { label } : {}),
    cards: cards.map((id) => ({
      id,
      tag: tagOf(cards, id),
      ...(hideMonth ? { hideMonth } : {}),
    })),
  };
}

/** 「**가·다**예요」: 굵게 쓴 값 뒤에 받침에 맞는 「이에요/예요」 */
const boldIs = (value: string) => `**${value}**${josaOf(value, copula)}`;

/* ───────────────────────── 보기 글 ───────────────────────── */

export const NO_PAIR = "짝 없음";
const NONE = "없음";

/** 보기 하나를 글로(판정 자료에서 만든다) */
export function answerText(ask: Ask, answer: Answer): string {
  switch (answer.kind) {
    case "months":
      return answer.months.map((m, i) => `${TAGS[i]} ${m}월`).join(" · ");
    case "kind":
      return answer.label;
    case "month":
      return `${answer.month}월`;
    case "tags":
      if (answer.tags.length > 0) return answer.tags.join("·");
      return ask.kind === "pick" && ask.what.kind === "pair" ? NO_PAIR : NONE;
    case "monthList":
      return answer.months.length > 0 ? monthList(answer.months) : NONE;
    case "yesNo":
      return answer.yes ? "부를 수 있어요" : "부를 수 없어요";
  }
}

/** 퀴즈 한 단계. 정답 번호는 판정(`answerIndex`)이 정한다 */
function quiz(
  data: CardQuiz,
  make: (
    say: Say,
    answer: Answer,
  ) => { question: string; explain: string; scene?: HwatuPicture },
): Quiz {
  const answer = answerIndex(data);
  const step = collect<Quiz>((say) => {
    const { question, explain, scene } = make(
      say,
      data.options[answer] as Answer,
    );
    return {
      kind: "quiz",
      question,
      ...(scene ? { scene } : {}),
      options: data.options.map((o) => answerText(data.ask, o)),
      answer,
      explain,
    };
  });
  STEP_QUIZ.set(step, data);
  return step;
}

const monthsOptions = (...ms: Month[][]): Answer[] =>
  ms.map((m) => ({ kind: "months", months: m }));
const kindOptions = (...ls: KindLabel[]): Answer[] =>
  ls.map((label) => ({ kind: "kind", label }));
const tagOptions = (...ts: string[]): Answer[] =>
  ts.map((t) => ({
    kind: "tags",
    tags: t === "" ? [] : (t.split("·") as Tag[]),
  }));
const monthListOptions = (...ls: Month[][]): Answer[] =>
  ls.map((m) => ({ kind: "monthList", months: m }));
const YES_NO: Answer[] = [
  { kind: "yesNo", yes: true },
  { kind: "yesNo", yes: false },
];

/* ───────────────────────── 화투 열두 달 ───────────────────────── */

const SSARI_CLUE =
  "검은 잎이 위에서 늘어지면 흑싸리, 붉은 잎이 휘어진 가지에 붙으면 홍싸리예요.";
const oddClue = (say: Say) =>
  `붉은 오동잎은 ${say(fact.month(11))}, 번개와 북은 ${copula(say(fact.month(12)))}.`;

/** 숫자를 가린 두 카드의 달 퀴즈 */
function monthQuiz(
  concept: CardConcept,
  cards: [string, string],
  options: Month[][],
  clue?: (say: Say) => string,
): Quiz {
  return quiz(
    {
      concept,
      ask: { kind: "months", cards },
      options: monthsOptions(...options),
    },
    (say) => {
      const [a, b] = cards.map((id) => cardOf(id).month) as [Month, Month];
      return {
        question: "숫자를 가린 카드예요. 가와 나는 몇 월일까요?",
        scene: { rows: [tagged(undefined, cards, true)], secret: true },
        explain: [
          `가는 ${say(fact.month(a))}, 나는 ${copula(say(fact.month(b)))}.`,
          ...(clue ? [clue(say)] : []),
        ].join(" "),
      };
    },
  );
}

function monthsLesson(valueNote: boolean): CardLesson {
  const half = MONTHS.length / 2;
  const listPage = (ms: readonly Month[], more: (say: Say) => string[]) =>
    collect<Explain>((say) => ({
      kind: "explain",
      title: say(fact.range(ms[0] as Month, ms.at(-1) as Month)),
      body: [
        `${copula(ms.map((m) => say(fact.month(m))).join(", "))}.`,
        ...more(say),
      ],
      scene: { rows: ms.map((m) => monthRow(m, say)) },
    }));
  return {
    id: "hwatu-months",
    title: "화투 열두 달",
    summary: "카드 한 장을 보고 몇 월인지 알아본다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "달마다 같은 그림",
        body: [
          `${copula(say(fact.total()))}. ${copula(say(fact.span()))}. ${say(fact.perMonth())}씩 있어요.`,
          "카드 왼쪽 위의 **붉은 숫자**가 그 카드의 달이에요.",
          "같은 달 카드는 같은 꽃이나 나무를 바탕으로 그려요. 숫자가 가려져도 바탕 그림으로 달을 알 수 있어요.",
        ],
        scene: { rows: [monthRow(1, say), monthRow(3, say)] },
      })),
      listPage(MONTHS.slice(0, half), () => [
        "달 이름은 그 달 카드 그림에서 따온 이름이에요.",
      ]),
      listPage(MONTHS.slice(half), (say) => [
        `${topic(say(fact.month(12)))} 늘어진 버드나무(버들)에 비가 내리는 그림이에요.`,
      ]),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "헷갈리는 카드",
        body: [
          `${wa(say(fact.month(4)))} ${topic(say(fact.month(7)))} 둘 다 싸리 나무예요. ${SSARI_CLUE}`,
          `같은 달인데 바탕이 다른 카드도 있어요. ${say(fact.month(11))}에는 오동잎이 **붉은** 카드가, ${say(fact.month(12))}에는 버들 대신 **번개와 북**을 그린 카드가 있어요.`,
        ],
        scene: {
          rows: ([4, 7, 11, 12] as Month[]).map((m) => monthRow(m, say)),
        },
      })),
      monthQuiz(
        "picture",
        ["01p", "03r"],
        [
          [1, 3],
          [3, 1],
          [1, 2],
          [2, 3],
        ],
      ),
      monthQuiz(
        "picture",
        ["05r", "02a"],
        [
          [2, 5],
          [5, 2],
          [5, 6],
          [6, 2],
        ],
      ),
      monthQuiz(
        "picture",
        ["09a", "06p"],
        [
          [6, 9],
          [9, 6],
          [9, 10],
          [10, 6],
        ],
      ),
      monthQuiz(
        "picture",
        ["10p", "08g"],
        [
          [8, 10],
          [10, 8],
          [10, 1],
          [3, 8],
        ],
      ),
      monthQuiz(
        "picture",
        ["12a", "11g"],
        [
          [11, 12],
          [12, 11],
          [12, 8],
          [2, 11],
        ],
      ),
      monthQuiz(
        "ssari",
        ["07p", "04a"],
        [
          [4, 7],
          [7, 4],
          [7, 7],
          [4, 4],
        ],
        () => SSARI_CLUE,
      ),
      monthQuiz(
        "odd-picture",
        ["12d", "11d"],
        [
          [12, 11],
          [11, 12],
          [7, 11],
          [12, 6],
        ],
        oddClue,
      ),
      ...(valueNote
        ? [
            collect<Explain>(() => ({
              kind: "explain",
              title: "달 숫자가 곧 카드 값",
              body: [
                "나이롱뽕에서는 카드 왼쪽 위 붉은 숫자가 곧 그 카드의 값이에요. 판이 끝나면 손에 남은 카드 값을 더해 점수를 셈해요.",
              ],
            })),
          ]
        : []),
    ],
  };
}

/* ───────────────────────── 광·열끗·띠·피 ───────────────────────── */

function kindQuiz(concept: CardConcept, card: string, clue: string): Quiz {
  const ask: Ask = { kind: "kind", card };
  return quiz(
    {
      concept,
      ask,
      options: kindOptions("광", "열끗", "띠", "피", "쌍피"),
    },
    (_say, answer) => ({
      question: "이 카드는 어느 종류일까요?",
      scene: { rows: [{ cards: [{ id: card }] }], secret: true },
      explain: `${boldIs(answerText(ask, answer))}. ${clue}`,
    }),
  );
}

/** 그 묶음 카드에 그려진 동물·물건 */
const pictured = (set: CardSet) =>
  cardsIn(set)
    .map((c) => PICTURED[c.id]?.what)
    .filter((w): w is string => w !== undefined);

const KINDS_LESSON: CardLesson = {
  id: "hwatu-kinds",
  title: "광·열끗·띠·피",
  summary: "카드 한 장을 보고 광·열끗·띠·피와 쌍피를 가린다",
  steps: [
    collect<Explain>(() => ({
      kind: "explain",
      title: "네 갈래",
      body: [
        "카드는 그림에 따라 **광**·**열끗**·**띠**·**피**로 나뉘어요.",
        "**광**은 오른쪽 위에 붉은 원 안 「光」 표시가 있는 카드예요. 학 같은 동물이 그려져 있어도 「光」 표시가 있으면 광이에요.",
        "**열끗**은 「光」 표시 없이 동물이나 물건이 그려진 카드예요.",
        "**띠**는 긴 끈이 비스듬히 늘어진 카드예요.",
        "**피**는 꽃이나 나무 바탕만 있는 카드예요.",
        "오른쪽 위에 「쌍」 도장이 찍힌 카드도 피예요. 번개 같은 다른 그림이 있어도 피이고, 이 카드는 뒤에서 따로 봐요.",
      ],
      scene: {
        rows: [
          row("광", ["01g"]),
          row("열끗", ["02a"]),
          row("띠", ["01r"]),
          row("피", ["01p"]),
        ],
      },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "광",
      body: [
        `${copula(say(fact.count("gwang")))}. ${copula(say(fact.monthsOf("gwang")))}.`,
        `그림에는 ${subj(pictured("gwang").join("·"))} 있어요.`,
      ],
      scene: { rows: [row("광", idsOf("gwang"))] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "열끗",
      body: [
        `${copula(say(fact.count("animal")))}. 그림은 ${copula(pictured("animal").join("·"))}.`,
      ],
      scene: { rows: [row("열끗", idsOf("animal"))] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "띠",
      body: [
        `${copula(say(fact.count("ribbon")))}. ${copula(say(fact.monthsWithout("ribbon")))}.`,
      ],
      scene: { rows: [row("띠", idsOf("ribbon"))] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "피와 쌍피",
      body: [
        `${copula(say(fact.count("pi")))}.`,
        "피 가운데 오른쪽 위에 금테 두른 검은 도장 「쌍」이 찍힌 카드를 **쌍피**라고 해요.",
        `${copula(say(fact.count("ssangpi")))}. ${copula(say(fact.monthsOf("ssangpi")))}.`,
        "쌍피를 어떻게 세는지는 게임마다 달라서 각 게임 단원에서 배워요.",
      ],
      scene: {
        rows: [row("쌍피", idsOf("ssangpi")), row("피", ["01p", "05q", "11p"])],
      },
    })),
    kindQuiz(
      "gwang-mark",
      "01g",
      "학이 그려져 있어도 「光」 표시가 있으면 광이에요.",
    ),
    kindQuiz(
      "animal",
      "09a",
      "「光」 표시 없이 술잔이 그려져 있으면 열끗이에요.",
    ),
    kindQuiz("ribbon", "12r", "긴 끈이 늘어져 있으면 띠예요."),
    kindQuiz(
      "ssang-mark",
      "12d",
      "오른쪽 위에 「쌍」 도장이 찍힌 피는 쌍피예요.",
    ),
    kindQuiz("pi", "08p", "동물도 끈도 표시도 없이 바탕만 있으면 피예요."),
    (() => {
      const ask: Ask = { kind: "lacks", month: 8 };
      return quiz(
        {
          concept: "ribbon-months",
          ask,
          options: kindOptions("광", "열끗", "띠", "피"),
        },
        (say, answer) => ({
          question: `광·열끗·띠·피 가운데 ${say(fact.month(8))} 카드에 없는 것은 무엇일까요?`,
          explain: `${boldIs(answerText(ask, answer))}. ${copula(say(fact.monthsWithout("ribbon")))}.`,
        }),
      );
    })(),
    quiz(
      {
        concept: "gwang-months",
        ask: { kind: "noGwang" },
        options: ([1, 3, 9, 12] as Month[]).map((month) => ({
          kind: "month",
          month,
        })),
      },
      (say, answer) => {
        if (answer.kind !== "month") throw new Error("달 보기가 아니다");
        return {
          question: "광이 없는 달은 어느 것일까요?",
          explain: `${say(fact.month(answer.month))}에는 광이 없어요. ${copula(say(fact.monthsOf("gwang")))}.`,
        };
      },
    ),
  ],
};

/* ───────────────────────── 이름 있는 카드 ───────────────────────── */

/** 고르기 퀴즈(표시한 카드 가운데 그 묶음을 모두) */
function setPick(
  concept: CardConcept,
  set: CardSet,
  cards: string[],
  options: string[],
  question: string,
  clue: (say: Say) => string,
): Quiz {
  const ask: Ask = { kind: "pick", cards, what: { kind: "set", set } };
  return quiz(
    { concept, ask, options: tagOptions(...options) },
    (say, answer) => ({
      question,
      scene: { rows: [tagged(undefined, cards)], secret: true },
      explain: `${boldIs(answerText(ask, answer))}. ${clue(say)}`,
    }),
  );
}

/** 새가 그려졌지만 고도리가 아닌 카드 */
const otherBirdCards = () =>
  HWATU_DECK.filter(
    (c) => PICTURED[c.id]?.bird === true && !cardsIn("godori").includes(c),
  );
const otherBirds = () =>
  otherBirdCards().map((c) => PICTURED[c.id]?.what as string);

const NAMED_LESSON: CardLesson = {
  id: "hwatu-named",
  title: "이름 있는 카드",
  summary: "비광·고도리 새·국진·홍단·청단·초단·쌍피를 그림으로 알아본다",
  steps: [
    collect<Explain>(() => ({
      kind: "explain",
      title: "이름으로 부르는 카드",
      body: [
        "카드는 그림에 따라 **광**·**열끗**·**띠**·**피**로 나뉘어요. 광에는 「光」 표시가, 열끗에는 동물이나 물건이, 띠에는 긴 끈이 그려져 있고, 피는 바탕만 있어요.",
        "이 가운데 몇 장은 게임 규칙에 이름으로 나와요. 이름과 그림을 짝지어 익혀요.",
      ],
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "비광",
      body: [
        `${say(fact.month(12))}의 광을 **비광**이라고 해요. 우산을 쓴 선비가 그려져 있어요.`,
      ],
      scene: {
        rows: [
          row("비광", idsOf("bigwang")),
          row(
            "다른 광",
            idsOf("gwang").filter((id) => !idsOf("bigwang").includes(id)),
          ),
        ],
      },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "고도리 새",
      body: [
        `**고도리** 새는 ${copula(pictured("godori").join("·"))}. ${copula(say(fact.count("godori")))}. ${copula(say(fact.monthsOf("godori")))}.`,
        "고스톱에서는 고도리 새를 모두 모으면 점수를 받아요.",
        `${otherBirds().join("·")}도 새지만 고도리가 아니에요.`,
      ],
      scene: {
        rows: [
          row("고도리 새", idsOf("godori")),
          row(
            "다른 새",
            otherBirdCards().map((c) => c.id),
          ),
        ],
      },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "쌍피",
      body: [
        `피 가운데 오른쪽 위에 「쌍」 도장이 찍힌 카드가 **쌍피**예요. ${copula(say(fact.monthsOf("ssangpi")))}.`,
      ],
      scene: { rows: [row("쌍피", idsOf("ssangpi"))] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "국진",
      body: [
        `${say(fact.month(9))}의 열끗을 **국진**이라고 해요. 붉은 술잔이 그려져 있어요.`,
        "국진을 쌍피로도 쓸 수 있게 하는 게임이 있어요. 어떻게 세는지는 각 게임 단원에서 배워요.",
      ],
      scene: { rows: [row("국진", idsOf("gukjin"))] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "홍단·청단·초단",
      body: [
        "띠는 끈의 색과 글씨로 나눠요.",
        `**홍단**은 붉은 끈에 「홍단」이라고 적혀 있어요. ${copula(say(fact.monthsOf("hongdan")))}.`,
        `**청단**은 푸른 끈에 「청단」이라고 적혀 있어요. ${copula(say(fact.monthsOf("cheongdan")))}.`,
        `**초단**은 글씨 없는 붉은 끈이에요. ${copula(say(fact.monthsOf("chodan")))}.`,
        `${say(fact.month(12))}의 띠(**비띠**)도 글씨 없는 붉은 끈이지만 홍단·청단·초단 어디에도 들지 않아요.`,
      ],
      scene: {
        rows: [
          row("홍단", idsOf("hongdan")),
          row("청단", idsOf("cheongdan")),
          row("초단", idsOf("chodan")),
          row("비띠", idsOf("bitti")),
        ],
      },
    })),
    setPick(
      "bigwang",
      "bigwang",
      ["03g", "12g", "01g", "11g", "08g"],
      ["나", "가", "다", "라", "마"],
      "모두 광이에요. 비광은 어느 것일까요?",
      (say) => `비광은 ${say(fact.month(12))}의 광이에요.`,
    ),
    setPick(
      "godori",
      "godori",
      ["01g", "02a", "04a", "08a", "11g", "12a"],
      ["나·다·라", "가·나·다·라·마·바", "나·다·라·바", "가·나·라"],
      "고도리 새를 모두 고른 것은 어느 것일까요?",
      () =>
        `${pictured("godori").join("·")}만 고도리 새예요. ${topic(otherBirds().join("·"))} 고도리가 아니에요.`,
    ),
    setPick(
      "gukjin",
      "gukjin",
      ["06a", "09a", "10a", "07a"],
      ["나", "가", "다", "라"],
      "모두 열끗이에요. 국진은 어느 것일까요?",
      (say) =>
        `국진은 ${say(fact.month(9))}의 열끗이에요. 붉은 술잔이 그려져 있어요.`,
    ),
    setPick(
      "bitti",
      "chodan",
      ["04r", "12r", "05r", "07r"],
      ["가·다·라", "가·나·다·라", "가·다", "나"],
      "초단을 모두 고른 것은 어느 것일까요?",
      (say) =>
        `${topic(say(fact.month(12)))} 비띠라서 글씨 없는 붉은 끈이어도 초단이 아니에요.`,
    ),
    setPick(
      "cheongdan",
      "cheongdan",
      ["01r", "06r", "05r", "10r", "03r"],
      ["나·라", "가·마", "나·다·라", "다"],
      "청단을 모두 고른 것은 어느 것일까요?",
      () => "청단은 푸른 끈에 「청단」이라고 적혀 있어요.",
    ),
    quiz(
      {
        concept: "chodan-months",
        ask: { kind: "monthsOf", set: "chodan" },
        options: monthListOptions([4, 5, 7], [1, 2, 3], [6, 9, 10], [4, 5, 12]),
      },
      (say) => ({
        question: "초단이 있는 달끼리 묶은 것은 어느 것일까요?",
        explain: `${copula(say(fact.monthsOf("chodan")))}. 초단은 글씨 없는 붉은 끈이에요.`,
      }),
    ),
  ],
};

/* ───────────────────────── 같은 달 짝(바닥) ───────────────────────── */

/** 짝은 그림이 아니라 달로 정한다(이 단원만 읽어도 알게 그림으로 보이는 말로 쓴다) */
const SAME_MONTH_ONLY =
  "그림이 닮은 카드(둘 다 「光」 표시가 있거나, 둘 다 동물이 그려졌거나, 둘 다 바탕만 있는 카드)라도 달이 다르면 짝이 아니에요.";

function floorPick(
  concept: CardConcept,
  hand: string,
  floor: string[],
  options: string[],
): Quiz {
  const ask: Ask = { kind: "pick", cards: floor, what: { kind: "pair", hand } };
  return quiz(
    { concept, ask, options: tagOptions(...options) },
    (say, answer) => {
      const m = cardOf(hand).month;
      const none = answer.kind === "tags" && answer.tags.length === 0;
      return {
        question: "손패 카드의 짝을 바닥에서 모두 고른 것은 어느 것일까요?",
        scene: { rows: [row("손패", [hand]), tagged("바닥", floor)] },
        explain: none
          ? `바닥에 ${say(fact.month(m))} 카드가 없어서 짝이 없어요. 그림이 닮아도 달이 다르면 짝이 아니에요.`
          : `${boldIs(answerText(ask, answer))}. 손패 카드와 같은 ${say(fact.month(m))} 카드예요.`,
      };
    },
  );
}

const PAIRS_LESSON: CardLesson = {
  id: "hwatu-pairs",
  title: "같은 달 짝 찾기",
  summary: "손패 한 장의 짝을 바닥에서 모두 찾는다",
  steps: [
    collect<Explain>(() => ({
      kind: "explain",
      title: "짝은 같은 달",
      body: [
        "내 손에 든 카드를 **손패**, 가운데 펼쳐 놓은 카드를 **바닥**이라고 해요.",
        "손패 카드와 **같은 달**인 바닥 카드가 그 카드의 **짝**이에요. 카드 왼쪽 위 붉은 숫자로 달을 봐요.",
        SAME_MONTH_ONLY,
      ],
      scene: { rows: [row("손패", ["03g"]), row("바닥", ["03p", "08g"])] },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "짝이 여럿일 때",
      body: [
        `${copula(say(fact.perMonth()))}. 손패에 그 달 카드를 쥐고 있으면 ${copula(say(fact.floorMax()))}.`,
        "바닥에 같은 달이 없을 수도 있고, 여럿일 수도 있어요. 여럿이면 모두 짝이에요.",
        "짝으로 무엇을 하는지는 각 게임 단원에서 배워요.",
      ],
      scene: {
        rows: [row("손패", ["07p"]), row("바닥", ["07a", "07r", "09p"])],
      },
    })),
    floorPick(
      "same-month",
      "03g",
      ["08g", "03p", "05r", "11p"],
      ["나", "가", "가·나", ""],
    ),
    floorPick(
      "same-month",
      "10a",
      ["06a", "04p", "12r", "01g"],
      ["", "가", "나", "라"],
    ),
    floorPick(
      "all-pairs",
      "07p",
      ["07a", "02r", "07r", "09p"],
      ["가·다", "가", "라", "다"],
    ),
    floorPick(
      "all-pairs",
      "11g",
      ["11p", "11d", "06p", "11q", "03r"],
      ["가·나·라", "가", "가·나", "가·라"],
    ),
  ],
};

/* ───────────────────────── 손패에서 짝(나이롱뽕) ───────────────────────── */

function handPick(
  concept: CardConcept,
  hand: [string, ...string[]],
  options: string[],
): Quiz {
  const [first, ...rest] = hand;
  const ask: Ask = {
    kind: "pick",
    cards: rest,
    what: { kind: "pair", hand: first },
  };
  return quiz(
    { concept, ask, options: tagOptions(...options) },
    (say, answer) => {
      const m = cardOf(first).month;
      const none = answer.kind === "tags" && answer.tags.length === 0;
      return {
        question:
          "손패에서 고른 카드와 짝인 카드를 나머지 손패에서 모두 고른 것은 어느 것일까요?",
        scene: {
          rows: [row("고른 카드", [first]), tagged("나머지 손패", rest)],
        },
        explain: none
          ? `나머지 손패에 ${say(fact.month(m))} 카드가 없어서 짝이 없어요. 그림이 닮아도 달이 다르면 짝이 아니에요.`
          : `${boldIs(answerText(ask, answer))}. 고른 카드와 같은 ${say(fact.month(m))} 카드예요.`,
      };
    },
  );
}

function callQuiz(concept: CardConcept, discard: string, hand: string[]): Quiz {
  const ask: Ask = { kind: "call", discard, hand };
  return quiz({ concept, ask, options: YES_NO }, (say, answer) => {
    const m = cardOf(discard).month;
    const yes = answer.kind === "yesNo" && answer.yes;
    const held = say(fact.held(hand, m));
    return {
      question: "다른 사람이 카드를 버렸어요. 내 손패로 뽕을 부를 수 있을까요?",
      scene: { rows: [row("버린 카드", [discard]), row("내 손패", hand)] },
      explain: `${yes ? "부를 수 있어요" : "부를 수 없어요"}. 버린 카드는 ${copula(say(fact.month(m)))}. ${copula(held)}. 뽕은 버린 카드와 ${say(fact.need())} 들고 있어야 불러요.`,
    };
  });
}

const HAND_PAIRS_LESSON: CardLesson = {
  id: "hwatu-hand-pairs",
  title: "손패에서 짝 찾기",
  summary: "손패 안의 짝과, 남이 버린 카드에 맞는 내 짝을 찾는다",
  steps: [
    collect<Explain>((say) => ({
      kind: "explain",
      title: "손패 안의 짝",
      body: [
        "내 손에 든 카드를 **손패**라고 해요. 손패에서 **같은 달** 카드끼리 **짝**이에요. 카드 왼쪽 위 붉은 숫자로 달을 봐요.",
        SAME_MONTH_ONLY,
        `손패에 ${say(fact.bundle())} 모인 달은 **자연뽕**이라고 해요. 나이롱뽕은 판이 끝나면 손패에 남은 카드의 달 숫자를 더하는데, 자연뽕인 달은 더하지 않아요.`,
      ],
      scene: {
        rows: [row("손패", ["04a", "04p", "04q", "10r", "10p", "02a"])],
      },
    })),
    collect<Explain>((say) => ({
      kind: "explain",
      title: "남이 버린 카드에 맞추기",
      body: [
        "나이롱뽕에서는 차례마다 손패에서 카드를 버려요.",
        `다른 사람이 버린 카드와 ${say(fact.need())} 손패에 들고 있으면 **뽕**을 부를 수 있어요.`,
        "뽕을 부르면 무엇을 하는지는 뽕 단원에서 배워요.",
      ],
      scene: {
        rows: [
          row("버린 카드", ["05p"]),
          row("내 손패", ["05a", "05r", "08a", "10r", "12g"]),
        ],
      },
    })),
    handPick(
      "same-month",
      ["03g", "08g", "03p", "06r", "10p"],
      ["나", "가", "가·나", ""],
    ),
    handPick(
      "same-month",
      ["09a", "06a", "02p", "11p", "05r"],
      ["", "가", "나", "라"],
    ),
    (() => {
      const hand = ["04a", "04p", "04q", "10r", "10p"];
      return quiz(
        {
          concept: "bundle",
          ask: { kind: "bundle", hand },
          options: monthListOptions([4], [10], [4, 10], []),
        },
        (say, answer) => {
          if (answer.kind !== "monthList")
            throw new Error("달 목록 보기가 아니다");
          return {
            question: "이 손패에서 자연뽕인 달은 어느 것일까요?",
            scene: { rows: [row("손패", hand)] },
            explain: `${answer.months.map((m) => say(fact.month(m))).join(", ")}만 자연뽕이에요. 자연뽕은 손패에 ${say(fact.bundle())} 모인 달이에요. ${copula(say(fact.held(hand, 10)))}.`,
          };
        },
      );
    })(),
    callQuiz("need-two", "07p", ["07a", "03r", "11p", "12a", "01p"]),
    callQuiz("same-month", "10p", ["10a", "03p", "10r", "06a", "12g"]),
    callQuiz("same-month", "09p", ["02p", "06q", "03r", "11g", "07a"]),
  ],
};

/* ───────────────────────── 게임마다 여는 단원 ───────────────────────── */

/** 고스톱·민화투 배우기 맨 앞 단원 */
export const HWATU_CARD_LESSONS: readonly CardLesson[] = [
  monthsLesson(false),
  KINDS_LESSON,
  NAMED_LESSON,
  PAIRS_LESSON,
];

/** 나이롱뽕 배우기 맨 앞 단원(달 숫자만 쓰므로 종류·이름 단원은 열지 않는다) */
export const NYRONGPPONG_CARD_LESSONS: readonly CardLesson[] = [
  monthsLesson(true),
  HAND_PAIRS_LESSON,
];

/** 모든 화투패 익히기 단원. 같은 id(열두 달)는 진도를 함께 쓴다 */
export const ALL_CARD_LESSONS: readonly CardLesson[] = [
  ...HWATU_CARD_LESSONS,
  ...NYRONGPPONG_CARD_LESSONS,
];

/** 화투패 익히기 단원 id(세 게임 진도에서 이 단원만 함께 본다) */
export const CARD_LESSON_IDS: ReadonlySet<string> = new Set(
  ALL_CARD_LESSONS.map((l) => l.id),
);
