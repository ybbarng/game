/*
 * 윷놀이 배우기의 「개와 걸이 가장 많이 나와요」·「남은 던지기로 말 재기」 퀴즈(docs/60-curriculum-yut.md 초급, 3절 2번).
 * 글 속 숫자는 손으로 문장에 적지 않는다. 숫자마다 근거 항목(`Fact`: 무엇의 값인지와 보일 값)을 두고, 글은 그 항목이
 * 「대상 이름 + 값」으로 채운다(`told`). 시험(tutorial-odds.test.ts)이 항목의 값을 앱의 실제 던지기 모형
 * (가락마다 배가 위로 올 확률, `valueOfSticks`)과 엔진 `travel`·실제 차례 규칙으로 모든 경우를 세어 다시 맞추고,
 * 글에 항목이 채우지 않은 숫자가 없는지 본다.
 */
import { type ThrowValue, throwName } from "@game/yut-engine";

import { copula, ra, ro, subj, topic } from "@/lib/josa";
import { answerSlots } from "@/tutorial/answer-slots";
import type { YutLesson, YutScene } from "./tutorial";
import { arrive, pointLabel } from "./tutorial-paths";

type Step = YutLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;
type Flat = 50 | 60;

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이고, 글에는 `told`가 대상 이름과 함께 넣는다.
 * - setting: 옵션 「던지기 확률」의 두 값이 가락마다 배가 위로 올 확률
 * - odds: 그 옵션에서 결과(여럿이면 더한 것)가 나올 확률
 * - per: 그 결과가 `outOf`번 던지면 몇 번쯤 나오나
 * - once: 그 결과가 몇 번 던지면 한 번쯤 나오나(확률의 역수)
 * - ways: 가락 넷의 앞뒤 모양 가운데 배가 위인 가락이 `flats`개인 가짓수
 * - pattern: 가락 넷의 앞뒤 모양 가운데 결과가 `value`인 가짓수(도와 빽도를 가른다)
 * - throws: 판에 없는 말에서 `via`를 차례로 써서 닿은 말(지나온 길까지)의 남은 평균 던지기. `mark`는 장면의 가·나 표시
 * - answer: 정답 보기 글(시험이 셈으로 구한 정답 보기와 맞춘다)
 */
export type Fact =
  | { kind: "setting"; flat: Flat; shown: string }
  | { kind: "odds"; flat: Flat; values: ThrowValue[]; shown: string }
  | {
      kind: "per";
      flat: Flat;
      values: ThrowValue[];
      outOf: number;
      shown: string;
    }
  | { kind: "once"; flat: Flat; values: ThrowValue[]; shown: string }
  | { kind: "ways"; flats: number; shown: string }
  | { kind: "pattern"; value: ThrowValue; shown: string }
  | { kind: "throws"; via: ThrowValue[]; mark?: "가" | "나"; shown: string }
  | { kind: "answer"; shown: string };

/** 옵션 「던지기 확률」의 단추 이름(YutApp.tsx)과 뒤에 붙는 조사 */
export const SETTING_NAMES: Record<Flat, string> = {
  60: "「실제 윷처럼」",
  50: "「고르게」",
};
const SETTING_TOPIC: Record<Flat, string> = {
  60: "「실제 윷처럼」은",
  50: "「고르게」는",
};

/** 배가 위인 가락 수마다 그 모양의 이름(하나면 도와 빽도가 섞인다) */
export const WAY_NAMES = ["모", "배가 하나인 모양", "개", "걸", "윷"] as const;

const names = (values: readonly ThrowValue[]) =>
  values.map(throwName).join("·");

/** 판에 없는 말에서 `via`로 닿은 말의 이름 */
export function placeName(via: readonly ThrowValue[]): string {
  if (via.length === 0) return "판에 없는 말";
  return `${pointLabel(arrive([...via]).point)}에 선 말`;
}

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function told(fact: Fact): string {
  switch (fact.kind) {
    case "setting":
      return `${SETTING_TOPIC[fact.flat]} ${fact.shown}`;
    case "odds":
      return `${names(fact.values)} ${fact.shown}`;
    case "per":
      return `${subj(names(fact.values))} ${fact.outOf}번에 ${fact.shown}`;
    case "once":
      return `${subj(names(fact.values))} ${fact.shown}`;
    case "ways":
      return `${WAY_NAMES[fact.flats]} ${fact.shown}`;
    case "pattern":
      return `${throwName(fact.value)} ${fact.shown}`;
    case "throws":
      return fact.mark
        ? `${topic(`**${fact.mark}**`)} ${fact.shown}`
        : `${topic(placeName(fact.via))} ${fact.shown}`;
    case "answer":
      return fact.shown;
  }
}

