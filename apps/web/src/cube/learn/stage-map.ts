// 과정마다 전체 흐름을 보이는 단계 지도(2026-11-04 사용자 요청 「전체 몇 단계로 맞추게 되는지 흐름을 쭉 보여 주고 진행」).
// 과정 시작(준비 단원 뒤)에 지도 단원을 붙이고, 단원 머리에는 「n단계 중 k단계」 띠를 보인다.
// 시연 수는 단계마다 나눠 둔다: 풀이 함수(`@game/cube-ai`)가 단계 꼬리표대로 푼 것을 옮겨 적었고,
// 풀이 함수와 순서가 다른 초보자 과정은 단원의 공식으로 짰다. stage-map.test.ts가 단계 끝마다 그 단계 목표가 되는지 본다.
// 3×3 처음 맞추기는 대회 섞기 하나를 단원의 경우별 정해진 길(beginner-path.ts)로 푼 수다(2026-11-10).
import { solvedCube } from "@game/cube-engine";

import { type PathStageId, play, runStage, stepMoves } from "./beginner-path";
import {
  BEGINNER_222_STAGES,
  FROM333_222_STAGES,
  play as play222,
  solve222,
} from "./beginner-path-222";
import { BEGINNER_STAGE_WORDS } from "./beginner-words";
import { type Edge5Step, runEdges555, stepMoves5 } from "./big-edges-555";
import {
  type BigPathStep,
  playN,
  runCenters,
  runEdges444,
  stepMovesBig,
} from "./big-path";
import { solveReduced } from "./big-solve";
import { CF_MAP_STEP, solveCornersFirst } from "./corners-first-path";
import { CFOP_1LLL_LESSONS } from "./lessons-cfop-1lll";
import { ZZ_ZBLL_LESSONS } from "./lessons-zz-zbll";
import { solveTwoLook } from "./ll-compare";
import {
  ONE_ALG_FLIP_BEFORE,
  ONE_ALG_ORDER,
  oneAlgMoves,
  runOneAlgStage,
} from "./one-alg-path";
import {
  runTwistFirstStage,
  TWIST_FIRST_FLIP_BEFORE,
  TWIST_FIRST_ORDER,
  twistFirstMoves,
} from "./twist-first-path";
import type {
  Course,
  CourseStage,
  Lesson,
  LessonStep,
  QuizSpec,
} from "./types";
import { solveYau, type YauStageId } from "./yau-solve";
import { solveZzByRules } from "./zz-path";
import { ROUX_LL_WORDS, ZZ_BLOCK_WORDS, ZZ_EOLINE_WORDS } from "./zz-words";

/** ZZ 지도 시연: 단원 규칙으로 푼 수를 EO라인 / 블록 / 마지막 층으로 나눈다(docs/47 16-17) */
function zzDemoMoves(scramble: string): string[] {
  const z = solveZzByRules(scramble);
  return [z.eoline, `${z.left} ${z.right}`, z.ll];
}

export interface StageDemo {
  /** 맞춘 큐브에서 섞는 수 */
  scramble: string;
  /** 단계마다 푸는 수(stages와 같은 차례) */
  moves: string[];
  /** 수를 낸 곳(풀이 함수 이름과 꼬리표 묶음, 또는 「단원 공식」) */
  source: string;
}

export interface StageSpec {
  stages: CourseStage[];
  /** 다른 해법 카드의 단계로 배우는 강의 띠(`Course.altStages`) */
  altStages?: CourseStage[];
  demo?: StageDemo;
  /** 지도 단원 첫 단계 첫머리에 붙일 맥락(지금까지 한 것 → 이번에 할 것) */
  lead?: string;
  /** 단계 이름에 든 낱말 풀이(지도 단원 첫 쪽의 차례 문장 바로 뒤, 바로 온 사람용, docs/47 16-82) */
  terms?: string;
  /** 지도 강을 열기 전에 보면 좋은 강(`Lesson.before`, 낱말을 모두 푸는 소개 강이 있을 때, docs/47 16-83) */
  before?: string[];
  /** 지도 단원에 더할 고르기 문제(자동 「다음 단계」 문제 뒤) */
  quizzes?: QuizSpec[];
}

// 풀이 함수가 낸 수(대회 섞기 3×3 씨앗 21). 4×4·5×5는 대회 섞기 씨앗 3을 단원 규칙으로 푼 수(아래 bigDemoMoves)
const CFOP_SCRAMBLE =
  "L2 D2 U' L2 F2 D F2 U2 B2 D' L' F' R2 B U' F2 U R B L R2";

// 3×3 초보자: 흰 십자 → 첫 층 코너(흰 면 위) → 뒤집고 둘째 층 → 노란 십자 → 옆면 → 코너 자리 → 방향.
// 단원 규칙으로 푼 단계별 수(둘째 층 앞에 뒤집기 z2)
const BEGINNER_333_SCRAMBLE =
  "U F R2 U2 R U' F U' F2 R U F R F2 R2 F' R U' R U";
