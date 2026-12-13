// 3×3 처음 맞추기 단계마다 나올 수 있는 모든 경우(docs/47 16-32, docs/standing-rules.md 1절 「각 단계는 모든 경우를
// 가르친다」). 단계 첫머리 쪽이 이 그림을 늘어놓고, 경우마다 「이 모양이면 → 이렇게」를 한 줄로 닫는다. 그림은 흰 십자·
// 첫 층·둘째 층이 비스듬한 큐브(위·앞·오른쪽), 마지막 층이 윗면 평면도다(전개도 아님). 경우마다 그 상황을 만드는 수와
// 경우별 정해진 길(beginner-path.ts)의 경우 이름을 두어, 시험(beginner-cases.test.ts)이 그림이 정말 그 경우인지 본다.
import { solvedCube } from "@game/cube-engine";
import { obj, ro } from "@/lib/josa";

import { type PathStageId, play, TWIST } from "./beginner-path";
import {
  type CornersFirstStageId,
  cfGrip,
  KEYHOLE_BACK,
  KEYHOLE_FRONT,
  LAST_SLOT,
  MID_CROSS,
  MID_CYCLE,
  MID_CYCLE_BACK,
  MID_FLIP,
  MID_SWAP,
} from "./corners-first-path";
import {
  LAST_DOWN_SIDE,
  LAST_MIDDLE,
  LAST_MIDDLE_FLIPPED,
  LAST_TOP,
  LAST_TOP_SIDE,
} from "./cross-down";
import {
  F2L_TEACH_GROUPS,
  type F2lGroupKey,
  f2lAction,
  f2lCaption,
  f2lStart,
  f2lTeach,
} from "./f2l-teach";
import {
  CORNER_CYCLE,
  CORNER_CYCLE_BACK,
  CORNERS_NONE,
  CROSS_DOWN_MOVE,
  CROSS_FLIP,
  CROSS_FLIPPED,
  CROSS_MIDDLE,
  CROSS_TOP_WRONG,
  DOT_TO_CROSS,
  EDGE_OPPOSITE,
  EDGE_SWAP,
  EO,
  FLIPPED_SLOT_EDGE,
  FROM_RIGHT,
  RIGHT,
  reps,
  STUCK_CORNER_SETUP,
  STUCK_EDGE_ONLY,
  TWIST_BACK,
  TWIST_TWO_BACK,
  TWIST_TWO_FRONT,
  YELLOW_CROSS_BACK,
} from "./lessons-333";
import {
  CORNER_DOWN_SOLVE,
  CORNER_FRONT_SOLVE,
  CORNER_SLOT_SOLVE,
  CROSS_MID_SOLVE,
  CROSS_TOP_SOLVE,
  EO_DOT,
  EO_LINE,
  EP_ADJACENT,
  EP_OPPOSITE,
  PLACE_NONE,
  SECOND_STUCK,
  TW_A,
  TW_B,
  TW_BAR,
  TW_C,
  TW_CROSS,
  TW_D,
} from "./lessons-twist-first";
import { setupFor } from "./notation";
import {
  CORNER_CYCLE as OA_CORNER_CYCLE,
  EDGE_CYCLE as OA_EDGE_CYCLE,
  EDGE_FLIP as OA_EDGE_FLIP,
  SECOND_LEFT as OA_SECOND_LEFT,
  SECOND_RIGHT as OA_SECOND_RIGHT,
  TWIST as OA_TWIST,
  type OneAlgStageId,
  reps as oaReps,
  oneAlgGrip,
} from "./one-alg-path";
import {
  blockAlgOf,
  blockCaseId,
  blockCaseSetup,
  blockCaseShape,
  blockWay,
  nextBlockPair,
  nextPetrusF2l,
  PETRUS_BLOCK_CASES,
  PETRUS_PAIR_WAYS,
  type PetrusBlockCase,
  type PetrusBlockSheetId,
  type PetrusBlockSlot,
  type PetrusF2lSheetId,
  petrusAdjust,
  petrusBlockStage,
  petrusF2lStage,
} from "./petrus-path";
import {
  CORNER_A,
  CORNER_B,
  CORNER_IN,
  CORNER_TURN,
  CROSS_FRONT,
  EDGE_FLIP,
  gripPieces,
  SECOND_A,
  SECOND_B,
  type TwistFirstStageId,
} from "./twist-first-path";
import type { AlgSet, LessonStep, MaskName, SheetName } from "./types";
import { ZZ_PAIR_CASES } from "./zz-path";

export interface BeginnerCase {
  /** 경우별 정해진 길의 경우 이름(`PathCase.id`). 끝난 모양은 "done" */
  id: string;
  /** 맞춘 큐브(흰 면 위)에서 이 상황을 만드는 수 */
  alg: string;
  /** 모양 */
  caption: string;
  /** 이 모양이면 무엇을 하는지 */
  action: string;
  /** 헤드라이트(위 층 코너 블럭 둘의 스티커가 같은 색으로 나란한 옆면)를 강조할 쪽(윗면 평면도, 코너 위치) */
  headlights?: "L" | "R";
}

/** 그림이 보이는 단계: 3×3 처음 맞추기(beginner-path.ts) 또는 코너 방향 먼저 마지막 층(twist-first-path.ts) */
export type CaseSheetStage =
  | { path: "beginner"; id: PathStageId }
  | { path: "twist-first"; id: TwistFirstStageId }
  | { path: "one-alg"; id: OneAlgStageId }
  | { path: "petrus"; id: PetrusF2lSheetId }
  | { path: "petrus-block"; id: PetrusBlockSheetId }
  | { path: "corners-first"; id: CornersFirstStageId }
  | { path: "cross-down"; id: "cross" }
  | { path: "f2l"; id: F2lGroupKey | "all" };

export interface BeginnerCaseSheet {
  stage: CaseSheetStage;
  /** 그림 꼴: 마지막 층 묶음이면 윗면 평면도, 아니면 비스듬한 큐브(`AlgPicture`) */
  set: AlgSet;
  mask?: MaskName;
  title: string;
  /** 그림마다 앞 표시(▲ 앞)를 단다(쥘 모습대로 그린 그림) */
  front?: boolean;
  cases: BeginnerCase[];
}

const flip = (solution: string) => setupFor(solution, "z2");

// 코너 돌리기 한 번마다 한 칸씩 옮겨 가는 차례(다 맞음까지 남은 횟수 = 칠 횟수, 거꾸로는 하나 거슬러 간다)
const CORNERS: BeginnerCaseSheet = {
  stage: { path: "beginner", id: "corners" },
  set: "f2l",
  mask: "first-layer",
  title: "흰 코너 블럭의 여섯 경우",
  cases: [
    {
      id: "bottom-front",
      alg: setupFor(TWIST_BACK),
      caption: "자리 밑, 흰색이 앞",
      action: "다섯 번이 남아서 거꾸로 한 번 쳐요.",
    },
    {
      id: "slot-front",
      alg: setupFor(reps(TWIST_BACK, 2)),
      caption: "제자리, 흰색이 앞",
      action: "네 번이 남아서 거꾸로 두 번 쳐요.",
    },
    {
      id: "bottom-down",
      alg: setupFor(reps(TWIST, 3)),
      caption: "자리 밑, 흰색이 아래",
      action: "세 번 쳐요.",
    },
    {
      id: "slot-right",
      alg: setupFor(reps(TWIST, 2)),
      caption: "제자리, 흰색이 오른쪽",
      action: "두 번 쳐요.",
    },
    {
      id: "bottom-right",
      alg: setupFor(TWIST),
      caption: "자리 밑, 흰색이 오른쪽",
      action: "한 번 쳐요.",
    },
    {
      id: "stuck",
      alg: STUCK_CORNER_SETUP,
      caption: "다른 자리에 들어감",
      action: "한 번 쳐서 아래 층으로 빼요.",
    },
  ],
};

