/*
 * 윷놀이 배우기의 「말 길 모두 보기」·「모은 결과 쓰는 차례」 퀴즈(docs/60-curriculum-yut.md 초급, 3절 1번).
 * 말이 서는 곳·나는지·쓸 수 있는지는 손으로 쓰지 않고 엔진 `legalMoves`·`travel`·`step`으로 정한다.
 * 「어느 차례가 더 좋은가」 같은 정석은 채점하지 않는다. 규칙으로 정해지는 것만 묻는다.
 */
import {
  type Action,
  BACK_MO,
  CENTER,
  createYutScenario,
  DONE,
  HOME,
  JJI_MO,
  legalMoves,
  MO,
  nextPoint,
  type Position,
  START,
  step,
  type ThrowValue,
  throwName,
  travel,
  type YutState,
} from "@game/yut-engine";

import { josaOf, obj, ro, subj, topic } from "@/lib/josa";
import { answerSlots, shuffledOrder } from "@/tutorial/answer-slots";

import type { YutLesson, YutScene } from "./tutorial";
import { YUT_TUTORIAL_RULES as RULES } from "./tutorial-rules";

type Quiz = Extract<YutLesson["steps"][number], { kind: "quiz" }>;

/** 판에 붙이는 표시 글자 */
export const MARK_LETTERS = ["가", "나", "다", "라", "마"] as const;

export const DONE_OPTION = "판에서 나요";
export const DISCARD_OPTION = "쓸 수 없어 버려요";

/** 판에 없는 말에서 결과를 차례로 써서 닿는 자리(지나온 길까지 엔진 그대로). 날 수 없는 길이면 던진다 */
export function arrive(via: readonly ThrowValue[]): Position {
  let pos: Position = { point: HOME, trail: [] };
  for (const value of via) {
    const moved = travel(pos, value, RULES.landOnHome);
    if (!moved || moved.finished)
      throw new Error(`닿을 수 없는 길: ${via.join(",")}`);
    pos = moved.to;
  }
  return pos;
}

/** 점 이름. 바깥 길은 칸 번호, 대각선 칸은 어느 모서리(방)에서 몇째 칸인지 */
export function pointLabel(point: number): string {
  switch (point) {
    case START:
      return "참먹이";
    case MO:
      return "모 칸";
    case BACK_MO:
      return "뒷모 칸";
    case JJI_MO:
      return "찌모 칸";
    case CENTER:
      return "방";
    case 20:
      return "모에서 방 쪽 첫 칸";
    case 21:
      return "모에서 방 쪽 둘째 칸";
    case 23:
      return "방에서 찌모 쪽 첫 칸";
    case 24:
      return "방에서 찌모 쪽 둘째 칸";
    case 25:
      return "뒷모에서 방 쪽 첫 칸";
    case 26:
      return "뒷모에서 방 쪽 둘째 칸";
    case 27:
      return "방에서 참먹이 쪽 첫 칸";
    case 28:
      return "방에서 참먹이 쪽 둘째 칸";
    default:
      return `${point}번 칸`;
  }
}

/** 결과를 쓴 뒤: 판 점에 섬, 났음, 쓸 수 없어 버림 */
export type Outcome =
  | { kind: "point"; point: number }
  | { kind: "done" }
  | { kind: "discard" };

const sameOutcome = (a: Outcome, b: Outcome) =>
  a.kind === b.kind &&
  (a.kind !== "point" || (b.kind === "point" && a.point === b.point));

/** 판 위 내 말 하나(없으면 판에 말이 없음)와 결과 하나로 만든 장면의 상태 */
function pathState(from: Position, value: ThrowValue): YutState {
  return createYutScenario({
    rules: RULES,
    pieces:
      from.point === HOME
        ? []
        : [{ side: 0, point: from.point, trail: from.trail }],
    pending: [value],
  });
}

/** 엔진이 정한 결과: 그 말로 그 결과를 쓰는 수(`legalMoves`)가 없으면 버림 */
export function pathOutcome(
  from: Position,
  value: ThrowValue,
): { outcome: Outcome; path: number[] } {
  const option = legalMoves(pathState(from, value)).find(
    (o) => o.value === value && o.from === from.point,
  );
  if (!option) return { outcome: { kind: "discard" }, path: [] };
  return {
    outcome: option.finished
      ? { kind: "done" }
      : { kind: "point", point: option.to },
    path: option.path,
  };
}

/**
 * 틀린 보기를 만드는 걸음: `flip`이면 「멈추면 꺾고 지나가면 그대로」를 거꾸로 한다
 * (멈춘 모서리·방에서 꺾지 않고, 지나가는 모서리에서 꺾고, 지나가는 방에서 다른 대각선으로)
 */
function walk(from: Position, steps: number, flip: boolean): Outcome | null {
  if (steps < 1 || from.point === DONE) return null;
  if (from.point === START) return { kind: "done" };
  let point = from.point === HOME ? START : from.point;
  let prev = from.trail.at(-1);
  for (let i = 0; i < steps; i++) {
    const first = i === 0;
    let next = from.point === HOME && first ? 1 : nextPoint(point, prev, first);
    if (flip && !(from.point === HOME && first)) {
      if (point === MO) next = first ? 6 : 20;
      else if (point === BACK_MO) next = first ? 11 : 25;
      else if (point === CENTER)
        next = first ? (prev === 26 ? 27 : 23) : prev === 26 ? 23 : 27;
    }
    prev = point;
    point = next;
    if (point === START && i < steps - 1) return { kind: "done" };
  }
  return { kind: "point", point };
}

