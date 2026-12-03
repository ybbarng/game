// Cubie 공식 연습의 다른 크기 단계(docs/47 16-43). 사이트 배우기 강이 그 크기에서 가르치는 공식·상황 그대로다.
// 공식은 새로 짓지 않는다: 2×2는 2×2 처음 맞추기 강(윗면·위 층 자리, 모범 답은 beginner-path-222.ts 규칙)과 오르테가
// 공식 모음(algs-ortega.ts), 4×4·5×5는 축소법 강의 엣지 짝 공식(Dw 경우·Uw 경우, lessons-big.ts)·패리티(algs-big.ts)·
// 5×5 마지막 두 엣지(algs-big.ts), 6×6·7×7은 6×6·7×7 강의 겹마다 엣지 짝·토끼이빨(lessons-big67.ts).
// 상황 이름도 그 자료의 이름·모양 글이다. 시작 모양은 공식의 거꾸로(단원 해 보기와 같다), 판정은 단원의 목표 모양.
// 3×3 단계는 stages.ts(사이트 공식 연습과 같은 목록)이고, Cubie 메뉴는 지금 크기의 단계만 보인다(`stagesForSize`).
import { ALG_SETS } from "../learn/alg-sets";
import { EDGES_5X5, PARITY_4X4 } from "../learn/algs-big";
import {
  path222Case,
  TOP_FACE,
  TOP_FACE_BACK,
} from "../learn/beginner-path-222";
import { goalForCase } from "../learn/judge";
import {
  T_PERM,
  TOP_NONE_PAIR_SOLVE,
  TOP_NONE_SIDES_SOLVE,
  TOP_NONE_SOLVE,
  TOP_ONE_SOLVE,
  TOP_TWO_SOLVE,
} from "../learn/lessons-222";
import {
  DIAGONAL_222,
  DIAGONAL_222_SOLVE,
  NEIGHBORS_222_SOLVE,
} from "../learn/lessons-222-from333";
import {
  CORNER_CYCLE,
  CORNER_CYCLE_BACK,
  TWIST_TWO_BACK,
} from "../learn/lessons-333";
import { EDGE_PAIR_DOWN, EDGE_PAIR_UP } from "../learn/lessons-big";
import {
  PAIR_INNER,
  PAIR_OUTER,
  RABBIT_INNER,
  RABBIT_OUTER,
} from "../learn/lessons-big67";
import { setupFor } from "../learn/notation";
import type { AlgCase, AlgSet, CubeSize, GoalName } from "../learn/types";
import { MORE_STAGES } from "./method-stages";
import { PRACTICE_STAGES } from "./stages";
import type {
  AnyStage,
  DrillCase,
  MoreMethod,
  PracticeMethod,
  SizeMethod,
} from "./types";
import { YAU_STAGES } from "./yau-stages";

/** 다른 크기 해법 이름(사이트 해법 카드 이름, learn/solve-map.ts) */
export const SIZE_METHOD_TITLE: Record<SizeMethod, string> = {
  "222-beginner": "처음 맞추기",
  "222-from333": "3×3을 아는 사람",
  ortega: "오르테가",
  "444-reduction": "축소법",
  yau: "야우",
  "555-reduction": "축소법",
  "big-666-777": "축소법",
};

/** 상황마다 단원이 정한 목표 모양(없으면 단계 목표) */
type GoalCase = DrillCase & { goal?: GoalName };

const one = (
  id: string,
  name: string,
  alg: string,
  goal?: GoalName,
): GoalCase => ({
  id,
  name,
  algs: [alg],
  ...(goal ? { goal } : {}),
});

const fromAlgCase = (c: AlgCase, algs = c.algs): DrillCase => ({
  id: c.id,
  name: c.name,
  ...(c.group ? { group: c.group } : {}),
  algs,
  source: c,
});

const setCases = (id: AlgSet) => {
  const set = ALG_SETS.find((s) => s.set === id);
  if (!set) throw new Error(`공식 모음 없음: ${id}`);
  return set;
};

const shape222 = (stage: "top-face" | "top-layer", id: string) =>
  path222Case(stage, id).shape;

/** 공식 모음 묶음 하나를 그대로(오르테가): 흰 면 아래로 쥐고 윗면을 돌려 둔 채 낸다 */
function setStage(
  id: AlgSet,
  title: string,
  method: SizeMethod,
  n: CubeSize,
): AnyStage {
  const set = setCases(id);
  return {
    id,
    title,
    method,
    n,
    hold: "z2",
    mask: set.mask,
    auf: true,
    goal: (c) => goalForCase(set, c.source as AlgCase),
    cases: set.cases.map((c) => fromAlgCase(c)),
  };
}

