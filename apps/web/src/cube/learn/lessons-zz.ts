// 3×3 ZZ와 페트루스(docs/47 8-2). ZZ: EO라인 → 왼쪽·오른쪽 블록(R·U·L만) → 윗면(코너 7가지) → PLL.
// 페트루스는 짧은 소개(2×2×2 → 2×2×3 → 엣지 방향 → 나머지).
// 엣지 방향·EO라인·블록 단원의 시연·해 보기 수는 zz-path.ts 규칙이, 페트루스 엣지 방향은 petrus-path.ts 규칙이 낸 수다.
// 「ZZ 한눈에」 전체 시연과 마지막 층 단원의 수도 단원 규칙(zz-path.ts: EO라인 → 블록 → 마지막 층 nextZzLl)이 대회 섞기
// (3×3 씨앗 21·7)를 푼 수다(2026-11-10, 예전에는 `@game/cube-ai`의 solveZZ 수였다, docs/47 16-17).
import { solvedCube } from "@game/cube-engine";

import { ZZ_COLL_LESSONS } from "./lessons-zz-coll";
import { ZZ_ZBLL_LESSONS } from "./lessons-zz-zbll";
import { setupFor } from "./notation";
import {
  blockBasics,
  blockCaseSetup,
  PETRUS_BASIC,
  PETRUS_HOLD,
  petrusSetup,
  runPetrusBlock,
  runPetrusEo,
  runPetrusF2l,
  stepMovesPetrusBlock,
  stepMovesPetrusEo,
  stepMovesPetrusF2l,
} from "./petrus-path";
import type { Course, Lesson } from "./types";
import {
  mirrorPairAlg,
  nextEo,
  nextLine,
  type PairEdge,
  type PairWhite,
  play3,
  runBlocks,
  runZz,
  runZzLl,
  stepMovesBlock,
  stepMovesLl,
  stepMovesZz,
  ZZ_PAIR_CASES,
  type ZzLlStep,
} from "./zz-path";
import { GOOD_EDGE_WORDS, ZZ_BLOCK_WORDS } from "./zz-words";

/** zz-path.ts 규칙이 그 상태에서 내는 수(엣지 방향만, 또는 방향 + 줄) */
function ruleMoves(start: string, withLine: boolean): string {
  const eo = runZz(play3(solvedCube(3), start), nextEo);
  const line = withLine ? runZz(eo.state, nextLine).steps : [];
  return [...eo.steps, ...line].map(stepMovesZz).join(" ");
}

/** zz-path.ts 블록 규칙이 그 상태에서 내는 수(왼쪽 블록만, 또는 남은 블록 모두) */
export function blockRuleMoves(start: string, until: "left" | "all"): string {
  return runBlocks(play3(solvedCube(3), start), until)
    .steps.map(stepMovesBlock)
    .join(" ");
}

/** 앞-오른쪽 자리 짝 넣기 표의 공식 */
export const pairAlg = (white: PairWhite, edge: PairEdge) =>
  ZZ_PAIR_CASES.find((c) => c.white === white && c.edge === edge)
    ?.alg as string;

/** petrus-path.ts 엣지 방향 규칙이 그 상태에서 내는 수 */
export function petrusEoMoves(start: string): string {
  return runPetrusEo(play3(solvedCube(3), start))
    .steps.map(stepMovesPetrusEo)
    .join(" ");
}

const upTo = (...parts: string[]) => ({ alg: parts.join(" ") });
/** 흰 면을 아래로 쥔(z2) 맞춘 큐브에서 이 풀이로 풀리는 상황 */
const flip = (solution: string) => ({ alg: setupFor(solution, "z2") });

/** 엣지 방향 알아보기 문제와 해 보기의 상황(흰 면 아래로 쥔 큐브에서 이 수로 다 좋아진다) */
export const EO_CHECK = "F R B";
// 페트루스는 노란 면 위·초록 앞으로 쥔다(z2, docs/47 16-47). 상황은 모두 그렇게 쥔 맞춘 큐브에서 만든다.
/** 페트루스 첫 블록(2×2×2)을 맞추는 수 */
const PETRUS_222 = "D' L B'";
/** 2×2×2 문제의 상황: 흰-빨강 엣지 블럭이 위-뒤에서 흰색이 위(규칙은 U' L2) */
export const PETRUS_222_QUIZ = petrusSetup("U' L2");
/** 2×2×3 문제의 상황: 흰-초록 엣지 블럭이 앞-오른쪽(규칙은 먼저 R로 올림) */
export const PETRUS_223_QUIZ = petrusSetup("F");
// 블록 짝 넣기(petrus-path.ts nextBlockPair, docs/47 16-48): 기본 넣기 넷(왼쪽 면 ①·②, 그 자리 앞뒤 면 ③·④)과 만들기·떼기·꺼내기
/** 2×2×2 셋째(뒤-왼쪽 자리)와 2×2×3 둘째(앞-왼쪽 자리)의 기본 넣기 넷 */
export const PT_BL = blockBasics("BL");
export const PT_FL = blockBasics("FL");
/** 페트루스 2×2×2 마지막 짝: 코너 블럭 뒤-왼쪽 위, 엣지 블럭 위-왼쪽 → 뒤-왼쪽 자리(①) */
export const PETRUS_BACK_PAIR = PT_BL.one;
/** 페트루스 2×2×3 앞쪽 짝: 코너 블럭 앞-왼쪽 위, 엣지 블럭 위-왼쪽 → 앞-왼쪽 자리(①) */
export const PETRUS_FRONT_PAIR = PT_FL.one;
const blCase = (white: PairWhite, edge: PairEdge, fbUp: boolean) =>
  blockCaseSetup({ white, edge, fbUp }, "BL");
/** ④ 해 보기: 흰색 뒤·엣지 블럭 위-오른쪽(빨강 위) */
export const PT_BL_FOUR = blCase("fb", "across", false);
/** 만들기 문제·해 보기: 흰색 위·엣지 블럭 위-오른쪽(파랑 위) */
export const PT_BL_MAKE = blCase("up", "across", true);
/** 거울 만들기 해 보기: 흰색 위·엣지 블럭 위-앞(빨강 위) */
export const PT_BL_MAKE_RED = blCase("up", "far", false);
/** 떼기 해 보기: 흰색 뒤·엣지 블럭 위-뒤(파랑 위) */
export const PT_BL_SPLIT = blCase("fb", "near", true);
/** 꺼내기: 뒤-왼쪽 자리에 코너 블럭이 돌아간 채 박힘(F2L 마무리 꺼내기 그림을 y2로 돌려 본 것) */
export const PT_BL_STUCK = `${PETRUS_HOLD} L U L' U' L U L'`;
/** 2×2×3 둘째 문제: 흰색 앞·엣지 블럭 위-오른쪽(빨강 위) */
export const PT_FL_FOUR = blockCaseSetup(
  { white: "fb", edge: "across", fbUp: false },
  "FL",
);
/** 2×2×3 꺼내기 문제: 짝 코너 블럭 뒤-오른쪽 아래, 엣지 블럭 뒤-오른쪽 */
export const PT_FL_LIFT = `${PETRUS_HOLD} L' U2 L R`;
/** 블록 규칙(petrus-path.ts)이 그 상태에서 내는 수(걸음마다) */
export function petrusBlockSteps(
  start: string,
  until: "222" | "223",
): string[] {
  return runPetrusBlock(play3(solvedCube(3), start), until).steps.map(
    stepMovesPetrusBlock,
  );
}
/** ZZ 블록 짝 넣기 해 보기: 앞-오른쪽 자리 표(zz-path.ts)의 대표 경우 셋. 흰색 앞·엣지 블럭 위-오른쪽(붙은 짝) */
export const ZZ_PAIR_RIGHT = pairAlg("fb", "side");
/** 흰색 오른쪽·엣지 블럭 위-뒤(올리는 동안 붙는 짝) */
export const ZZ_PAIR_JOIN = pairAlg("side", "far");
/** 흰색 위·엣지 블럭 위-오른쪽 */
export const ZZ_PAIR_WHITE_UP = pairAlg("up", "side");
/** 오른쪽 블록 뒤 자리(뒤-오른쪽): 앞 자리 공식(흰색 앞·엣지 블럭 위-오른쪽)의 방향을 모두 반대로 */
export const ZZ_PAIR_BACK = mirrorPairAlg(ZZ_PAIR_RIGHT, "BR");
/** 왼쪽 블록 앞 자리(앞-왼쪽): 같은 경우를 R → L, 방향을 모두 반대로 */
export const ZZ_PAIR_LEFT = mirrorPairAlg(ZZ_PAIR_RIGHT, "FL");
/** 자리에 박힌 코너 블럭: 흰 면 아래로 쥔 맞춘 큐브에서 앞-오른쪽 자리의 코너 블럭만 돌아가 박힌 상황 */
export const ZZ_STUCK_SETUP = setupFor("R U R' U' R U R'", "z2");
/** 그 상황에서 규칙이 내는 수(꺼내기 → 표의 공식) */
export const ZZ_STUCK = blockRuleMoves(ZZ_STUCK_SETUP, "all");
/** 페트루스 엣지 방향 물음의 상황(나쁜 엣지가 앞-오른쪽과 위-뒤) */
export const PETRUS_EO_QUIZ = `${PETRUS_HOLD} F' U F R U2 F' U' F R'`;
/** 페트루스 엣지 방향 해 보기 둘의 상황(2×2×3 블록은 맞고 블록 밖에 나쁜 엣지 둘·넷) */
export const PETRUS_EO_TWO = `${PETRUS_HOLD} R U F' U2 F R' U F' U F`;
export const PETRUS_EO_FOUR = `${PETRUS_HOLD} R' F' U F U2 R F' U2 F U'`;
/** 그 둘에서 규칙(petrus-path.ts)이 내는 수 */
export const PETRUS_EO_TWO_ANSWER = petrusEoMoves(PETRUS_EO_TWO);
export const PETRUS_EO_FOUR_ANSWER = petrusEoMoves(PETRUS_EO_FOUR);
/** 엣지 방향 해 보기 둘(규칙이 낸 수) */
export const EO_GATHER = ruleMoves(setupFor("U F", "z2"), false);
export const EO_SCATTERED = ruleMoves(setupFor(EO_CHECK, "z2"), false);

// 시연용(3×3 섞기 씨앗 21)
const S21 = "L2 D2 U' L2 F2 D F2 U2 B2 D' L' F' R2 B U' F2 U R B L R2";
/** EO라인 단원의 시연·해 보기: 규칙(엣지 방향 → 줄)이 낸 수 */
const EOLINE_RULE_21 = `z2 ${ruleMoves(`${S21} z2`, true)}`;

// 해 보기용(3×3 섞기 씨앗 7)
const S7 = "U' B2 D' R2 D L2 U L2 F' R2 D' L R B' U' F U2 B2 D2 U'";
const EOLINE_RULE_7 = `z2 ${ruleMoves(`${S7} z2`, true)}`;

/** 블록 단원의 시연·해 보기: EO라인 단원 규칙이 만든 상태에서 블록 규칙(zz-path.ts)이 낸 수 */
export const ZZ_BLOCK_START_21 = `${S21} ${EOLINE_RULE_21}`;
export const ZZ_LEFT_RULE_21 = blockRuleMoves(ZZ_BLOCK_START_21, "left");
export const ZZ_RIGHT_RULE_21 = blockRuleMoves(
  `${ZZ_BLOCK_START_21} ${ZZ_LEFT_RULE_21}`,
  "all",
);
export const ZZ_BLOCK_START_7 = `${S7} ${EOLINE_RULE_7}`;
export const ZZ_LEFT_RULE_7 = blockRuleMoves(ZZ_BLOCK_START_7, "left");
export const ZZ_RIGHT_RULE_7 = blockRuleMoves(
  `${ZZ_BLOCK_START_7} ${ZZ_LEFT_RULE_7}`,
  "all",
);

// 문제가 말로 준 상황을 그대로 만든 큐브(그림이 물음과 같은지는 quiz-pictures.test.ts가 엔진으로 본다)
/** 나쁜 엣지가 둘이고 둘 다 앞면(위-앞·앞-오른쪽)에 있다 */
export const ZZ_EO_BOTH_FRONT = "z2 F U F U'";
/** 흰-초록은 아래-앞, 흰-파랑은 아래-오른쪽 */
export const ZZ_LINE_QUIZ = setupFor("R2 U' B2", "z2");
/** 블록을 시작할 때 왼쪽 블록의 바닥 엣지 블럭(흰-빨강)이 위-앞 */
export const ZZ_BOTTOM_QUIZ = `${ZZ_BLOCK_START_21} R2 U`;
/** 왼쪽 블록 바닥 엣지 블럭은 맞고, 앞-왼쪽 자리의 짝 엣지 블럭은 아래-오른쪽, 짝 코너 블럭은 앞-왼쪽 위 */
export const ZZ_LIFT_QUIZ = `${ZZ_BLOCK_START_21} R2 U2 R L2 U2`;