const BEGINNER_333_STAGES: PathStageId[] = [
  "cross",
  "corners",
  "second",
  "yellow-cross",
  "edges",
  "corner-place",
  "corner-twist",
];
const BEGINNER_333_MOVES = (() => {
  let s = play(solvedCube(3), BEGINNER_333_SCRAMBLE);
  return BEGINNER_333_STAGES.map((id) => {
    const flip = id === "second" ? "z2" : "";
    s = play(s, flip);
    const r = runStage(id, s);
    s = r.state;
    return [flip, ...r.steps.map(stepMoves)].filter(Boolean).join(" ");
  });
})();

// CFOP 시연의 십자·F2L(solveCfop가 CFOP_SCRAMBLE을 푼 수, 아래 cfop.demo와 같다)
const CFOP_CROSS = "z2 L' B R L2 F' D";
const CFOP_F2L =
  "F L2 F2 L2 F' B2 R' U2 R U2 B2 B' R B' R' B2 U F' U2 F R U R'";

// 2단계 OLL·PLL: 아래 두 층은 CFOP와 같은 십자·F2L(「3×3 십자와 F2L」 강의, docs/60 3절 2번), 마지막 층은 2단계 OLL·PLL로
// (docs/47 16-25). 대회 섞기 3×3 씨앗 5를 solveCfop가 푼 십자·F2L을 옮겨 적었다. CFOP 시연 섞기(씨앗 21)는 F2L 뒤에
// 노란 십자가 이미 있어 걸음 하나가 비어, 네 걸음 모두 할 일이 있는 섞기를 쓴다(시험이 단계마다 시작 전에는 목표가 아닌지 본다).
// 풀이 함수가 짝 사이에 낸 「L' L'」는 같은 일을 하는 L2 한 수로 줄였다(시험이 같은 상태가 되는지 본다)
export const TWO_LOOK_SCRAMBLE =
  "L2 D' L2 F2 U2 L2 U R2 U L2 B' U2 L' B' D R' F' D F2 R' U'";
export const TWO_LOOK_CROSS = "z2 F2 L D' L' F' D'";
export const TWO_LOOK_F2L =
  "R' F U2 R F' L2 F2 L' F2 L2 F' L2 F U' L U L U L' U2 B' U2 B";
function twoLookDemoMoves(scramble: string): string[] {
  const s = play(
    solvedCube(3),
    `${scramble} ${TWO_LOOK_CROSS} ${TWO_LOOK_F2L}`,
  );
  // 걸음마다 한 단계(노란 십자·노란 면·코너 자리·엣지 자리, docs/47 16-41)
  return [TWO_LOOK_CROSS, TWO_LOOK_F2L, ...solveTwoLook(s).steps4];
}

// 코너 방향 먼저: 일곱 단계 모두 twist-first-path.ts(신광사 설명서 공식)로, 둘째 층 앞에서 흰 면을 아래로 뒤집는다
// (docs/47 16-33). 초보자 섞기는 엣지 방향 뒤 위 엣지가 윗면 돌리기만으로 맞아 「엣지 위치」 단계가 비므로, 일곱 단계마다
// 할 일이 있는 섞기를 쓴다(시험이 단계마다 시작 전에는 목표가 아닌지 본다)
const TWIST_FIRST_SCRAMBLE =
  "D B2 D2 B L B U R2 B2 F D' L2 R2 F2 B2 F U D' L2 B'";
function twistFirstDemoMoves(scramble: string): string[] {
  let s = play(solvedCube(3), scramble);
  const text = (xs: string[]) => xs.filter(Boolean).join(" ");
  return TWIST_FIRST_ORDER.map((id) => {
    const flip = id === TWIST_FIRST_FLIP_BEFORE ? "z2" : "";
    s = play(s, flip);
    const r = runTwistFirstStage(id, s);
    s = r.state;
    return text([flip, ...r.steps.map(twistFirstMoves)]);
  });
}

// 공식 하나로 맞추기(docs/56): 흰 십자는 처음 맞추기 규칙, 나머지는 one-alg-path.ts. 첫 층 코너·위 코너 방향·위 코너
// 위치 앞에서 큐브를 위아래로 뒤집는다(ONE_ALG_FLIP_BEFORE)
const ONE_ALG_SCRAMBLE = TWIST_FIRST_SCRAMBLE;
function oneAlgDemoMoves(scramble: string): string[] {
  let s = play(solvedCube(3), scramble);
  const text = (xs: string[]) => xs.filter(Boolean).join(" ");
  return ONE_ALG_ORDER.map((id) => {
    const flip = ONE_ALG_FLIP_BEFORE.includes(id) ? "z2" : "";
    s = play(s, flip);
    const r = runOneAlgStage(id, s);
    s = r.state;
    return text([flip, ...r.steps.map(oneAlgMoves)]);
  });
}

// 코너 먼저(docs/47 16-59): 단원 규칙으로 푼 수를 지도 걸음 둘(코너 여덟 · 엣지 열둘)로 묶는다. 단계 사이의
// 뒤집기·돌려 쥐기(z2·z)도 그 단계 수에 든다
const CORNERS_FIRST_SCRAMBLE = TWIST_FIRST_SCRAMBLE;
function cornersFirstDemoMoves(scramble: string): string[] {
  const { stages } = solveCornersFirst(play(solvedCube(3), scramble));
  const text = (xs: string[]) => xs.filter(Boolean).join(" ");
  return ["corners", "edges"].map((step) =>
    text(
      stages.filter((st) => CF_MAP_STEP[st.id] === step).map((st) => st.moves),
    ),
  );
}