function plainStage(
  id: string,
  title: string,
  method: SizeMethod,
  n: CubeSize,
  cases: GoalCase[],
  goal: GoalName,
  extra: Partial<AnyStage> = {},
): AnyStage {
  return {
    id,
    title,
    method,
    n,
    hold: "",
    mask: "all",
    auf: false,
    goal: (c) => (c as GoalCase).goal ?? goal,
    cases,
    ...extra,
  };
}

// 2×2 처음 맞추기(lessons-222.ts 「윗면」·「위 층 자리」, 경우 나눔은 beginner-path-222.ts PATH_222_STAGES)
const TOP_FACE_CASES: GoalCase[] = [
  one("222-top-one-front", shape222("top-face", "one-front"), TOP_FACE),
  one("222-top-one-right", shape222("top-face", "one-right"), TOP_FACE_BACK),
  one(
    "222-top-none-sides",
    shape222("top-face", "none-sides"),
    TOP_NONE_SIDES_SOLVE,
  ),
  one("222-top-none", shape222("top-face", "none"), TOP_NONE_SOLVE),
  one("222-top-two", shape222("top-face", "two"), TOP_TWO_SOLVE),
];

const TOP_LAYER_CASES: GoalCase[] = [
  one("222-swap-one", shape222("top-layer", "one"), TOP_ONE_SOLVE),
  one("222-swap-none", shape222("top-layer", "none"), TOP_NONE_PAIR_SOLVE),
];

// 3×3을 아는 사람의 2×2(lessons-222-from333.ts): 강은 경우 표 없이 해 보기로 경우를 하나씩 보인다. 그 해 보기의
// 상황과 모범 답 그대로이고, 이름은 해 보기 글이 그 상황을 부르는 말이다(코너 방향은 3×3 처음 맞추기 연습과 같은
// 이름). 코너 방향의 「윗면만 돌리면 끝」 해 보기는 연습 상황이 아니라 뺐다
const FROM333_PLACE_CASES: GoalCase[] = [
  one(
    "222-from333-place-once",
    "제자리 하나, 앞-왼쪽 위 코너 블럭의 제자리가 뒤-오른쪽 위",
    `U ${CORNER_CYCLE}`,
  ),
  one(
    "222-from333-place-back",
    "제자리 하나, 앞-왼쪽 위 코너 블럭의 제자리가 뒤-왼쪽 위",
    CORNER_CYCLE_BACK,
  ),
  {
    ...one(
      "222-from333-place-diagonal",
      "대각선 두 코너 블럭이 바뀜",
      DIAGONAL_222_SOLVE,
    ),
    setup: setupFor(DIAGONAL_222),
  },
  {
    ...one(
      "222-from333-place-neighbors",
      "이웃한 두 코너 블럭이 바뀜",
      NEIGHBORS_222_SOLVE,
    ),
    setup: setupFor(T_PERM),
  },
];

const FROM333_TWIST_CASES: GoalCase[] = [
  one(
    "222-from333-twist-two",
    "노란색 오른쪽 → 다음 코너 블럭 노란색 앞",
    TWIST_TWO_BACK,
  ),
];

// 4×4·5×5 축소법 엣지 짝(lessons-big.ts 「Dw 경우」·「Uw 경우」)
const edgePairs = (n: CubeSize): GoalCase[] => [
  one(`${n}-edge-pair-down`, "Dw 경우", EDGE_PAIR_DOWN),
  one(`${n}-edge-pair-up`, "Uw 경우", EDGE_PAIR_UP),
];

// 6×6·7×7(lessons-big67.ts): 겹마다 엣지 짝·토끼이빨. 6×6은 안쪽 겹이 붙이기만 하면 짝이라 안쪽 겹 토끼이빨이 없다
const layerPairs = (n: CubeSize): GoalCase[] => [
  one(`${n}-pair-outer`, "바깥 겹", PAIR_OUTER),
  one(`${n}-pair-inner`, "안쪽 겹", PAIR_INNER),
];
const rabbits = (n: CubeSize): GoalCase[] => [
  one(`${n}-rabbit-outer`, "바깥 겹", RABBIT_OUTER),
  ...(n === 7 ? [one(`${n}-rabbit-inner`, "안쪽 겹", RABBIT_INNER)] : []),
];