/** 보기 고르기: 정답과 틀린 후보(중복·말이 선 칸·버림 빼고 앞에서부터 셋) */
function pickChoices(
  answer: Outcome,
  candidates: readonly (Outcome | null)[],
  occupied: readonly number[],
): Outcome[] {
  const chosen: Outcome[] = [answer];
  for (const c of candidates) {
    if (!c || chosen.length >= 4) continue;
    if (c.kind === "point" && occupied.includes(c.point)) continue;
    if (c.kind === "discard" && answer.kind !== "discard") continue;
    if (chosen.some((x) => sameOutcome(x, c))) continue;
    chosen.push(c);
  }
  return chosen;
}

/**
 * 보기 → 판 표시와 보기 글. 점은 가·나·다…, 나기·버림은 글로 맨 뒤.
 * 정답이 점이면 그 점에 `slot`번째 글자(정답 화면 자리)를 붙인다. 자리는 묶음마다 공용 셈이 정한다(`placeGroup`).
 * 다른 점의 글자는 문제 열쇠 `key`로 섞어 판 번호 차례의 흔적을 남기지 않는다(공용 `shuffledOrder`)
 */
function layout(
  choices: readonly Outcome[],
  answer: Outcome,
  slot: number,
  key: string,
) {
  const sorted = choices
    .flatMap((c) => (c.kind === "point" ? [c.point] : []))
    .sort((a, b) => a - b);
  const n = sorted.length;
  const at = answer.kind === "point" ? sorted.indexOf(answer.point) : 0;
  const want = answer.kind === "point" && n > 0 ? Math.min(slot, n - 1) : 0;
  const points = (n > 0 ? shuffledOrder(key, n, at, want) : []).map(
    (i) => sorted[i] as number,
  );
  const marks = points.map((point, i) => ({
    point,
    label: MARK_LETTERS[i] as string,
  }));
  const options = [
    ...marks.map((m) => m.label),
    ...(choices.some((c) => c.kind === "done") ? [DONE_OPTION] : []),
    ...(choices.some((c) => c.kind === "discard") ? [DISCARD_OPTION] : []),
  ];
  const answerText =
    answer.kind === "done"
      ? DONE_OPTION
      : answer.kind === "discard"
        ? DISCARD_OPTION
        : (marks.find((m) => m.point === answer.point)?.label as string);
  return { marks, options, answer: options.indexOf(answerText) };
}

/** 보기 글이 가리키는 결과(시험이 엔진 결과와 맞춘다) */
export function outcomeOfOption(
  scene: YutScene,
  option: string,
): Outcome | null {
  if (option === DONE_OPTION) return { kind: "done" };
  if (option === DISCARD_OPTION) return { kind: "discard" };
  const mark = scene.marks?.find((m) => m.label === option);
  return mark ? { kind: "point", point: mark.point } : null;
}

const bold = (word: string) => `**${word}**`;
/** 굵게 쓴 결과 이름 + 조사 */
const boldWith = (word: string, of: (w: string) => string) =>
  `${bold(word)}${josaOf(word, of)}`;

/** 출발 자리를 묻는 말에 쓰는 이름. 길에 따라 빽도가 달라지는 자리는 온 길을 밝힌다 */
function startPhrase(from: Position): string {
  const prev = from.trail.at(-1);
  if (from.point === CENTER)
    return prev === 26
      ? "뒷모 칸에서 대각선을 따라 방에 온 말"
      : "모 칸에서 대각선을 따라 방에 온 말";
  if (from.point === JJI_MO)
    return prev === 24
      ? "방을 지나 대각선을 따라 찌모 칸에 온 말"
      : "바깥 길을 따라 찌모 칸에 온 말";
  if (from.point === START)
    return prev === 28
      ? "방에서 대각선을 따라 참먹이에 온 말"
      : "바깥 길을 따라 참먹이에 온 말";
  return `${pointLabel(from.point)}에 선 말`;
}

/** 길 묶음 하나의 문제: 어디에서(지나온 길까지) 어떤 결과를 쓰나 */
export interface PathSpec {
  /** 판에 없는 말에서 이 결과들을 차례로 써서 출발 자리에 온다 */
  via: ThrowValue[];
  value: ThrowValue;
}

export interface PathQuiz {
  spec: PathSpec;
  from: Position;
  outcome: Outcome;
  path: number[];
  scene: YutScene;
  quiz: Quiz;
}

/** 앞으로 가는 걸음의 해설: 꺾는지 → 지나간 모서리·방 → 몇 칸 → 선 곳 */
function forwardExplain(
  from: Position,
  value: ThrowValue,
  path: number[],
  outcome: Outcome,
): string {
  const name = throwName(value);
  const lines: string[] = [];
  if (from.point === HOME)
    lines.push("판에 없는 말은 참먹이 다음 1번 칸부터 세어 나가요.");
  else if (from.point === START)
    lines.push(
      "참먹이에 서 있던 말은 빽도가 아니면 무엇이 나와도 참먹이를 지나 나요.",
    );
  else if (from.point === MO || from.point === BACK_MO)
    lines.push(
      `${pointLabel(from.point)}에 멈춰 있던 말이라 첫걸음부터 지름길로 꺾어요.`,
    );
  else if (from.point === CENTER)
    lines.push("방에 멈춰 있던 말이라 첫걸음부터 참먹이 쪽 지름길로 꺾어요.");
  else if (from.point === JJI_MO)
    lines.push("찌모 칸에는 지름길이 없어서 바깥 길로 가요.");
  if (from.point !== START) {
    const passed = path.slice(0, -1);
    for (const [i, p] of passed.entries()) {
      if (p === MO || p === BACK_MO)
        lines.push(
          `${topic(pointLabel(p))} 지나가기만 해서 꺾지 않고 바깥 길로 가요.`,
        );
      else if (p === CENTER)
        lines.push(
          `방은 지나가기만 해서 타고 온 대각선을 따라 ${path[i + 1] === 27 ? "참먹이" : "찌모"} 쪽으로 가요.`,
        );
      else if (p === JJI_MO)
        lines.push("찌모 칸은 지나가기만 하고 바깥 길로 가요.");
    }
    if (outcome.kind === "done")
      lines.push(
        `${boldWith(name, topic)} ${Math.abs(value)}칸이라 참먹이를 지나 판에서 나요.`,
      );
    else if (outcome.kind === "point" && outcome.point === START)
      lines.push(
        `${Math.abs(value)}칸 가서 참먹이에 정확히 서요. 지나지 않았으니 아직 나지 않아요.`,
      );
    else if (outcome.kind === "point") {
      lines.push(
        `${Math.abs(value)}칸 가서 ${pointLabel(outcome.point)}에 서요.`,
      );
      if (
        outcome.point === MO ||
        outcome.point === BACK_MO ||
        outcome.point === CENTER
      )
        lines.push("여기에 멈췄으니 다음에는 지름길로 가요.");
    }
  }
  return lines.join(" ");
}