/** 마지막 층: 두 블록 뒤 상태에서 마지막 층 규칙(zz-path.ts nextZzLl)이 낸 걸음 */
export const ZZ_LL_START_21 = `${ZZ_BLOCK_START_21} ${ZZ_LEFT_RULE_21} ${ZZ_RIGHT_RULE_21}`;
export const ZZ_LL_START_7 = `${ZZ_BLOCK_START_7} ${ZZ_LEFT_RULE_7} ${ZZ_RIGHT_RULE_7}`;
const llSteps = (start: string) => runZzLl(play3(solvedCube(3), start)).steps;
const LL21 = llSteps(ZZ_LL_START_21);
const LL7 = llSteps(ZZ_LL_START_7);
/** 씨앗 21 마지막 층: 윗면(안티수네) / PLL(Y퍼뮤 → Ua퍼뮤) */
export const ZZ_OLL_21 = stepMovesLl(LL21[0] as ZzLlStep);
export const ZZ_PLL_21 = LL21.slice(1).map(stepMovesLl).join(" ");
/** 씨앗 7 마지막 층: 윗면(U' 뒤 안티수네) / PLL(코너 맞음 → U → y 뒤 Ua퍼뮤) */
export const ZZ_OLL_7 = stepMovesLl(LL7[0] as ZzLlStep);
export const ZZ_PLL_7 = LL7.slice(1).map(stepMovesLl).join(" ");
/** 「ZZ 한눈에」 전체 시연: 단원 규칙으로 푼 수(EO라인 → 왼쪽 블록 → 오른쪽 블록 → 윗면 → PLL) */
export const ZZ_DEMO_21 = [
  EOLINE_RULE_21,
  ZZ_LEFT_RULE_21,
  ZZ_RIGHT_RULE_21,
  ZZ_OLL_21,
  ZZ_PLL_21,
].join(" ");

const zzIntro: Lesson = {
  id: "zz-intro",
  size: 3,
  title: "ZZ 한눈에",
  summary: "처음에 엣지 방향을 맞춰 두면, 블록까지는 R·U·L만 돌려요.",
  steps: [
    {
      kind: "look",
      body: "CFOP와 다른 길로 빨리 맞추는 방법, ZZ를 배워요. ZZ는 즈비그녜프 즈보로프스키(Zbigniew Zborowski)가 만든 방법이에요. 흰 면을 아래로 들고 시작해요. 초록 면을 앞에 둔 채 z2(앞에서 보아 시계 방향으로 반 바퀴)로 큐브 전체를 돌려 흰 면을 아래로 보내 보세요.",
      look: { color: "U", on: "D" },
    },
    {
      kind: "demo",
      body: "섞인 큐브를 ZZ로 끝까지 맞춰 볼게요. 먼저 낱말 하나를 정해요. 여러 조각이 제자리에 맞아 붙은 덩어리를 「블록」이라고 해요. 조각 하나는 지금까지처럼 「엣지 블럭」, 「코너 블럭」이라고 부르고, 덩어리는 늘 「블록」이라고 적어요. 차례는 EO라인(엣지 방향 맞추기와 아래-앞·아래-뒤 엣지 블럭 놓기, 엣지 방향은 다음 단계에서 알려 줘요) → 왼쪽 블록 → 오른쪽 블록 → 윗면 노랗게(CFOP 2단계 OLL의 코너 단계) → PLL이에요. 시연은 흰 면이 위인 섞인 큐브에서 시작해, 처음에 z2로 흰 면을 아래로 보내요.",
      setup: upTo(S21),
      alg: ZZ_DEMO_21,
    },
    {
      kind: "quiz",
      body: `${GOOD_EDGE_WORDS} 처음에 엣지 블럭 열둘의 방향(EO)을 모두 좋게 맞추고 아래-앞·아래-뒤 엣지 블럭을 제자리에 놓아요(EO라인). EO는 엣지 방향을 뜻하는 영어 Edge Orientation의 머리글자예요. 앞·뒤를 4분의 1 돌리면 엣지 방향이 다시 흐트러져요.`,
      quiz: {
        question: "EO라인 뒤 블록을 만들 때는 어느 면만 돌릴까요?",
        choices: ["R·U·L", "F·B·U", "M·U"],
        answer: 0,
        why: "F·B를 안 돌리니 좋은 엣지가 그대로예요(D는 아래-앞·아래-뒤에 놓은 엣지 블럭을 옮기니 블록에서는 쓰지 않아요). 위 층 엣지가 모두 좋은 엣지면 노랑이 위를 보니, 마지막 층에서는 노란 십자가 이미 있고 위 층 코너의 방향과 위 층 블럭들의 자리 맞추기(PLL)만 남아요.",
      },
    },
  ],
};

const zzEo: Lesson = {
  id: "zz-eo",
  size: 3,
  title: "엣지 방향(EO)",
  summary: "앞·뒤를 4분의 1 돌릴 때만 엣지 방향이 바뀌어요.",
  steps: [
    {
      kind: "quiz",
      // 앞 강을 마쳤다고 하지 않는다(docs/47 16-82)
      body: `ZZ의 핵심은 엣지 방향이에요. ${GOOD_EDGE_WORDS} 앞(F)이나 뒤(B)를 4분의 1 돌리면 그 면의 엣지 블럭이 「뒤집혀」 좋고 나쁨이 뒤바뀌어요. 맞춘 큐브에서 돌리면 좋은 엣지가 나쁜 엣지가 돼요. R·U·L·D와 F2·B2로는 바뀌지 않아요. 흰 면을 아래로 든 맞춘 큐브에서 F를 한 번 돌렸어요.`,
      setup: { alg: "z2 F" },
      mask: "eo-edges",
      quiz: {
        question: "나쁜 엣지는 몇 개일까요?",
        choices: ["0개", "2개", "4개"],
        answer: 2,
        why: "앞면의 엣지 블럭 넷이 모두 뒤집혀요. F'으로 되돌리면 다시 좋아져요.",
      },
    },
    {
      kind: "demo",
      body: "F를 한 번 돌리면 앞면의 엣지 블럭 넷이 나쁜 엣지가 돼요. F'으로 되돌려요.",
      setup: { alg: "z2" },
      alg: "F F'",
      mask: "eo-edges",
    },
    {
      kind: "quiz",
      body: "앞에서는 맞춘 큐브에서 F 한 번으로 생긴 나쁜 엣지를 봤어요. 이번에는 섞인 큐브에서 알아보는 법이에요. 흰 면을 아래로 쥔 큐브를 F R B로 풀리게 섞었어요(B' R' F'를 친 것). 알아보는 법: 엣지 블럭의 흰·노랑 스티커(없으면 초록·파랑 스티커)를 기준 스티커로 봐요. 위·아래 층 엣지는 기준 스티커가 위나 아래를 보면, 가운데 층 엣지는 기준 스티커가 앞이나 뒤를 보면 좋은 엣지예요.",
      setup: flip(EO_CHECK),
      mask: "eo-edges",
      quiz: {
        question: "위-왼쪽 엣지 블럭은 좋은 엣지일까요?",
        choices: ["좋은 엣지예요", "나쁜 엣지예요"],
        answer: 0,
        why: "기준 스티커(흰·노랑)가 위를 봐요. 위-앞 엣지 블럭은 기준 스티커가 앞을 봐서 나쁜 엣지예요.",
      },
    },
    {
      kind: "quiz",
      body: "가운데 층 엣지는 기준이 달라요. 기준 스티커가 앞이나 뒤를 보면 좋은 엣지예요.",
      setup: flip(EO_CHECK),
      mask: "eo-edges",
      quiz: {
        question: "가운데 층의 앞-오른쪽 엣지 블럭은 좋은 엣지일까요?",
        choices: ["좋은 엣지예요", "나쁜 엣지예요"],
        answer: 1,
        why: "기준 스티커(흰·노랑)가 앞·뒤가 아니라 오른쪽을 봐서 나쁜 엣지예요.",
      },
    },
    {
      kind: "try",
      body: "고치는 법: F를 4분의 1 돌리면 앞면 엣지 블럭 넷의 좋고 나쁨이 모두 뒤바뀌어요. 그래서 나쁜 엣지 넷을 앞면 네 자리(앞-오른쪽·앞-왼쪽·위-앞·아래-앞)에 모아 F를 한 번 돌리면 넷이 함께 좋아져요. 모을 때는 엣지 방향을 바꾸지 않는 U·D·R·L을 써요. 앞면 자리마다 그 자리를 지나는 층이 하나씩 있어요: 앞-오른쪽은 R, 앞-왼쪽은 L, 위-앞은 U, 아래-앞은 D. 지금은 나쁜 엣지 셋이 앞면에, 하나가 위 층에 있어요. U로 위-앞에 데려오고 F 한 번으로 고쳐 보세요.",
      setup: flip("U F"),
      alg: EO_GATHER,
      goal: "eo",
      mask: "eo-edges",
    },
    {
      kind: "quiz",
      body: "나쁜 엣지는 늘 짝수(0·2·4…)예요. 경우는 둘이에요. ① 넷 이상이면 앞면 자리를 앞-오른쪽 → 앞-왼쪽 → 위-앞 → 아래-앞 차례로 봐요. 좋은 엣지가 있는 자리는 그 자리의 층을 돌려 같은 층의 나쁜 엣지를 데려와요(앞-오른쪽: 아래-오른쪽에서 R, 뒤-오른쪽에서 R2, 위-오른쪽에서 R'. 앞-왼쪽: 위-왼쪽 L, 뒤-왼쪽 L2, 아래-왼쪽 L'. 위-앞: 위-오른쪽 U, 위-뒤 U2, 위-왼쪽 U'. 아래-앞: 아래-왼쪽 D, 아래-뒤 D2, 아래-오른쪽 D'). 이미 모은 앞면의 나쁜 엣지 블럭은 그대로 있어야 해요. 그 층에 나쁜 엣지가 없으면, 나쁜 엣지를 다른 층으로 그 자리의 층에 옮기고 → 그 자리의 층을 돌려 넣고 → 다른 층을 되돌려요(예: 뒤-왼쪽의 나쁜 엣지를 위-앞으로 L U' L'). 앞면에 넷(넷이 안 되면 셋)이 모이면 F. 그러면 나쁜 엣지가 둘 이상 줄어요. ② 둘이면 앞면에 꼭 하나만 있게 하고 F(앞면에 없으면 ①의 차례로 하나만 데려오고, 둘 다 있으면 아래 문제처럼 하나를 빼요). 그러면 넷이 되고, ①로 한 번 더 고쳐요.",
      setup: upTo(ZZ_EO_BOTH_FRONT),
      mask: "eo-edges",
      quiz: {
        question: "나쁜 엣지가 둘이고 둘 다 앞면에 있어요. 어떻게 할까요?",
        choices: [
          "앞면 자리 차례로 처음 나오는 나쁜 엣지를 그 자리의 층 한 번(R·L·U·D)으로 앞면 밖으로 빼고 F",
          "그대로 F",
        ],
        answer: 0,
        why: "F는 앞면 넷의 좋고 나쁨을 모두 뒤바꿔서, 나쁜 둘·좋은 둘이면 다시 나쁜 둘이 남아요. 하나만 두면 F 뒤 나쁜 엣지가 넷이 돼 ①로 고칠 수 있어요.",
      },
    },
    {
      kind: "try",
      body: "나쁜 엣지가 여럿 흩어져 있어요. 흰 면을 아래, 초록 면을 앞으로 들고 앞 단계의 ①·② 차례로 고쳐 보세요.",
      setup: flip(EO_CHECK),
      alg: EO_SCATTERED,
      goal: "eo",
      mask: "eo-edges",
    },
  ],
};

