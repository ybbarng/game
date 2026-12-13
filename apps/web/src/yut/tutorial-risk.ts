/*
 * 윷놀이 배우기의 「잡힐 자리 피하기」 퀴즈(docs/60-curriculum-yut.md 중급, 3절 3번).
 * tutorial-odds.ts와 같은 방식이다: 글 속 숫자는 손으로 적지 않고 근거 항목(`RiskFact`)이 「대상 이름 + 값」으로 채운다.
 * 시험(tutorial-risk.test.ts)이 항목마다 값을 `@game/yut-ai`의 `captureRisk`·`landChance`(실제 차례 규칙으로 센
 * 한 차례 안에 설 확률)로 다시 세고, 정답 보기도 같은 함수로 다시 구한다.
 */
import { type ThrowValue, throwName } from "@game/yut-engine";

import { copula, obj, ro, subj } from "@/lib/josa";
import { answerSlots } from "@/tutorial/answer-slots";
import type { YutLesson, YutScene } from "./tutorial";
import { arrive, pointLabel } from "./tutorial-paths";

type Step = YutLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/** 보기 가·나 */
export const LABELS = ["가", "나"] as const;

/**
 * 문제 장면: 내 말 가·나(판에 없는 말에서 결과를 차례로 써서 닿은 자리), 판 위 상대 말들, 모아 둔 결과 하나.
 * 적지 않은 말은 판에 없다(엔진 장면 그대로). 결과를 가나 나에 쓰면 차례가 상대에게 넘어간다
 */
export interface RiskScene {
  mine: readonly [ThrowValue[], ThrowValue[]];
  opp: readonly ThrowValue[][];
  value: ThrowValue;
}

/** 상대 말 하나: 장면의 판 위 상대 말 번호, 또는 판에 없는 상대 말 */
export type Attacker = number | "home";

/**
 * 글에 들어가는 숫자 하나와 그 근거. `shown`이 보일 값이다.
 * - line: 판에 상대 말 하나와 내 말 하나만 바깥 길에 있을 때, 내 말이 상대 말에서 `gap`칸 앞(-1은 1칸 뒤)이면 잡힐 확률
 * - risk: 장면에서 결과를 `use`(0 가, 1 나)에 쓴 뒤 상대가 다음 차례에 내 말을 하나라도 잡을 확률
 * - gap: 장면에서(`use`가 있으면 그 말에 결과를 쓴 뒤) 내 말 `piece`가 상대 말 `from`에서 몇 칸 앞인지(「n칸 앞」, 「1칸 뒤」)
 * - alone: 그때 판에 상대 말 `from`과 내 말 `piece`만 있다면 그 상대 말이 다음 차례에 내 말 자리에 설 확률
 */
export type RiskFact =
  | { kind: "line"; gap: number; shown: string }
  | { kind: "risk"; scene: RiskScene; use: 0 | 1; shown: string }
  | {
      kind: "gap" | "alone";
      scene: RiskScene;
      piece: 0 | 1;
      from: Attacker;
      use?: 0 | 1;
      shown: string;
    };

/** 상대 말 이름 */
export function attackerName(scene: RiskScene, from: Attacker): string {
  if (from === "home") return "판에 없는 상대 말";
  const via = scene.opp[from];
  if (!via) throw new Error(`없는 상대 말: ${from}`);
  return `${pointLabel(arrive(via).point)} 상대 말`;
}

const gapWord = (gap: number) => (gap < 0 ? `${-gap}칸 뒤` : `${gap}칸 앞`);

/** 근거 항목을 글에 넣는 꼴: 대상 이름 + 값 */
export function toldRisk(fact: RiskFact): string {
  switch (fact.kind) {
    case "line":
      return `${gapWord(fact.gap)} ${fact.shown}`;
    case "risk":
      return `**${LABELS[fact.use]}**에 쓸 때 ${fact.shown}`;
    case "gap":
      return `${attackerName(fact.scene, fact.from)} ${fact.shown}`;
    case "alone":
      return `${attackerName(fact.scene, fact.from)}에게 잡힐 확률은 ${fact.shown}`;
  }
}