/** 빽도 해설: 지나온 길로 한 칸 뒤 */
function backExplain(from: Position, outcome: Outcome): string {
  if (outcome.kind === "discard")
    return "판에 내 말이 하나도 없으면 빽도는 쓸 수 없어 버려요. 판에 없는 말은 빽도로 나가지 못해요.";
  const to = outcome.kind === "point" ? outcome.point : START;
  const lines = [
    `빽도는 지나온 길로 한 칸 되돌아가요. ${pointLabel(to)}에서 왔으니 ${pointLabel(to)}에 서요.`,
  ];
  if (to === START)
    lines.push("참먹이에 섰으니 다음에 빽도가 아닌 결과가 나오면 나요.");
  if (to === MO || to === BACK_MO || to === CENTER)
    lines.push("여기에 멈췄으니 다음에는 지름길로 가요.");
  if (from.point === CENTER || from.point === JJI_MO || from.point === START)
    lines.push(
      "지금 선 칸이 같아도 온 길이 다르면 빽도로 돌아가는 칸이 달라요.",
    );
  return lines.join(" ");
}

/** `slot`: 정답 화면 자리(정답이 판의 점일 때 그 점의 글자 차례). 묶음으로 만들 때는 `placeGroup`이 정한다 */
export function pathQuiz(spec: PathSpec, slot = 0): PathQuiz {
  const from = arrive(spec.via);
  const { value } = spec;
  const { outcome, path } = pathOutcome(from, value);
  const back = value === -1;
  /** 참먹이에 닿기까지 걸음 수(참먹이에 서 있던 말은 0) */
  const toStart = from.point === START ? 0 : path.length;
  const candidates: (Outcome | null)[] = back
    ? [
        walk(from, 1, false),
        from.trail.length > 0
          ? { kind: "point", point: from.trail.at(-2) ?? START }
          : null,
        from.point === HOME
          ? { kind: "point", point: START }
          : { kind: "point", point: from.trail.at(-1) ?? START },
        walk(from, 1, true),
        { kind: "point", point: 1 },
      ]
    : [
        walk(from, value, true),
        walk(from, value + 1, false),
        walk(from, value - 1, false),
        walk(from, value + 1, true),
        walk(from, value - 1, true),
        walk(from, value + 2, false),
        // 나는 문제: 덜 간 자리(참먹이에 정확히 서는 곳 등)
        walk(from, value - 2, false),
        walk(from, value - 3, false),
        // 나는 문제: 참먹이를 바깥 길 한 칸처럼 지나쳐 다시 센 곳(난 것을 모르고 한 바퀴 더 도는 실수)
        ...(outcome.kind === "done"
          ? (
              [
                { kind: "point", point: value - toStart },
                { kind: "point", point: value - toStart + 1 },
              ] as Outcome[]
            ).filter((o) => o.kind === "point" && o.point > 0 && o.point < 20)
          : []),
      ];
  // 참먹이에 정확히 서는 문제는 「판에서 나요」를 꼭 보기로 둔다(서는 것과 나는 것을 가르게).
  if (outcome.kind === "point" && outcome.point === START)
    candidates.unshift({ kind: "done" });
  // 빽도로 참먹이에 서는 것도 「판에서 나요」와 가른다.
  if (back && outcome.kind === "point" && outcome.point === START)
    candidates.unshift({ kind: "done" });
  const occupied = from.point >= 0 ? [from.point] : [];
  const choices = pickChoices(outcome, candidates, occupied);
  const { marks, options, answer } = layout(
    choices,
    outcome,
    slot,
    `yut/path/${spec.via.join(",")}/${spec.value}`,
  );
  const name = throwName(value);
  const question =
    from.point === HOME
      ? back
        ? `판에 내 말이 하나도 없는데 ${boldWith(name, subj)} 나왔어요. 어떻게 될까요?`
        : `판에 없는 말을 ${boldWith(name, ro)} 새로 내면 어디에 설까요?`
      : // 온 길은 빽도에서만 서는 곳을 바꾸니, 앞으로 가는 문제는 선 칸만 말한다
        `${back ? startPhrase(from) : `${pointLabel(from.point)}에 선 말`}에 ${boldWith(name, obj)} 쓰면 어디에 설까요?`;
  const scene: YutScene = {
    pieces:
      from.point === HOME
        ? []
        : [{ side: 0, point: from.point, trail: [...from.trail] }],
    pending: [value],
    marks,
  };
  return {
    spec,
    from,
    outcome,
    path,
    scene,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options,
      answer,
      explain: back
        ? backExplain(from, outcome)
        : forwardExplain(from, value, path, outcome),
    },
  };
}

/*
 * 말 길 묶음 예순하나(docs/60 초급 「말 길 묶음 예순하나」)마다 문제 하나.
 * 출발 자리는 판에 없는 말에서 결과를 차례로 써서 만든다(지나온 길이 엔진 그대로라 실제 판에서 나올 수 있다).
 * 묶음을 빠짐없이 덮는지는 시험(tutorial-paths.test.ts)이 모든 자리 × 모든 결과로 본다.
 */