// 아래 십자의 마지막 흰 엣지 블럭(「3×3 십자와 F2L」 강의, cross-down.ts). 다른 흰 엣지 블럭 셋이 제자리라 아랫면은
// 잠깐 돌렸다 되돌리기만 하고, 아래 층에 다른 자리가 남지 않아 흰-초록은 제자리 아니면 위·가운데 층에 있다. 칸마다 셋이
// 제자리인지와, 풀이가 십자 최적 풀이기의 가장 짧은 수인지는 cross-down.test.ts가 본다
const CROSS_DOWN: BeginnerCaseSheet = {
  stage: { path: "cross-down", id: "cross" },
  set: "f2l",
  mask: "cross",
  title: "흰-초록 엣지 블럭의 여섯 모양(흰 면 아래, 초록 면 앞)",
  cases: [
    {
      id: "done",
      alg: "z2",
      caption: "제자리, 흰색이 아래",
      action: "그대로 둬요.",
    },
    {
      id: "top",
      alg: flip(LAST_TOP),
      caption: "위 층, 흰색이 위",
      action: "윗면을 돌려(U·U'·U2) 앞면 위에 옮기고 F2로 내려요.",
    },
    {
      id: "top-side",
      alg: flip(LAST_TOP_SIDE),
      caption: "위 층, 흰색이 옆",
      action:
        "위-오른쪽에 두고 R'로 가운데 층에 내린 뒤 F, 그다음 R로 되돌려요.",
    },
    {
      id: "middle",
      alg: flip(LAST_MIDDLE),
      caption: "가운데 층, 초록이 앞면",
      action: "흰색이 아래로 가는 쪽으로 앞면을 한 번 돌려 내려요.",
    },
    {
      id: "middle",
      alg: flip(LAST_MIDDLE_FLIPPED),
      caption: "가운데 층, 초록이 다른 옆면",
      action:
        "아랫면을 돌려(D·D'·D2) 빈 제자리를 초록이 붙은 옆면 아래에 두고, 그 옆면을 돌려 내린 뒤 아랫면을 되돌려요.",
    },
    {
      id: "down-side",
      alg: flip(LAST_DOWN_SIDE),
      caption: "제자리, 흰색이 앞(뒤집힘)",
      action:
        "앞면을 한 번 돌려 가운데 층에 올린 뒤, 「가운데 층, 초록이 다른 옆면」처럼 해요.",
    },
  ],
};

// 흰 엣지 블럭이 있을 수 있는 모양(2026-11-26 사용자 차례, docs/47 16-34). 아래 층은 바로 올리고(기본 모양 둘),
// 가운데 층·위 층은 아래 층으로 내린다. 위 층은 흰색이 위든 옆이든 같은 수라 그림 둘에 경우 이름 하나다.
// 제자리에 바르게 든 것(그대로 둠)까지 여섯이면 흰 엣지 블럭 하나가 있을 수 있는 모든 모양이다
const CROSS: BeginnerCaseSheet = {
  stage: { path: "beginner", id: "cross" },
  set: "f2l",
  mask: "cross",
  title: "흰 엣지 블럭의 여섯 모양",
  cases: [
    {
      id: "done",
      alg: "",
      caption: "위 층, 흰색이 위이고 제자리",
      action: "그대로 둬요.",
    },
    {
      id: "down",
      alg: CROSS_DOWN_MOVE.setup,
      caption: "아래 층, 흰색이 아래",
      action: "짝 색 센터를 앞으로 쥐고 아래-앞으로 데려와 F2로 올려요.",
    },
    {
      id: "down-side",
      alg: CROSS_FLIP.setup,
      caption: "아래 층, 흰색이 옆",
      action:
        "짝 색 센터를 앞으로 쥐고 아래-오른쪽으로 데려와 R F' R'로 올려요.",
    },
    {
      id: "middle",
      alg: CROSS_MIDDLE.setup,
      caption: "가운데 층",
      action: "앞-오른쪽에 오게 쥐고 R' D' R로 아래 층에 내려요.",
    },
    {
      id: "top",
      alg: CROSS_TOP_WRONG.setup,
      caption: "위 층, 흰색이 위인데 다른 자리",
      action: "위-앞에 오게 쥐고 F2로 아래 층에 내려요.",
    },
    {
      id: "top",
      alg: CROSS_FLIPPED.setup,
      caption: "위 층, 흰색이 옆",
      action: "위-앞에 오게 쥐고 F2로 아래 층에 내려요.",
    },
  ],
};

// 공식 하나로 맞추기(docs/56, lessons-one-alg.ts). 상황 수는 강 파일과 같은 풀이의 거꾸로다(강 파일을 부르면 서로 부르게
// 되어 여기 따로 둔다, 시험이 규칙으로 본다)
const OT = (k: number) => oaReps(OA_TWIST, k);
const OA_CORNERS: BeginnerCaseSheet = {
  stage: { path: "one-alg", id: "corners" },
  set: "f2l",
  mask: "first-layer",
  title: "흰 코너 블럭의 여섯 경우(넣을 자리를 앞-오른쪽 아래로 쥐고 봐요)",
  cases: [
    {
      id: "up-right",
      alg: flip(OT(1)),
      caption: "위 층, 흰색이 오른쪽",
      action: "트위스트를 한 번 쳐요.",
    },
    {
      id: "up-top",
      alg: flip(OT(3)),
      caption: "위 층, 흰색이 위",
      action: "트위스트를 세 번 쳐요.",
    },
    {
      id: "up-front",
      alg: flip(OT(5)),
      caption: "위 층, 흰색이 앞",
      action: "트위스트를 다섯 번 쳐요.",
    },
    {
      id: "slot-right",
      alg: flip(OT(2)),
      caption: "제자리, 흰색이 오른쪽",
      action: "트위스트를 두 번 쳐요.",
    },
    {
      id: "slot-front",
      alg: flip(OT(4)),
      caption: "제자리, 흰색이 앞",
      action: "트위스트를 네 번 쳐요.",
    },
    {
      id: "stuck",
      alg: flip(`${OT(1)} y2 U2 ${OT(1)} y2 U2 ${OT(1)}`),
      caption: "아래 층 다른 자리에 잘못 들어감",
      action: "그 블럭을 앞-오른쪽 아래에 두고 한 번 쳐서 위 층으로 꺼내요.",
    },
  ],
};

