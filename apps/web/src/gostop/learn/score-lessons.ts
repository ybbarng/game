/*
 * 고스톱 배우기 「점수 세기」 세 단원(docs/60-curriculum-gostop.md 4절 ②, G3): 광 · 열끗·띠·피 · 약과 국진.
 * 먹은 패 그림을 보고 점수를 고르는 문제 묶음이다. 그림은 화투패 익히기와 같은 카드 그림(`HwatuPicture`)이고,
 * 갈래마다 줄을 나누되 장수는 적지 않는다(쌍피를 몇 장으로 세는지가 문제라서).
 * - 정답은 score-quiz.ts의 판정(`scoreAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진 `scoreCaptured`(국진 「유리하게」)와 같다.
 * - 글 속 숫자는 근거 항목(`ScoreFact`)이 채운다. 시험(score-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 */
import { GUKJIN } from "@game/gostop-engine";
import { cardOf, HWATU_DECK } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, ro } from "@/lib/josa";

import { GUKJIN_INFO } from "../settings";
import {
  BIGWANG,
  DEFAULT_GUKJIN,
  DEFAULT_GUKJIN_LABEL,
  engineScore,
  KIND_NAME,
  KINDS,
  type Kind,
  type Part,
  type ScoreConcept,
  type ScoreFact,
  type ScoreQuiz,
  scoreAnswer,
  scoreFact,
  toldScore,
  YAKS,
  type Yak,
} from "./score-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

/** 설명·퀴즈만 있는 단원(그림은 카드 그림) */
export interface ScoreLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: ScoreFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const SCORE_STEP_FACTS = new Map<Explain | Quiz, ScoreFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const SCORE_STEP_QUIZ = new Map<Quiz, ScoreQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: ScoreFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldScore(fact);
  });
  SCORE_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

const row = (label: string, ids: readonly string[]): PictureRow => ({
  label,
  cards: ids.map((id) => ({ id })),
});

/** 갈래(국진은 열끗 줄) */
const kindOf = (id: string): Kind => cardOf(id).kind;