/** 정답을 정하는 셈. 시험이 이것으로 정답 번호를 다시 구해 퀴즈의 `answer`와 맞춘다 */
export type Judge =
  /** 보기마다 결과 묶음. 가장 자주(드물게) 나오는 결과가 든 보기 하나. 묶음 안 결과끼리는 확률이 같다 */
  | { kind: "most" | "least"; flat: Flat; options: ThrowValue[][] }
  /** 보기마다 가짓수. 배가 위인 가락이 `flats`개인 모양의 가짓수 */
  | { kind: "ways"; flats: number; options: number[] }
  /** 보기마다 「n번에 한 번쯤」의 n. `values` 가운데 하나가 나올 확률의 역수와 가장 가까운 보기 */
  | { kind: "once-in"; flat: Flat; values: ThrowValue[]; options: number[] }
  /** 보기마다 말 하나(판에 없는 말에서 닿는 길). 남은 평균 던지기가 가장 적은 말 */
  | { kind: "closer"; options: ThrowValue[][] }
  /** `via` 말에 `value`를 쓰면 남은 평균 던지기가 늘어나나·줄어드나 */
  | {
      kind: "change";
      via: ThrowValue[];
      value: ThrowValue;
      options: ("up" | "down" | "same")[];
    };

export interface OddsQuiz {
  quiz: Quiz;
  facts: Fact[];
  judge: Judge;
}

export interface OddsExplain {
  step: Explain;
  facts: Fact[];
}

type Say = (fact: Fact) => string;

/** 글을 만들며 쓴 근거 항목을 모은다 */
function collect<T>(make: (say: Say) => T): { made: T; facts: Fact[] } {
  const facts: Fact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return told(fact);
  });
  return { made, facts };
}

function quizOf(
  judge: Judge,
  make: (say: Say) => Omit<Quiz, "kind">,
): OddsQuiz {
  const { made, facts } = collect(make);
  return { quiz: { kind: "quiz", ...made }, facts, judge };
}

function explainOf(make: (say: Say) => Omit<Explain, "kind">): OddsExplain {
  const { made, facts } = collect(make);
  return { step: { kind: "explain", ...made }, facts };
}

/* ---------- 개와 걸이 가장 많이 나와요(공정한 던지기 단원) ---------- */

const odds = (values: ThrowValue[], shown: string, flat: Flat = 60): Fact => ({
  kind: "odds",
  flat,
  values,
  shown,
});
const ways = (flats: number, shown: string): Fact => ({
  kind: "ways",
  flats,
  shown,
});

export const ODDS_EXPLAIN: OddsExplain = explainOf((say) => ({
  title: "개와 걸이 가장 많이 나와요",
  body: [
    `결과는 아무도 고를 수 없지만, 더 자주 나오는 결과는 있어요. 가락마다 배가 위로 올 확률은 옵션 「던지기 확률」에서 정해요. 기본값 ${say({ kind: "setting", flat: 60, shown: "60%" })}, ${copula(say({ kind: "setting", flat: 50, shown: "50%" }))}.`,
    `가락 넷은 따로따로 떨어져요. 배가 위로 온 가락 수마다 모양 가짓수는 ${say(ways(0, "1가지"))}, ${say(ways(1, "4가지"))}, ${say(ways(2, "6가지"))}, ${say(ways(3, "4가지"))}, ${copula(say(ways(4, "1가지")))}. 배가 하나인 모양 가운데 표시한 가락만 배인 모양이 빽도라, ${say({ kind: "pattern", value: -1, shown: "1가지" })}, ${copula(say({ kind: "pattern", value: 1, shown: "3가지" }))}.`,
    `배가 위로 오는 쪽이 더 잘 나오니, 배가 많은 모양일수록 하나하나가 더 자주 나와요. 그래서 모양이 더 적은 걸도 개만큼 나와요. 「실제 윷처럼」에서 결과마다 나올 확률은 ${say(odds([2], "34.6%"))}, ${say(odds([3], "34.6%"))}, ${say(odds([4], "13.0%"))}, ${say(odds([1], "11.5%"))}, ${say(odds([-1], "3.8%"))}, ${copula(say(odds([5], "2.6%")))}. 낙이 난 던지기는 없던 일이라 이 확률에 넣지 않아요.`,
  ],
  scene: { pieces: [], sticks: [true, false, true, false] },
}));