/**
 * 문제가 가르치는 개념. 시험(tutorial-risk.test.ts)은 개념마다 「그 개념만 모르는 풀이」를 짝지어 두고,
 * 그 풀이로는 이 문제의 정답이 나오지 않는지 본다.
 * - progress: 더 나아가는 것보다 잡힐 확률을 먼저 본다(모르면: 더 나아가는 쪽을 고른다)
 * - distance: 가까울수록 위험한 것이 아니라 두세 칸 앞이 가장 위험하다(모르면: 가장 가까운 거리가 먼 쪽을 고른다)
 * - bonus: 윷·모로 더 던진 결과를 이어 쓴다(모르면: 한 번 던진 결과만 센다)
 * - back: 빽도로 물러나 잡는다(모르면: 빽도를 쓰지 못한다고 센다)
 * - home: 판에 없는 상대 말도 들어오며 잡는다(모르면: 판 위 상대 말만 센다)
 * - shortcut: 모서리·방에 멈춘 상대 말은 지름길로 꺾는다(모르면: 상대 말이 꺾지 않고 가던 길로 간다고 센다)
 * - share: 상대는 한 차례에 모은 결과를 여러 말이 나눠 쓴다(모르면: 상대 말마다 따로 센 확률을 더한다)
 */
export type RiskConcept =
  | "progress"
  | "distance"
  | "bonus"
  | "back"
  | "home"
  | "shortcut"
  | "share";

export interface RiskQuiz {
  quiz: Quiz;
  concept: RiskConcept;
  scene: RiskScene;
  facts: RiskFact[];
}

export interface RiskExplain {
  step: Explain;
  facts: RiskFact[];
}

type Say = (fact: RiskFact) => string;

function collect<T>(make: (say: Say) => T): { made: T; facts: RiskFact[] } {
  const facts: RiskFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldRisk(fact);
  });
  return { made, facts };
}

/** 장면을 배우기 장면으로: 내 말 가·나에 표시를 붙이고 결과 하나를 모아 둔다 */
export function riskYutScene(scene: RiskScene): YutScene {
  const mine = scene.mine.map((via) => arrive(via));
  return {
    pieces: [
      ...mine.map((at) => ({ side: 0, point: at.point, trail: at.trail })),
      ...scene.opp.map((via) => {
        const at = arrive(via);
        return { side: 1, point: at.point, trail: at.trail };
      }),
    ],
    pending: [scene.value],
    waiting: true,
    marks: mine.map((at, i) => ({
      point: at.point,
      label: LABELS[i] as string,
    })),
  };
}

/** 해설에서 쓰는 근거 항목 */
interface Says {
  /** 내 말 `piece`가 상대 말 `from`에서 몇 칸 앞인지(`use`가 있으면 그 말에 결과를 쓴 뒤) */
  gap: (piece: 0 | 1, from: Attacker, shown: string, use?: 0 | 1) => string;
  /** 상대 말 `from` 하나만 있다면 내 말 `piece` 자리에 설 확률 */
  alone: (piece: 0 | 1, from: Attacker, shown: string, use?: 0 | 1) => string;
  /** 처음 설명의 거리별 잡힐 확률 */
  line: (gap: number, shown: string) => string;
}

/**
 * 문제 하나. 물음은 모든 문제가 같고, 해설은 까닭 글 뒤에 두 보기의 잡힐 확률을 붙인다.
 * `risks`는 가·나에 썼을 때 잡힐 확률(보일 값)
 */
function riskQuiz(
  concept: RiskConcept,
  written: RiskScene,
  writtenAnswer: 0 | 1,
  writtenRisks: [string, string],
  reason: (s: Says) => string,
  slot: number,
): RiskQuiz {
  // 정답 화면 자리(`slot`, 묶음마다 공용 셈)가 적은 정답과 다르면 두 말을 바꿔 그린다: 가·나 표시, 근거 항목의 말 번호,
  // 해설의 **가**·**나**, 두 보기의 확률을 함께 바꾼다(가·나 모두 받침이 없어 조사는 그대로다)
  const flip = slot !== writtenAnswer;
  const sw = <T extends 0 | 1>(i: T): T => (flip ? ((1 - i) as T) : i);
  const scene: RiskScene = flip
    ? {
        ...written,
        mine: [written.mine[1], written.mine[0]] as RiskScene["mine"],
      }
    : written;
  const risks = flip ? [writtenRisks[1], writtenRisks[0]] : writtenRisks;
  const { made, facts } = collect((say) => {
    const part =
      (kind: "gap" | "alone") =>
      (piece: 0 | 1, from: Attacker, shown: string, use?: 0 | 1) =>
        say({
          kind,
          scene,
          piece: sw(piece),
          from,
          shown,
          ...(use === undefined ? {} : { use: sw(use) }),
        });
    const told = reason({
      gap: part("gap"),
      alone: part("alone"),
      line: (gap, shown) => say(line(gap, shown)),
    });
    const why = flip
      ? told.replace(/\*\*(가|나)\*\*/g, (_m, t: string) =>
          t === "가" ? "**나**" : "**가**",
        )
      : told;
    const first = say({ kind: "risk", scene, use: 0, shown: risks[0] ?? "" });
    const second = say({ kind: "risk", scene, use: 1, shown: risks[1] ?? "" });
    return `${why} 잡힐 확률은 ${first}, ${copula(second)}.`;
  });
  return {
    quiz: {
      kind: "quiz",
      question: `모은 결과 ${obj(`**${throwName(scene.value)}**`)} 어느 말에 써야 잡힐 확률이 낮을까요?`,
      scene: riskYutScene(scene),
      options: [...LABELS],
      answer: slot,
      explain: made,
      placed: RISK_SLOT_SEED,
    },
    concept,
    scene,
    facts,
  };
}