const OA_SHEETS = {
  // 첫머리에서 훑을 때는 횟수를 배우기 전이라 모양만
  "beginner-oa-corners-look": {
    ...OA_CORNERS,
    cases: OA_CORNERS.cases.map((c) => ({ ...c, action: "" })),
  },
  "beginner-oa-corners": OA_CORNERS,
  "beginner-oa-second": {
    stage: { path: "one-alg", id: "second" },
    set: "f2l",
    mask: "f2l",
    title: "넣을 엣지 블럭의 세 경우(위 층은 옆 색 센터 위에 두고 봐요)",
    cases: [
      {
        id: "front",
        alg: flip(OA_SECOND_RIGHT),
        caption: "위 색이 오른쪽 센터 색",
        action: "옆 색 센터가 있는 면을 앞으로 쥐고 앞에서 넣기를 쳐요.",
      },
      {
        id: "left",
        alg: flip(OA_SECOND_LEFT),
        caption: "위 색이 왼쪽 센터 색",
        action:
          "옆 색 센터가 있는 면을 오른쪽으로 쥐고 오른쪽에서 넣기를 쳐요.",
      },
      {
        id: "stuck",
        alg: flip(`${OA_SECOND_RIGHT} U2 ${OA_SECOND_RIGHT}`),
        caption: "가운데 층에 잘못 들어가 있음",
        action:
          "그 자리를 앞-오른쪽으로 돌려 쥐고 앞에서 넣기를 쳐서 위 층으로 빼요.",
      },
    ],
  },
  "beginner-oa-eo": {
    stage: { path: "one-alg", id: "eo" },
    set: "2look-oll",
    mask: "ll-cross",
    title: "윗면 모양 넷",
    cases: [
      {
        id: "line",
        alg: flip(OA_EDGE_FLIP),
        caption: "일자",
        action: "가로로 눕혀 두고 한 번 치면 십자예요.",
      },
      {
        id: "ell",
        alg: flip(`${OA_EDGE_FLIP} ${OA_EDGE_FLIP}`),
        caption: "ㄱ자",
        action: "노란 스티커 둘을 뒤와 왼쪽에 두고 한 번 치면 가로 일자예요.",
      },
      {
        id: "dot",
        alg: flip(`${OA_EDGE_FLIP} U2 ${OA_EDGE_FLIP} ${OA_EDGE_FLIP}`),
        caption: "점",
        action: "그대로 한 번 치면 ㄱ자예요.",
      },
      { id: "done", alg: "z2", caption: "십자", action: "끝이에요." },
    ],
  },
  "beginner-oa-ep": {
    stage: { path: "one-alg", id: "ep" },
    set: "2look-pll",
    mask: "ll-edges",
    title: "윗면을 돌려 가며 제자리 엣지 블럭을 센 경우",
    cases: [
      {
        id: "align",
        alg: flip("U"),
        caption: "윗면을 돌리면 넷 다 맞음",
        action: "윗면만 돌리면 끝이에요.",
      },
      {
        id: "one-back",
        alg: flip(OA_EDGE_CYCLE),
        caption: "하나만 맞음, 오른쪽 블럭이 갈 곳이 뒤",
        action: "맞은 블럭을 앞에 두고 한 번 쳐요.",
      },
      {
        id: "one-left",
        alg: flip(`${OA_EDGE_CYCLE} ${OA_EDGE_CYCLE}`),
        caption: "하나만 맞음, 오른쪽 블럭이 갈 곳이 왼쪽",
        action: "맞은 블럭을 앞에 두고 두 번 쳐요.",
      },
      {
        id: "pairs",
        alg: flip(`U ${OA_EDGE_CYCLE} y2 ${OA_EDGE_CYCLE} ${OA_EDGE_CYCLE}`),
        caption: "어느 방향이든 하나만 맞지는 않음",
        action: "하나도 안 맞게 윗면을 돌리고 한 번 치면 하나만 맞아요.",
      },
    ],
  },
  "beginner-oa-twist": {
    stage: { path: "one-alg", id: "twist" },
    set: "f2l",
    mask: "ll-twist",
    title: "노란 면을 아래로 두고 앞-오른쪽 아래 코너 블럭으로 보는 경우",
    cases: [
      {
        id: "right",
        alg: setupFor(`${OT(2)} D ${OT(4)}`),
        caption: "노란색이 오른쪽",
        action: "트위스트를 두 번 쳐요.",
      },
      {
        id: "front",
        alg: setupFor(`${OT(4)} D ${OT(2)}`),
        caption: "노란색이 앞",
        action: "트위스트를 네 번 쳐요.",
      },
      {
        id: "right",
        alg: `${setupFor(`${OT(2)} D ${OT(4)}`)} D'`,
        caption: "노란색이 아래인데 다른 코너 블럭이 돌아가 있음",
        action: "아랫면만 돌려 돌아간 블럭을 앞-오른쪽 아래로 데려와요.",
      },
      {
        id: "done",
        alg: "",
        caption: "노란색이 모두 아래",
        action: "끝이에요.",
      },
    ],
  },
  "beginner-oa-place": {
    stage: { path: "one-alg", id: "place" },
    set: "2look-pll",
    title: "제자리 코너 블럭으로 가르는 경우",
    cases: [
      {
        id: "align",
        alg: `${flip(OA_CORNER_CYCLE)} U`,
        caption: "윗면이 돌아가 있음",
        action: "윗면을 돌려 위 엣지 블럭 넷을 제자리로 맞춰요.",
      },
      {
        id: "one-back",
        alg: flip(OA_CORNER_CYCLE),
        caption: "하나, 앞-왼쪽 위 블럭이 갈 곳이 뒤-오른쪽 위",
        action: "제자리 블럭을 앞-오른쪽 위에 두고 한 번 쳐요.",
      },
      {
        id: "one-left",
        alg: flip(`${OA_CORNER_CYCLE} ${OA_CORNER_CYCLE}`),
        caption: "하나, 앞-왼쪽 위 블럭이 갈 곳이 뒤-왼쪽 위",
        action: "제자리 블럭을 앞-오른쪽 위에 두고 두 번 쳐요.",
      },
      {
        id: "none",
        alg: flip(`${OA_CORNER_CYCLE} y ${OA_CORNER_CYCLE}`),
        caption: "하나도 없음",
        action: "그대로 한 번 치면 제자리가 하나 생겨요.",
      },
      { id: "done", alg: "z2", caption: "넷 다 제자리", action: "끝이에요." },
    ],
  },
} satisfies Record<`beginner-oa-${string}`, BeginnerCaseSheet>;

// 페트루스 F2L 마무리(petrus-path.ts nextPetrusF2l). 노란 면 위·초록 앞(z2)으로 쥔 그림이다(블록은 흰 쪽에 쌓는다,
// docs/47 16-47). 짝 그림은 코너 블럭을 넣을 자리 바로 위(앞-오른쪽 위)에 둔 모습이다.
// ①은 「일」, ②는 「이」로 읽어 뒤 조사는 늘 「로」라 조사까지 붙여 둔다
const PT_BASIC_WITH_RO = { one: "①로", two: "②로" } as const;
/** 짝 경우마다 할 일: 기본 모양이면 넣기, 아니면 만들기 → U → 기본 넣기, 위-앞 엣지 블럭은 떼기 */
const ptPairAction = (w: (typeof PETRUS_PAIR_WAYS)[number]): string => {
  if (!w.make) return `그대로 ${PT_BASIC_WITH_RO[w.basic ?? "one"]} 넣어요.`;
  if (!w.basic) return `${ro(w.make)} 떼면 다른 경우가 돼요.`;
  const adjust = petrusAdjust(w);
  return `${ro(w.make)} 만들고${adjust ? ` ${obj(adjust)} 친 뒤` : ""} ${PT_BASIC_WITH_RO[w.basic]} 넣어요.`;
};
const ptShape = (id: string) =>
  petrusF2lStage("all").cases.find((c) => c.id === id)?.shape as string;