const AT_MO: ThrowValue[] = [5];
const AT_BACK_MO: ThrowValue[] = [4, 4, 2];
const AT_20: ThrowValue[] = [5, 1];
const AT_21: ThrowValue[] = [5, 2];
const AT_23: ThrowValue[] = [5, 4];
const AT_24: ThrowValue[] = [5, 5];
const AT_25: ThrowValue[] = [4, 4, 2, 1];
const AT_26: ThrowValue[] = [4, 4, 2, 2];
const AT_27: ThrowValue[] = [4, 4, 2, 3, 1];
const AT_28: ThrowValue[] = [4, 4, 2, 3, 2];
/** 모 쪽 대각선으로 방에 온 말 */
const AT_CENTER_A: ThrowValue[] = [5, 3];
/** 뒷모 쪽 대각선으로 방에 온 말 */
const AT_CENTER_B: ThrowValue[] = [4, 4, 2, 3];
/** 방을 지나 대각선으로 찌모 칸에 온 말 */
const AT_JJI_A: ThrowValue[] = [5, 4, 2];
/** 바깥 길로 찌모 칸에 온 말 */
const AT_JJI_OUT: ThrowValue[] = [4, 4, 4, 3];
/** 바깥 길로 참먹이에 온 말 */
const AT_START_OUT: ThrowValue[] = [4, 4, 4, 4, 2, 2];
/** 방에서 대각선으로 참먹이에 온 말 */
const AT_START_B: ThrowValue[] = [5, 3, 3];

/** 지름길 단원: 앞으로 가는 걸음 가운데 참먹이에 닿지 않는 것(29) */
export const SHORTCUT_PATHS: readonly PathSpec[] = [
  // 판에 없는 말
  { via: [], value: 3 },
  { via: [], value: 5 },
  // 바깥 길
  { via: [2], value: 2 },
  { via: [2], value: 3 },
  { via: [4, 3], value: 3 },
  { via: [4, 4, 4], value: 3 },
  { via: [3], value: 4 },
  { via: [4, 4], value: 3 },
  { via: [4, 4, 4, 2], value: 4 },
  // 모 칸
  { via: AT_MO, value: 2 },
  { via: AT_MO, value: 3 },
  { via: AT_MO, value: 5 },
  // 뒷모 칸
  { via: AT_BACK_MO, value: 1 },
  { via: AT_BACK_MO, value: 3 },
  { via: AT_BACK_MO, value: 4 },
  // 모에서 방 쪽
  { via: AT_20, value: 1 },
  { via: AT_20, value: 2 },
  { via: AT_20, value: 3 },
  { via: AT_20, value: 5 },
  { via: AT_21, value: 5 },
  // 방에서 찌모 쪽
  { via: AT_23, value: 1 },
  { via: AT_23, value: 2 },
  { via: AT_23, value: 4 },
  // 뒷모에서 방 쪽
  { via: AT_25, value: 1 },
  { via: AT_25, value: 2 },
  { via: AT_25, value: 3 },
  // 방에서 참먹이 쪽
  { via: AT_27, value: 1 },
  // 방
  { via: AT_CENTER_A, value: 2 },
  // 찌모 칸
  { via: AT_JJI_A, value: 4 },
];

/** 빽도와 나기 단원: 참먹이에 서거나 지나는 걸음(10)과 빽도(22) */
export const HOME_PATHS: readonly PathSpec[] = [
  { via: [4, 4, 4, 4, 2], value: 2 },
  { via: [4, 4, 4, 4, 1], value: 4 },
  { via: AT_25, value: 5 },
  { via: AT_26, value: 5 },
  { via: AT_27, value: 2 },
  { via: AT_28, value: 3 },
  { via: AT_CENTER_A, value: 3 },
  { via: AT_CENTER_B, value: 4 },
  { via: AT_JJI_A, value: 5 },
  { via: AT_START_OUT, value: 1 },
  // 빽도
  { via: [], value: -1 },
  { via: [3], value: -1 },
  { via: [4, 2], value: -1 },
  { via: [4, 4, 3], value: -1 },
  { via: [4, 4, 4, 4], value: -1 },
  { via: [1], value: -1 },
  { via: AT_MO, value: -1 },
  { via: AT_BACK_MO, value: -1 },
  { via: AT_20, value: -1 },
  { via: AT_21, value: -1 },
  { via: AT_23, value: -1 },
  { via: AT_24, value: -1 },
  { via: AT_25, value: -1 },
  { via: AT_26, value: -1 },
  { via: AT_27, value: -1 },
  { via: AT_28, value: -1 },
  { via: AT_CENTER_A, value: -1 },
  { via: AT_CENTER_B, value: -1 },
  { via: AT_JJI_OUT, value: -1 },
  { via: AT_JJI_A, value: -1 },
  { via: AT_START_OUT, value: -1 },
  { via: AT_START_B, value: -1 },
];

export const SHORTCUT_PATH_QUIZZES: readonly PathQuiz[] = placeGroup(
  "yut/shortcut-paths",
  SHORTCUT_PATHS,
  pathQuiz,
);
export const HOME_PATH_QUIZZES: readonly PathQuiz[] = placeGroup(
  "yut/home-paths",
  HOME_PATHS,
  pathQuiz,
);

/* ───────── 모은 결과 쓰는 차례 ───────── */

/** 움직일 말: 장면의 내 말 번호, 또는 판에 없는 새 말(`new`, 낸 뒤에는 그 말) */
export type PieceRef = number | "new";

export interface Use {
  value: ThrowValue;
  piece: PieceRef;
}