const zzEoLine: Lesson = {
  id: "zz-eoline",
  size: 3,
  title: "EO라인",
  summary: "엣지 방향 + 아래 앞·뒤 엣지. 살펴보기 동안 계획해요.",
  steps: [
    {
      kind: "find",
      // 앞 강을 마쳤다고 하지 않는다. 「줄」은 큰 큐브 세로 엣지 자리 낱말이라 쓰지 않는다(docs/47 1-1·16-82)
      body: `EO라인은 엣지 방향을 모두 좋게 맞추면서 아래-앞(DF)과 아래-뒤(DB) 엣지 블럭도 제자리에 놓는 단계예요. ${GOOD_EDGE_WORDS} 흰 면을 아래로(z2) 쥐었을 때 아래-앞에 흰-초록, 아래-뒤에 흰-파랑 엣지 블럭이 놓여 아랫면 가운데를 앞에서 뒤로 이어요. 「엣지 방향(EO)」 강에서 본 차례로 방향을 모두 고친 뒤 이 두 엣지 블럭을 놓아요. 아래-앞에 갈 흰-초록 엣지 블럭을 찾아 눌러 보세요.`,
      setup: upTo(S21),
      mask: "eo-edges",
      find: { piece: "edge", colors: ["U", "F"] },
    },
    {
      kind: "quiz",
      body: "두 엣지 블럭을 놓을 때는 엣지 방향을 바꾸지 않는 수(U·D·R·L과 F2·B2)만 써요. 흰-초록 엣지 블럭부터 아래-앞에: 위 층에 있으면 U로 위-앞에 두고(위-오른쪽 U, 위-뒤 U2, 위-왼쪽 U') F2. 가운데 층이면 R·L로 위 층에 올린 뒤(앞-오른쪽 R, 뒤-오른쪽 R', 앞-왼쪽 L', 뒤-왼쪽 L) 위 층과 같이. 아래 층이면 D로 아래-앞에(아래-왼쪽 D, 아래-뒤 D2, 아래-오른쪽 D'). 그다음 흰-파랑 엣지 블럭을 아래-뒤에: 위 층이면 U로 위-뒤에 두고 B2, 가운데 층이면 같은 R·L로 올리고, 아래-오른쪽·아래-왼쪽이면 R2·L2로 위 층에 올려요. 이때 D는 흰-초록 엣지 블럭을 옮기니 쓰지 않아요.",
      setup: upTo(ZZ_LINE_QUIZ),
      mask: "eo-edges",
      quiz: {
        question:
          "흰-초록은 아래-앞에 놓았어요. 흰-파랑 엣지 블럭이 아래-오른쪽에 있으면?",
        choices: ["R2로 위 층에 올려 U'로 위-뒤에 두고 B2", "D로 아래-뒤에"],
        answer: 0,
        why: "D를 돌리면 아래-앞의 흰-초록 엣지 블럭도 옮겨 가요. R2·U'·B2는 아래-앞을 건드리지 않고 엣지 방향도 그대로예요.",
      },
    },
    {
      kind: "demo",
      body: "큐브를 흰 면 아래로 쥐고(z2), 나쁜 엣지를 앞 강에서 본 차례로 고친 뒤 아래-앞·아래-뒤 엣지 블럭 둘(흰-초록·흰-파랑)을 놓아요.",
      setup: upTo(S21),
      alg: EOLINE_RULE_21,
      mask: "eo-edges",
    },
    {
      kind: "try",
      body: "다른 섞기에서 EO라인을 만들어 보세요. 흰 면을 아래로 쥐고(z2) 시작해요.",
      setup: upTo(S7),
      alg: EOLINE_RULE_7,
      goal: "eoline",
      mask: "eo-edges",
    },
    {
      kind: "try",
      body: "무작위로 섞인 큐브에서도 해 보세요.",
      setup: { rule: "random-cross" },
      goal: "eoline",
      mask: "eo-edges",
    },
  ],
};

const zzF2l: Lesson = {
  id: "zz-f2l",
  size: 3,
  title: "블록(ZZF2L)",
  summary: "R·U·L만 돌려 왼쪽 블록, 오른쪽 블록.",
  steps: [
    {
      kind: "find",
      body: `엣지 블럭 열둘의 방향을 모두 맞추고 아래-앞·아래-뒤 엣지 블럭을 놓았어요. 이 첫 단계를 EO라인이라고 해요. 이제 아래 두 층을 채워요. ${ZZ_BLOCK_WORDS} 여기서는 옆으로 조각 하나, 높이 두 층, 앞뒤로 조각 셋인 1×2×3 블록이에요. R·U·L만 돌려 왼쪽과 오른쪽에 블록을 하나씩 만들어요. 큐브를 다시 쥘 일이 없어 손이 빨라요. 흰 면이 아래, 초록이 앞이면 왼쪽 면의 센터 블럭은 빨강이에요. 왼쪽 블록에 들어갈 앞쪽 코너 블럭(흰-빨강-초록)을 찾아 눌러 보세요.`,
      setup: upTo(ZZ_BLOCK_START_21),
      mask: "f2l",
      find: { piece: "corner", colors: ["U", "R", "F"] },
    },
    {
      kind: "quiz",
      body: "블록은 왼쪽 블록 → 오른쪽 블록, 블록마다 ① 블록 바닥 엣지 블럭 → ② 앞 자리 짝 → ③ 뒤 자리 짝 차례로 쌓아요. 아래 두 층의 네 귀퉁이를 「앞-왼쪽 자리」·「뒤-왼쪽 자리」·「앞-오른쪽 자리」·「뒤-오른쪽 자리」라고 불러요. 자리 하나에는 흰 코너 블럭 하나(아래 층 귀퉁이)와 가운데 층 엣지 블럭 하나(그 바로 위)가 들어가고, 이 둘을 「짝」이라고 불러요. 오른쪽 블록은 왼쪽 블록을 지키려고 R·U만 써요. 짝 넣기는 3×3 십자와 F2L 강의의 F2L 짝과 닮았지만, F·B를 돌리면 엣지 방향이 깨지니 「앞에서 넣기」(U' F' U F)는 쓰지 않고 R·U(왼쪽 블록은 L·U)만으로 넣어요. 큐브 전체를 돌려 쥐는 일(y)도 없이 블록 쪽 면을 그대로 돌려요.",
      setup: upTo(ZZ_BLOCK_START_21),
      mask: "f2l",
      quiz: {
        question: "ZZ 블록에서 짝을 넣을 때 쓰지 않는 것은?",
        choices: [
          "U' F' U F(앞에서 넣기)",
          "U R U' R'(오른쪽에서 넣기)",
          "U' L' U L(왼쪽에서 넣기)",
        ],
        answer: 0,
        why: "F를 4분의 1 돌리면 엣지 방향이 깨져요. R·U·L만 쓰는 넣기로 바꿔요.",
      },
    },
    {
      kind: "quiz",
      body: "① 바닥 엣지 블럭: 왼쪽 블록은 흰-빨강 엣지 블럭을 아래-왼쪽에, 오른쪽 블록은 흰-주황 엣지 블럭을 아래-오른쪽에 놓아요. 엣지 방향이 맞아 있어 위 층에 오면 흰색이 늘 위를 봐요. 위 층이면 U로 그 자리 바로 위에 두고 반 바퀴예요. 왼쪽 블록은 위-왼쪽에 두고 L2(위-앞이면 U, 위-뒤면 U', 위-오른쪽이면 U2), 오른쪽 블록은 위-오른쪽에 두고 R2(위-앞이면 U', 위-뒤면 U, 위-왼쪽이면 U2). 가운데 층이면 먼저 위 층으로 올려요(앞-왼쪽 L', 뒤-왼쪽 L, 앞-오른쪽 R, 뒤-오른쪽 R'). 왼쪽 블록의 바닥 엣지 블럭이 아래-오른쪽에 있으면 R2로 올려요. 올린 뒤에는 위 층일 때와 같아요. 이미 제자리에 있으면 다음 단계(앞 자리 짝)로 가요.",
      setup: upTo(ZZ_BOTTOM_QUIZ),
      mask: "f2l",
      quiz: {
        question:
          "왼쪽 블록의 흰-빨강 엣지 블럭이 위-앞에 있어요. 어떻게 할까요?",
        choices: ["U로 위-왼쪽에 두고 L2", "U'로 위-왼쪽에 두고 L2", "F2"],
        answer: 0,
        why: "U는 위-앞 엣지 블럭을 위-왼쪽으로 옮겨요. 그다음 L2로 아래-왼쪽에 내려요. F2는 아래-앞의 EO라인 엣지 블럭을 옮겨요.",
      },
    },
    {
      kind: "quiz",
      body: "② 짝 넣기는 짝 조각(코너 블럭과 엣지 블럭)이 둘 다 위 층에 있을 때부터 봐요. 넣을 자리에 박혀 있을 때 위로 꺼내는 법은 표 다음에 나와요. 자리 이름은 이렇게 써요. 「앞-오른쪽 위」처럼 면 셋에 닿는 곳은 위 층 코너 자리, 「위-오른쪽」처럼 면 둘에 닿는 곳은 위 층 엣지 자리예요. 먼저 U로 코너 블럭을 넣을 자리 바로 위 코너 자리(앞-오른쪽 자리면 앞-오른쪽 위)에 둬요. U를 치면 엣지 블럭도 함께 옮겨지니, 표는 U를 친 뒤의 엣지 블럭 자리로 찾아요. 엣지 방향이 맞았으니 위 층에 온 짝 엣지 블럭은 늘 초록·파랑 쪽이 위를 봐요. 그래서 경우는 코너 블럭의 흰색이 보는 쪽(앞·오른쪽·위) 셋과 엣지 블럭 자리(위-앞·위-오른쪽·위-뒤·위-왼쪽) 넷, 모두 열둘이에요. 코너 블럭이 이미 넣을 자리 바로 위에 있으면 U는 치지 않아요. 앞-오른쪽 자리의 표 열둘이에요. 흰색이 앞을 보면: 엣지 블럭 위-오른쪽 U R U' R', 위-뒤 U' R U R' U2 R U' R', 위-왼쪽 U' R U2 R' U2 R U' R', 위-앞 R U R' U2 R U' R' U R U' R'. 흰색이 오른쪽을 보면: 엣지 블럭 위-뒤 R U R', 위-오른쪽 U' R U' R' U R U R', 위-왼쪽 U2 R U' R' U' R U R', 위-앞 R' U2 R2 U R2 U R. 흰색이 위를 보면: 엣지 블럭 위-오른쪽 R U2 R' U' R U R', 위-왼쪽 R U' R' U2 R U R', 위-뒤 U R U2 R' U R U' R', 위-앞 U2 R2 U2 R' U' R U' R2. 다음 해 보기 셋은 이 표의 한 줄씩이에요.",
      setup: flip(ZZ_PAIR_RIGHT),
      mask: "f2l",
      quiz: {
        question:
          "코너 블럭이 앞-오른쪽 위에서 흰색이 앞을 보고, 엣지 블럭이 위-오른쪽에 있어요. 공식은?",
        choices: ["U R U' R'", "R U R'", "U' R U2 R' U2 R U' R'"],
        answer: 0,
        why: "흰색 앞·엣지 블럭 위-오른쪽이면 두 블럭이 자리에 들어갈 때와 같은 모양으로 나란히 붙어 있어요. U로 비켜 놓고 R로 자리를 올린 뒤 U'로 두 블럭을 자리 위에 되돌려 R'로 함께 내려요.",
      },
    },
    {
      kind: "try",
      body: "대표 경우: 오른쪽 블록의 앞-오른쪽 자리 짝만 빠진 큐브예요. 코너 블럭은 앞-오른쪽 위에서 흰색이 앞을 보고, 엣지 블럭은 위-오른쪽에 있어요. 표대로 U R U' R'로 넣어 보세요.",
      setup: flip(ZZ_PAIR_RIGHT),
      alg: ZZ_PAIR_RIGHT,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "표의 「흰색 오른쪽·엣지 블럭 위-뒤」예요. 화면은 코너 블럭이 앞-오른쪽 위에서 흰색이 오른쪽을 보고 엣지 블럭이 위-뒤에 있어요. R U R'로 넣어 보세요. R로 코너 블럭이 뒤-오른쪽 위로 가며 위-뒤 엣지 블럭 옆에 붙고, U로 둘을 자리 위에 되돌려 R'로 함께 내려요.",
      setup: flip(ZZ_PAIR_JOIN),
      alg: ZZ_PAIR_JOIN,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "표의 「흰색 위·엣지 블럭 위-오른쪽」이에요. 화면은 코너 블럭이 앞-오른쪽 위에서 흰색이 위를 보고 엣지 블럭이 위-오른쪽에 있어요. R U2 R' U' R U R'로 넣어 보세요.",
      setup: flip(ZZ_PAIR_WHITE_UP),
      alg: ZZ_PAIR_WHITE_UP,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "다른 자리는 표를 바꿔 읽어요. 흰색이 보는 쪽과 엣지 블럭 자리의 낱말을 바꾸고, 공식의 수도 바꿔요. 뒤-오른쪽 자리: 코너 블럭을 뒤-오른쪽 위에 둬요. 「앞」 ↔ 「뒤」(흰색이 앞 → 뒤, 엣지 블럭 위-앞 ↔ 위-뒤), 수는 모두 반대 방향(R ↔ R', U ↔ U', 2는 그대로). 앞-왼쪽 자리: 코너 블럭을 앞-왼쪽 위에 둬요. 「오른쪽」 ↔ 「왼쪽」(흰색이 오른쪽 → 왼쪽, 엣지 블럭 위-오른쪽 ↔ 위-왼쪽), 수는 R을 L로 바꾸고 방향을 모두 반대로. 뒤-왼쪽 자리: 코너 블럭을 뒤-왼쪽 위에 둬요. 「앞」 ↔ 「뒤」와 「오른쪽」 ↔ 「왼쪽」을 둘 다, 수는 R을 L로 바꾸고 방향은 그대로예요.",
      setup: flip(ZZ_PAIR_LEFT),
      mask: "f2l",
      quiz: {
        question:
          "왼쪽 블록 앞-왼쪽 자리: 코너 블럭이 앞-왼쪽 위에서 흰색이 앞을 보고, 엣지 블럭이 위-왼쪽에 있어요. 공식은?",
        choices: ["U' L' U L", "U L U' L'", "U R U' R'"],
        answer: 0,
        why: "앞-오른쪽 자리의 「흰색 앞·엣지 블럭 위-오른쪽」(U R U' R')을 R → L, 방향을 모두 반대로 바꾼 꼴이에요.",
      },
    },
    {
      kind: "try",
      body: "뒤 자리: 오른쪽 블록의 뒤-오른쪽 자리 짝만 빠져 있어요. 코너 블럭은 뒤-오른쪽 위에서 흰색이 뒤를 보고, 엣지 블럭은 위-오른쪽이에요. 표의 「흰색 앞·엣지 블럭 위-오른쪽」(U R U' R')의 방향을 모두 반대로, U' R' U R로 넣어 보세요.",
      setup: flip(ZZ_PAIR_BACK),
      alg: ZZ_PAIR_BACK,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "짝 조각이 위 층 밖에 있으면 표를 쓰기 전에 먼저 위 층으로 꺼내요. 그래서 짝 넣기는 「꺼내기 → U로 코너 블럭을 넣을 자리 바로 위에 → 표의 공식」 차례예요. 둘 다 밖이면 코너 블럭부터 꺼내고, 그다음 남은 하나를 같은 법으로 꺼내요. 짝 하나가 제자리에 맞게 들어가 있어도 다른 하나가 아직이면 그 자리를 꺼내 둘 다 위로 올려요. 짝 조각이 네 귀퉁이 자리 가운데 하나(아래 층 귀퉁이나 가운데 층)에 있으면 그 자리의 꺼내기 공식을 쳐요: 앞-오른쪽 R U R', 뒤-오른쪽 R' U' R, 앞-왼쪽 L' U' L, 뒤-왼쪽 L U L'. 이 공식은 그 자리와 위 층만 바꿔서, 다른 자리·바닥·EO라인은 그대로예요. 대신 그 자리 바로 위 코너 자리와 맞은편 위 엣지 자리(앞 자리면 위-뒤, 뒤 자리면 위-앞)에 있던 조각을 그 자리로 내려요. 그래서 위 층에 있는 다른 짝 조각이 그 자리에 있으면 먼저 U2로 비켜요. 왼쪽 블록을 만들 때 오른쪽에 있는 짝 조각은 다음 단계의 법으로 꺼내요.",
      setup: upTo(ZZ_STUCK_SETUP),
      mask: "f2l",
      quiz: {
        question:
          "오른쪽 블록을 만들 때예요. 앞-오른쪽 자리에 흰-주황-초록 코너 블럭이 돌아간 채(제자리에 있지만 흰색이 아래가 아닌 쪽을 본 채) 박혀 있고, 짝 엣지 블럭은 위-오른쪽에 있어요. 먼저 무엇을 할까요?",
        choices: [
          "R U R'로 꺼내요",
          "U' 하고 R U R'로 꺼내요",
          "그대로 표의 공식",
        ],
        answer: 0,
        why: "R U R'가 앞-오른쪽 자리로 내리는 위 층 자리는 앞-오른쪽 위 코너 자리와 위-뒤 엣지 자리예요. 엣지 블럭이 위-오른쪽이면 비킬 필요가 없어요. U'를 먼저 하면 엣지 블럭이 위-뒤로 가서 R U R'에 내려가요.",
      },
    },
    {
      kind: "try",
      body: "방금 본 큐브예요. 오른쪽 블록의 앞-오른쪽 자리 짝만 빠져 있어요. R U R'로 코너 블럭을 꺼내고, U'로 코너 블럭을 앞-오른쪽 위에 두면 흰색이 오른쪽을 보고 엣지 블럭이 위-뒤예요. 표대로 R U R'로 넣어 보세요.",
      setup: upTo(ZZ_STUCK_SETUP),
      alg: ZZ_STUCK,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "quiz",
      body: "왼쪽 블록을 만들 때는 오른쪽 블록이 아직 없어요. 그래서 짝 조각이 가운데 층·아래 층의 오른쪽 자리에 있으면, 그 자리의 꺼내기 공식 대신 R 한 번으로 위 층에 올려요: 앞-오른쪽 자리(가운데 층 엣지 자리나 아래 층 코너 자리) R, 뒤-오른쪽 자리 R', 아래-오른쪽 엣지 자리 R2. R을 돌리면 위 층 오른쪽 세 자리(위-오른쪽, 앞-오른쪽 위, 뒤-오른쪽 위)의 조각이 위 층 밖으로 나갈 수 있으니, 위 층의 다른 짝 조각이 그 세 자리에 있으면 먼저 U2로 왼쪽 세 자리에 비켜요. 오른쪽 블록을 만들 때는 짝 조각이 왼쪽에 있을 수 없어요(왼쪽 블록이 다 찼어요).",
      setup: upTo(ZZ_LIFT_QUIZ),
      mask: "f2l",
      quiz: {
        question:
          "왼쪽 블록을 만드는 중이에요. 짝 엣지 블럭이 아래-오른쪽에 있고, 짝 코너 블럭은 앞-왼쪽 위(위 층 코너 자리)에 있어요. 어떻게 올릴까요?",
        choices: ["R2", "U2 하고 R2", "R U R'"],
        answer: 0,
        why: "아래-오른쪽 엣지 자리는 R2로 올려요. 코너 블럭이 위 층 왼쪽 세 자리에 있어 R2가 건드리지 않으니 비킬 필요가 없어요.",
      },
    },
    {
      kind: "demo",
      body: "실제 섞기에서 왼쪽 블록을 쌓아요. 바닥 엣지 블럭(흰-빨강) → 앞-왼쪽 짝 → 뒤-왼쪽 짝 차례로, 꺼내기 → U로 코너 블럭을 넣을 자리 바로 위에 → 표의 공식(앞-왼쪽·뒤-왼쪽 자리는 바꿔 읽기)을 그대로 따라요.",
      setup: upTo(ZZ_BLOCK_START_21),
      alg: ZZ_LEFT_RULE_21,
      mask: "f2l",
    },
    {
      kind: "try",
      body: "같은 차례로 왼쪽 블록을 만들어 보세요.",
      setup: upTo(ZZ_BLOCK_START_7),
      alg: ZZ_LEFT_RULE_7,
      goal: "zz-left",
      mask: "f2l",
    },
    {
      kind: "demo",
      body: "오른쪽 블록도 같아요. 이제 L을 돌리면 왼쪽 블록이 깨지니, 오른쪽 블록은 R과 U만으로 바닥 엣지 블럭(흰-주황) → 앞-오른쪽 짝 → 뒤-오른쪽 짝을 넣어요.",
      setup: upTo(ZZ_BLOCK_START_21, ZZ_LEFT_RULE_21),
      alg: ZZ_RIGHT_RULE_21,
      mask: "f2l",
    },
    {
      kind: "try",
      body: "오른쪽 블록을 만들어 아래 두 층을 끝내 보세요.",
      setup: upTo(ZZ_BLOCK_START_7, ZZ_LEFT_RULE_7),
      alg: ZZ_RIGHT_RULE_7,
      goal: "f2l",
      mask: "f2l",
    },
    {
      kind: "try",
      body: "EO라인만 맞은 큐브에서 두 블록을 만들어 보세요.",
      setup: { rule: "zz-eoline-solved" },
      goal: "f2l",
      mask: "f2l",
    },
  ],
};