/** 먹은 패 그림: 광·열끗·띠·피 줄로 나눈다. 국진이 있으면 점수가 갈리는 설정을 그림 위에 적는다 */
export function capturedPicture(cards: readonly string[]): HwatuPicture {
  const rows = KINDS.flatMap((kind) => {
    const ids = cards.filter((id) => kindOf(id) === kind);
    return ids.length > 0 ? [row(KIND_NAME[kind], ids)] : [];
  });
  return cards.includes(GUKJIN)
    ? { rows, caption: DEFAULT_GUKJIN_LABEL }
    : { rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

const GWANGS = HWATU_DECK.filter((c) => c.kind === "gwang").map((c) => c.id);
const plainOf = (kind: Kind) =>
  HWATU_DECK.filter(
    (c) =>
      c.kind === kind && c.id !== GUKJIN && c.id !== BIGWANG && c.piValue !== 2,
  ).map((c) => c.id);
/** 점수가 처음 나는 장수만큼의 카드(규칙 글의 보기) */
function atStart(kind: Kind): string[] {
  const all = plainOf(kind);
  const n = all.findIndex((_, i) => engineScore(all.slice(0, i + 1))[kind] > 0);
  return all.slice(0, n + 1);
}
const NO_BI = GWANGS.filter((id) => id !== BIGWANG);

/** 「열끗은 5장부터 점수가 생겨요. 열끗 5장이면 1점이고 한 장 더할 때마다 1점씩 올라요.」 */
const lineRule = (kind: Kind, say: Say) =>
  `${say(scoreFact.start(kind))}. ${say(scoreFact.rule(kind, atStart(kind)))}이고 ${say(scoreFact.step(kind))}씩 올라요.`;

const EATEN =
  "게임에서 가져온 카드를 **먹은 패**라고 해요. 먹은 패는 **광**·**열끗**·**띠**·**피**로 나뉘어요. 그림은 갈래마다 줄을 나눠 보여요.";
const SSANG_NAME = "피 가운데 「쌍」 도장이 찍힌 카드를 **쌍피**라고 해요.";
const ssangRule = (say: Say) => `${ro(say(scoreFact.ssang()))} 세요.`;
const OTHER_GUKJIN_LABEL =
  GUKJIN_INFO.find((g) => g.value !== DEFAULT_GUKJIN)?.label ?? "";

/* ───────────────────────── 문제 ───────────────────────── */

const ASK_TEXT: Record<Part, string> = {
  total: "모두 몇 점일까요?",
  gwang: "광 점수는 몇 점일까요?",
  animal: "열끗 점수는 몇 점일까요?",
  ribbon: "띠 점수는 몇 점일까요?",
  pi: "피 점수는 몇 점일까요?",
};

/** 풀이 첫머리: 그 문제가 가르치는 개념을 짚는다 */
function hintOf(q: ScoreQuiz, say: Say): string[] {
  const cards = q.ask.cards;
  const on = q.on;
  const kindOn = (fallback: Kind): Kind =>
    on && (KINDS as readonly string[]).includes(on) ? (on as Kind) : fallback;
  const yakOn = (): Yak => {
    if (!on || !(YAKS as readonly string[]).includes(on))
      throw new Error(`짚을 약이 없다: ${q.concept}`);
    return on as Yak;
  };
  switch (q.concept) {
    case "gwang-min":
      return [`${say(scoreFact.start("gwang"))}.`];
    case "bigwang":
      return [
        `${copula(say(scoreFact.rule("gwang", [...NO_BI.slice(0, 2), BIGWANG])))}.`,
      ];
    case "gwang-four":
      return [
        `${copula(say(scoreFact.rule("gwang", [...NO_BI.slice(0, 3), BIGWANG])))}.`,
      ];
    case "gwang-five":
      return [`${copula(say(scoreFact.rule("gwang", GWANGS)))}.`];
    case "five-start":
      return [`${say(scoreFact.start(kindOn("animal")))}.`];
    case "ten-start":
      return [`${say(scoreFact.start("pi"))}.`];
    case "plus-one": {
      const kind = kindOn("pi");
      return [
        `${say(scoreFact.rule(kind, atStart(kind)))}이고 ${say(scoreFact.step(kind))}씩 올라요.`,
      ];
    }
    case "ssangpi":
      return [ssangRule(say)];
    case "godori":
      return [
        `${say(scoreFact.months("godori"))} 새예요. 모두 모으면 ${copula(say(scoreFact.yak("godori")))}.`,
      ];
    case "godori-birds":
      return [
        `${say(scoreFact.months("godori"))} 새예요. 다른 달의 새는 고도리가 아니에요.`,
      ];
    case "dan": {
      const yak = yakOn();
      return [
        `${say(scoreFact.months(yak))} 띠예요. 모두 모으면 ${copula(say(scoreFact.yak(yak)))}.`,
      ];
    }
    case "bitti":
      return [
        `${say(scoreFact.months("bitti"))} 띠예요. 비띠는 어느 단에도 들지 않아요.`,
      ];
    case "overlap":
      return ["약을 이룬 카드도 장수에 그대로 들어요."];
    case "gukjin":
    case "gukjin-once": {
      const asPi = say(scoreFact.gukjinAs(cards, "pi"));
      const asAnimal = say(scoreFact.gukjinAs(cards, "animal"));
      const tie =
        scoreFact.gukjinAs(cards, "pi").shown ===
        scoreFact.gukjinAs(cards, "animal").shown;
      return [
        q.concept === "gukjin"
          ? `기본 설정 「${DEFAULT_GUKJIN_LABEL}」에서는 국진을 모두 더한 점수가 더 나는 쪽으로 세요.`
          : "국진은 열끗과 쌍피 가운데 한쪽으로만 세요.",
        `${asPi}, ${asAnimal}${tie ? "으로 같아" : "이라"} ${ro(say(scoreFact.gukjinPick(cards)))} 세요.`,
      ];
    }
  }
}

/** 풀이: 개념 짚기 → 갈래마다 장수와 점수 → 이룬 약 → 모두 */
function explainOf(q: ScoreQuiz, say: Say): string {
  const { cards, part } = q.ask;
  const b = engineScore(cards);
  const kinds =
    part === "total" ? KINDS.filter((k) => b.counts[k] > 0) : [part];
  const tallies = kinds.map((k) => say(scoreFact.tally(cards, k)));
  const yaks =
    part === "total"
      ? YAKS.filter((y) => b[y] > 0).map((y) =>
          say(scoreFact.yakDone(cards, y)),
        )
      : [];
  return [
    ...hintOf(q, say),
    `${copula(tallies.join(", "))}.`,
    ...(yaks.length > 0 ? [`${copula(yaks.join(", "))}.`] : []),
    ...(part === "total" ? [`${copula(say(scoreFact.total(cards)))}.`] : []),
  ].join(" ");
}

function scoreQuiz(q: ScoreQuiz): Quiz {
  const answer = scoreAnswer(q);
  const step = collect<Quiz>((say) => ({
    kind: "quiz",
    question: [
      "먹은 패예요.",
      ...(q.ask.cards.includes(GUKJIN)
        ? [`국진은 기본 설정 「${DEFAULT_GUKJIN_LABEL}」에 따라 세요.`]
        : []),
      ASK_TEXT[q.ask.part],
    ].join(" "),
    scene: capturedPicture(q.ask.cards),
    options: q.options.map((n) => `${n}점`),
    answer,
    explain: explainOf(q, say),
  }));
  SCORE_STEP_QUIZ.set(step, q);
  return step;
}

const total = (
  concept: ScoreConcept,
  cards: readonly string[],
  options: number[],
  on?: Kind | Yak,
): Quiz =>
  scoreQuiz({
    concept,
    ask: { cards, part: "total" },
    options,
    ...(on ? { on } : {}),
  });

const gwangPart = (
  concept: ScoreConcept,
  cards: readonly string[],
  options: number[],
): Quiz => scoreQuiz({ concept, ask: { cards, part: "gwang" }, options });

/** 보통 피 n장(쌍피 빼고) */
const plainPi = (n: number) => plainOf("pi").slice(0, n);

/* ───────────────────────── 광 ───────────────────────── */

function gwangLesson(): ScoreLesson {
  return {
    id: "score-gwang",
    title: "점수 세기: 광",
    summary: "먹은 패의 광 점수를 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "광 점수",
        body: [
          EATEN,
          `${say(scoreFact.start("gwang"))}. ${copula(say(scoreFact.rule("gwang", NO_BI.slice(0, 2))))}.`,
          `${say(scoreFact.rule("gwang", NO_BI.slice(0, 3)))}, ${say(scoreFact.rule("gwang", NO_BI.slice(0, 4)))}, ${copula(say(scoreFact.rule("gwang", GWANGS)))}.`,
        ],
        scene: { rows: [row("광", GWANGS)] },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "비광",
        body: [
          "우산을 쓴 선비와 빗줄기가 그려진 광을 **비광**이라고 해요.",
          `${copula(say(scoreFact.rule("gwang", [...NO_BI.slice(0, 2), BIGWANG])))}. 비광이 없을 때보다 적어요.`,
          `${copula(say(scoreFact.rule("gwang", [...NO_BI.slice(0, 3), BIGWANG])))}. 비광이 섞여도 줄지 않아요.`,
        ],
        scene: {
          rows: [
            row("광", [...NO_BI.slice(0, 2), BIGWANG]),
            row("광", [...NO_BI.slice(0, 3), BIGWANG]),
          ],
        },
      })),
      gwangPart("gwang-min", ["01g", "08g", "05a", "06p", "07q"], [2, 0, 3, 1]),
      gwangPart("bigwang", ["01g", "03g", "12g", "02r", "04p"], [3, 1, 0, 2]),
      gwangPart(
        "gwang-four",
        ["01g", "08g", "11g", "12g", "09p"],
        [4, 3, 2, 15],
      ),
      gwangPart(
        "gwang-five",
        ["01g", "03g", "08g", "11g", "12g", "10p"],
        [5, 4, 15, 3],
      ),
      gwangPart("gwang-min", ["12g", "06a", "07r", "10q"], [1, 2, 3, 0]),
      gwangPart("bigwang", ["03g", "11g", "12g", "05p", "05q"], [0, 3, 2, 1]),
      gwangPart("gwang-four", ["03g", "08g", "11g", "12g"], [2, 15, 3, 4]),
      gwangPart("gwang-min", ["11g", "12g", "08a", "08p"], [0, 2, 1, 3]),
    ],
  };
}