// 2×2 둘: 같은 섞기 하나를 단원의 경우별 정해진 길(beginner-path-222.ts)로 푼 수(2026-11-10)
const SCRAMBLE_222 = "R U' F2 R' U R2 F' U2 R F' U";
const BEGINNER_222_MOVES = solve222(
  play222(solvedCube(2), SCRAMBLE_222),
  BEGINNER_222_STAGES,
).moves;
const FROM333_222_MOVES = solve222(
  play222(solvedCube(2), SCRAMBLE_222),
  FROM333_222_STAGES,
).moves;

// 4×4·5×5 축소법: 같은 섞기를 단원 규칙으로 푼 수(2026-11-10, docs/47 16-16). 센터 big-path.ts runCenters,
// 엣지 4×4 runEdges444·5×5 runEdges555, 3×3처럼 big-solve.ts solveReduced(패리티 포함)
const SCRAMBLE_444 =
  "Uw2 U2 F U' Uw' F D2 R2 F' D' U' Uw2 F Rw R' Uw R2 Uw F' Rw2 F' U Rw' R' Fw2 Uw' L' Uw2 D2 L Uw2 U F Rw' B2 Uw Rw B U2 L2";
const SCRAMBLE_555 =
  "Rw2 U2 B2 U' Lw B' D' L Uw2 R2 D Rw2 B' Lw2 Fw2 L' Rw Uw Lw' Uw2 U Fw2 L' Bw Lw B Rw2 D' F2 Rw' U B' Fw2 Dw Rw Lw2 Dw Uw' U' F2 Uw2 Fw F' B2 Uw' Lw Fw Dw' F2 Rw B2 Bw' Fw2 Rw2 Bw2 Lw U' Uw2 Fw2 F";
function bigDemoMoves(n: 4 | 5, scramble: string): string[] {
  let s = playN(n, solvedCube(n), scramble);
  const centers = runCenters(n, s);
  s = centers.state;
  const edges = n === 4 ? runEdges444(s) : runEdges555(s);
  s = edges.state;
  const rest = solveReduced(n, s);
  const joinAll = (xs: string[]) => xs.filter(Boolean).join(" ");
  return [
    joinAll(centers.steps.map(stepMovesBig)),
    joinAll(
      n === 4
        ? (edges.steps as BigPathStep[]).map(stepMovesBig)
        : (edges.steps as Edge5Step[]).map(stepMoves5),
    ),
    joinAll(rest.stages.map((x) => x.moves)),
  ];
}

/** 4×4 야우 지도 시연: 야우 풀이 함수(단원 규칙)로 푼 수. 「엣지 묶기」 단원은 마지막 십자 엣지와 엣지 여덟을 함께 가르친다 */
function yauDemoMoves(scramble: string): string[] {
  const by = new Map(
    solveYau(playN(4, solvedCube(4), scramble)).stages.map((st) => [
      st.id,
      st.moves,
    ]),
  );
  const get = (id: YauStageId) => by.get(id) ?? "";
  const joinAll = (xs: string[]) => xs.filter(Boolean).join(" ");
  return [
    get("centers-ud"),
    get("cross3"),
    get("centers-rest"),
    joinAll([get("last-cross"), get("edges")]),
    get("three"),
  ];
}