/** 결과를 차례로 써 본 끝: 말마다 자리, 쓰지 못한 결과(엔진 거절 글), 차례가 끝났나 */
export interface Played {
  /** 엔진이 받지 않은 걸음(그 뒤는 써 보지 않는다) */
  error: string | null;
  failed: { use: Use; from: number } | null;
  /** 장면의 말 번호(새 말은 `new`) → 끝 자리(났으면 DONE) */
  points: Map<PieceRef, number>;
  /** 걸음마다: 말과 결과, 끝 자리, 첫걸음에 꺾었나, 내 말을 업었나, 업힌 말과 함께 갔나 */
  moves: {
    use: Use;
    to: number;
    turned: boolean;
    stacked: boolean;
    /** 업은 장면의 말 */
    stackedOn: PieceRef[];
    carried: boolean;
    /** 지나간 점(마지막이 도착 점, 엔진 `moved.path`) */
    path: number[];
  }[];
  turnOver: boolean;
  discarded: boolean;
}

/** 장면에서 결과를 이 차례로 써 본다(엔진 `step`이 받는지, 어디에 서는지) */
export function playUses(scene: YutScene, uses: readonly Use[]): Played {
  let state = createYutScenario({
    rules: RULES,
    pieces: scene.pieces,
    ...(scene.pending ? { pending: scene.pending } : {}),
  });
  // 장면의 말 번호 → 상태의 말 번호(createYutScenario는 편마다 앞에서부터 채운다)
  const index = new Map<PieceRef, number>();
  const used = new Set<number>();
  for (const [i, p] of scene.pieces.entries()) {
    const at = state.pieces.findIndex(
      (q, j) =>
        !used.has(j) &&
        q.side === p.side &&
        q.point === p.point &&
        q.trail.join() === (p.trail ?? []).join(),
    );
    used.add(at);
    index.set(i, at);
  }
  const played: Played = {
    error: null,
    failed: null,
    points: new Map(),
    moves: [],
    turnOver: false,
    discarded: false,
  };
  for (const use of uses) {
    if (use.piece === "new" && !index.has("new")) {
      const free = state.pieces.findIndex(
        (q, j) =>
          q.side === 0 && q.point === HOME && ![...index.values()].includes(j),
      );
      index.set("new", free);
    }
    const at = index.get(use.piece) as number;
    const from = state.pieces[at]?.point as number;
    const action: Action = { type: "move", value: use.value, from };
    const result = step(state, 0, action);
    if (!result.ok) {
      played.error = result.error;
      played.failed = { use, from };
      break;
    }
    const moved = result.events.find((e) => e.type === "moved");
    const before = state;
    state = result.state;
    const to = state.pieces[at]?.point as number;
    // 이 걸음으로 업은 말: 도착 점에 먼저 서 있던 장면의 말
    const stackedOn = [...index]
      .filter(
        ([ref, j]) =>
          ref !== use.piece && to >= 0 && before.pieces[j]?.point === to,
      )
      .map(([ref]) => ref);
    played.discarded ||= result.events.some((e) => e.type === "discarded");
    played.turnOver ||= result.events.some((e) => e.type === "turnStarted");
    played.moves.push({
      use,
      to,
      turned:
        use.value > 0 && (from === MO || from === BACK_MO || from === CENTER),
      stacked: moved?.type === "moved" && moved.stacked > 0,
      stackedOn,
      carried: moved?.type === "moved" && moved.count > 1,
      path: moved?.type === "moved" ? [...moved.path] : [],
    });
  }
  for (const [ref, at] of index)
    played.points.set(ref, state.pieces[at]?.point as number);
  return played;
}

/** 보기 하나: 쓰는 차례(말에 결과 나눠 쓰기). `all`·`none`은 「어느 차례든 된다/안 된다」 */
type OrderOption =
  | { label: string; lead: string; uses: Use[] }
  | { label: string; all: true }
  | { label: string; none: true };

export interface OrderSpec {
  scene: YutScene;
  question: string;
  /** 「어디에 서나」: 이 차례로 쓰면 이 말이 서는 곳을 가·나·다로 고른다 */
  where?: { uses: Use[]; piece: PieceRef };
  /** 「어떻게 쓰나」: 조건을 채우는 보기를 고른다(엔진으로 써 본다) */
  choose?: { options: OrderOption[]; goal: (p: Played) => boolean };
}

export interface OrderQuiz {
  spec: OrderSpec;
  quiz: Quiz;
}

const pieceName = (scene: YutScene, ref: PieceRef) =>
  ref === "new"
    ? "새 말"
    : `${scene.marks?.find((m) => m.point === scene.pieces[ref as number]?.point)?.label ?? ""} 말`;

/**
 * 걸음 하나를 이을 꼴(「…에 서고」)과 맺을 꼴(「…에 서요」)로.
 * 말이 여럿이면 말 이름을 앞에 두되 앞 걸음과 같은 말이면 뺀다. `named`면 쓴 결과 이름을 붙인다
 */
function moveWords(
  scene: YutScene,
  move: Played["moves"][number],
  who: string,
  named: boolean,
  next: boolean,
): { mid: string; end: string } {
  // 업힌 묶음이 함께 가면 말 이름 대신 「업힌 두 말은」
  const subject = move.carried ? "업힌 두 말" : who;
  // 결과 이름 없이 같은 말의 다음 걸음을 이을 때는 「이어서」로 이어 쓴 걸음임을 밝힌다
  const again = !named && !subject && next ? "이어서 " : "";
  const head = `${subject ? `${topic(subject)} ` : ""}${again}${named ? `${ro(throwName(move.use.value))} ` : ""}${move.turned ? "지름길에 들어가 " : ""}`;
  if (move.to === DONE)
    return { mid: `${head}판에서 나고`, end: `${head}판에서 나요` };
  const at = `${head}${pointLabel(move.to)}에 서`;
  if (!move.stacked) return { mid: `${at}고`, end: `${at}요` };
  const other = move.stackedOn[0];
  const whom = other === undefined ? "내 말" : pieceName(scene, other);
  return {
    mid: `${at}서 ${obj(whom)} 업고`,
    end: `${at}서 ${obj(whom)} 업어요`,
  };
}