/* ───────────────────────── 열끗·띠·피 ───────────────────────── */

function setsLesson(): ScoreLesson {
  const animals4 = ["05a", "06a", "07a", "10a"];
  return {
    id: "score-sets",
    title: "점수 세기: 열끗·띠·피",
    summary: "장수로 나는 점수를 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "열끗·띠 점수",
        body: [EATEN, lineRule("animal", say), lineRule("ribbon", say)],
        scene: {
          rows: [row("열끗", atStart("animal")), row("띠", atStart("ribbon"))],
        },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "피 점수",
        body: [lineRule("pi", say), SSANG_NAME, ssangRule(say)],
        scene: { rows: [row("피", [...plainPi(8), "11d", "12d"])] },
      })),
      total(
        "five-start",
        [...animals4, "01p", "02p", "03p"],
        [1, 0, 2, 4],
        "animal",
      ),
      total("ten-start", plainPi(9), [0, 1, 9, 2]),
      total("five-start", [...animals4, "02a", "01r"], [0, 2, 1, 5], "animal"),
      total("ssangpi", [...plainPi(8), "11d"], [2, 9, 0, 1]),
      total(
        "five-start",
        ["01r", "02r", "04r", "06r", "05a"],
        [4, 1, 2, 0],
        "ribbon",
      ),
      total("ten-start", plainPi(10), [2, 0, 10, 1]),
      total("plus-one", [...animals4, "02a", "04a"], [6, 1, 2, 3], "animal"),
      total(
        "five-start",
        ["01r", "02r", "04r", "05r", "06r"],
        [1, 2, 0, 5],
        "ribbon",
      ),
      total("ssangpi", [...plainPi(9), "11d", "12d"], [2, 4, 3, 13]),
      total(
        "plus-one",
        ["01r", "02r", "04r", "05r", "06r", "09r"],
        [1, 3, 6, 2],
        "ribbon",
      ),
      total("plus-one", plainPi(12), [3, 12, 2, 1], "pi"),
      total(
        "plus-one",
        [
          ...animals4,
          "02a",
          "01r",
          "02r",
          "04r",
          "05r",
          "06r",
          "09r",
          ...plainPi(11),
        ],
        [3, 4, 5, 6],
        "ribbon",
      ),
      total(
        "ssangpi",
        [...animals4, "02a", ...plainPi(7), "11d", "12d"],
        [1, 3, 2, 0],
      ),
      total(
        "ten-start",
        [...plainPi(9), "01r", "02r", "04r", "05r", "06r"],
        [2, 0, 3, 1],
      ),
    ],
  };
}