export const STAGE_SPECS: Record<string, StageSpec> = {
  "333-beginner": {
    stages: [
      {
        title: "흰 십자",
        lessons: ["333-safe-turns", "333-white-cross"],
        goal: "white-cross",
      },
      {
        title: "첫 층 코너",
        lessons: ["333-first-corners-up"],
        goal: "first-layer",
      },
      {
        title: "둘째 층 엣지",
        lessons: ["333-second-layer"],
        goal: "second-layer",
      },
      { title: "노란 십자", lessons: ["333-ll-cross"], goal: "yellow-cross" },
      { title: "옆면 맞추기", lessons: ["333-ll-edges"], goal: "yellow-edges" },
      {
        title: "코너 자리",
        lessons: ["333-ll-corner-place"],
        goal: "ll-corners-placed",
      },
      {
        title: "코너 방향",
        lessons: ["333-ll-corner-twist"],
        goal: "solved",
      },
    ],
    demo: {
      scramble: BEGINNER_333_SCRAMBLE,
      moves: BEGINNER_333_MOVES,
      source: "단원 공식",
    },
    // 바로 온 사람이 단계 이름(첫 층·둘째 층·노란 십자)을 처음 보게 되어서(docs/47 16-83)
    terms: BEGINNER_STAGE_WORDS,
    quizzes: [
      {
        question:
          "마지막 코너 방향 단계에서는 앞에서 배운 공식을 다시 써요. 몇째 단계에서 처음 배울까요?",
        choices: ["2단계(첫 층 코너)", "4단계(노란 십자)", "6단계(코너 자리)"],
        answer: 0,
        why: "첫 층 코너에서 쓴 R' D' R D를 마지막에 다시 써요.",
      },
      {
        question: "끝까지 맞추는 데 외울 공식은 모두 몇 개일까요?",
        choices: ["여섯 개", "열두 개", "스무 개 넘게"],
        answer: 0,
        why: "R' D' R D, 둘째 층 넣기 둘(앞에서·오른쪽에서), F R U R' U' F', R U R' U R U2 R' U, U R U' L' U R' U' L. 몇 개는 끝에서부터 거꾸로도 쳐요.",
      },
    ],
  },
  "222-beginner": {
    // 층·D·거꾸로·코너 돌리기·첫 층은 「2×2 한눈에」 강이 푼다(docs/47 16-83)
    before: ["222-intro"],
    stages: [
      {
        title: "첫 층",
        lessons: ["222-first-layer-up"],
        goal: "2x2-first-layer",
      },
      { title: "윗면", lessons: ["222-top-face"], goal: "2x2-top-face" },
      { title: "위 층 자리", lessons: ["222-top-layer"], goal: "solved" },
    ],
    demo: {
      scramble: SCRAMBLE_222,
      moves: BEGINNER_222_MOVES,
      source: "단원 공식",
    },
    quizzes: [
      {
        question: "2×2 첫 층에서 쓰는 공식은?",
        choices: ["R' D' R D와 그 거꾸로", "F R U R' U' F'"],
        answer: 0,
        why: "첫 층은 코너 돌리기 R' D' R D와 그 거꾸로만 써요. F R U R' U' F'은 3×3에서 엣지를 맞출 때 쓰는 공식이라 2×2 첫 층에서는 안 써요.",
      },
    ],
  },
  "222-from333": {
    stages: [
      {
        title: "첫 층",
        lessons: ["222-from333-first-layer-up"],
        goal: "2x2-first-layer",
      },
      {
        title: "코너 자리",
        lessons: ["222-from333-corner-place"],
        goal: "2x2-corners-placed",
      },
      {
        title: "코너 방향",
        lessons: ["222-from333-corner-twist"],
        goal: "solved",
      },
    ],
    demo: {
      scramble: SCRAMBLE_222,
      moves: FROM333_222_MOVES,
      source: "단원 공식",
    },
    quizzes: [
      {
        question: "이 세 단계는 3×3 처음 맞추기의 어느 단계와 같을까요?",
        choices: [
          "첫 층 코너·코너 자리·코너 방향",
          "흰 십자·둘째 층 엣지·노란 십자",
        ],
        answer: 0,
        why: "2×2는 코너뿐이라 3×3의 코너 단계만 남아요.",
      },
    ],
  },
  "333-twist-first": {
    // 신광사 설명서 1~7단계. 해법 카드 띠와 같은 일곱 단계
    stages: [
      { title: "흰 십자", lessons: ["333-tf-cross"], goal: "white-cross" },
      {
        title: "첫 층 코너",
        lessons: ["333-tf-corners"],
        goal: "first-layer",
      },
      {
        title: "둘째 층 엣지",
        lessons: ["333-tf-second"],
        goal: "second-layer",
      },
      { title: "엣지 방향", lessons: ["333-tf-eo"], goal: "yellow-cross" },
      { title: "엣지 위치", lessons: ["333-tf-ep"], goal: "yellow-edges" },
      { title: "코너 방향", lessons: ["333-tf-twist"], goal: "oll" },
      { title: "코너 위치", lessons: ["333-tf-place"], goal: "solved" },
    ],
    lead: "예전 문방구 신광사 큐브 설명서의 해법이에요. 설명서 공식으로 흰 면과 첫 층, 둘째 층을 맞추고, 위 층은 엣지 블럭의 방향과 자리를 맞추고, 코너 블럭은 방향, 그러니까 노란색이 어느 쪽을 보는지를 먼저 맞추고 자리를 나중에 맞춰요.",
    demo: {
      scramble: TWIST_FIRST_SCRAMBLE,
      moves: twistFirstDemoMoves(TWIST_FIRST_SCRAMBLE),
      source: "단원 규칙(twist-first-path.ts runTwistFirstStage, 일곱 단계)",
    },
    quizzes: [
      {
        question: "이 해법은 위 층 엣지 블럭을 맞춘 다음 무엇부터 맞출까요?",
        choices: [
          "위 층 코너 블럭의 방향(노란색을 모두 위로)",
          "위 층 코너 블럭의 자리",
        ],
        answer: 0,
        why: "위 층 엣지 블럭 뒤에 코너 블럭의 방향을 먼저 맞추고, 마지막에 코너 블럭의 자리를 맞춰요.",
      },
    ],
  },
  "333-corners-first": {
    // 해법 지도 걸음 둘 그대로(docs/47 16-59)
    stages: [
      { title: "코너 여덟", lessons: ["333-cf-corners"], goal: "cf-corners" },
      { title: "엣지 열둘", lessons: ["333-cf-edges"], goal: "solved" },
    ],
    lead: "코너 블럭은 처음 맞추기 공식으로, 엣지 블럭은 가운데 층을 돌리는 공식으로 맞춰요.",
    demo: {
      scramble: CORNERS_FIRST_SCRAMBLE,
      moves: cornersFirstDemoMoves(CORNERS_FIRST_SCRAMBLE),
      source: "단원 규칙(corners-first-path.ts solveCornersFirst)",
    },
    quizzes: [
      {
        question: "「코너 여덟」을 마치면 큐브는 어떤 모습일까요?",
        choices: [
          "코너 블럭 여덟만 맞고 엣지 블럭은 흩어진 모습",
          "흰 면 쪽 첫 층이 다 맞은 모습",
        ],
        answer: 0,
        why: "코너 여덟에서는 엣지 블럭을 보지 않아요. 엣지 블럭 열둘은 다음 단계 「엣지 열둘」에서 모두 넣어요.",
      },
    ],
  },
  "333-one-alg": {
    // 기준 영상 차례(docs/56 3-1). 흰 십자 강은 3×3 처음 맞추기 강의에 있다
    stages: [
      { title: "흰 십자", lessons: [], goal: "white-cross" },
      {
        title: "첫 층 코너",
        lessons: ["333-one-alg-corners"],
        goal: "first-layer",
      },
      {
        title: "둘째 층 엣지",
        lessons: ["333-one-alg-second"],
        goal: "second-layer",
      },
      { title: "노란 십자", lessons: ["333-one-alg-eo"], goal: "yellow-cross" },
      {
        title: "위 엣지 위치",
        lessons: ["333-one-alg-ep"],
        goal: "yellow-edges",
      },
      { title: "위 코너 방향", lessons: ["333-one-alg-twist"], goal: "oll" },
      { title: "위 코너 위치", lessons: ["333-one-alg-place"], goal: "solved" },
    ],
    // 바로 온 사람이 「트위스트」를 처음 보게 되어서 이름을 먼저 푼다(docs/47 16-83)
    lead: "이 해법의 공식은 R U R' U'예요. 이 네 수를 「트위스트」라고 불러요. 흰 십자는 3×3 처음 맞추기와 같고, 그 뒤 여섯 단계는 트위스트 덩어리를 쥐는 방향과 치는 횟수를 바꿔 맞춰요. 노란 십자 하나만 트위스트를 F·F'로 감싸요.",
    demo: {
      scramble: ONE_ALG_SCRAMBLE,
      moves: oneAlgDemoMoves(ONE_ALG_SCRAMBLE),
      source:
        "단원 규칙(흰 십자 beginner-path.ts · one-alg-path.ts runOneAlgStage)",
    },
  },
  "333-2look": {
    stages: [
      // 칸 이름에 「2단계」를 쓰지 않는다: 띠의 「5단계 중 2단계」와 겹쳐 「둘째 단계」로 읽힌다(독자 검토).
      // 해법 카드 띠·지도 걸음과 같은 칸, 걸음마다 강 하나(노란 십자 → 노란 면 → 코너 자리 → 엣지 자리, docs/47 16-41).
      // 십자·F2L 강은 「3×3 십자와 F2L」 강의에 있어 이 강의 띠에는 강이 없다(docs/60 3절 2번)
      { title: "십자", lessons: [], goal: "cross" },
      { title: "F2L", lessons: [], goal: "f2l" },
      {
        title: "노란 십자",
        lessons: ["333-2look-cross"],
        goal: "yellow-cross",
      },
      { title: "노란 면", lessons: ["333-2look-face"], goal: "oll" },
      {
        title: "코너 자리",
        lessons: ["333-2look-corners"],
        goal: "yellow-corners",
      },
      { title: "엣지 자리", lessons: ["333-2look-edges"], goal: "solved" },
    ],
    // 앞 강을 보았다고 하지 않는다(강은 아무 데서나 시작하고 검색으로 바로 오기도 한다, docs/47 16-83)
    lead: "흰 십자를 아래에 만들고 F2L(First Two Layers, 아래 두 층)에서 아래 두 층을 짝 넷으로 채운 뒤, 마지막 층을 공식 네 걸음으로 끝내요.",
    terms:
      "위 층 엣지 블럭의 노란 스티커가 모두 위를 보는 모양을 「노란 십자」, 윗면이 모두 노란 것을 「노란 면」이라고 해요.",
    demo: {
      scramble: TWO_LOOK_SCRAMBLE,
      moves: twoLookDemoMoves(TWO_LOOK_SCRAMBLE),
      source: "solveCfop(cross · f2l-1~4) · 2단계 ll-compare.ts solveTwoLook",
    },
    quizzes: [
      {
        question:
          "처음 맞추기 해법은 위 층 코너의 방향을 맨 끝에 맞춰요. 이 해법은 마지막 층을 둘로 나눠, OLL은 윗면을 노랗게 맞추고 PLL은 마지막 층 조각의 자리를 맞춰요. 위 층 코너의 방향은 언제 맞출까요?",
        choices: ["OLL에서, 자리보다 먼저", "PLL 뒤 맨 끝에"],
        answer: 0,
        why: "OLL로 위 층 조각의 방향을 먼저 다 맞추고(노란 십자 → 노란 면), PLL로 자리를 맞춰요(코너 → 엣지).",
      },
    ],
  },
  cfop: {
    // 마지막 층의 2단계 OLL·PLL 강은 앞 강의 「2단계 OLL·PLL」에 있다(docs/47 16-25). 전체 OLL·PLL은 첫 강 「전체
    // OLL·PLL로 넓히기」를 OLL 칸에, PLL 강 여섯을 PLL 칸에 둔다(docs/57, 강 머리가 「마무리」로 보이지 않게)
    // 이 강으로 바로 온 사람에게 F2L 뜻을 먼저 알린다(2026-12-06 처음 온 사람 점검, docs/47 16-80)
    lead: "흰 십자를 아래에 만든 뒤 F2L(First Two Layers, 아래 두 층)에서 남은 아래 두 층을 짝 넷으로 채우고, 마지막 층은 OLL·PLL 공식으로 끝내요.",
    stages: [
      // 십자·F2L 강은 「3×3 십자와 F2L」 강의로 옮겼다(docs/60 3절): 이 강의 띠에는 강이 없다
      { title: "십자", lessons: [], goal: "cross" },
      { title: "F2L(짝 넷)", lessons: [], goal: "f2l" },
      {
        title: "OLL",
        lessons: [
          "cfop-full",
          "cfop-oll-ocll",
          "cfop-oll-tscw",
          "cfop-oll-ccp",
          "cfop-oll-ifish",
          "cfop-oll-knight",
          "cfop-oll-l",
          "cfop-oll-bolt",
          "cfop-oll-dot",
          "cfop-oll-recognize",
        ],
        goal: "oll",
      },
      {
        title: "PLL",
        lessons: [
          "cfop-pll-edges",
          "cfop-pll-corners",
          "cfop-pll-adjacent",
          "cfop-pll-diagonal",
          "cfop-pll-g",
          "cfop-pll-recognize",
        ],
        goal: "solved",
      },
    ],
    // 1LLL 강은 CFOP(1LLL) 카드의 단계(십자 → F2L → 1LLL, 해법 화면 걸음 이름)로 보인다(docs/47 16-73). CFOP 띠의 PLL 칸에
    // 두면 강 머리가 「4단계 중 4단계 / 4 PLL」로 읽혔다
    altStages: [
      { title: "십자", lessons: [], goal: "cross" },
      { title: "F2L", lessons: [], goal: "f2l" },
      {
        title: "1LLL",
        lessons: CFOP_1LLL_LESSONS.map((l) => l.id),
        goal: "solved",
      },
    ],
    demo: {
      scramble: CFOP_SCRAMBLE,
      moves: [
        CFOP_CROSS,
        CFOP_F2L,
        "U R U R' U R U2 R'",
        "U D' R U R' U' D R2 U' R U' R' U R' U R2 U",
      ],
      source: "solveCfop(cross · f2l-1~4 · oll · pll)",
    },
    quizzes: [
      {
        question:
          "2단계 OLL·PLL 해법에서는 OLL을 두 번에 나눠 맞춰요. 먼저 맞추는 것은?",
        choices: ["엣지 방향(노란 십자)", "코너 방향"],
        answer: 0,
        why: "OLL을 두 번에 나눌 때는 노란 십자를 먼저 만들고, 그다음 위 층 코너의 노란색을 위로 돌려요. PLL도 코너 자리 → 엣지 자리 두 번으로 나눠요.",
      },
    ],
  },
  roux: {
    stages: [
      { title: "첫 블록", lessons: ["roux-fb"], goal: "roux-fb" },
      { title: "둘째 블록", lessons: ["roux-sb"], goal: "roux-sb" },
      { title: "CMLL", lessons: ["roux-cmll"], goal: "cmll" },
      { title: "LSE", lessons: ["roux-lse"], goal: "solved" },
    ],
    demo: {
      scramble: CFOP_SCRAMBLE,
      moves: [
        "z2 y B L D R2 U F M F",
        "Rw2 U M2 U R2 U M2 U2 Rw U R'",
        "U R U2 R' U' R U' R' U2",
        "M2 U' M' U M M2 U' M U2 M U' U2 M U2 M2 U2 M U2",
      ],
      source: "solveRoux(fb · sb · cmll · lse-eo·lse-ulur·lse-ep)",
    },
    // 바로 온 사람이 단계 이름 「블록」·「CMLL」·「LSE」를 처음 보게 되어서(docs/47 16-83)
    terms: `${ZZ_BLOCK_WORDS} ${ROUX_LL_WORDS}`,
    quizzes: [
      {
        question: "마지막 LSE에서 돌리는 것은?",
        choices: ["가운데 세로 층(M)과 윗면(U)만", "오른쪽(R)과 앞(F)"],
        answer: 0,
        why: "두 블록과 위 층 코너를 지키려면 M과 U만 돌려요.",
      },
    ],
  },
  zz: {
    stages: [
      { title: "EO라인", lessons: ["zz-eo", "zz-eoline"], goal: "eoline" },
      { title: "블록(F2L)", lessons: ["zz-f2l"], goal: "f2l" },
      // COLL 강(ZZ(COLL·EPLL)의 COLL, docs/47 16-60)도 마지막 층 칸(빠지면 강 머리 띠가 「마무리」로 보였다)
      {
        title: "마지막 층",
        lessons: [
          "zz-ll",
          "zz-coll-intro",
          "zz-coll-s",
          "zz-coll-as",
          "zz-coll-l",
          "zz-coll-t",
          "zz-coll-u",
          "zz-coll-pi",
          "zz-coll-h",
          "zz-coll-recognize",
          // ZBLL 강(ZZ(ZBLL)의 ZBLL, docs/47 16-68)도 마지막 층 칸
          ...ZZ_ZBLL_LESSONS.map((l) => l.id),
        ],
        goal: "solved",
      },
    ],
    demo: {
      scramble: CFOP_SCRAMBLE,
      moves: zzDemoMoves(CFOP_SCRAMBLE),
      source: "단원 규칙(zz-path.ts: nextEo·nextLine · nextBlock · nextZzLl)",
    },
    // 바로 온 사람이 단계 이름 「EO라인」·「블록」을 처음 보게 되어서(docs/47 16-82)
    terms: `${ZZ_EOLINE_WORDS} ${ZZ_BLOCK_WORDS}`,
    quizzes: [
      {
        question: "EO라인을 만든 뒤 블록에서 돌리는 면은?",
        choices: ["R·U·L만", "F·B도 자주"],
        answer: 0,
        why: "F·B를 4분의 1 돌리면 엣지 방향이 깨져요. 그래서 R·U·L만으로 블록을 쌓아요.",
      },
    ],
  },
  "444-reduction": {
    stages: [
      { title: "4×4 센터", lessons: ["444-centers"], goal: "centers" },
      { title: "엣지 짝", lessons: ["444-edges"], goal: "edges-paired" },
      {
        title: "3×3처럼(패리티)",
        lessons: ["444-as-333"],
        goal: "solved",
      },
    ],
    demo: {
      scramble: SCRAMBLE_444,
      moves: bigDemoMoves(4, SCRAMBLE_444),
      source: "단원 규칙(runCenters · runEdges444 · solveReduced)",
    },
    quizzes: [
      {
        question: "3×3처럼 풀 때 4×4에서만 생길 수 있는 것은?",
        choices: [
          "패리티(엣지 하나가 뒤집히거나 둘이 바뀜)",
          "센터 블럭이 다시 흐트러짐",
        ],
        answer: 0,
        why: "4×4는 센터 블럭을 모으고 엣지를 묶어 3×3처럼 풀지만, 3×3에는 없는 패리티가 나올 수 있어요.",
      },
    ],
  },
  "555-reduction": {
    stages: [
      { title: "5×5 센터", lessons: ["555-centers"], goal: "centers" },
      {
        title: "엣지 셋 묶기",
        lessons: ["555-edges", "555-last-two-edges"],
        goal: "edges-paired",
      },
      { title: "3×3처럼", lessons: ["555-as-333"], goal: "solved" },
    ],
    demo: {
      scramble: SCRAMBLE_555,
      moves: bigDemoMoves(5, SCRAMBLE_555),
      source: "단원 규칙(runCenters · runEdges555 · solveReduced)",
    },
    quizzes: [
      {
        question: "5×5에서 움직이지 않는 칸은?",
        choices: ["면마다 한가운데 칸", "한가운데 칸 둘레의 센터 블럭"],
        answer: 0,
        why: "한가운데 칸의 센터 블럭은 3×3의 센터 블럭처럼 움직이지 않아서 면 색을 정해 줘요. 둘레 칸의 센터 블럭은 움직여요.",
      },
    ],
  },
  "444-yau": {
    stages: [
      {
        title: "흰·노랑 센터",
        lessons: ["yau-ud-centers"],
        goal: "yau-ud-centers",
      },
      { title: "흰 십자 셋", lessons: ["yau-cross3"], goal: "yau-cross3" },
      { title: "옆 센터", lessons: ["yau-side-centers"], goal: "yau-centers" },
      { title: "엣지 묶기", lessons: ["yau-edges"], goal: "edges-paired" },
      { title: "3×3처럼", lessons: ["yau-finish"], goal: "solved" },
    ],
    demo: {
      scramble: SCRAMBLE_444,
      moves: yauDemoMoves(SCRAMBLE_444),
      source: "야우 풀이 함수(solveYau: 단원 규칙)",
    },
  },
  "bld-op": {
    stages: [
      { title: "외우기", lessons: ["bld-letters"] },
      { title: "엣지 보내기", lessons: ["bld-edges"] },
      { title: "코너 보내기", lessons: ["bld-corners", "bld-parity"] },
    ],
    quizzes: [
      {
        question: "블라인드에서 큐브를 보는 때는?",
        choices: ["외우기 단계에서만", "맞추는 내내"],
        answer: 0,
        why: "외운 뒤에는 눈을 가리고 외운 글자 차례대로 엣지 블럭, 코너 블럭을 보내 맞춰요.",
      },
    ],
  },
};