const parityCase = (id: string) =>
  PARITY_4X4.find((c) => c.id === id) as AlgCase;

export const SIZE_STAGES: AnyStage[] = [
  plainStage(
    "222-top-face",
    "윗면",
    "222-beginner",
    2,
    TOP_FACE_CASES,
    "2x2-top-face",
    { hold: "z2", mask: "f2l-oll" },
  ),
  plainStage(
    "222-top-layer",
    "위 층 자리",
    "222-beginner",
    2,
    TOP_LAYER_CASES,
    "solved",
    { hold: "z2", mask: "pll" },
  ),
  plainStage(
    "222-from333-place",
    "코너 자리",
    "222-from333",
    2,
    FROM333_PLACE_CASES,
    "2x2-corners-placed",
    { hold: "z2" },
  ),
  plainStage(
    "222-from333-twist",
    "코너 방향",
    "222-from333",
    2,
    FROM333_TWIST_CASES,
    "solved",
    { hold: "z2" },
  ),
  setStage("ortega-oll", "반대 면(OLL)", "ortega", 2),
  setStage("ortega-pbl", "두 층 자리(PBL)", "ortega", 2),
  plainStage(
    "444-edge-pairs",
    "엣지 짝",
    "444-reduction",
    4,
    edgePairs(4),
    "edges-paired",
  ),
  plainStage(
    "parity-4x4",
    "패리티",
    "444-reduction",
    4,
    // 토끼이빨의 둘째 공식은 그 엣지만 뒤집어 대표 공식(아래 두 층만 지키고 위 층은 흐트러뜨림)이 만든 모양을 풀지
    // 못한다. 강의 해 보기처럼 대표 공식 하나로 낸다
    [
      fromAlgCase(parityCase("parity-4x4-oll"), [
        parityCase("parity-4x4-oll").algs[0] as string,
      ]),
      fromAlgCase(parityCase("parity-4x4-pll")),
    ],
    "solved",
    { hold: "z2" },
  ),
  // 4×4 야우(yau-stages.ts): 흰 십자 엣지 셋 → 옆 센터 → 마지막 십자 엣지
  ...YAU_STAGES,
  plainStage(
    "555-edge-pairs",
    "엣지 짝",
    "555-reduction",
    5,
    edgePairs(5),
    "edges-paired",
  ),
  plainStage(
    "edges-5x5",
    "마지막 두 엣지",
    "555-reduction",
    5,
    EDGES_5X5.map((c) => fromAlgCase(c)),
    "edges-paired",
  ),
  ...([6, 7] as const).flatMap((n) => [
    plainStage(
      `${n}-edge-pairs`,
      "엣지 짝",
      "big-666-777",
      n,
      layerPairs(n),
      "edges-paired",
    ),
    plainStage(
      `${n}-rabbits`,
      "토끼이빨",
      "big-666-777",
      n,
      rabbits(n),
      "edges-paired",
    ),
  ]),
];

/** Cubie 3×3 해법 차례(사이트 해법 카드 차례, learn/solve-map.ts). 메뉴는 해법마다 단계를 이어 묶는다 */
const CUBIE_METHODS_3: readonly (PracticeMethod | MoreMethod)[] = [
  "beginner",
  "twist-first",
  "one-alg",
  "cfop",
  "roux",
  "zz",
  "zz-coll",
  "petrus",
  "corners-first",
];

// 한 해법에 둘 다 있으면(ZZ) 다른 해법 단계(엣지 방향)가 먼저, 사이트 단계(블록 짝 넣기)가 뒤다
const STAGES_3: AnyStage[] = CUBIE_METHODS_3.flatMap((m) =>
  [...MORE_STAGES, ...PRACTICE_STAGES].filter((s) => s.method === m),
);

/** Cubie 공식 연습의 모든 단계(3×3 해법 차례대로 다음에 다른 크기) */
export const CUBIE_STAGES: AnyStage[] = [...STAGES_3, ...SIZE_STAGES];

export function cubieStageById(
  id: string | null | undefined,
): AnyStage | undefined {
  return CUBIE_STAGES.find((s) => s.id === id);
}

/** 크기 n의 단계(해법 차례) */
export function stagesForSize(n: number): AnyStage[] {
  return CUBIE_STAGES.filter((s) => (s.n ?? 3) === n);
}