/** 써 본 결과를 한 문장으로 */
function playedWords(
  scene: YutScene,
  played: Played,
  many: boolean,
  named = true,
): string {
  const parts = played.moves.map((m, i) => {
    const prev = played.moves[i - 1]?.use.piece;
    const who =
      many && prev !== m.use.piece ? pieceName(scene, m.use.piece) : "";
    const words = moveWords(scene, m, who, named, i > 0);
    return i === played.moves.length - 1 ? words.end : words.mid;
  });
  const notes: string[] = [];
  // 지나가기만 한 모·뒷모 칸: 멈추지 않았으니 꺾지 않는다(말 길 해설 forwardExplain과 같은 말)
  const passed = new Set<number>(
    played.moves.flatMap((m) =>
      m.path.slice(0, -1).filter((p) => p === MO || p === BACK_MO),
    ),
  );
  for (const p of [MO, BACK_MO])
    if (passed.has(p))
      notes.push(`${topic(pointLabel(p))} 지나가기만 해서 꺾지 않아요.`);
  // 찌모 칸에 멈춘 뒤 다음 결과를 썼으면, 왜 꺾지 않았는지 밝힌다
  if (
    played.moves.some((m, i) => m.to === JJI_MO && i < played.moves.length - 1)
  )
    notes.push("찌모 칸에는 지름길이 없어서 멈춰도 꺾지 않아요.");
  const done =
    parts.length > 0 ? [`${parts.join(", ")}.`, ...notes].join(" ") : "";
  if (played.failed) {
    const { use, from } = played.failed;
    const name = throwName(use.value);
    const why =
      from === HOME
        ? `${topic(name)} 판에 없는 말에 쓸 수 없어요.`
        : from === DONE
          ? `이미 난 말에는 ${obj(name)} 쓸 수 없어요.`
          : `${topic(name)} 그 말에 쓸 수 없어요.`;
    return `${done ? `${done} ` : ""}${why}`;
  }
  if (!played.turnOver && (scene.pending?.length ?? 0) > played.moves.length)
    return `${done ? `${done} ` : ""}쓸 수 있는 말이 있으면 모은 결과는 버리지 않고 모두 써야 해요.`;
  return done;
}

/** `slot`: 정답 화면 자리(표시 글자 문제는 정답 점의 글자 차례, 글 보기 문제는 정답 보기 자리). 묶음은 `placeGroup`이 정한다 */
export function orderQuiz(spec: OrderSpec, slot = 0): OrderQuiz {
  const { scene } = spec;
  const many = scene.pieces.length > 1;
  if (spec.where) {
    const { uses, piece } = spec.where;
    const played = playUses(scene, uses);
    if (played.error) throw new Error(`${spec.question}: ${played.error}`);
    const at = played.points.get(piece) as number;
    const answer: Outcome =
      at === DONE ? { kind: "done" } : { kind: "point", point: at };
    // 틀린 보기: 다른 차례로 쓴 끝, 첫 결과만 쓴 곳, 둘째 결과만 쓴 곳
    const reversed = playUses(scene, [...uses].reverse());
    const firstOnly = playUses(scene, uses.slice(0, 1));
    const secondOnly = playUses(scene, uses.slice(1, 2));
    const asOutcome = (p: Played): Outcome | null => {
      if (p.error) return null;
      const v = p.points.get(piece) as number;
      return v === DONE ? { kind: "done" } : { kind: "point", point: v };
    };
    const occupied = scene.pieces.map((p) => p.point);
    const choices = pickChoices(
      answer,
      [asOutcome(reversed), asOutcome(firstOnly), asOutcome(secondOnly)],
      occupied,
    );
    const {
      marks,
      options,
      answer: index,
    } = layout(choices, answer, slot, `yut/order/${spec.question}`);
    const withMarks: YutScene = { ...scene, marks };
    return {
      spec,
      quiz: {
        kind: "quiz",
        question: spec.question,
        scene: withMarks,
        options,
        answer: index,
        explain: playedWords(withMarks, played, many),
      },
    };
  }
  const choose = spec.choose as NonNullable<OrderSpec["choose"]>;
  const tried = choose.options.map((o) =>
    "uses" in o ? { option: o, played: playUses(scene, o.uses) } : null,
  );
  const ok = tried.map(
    (t) => t !== null && t.played.error === null && choose.goal(t.played),
  );
  const seqCount = tried.filter((t) => t !== null).length;
  const okCount = ok.filter(Boolean).length;
  const answer = choose.options.findIndex((o, i) =>
    "all" in o
      ? okCount === seqCount
      : "none" in o
        ? okCount === 0
        : ok[i] === true && okCount === 1,
  );
  const explain = tried
    .flatMap((t) =>
      // 보기 글(「개를 먼저 쓰면」·「가 말에 윷, 나 말에 걸을 쓰면」)이 어느 결과를 어떤 차례로 쓰는지 이미 말하니 결과 이름은 뺀다
      t
        ? [`${t.option.lead} ${playedWords(scene, t.played, many, false)}`]
        : [],
    )
    .join(" ");
  // 글 보기: 정답을 `slot` 자리에 두고 나머지는 문제 열쇠로 섞는다(공용 `shuffledOrder`)
  const labels = choose.options.map((o) => o.label);
  const at = Math.min(slot, labels.length - 1);
  return {
    spec,
    quiz: {
      kind: "quiz",
      question: spec.question,
      scene,
      options: shuffledOrder(
        `yut/order/${spec.question}`,
        labels.length,
        answer,
        at,
      ).map((i) => labels[i] as string),
      answer: at,
      explain,
    },
  };
}