const PT_BASE_CASES: BeginnerCase[] = [
  {
    id: "base-top",
    alg: flip("U R2"),
    caption: ptShape("base-top"),
    action: "윗면을 돌려 위-오른쪽에 두고 R2.",
  },
  {
    id: "base-middle",
    // 맞춘 큐브에서 R 한 번: 바닥 엣지 블럭이 앞-오른쪽에 올라온다
    alg: "z2 R",
    caption: ptShape("base-middle"),
    action:
      "앞-오른쪽이면 R, 뒤-오른쪽이면 R'로 위 층에 올리고 위 층일 때처럼.",
  },
];
const PT_OUT_CASES: BeginnerCase[] = [
  {
    id: "pair-out-own",
    alg: flip("R U R' U' R U R'"),
    caption: ptShape("pair-out-own"),
    action: "앞-오른쪽이면 R U R', 뒤-오른쪽이면 R' U' R로 꺼내요.",
  },
  {
    id: "pair-out-other",
    // 앞-오른쪽 짝을 꺼내 뒤-오른쪽 자리에 밀어 넣은 모습(규칙은 R' U' R로 꺼낸다, beginner-cases.test.ts)
    alg: "z2 R U R2 U' R U",
    caption: ptShape("pair-out-other"),
    action: "박힌 넣을 자리의 꺼내는 수로 꺼내요(뒤-오른쪽이면 R' U' R).",
  },
];
const PT_PAIR_CASES: BeginnerCase[] = PETRUS_PAIR_WAYS.map((w) => {
  // 상황은 ZZ 짝 표 공식(같은 자리·같은 수)을 거꾸로 친 것
  const zz = ZZ_PAIR_CASES.find((c) => c.white === w.white && c.edge === w.edge)
    ?.alg as string;
  let action = ptPairAction(w);
  if (!w.basic) {
    // 위-앞 엣지 블럭: 뗀 뒤 규칙이 고르는 쥐기와 경우까지 적는다
    const next = nextPetrusF2l(play(play(solvedCube(3), flip(zz)), w.make));
    action = `${ro(w.make)} 떼고 ${obj(next?.hold ?? "")} 치면 「${ptShape(next?.caseId ?? "")}」 모양이 돼요.`;
  }
  return {
    id: `pair-${w.white}-${w.edge}`,
    alg: flip(zz),
    caption: ptShape(`pair-${w.white}-${w.edge}`),
    action,
  };
});
const PT_SHEETS = {
  "beginner-pt-look": {
    stage: { path: "petrus", id: "all" },
    set: "f2l",
    mask: "petrus-f2l",
    title: "F2L 마무리에서 나오는 모양 열여섯",
    cases: [...PT_BASE_CASES, ...PT_OUT_CASES, ...PT_PAIR_CASES].map((c) => ({
      ...c,
      action: "",
    })),
  },
  "beginner-pt-base": {
    stage: { path: "petrus", id: "base" },
    set: "f2l",
    mask: "petrus-f2l",
    title: "바닥 엣지 블럭(흰-주황)의 두 경우",
    cases: PT_BASE_CASES,
  },
  "beginner-pt-pair": {
    stage: { path: "petrus", id: "pair" },
    set: "f2l",
    mask: "petrus-f2l",
    title: "코너 블럭을 넣을 자리 바로 위에 둔 짝 열둘",
    cases: PT_PAIR_CASES,
  },
  "beginner-pt-out": {
    stage: { path: "petrus", id: "out" },
    set: "f2l",
    mask: "petrus-f2l",
    title: "짝 조각이 자리에 박힌 두 경우",
    cases: PT_OUT_CASES,
  },
} satisfies Record<`beginner-pt-${string}`, BeginnerCaseSheet>;

// 페트루스 블록 짝 넣기(petrus-path.ts nextBlockPair, docs/47 16-48). 2×2×2 ③ 뒤-왼쪽 자리와 2×2×3 ② 앞-왼쪽 자리.
// 짝 그림은 코너 블럭을 넣을 자리 바로 위에 둔 모습이다. 기본 넣기는 왼쪽 면(L) ①·②와 그 자리 앞뒤 면 ③·④.
// ①(일)·②(이)·④(사)는 「로」, ③(삼)은 「으로」
const BLOCK_BASIC_WITH_RO = {
  fb: { one: "①로", two: "②로" },
  red: { one: "③으로", two: "④로" },
} as const;
const blockPairAction = (c: PetrusBlockCase, slot: PetrusBlockSlot): string => {
  const w = blockWay(c);
  const to = (alg: string) => blockAlgOf(alg, slot, c.fbUp);
  const basic = BLOCK_BASIC_WITH_RO[c.fbUp ? "fb" : "red"];
  if (!w.make) return `그대로 ${basic[w.basic ?? "one"]} 넣어요.`;
  if (!w.basic) {
    // 엣지 블럭이 코너 블럭에 잘못 붙은 셋: 뗀 뒤 규칙이 고르는 쥐기와 경우까지 적는다
    const split = to(w.make);
    const next = nextBlockPair(
      play(play(solvedCube(3), blockCaseSetup(c, slot)), split),
      slot,
    );
    const shape = petrusBlockStage(
      slot === "BL" ? "bl-pair" : "fl-pair",
    ).cases.find((x) => x.id === next?.caseId)?.shape;
    return `${ro(split)} 떼고 ${obj(next?.hold ?? "")} 치면 「${shape}」 모양이 돼요.`;
  }
  const adjust = petrusAdjust(w);
  return `${ro(to(w.make))} 만들고${adjust ? ` ${obj(to(adjust))} 친 뒤` : ""} ${basic[w.basic]} 넣어요.`;
};
const blockPairCases = (slot: PetrusBlockSlot): BeginnerCase[] =>
  PETRUS_BLOCK_CASES.map((c) => ({
    id: blockCaseId(c),
    alg: blockCaseSetup(c, slot),
    caption: blockCaseShape(c, slot),
    action: blockPairAction(c, slot),
  }));
const blockOutShape = (id: "bl-out" | "fl-out", caseId: string) =>
  petrusBlockStage(id).cases.find((c) => c.id === caseId)?.shape as string;
const PT_BLOCK_SHEETS = {
  "beginner-pt-bl-pair": {
    stage: { path: "petrus-block", id: "bl-pair" },
    set: "f2l",
    mask: "petrus-222",
    title: "코너 블럭을 뒤-왼쪽 위에 둔 짝 스물넷",
    cases: blockPairCases("BL"),
  },
  "beginner-pt-bl-out": {
    stage: { path: "petrus-block", id: "bl-out" },
    set: "f2l",
    mask: "petrus-222",
    title: "짝 조각이 위 층 밖에 있는 세 경우",
    cases: [
      {
        id: "out-own",
        // 뒤-왼쪽 자리에 코너 블럭이 돌아간 채 박힘(F2L 마무리 그림을 y2로 돌려 본 것)
        alg: "z2 L U L' U' L U L'",
        caption: blockOutShape("bl-out", "out-own"),
        action:
          "L U L'로 꺼내요. 위 층의 다른 짝 조각이 뒤-왼쪽 위나 위-앞에 있으면 먼저 U2로 비켜요.",
      },
      {
        id: "lift-r",
        // 꺼낸 짝의 코너 블럭을 R로 뒤-오른쪽 아래에 내린 모습
        alg: "z2 L U L' R",
        caption: blockOutShape("bl-out", "lift-r"),
        action:
          "R·R'·R2 가운데 그 조각을 위 층에 올리는 하나를 쳐요. 위 층의 다른 짝 조각이 위 층 오른쪽 세 자리(위-오른쪽과 그 양쪽 구석)에 있으면 먼저 U2로 비켜요.",
      },
      {
        id: "lift-f",
        // 꺼낸 짝의 코너 블럭을 F2로 앞-왼쪽 아래에 내린 모습
        alg: "z2 L U2 L' F2",
        caption: blockOutShape("bl-out", "lift-f"),
        action:
          "F·F'·F2 가운데 그 조각을 위 층에 올리는 하나를 쳐요. 위 층의 다른 짝 조각이 위 층 앞쪽 세 자리(위-앞과 그 양쪽 구석)에 있으면 먼저 U2로 비켜요.",
      },
    ],
  },
  "beginner-pt-fl-pair": {
    stage: { path: "petrus-block", id: "fl-pair" },
    set: "f2l",
    mask: "petrus-223",
    title: "코너 블럭을 앞-왼쪽 위에 둔 짝 스물넷",
    cases: blockPairCases("FL"),
  },
  "beginner-pt-fl-out": {
    stage: { path: "petrus-block", id: "fl-out" },
    set: "f2l",
    mask: "petrus-223",
    title: "짝 조각이 위 층 밖에 있는 두 경우",
    cases: [
      {
        id: "out-own",
        alg: "z2 L' U' L U L' U' L",
        caption: blockOutShape("fl-out", "out-own"),
        action:
          "L' U' L로 꺼내요. 위 층의 다른 짝 조각이 앞-왼쪽 위나 위-뒤에 있으면 먼저 U2로 비켜요.",
      },
      {
        id: "lift-r",
        alg: "z2 L' U2 L R",
        caption: blockOutShape("fl-out", "lift-r"),
        action:
          "R·R'·R2 가운데 그 조각을 위 층에 올리는 하나를 쳐요. 위 층의 다른 짝 조각이 위 층 오른쪽 세 자리에 있으면 먼저 U2로 비켜요.",
      },
    ],
  },
} satisfies Record<`beginner-pt-${string}`, BeginnerCaseSheet>;