/** 「○ 다음에 할 단계는?」 고르기(답은 가운데에 둔다) */
function nextStageQuiz(stages: CourseStage[]): QuizSpec {
  const [a, b, c] = stages.map((s) => s.title);
  const last = stages.at(-1)?.title as string;
  const wrong = stages.length > 3 ? last : (c as string);
  return {
    question: `「${a}」 다음에 할 단계는?`,
    choices: [
      wrong,
      b as string,
      stages.length > 3 ? (c as string) : (a as string),
    ],
    answer: 1,
    why: `${stages.map((s) => s.title).join(" → ")} 차례예요.`,
  };
}

export const mapLessonId = (courseId: string) => `${courseId}-map`;

/** 지도 단원: 단계 시연(있으면) → 「다음 단계」 → 과정 고르기 */
export function mapLesson(course: Course, spec: StageSpec): Lesson {
  const order = spec.stages.map((s) => s.title).join(" → ");
  const steps: LessonStep[] = [];
  const lead = spec.lead ? `${spec.lead} ` : "";
  if (spec.demo)
    steps.push({
      kind: "demo",
      stageMap: true,
      body: `${lead}섞인 큐브를 ${spec.stages.length}단계로 맞추는 모습을 볼게요. ${order} 차례예요. ${spec.terms ? `${spec.terms} ` : ""}한 단계가 끝날 때마다 멈춰요. 위쪽 단계 이름을 누르거나 「다음 단계」를 눌러 이어 보세요.`,
      setup: { alg: spec.demo.scramble },
      alg: spec.demo.moves.join(" "),
    });
  // 단계가 둘뿐이면(코너 먼저) 「다음 단계」 문제의 틀린 보기를 만들 수 없어 과정이 정한 문제만 둔다
  const quizzes = [
    ...(spec.stages.length >= 3 ? [nextStageQuiz(spec.stages)] : []),
    ...(spec.quizzes ?? []),
  ];
  quizzes.forEach((quiz, i) => {
    steps.push({
      kind: "quiz",
      body:
        i === 0
          ? `큐브를 이렇게 ${spec.stages.length}단계로 맞춰요. 앞으로 화면 위쪽에 지금이 몇째 단계인지 보여요.`
          : "위쪽 단계 이름을 보며 답해 보세요.",
      ...(spec.demo ? { setup: { alg: spec.demo.scramble } } : {}),
      mask: "all",
      quiz,
    });
  });
  return {
    id: mapLessonId(course.id),
    size: course.size,
    title: "전체 흐름",
    summary: `${spec.stages.length}단계로 맞춰요: ${order}.`,
    stageMap: true,
    ...(spec.before ? { before: spec.before } : {}),
    steps,
  };
}