/** 표시 글자(가·나·다…) 보기 수 */
function letterCount(q: Quiz): number {
  return q.options.filter((o) =>
    (MARK_LETTERS as readonly string[]).includes(o),
  ).length;
}

/**
 * 문제 묶음 만들기: 먼저 만들어 보기 수와 정답 종류를 보고, 공용 셈(`answerSlots`, 씨앗 `seed`)으로 정답 화면
 * 자리를 정한 뒤 그 자리로 다시 만든다. 표시 글자 문제는 정답이 판의 점이면 글자 수 안의 자리, 「판에서 나요」·「버려요」
 * 같은 글이 정답이면 그 글 자리 그대로다. 화면에서 다시 섞지 않게 `placed`를 단다
 */
function placeGroup<S, Q extends { quiz: Quiz }>(
  seed: string,
  specs: readonly S[],
  make: (spec: S, slot: number) => Q,
): Q[] {
  const first = specs.map((s) => make(s, 0).quiz);
  const fits = (q: Quiz, slot: number) => {
    const letters = letterCount(q);
    if (letters === 0) return true;
    return q.answer >= letters ? slot === q.answer : slot < letters;
  };
  // 둘 수 있는 자리 안에서 고르게 채우지 못하면 공용 셈이 오류를 낸다(조용히 다른 자리로 돌아가지 않는다)
  const slots = answerSlots(
    seed,
    first.map((q) => q.options.length),
    { allowed: (i, slot) => fits(first[i] as Quiz, slot) },
  );
  return specs.map((s, i) => {
    const made = make(s, slots[i] as number);
    return { ...made, quiz: { ...made.quiz, placed: seed } };
  });
}

const piece = (via: ThrowValue[]) => {
  const at = arrive(via);
  return { side: 0, point: at.point, trail: at.trail };
};
const mark = (via: ThrowValue[], label: string) => ({
  point: arrive(via).point,
  label,
});
/** 끝에 말이 지름길 칸(대각선)을 지났나 */
const tookShortcut = (p: Played) =>
  p.moves.some((m) => m.turned) ||
  p.moves.some((m) => m.to >= 20 && m.to !== DONE);

/** 한 번 더 단원: 같은 말에 이어 쓰기·다른 말에 나눠 쓰기·업기(6) */
export const BONUS_ORDERS: readonly OrderSpec[] = [
  {
    scene: { pieces: [piece([4, 2])], pending: [4, 3] },
    question: "6번 칸 말에 **윷**을 먼저, **걸**을 나중에 쓰면 어디에 설까요?",
    where: {
      uses: [
        { value: 4, piece: 0 },
        { value: 3, piece: 0 },
      ],
      piece: 0,
    },
  },
  {
    scene: { pieces: [piece([4, 2])], pending: [4, 3] },
    question:
      "이번에는 6번 칸 말에 **걸**을 먼저, **윷**을 나중에 쓰면 어디에 설까요?",
    where: {
      uses: [
        { value: 3, piece: 0 },
        { value: 4, piece: 0 },
      ],
      piece: 0,
    },
  },
  {
    scene: { pieces: [piece([3])], pending: [4, 2] },
    question:
      "3번 칸 말이 **윷**과 **개**를 모두 써서 지름길로 꺾어 들어가게 하려면 어느 결과를 먼저 쓸까요?",
    choose: {
      options: [
        {
          label: "개를 먼저 써요",
          lead: "개를 먼저 쓰면",
          uses: [
            { value: 2, piece: 0 },
            { value: 4, piece: 0 },
          ],
        },
        {
          label: "윷을 먼저 써요",
          lead: "윷을 먼저 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 2, piece: 0 },
          ],
        },
        { label: "어느 차례든 꺾어요", all: true },
        { label: "어느 차례든 꺾지 못해요", none: true },
      ],
      goal: tookShortcut,
    },
  },
  {
    scene: { pieces: [piece([4, 4, 3])], pending: [4, 1] },
    question:
      "11번 칸 말이 **윷**과 **도**를 모두 써서 지름길로 꺾어 들어가게 하려면 어느 결과를 먼저 쓸까요?",
    choose: {
      options: [
        {
          label: "윷을 먼저 써요",
          lead: "윷을 먼저 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 1, piece: 0 },
          ],
        },
        {
          label: "도를 먼저 써요",
          lead: "도를 먼저 쓰면",
          uses: [
            { value: 1, piece: 0 },
            { value: 4, piece: 0 },
          ],
        },
        { label: "어느 차례든 꺾어요", all: true },
        { label: "어느 차례든 꺾지 못해요", none: true },
      ],
      goal: tookShortcut,
    },
  },
  {
    scene: {
      pieces: [piece([1]), piece([4, 3])],
      pending: [4, 3],
      marks: [mark([1], "가"), mark([4, 3], "나")],
    },
    question:
      "판에 가·나로 표시한 말 둘을 모두 모 칸이나 뒷모 칸에 세우려면 **윷**과 **걸**을 어떻게 쓸까요?",
    choose: {
      options: [
        {
          label: "가 말에 윷, 나 말에 걸",
          lead: "가 말에 윷, 나 말에 걸을 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 3, piece: 1 },
          ],
        },
        {
          label: "가 말에 걸, 나 말에 윷",
          lead: "가 말에 걸, 나 말에 윷을 쓰면",
          uses: [
            { value: 3, piece: 0 },
            { value: 4, piece: 1 },
          ],
        },
        {
          label: "가 말에 윷, 걸 차례로",
          lead: "가 말에 윷, 걸 차례로 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 3, piece: 0 },
          ],
        },
        {
          label: "나 말에 걸, 윷 차례로",
          lead: "나 말에 걸, 윷 차례로 쓰면",
          uses: [
            { value: 3, piece: 1 },
            { value: 4, piece: 1 },
          ],
        },
      ],
      goal: (p) =>
        [0, 1].every((i) => {
          const at = p.points.get(i);
          return at === MO || at === BACK_MO;
        }),
    },
  },
  {
    scene: {
      pieces: [piece([1]), piece([3])],
      pending: [4, 2],
      marks: [mark([1], "가"), mark([3], "나")],
    },
    question:
      "판에 가·나로 표시한 말 둘이 모 칸에서 만나 업히게 하려면 **윷**과 **개**를 어떻게 쓸까요?",
    choose: {
      options: [
        {
          label: "가 말에 윷, 나 말에 개",
          lead: "가 말에 윷, 나 말에 개를 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 2, piece: 1 },
          ],
        },
        {
          label: "가 말에 개, 나 말에 윷",
          lead: "가 말에 개, 나 말에 윷을 쓰면",
          uses: [
            { value: 2, piece: 0 },
            { value: 4, piece: 1 },
          ],
        },
        {
          label: "나 말에 윷, 개 차례로",
          lead: "나 말에 윷, 개 차례로 쓰면",
          uses: [
            { value: 4, piece: 1 },
            { value: 2, piece: 1 },
          ],
        },
        {
          label: "가 말에 윷, 개 차례로",
          lead: "가 말에 윷, 개 차례로 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 2, piece: 0 },
          ],
        },
      ],
      goal: (p) => p.points.get(0) === MO && p.points.get(1) === MO,
    },
  },
];