// 코너 먼저(corners-first-path.ts, docs/47 16-59). 첫 층 코너는 처음 맞추기와 같은 여섯 경우를 코너 블럭과 센터만
// 보이게 그린다. 엣지 그림은 쥘 모습대로(빈자리를 위-왼쪽·위-오른쪽에, 가운데 층을 돌린 뒤) 그린다
const cfUp = (solution: string) => setupFor(solution);
const cfFlip = (solution: string) => setupFor(solution, "z2");
const cfSide = (solution: string) => setupFor(solution, "z'");
const CF_T = (k: number) => reps(TWIST, k);
const CF_TB = (k: number) => reps(TWIST_BACK, k);
const CF_CORNERS: BeginnerCaseSheet = {
  stage: { path: "corners-first", id: "corners" },
  set: "f2l",
  mask: "corners-centers",
  title:
    "흰 코너 블럭의 여섯 경우(넣을 자리를 앞-오른쪽 위로 쥐고, 아래 층 블럭은 아랫면을 돌려 자리 밑에 두고 봐요)",
  cases: [
    {
      id: "bottom-front",
      alg: cfUp(CF_TB(1)),
      caption: "자리 밑, 흰색이 앞",
      action: "거꾸로 한 번 쳐요.",
    },
    {
      id: "slot-front",
      alg: cfUp(CF_TB(2)),
      caption: "제자리, 흰색이 앞",
      action: "거꾸로 두 번 쳐요.",
    },
    {
      id: "bottom-down",
      alg: cfUp(CF_T(3)),
      caption: "자리 밑, 흰색이 아래",
      action: "세 번 쳐요.",
    },
    {
      id: "slot-right",
      alg: cfUp(CF_T(2)),
      caption: "제자리, 흰색이 오른쪽",
      action: "두 번 쳐요.",
    },
    {
      id: "bottom-right",
      alg: cfUp(CF_T(1)),
      caption: "자리 밑, 흰색이 오른쪽",
      action: "한 번 쳐요.",
    },
    {
      id: "stuck",
      alg: STUCK_CORNER_SETUP,
      caption: "다른 위 자리에 들어감",
      action: "그 자리를 앞-오른쪽 위에 두고 한 번 쳐서 아래 층으로 빼요.",
    },
  ],
};

const CF_SHEETS = {
  "beginner-cf-corners-look": {
    ...CF_CORNERS,
    cases: CF_CORNERS.cases.map((c) => ({ ...c, action: "" })),
  },
  "beginner-cf-corners": CF_CORNERS,
  "beginner-cf-place": {
    stage: { path: "corners-first", id: "place" },
    set: "2look-pll",
    mask: "corners-centers",
    title: "제자리 코너 블럭으로 가르는 경우(윗면을 돌려 가며 세요)",
    cases: [
      {
        id: "align",
        alg: cfFlip("U"),
        caption: "윗면을 돌리면 넷 다 제자리",
        action: "윗면을 그 방향에 두고 방향 맞추기로 넘어가요.",
      },
      {
        id: "diagonal",
        alg: cfFlip(CORNER_CYCLE),
        caption: "하나, 앞-왼쪽 위 블럭의 제자리가 뒤-오른쪽",
        action: "제자리 블럭을 앞-오른쪽 위에 두고 「코너 자리」 공식을 쳐요.",
      },
      {
        id: "behind",
        alg: cfFlip(CORNER_CYCLE_BACK),
        caption: "하나, 앞-왼쪽 위 블럭의 제자리가 뒤-왼쪽",
        action: "제자리 블럭을 앞-오른쪽 위에 두고 거꾸로 쳐요.",
      },
      {
        id: "none",
        alg: cfFlip(`${CORNER_CYCLE} y' ${CORNER_CYCLE}`),
        caption: "어떻게 돌려도 둘이거나 하나도 없음",
        action: "그대로 한 번 치면 하나나 넷인 방향이 생겨요.",
      },
    ],
  },
  "beginner-cf-twist": {
    stage: { path: "corners-first", id: "twist" },
    set: "2look-oll",
    mask: "corners-centers",
    title: "앞-오른쪽 위 코너 블럭의 경우",
    cases: [
      {
        id: "right",
        alg: cfFlip(CF_T(2)),
        caption: "노란색이 오른쪽",
        action: "코너 돌리기를 두 번 쳐요.",
      },
      {
        id: "front",
        alg: cfFlip(CF_TB(2)),
        caption: "노란색이 앞",
        action: "거꾸로 두 번 쳐요.",
      },
      {
        id: "align",
        alg: cfFlip("U"),
        caption: "노란색이 모두 위",
        action: "윗면을 돌려 제자리에 맞추면 끝이에요.",
      },
    ],
  },
  "beginner-cf-white": {
    stage: { path: "corners-first", id: "white" },
    set: "f2l",
    title: "흰 엣지 블럭의 네 경우와 끝맺기(빈자리를 위-왼쪽으로 쥐고 봐요)",
    cases: [
      {
        id: "front",
        alg: cfUp(KEYHOLE_FRONT),
        caption: "가운데 층(흰 스티커를 오른쪽으로 돌리면 앞-오른쪽)",
        action: "L E' L'을 쳐요.",
      },
      {
        id: "back",
        alg: cfUp(KEYHOLE_BACK),
        caption: "가운데 층(흰 스티커를 오른쪽으로 돌리면 뒤-오른쪽)",
        action: "L' E L을 쳐요.",
      },
      {
        id: "down",
        alg: cfUp(`${KEYHOLE_FRONT} ${KEYHOLE_BACK}`),
        caption: "아래 층(아랫면을 돌려 아래-왼쪽에)",
        action: "L E' L'로 가운데 층에 꺼낸 뒤 가운데 층 경우대로 넣어요.",
      },
      {
        id: "top",
        alg: cfUp(`${KEYHOLE_FRONT} ${KEYHOLE_FRONT} ${KEYHOLE_BACK}`),
        caption: "위 층 다른 자리이거나 제자리에서 뒤집힘",
        action:
          "그 자리를 위-왼쪽에 두고 L E' L'로 아래 층에 내려요. 빈자리를 다시 위-왼쪽에 쥐고 아래 층 경우대로 넣어요.",
      },
      {
        id: "align",
        alg: cfUp("D'"),
        caption: "흰 엣지 넷이 다 맞고 아래 층만 비켜 있음",
        action: "아랫면을 돌려 아래 층 코너 블럭을 제자리로 옮기면 끝이에요.",
      },
    ],
  },
  "beginner-cf-yellow": {
    stage: { path: "corners-first", id: "yellow" },
    set: "f2l",
    title: "노란 엣지 블럭의 세 경우(빈자리를 위-오른쪽으로 쥐고 봐요)",
    cases: [
      {
        id: "front-left",
        alg: cfFlip(LAST_SLOT),
        caption: "앞-왼쪽, 노란 스티커가 앞",
        action: "R' E' R2 E' R'을 한 번 쳐요.",
      },
      {
        id: "back-left",
        alg: cfFlip(`${LAST_SLOT} ${LAST_SLOT}`),
        caption: "앞-왼쪽에 바르게 둘 수 없음(뒤-왼쪽, 노란 스티커가 뒤)",
        action: "두 번 쳐요.",
      },
      {
        id: "top",
        alg: cfFlip(`${LAST_SLOT} E ${LAST_SLOT}`),
        caption: "위 층 다른 자리이거나 제자리에서 뒤집힘",
        action:
          "그 자리를 위-오른쪽에 두고 한 번 쳐서 가운데 층에 꺼내요. 빈자리를 다시 위-오른쪽에 쥐고 가운데 층 경우대로 넣어요.",
      },
    ],
  },
  "beginner-cf-middle": {
    stage: { path: "corners-first", id: "middle" },
    set: "f2l",
    title: "가운데 층 센터 블럭과 엣지 블럭 자리(흰 면을 왼쪽에 쥐고 봐요)",
    cases: [
      {
        id: "centers",
        alg: cfSide("M'"),
        caption: "센터 블럭이 제자리가 아님",
        action:
          "M을 돌려 앞면 코너 블럭의 앞 스티커 색 센터 블럭을 앞으로 옮겨요.",
      },
      {
        id: "cycle",
        alg: cfSide(MID_CYCLE),
        caption: "제자리 하나(x로 아래-뒤에), 위-뒤 블럭의 제자리가 위-앞",
        action: "M' U2 M U2를 쳐요.",
      },
      {
        id: "cycle-back",
        alg: cfSide(MID_CYCLE_BACK),
        caption: "제자리 하나(x로 아래-뒤에), 위-뒤 블럭의 제자리가 아래-앞",
        action: "거꾸로 U2 M' U2 M을 쳐요.",
      },
      {
        id: "swap",
        alg: cfSide(MID_SWAP),
        caption: "제자리 없음, 위 둘·아래 둘이 앞뒤로 바뀜",
        action: "M2 U2 M2 U2를 쳐요(위아래로 바뀌었으면 x로 쥐고).",
      },
      {
        id: "cross",
        alg: cfSide(MID_CROSS),
        caption: "제자리 없음, 대각선끼리 바뀜",
        action: "E2 M' E2 M'를 쳐요.",
      },
      {
        id: "done",
        alg: cfSide(""),
        caption: "센터 블럭과 엣지 블럭 넷이 다 제자리",
        action: "뒤집기로 넘어가요.",
      },
    ],
  },
  "beginner-cf-flip": {
    stage: { path: "corners-first", id: "flip" },
    set: "f2l",
    title: "뒤집힌 가운데 층 엣지 블럭(흰 면을 왼쪽에 쥐고 봐요)",
    cases: [
      {
        id: "pair",
        alg: cfSide(MID_FLIP),
        caption: "이웃한 둘(x로 위-앞·위-뒤에)",
        action: "뒤집기 공식을 쳐요.",
      },
      {
        id: "diagonal",
        alg: cfSide(`F2 ${MID_FLIP} F2`),
        caption: "대각선 둘(x로 위-뒤·아래-앞에)",
        action: "F2, 뒤집기 공식, F2예요.",
      },
      {
        id: "pair",
        // 다른 그림과 같은 쥔 모습(흰 면 왼쪽·초록 앞)이 되게 돌려 쥐기를 되돌려 둔 풀이의 거꾸로
        alg: cfSide(`${MID_FLIP} x2 ${MID_FLIP} x2`),
        caption: "넷 다 뒤집힘",
        action: "이웃한 둘씩 두 번 쳐요(둘째는 x2로 쥐고).",
      },
      {
        id: "done",
        alg: cfSide(""),
        caption: "뒤집힌 것 없음",
        action: "다 맞았어요.",
      },
    ],
  },
} satisfies Record<`beginner-cf-${string}`, BeginnerCaseSheet>;