/* ───────────────────────── 약과 국진 ───────────────────────── */

function yakLesson(): ScoreLesson {
  const animals4 = ["05a", "06a", "07a", "10a"];
  return {
    id: "score-yak",
    title: "점수 세기: 약과 국진",
    summary: "약과 국진까지 모두 더해 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "고도리",
        body: [
          `${EATEN} 정해진 카드 묶음을 다 모으면 받는 점수를 **약**이라고 해요.`,
          "카드 왼쪽 위 붉은 숫자가 그 카드의 달이에요.",
          `**고도리**는 새가 그려진 열끗을 모으는 약이에요. ${say(scoreFact.months("godori"))} 새예요. 모두 모으면 ${copula(say(scoreFact.yak("godori")))}.`,
          "학·봉황·제비도 새지만 고도리가 아니에요.",
        ],
        scene: { rows: [row("열끗", ["02a", "04a", "08a"])] },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "홍단·청단·초단",
        body: [
          `**홍단**·**청단**·**초단**은 띠를 모으는 약이에요. ${say(scoreFact.months("hongdan"))}, ${say(scoreFact.months("cheongdan"))}, ${copula(say(scoreFact.months("chodan")))}.`,
          `한 단의 띠를 모두 모으면 ${say(scoreFact.yak("hongdan"))}, ${say(scoreFact.yak("cheongdan"))}, ${copula(say(scoreFact.yak("chodan")))}.`,
          `띠 가운데 **비띠**는 글씨 없는 붉은 끈이라 초단과 닮았지만 어느 단에도 들지 않아요. ${copula(say(scoreFact.months("bitti")))}.`,
        ],
        scene: {
          rows: [
            row("홍단", ["01r", "02r", "03r"]),
            row("청단", ["06r", "09r", "10r"]),
            row("초단", ["04r", "05r", "07r"]),
            row("비띠", ["12r"]),
          ],
        },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "약과 장수",
        body: [
          "약을 이룬 카드도 장수에 그대로 들어요. 고도리 새는 열끗으로, 단을 이룬 띠는 띠로도 세요.",
          lineRule("animal", say),
          lineRule("ribbon", say),
          lineRule("pi", say),
          `${SSANG_NAME} ${ssangRule(say)}`,
        ],
        scene: {
          rows: [
            row("열끗", ["02a", "04a", "08a", "05a", "06a"]),
            row("띠", ["01r", "02r", "03r"]),
          ],
        },
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "국진",
        body: [
          `술잔이 그려진 열끗을 **국진**이라고 해요. ${copula(say(scoreFact.months("gukjin")))}.`,
          "국진은 열끗으로도, 쌍피로도 셀 수 있어요. 어떻게 셀지는 게임 설정에 따라 달라요.",
          `기본 설정 「${DEFAULT_GUKJIN_LABEL}」에서는 국진을 열끗으로 셀 때와 쌍피로 셀 때 가운데 모두 더한 점수가 더 나는 쪽으로 세요. 두 쪽이 같으면 열끗으로 세요.`,
          "어느 쪽이든 한쪽으로만 세요. 열끗과 쌍피에 함께 넣지 않아요.",
          `옵션에서 「${OTHER_GUKJIN_LABEL}」 설정을 고르면 늘 열끗으로 세요. 이 단원 문제는 모두 기본 설정으로 세요.`,
        ],
        scene: { rows: [row("열끗", [GUKJIN])], caption: DEFAULT_GUKJIN_LABEL },
      })),
      total("godori", ["02a", "04a", "08a", "01p", "03p"], [0, 3, 5, 8]),
      total("godori-birds", ["02a", "04a", "12a", "06p"], [5, 0, 1, 3]),
      total("dan", ["01r", "02r", "03r", "07p"], [3, 0, 1, 6], "hongdan"),
      total("bitti", ["04r", "07r", "12r", "01p"], [0, 3, 1, 5]),
      total("overlap", ["02a", "04a", "08a", "05a", "06a"], [5, 1, 7, 6]),
      total("dan", ["06r", "09r", "10r", "05a"], [0, 1, 3, 4], "cheongdan"),
      total("gukjin", [GUKJIN, ...plainPi(8)], [1, 0, 2, 3]),
      total("godori-birds", ["04a", "08a", "12a", "05r"], [3, 5, 0, 1]),
      total("dan", ["04r", "05r", "07r", "08p"], [1, 0, 6, 3], "chodan"),
      total("bitti", ["05r", "07r", "12r", "01r", "02r"], [4, 3, 1, 2]),
      total(
        "overlap",
        ["01r", "02r", "03r", "06r", "09r", "10r"],
        [8, 6, 7, 2],
      ),
      total("gukjin", [GUKJIN, ...animals4, ...plainPi(9)], [1, 3, 0, 2]),
      total("gukjin-once", [GUKJIN, ...animals4, ...plainPi(8)], [2, 1, 0, 3]),
      total(
        "gukjin-once",
        [GUKJIN, "02a", "04a", "08a", "05a", ...plainPi(8)],
        [7, 5, 8, 6],
      ),
      total(
        "overlap",
        [
          "02a",
          "04a",
          "08a",
          "05a",
          "06a",
          "06r",
          "09r",
          "10r",
          ...plainPi(7),
          "11d",
        ],
        [8, 9, 10, 11],
      ),
    ],
  };
}

/** 점수 세기 세 단원(처음 쓸 때 한 번 만든다) */
let made: readonly ScoreLesson[] | null = null;
export function scoreLessons(): readonly ScoreLesson[] {
  made ??= [gwangLesson(), setsLesson(), yakLesson()];
  return made;
}