const zzLl: Lesson = {
  id: "zz-ll",
  size: 3,
  title: "마지막 층",
  summary: "노란 십자는 저절로 있어요. 윗면 코너 공식 7개 → PLL(코너 → 엣지).",
  steps: [
    {
      kind: "look",
      body: "아래 두 층을 다 채웠어요. 엣지 방향이 이미 맞아 노란 십자가 늘 있어요. 그래서 마지막 층은 2단계 OLL·PLL 해법에서 배운 차례 그대로예요. ① 윗면을 노랗게 → ② PLL 코너 단계 → ③ U로 위 층 코너 블럭을 제자리에 → ④ PLL 엣지 단계. 아래 두 층까지는 R·U·L만 돌리고 큐브를 돌려 쥐지 않았지만, 마지막 층은 CFOP처럼 y로 쥐어도 돼요. y로 한 번 돌려 쥐어 보세요.",
      setup: upTo(ZZ_LL_START_7),
      mask: "f2l-oll",
    },
    {
      kind: "quiz",
      body: "① 윗면: 위 층 코너 블럭의 노랑이 모두 위면 건너뛰어요. 아니면 OLL 코너 단계의 공식 7개 가운데 모양에 맞는 하나를 U로 쥐고 쳐요. 윗면 공식은 노란색이 위를 보는 코너 블럭의 수로 골라요.",
      setup: upTo(ZZ_LL_START_7),
      mask: "f2l-oll",
      quiz: {
        question: "노란색이 위를 보는 코너 블럭은 몇 개일까요?",
        choices: ["0개", "1개", "2개"],
        answer: 1,
        why: "하나예요. 하나면 수네 모양이나 안티수네 모양이에요. 위를 보는 노란 코너 블럭을 앞-왼쪽 위에 두고, 앞-오른쪽 위 코너 블럭의 노랑이 앞을 보면 수네 모양, 오른쪽을 보면 안티수네 모양이에요. 안티수네는 위를 보는 코너 블럭을 뒤-오른쪽 위에 두고 쳐요. 이 큐브는 안티수네 모양이에요.",
      },
    },
    {
      kind: "try",
      body: "앞 문제의 큐브예요. U'로 위를 보는 노란 코너 블럭을 뒤-오른쪽 위에 두면 앞-왼쪽 위 코너 블럭의 노랑이 앞을 봐요. U'를 친 뒤 안티수네(R U2 R' U' R U' R')로 윗면을 노랗게 만들어 보세요.",
      setup: upTo(ZZ_LL_START_7),
      alg: ZZ_OLL_7,
      goal: "oll",
      mask: "f2l-oll",
    },
    {
      kind: "try",
      body: "노란 십자가 있는 큐브에서 윗면을 맞춰 보세요. 모양을 알아보고 U로 쥐는 법은 CFOP 2단계 OLL 코너 단계와 같아요. 위를 보는 노란 코너 블럭이 없으면, 앞과 뒤 옆면에 노란 스티커가 둘씩 마주 보게 쥐어 H 모양, 왼쪽 옆면에 노란 스티커 둘이 나란히 서게 쥐었을 때 오른쪽 두 코너 블럭의 노랑이 앞과 뒤를 보면 파이 모양이에요. 위를 보는 노란 코너 블럭이 둘이면 먼저 나머지 두 코너 블럭을 봐요. 둘의 노랑이 같은 옆면을 보면 U 모양이고, 그 옆면을 뒤에 쥐어요. 둘의 노랑이 서로 맞은편 옆면을 보면 T 모양이고, 위를 보는 둘을 오른쪽에 쥐어요. 위를 보는 둘이 대각선이면 나비넥타이 모양이고, 앞-왼쪽·뒤-오른쪽에 두고 앞-오른쪽 코너 블럭의 노랑이 앞을 보게 쥐어요. 하나면 앞 문제처럼 수네 모양이나 안티수네 모양이에요. 윗면이 이미 다 노라면 건너뛰어요.",
      setup: { rule: "yellow-cross-solved" },
      goal: "oll",
      mask: "f2l-oll",
    },
    {
      kind: "quiz",
      body: "윗면이 노래지면 ② PLL 코너 단계예요. 헤드라이트(옆면 윗줄 양 끝의 코너 블럭 둘이 서로 바르게 이웃해 두 스티커가 같은 색인 면)가 네 옆면에 다 있으면 건너뛰어요. 한 옆면에만 있으면 U로 그 면을 왼쪽에 두고 T퍼뮤, 어느 옆면에도 없으면 Y퍼뮤예요. 다른 섞기에서 윗면까지 맞췄어요.",
      setup: upTo(ZZ_LL_START_21, ZZ_OLL_21),
      mask: "pll",
      quiz: {
        question: "헤드라이트가 있는 옆면은 몇 개일까요?",
        choices: ["0개", "1개", "4개"],
        answer: 0,
        why: "어느 옆면에도 없어요. 그래서 Y퍼뮤를 쳐요. 그러면 네 옆면 모두 헤드라이트가 돼요.",
      },
    },
    {
      kind: "demo",
      body: "② 뒤에는 ③ 헤드라이트의 코너 블럭 둘이 제자리 면(그 아래 센터 블럭이 알려 주는 면)에 오게 U·U'·U2 가운데 하나를 쳐요(이미 제자리면 건너뛰어요). 그러면 위 층 코너 블럭이 모두 제자리예요. ④ PLL 엣지: 위 층이 다 맞았으면 끝이에요. 위 층 코너 블럭과 엣지 블럭이 모두 제자리인 옆면이 하나 있으면 그 면을 뒤로 쥐어요(그 면이 왼쪽이면 y, 오른쪽이면 y', 앞이면 y2, 이미 뒤면 그대로). 그러면 앞에 있는 엣지 블럭의 제자리가 오른쪽이면 Ua퍼뮤, 왼쪽이면 Ub퍼뮤예요. 그런 옆면이 없으면, 앞에 있는 엣지 블럭의 제자리가 뒤면(앞·뒤끼리, 왼쪽·오른쪽끼리 바뀜) H퍼뮤, 옆이면(이웃한 엣지 블럭끼리 두 쌍이 바뀜) Z퍼뮤예요. Z퍼뮤는 바뀐 두 쌍이 앞·왼쪽끼리와 오른쪽·뒤끼리가 되게 쥐고(앞·오른쪽끼리 바뀌었으면 y), 공식 뒤에 U'를 하나 더 쳐요. 앞 문제의 큐브로 이어 가요. Y퍼뮤로 위 층 코너 블럭의 자리를 맞추면 코너 블럭이 이미 제자리라 ③은 건너뛰고, 오른쪽 옆면이 다 맞아요. 그 면이 오른쪽이라 y'로 뒤에 두면, 앞에 있는 엣지 블럭의 제자리가 오른쪽이라 Ua퍼뮤로 끝나요.",
      setup: upTo(ZZ_LL_START_21, ZZ_OLL_21),
      alg: ZZ_PLL_21,
      mask: "pll",
    },
    {
      kind: "try",
      body: "윗면 해 보기에서 U'와 안티수네로 윗면을 맞춘 큐브를 이어서 끝내 보세요. 헤드라이트가 이미 네 옆면에 다 있으니 PLL 코너 단계는 건너뛰어요. U로 위 층 코너 블럭을 제자리에 두면 왼쪽 옆면이 다 맞아요. y로 그 면을 뒤에 두면 앞에 있는 엣지 블럭의 제자리가 오른쪽이라 Ua퍼뮤(M2 U M U2 M' U M2)예요.",
      setup: upTo(ZZ_LL_START_7, ZZ_OLL_7),
      alg: ZZ_PLL_7,
      goal: "ll",
      mask: "pll",
    },
    {
      kind: "try",
      body: "윗면이 노란 큐브에서 PLL 코너 단계 → U로 위 층 코너 블럭을 제자리에 → PLL 엣지 단계 차례로 끝내 보세요. 이미 맞은 단계는 건너뛰어요. 더 나아가면 COLL(위 층 코너 블럭의 방향과 자리를 한 번에)이나 ZBLL(마지막 층을 공식 하나로)도 있어요.",
      setup: { rule: "oll-solved" },
      goal: "ll",
      mask: "pll",
    },
  ],
};