// F2L 짝 41가지(f2l-teach.ts, docs/47 16-87): 경우 id는 공식 연습 자료(F2L_CASES) 그대로, 상황도 공식 연습과 같은 모양
const f2lCases = (
  ids: readonly string[],
  withAction: boolean,
): BeginnerCase[] =>
  ids.map((id) => {
    const t = f2lTeach(id);
    return {
      id,
      alg: t.setup,
      caption: f2lCaption(f2lStart(t)),
      action: withAction ? f2lAction(t) : "",
    };
  });
const F2L_SHEETS = {
  "beginner-f2l-look": {
    stage: { path: "f2l", id: "all" },
    set: "f2l",
    mask: "f2l",
    title: `F2L 짝 41가지: ${F2L_TEACH_GROUPS.map((g) => `${g.label}(${g.ids.length})`).join(" → ")}`,
    cases: f2lCases(
      F2L_TEACH_GROUPS.flatMap((g) => g.ids),
      false,
    ),
  },
  ...Object.fromEntries(
    F2L_TEACH_GROUPS.map((g) => [
      `beginner-${g.key}`,
      {
        stage: { path: "f2l", id: g.key },
        set: "f2l",
        mask: "f2l",
        title: `${g.label} ${g.ids.length}가지`,
        cases: f2lCases(g.ids, true),
      } satisfies BeginnerCaseSheet,
    ]),
  ),
} as Record<Extract<SheetName, `beginner-f2l-${string}`>, BeginnerCaseSheet>;

export const BEGINNER_CASE_SHEETS: Record<
  Extract<SheetName, `beginner-${string}`>,
  BeginnerCaseSheet