export const ODDS_QUIZZES: readonly OddsQuiz[] = [
  quizOf({ kind: "ways", flats: 3, options: [1, 4, 6, 3] }, (say) => ({
    question: "윷가락 넷 가운데 배가 **셋**인 모양은 몇 가지일까요?",
    scene: {
      pieces: [],
      sticks: [true, true, false, true],
      hideResult: true,
    },
    options: ["1가지", "4가지", "6가지", "3가지"],
    answer: 1,
    explain: `등인 가락 하나가 넷 가운데 어느 것인지에 따라 ${copula(say({ kind: "answer", shown: "4가지" }))}. 배가 둘인 모양(${say(ways(2, "6가지"))})보다 적어요.`,
  })),
  quizOf(
    { kind: "most", flat: 60, options: [[1], [4], [2, 3], [5]] },
    (say) => ({
      question: "「실제 윷처럼」에서 가장 자주 나오는 결과는?",
      options: ["도", "윷", "개와 걸", "모"],
      answer: 2,
      explain: `${say(odds([2], "34.6%"))}, ${ro(say(odds([3], "34.6%")))} 똑같아요. 그래서 던지면 ${say({ kind: "per", flat: 60, values: [2, 3], outOf: 10, shown: "7번쯤" })} 나와요.`,
    }),
  ),
  quizOf(
    { kind: "least", flat: 60, options: [[-1], [5], [1], [4]] },
    (say) => ({
      question: "「실제 윷처럼」에서 가장 드물게 나오는 결과는?",
      options: ["빽도", "모", "도", "윷"],
      answer: 1,
      explain: `모는 네 가락이 모두 등이어야 해서 ${copula(say(odds([5], "2.6%")))}. ${say(odds([-1], "3.8%"))}보다도 드물어요.`,
    }),
  ),
  quizOf(
    { kind: "once-in", flat: 60, values: [4, 5], options: [3, 20, 100, 6] },
    (say) => ({
      question:
        "「실제 윷처럼」에서 **윷이나 모**가 나와 한 번 더 던지는 일은 대략 몇 번 던지면 한 번 생길까요?",
      options: [
        "3번에 한 번쯤",
        "20번에 한 번쯤",
        "100번에 한 번쯤",
        "6번에 한 번쯤",
      ],
      answer: 3,
      explain: `${say(odds([4, 5], "15.5%"))}면 ${say({ kind: "once", flat: 60, values: [4, 5], shown: "6.4번에 한 번쯤" })} 나오는 셈이에요. 보기 가운데 ${subj(say({ kind: "answer", shown: "6번에 한 번쯤" }))} 가장 가까워요.`,
    }),
  ),
  quizOf({ kind: "most", flat: 50, options: [[2], [3], [1], [4]] }, (say) => ({
    question:
      "옵션 「던지기 확률」을 「고르게」로 바꾸면 가장 자주 나오는 결과는?",
    options: ["개", "걸", "도", "윷"],
    answer: 0,
    explain: `배와 등이 반반이면 모양 가짓수가 그대로 확률을 정해요. 모양 가짓수는 ${say(ways(2, "6가지"))}, ${ra(say(ways(3, "4가지")))}, 「고르게」에서는 ${say(odds([2], "37.5%", 50))}, ${ro(say(odds([3], "25.0%", 50)))} 개가 가장 많아요.`,
  })),
];

/* ---------- 남은 던지기로 말 재기(실전 단원) ---------- */

/** 판에 없는 말에서 `via`를 차례로 써서 닿은 내 말(지나온 길까지) */
const piece = (via: ThrowValue[]) => {
  const at = arrive(via);
  return { side: 0, point: at.point, trail: at.trail };
};