export const ZZ: Course = {
  id: "zz",
  size: 3,
  title: "ZZ",
  summary: "EO라인 → 왼쪽·오른쪽 블록(R·U·L만) → 윗면 코너 → PLL.",
  // COLL 강(ZZ(COLL·EPLL) 카드의 COLL 단계, docs/47 16-60)은 「마지막 층」 뒤. 해법 화면에서는 그 카드에만 보인다.
  // ZBLL 강(ZZ(ZBLL) 카드의 ZBLL 단계, docs/47 16-68)은 COLL 강 뒤. 해법 화면에서는 그 카드에만 보인다
  lessons: [
    zzIntro,
    zzEo,
    zzEoLine,
    zzF2l,
    zzLl,
    ...ZZ_COLL_LESSONS,
    ...ZZ_ZBLL_LESSONS,
  ],
};

const petrus: Lesson = {
  id: "petrus-intro",
  size: 3,
  title: "페트루스 한눈에",
  summary: "2×2×2 → 2×2×3 → 엣지 방향 → 나머지 F2L(R·U) → 마지막 층.",
  steps: [
    {
      kind: "look",
      body: "ZZ보다 먼저 나온, 블록을 키워 가는 방법 페트루스를 짧게 봐요. 페트루스는 라르스 페트루스(Lars Petrus)가 만든 방법이에요. ZZ에서처럼 「블록」은 여러 조각이 붙은 덩어리예요. 작은 블록을 키워 가며 맞추고, 블록을 만든 다음 엣지 방향을 고쳐요. 이 생각이 ZZ로 이어졌어요. 블록은 흰 쪽에 쌓아 아래 두 층을 먼저 맞추고, 마지막 층은 노란 면을 위에 둔 채 맞춰요. 그래서 ZZ처럼 흰 면을 아래로 들고 시작해요. 흰 면 위·초록 앞으로 쥔 큐브를 z2(앞에서 보아 시계 방향으로 반 바퀴)로 통째로 돌려 흰 면을 아래로 보내 보세요. 그러면 노란 면이 위, 초록 면이 앞, 오른쪽은 주황, 왼쪽은 빨강이에요.",
      look: { color: "U", on: "D" },
    },
    {
      kind: "find",
      body: "첫 블록은 뒤-왼쪽 아래 구석의 2×2×2 블록이에요. 그 구석의 코너 블럭(흰-빨강-파랑)을 찾아 눌러 보세요.",
      setup: { alg: petrusSetup(PETRUS_222) },
      mask: "all",
      find: { piece: "corner", colors: ["U", "R", "B"] },
    },
    {
      kind: "try",
      body: "뒤-왼쪽 아래 구석에 2×2×2 블록을 만들어 보세요. 코너 블럭 하나, 엣지 블럭 셋, 센터 블럭 셋이에요. 이 큐브는 맞춘 큐브에서 세 수만 섞었어요. 블록 조각이 어디로 갔는지 보고 섞은 수를 거꾸로 되돌려 보세요.",
      setup: { alg: petrusSetup(PETRUS_222) },
      alg: PETRUS_222,
      goal: "petrus-222",
    },
    {
      kind: "quiz",
      body: "섞인 큐브에서 2×2×2 블록을 만드는 차례예요. 노란 면 위·초록 앞으로 쥔 그대로 해요. 엣지 블럭 하나를 놓는 법은 기본 세 경우이고, 첫째 엣지 블럭에만 아래 층 예외가 하나 더 있어요. 이미 제자리에 바르게 있으면 건너뛰어요. 가운데 층이나 아래 층(제자리에 바르게 있지 않은 곳)에 있으면 먼저 위 층으로 올려요(앞-오른쪽 R, 뒤-오른쪽 R', 앞-왼쪽 F, 뒤-왼쪽 B', 아래-앞 F2, 아래-오른쪽 R2, 아래-뒤 B2, 아래-왼쪽 L2). 위 층에서 흰색이 위를 보면 윗면을 돌려(U·U'·U2 가운데 그 자리로 가는 하나) 제자리 바로 위에 두고 반 바퀴, 옆을 보면 윗면을 돌려 정한 자리에 두고(그러면 흰색이 그 자리의 옆면을 봐요) 두 수를 쳐요. 첫째, 흰-빨강 엣지 블럭 → 아래-왼쪽: 흰색이 위면 윗면을 돌려 위-왼쪽에 두고 L2, 옆이면 윗면을 돌려 위-앞에 두고 F' L. 예외: 아래 층에서 흰색이 아래를 보면 올리지 않고 아랫면을 돌려(D·D'·D2 가운데 하나) 바로 아래-왼쪽에 옮겨요. 제자리에서 뒤집혀 있으면 L2로 올려요. 둘째, 흰-파랑 엣지 블럭 → 아래-뒤: 흰색이 위면 윗면을 돌려 위-뒤에 두고 B2, 옆이면 윗면을 돌려 위-오른쪽에 두고 R B'. 둘째부터는 첫째 엣지 블럭을 옮기는 L·D를 한 번만 돌려 두지 않아요(아래-왼쪽에서 올리기도 없어요). 셋째의 L·B는 올렸다가 곧 되돌려 블록이 그대로예요. 셋째, 코너 블럭(흰-빨강-파랑)과 빨강-파랑 엣지 블럭을 뒤-왼쪽에 함께 넣어요. 넣는 법은 다음 쪽부터 경우마다 봐요.",
      setup: { alg: PETRUS_222_QUIZ },
      mask: "all",
      quiz: {
        question:
          "흰-빨강 엣지 블럭이 위-뒤에 있고 흰색이 위를 봐요. 어떻게 할까요?",
        choices: ["U'로 위-왼쪽에 두고 L2", "B2로 아래-뒤에"],
        answer: 0,
        why: "흰색이 위를 보니 U'로 제자리(아래-왼쪽) 바로 위인 위-왼쪽에 두고 반 바퀴(L2)예요. B2는 아래-뒤로 보내요.",
      },
    },
    {
      kind: "turn",
      body: "셋째로 넣는 코너 블럭(흰-빨강-파랑)과 빨강-파랑 엣지 블럭처럼 한곳에 함께 들어가는 둘을 「짝」이라고 하고, 짝이 들어갈 곳(뒤-왼쪽)을 「넣을 자리」라고 불러요. 짝이 이미 넣을 자리에 바르게 들어 있으면 건너뛰어요. 짝 조각이 둘 다 위 층에 있으면 윗면을 돌려(U·U'·U2 가운데 하나) 코너 블럭을 넣을 자리 바로 위(뒤-왼쪽 위)에 두고, 엣지 블럭의 어느 색이 위를 보는지 봐요. 파랑이 위면 왼쪽 면(L)으로, 빨강이 위면 뒷면(B)으로 넣어요. 바로 넣을 수 있는 모양은 넷이고 이것을 「기본 모양」, 그 넣는 수를 「기본 넣기」 ①·②·③·④라고 불러요. ① 코너 블럭의 흰색이 뒤를 보고 엣지 블럭이 위-왼쪽에서 파랑이 위면, 둘이 넣을 자리에 들어갈 때와 같은 모양으로 붙어 있어요. 이 모양을 「붙은 짝」이라고 해요. U L U' L'로 넣어요. 쳐 보세요.",
      setup: { alg: petrusSetup(PT_BL.one) },
      alg: PT_BL.one,
      mask: "petrus-222",
      chunks: [
        {
          moves: "U",
          says: "짝을 비켜 놓아요. 코너 블럭은 뒤-오른쪽 위, 엣지 블럭은 위-뒤로 가요.",
        },
        { moves: "L", says: "넣을 자리를 위로 올려요." },
        { moves: "U'", says: "짝을 넣을 자리 위로 되돌려요." },
        { moves: "L'", says: "자리를 내리며 짝이 함께 들어가요." },
      ],
    },
    {
      kind: "turn",
      body: "② 코너 블럭의 흰색이 왼쪽을 보고 엣지 블럭이 위-앞에서 파랑이 위면 L U L'로 넣어요. 둘이 떨어져 있지만 자리를 올리는 동안 붙어요. 쳐 보세요.",
      setup: { alg: petrusSetup(PT_BL.two) },
      alg: PT_BL.two,
      mask: "petrus-222",
      chunks: [
        {
          moves: "L",
          says: "자리를 올리면 코너 블럭이 앞-왼쪽 위로 가며 위-앞 엣지 블럭 옆에 붙어요.",
        },
        { moves: "U", says: "붙은 짝을 넣을 자리 위로 옮겨요." },
        { moves: "L'", says: "자리를 내리며 짝이 함께 들어가요." },
      ],
    },
    {
      kind: "turn",
      body: "빨강이 위면 ①·②를 거울에 비춘 꼴로 넣어요. 넣을 자리를 지나 큐브를 비스듬히 가르는 거울에 비추면 왼쪽 면과 뒷면이 서로 바뀌어요. 그래서 왼쪽 ↔ 뒤, 위-왼쪽 ↔ 위-뒤, 위-앞 ↔ 위-오른쪽으로 바꿔 읽고, 수는 L을 B로 바꾸고 방향을 모두 반대로 쳐요(L → B', L' → B, U ↔ U'). ③ 코너 블럭의 흰색이 왼쪽을 보고 엣지 블럭이 위-뒤에서 빨강이 위면 U' B' U B예요(①을 비춘 것). 쳐 보세요.",
      setup: { alg: petrusSetup(PT_BL.three) },
      alg: PT_BL.three,
      mask: "petrus-222",
      chunks: [
        {
          moves: "U'",
          says: "짝을 비켜 놓아요. 코너 블럭은 앞-왼쪽 위, 엣지 블럭은 위-왼쪽으로 가요.",
        },
        { moves: "B'", says: "넣을 자리를 위로 올려요." },
        { moves: "U", says: "짝을 넣을 자리 위로 되돌려요." },
        { moves: "B", says: "자리를 내리며 짝이 함께 들어가요." },
      ],
    },
    {
      kind: "try",
      body: "④ 코너 블럭의 흰색이 뒤를 보고 엣지 블럭이 위-오른쪽에서 빨강이 위면 B' U' B예요(②를 비춘 것). 넣어 보세요.",
      setup: { alg: PT_BL_FOUR },
      alg: PT_BL.four,
      goal: "petrus-222",
      mask: "petrus-222",
    },
    {
      kind: "quiz",
      body: "짝 모양은 코너 블럭의 흰색이 보는 쪽(뒤·왼쪽·위) 셋, 엣지 블럭 위치(위-뒤·위-왼쪽·위-앞·위-오른쪽) 넷, 위를 보는 색(파랑·빨강) 둘을 곱해 모두 스물넷이에요. 기본 넣기 넷 말고 나머지는 먼저 기본 모양을 만들어요. 만들기 수(서너 수)를 친 뒤 그림에 적힌 U·U'·U2로 코너 블럭을 다시 넣을 자리 바로 위에 두면 기본 모양이 돼요. 만들기 수는 L로 자리를 올렸다가 L'로 되돌리는(빨강이 위면 B'로 올렸다가 B로 되돌리는) 꼴이고, 그 사이에 U로 조각을 옮겨요(앞에 U를 하나 더 칠 때도 있어요). 그래서 이미 놓은 엣지 블럭 둘은 흐트러지지 않아요. 파랑이 위면서 엣지 블럭이 위-뒤인 셋, 빨강이 위면서 위-왼쪽인 셋은 코너 블럭 옆에 붙어 있어도 넣을 수 없는 꼴이라 바로 만들 수 없어요. 먼저 L U2 L'(빨강이 위면 B' U2 B)로 둘을 떼어 놓아요(「떼기」). 떼고 나서 그림에 적힌 수를 치면 다른 경우가 되니 그 경우대로 넣어요. 빨강이 위인 열둘은 파랑이 위인 열둘을 거울에 비춘 것이에요.",
      setup: { alg: PT_BL_MAKE },
      mask: "petrus-222",
      sheet: "beginner-pt-bl-pair",
      quiz: {
        question:
          "코너 블럭의 흰색이 위를 보고 엣지 블럭이 위-오른쪽에서 파랑이 위예요. 어떻게 할까요?",
        choices: [
          "L U' L'로 만들고 U2를 친 뒤 ②",
          "그대로 ①",
          "L U2 L'로 떼기",
        ],
        answer: 0,
        why: "흰색이 위면 바로 넣을 수 없어요. L U' L'로 만들면 ② 모양이 되고, U2로 코너 블럭을 넣을 자리 위에 되돌려 L U L'로 넣어요. 떼기는 엣지 블럭이 파랑 위면 위-뒤, 빨강 위면 위-왼쪽일 때만 써요.",
      },
    },
    {
      kind: "try",
      body: "앞 문제의 큐브예요. L U' L'로 만들고, U2로 코너 블럭을 넣을 자리 위에 되돌린 뒤 ②(L U L')로 넣어 보세요.",
      setup: { alg: PT_BL_MAKE },
      alg: petrusBlockSteps(PT_BL_MAKE, "222").join(" "),
      goal: "petrus-222",
      mask: "petrus-222",
    },
    {
      kind: "try",
      body: "코너 블럭의 흰색이 위를 보고 엣지 블럭이 위-앞에서 빨강이 위예요. 앞 해 보기를 거울에 비춘 경우라 B' U B로 만들고, U2를 친 뒤 ④(B' U' B)로 넣어 보세요.",
      setup: { alg: PT_BL_MAKE_RED },
      alg: petrusBlockSteps(PT_BL_MAKE_RED, "222").join(" "),
      goal: "petrus-222",
      mask: "petrus-222",
    },
    {
      kind: "try",
      body: "코너 블럭의 흰색이 뒤를 보고 엣지 블럭이 위-뒤에서 파랑이 위예요. 둘이 옆에 있지만 넣을 모양이 아니에요. 먼저 L U2 L'로 떼고 U'로 코너 블럭을 넣을 자리 위에 두면 흰색 위·엣지 블럭 위-오른쪽(파랑 위) 경우가 돼요. 그다음 그 경우대로 L U' L'로 만들고 U2를 친 뒤 ②로 넣어 보세요.",
      setup: { alg: PT_BL_SPLIT },
      alg: petrusBlockSteps(PT_BL_SPLIT, "222").join(" "),
      goal: "petrus-222",
      mask: "petrus-222",
    },
    {
      kind: "quiz",
      body: "짝 조각이 위 층이 아닌 곳에 있으면 먼저 위 층으로 꺼내요. 둘 다 그렇다면 코너 블럭부터 꺼내요. 넣을 자리(뒤-왼쪽)에 들어 있지만 바르지 않으면(「박혀 있다」고 해요) L U L'로 꺼내요. 한 조각이 제자리에 바르게 들어 있어도 다른 하나가 아직이면 L U L'로 둘 다 위로 올려요. 오른쪽 면의 가운데 층·아래 층에 있으면 R·R'·R2 가운데 그 조각을 위 층에 올리는 하나를, 앞-왼쪽·아래-앞·앞-왼쪽 아래에 있으면 F·F'·F2 가운데 올리는 하나를 쳐요. R과 F는 놓은 엣지 블럭 둘(아래-왼쪽·아래-뒤)에 닿지 않아 그대로예요. 다만 그 수가 위 층의 다른 짝 조각까지 아래로 내리면 안 되니, 그 조각이 그림에 적힌 자리에 있으면 먼저 U2로 비켜요.",
      setup: { alg: PT_BL_STUCK },
      mask: "petrus-222",
      sheet: "beginner-pt-bl-out",
      quiz: {
        question:
          "뒤-왼쪽 자리에 짝 코너 블럭이 돌아간 채 박혀 있어요. 먼저 무엇을 할까요?",
        choices: ["L U L'로 꺼내요", "R로 올려요", "그대로 ①을 한 번 쳐요"],
        answer: 0,
        why: "넣을 자리에 박혔으면 그 자리를 올렸다 내리는 L U L'로 꺼내요. R은 오른쪽 면의 조각만 올려요.",
      },
    },
    {
      kind: "try",
      body: "앞 문제의 큐브예요. L U L'로 코너 블럭을 꺼내면 위 층에 올라와요. U'로 넣을 자리 위에 두면 흰색 위·엣지 블럭 위-앞(파랑 위)이에요. 그림 표대로라면 U L U2 L'로 만들 차례인데, 앞의 U'와 만들기의 첫 U가 서로 지워지니 L U2 L'만 치고 ①로 넣어 보세요.",
      setup: { alg: PT_BL_STUCK },
      alg: petrusBlockSteps(PT_BL_STUCK, "222").join(" "),
      goal: "petrus-222",
      mask: "petrus-222",
    },
    {
      kind: "try",
      body: "섞인 큐브에서 2×2×2 블록을 처음부터 만들어 보세요. 흰-빨강 엣지 블럭 → 흰-파랑 엣지 블럭 → 짝 차례예요. 「다른 상황」으로 몇 번이고 새로 섞을 수 있어요.",
      setup: { rule: "petrus-random" },
      goal: "petrus-222",
    },
    {
      kind: "quiz",
      body: "2×2×2를 앞으로 넓혀 2×2×3을 만들어요. 블록을 옮기는 L·B·D는 한 번만 돌려 두지 않아요(짝 넣기의 L은 올렸다가 곧 되돌려요). 먼저 흰-초록 엣지 블럭 → 아래-앞: 2×2×2와 같은 세 경우예요. D를 못 쓰니 아래 층에 있으면 늘 먼저 올려요. 올리기는 앞-오른쪽 R, 뒤-오른쪽 R', 앞-왼쪽 F, 아래-오른쪽 R2, 아래-앞(제자리에서 뒤집힘) F2. 위 층에서 흰색이 위면 윗면을 돌려 위-앞에 두고 F2, 옆이면 윗면을 돌려 위-오른쪽에 두고 R' F. 그다음 코너 블럭(흰-빨강-초록)과 빨강-초록 엣지 블럭을 짝으로 앞-왼쪽 자리에 넣어요. 넣는 법은 다음 쪽에서 봐요.",
      setup: { alg: PETRUS_223_QUIZ },
      mask: "all",
      quiz: {
        question: "흰-초록 엣지 블럭이 앞-오른쪽에 있어요. 먼저 무엇을 할까요?",
        choices: ["R로 위 층에 올려요", "D로 옮겨요"],
        answer: 0,
        why: "가운데 층이면 먼저 위 층으로 올려요(앞-오른쪽은 R). 그다음 흰색이 위면 윗면을 돌려 위-앞에 두고 F2, 옆이면 윗면을 돌려 위-오른쪽에 두고 R' F. D는 뒤쪽 블록을 옮겨요.",
      },
    },
    {
      kind: "quiz",
      body: "앞-왼쪽 짝 넣기는 2×2×2의 뒤-왼쪽 짝 넣기를 앞 ↔ 뒤로 바꿔 읽어요. 흰색 뒤 ↔ 앞, 엣지 블럭 위-뒤 ↔ 위-앞, 엣지 블럭의 파랑 ↔ 초록으로 읽고, 흰색 왼쪽·위와 엣지 블럭 위-왼쪽·위-오른쪽은 그대로예요. 수는 B를 F로 바꾸고 방향을 모두 반대로 쳐요(L ↔ L', U ↔ U', B' → F, B → F'). 그래서 기본 넣기는 ① U' L' U L, ② L' U' L, ③ U F U' F', ④ F U F'이고, 엣지 블럭의 초록이 위면 왼쪽 면(①·②), 빨강이 위면 앞면(③·④)으로 넣어요. 만들기는 L'로 자리를 올렸다가 L로(빨강이 위면 F로 올렸다가 F'로) 되돌리는 사이에 U로 조각을 옮기는 꼴이에요. 그림은 코너 블럭을 앞-왼쪽 위에 둔 스물넷과 할 일이에요.",
      setup: { alg: PT_FL_FOUR },
      mask: "petrus-223",
      sheet: "beginner-pt-fl-pair",
      quiz: {
        question:
          "코너 블럭이 앞-왼쪽 위에서 흰색이 앞을 보고, 엣지 블럭이 위-오른쪽에서 빨강이 위예요. 무엇으로 넣을까요?",
        choices: ["F U F'", "U' L' U L", "L' U' L"],
        answer: 0,
        why: "2×2×2의 「흰색 뒤·엣지 블럭 위-오른쪽(빨강 위)」, 곧 ④ B' U' B를 앞뒤로 바꿔 읽은 것이에요. B를 F로 바꾸고 방향을 모두 반대로 해 F U F'로 넣어요.",
      },
    },
    {
      kind: "try",
      body: "앞 문제의 큐브예요. ④ F U F'로 넣어 보세요.",
      setup: { alg: PT_FL_FOUR },
      alg: PT_FL.four,
      goal: "petrus-223",
      mask: "petrus-223",
    },
    {
      kind: "quiz",
      body: "짝 조각이 위 층이 아닌 곳에 있으면 먼저 꺼내요(코너 블럭 먼저). 넣을 자리(앞-왼쪽)에 박혀 있으면 L' U' L, 오른쪽 면의 가운데 층·아래 층이면 R·R'·R2 가운데 그 조각을 위 층에 올리는 하나예요. 블록과 넣을 자리를 빼면 짝 조각이 위 층 밖에 있을 곳은 오른쪽 면뿐이라, 아래-앞 엣지 블럭을 옮기는 F로 올릴 일은 없어요. 위 층의 다른 짝 조각이 그림에 적힌 자리에 있으면 먼저 U2로 비켜요.",
      setup: { alg: PT_FL_LIFT },
      mask: "petrus-223",
      sheet: "beginner-pt-fl-out",
      quiz: {
        question:
          "짝 코너 블럭이 뒤-오른쪽 아래, 짝 엣지 블럭이 뒤-오른쪽에 있어요. 먼저 무엇을 할까요?",
        choices: ["R'로 올려요", "F로 올려요", "L' U' L로 꺼내요"],
        answer: 0,
        why: "코너 블럭부터 꺼내요. 뒤-오른쪽 아래는 R'로 위 층에 올라와요. 엣지 블럭도 함께 올라와요.",
      },
    },
    {
      kind: "try",
      body: "앞 문제의 큐브예요. R'로 둘을 올린 뒤 U2로 코너 블럭을 앞-왼쪽 위에 두면 흰색 앞·엣지 블럭 위-왼쪽(초록 위)이라 ① U' L' U L로 넣어요. U2와 ①의 첫 U'는 이어서 U 한 번이에요. 2×2×3을 끝내 보세요.",
      setup: { alg: PT_FL_LIFT },
      alg: petrusBlockSteps(PT_FL_LIFT, "223").join(" "),
      goal: "petrus-223",
      mask: "petrus-223",
    },
    {
      kind: "try",
      body: "2×2×2 블록만 맞은 큐브에서 2×2×3을 만들어 보세요. 흰-초록 엣지 블럭 → 앞-왼쪽 짝 차례예요. 「다른 상황」으로 몇 번이고 새로 섞을 수 있어요.",
      setup: { rule: "petrus-222-solved" },
      goal: "petrus-223",
    },
    {
      kind: "quiz",
      body: "2×2×3 블록을 다 만든 뒤에는 나쁜 엣지를 고쳐요. 그러면 남은 F2L은 R과 U만으로 끝나요. 좋은 엣지는 R·U·L·D만 돌려서 제자리에 바른 방향으로 넣을 수 있는 엣지 블럭, 나쁜 엣지는 그렇지 않은 엣지 블럭이에요(ZZ 해법의 엣지 방향과 같은 뜻). 알아보는 법: 엣지 블럭의 흰·노랑 스티커(없으면 초록·파랑 스티커)를 기준 스티커로 보고, 위·아래 층 자리에서는 기준 스티커가 위나 아래를, 가운데 층 자리에서는 앞이나 뒤를 보면 좋은 엣지예요. 블록 밖 엣지 블럭 일곱(위 층 넷, 앞-오른쪽, 뒤-오른쪽, 아래-오른쪽) 가운데 나쁜 엣지는 0·2·4·6개예요. F를 그냥 돌리면 블록이 깨지니, 공식 한 번에 꼭 둘씩 고쳐요. 먼저 나쁜 엣지 하나를 앞-오른쪽에 둬요. 이미 있으면 그대로, 아니면 아래-오른쪽 R, 뒤-오른쪽 R2, 위-오른쪽 R'(이 차례로 처음 나오는 것). 앞-오른쪽·아래-오른쪽·뒤-오른쪽·위-오른쪽이 모두 좋은 엣지면 윗면을 돌려 위 층의 나쁜 엣지를 위-오른쪽에 옮기고(위-앞 U', 위-뒤 U, 위-왼쪽 U2, 이 차례로 처음 나오는 것) R'. 그다음 그 수를 친 뒤 바뀐 자리에서 다른 나쁜 엣지를 찾아요. 다른 나쁜 엣지가 위-오른쪽이면 F' U F, 위-뒤면 F' U2 F, 위-왼쪽이면 F' U' F(이 차례로 처음 나오는 것). 위 층에서는 위-앞에만 있으면(위-오른쪽·위-뒤·위-왼쪽에 없으면) U'로 위-오른쪽에 옮기고 F' U F. 위 층에 없으면 뒤-오른쪽은 R' U' R, 아래-오른쪽은 R2 U' R2로 위-뒤에 올리고(앞-오른쪽은 제자리로 돌아와요) F' U2 F. F'가 블록의 앞쪽 조각을 U가 닿지 않는 자리로 비켜 두고 F가 되돌려서 블록은 그대로예요. 나쁜 엣지 수의 절반만큼(넷이면 두 번) 하면 끝나요.",
      setup: { alg: PETRUS_EO_QUIZ },
      mask: "eo-edges",
      quiz: {
        question: "나쁜 엣지가 앞-오른쪽과 위-뒤, 둘이에요. 어떻게 할까요?",
        choices: ["F' U2 F", "F' U F", "F 한 번"],
        answer: 0,
        why: "앞-오른쪽에 하나가 있고, 다른 하나가 위-뒤면 F' U2 F예요. F 한 번은 블록을 깨요.",
      },
    },
    {
      kind: "try",
      body: "2×2×3 블록은 맞았고 나쁜 엣지가 아래-오른쪽과 위-왼쪽에 하나씩 있어요. 앞 쪽의 차례대로 R로 앞-오른쪽에 둔 뒤 F' U' F로 고쳐 보세요.",
      setup: { alg: PETRUS_EO_TWO },
      alg: PETRUS_EO_TWO_ANSWER,
      goal: "eo",
      mask: "eo-edges",
    },
    {
      kind: "try",
      body: "이번엔 나쁜 엣지가 넷(앞-오른쪽, 위-왼쪽, 뒤-오른쪽, 위-앞)이에요. 첫 번: 앞-오른쪽은 이미 나쁜 엣지, 다른 하나가 위-왼쪽이니 F' U' F. 그러면 둘(뒤-오른쪽, 위-앞)이 남아요. 다시 처음부터: 뒤-오른쪽을 R2로 앞-오른쪽에, 위 층에서는 위-앞에만 있으니 U' 하고 F' U F. 고쳐 보세요.",
      setup: { alg: PETRUS_EO_FOUR },
      alg: PETRUS_EO_FOUR_ANSWER,
      goal: "eo",
      mask: "eo-edges",
    },
  ],
};