/** 과정에 단계를 달고, 첫 단계 단원 앞(준비 단원 뒤)에 지도 단원을 끼운다 */
export function withStages(course: Course, spec: StageSpec): Course {
  const staged = new Set(spec.stages.flatMap((s) => s.lessons));
  const first = course.lessons.findIndex((l) => staged.has(l.id));
  const at = first < 0 ? course.lessons.length : first;
  const lessons = [...course.lessons];
  lessons.splice(at, 0, mapLesson(course, spec));
  return {
    ...course,
    lessons,
    stages: spec.stages,
    ...(spec.altStages ? { altStages: spec.altStages } : {}),
    ...(spec.demo
      ? {
          stageDemo: {
            scramble: spec.demo.scramble,
            moves: spec.demo.moves,
          },
        }
      : {}),
  };
}

export type LessonPlace =
  | { kind: "prep" }
  | { kind: "map" }
  | { kind: "stage"; index: number }
  /** 마무리(섞인 큐브를 처음부터 끝까지) */
  | { kind: "after" }
  /**
   * 단계 띠 밖에 덧붙은 강(2×2 처음 맞추기의 「오르테가 소개」): 마무리도 단계도 아니라 띠를 보이지 않는다. 「마무리」로
   * 보였다(2026-12-05 2×2 처음 온 사람 점검)
   */
  | { kind: "extra" };