> = {
  // 첫머리에서 훑을 때는 공식을 배우기 전이라 횟수 없이 모양만
  "beginner-corners-look": {
    ...CORNERS,
    cases: CORNERS.cases.map((c) => ({ ...c, action: "" })),
  },
  "beginner-corners": CORNERS,
  // 첫머리에서 훑을 때는 올리는 법을 배우기 전이라 모양만
  "beginner-cross-look": {
    ...CROSS,
    cases: CROSS.cases.map((c) => ({ ...c, action: "" })),
  },
  "beginner-cross": CROSS,
  "beginner-cross-down": CROSS_DOWN,
  ...F2L_SHEETS,
  "beginner-second": {
    stage: { path: "beginner", id: "second" },
    set: "f2l",
    mask: "f2l",
    title: "넣을 엣지 블럭의 네 경우(위 층은 옆 색 센터를 앞에 두고 봐요)",
    cases: [
      {
        id: "front",
        alg: flip(RIGHT),
        caption: "앞에서 넣는 모양: 위 층, 위 색이 오른쪽 센터 색",
        action: "제자리가 앞-오른쪽이에요. 앞면 쪽에서 넣어요.",
      },
      {
        id: "left",
        alg: `z2 y' ${setupFor(FROM_RIGHT)} y`,
        caption: "오른쪽에서 넣는 모양: 위 층, 위 색이 왼쪽 센터 색",
        action: "제자리가 앞-왼쪽이에요. 돌려 쥐고 오른쪽 면 쪽에서 넣어요.",
      },
      {
        id: "stuck",
        alg: flip(FLIPPED_SLOT_EDGE),
        caption: "가운데 층, 제자리에서 뒤집힘",
        action: "한 번 빼서 위 층으로 올려요.",
      },
      {
        id: "stuck",
        alg: flip(STUCK_EDGE_ONLY),
        caption: "가운데 층, 다른 자리에 들어감",
        action: "한 번 빼서 위 층으로 올려요.",
      },
    ],
  },
  "beginner-yellow-cross": {
    stage: { path: "beginner", id: "yellow-cross" },
    set: "2look-oll",
    mask: "ll-cross",
    title: "윗면 모양 넷",
    cases: [
      {
        id: "dot",
        alg: flip(DOT_TO_CROSS),
        caption: "점",
        action: "공식을 한 번 쳐서 ㄱ자로 만들어요.",
      },
      {
        id: "ell",
        alg: flip(YELLOW_CROSS_BACK),
        caption: "ㄱ자",
        action: "뒤와 왼쪽에 두고 거꾸로 한 번 쳐요.",
      },
      {
        id: "line",
        alg: flip(EO),
        caption: "일자",
        action: "가로로 두고 한 번 쳐요.",
      },
      { id: "done", alg: "z2", caption: "십자", action: "끝이에요." },
    ],
  },
  "beginner-edges": {
    stage: { path: "beginner", id: "edges" },
    set: "2look-pll",
    mask: "ll-edges",
    title: "윗면을 돌려 찾은 세 경우",
    cases: [
      {
        id: "align",
        alg: "z2 U",
        caption: "넷 다 제자리",
        action: "끝이에요.",
      },
      {
        id: "next",
        alg: flip(EDGE_SWAP),
        caption: "제자리인 둘이 이웃",
        action: "뒤와 오른쪽에 두고 한 번 쳐요.",
      },
      {
        id: "opposite",
        alg: `${flip(EDGE_OPPOSITE)} U`,
        caption: "제자리인 둘이 마주 봄",
        action:
          "앞과 뒤에 두고 한 번 친 뒤 U'를 치면 앞과 오른쪽이 제자리인 이웃한 둘이 돼요.",
      },
    ],
  },
  "beginner-corner-place": {
    stage: { path: "beginner", id: "corner-place" },
    set: "2look-pll",
    title: "제자리 코너 블럭으로 가르는 네 경우",
    cases: [
      { id: "done", alg: "z2", caption: "넷 다 제자리", action: "끝이에요." },
      {
        id: "diagonal",
        alg: flip(CORNER_CYCLE),
        caption: "하나, 앞-왼쪽 위 블럭의 제자리가 대각선 건너편(뒤-오른쪽 위)",
        action: "공식을 한 번 쳐요.",
      },
      {
        id: "behind",
        alg: flip(CORNER_CYCLE_BACK),
        caption: "하나, 앞-왼쪽 위 블럭의 제자리가 바로 뒤(뒤-왼쪽 위)",
        action: "거꾸로 한 번 쳐요.",
      },
      {
        id: "none",
        alg: flip(CORNERS_NONE),
        caption: "하나도 없음",
        action: "공식을 한 번 치면 하나가 생겨요.",
      },
    ],
  },
  "beginner-corner-twist": {
    stage: { path: "beginner", id: "corner-twist" },
    set: "2look-oll",
    title: "앞-오른쪽 위 코너 블럭으로 보는 네 경우",
    cases: [
      {
        id: "right",
        alg: flip(TWIST_TWO_BACK),
        caption: "노란색이 오른쪽",
        action: "R' D' R D를 두 번 쳐요.",
      },
      {
        id: "front",
        alg: flip(TWIST_TWO_FRONT),
        caption: "노란색이 앞",
        action: "거꾸로 D' R' D R을 두 번 쳐요.",
      },
      {
        id: "right",
        alg: `${flip(TWIST_TWO_BACK)} U2`,
        caption: "노란색이 위인데 다른 코너가 돌아가 있음",
        action: "윗면을 돌려 돌아간 코너 블럭을 앞-오른쪽 위로 가져와요.",
      },
      {
        id: "align",
        alg: "z2 U",
        caption: "노란색이 모두 위",
        action:
          "위 층 엣지 블럭이 옆 색 센터 위에 오게 윗면을 돌리면 끝이에요. 많아야 세 번이에요.",
      },
    ],
  },
  // 코너 방향 먼저(신광사 설명서 1~7단계, lessons-twist-first.ts, docs/47 16-33). 1·2단계는 흰 면 위
  "beginner-tf-cross": {
    stage: { path: "twist-first", id: "cross" },
    set: "f2l",
    mask: "cross",
    title:
      "흰 엣지 블럭의 네 경우(아래 층은 들어갈 자리 바로 아래로 데려와 봐요)",
    cases: [
      {
        id: "down",
        alg: setupFor("F2"),
        caption: "아래-앞, 흰색이 아래",
        action: "F2로 올려요.",
      },
      {
        id: "front",
        alg: setupFor(CROSS_FRONT),
        caption: "아래-앞, 흰색이 앞",
        action: "옆에서 올리기 D R F' R'를 쳐요.",
      },
      {
        id: "middle",
        alg: setupFor(CROSS_MID_SOLVE),
        caption: "가운데 층",
        action: "앞-오른쪽에 두고 빼기 R' D' R로 아래 층에 내려요.",
      },
      {
        id: "top",
        alg: setupFor(CROSS_TOP_SOLVE),
        caption: "위 층에 잘못 들어감",
        action: "위-오른쪽에 두고 빼기 R2 D R2로 아래 층에 내려요.",
      },
    ],
  },
  "beginner-tf-corners": {
    stage: { path: "twist-first", id: "corners" },
    set: "f2l",
    mask: "first-layer",
    title:
      "흰 코너 블럭의 네 경우(아래 층은 넣을 자리 바로 밑으로 데려와 봐요)",
    cases: [
      {
        id: "right",
        alg: setupFor(CORNER_IN),
        caption: "자리 밑, 흰색이 오른쪽",
        action: "코너 블럭 넣기 F' R F R'를 쳐요.",
      },
      {
        id: "down",
        alg: setupFor(CORNER_DOWN_SOLVE),
        caption: "자리 밑, 흰색이 아래",
        action: "다시 놓기 R' D2 R을 치고 D로 자리 밑에 데려와요.",
      },
      {
        id: "front",
        alg: setupFor(CORNER_FRONT_SOLVE),
        caption: "자리 밑, 흰색이 앞",
        action: "D2로 비키고 빼기 R' D' R을 쳐요.",
      },
      {
        id: "slot",
        alg: setupFor(CORNER_SLOT_SOLVE),
        caption: "위 층에 잘못 들어감",
        action: "앞-오른쪽 위에 두고 빼기 R' D' R로 아래 층에 내려요.",
      },
    ],
  },
  "beginner-tf-second": {
    stage: { path: "twist-first", id: "second" },
    set: "f2l",
    mask: "f2l",
    title: "넣을 엣지 블럭의 세 경우(위 층은 옆 색 센터를 앞에 두고 봐요)",
    cases: [
      {
        id: "right",
        alg: flip(SECOND_A),
        caption: "위 색이 오른쪽 센터 색",
        action: "제자리가 앞-오른쪽이에요. 오른쪽 넣기를 쳐요.",
      },
      {
        id: "left",
        alg: flip(SECOND_B),
        caption: "위 색이 왼쪽 센터 색",
        action: "제자리가 앞-왼쪽이에요. 왼쪽 넣기를 쳐요.",
      },
      {
        id: "stuck",
        alg: flip(SECOND_STUCK),
        caption: "가운데 층에 잘못 들어가 있음",
        action:
          "그 자리를 앞-오른쪽으로 돌려 쥐고 오른쪽 넣기를 쳐서 위 층으로 빼요.",
      },
    ],
  },
  "beginner-tf-eo": {
    stage: { path: "twist-first", id: "eo" },
    set: "2look-oll",
    mask: "ll-cross",
    title: "윗면 모양 넷",
    cases: [
      {
        id: "base",
        alg: flip(EDGE_FLIP),
        caption: "기본형: ㄱ자",
        action: "노란 스티커 둘을 뒤와 왼쪽에 두고 한 번 치면 십자예요.",
      },
      {
        id: "line",
        alg: flip(EO_LINE),
        caption: "일자",
        action: "일자를 앞뒤로 세워 두고 한 번 치면 기본형이에요.",
      },
      {
        id: "dot",
        alg: flip(EO_DOT),
        caption: "점",
        action: "그대로 한 번 치면 일자예요.",
      },
      { id: "done", alg: "z2", caption: "십자", action: "끝이에요." },
    ],
  },
  "beginner-tf-ep": {
    stage: { path: "twist-first", id: "ep" },
    set: "2look-pll",
    mask: "ll-edges",
    title: "윗면을 반시계 방향으로 돌려 찾은 세 경우",
    cases: [
      {
        id: "align",
        alg: flip("U"),
        caption: "넷 다 제자리",
        action: "윗면만 돌리면 끝이에요.",
      },
      {
        id: "adjacent",
        alg: flip(EP_ADJACENT),
        caption: "제자리인 둘이 이웃",
        action:
          "윗면을 반시계 방향으로 한 번 더 돌려 하나만 맞게 하고, 그 하나를 뒤에 두고 한 번 쳐요.",
      },
      {
        id: "opposite",
        alg: flip(EP_OPPOSITE),
        caption: "제자리인 둘이 마주 봄",
        action: "그대로 한 번 치면 이웃한 둘을 찾을 수 있어요.",
      },
    ],
  },
  "beginner-tf-twist": {
    stage: { path: "twist-first", id: "twist" },
    set: "2look-oll",
    mask: "oll",
    title: "위 엣지가 맞은 윗면 모양 여덟(쥘 모습대로 그림)",
    front: true,
    cases: [
      {
        id: "base",
        alg: flip(CORNER_TURN),
        caption: "기본형: 둘이 대각선",
        action: "그림처럼 쥐고 한 번 치면 다 맞아요.",
      },
      {
        id: "a",
        alg: flip(TW_A),
        caption: "둘, 옆을 보는 둘이 마주 봄",
        action: "위를 보는 둘을 왼쪽에 두고 한 번 치면 기본형이에요.",
      },
      {
        id: "b",
        alg: flip(TW_B),
        caption: "둘, 옆을 보는 둘이 한 면",
        action: "위를 보는 둘을 오른쪽에 두고 한 번 치면 기본형이에요.",
      },
      {
        id: "c",
        alg: flip(TW_C),
        caption: "하나, 앞-왼쪽 노란색이 앞",
        action: "위를 보는 블럭을 뒤-왼쪽 위에 두고 한 번 치면 기본형이에요.",
      },
      {
        id: "d",
        alg: flip(TW_D),
        caption: "하나, 앞-왼쪽 노란색이 왼쪽",
        action: "위를 보는 블럭을 앞-오른쪽 위에 두고 한 번 치면 기본형이에요.",
      },
      {
        id: "cross",
        alg: flip(TW_CROSS),
        caption: "없음, 마주 보는 두 옆면에 둘씩",
        action: "둘씩을 앞과 뒤에 두고 한 번 쳐요.",
      },
      {
        id: "bar",
        alg: flip(TW_BAR),
        caption: "없음, 노란색 둘인 옆면 하나",
        action: "그 옆면을 왼쪽에 두고 한 번 쳐요.",
      },
      { id: "done", alg: "z2", caption: "넷 다 위", action: "끝이에요." },
    ],
  },
  "beginner-tf-place": {
    stage: { path: "twist-first", id: "place" },
    set: "2look-pll",
    title: "제자리 코너 블럭과 헤드라이트로 가르는 경우(쥘 모습대로 그림)",
    front: true,
    cases: [
      { id: "done", alg: "z2", caption: "넷 다 제자리", action: "끝이에요." },
      {
        id: "a",
        alg: flip(CORNER_A),
        caption: "하나, 헤드라이트가 왼쪽 면",
        action: "제자리 블럭은 앞-오른쪽 위예요. 공식 A를 한 번 쳐요.",
        headlights: "L",
      },
      {
        id: "b",
        alg: flip(CORNER_B),
        caption: "하나, 헤드라이트가 오른쪽 면",
        action: "제자리 블럭은 앞-왼쪽 위예요. 공식 B를 한 번 쳐요.",
        headlights: "R",
      },
      {
        id: "none",
        alg: flip(PLACE_NONE),
        caption: "없음, 코너 블럭 둘씩이 서로 바뀜",
        action: "그대로 공식 A를 한 번 치면 제자리가 하나 생겨요.",
      },
    ],
  },
  ...OA_SHEETS,
  ...PT_SHEETS,
  ...PT_BLOCK_SHEETS,
  ...CF_SHEETS,
};