// ── F2L 마무리(petrus-path.ts nextPetrusF2l) ─────────────────────────────
// 시연·해 보기의 수는 규칙이 낸 수다(petrus-f2l.test.ts). 노란 면 위·초록 앞 그대로 쥔다.

/** petrus-path.ts F2L 마무리 규칙이 그 상태에서 내는 수(걸음마다) */
export function petrusF2lSteps(start: string): string[] {
  return runPetrusF2l(play3(solvedCube(3), start)).steps.map(
    stepMovesPetrusF2l,
  );
}
const petrusF2lMoves = (start: string) => petrusF2lSteps(start).join(" ");
const pairAlgOf = (white: PairWhite, edge: PairEdge) =>
  ZZ_PAIR_CASES.find((c) => c.white === white && c.edge === edge)
    ?.alg as string;

/** 시연: 엣지 방향 해 보기(나쁜 엣지 넷)를 끝낸 큐브 */
export const PT_F2L_DEMO_START = `${PETRUS_EO_FOUR} ${PETRUS_EO_FOUR_ANSWER}`;
export const PT_F2L_DEMO = petrusF2lSteps(PT_F2L_DEMO_START);
/** 해 보기: 엣지 방향 해 보기(나쁜 엣지 둘)를 끝낸 큐브 */
export const PT_F2L_TRY_START = `${PETRUS_EO_TWO} ${PETRUS_EO_TWO_ANSWER}`;
export const PT_F2L_TRY = petrusF2lMoves(PT_F2L_TRY_START);
/** 바닥 엣지 블럭 위-뒤(흰색 위) */
export const PT_BASE_TOP = petrusSetup("U R2");
/** 바닥 엣지 블럭 앞-오른쪽(맞춘 큐브에서 R 한 번) */
export const PT_BASE_MIDDLE = `${PETRUS_HOLD} R`;
/** 만들기 시연: 흰색 앞·엣지 블럭 위-뒤 */
export const PT_MAKE_DEMO = pairAlgOf("fb", "far");
/** 만들기 해 보기 둘과 위-앞 떼기 해 보기 */
export const PT_MAKE_UP_ACROSS = pairAlgOf("up", "across");
export const PT_MAKE_SIDE_SIDE = pairAlgOf("side", "side");
export const PT_NEAR_SETUP = petrusSetup(pairAlgOf("fb", "near"));
export const PT_NEAR = petrusF2lMoves(PT_NEAR_SETUP);
/** 앞-오른쪽 자리에 코너 블럭이 돌아간 채 박힘 */
export const PT_STUCK_SETUP = petrusSetup("R U R' U' R U R'");
export const PT_STUCK = petrusF2lMoves(PT_STUCK_SETUP);
/** 뒤-오른쪽 자리: ①·② 거꾸로 */
export const PT_BACK_ONE = mirrorPairAlg(PETRUS_BASIC.one, "BR");
export const PT_BACK_TWO = mirrorPairAlg(PETRUS_BASIC.two, "BR");