/** 내 말 둘에 가·나를 붙인 장면 */
function pair(a: ThrowValue[], b: ThrowValue[]): YutScene {
  return {
    pieces: [piece(a), piece(b)],
    marks: [
      { point: arrive(a).point, label: "가" },
      { point: arrive(b).point, label: "나" },
    ],
  };
}

const CLOSER = "**가**와 **나** 가운데 남은 평균 던지기가 더 적은 말은?";

const AT_MO: ThrowValue[] = [5];
const AT_6: ThrowValue[] = [4, 2];
const AT_9: ThrowValue[] = [4, 4, 1];
const AT_BACK_MO: ThrowValue[] = [4, 4, 2];
const AT_11: ThrowValue[] = [4, 4, 3];
/** 모 칸에서 지름길로 와 방에 멈춘 말 */
const AT_CENTER: ThrowValue[] = [5, 3];
const AT_16: ThrowValue[] = [4, 4, 4, 4];
const AT_19: ThrowValue[] = [4, 4, 4, 4, 3];
const AT_DO: ThrowValue[] = [1];
/** 도 자리에서 빽도로 참먹이에 선 말 */
const AT_START: ThrowValue[] = [1, -1];

const throws = (
  via: ThrowValue[],
  shown: string,
  mark?: "가" | "나",
): Fact => ({ kind: "throws", via, shown, ...(mark ? { mark } : {}) });

export const DISTANCE_EXPLAIN: OddsExplain = explainOf((say) => ({
  title: "남은 평균 던지기로 두 말 견주기",
  body: [
    "어느 말이 나기에 더 가까운지는 칸 수만으로 알 수 없어요. 말이 나기까지 평균 몇 번 던져야 하는지를 **남은 평균 던지기**라고 해요. 그 자리에서 수없이 많이 해 본다고 치고 나기까지 던진 횟수를 평균 낸 값이에요.",
    `그 말 하나만 움직이고 낙은 없다고 봐요. 윷·모로 한 번 더 던진 것도 한 번씩 세고, 한 차례에 모은 결과는 남은 평균 던지기가 가장 적어지는 차례로 써요. 말이 나면 남은 결과는 버려요. 지름길로 꺾는 것과 빽도로 물러나는 것도 모두 들어 있어요. ${say(throws([], "7.6번"))}, ${copula(say(throws(AT_START, "1.2번")))}.`,
    "판에 **가·나**를 붙인 두 말 가운데 남은 평균 던지기가 더 적은 말을 골라요.",
  ],
}));

/** 정답 화면 자리를 정하는 씨앗(말 견주기 묶음) */
const CLOSER_SLOT_SEED = "yut/closer";

/**
 * 말 견주기 문제 묶음: 정답 화면 자리는 공용 셈(`answerSlots`)이 정한다. 적은 정답과 다르면 두 말을 바꿔 그린다:
 * 판정의 말 차례, 그림의 가·나 표시, 근거 항목의 표시, 해설의 **가**·**나**(가·나 모두 받침이 없어 조사는 그대로다).
 * 견주기가 아닌 문제는 그대로 둔다
 */
function placeClosers(quizzes: readonly OddsQuiz[]): OddsQuiz[] {
  const closers = quizzes.filter((q) => q.judge.kind === "closer");
  const slots = answerSlots(
    CLOSER_SLOT_SEED,
    closers.map((q) => q.quiz.options.length),
  );
  const swapTag = (t: string) => (t === "가" ? "나" : "가");
  return quizzes.map((q) => {
    const k = closers.indexOf(q);
    if (k < 0 || q.judge.kind !== "closer") return q;
    const slot = slots[k] as number;
    const placed = { ...q.quiz, placed: CLOSER_SLOT_SEED };
    if (slot === q.quiz.answer) return { ...q, quiz: placed };
    const [a, b] = q.judge.options as [ThrowValue[], ThrowValue[]];
    return {
      judge: { ...q.judge, options: [b, a] },
      quiz: {
        ...placed,
        scene: pair(b, a),
        answer: slot,
        explain: q.quiz.explain.replace(
          /\*\*(가|나)\*\*/g,
          (_m, t: string) => `**${swapTag(t)}**`,
        ),
      },
      facts: q.facts.map((f) =>
        f.kind === "throws" && f.mark
          ? { ...f, mark: swapTag(f.mark) as "가" | "나" }
          : f,
      ),
    };
  });
}