/** 단원 머리에 보일 띠: 과정 띠에 없고 다른 해법 카드의 단계로만 배우는 강이면 그 띠(`altStages`), 아니면 과정 띠 */
export function stagesFor(
  course: Course,
  lessonId: string,
): CourseStage[] | undefined {
  // 과정 띠에 든 강(십자·F2L 등)은 과정 띠를 먼저 쓴다. 따로 띠에만 든 강만 따로 띠로.
  if (course.stages?.some((s) => s.lessons.includes(lessonId))) {
    return course.stages;
  }
  const alt = course.altStages;
  if (alt?.some((s) => s.lessons.includes(lessonId))) return alt;
  return course.stages;
}

/** 과정 안에서 단원의 자리(띠에 보일 꼬리표) */
export function lessonPlace(course: Course, lessonId: string): LessonPlace {
  const stages = stagesFor(course, lessonId) ?? [];
  const index = stages.findIndex((s) => s.lessons.includes(lessonId));
  if (index >= 0) return { kind: "stage", index };
  if (lessonId === mapLessonId(course.id)) return { kind: "map" };
  const map = course.lessons.findIndex((l) => l.id === mapLessonId(course.id));
  const me = course.lessons.findIndex((l) => l.id === lessonId);
  if (map >= 0 && me < map) return { kind: "prep" };
  return lessonId === `${course.id}-finale`
    ? { kind: "after" }
    : { kind: "extra" };
}