const ptMask = "petrus-f2l" as const;

const petrusF2l: Lesson = {
  id: "petrus-f2l-finish",
  size: 3,
  title: "F2L 마무리",
  summary:
    "R과 U만으로 오른쪽 조각 다섯을 채워요. 기본 넣기 둘과 그 모양을 만드는 법.",
  steps: [
    {
      kind: "quiz",
      body: "엣지 방향을 다 고쳤어요. 이제 R과 U만 돌려 오른쪽에 남은 조각 다섯을 채우면 F2L(아래 두 층)이 끝나요. 조각 다섯은 바닥 엣지 블럭(흰-주황) 하나와 짝 둘이에요. 짝은 한곳에 함께 들어가는 코너 블럭 하나와 엣지 블럭 하나예요. 짝이 들어갈 곳은 앞-오른쪽과 뒤-오른쪽 둘이고, 이 둘을 「넣을 자리」라고 불러요. 차례는 바닥 엣지 블럭 → 앞-오른쪽 짝 → 뒤-오른쪽 짝이고, 큐브는 노란 면 위·초록 앞 그대로 쥐어요. 그림은 이 단계에서 나오는 모양 열여섯이에요(바닥 엣지 블럭 둘, 짝 조각이 박힌 것 둘, 위 층의 짝 열둘). 뒤에서 하나씩 배워요.",
      setup: { alg: PT_F2L_DEMO_START },
      mask: ptMask,
      sheet: "beginner-pt-look",
      quiz: {
        question: "F2L 마무리에서 돌리는 면은?",
        choices: ["R과 U만", "F도 자주", "L과 D도"],
        answer: 0,
        why: "F를 한 번 돌리면 고쳐 둔 엣지 방향이 깨지고, L·D·B는 왼쪽 2×2×3 블록을 옮겨요. R과 U는 둘 다 건드리지 않아요.",
      },
    },
    {
      kind: "find",
      body: "먼저 넣을 바닥 엣지 블럭(흰-주황)을 찾아 눌러 보세요.",
      setup: { alg: PT_F2L_DEMO_START },
      mask: ptMask,
      find: { piece: "edge", colors: ["U", "L"] },
    },
    {
      kind: "quiz",
      body: "바닥 엣지 블럭(흰-주황)은 아래-오른쪽에 넣어요. 이미 아래-오른쪽에 바르게 있으면 건너뛰어요. 엣지 방향이 맞았으니 이 블럭이 위 층에 있으면 흰색이 늘 위를 봐요. 그래서 윗면을 돌려(U·U'·U2 가운데 위-오른쪽으로 가는 하나, 이미 위-오른쪽이면 돌리지 않음) 위-오른쪽에 두고 R2 한 번이면 들어가요. 가운데 층에 있으면 앞-오른쪽은 R, 뒤-오른쪽은 R'로 위-오른쪽에 올라와요. 그다음은 위 층일 때와 같아요. 아래-오른쪽에 뒤집힌 채 있는 일은 없어요(엣지 방향이 맞았으니까요).",
      setup: { alg: PT_BASE_TOP },
      mask: ptMask,
      sheet: "beginner-pt-base",
      quiz: {
        question: "바닥 엣지 블럭이 위-뒤에 있어요. 어떻게 할까요?",
        choices: [
          "U로 위-오른쪽에 두고 R2",
          "U'로 위-오른쪽에 두고 R2",
          "그대로 R2",
        ],
        answer: 0,
        why: "U는 위-뒤 엣지 블럭을 위-오른쪽으로 옮겨요(U'는 위-왼쪽으로). 그다음 R2로 아래-오른쪽에 내려요. 그대로 R2를 치면 위-오른쪽에 있던 다른 조각이 내려가요.",
      },
    },
    {
      kind: "try",
      body: "바닥 엣지 블럭이 앞-오른쪽(가운데 층)에 있어요. R로 올리면 위-오른쪽에 오니 윗면은 돌리지 않고 R2로 내려요. R과 R2를 이으면 R' 한 번이에요. 넣어 보세요.",
      setup: { alg: PT_BASE_MIDDLE },
      alg: petrusF2lMoves(PT_BASE_MIDDLE),
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "turn",
      body: "이제 짝을 넣어요. 짝이 이미 넣을 자리에 바르게 들어 있으면 건너뛰어요. 짝 조각 가운데 하나라도 넣을 자리에 박혀 있으면 먼저 꺼내요(꺼내는 법은 뒤에 나와요). 둘 다 위 층에 있으면 윗면을 돌려 코너 블럭을 넣을 자리 바로 위(앞-오른쪽 위)에 두고 봐요. 코너 블럭의 흰색이 앞을 보고 엣지 블럭이 위-오른쪽에 있으면, 둘이 자리에 들어갈 때와 같은 모양으로 붙어 있어요. 맞닿은 스티커의 색이 이어지는 것이 그 표시예요. 이 모양을 「붙은 짝」이라고 해요. 기본 넣기 ① U R U' R'로 넣어요. 쳐 보세요.",
      setup: { alg: petrusSetup(PETRUS_BASIC.one) },
      alg: PETRUS_BASIC.one,
      mask: ptMask,
      chunks: [
        {
          moves: "U",
          says: "짝을 비켜 놓아요. 코너 블럭은 앞-왼쪽 위, 엣지 블럭은 위-앞으로 가요.",
        },
        { moves: "R", says: "넣을 자리를 위로 올려요." },
        {
          moves: "U'",
          says: "짝을 넣을 자리 위로 되돌려요.",
        },
        { moves: "R'", says: "자리를 내리며 짝이 함께 들어가요." },
      ],
    },
    {
      kind: "turn",
      body: "기본 넣기 ②: 코너 블럭의 흰색이 오른쪽을 보고 엣지 블럭이 위-뒤에 있으면 R U R'로 넣어요. 둘이 떨어져 있지만 자리를 올리는 동안 붙어요. 쳐 보세요.",
      setup: { alg: petrusSetup(PETRUS_BASIC.two) },
      alg: PETRUS_BASIC.two,
      mask: ptMask,
      chunks: [
        {
          moves: "R",
          says: "자리를 올리면 코너 블럭이 뒤-오른쪽 위로 가며 위-뒤 엣지 블럭 옆에 붙어요.",
        },
        { moves: "U", says: "붙은 짝을 넣을 자리 위로 되돌려요." },
        { moves: "R'", says: "자리를 내리며 짝이 함께 들어가요." },
      ],
    },
    {
      kind: "quiz",
      body: "엣지 방향을 고쳐 두었으니 위 층의 짝 엣지 블럭은 늘 초록(뒤-오른쪽 짝은 파랑) 쪽이 위를 봐요. 그래서 짝 모양은 코너 블럭의 흰색이 보는 쪽(앞·오른쪽·위) 셋과 엣지 블럭 위치(위-앞·위-오른쪽·위-뒤·위-왼쪽) 넷, 모두 열둘이에요. ①·② 말고 나머지 열은 먼저 ①이나 ② 모양을 만들어요. 만들기 수(서너 수)를 친 뒤 그림에 적힌 U·U'·U2로 코너 블럭을 다시 넣을 자리 바로 위에 두면 ①이나 ② 모양이 돼요. 만들기 수는 R로 자리를 올렸다가 R'로 되돌리는 사이에 U로 조각을 옮기는 꼴이라, 이미 넣은 조각은 흐트러지지 않아요. 엣지 블럭이 위-앞에 있는 셋은 바로 만들 수 없어서 먼저 R U2 R'로 떼어요. 뗀 뒤 U'를 치면 그림에 적힌 다른 경우가 되니 그 경우대로 넣어요.",
      setup: { alg: petrusSetup(PT_MAKE_UP_ACROSS) },
      mask: ptMask,
      sheet: "beginner-pt-pair",
      quiz: {
        question:
          "코너 블럭의 흰색이 위를 보고 엣지 블럭이 위-왼쪽에 있어요. 어떻게 할까요?",
        choices: [
          "R U' R'로 만들고 U2를 친 뒤 ②",
          "그대로 ①",
          "R U2 R'로 떼기",
        ],
        answer: 0,
        why: "흰색이 위면 바로 넣을 수 없어요. R U' R'로 만들면 ② 모양이 되고, U2로 코너 블럭을 넣을 자리 위에 되돌려 R U R'로 넣어요. 떼기는 엣지 블럭이 위-앞일 때만 써요.",
      },
    },
    {
      kind: "demo",
      body: "만들기를 하나 봐요. 코너 블럭의 흰색이 앞을 보고 엣지 블럭이 위-뒤에 있어요. U' R U R'로 붙은 짝을 만들면 짝이 뒤-오른쪽 위에 생겨요. U로 넣을 자리 위에 되돌리면 ① 모양이니, 그 U와 ①의 첫 U를 이어 U2로 치고 ①의 나머지 R U' R'로 넣어요.",
      setup: { alg: petrusSetup(PT_MAKE_DEMO) },
      alg: PT_MAKE_DEMO,
      mask: ptMask,
      chunks: [
        {
          moves: "U' R U R'",
          says: "만들기: U'로 코너 블럭은 뒤-오른쪽 위, 엣지 블럭은 위-왼쪽으로 가요. R로 코너 블럭을 잠깐 내린 사이 U로 엣지 블럭을 위-뒤로 되돌려 두고, R'로 코너 블럭을 다시 올리면 둘이 붙어요.",
        },
        {
          moves: "U2 R U' R'",
          says: "U로 짝을 넣을 자리 위에 되돌리고 ①로 넣어요. 그 U와 ①의 첫 U가 이어져 U2예요.",
        },
      ],
    },
    {
      kind: "try",
      body: "코너 블럭의 흰색이 위를 보고 엣지 블럭이 위-왼쪽에 있어요(앞 문제의 모양). R U' R'로 만들고, U2로 코너 블럭을 넣을 자리 위에 되돌린 뒤 ②(R U R')로 넣어 보세요.",
      setup: { alg: petrusSetup(PT_MAKE_UP_ACROSS) },
      alg: PT_MAKE_UP_ACROSS,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "try",
      body: "코너 블럭의 흰색이 오른쪽을 보고 엣지 블럭이 위-오른쪽에 있어요. U' R U' R'로 만들고, U로 코너 블럭을 넣을 자리 위에 되돌린 뒤 ②(R U R')로 넣어 보세요.",
      setup: { alg: petrusSetup(PT_MAKE_SIDE_SIDE) },
      alg: PT_MAKE_SIDE_SIDE,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "try",
      body: "엣지 블럭이 위-앞에 있고 코너 블럭의 흰색은 앞을 봐요. 먼저 R U2 R'로 떼고 U'로 코너 블럭을 넣을 자리 위에 두면 흰색이 위, 엣지 블럭이 위-왼쪽인 경우가 돼요. 그다음 앞 해 보기처럼 R U' R'로 만들고 U2를 친 뒤 ②로 넣어 보세요.",
      setup: { alg: PT_NEAR_SETUP },
      alg: PT_NEAR,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "quiz",
      body: "짝 조각이 위 층이 아니라 넣을 자리에 박혀 있으면 먼저 위 층으로 꺼내요. 박힌 곳이 앞-오른쪽이면 R U R', 뒤-오른쪽이면 R' U' R로 꺼내요. 둘 다 박혀 있으면 코너 블럭부터 꺼내요. 한 조각이 제자리에 바르게 들어 있어도 다른 하나가 아직이면 그 넣을 자리를 꺼내 둘 다 위로 올려요. 꺼내는 수는 그 넣을 자리 바로 위의 코너 위치와 맞은편 엣지 위치(앞-오른쪽이면 앞-오른쪽 위와 위-뒤, 뒤-오른쪽이면 뒤-오른쪽 위와 위-앞)에 있던 조각을 아래로 내려요. 그래서 지금 넣는 짝의 다른 조각이 위 층의 그 두 곳에 있으면 먼저 U2로 비켜요.",
      setup: { alg: PT_STUCK_SETUP },
      mask: ptMask,
      sheet: "beginner-pt-out",
      quiz: {
        question:
          "앞-오른쪽에 짝 코너 블럭이 흰색을 오른쪽으로 돌린 채 박혀 있고, 짝 엣지 블럭은 위-오른쪽에 있어요. 먼저 무엇을 할까요?",
        choices: ["R U R'로 꺼내요", "R' U' R로 꺼내요", "그대로 ①"],
        answer: 0,
        why: "박힌 곳이 앞-오른쪽이니 R U R'예요. R' U' R은 뒤-오른쪽을 꺼내요. R U R'가 아래로 내리는 곳은 앞-오른쪽 위와 위-뒤라, 엣지 블럭이 위-오른쪽이면 비킬 필요가 없어요.",
      },
    },
    {
      kind: "try",
      body: "R U R'로 코너 블럭을 꺼낸 뒤 넣어 보세요(앞 문제의 큐브). 꺼내면 코너 블럭이 위 층에 올라와요. U'로 넣을 자리 위에 두면 흰색이 오른쪽, 엣지 블럭이 위-뒤라 ② 모양이니 R U R'로 넣어요. 다른 방향으로 돌아가 박혀 있었다면 꺼낸 뒤 그림 표에서 같은 모양을 찾아요.",
      setup: { alg: PT_STUCK_SETUP },
      alg: PT_STUCK,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "quiz",
      body: "앞-오른쪽 짝을 넣었으면 뒤-오른쪽 짝도 같은 법이에요. 윗면을 돌려 코너 블럭을 뒤-오른쪽 위에 두고, 그림의 「앞」과 「뒤」를 바꿔 읽어요(흰색 앞 ↔ 뒤, 엣지 블럭 위-앞 ↔ 위-뒤). 흰색 오른쪽·위와 엣지 블럭 위-오른쪽·위-왼쪽은 그대로 읽어요. 수는 모두 반대 방향으로 쳐요(R ↔ R', U ↔ U', 2는 그대로). 그래서 ①은 U' R' U R, ②는 R' U' R, 떼기는 R' U2 R(뗀 뒤 U), 꺼내기는 R' U' R이에요.",
      setup: { alg: petrusSetup(PT_BACK_ONE) },
      mask: ptMask,
      quiz: {
        question:
          "코너 블럭이 뒤-오른쪽 위에서 흰색이 뒤를 보고, 엣지 블럭이 위-오른쪽에 있어요. 무엇으로 넣을까요?",
        choices: ["U' R' U R", "U R U' R'", "R' U' R"],
        answer: 0,
        why: "앞-오른쪽 자리의 「흰색 앞·엣지 블럭 위-오른쪽」(①)과 같은 모양을 뒤에서 본 것이에요. ① U R U' R'의 방향을 모두 바꿔 U' R' U R로 넣어요.",
      },
    },
    {
      kind: "try",
      body: "코너 블럭이 뒤-오른쪽 위에서 흰색이 오른쪽을 보고, 엣지 블럭이 위-앞에 있어요. 앞-오른쪽 자리의 ② 모양을 뒤에서 본 것이라, ②의 방향을 모두 바꾼 R' U' R로 넣어 보세요.",
      setup: { alg: petrusSetup(PT_BACK_TWO) },
      alg: PT_BACK_TWO,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "demo",
      body: "왼쪽 2×2×3 블록과 엣지 방향만 맞은 큐브에서 F2L을 끝까지 채워요. 바닥 엣지 블럭 → 앞-오른쪽 짝 → 뒤-오른쪽 짝 차례이고, 걸음마다 그림의 경우 그대로예요.",
      setup: { alg: PT_F2L_DEMO_START },
      alg: PT_F2L_DEMO.join(" "),
      mask: ptMask,
      chunks: [
        {
          moves: PT_F2L_DEMO[0] as string,
          says: "바닥 엣지 블럭이 위-오른쪽에서 흰색이 위라 R2로 내려요.",
        },
        {
          moves: PT_F2L_DEMO[1] as string,
          says: "앞-오른쪽 짝: 짝 엣지 블럭은 제자리에 들어 있지만 코너 블럭이 아직이라 R U R'로 꺼내요.",
        },
        {
          moves: PT_F2L_DEMO[2] as string,
          says: "흰색 앞·엣지 블럭 위-앞이라 R U2 R'로 떼요.",
        },
        {
          moves: PT_F2L_DEMO[3] as string,
          says: "U'로 코너 블럭을 자리 위에 두면 흰색 위·엣지 블럭 위-왼쪽이라, R U' R'로 만들고 U2 뒤 ②로 넣어요.",
        },
        {
          moves: PT_F2L_DEMO[4] as string,
          says: "뒤-오른쪽 짝: 짝 조각이 뒤-오른쪽 자리에 박혀 있어 R' U' R로 꺼내요.",
        },
        {
          moves: PT_F2L_DEMO[5] as string,
          says: "흰색 뒤·엣지 블럭 위-뒤(앞-오른쪽 자리의 위-앞)라 R' U2 R로 떼요.",
        },
        {
          moves: PT_F2L_DEMO[6] as string,
          says: "U로 코너 블럭을 자리 위에 두면 흰색 위·엣지 블럭 위-왼쪽이라, 앞-오른쪽 자리 수의 방향을 모두 바꿔 R' U R로 만들고 U2 뒤 R' U' R로 넣어요.",
        },
      ],
    },
    {
      kind: "try",
      body: "같은 차례로 F2L을 끝내 보세요. 왼쪽 2×2×3 블록과 엣지 방향만 맞은 다른 큐브이고, 바닥 엣지 블럭은 위-뒤에 있어요. 그것을 넣고 나면 앞-오른쪽 짝은 ② 모양, 그다음 뒤-오른쪽 짝은 뒤에서 본 ① 모양이에요.",
      setup: { alg: PT_F2L_TRY_START },
      alg: PT_F2L_TRY,
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "try",
      body: "왼쪽 2×2×3 블록과 엣지 방향만 맞은 큐브에서 F2L을 끝내 보세요. 「다른 상황」으로 몇 번이고 새로 섞을 수 있어요.",
      setup: { rule: "petrus-eo-solved" },
      goal: "petrus-f2l",
      mask: ptMask,
    },
    {
      kind: "quiz",
      body: "F2L을 다 채웠어요. 엣지 방향을 먼저 고쳐 두었으니 위 층 엣지 블럭 넷은 모두 노란색이 위를 봐요. 그래서 윗면에는 노란 십자 모양이 저절로 있어요. 다만 위 층 엣지 블럭 넷은 아직 제자리가 아닐 수 있어요. 자리는 마지막 층에서 맞춰요.",
      setup: {
        alg: `${PT_F2L_DEMO_START} ${PT_F2L_DEMO.join(" ")}`,
      },
      quiz: {
        question: "F2L 마무리가 끝나면 윗면 십자 모양은?",
        choices: ["저절로 있어요", "공식으로 만들어야 해요"],
        answer: 0,
        why: "엣지 방향을 F2L 앞에서 고쳤기 때문이에요. 그래서 마지막 층은 십자 모양을 만드는 걸음 없이, 위 층 코너 블럭 넷의 방향을 맞추는 「노란 면」 걸음부터 시작해요.",
      },
    },
  ],
};

export const PETRUS: Course = {
  id: "petrus",
  size: 3,
  title: "페트루스",
  summary: "작은 블록을 키우고, 엣지 방향을 고친 뒤 R·U만으로 F2L.",
  lessons: [petrus, petrusF2l],
};