/** 정답 화면 자리를 정하는 씨앗(문제 열을 한 묶음으로) */
const RISK_SLOT_SEED = "yut/risk";

/** 문제 자료(적은 대로): 개념, 장면, 정답(0 가, 1 나), 가·나에 쓸 때 확률, 까닭 */
type RiskSpec = [
  RiskConcept,
  RiskScene,
  0 | 1,
  [string, string],
  (s: Says) => string,
];

/** 문제 묶음: 정답 화면 자리는 공용 셈(`answerSlots`)이 정한다 */
function riskQuizzes(specs: readonly RiskSpec[]): RiskQuiz[] {
  const slots = answerSlots(
    RISK_SLOT_SEED,
    specs.map(() => LABELS.length),
  );
  return specs.map((s, i) => riskQuiz(...s, slots[i] as number));
}

/** 바깥 길 n번 칸(1~19)으로 가는 길: 4칸씩 가다 나머지(모·뒷모 칸에 멈추지 않는다) */
function outer(n: number): ThrowValue[] {
  const via: ThrowValue[] = [];
  let point = 0;
  while (n - point > 4) {
    via.push(4);
    point += 4;
  }
  via.push((n - point) as ThrowValue);
  return via;
}

/** 모 칸에 멈춘 말 */
const AT_MO: ThrowValue[] = [5];
/** 모 칸에서 지름길로 꺾어 방 쪽 둘째 칸에 선 말 */
const MO_SECOND: ThrowValue[] = [5, 2];
/** 바깥 길로 와 뒷모 칸에 멈춘 말 */
const AT_BACK_MO: ThrowValue[] = [4, 4, 2];

const line = (gap: number, shown: string): RiskFact => ({
  kind: "line",
  gap,
  shown,
});

export const RISK_EXPLAIN: RiskExplain = (() => {
  const { made, facts } = collect((say) => ({
    title: "잡힐 자리 피하기",
    body: [
      "말을 옮길 때는 옮긴 뒤 상대가 다음 차례에 내 말을 잡을 수 있는지도 봐요. 상대가 내 말을 잡는 쪽으로 결과를 쓴다고 볼 때, 다음 차례에 내 말을 하나라도 잡을 수 있을 확률을 **잡힐 확률**이라고 해요.",
      "상대도 던질 것을 다 던진 뒤 모은 결과를 원하는 차례로 원하는 말에 써요. 윷·모로 더 던진 결과를 이어 쓰고 빽도로 물러나기도 하니, 한 번 던져 닿는 거리만 보면 안 돼요. 낙은 없다고 봐요.",
      "판에 없는 상대 말은 아직 판에 나가지 않은 말이에요. 판 아래 줄에 편마다 몇 개 남았는지 보여요. 이 말도 참먹이에서 들어오면서 내 말을 잡을 수 있어요.",
      `판에 없는 말은 빼고, 판 위에 상대 말 하나와 내 말 하나만 바깥 길에 있다고 해 봐요. 내 말이 상대 말이 갈 방향으로 몇 칸 앞에 있느냐에 따라 잡힐 확률은 ${say(line(1, "13.6%"))}, ${say(line(2, "40.9%"))}, ${say(line(3, "41.5%"))}, ${say(line(4, "13.4%"))}, ${say(line(5, "4.7%"))}, ${say(line(6, "5.8%"))}, ${copula(say(line(7, "6.7%")))}. 개·걸이 가장 잘 나와서 두세 칸 앞이 가장 위험해요. 상대 말 바로 뒤도 빽도로 물러나 잡을 수 있어서 ${copula(say(line(-1, "4.5%")))}.`,
      "판에 없는 상대 말에게는 바깥 길의 칸 번호가 곧 몇 칸 앞인지예요.",
      "상대는 같은 차례에 어느 말로든 내 말 하나만 잡으면 돼요. 그래서 상대 말이나 내 말이 여럿이어도 말마다 확률을 더하지 않고 한꺼번에 세요. 한 번 모은 결과로 두 곳에 모두 닿을 수 있으면 한 번만 세요. 모·뒷모·방에 멈춘 상대 말은 다음에 지름길로 꺾는다는 것도 잊지 마세요.",
      "판에 **가·나**를 붙인 내 말 둘 가운데 어느 말에 모은 결과를 써야 잡힐 확률이 낮은지 골라요.",
    ],
  }));
  return { step: { kind: "explain", ...made }, facts };
})();