export interface TwistFlowNode {
  /** 코너 방향 경우 이름(다 맞음은 "done") */
  id: string;
  /** 흰 면 아래로 쥔 맞춘 큐브에서 이 모양을 그 경우의 쥐기대로 만드는 수 */
  alg: string;
  /** 짧은 이름 */
  title: string;
  /** 정한 쥐기로 공식을 한 번 치면 가는 모양(다 맞음은 없음) */
  to?: string;
  /** 관계도에서의 줄(0 위)과 칸(0~3, 넷으로 나눈 폭). 줄 하나에 칸 하나만 쓰면 가운데 */
  row: number;
  col?: number;
}

/**
 * 코너 방향 관계도(2026-11-26 사용자 「각 모양에서 설명서처럼 잡고 공식을 쓰면 어떤 모양이 되는지 서로간의 관계도」).
 * 모양마다 그림처럼 쥐고 공식을 한 번 치면 가는 모양으로 화살표를 잇는다. 위에서 아래로 「하나도 없음 → 둘·하나 →
 * 기본형 → 다 맞음」. 그림은 그 경우의 쥐기대로 놓은 모습이다(아래가 앞). 시험이 엔진으로 본다
 */
export const TWIST_FLOW: TwistFlowNode[] = [
  {
    id: "bar",
    alg: flip(TW_BAR),
    title: "없음, 둘인 면 하나",
    to: "b",
    row: 0,
    col: 1,
  },
  {
    id: "cross",
    alg: flip(TW_CROSS),
    title: "없음, 둘씩 마주 봄",
    to: "d",
    row: 0,
    col: 3,
  },
  {
    id: "a",
    alg: flip(TW_A),
    title: "둘, 옆이 마주 봄",
    to: "base",
    row: 1,
    col: 0,
  },
  {
    id: "b",
    alg: flip(TW_B),
    title: "둘, 옆이 한 면",
    to: "base",
    row: 1,
    col: 1,
  },
  {
    id: "c",
    alg: flip(TW_C),
    title: "하나, 앞-왼쪽이 앞",
    to: "base",
    row: 1,
    col: 2,
  },
  {
    id: "d",
    alg: flip(TW_D),
    title: "하나, 앞-왼쪽이 왼쪽",
    to: "base",
    row: 1,
    col: 3,
  },
  { id: "base", alg: flip(CORNER_TURN), title: "기본형", to: "done", row: 2 },
  { id: "done", alg: "z2", title: "다 맞음", row: 3 },
];

/** 관계도의 글(용어 순서 시험이 단계 글과 함께 읽는다) */
export const twistFlowText = () => TWIST_FLOW.map((n) => n.title).join("\n");

/** 관계도 시연 쪽이 처음 보이는 마디(쪽 자료의 시작 상황과 같다, 시험이 본다) */
export const FLOW_DEMO_START = "bar";

/**
 * 관계도 시연 쪽에서 마디를 고르면, 그 마디 모양에서 코너 방향 공식을 한 번 치는 시연으로 바꾼다(2026-11-27 사용자
 * 「공식 한 번 = 화살표 하나」). 끝 모습은 화살표가 가리키는 마디다. 다 맞음 마디나 관계도가 아닌 쪽은 그대로
 */
export function withFlowPick(
  step: LessonStep,
  pick: string | null,
): LessonStep {
  if (!pick || step.kind !== "demo" || step.sheet !== "tf-flow") return step;
  const node = TWIST_FLOW.find((n) => n.id === pick);
  if (!node?.to) return step;
  // 고른 모양의 쥐는 기준 코너에 노란 고리(learn/focus.ts)
  const focus = gripPieces("twist", play(solvedCube(3), node.alg));
  return { ...step, setup: { alg: node.alg }, alg: CORNER_TURN, focus };
}

/**
 * 경우 표 그림에서 고리를 두를 쥐는 기준(그림 상태에서 보이는 자리 이름, 「@」는 넣을 자리). 코너 방향 먼저 강의 표는
 * 다음 한 걸음에서 쥐는 기준(`gripPieces`, 시연·해 보기의 고리와 같다), 끝난 모양과 처음 맞추기 표는 없음
 */
export function caseFocus(sheet: BeginnerCaseSheet, c: BeginnerCase): string[] {
  const s = play(solvedCube(3), c.alg);
  if (sheet.stage.path === "one-alg") return oneAlgGrip(sheet.stage.id, s);
  if (sheet.stage.path === "corners-first") return cfGrip(sheet.stage.id, s);
  if (sheet.stage.path !== "twist-first") return [];
  return gripPieces(sheet.stage.id, s);
}

export const isBeginnerSheet = (
  name: SheetName,
): name is keyof typeof BEGINNER_CASE_SHEETS => name in BEGINNER_CASE_SHEETS;

/** 표의 글(용어 순서 시험이 단계 글과 함께 읽는다) */
export function beginnerSheetText(name: keyof typeof BEGINNER_CASE_SHEETS) {
  const s = BEGINNER_CASE_SHEETS[name];
  return [s.title, ...s.cases.flatMap((c) => [c.caption, c.action])].join("\n");
}