/** 빽도와 나기 단원: 나기와 빽도가 끼는 쓰는 차례(4) */
export const HOME_ORDERS: readonly OrderSpec[] = [
  {
    scene: {
      pieces: [piece([4, 4, 4, 4, 1]), piece(AT_27)],
      pending: [4, 3],
      marks: [mark([4, 4, 4, 4, 1], "가"), mark(AT_27, "나")],
    },
    question:
      "판에 가·나로 표시한 말 둘을 모두 나게 하려면 **윷**과 **걸**을 어떻게 쓸까요?",
    choose: {
      options: [
        {
          label: "가 말에 윷, 나 말에 걸",
          lead: "가 말에 윷, 나 말에 걸을 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 3, piece: 1 },
          ],
        },
        {
          label: "가 말에 걸, 나 말에 윷",
          lead: "가 말에 걸, 나 말에 윷을 쓰면",
          uses: [
            { value: 3, piece: 0 },
            { value: 4, piece: 1 },
          ],
        },
        {
          label: "가 말에 윷, 걸 차례로",
          lead: "가 말에 윷, 걸 차례로 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: 3, piece: 0 },
          ],
        },
        {
          label: "나 말에 걸, 윷 차례로",
          lead: "나 말에 걸, 윷 차례로 쓰면",
          uses: [
            { value: 3, piece: 1 },
            { value: 4, piece: 1 },
          ],
        },
      ],
      goal: (p) => p.points.get(0) === DONE && p.points.get(1) === DONE,
    },
  },
  {
    scene: { pieces: [piece([1])], pending: [4, -1] },
    question:
      "1번 칸 말에 **윷**과 **빽도**를 모두 써서 나게 하려면 어느 결과를 먼저 쓸까요?",
    choose: {
      options: [
        {
          label: "빽도를 먼저 써요",
          lead: "빽도를 먼저 쓰면",
          uses: [
            { value: -1, piece: 0 },
            { value: 4, piece: 0 },
          ],
        },
        {
          label: "윷을 먼저 써요",
          lead: "윷을 먼저 쓰면",
          uses: [
            { value: 4, piece: 0 },
            { value: -1, piece: 0 },
          ],
        },
        { label: "어느 차례든 나요", all: true },
        { label: "어느 차례든 나지 못해요", none: true },
      ],
      goal: (p) => p.points.get(0) === DONE,
    },
  },
  {
    scene: { pieces: [], pending: [4, -1] },
    question:
      "판에 내 말이 하나도 없을 때 **윷**과 **빽도**가 모였어요. 어떻게 쓸까요?",
    choose: {
      options: [
        {
          label: "윷으로 새 말을 낸 뒤 그 말에 빽도",
          lead: "윷으로 새 말을 낸 뒤 그 말에 빽도를 쓰면",
          uses: [
            { value: 4, piece: "new" },
            { value: -1, piece: "new" },
          ],
        },
        {
          label: "빽도로 새 말을 낸 뒤 그 말에 윷",
          lead: "빽도로 새 말을 내려 하면",
          uses: [
            { value: -1, piece: "new" },
            { value: 4, piece: "new" },
          ],
        },
        {
          label: "윷만 쓰고 빽도는 버려요",
          lead: "윷만 쓰면",
          uses: [{ value: 4, piece: "new" }],
        },
        {
          label: "둘 다 버려요",
          lead: "둘 다 버리려 해도",
          uses: [],
        },
      ],
      goal: (p) => p.turnOver && !p.discarded,
    },
  },
  {
    scene: { pieces: [piece([4, 2])], pending: [4, -1] },
    question:
      "6번 칸 말에 **빽도**를 먼저, **윷**을 나중에 쓰면 어디에 설까요?",
    where: {
      uses: [
        { value: -1, piece: 0 },
        { value: 4, piece: 0 },
      ],
      piece: 0,
    },
  },
];

export const BONUS_ORDER_QUIZZES: readonly OrderQuiz[] = placeGroup(
  "yut/bonus-orders",
  BONUS_ORDERS,
  orderQuiz,
);
export const HOME_ORDER_QUIZZES: readonly OrderQuiz[] = placeGroup(
  "yut/home-orders",
  HOME_ORDERS,
  orderQuiz,
);