export const DISTANCE_QUIZZES: readonly OddsQuiz[] = placeClosers([
  quizOf({ kind: "closer", options: [AT_MO, AT_6] }, (say) => ({
    question: CLOSER,
    scene: pair(AT_MO, AT_6),
    options: ["가", "나"],
    answer: 0,
    explain: `모 칸에 멈춘 ${say(throws(AT_MO, "4.6번", "가"))}, 한 칸 더 간 6번 칸 ${copula(say(throws(AT_6, "6.1번", "나")))}. **가**는 다음에 지름길로 꺾어요. 모 칸을 지나친 **나**는 다음 지름길을 뒷모 칸에 멈춰야 탈 수 있어요.`,
  })),
  quizOf({ kind: "closer", options: [AT_11, AT_BACK_MO] }, (say) => ({
    question: CLOSER,
    scene: pair(AT_11, AT_BACK_MO),
    options: ["가", "나"],
    answer: 1,
    explain: `뒷모 칸에 멈춘 ${say(throws(AT_BACK_MO, "3.6번", "나"))}, 한 칸 지난 11번 칸 ${copula(say(throws(AT_11, "4.7번", "가")))}. 뒷모 칸에 멈춘 말은 지름길로 방을 지나 참먹이로 곧장 가요. 뒷모 칸을 지나친 말은 남은 지름길이 없어 바깥 길을 끝까지 돌아요.`,
  })),
  quizOf({ kind: "closer", options: [AT_9, AT_MO] }, (say) => ({
    question: CLOSER,
    scene: pair(AT_9, AT_MO),
    options: ["가", "나"],
    answer: 1,
    explain: `9번 칸 ${say(throws(AT_9, "5.3번", "가"))}, 모 칸에 멈춘 ${copula(say(throws(AT_MO, "4.6번", "나")))}. **가**가 번호로는 더 앞이지만, **나**는 지름길로 꺾어 판을 덜 돌아요.`,
  })),
  quizOf({ kind: "closer", options: [AT_CENTER, AT_16] }, (say) => ({
    question: CLOSER,
    scene: pair(AT_CENTER, AT_16),
    options: ["가", "나"],
    answer: 0,
    explain: `방에 멈춘 ${say(throws(AT_CENTER, "2.5번", "가"))}, 16번 칸 ${copula(say(throws(AT_16, "2.7번", "나")))}. 방에 멈춘 말은 참먹이 쪽 지름길로 곧장 가요.`,
  })),
  quizOf({ kind: "closer", options: [AT_START, AT_19] }, (say) => ({
    question: CLOSER,
    scene: pair(AT_START, AT_19),
    options: ["가", "나"],
    answer: 0,
    explain: `참먹이에 선 ${say(throws(AT_START, "1.2번", "가"))}, 19번 칸 ${copula(say(throws(AT_19, "1.4번", "나")))}. **가**는 빽도만 아니면 무엇이 나와도 나지만, 윷·모가 나오면 한 번 더 던져야 해서 한 번보다 조금 많아요. **나**는 도가 나오면 참먹이에 서기만 하고 아직 나지 않아요.`,
  })),
  quizOf(
    { kind: "change", via: AT_DO, value: -1, options: ["up", "same", "down"] },
    (say) => ({
      question:
        "도 자리 말에 **빽도**를 쓰면 이 말의 남은 평균 던지기는 어떻게 될까요?",
      scene: { pieces: [piece(AT_DO)], pending: [-1] },
      options: ["늘어나요", "그대로예요", "줄어요"],
      // 크기 말이라 차례를 깨지 않는다(늘어나요·그대로예요·줄어요 또는 거꾸로)
      ordered: true,
      answer: 2,
      explain: `한 칸 뒤 참먹이에 서요. 참먹이에 선 말은 빽도만 아니면 무엇이 나와도 나요. ${say(throws(AT_DO, "7.0번"))}, ${copula(say(throws(AT_START, "1.2번")))}.`,
    }),
  ),
]);