export const RISK_QUIZZES: readonly RiskQuiz[] = riskQuizzes([
  // 3칸 앞 말을 4칸 앞으로. 뒷모 칸에 멈추는 쪽이 더 나아가지만 가가 위험한 거리에 남는다
  [
    "progress",
    { mine: [outer(15), outer(9)], opp: [outer(12)], value: 1 },
    0,
    ["13.4%", "42.6%"],
    (s) =>
      `**가**는 ${s.gap(0, 0, "3칸 앞")}에 있어요. 도를 쓰면 ${ro(s.gap(0, 0, "4칸 앞", 0))} 가고, 9번 칸에 남는 **나**는 상대 말 뒤라 거의 잡히지 않아요. **나**에 쓰면 뒷모 칸에 서고, **가**는 그 자리에 남아요.`,
  ],
  // 1칸 앞 말을 2칸 앞으로 옮기면 더 위험하다
  [
    "distance",
    { mine: [outer(13), outer(18)], opp: [outer(12)], value: 1 },
    1,
    ["41.3%", "20.4%"],
    (s) =>
      `**가**는 ${s.gap(0, 0, "1칸 앞")}에 있어요. 도를 쓰면 ${ro(s.gap(0, 0, "2칸 앞", 0))} 가서 더 위험해져요. **나**에 쓰면 **가**가 그 자리에 남아요.`,
  ],
  // 더 멀리 가도 윷·모 뒤에 개·걸이 붙어 닿는 거리면 더 잘 잡힌다
  [
    "bonus",
    { mine: [outer(17), outer(7)], opp: [outer(12)], value: 2 },
    1,
    ["6.7%", "4.7%"],
    (s) =>
      `**가**에 개를 쓰면 **가**는 ${s.gap(0, 0, "7칸 앞", 0)}에 서요. 이 거리는 윷 뒤 걸, 모 뒤 개처럼 흔한 결과를 이어 써서 닿아요. 7번 칸 **나**도 ${s.gap(1, "home", "7칸 앞")}에 있어, 잡히는 결과가 **가**와 많이 겹쳐요. **나**에 쓰면 **나**는 9번 칸으로 가고 **가**는 ${s.gap(0, 0, "5칸 앞")}에 남아요. 이 거리는 주로 모 한 번이나 윷 뒤 도로 닿아서, 더 가까워도 덜 잡혀요.`,
  ],
  // 상대 말 바로 뒤는 빽도로 잡힌다. 빽도로 한 칸 더 물러나면 닿지 않는다
  [
    "back",
    { mine: [outer(11), outer(18)], opp: [outer(12)], value: -1 },
    0,
    ["5.9%", "9.7%"],
    (s) =>
      `**가**는 ${s.gap(0, 0, "1칸 뒤")}에 있어 상대가 빽도로 물러나면 잡혀요. 빽도를 **가**에 쓰면 뒷모 칸으로 물러나요. 상대 말은 빽도로 한 칸만 물러나니 닿지 못해서, **가**가 ${copula(s.alone(0, 0, "0.0%", 0))}. **나**에 쓰면 ${ro(s.gap(1, 0, "5칸 앞", 1))} 물러나고 **가**는 그 자리에 남아요.`,
  ],
  // 빽도로 물러나 가장 위험한 거리를 벗어난다
  [
    "distance",
    { mine: [outer(14), outer(16)], opp: [outer(12)], value: -1 },
    0,
    ["25.3%", "82.5%"],
    (s) =>
      `**가**는 ${s.gap(0, 0, "2칸 앞")}, **나**는 ${s.gap(1, 0, "4칸 앞")}에 있어요. 빽도를 **가**에 쓰면 ${ro(s.gap(0, 0, "1칸 앞", 0))} 물러나요. **나**에 쓰면 ${ro(s.gap(1, 0, "3칸 앞", 1))} 물러나 **가**와 함께 가장 위험한 거리에 서요.`,
  ],
  // 판 위에 상대 말이 없어도 판에 없는 상대 말이 들어오며 잡는다
  [
    "home",
    { mine: [outer(1), outer(8)], opp: [], value: 2 },
    1,
    ["42.5%", "14.4%"],
    (s) =>
      `판 위에 상대 말이 없어도 판에 없는 상대 말이 들어오며 잡을 수 있어요. **가**에 개를 쓰면 **가**는 ${s.gap(0, "home", "3칸 앞", 0)}에 서요. **나**에 쓰면 **나**는 뒷모 칸에 서서 거의 잡히지 않고, **가**는 ${s.gap(0, "home", "1칸 앞")}에 남아요.`,
  ],
  // 두 말이 같은 거리면 잡히는 결과가 겹쳐 덜 위험하다
  [
    "share",
    { mine: [outer(2), outer(15)], opp: [outer(12)], value: 1 },
    0,
    ["41.8%", "48.9%"],
    (s) =>
      `**가**에 도를 쓰면 **가**는 ${s.gap(0, "home", "3칸 앞", 0)}, **나**는 ${s.gap(1, 0, "3칸 앞")}에 있어요. **나**에 쓰면 **가**는 ${s.gap(0, "home", "2칸 앞")}, **나**는 ${s.gap(1, 0, "4칸 앞", 1)}에 있어요. 두 말이 같은 거리에 있으면 잡히는 결과가 겹쳐서, 거리가 다를 때보다 덜 위험해요.`,
  ],
  // 뒷모 칸에 멈춘 상대 말은 지름길로 꺾어 바로 앞 바깥 길 칸으로 오지 않는다
  [
    "shortcut",
    { mine: [outer(9), outer(13)], opp: [AT_BACK_MO, outer(15)], value: 3 },
    0,
    ["1.2%", "18.8%"],
    (s) =>
      `뒷모 칸에 멈춘 상대 말은 다음에 지름길로 꺾어서 바깥 길 앞쪽 칸으로 오지 않아요. **가**에 걸을 쓰면 **가**는 12번 칸에 서요. 번호로는 그 말 바로 앞쪽이지만 **가**가 ${copula(s.alone(0, 0, "0.0%", 0))}. **나**에 쓰면 **나**는 ${s.gap(1, 1, "1칸 앞", 1)}에 서고, **가**는 ${s.gap(0, 0, "1칸 뒤")}에 남아요.`,
  ],
  // 뒷모 칸에 멈춘 상대 말은 지름길로 꺾어 방을 노린다
  [
    "shortcut",
    { mine: [MO_SECOND, outer(12)], opp: [AT_BACK_MO], value: 1 },
    1,
    ["41.7%", "1.9%"],
    (s) =>
      `뒷모 칸에 멈춘 상대 말은 다음에 지름길로 꺾어요. **가**에 도를 쓰면 방에 서서 ${subj(s.gap(0, 0, "3칸 앞", 0))} 돼요. **나**는 번호로는 그 말 앞이지만, 도를 써서 13번 칸에 서도 **나**가 ${copula(s.alone(1, 0, "0.6%", 1))}. 빽도로 물러났다가 윷을 써야만 닿아요.`,
  ],
  // 상대 말 셋(판에 없는 말 포함)이 같은 결과로만 잡게 모으면, 더한 값보다 훨씬 덜 위험하다
  [
    "share",
    { mine: [outer(3), MO_SECOND], opp: [AT_MO, AT_BACK_MO], value: 1 },
    1,
    ["52.7%", "41.5%"],
    (s) =>
      `**나**에 도를 쓰면 **나**는 방에 서요. 방은 ${s.gap(1, 0, "3칸 앞", 1)}, ${s.gap(1, 1, "3칸 앞", 1)}에 있고, **가**도 ${s.gap(0, "home", "3칸 앞")}에 남아요. 세 곳 모두 같은 거리라 잡히는 결과가 같아요. **가**에 쓰면 **가**는 ${s.gap(0, "home", "4칸 앞", 0)}, **나**는 ${s.gap(1, 0, "2칸 앞")}에 있어 잡히는 결과가 갈려요. 상대 말마다 확률을 따로 더하면 **나**에 쓸 때가 더 위험해 보이지만, 같은 결과로 여러 말에 닿아도 한 번만 세요.`,
  ],
]);
