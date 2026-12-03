// CFOP 전체 OLL 57·PLL 21 강에서 가르칠 공식 고르기 초안(docs/57 6절 1번 「공식 대조표와 고르기」).
// 2026-12-02(docs/57 6절 7번) 이 표의 `alg`를 훈련 자료(`algs-oll.ts`·`algs-pll.ts`)의 대표 공식(`algs[0]`)으로 옮겼다.
// 옛 대표 공식(`picture`)은 바로 뒤 대안으로 남고, 자료의 `setup`이 그 거꾸로라 시작 모양과 `auf`가 그대로 맞는다.
// 시험 `full-ll-picks.test.ts`가 대표 공식 = `alg`, 시작 모양 = 그림을 본다.
//
// 출처
// - CubeSkills 「OLL Algorithms」·「PLL Algorithms」(Feliks Zemdegs·Andy Klise), 2026-12-01 받아 읽음:
//   https://www.cubeskills.com/uploads/pdf/tutorials/oll-algorithms.pdf
//   https://www.cubeskills.com/uploads/pdf/tutorials/pll-algorithms.pdf
//   `cubeSkills`는 경우마다 맨 위 제안 공식(굵은 첫 줄)을 괄호까지 그대로 옮긴 것이다. 괄호는 그 자료가 외우기 쉽게
//   나눈 덩어리이고, 끝의 [U]는 공식 뒤 윗면 돌리기다. 덩어리 짜임(`chunks`)은 이 괄호를 출발점으로 삼았다.
// - J Perm 「Full OLL & PLL」 https://jperm.net/3x3/cfop/ll (docs/57 7절, 2026-11-29 읽음): PLL Jb·F는 T를 바꾼 것,
//   OLL은 아는 것의 거울이 많다는 조언. 공식 표 `jperm.net/algs/oll`은 스크립트로 그려 읽지 못했다(확인 안 함).
// - SpeedSolving 위키 OLL·PLL 쪽은 막혀 읽지 못했다(확인 안 함).
//
// 고르는 기준(docs/57 4절, 고정 규칙 1절): ① 2단계 OLL·PLL에서 이미 아는 공식 ② 앞에서 배운 덩어리로 나뉘거나 되풀이가
// 보이는 것(지나치게 길지 않게) ③ 같으면 CubeSkills 제안 ④ 손가락으로 치기 편한지는 보지 않는다.
// 덩어리 `R U R' U'`·`R' F R F'`에는 이름을 붙이지 않았다. 이름은 사용자가 정한다(docs/57 6절 물을 것 1번).
//
// 시험 `full-ll-picks.test.ts`가 엔진으로 확인한다: 그림 모양에서 `auf` 뒤 `alg`가 그 경우를 푸는지, 덩어리를 이으면 공식과
// 같은지, 「앞에서 배운」 덩어리가 그 자리(2단계 공식이나 앞 강의 고른 공식)에 실제로 있는지, 묶음 강을 합치면 78개가
// 한 번씩 나오는지.

/** 묶음 강(docs/57 2-2 표). 차례가 곧 권하는 배우는 차례(PLL 먼저, CubeSkills가 보인 차례) */
export const LL_LESSONS = [
  { key: "pll-edges", title: "PLL: 엣지 블럭만 바꾸기" },
  { key: "pll-corners", title: "PLL: 코너 블럭만 바꾸기" },
  // PLL 제목 셋은 HQ가 정했다(2026-12-03, 사용자가 맡김, docs/47 16-58): 조각 하나는 블럭, G는 퍼뮤 이름
  { key: "pll-adjacent", title: "PLL: 이웃한 코너 블럭 둘 바꾸기" },
  { key: "pll-diagonal", title: "PLL: 대각선 코너 블럭 둘 바꾸기" },
  { key: "pll-g", title: "PLL: G퍼뮤 넷" },
  // OLL 제목 셋은 docs/57 2-2 표의 제목을 고정 규칙 2절(조각 하나는 블럭)과 OLL 모양 이름(「T 모양」, docs/47 16-16)대로 적었다
  { key: "oll-ocll", title: "OLL: 엣지 블럭이 다 위를 볼 때" },
  { key: "oll-tscw", title: "OLL: T 모양·네모·C 모양·W 모양" },
  { key: "oll-ccp", title: "OLL: 코너 블럭만 맞음·P" },
  { key: "oll-ifish", title: "OLL: 가로줄·물고기" },
  { key: "oll-knight", title: "OLL: 기사·어색한 모양" },
  { key: "oll-l", title: "OLL: L" },
  { key: "oll-bolt", title: "OLL: 번개" },
  { key: "oll-dot", title: "OLL: 점" },
] as const;
export type LlLessonKey = (typeof LL_LESSONS)[number]["key"];

/**
 * 덩어리가 어디서 왔나. `ref`는 2단계 공식 id(`algs-2look.ts`)이거나 이 표의 앞선 경우 id(앞 강, 같은 강이면 앞 칸)다.
 * `as`는 그 공식과의 관계: same(그대로) · wide(한 층과 두 층만 다름, R ↔ r) · flip(수마다 ' 를 붙이고 떼기) ·
 * inverse(거꾸로). `part`면 그 공식의 이어진 일부, 아니면 통째.
 */
export interface ChunkFrom {
  ref: string;
  as: "same" | "wide" | "flip" | "inverse";
  part?: true;
}

export interface LlChunk {
  moves: string;
  from?: ChunkFrom;
}

/** 고른 까닭의 갈래 */
export type PickReason =
  /** 2단계 OLL·PLL에서 배운 공식 그대로(기준 ①) */
  | "2look"
  /** 사이트 대표 공식과 CubeSkills 제안이 같고, 다른 후보가 기준 ②로 낫지 않음 */
  | "same"
  /** 앞에서 배운 덩어리·공식으로 나뉘거나 되풀이가 보여서(기준 ②) */
  | "chunks"
  /** 기준 ②로는 갈리지 않아 CubeSkills 제안(기준 ③) */
  | "cubeskills";

export interface LlPick {
  id: string;
  lesson: LlLessonKey;
  /** 그림을 만드는 공식(그림 = 맞춘 큐브를 z2로 쥐고 이 공식의 거꾸로). 2026-12-01 사이트 대표 공식 */
  picture: string;
  /** CubeSkills 제안 공식(첫 줄) 그대로 */
  cubeSkills: string;
  /** 고른 공식 */
  alg: string;
  reason: PickReason;
  /** 고른 까닭 한두 문장 */
  why: string;
  chunks: LlChunk[];
}

export type UpTurn = "" | "U" | "U'" | "U2";

/** 경우마다 알아보는 법·쥐는 법과 윗면 돌리기(`LL_HOLDS`) */
export interface LlHold {
  /** 그림 모양에서 공식 앞에 칠 윗면 돌리기(엔진으로 정함) */
  auf: UpTurn;
  /** PLL: 공식 뒤에 칠 윗면 돌리기(엔진으로 정함). OLL은 두지 않는다 */
  after?: UpTurn;
  /** 알아보는 법 한 줄 */
  look: string;
  /** 쥐는 법 한 줄(무엇을 기준으로 어디에 오게 쥐는지) */
  grip: string;
}

const c = (moves: string, from?: ChunkFrom): LlChunk =>
  from ? { moves, from } : { moves };
const part = (ref: string, as: ChunkFrom["as"] = "same"): ChunkFrom => ({
  ref,
  as,
  part: true,
});
const whole = (ref: string, as: ChunkFrom["as"] = "same"): ChunkFrom => ({
  ref,
  as,
});

/**
 * 2단계에서 덩어리로 들어 있던 곳: `R U R' U'`는 가로줄 공식 안, 그 거꾸로 `U R U' R'`는 ㄱ자 공식 안.
 * `R' F R F'`는 그대로 들어 있는 2단계 공식이 없다. 노란 면 T 모양 `r U R' U' r' F R F'`의 뒤 절반 `r' F R F'`를
 * 한 층 R'로 친 꼴이 가장 가깝다(그래서 wide). 강에서는 OLL 33에서 처음 덩어리로 세운다(docs/57 3절 4)
 */
const TWIST = part("2look-oll-line");
const HAMMER = part("2look-oll-24", "wide");
const TWIST_BACK = part("2look-oll-l");

export const LL_PICKS: LlPick[] = [
  // ── PLL: 엣지만 바꾸기 ──
  {
    id: "pll-ua",
    lesson: "pll-edges",
    picture: "M2 U M U2 M' U M2",
    cubeSkills: "(R U' R U) R U (R U' R' U') R2",
    alg: "M2 U M U2 M' U M2",
    reason: "2look",
    why: "2단계 엣지 자리 걸음에서 배운 Ua퍼뮤 공식 그대로예요. CubeSkills는 R·U만 쓰는 공식을 내지만 이미 아는 공식이 먼저예요.",
    chunks: [c("M2 U M U2 M' U M2", whole("2look-pll-ua"))],
  },
  {
    id: "pll-ub",
    lesson: "pll-edges",
    picture: "M2 U' M U2 M' U' M2",
    cubeSkills: "R2 U (R U R' U') R' U' (R' U R')",
    alg: "M2 U' M U2 M' U' M2",
    reason: "2look",
    why: "2단계에서 배운 Ub퍼뮤 공식 그대로예요.",
    chunks: [c("M2 U' M U2 M' U' M2", whole("2look-pll-ub"))],
  },
  {
    id: "pll-h",
    lesson: "pll-edges",
    picture: "M2 U M2 U2 M2 U M2",
    cubeSkills: "(M2' U M2') U2 (M2' U M2')",
    alg: "M2 U M2 U2 M2 U M2",
    reason: "2look",
    why: "2단계에서 배운 H퍼뮤 공식 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [c("M2 U M2 U2 M2 U M2", whole("2look-pll-h"))],
  },
  {
    id: "pll-z",
    lesson: "pll-edges",
    picture: "M' U M2 U M2 U M' U2 M2",
    cubeSkills: "(M2' U M2' U) (M' U2) (M2' U2 M') [U2]",
    alg: "M' U M2 U M2 U M' U2 M2",
    reason: "2look",
    why: "2단계에서 배운 Z퍼뮤 공식 그대로예요.",
    chunks: [c("M' U M2 U M2 U M' U2 M2", whole("2look-pll-z"))],
  },
  // ── PLL: 코너만 바꾸기 ──
  {
    id: "pll-aa",
    lesson: "pll-corners",
    picture: "x R' U R' D2 R U' R' D2 R2 x'",
    cubeSkills: "x (R' U R') D2 (R U' R') D2 R2 x'",
    alg: "x R' U R' D2 R U' R' D2 R2 x'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 2×2 처음 맞추기의 R' F R' B2 R F' R' B2 R2와 같은 수를 큐브를 x로 눕혀 친 것이라 2×2를 배운 사람은 이미 알아요.",
    chunks: [c("x R' U R'"), c("D2"), c("R U' R'"), c("D2 R2 x'")],
  },
  {
    id: "pll-ab",
    lesson: "pll-corners",
    picture: "x R2 D2 R U R' D2 R U' R x'",
    cubeSkills: "x R2' D2 (R U R') D2 (R U' R) x'",
    alg: "x R2 D2 R U R' D2 R U' R x'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. Aa를 거꾸로 친 것이에요.",
    chunks: [c("x R2 D2"), c("R U R'"), c("D2"), c("R U' R x'")],
  },
  {
    id: "pll-e",
    lesson: "pll-corners",
    picture: "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
    cubeSkills: "x' (R U' R' D) (R U R' D') (R U R' D) (R U' R' D') x",
    alg: "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 네 수짜리 덩어리 넷이 U와 U', D와 D'만 바꿔 되풀이돼요.",
    chunks: [
      c("x'"),
      c("R U' R' D"),
      c("R U R' D'"),
      c("R U R' D"),
      c("R U' R' D'"),
      c("x"),
    ],
  },
  // ── PLL: 이웃한 코너 블럭 둘 바꾸기 ──
  {
    id: "pll-t",
    lesson: "pll-adjacent",
    picture: "R U R' U' R' F R2 U' R' U' R U R' F'",
    cubeSkills: "(R U R' U') (R' F R2 U') R' U' (R U R' F')",
    alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
    reason: "2look",
    why: "2단계 코너 자리 걸음에서 배운 T퍼뮤 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [
      c("R U R' U'", TWIST),
      c("R' F R2 U'"),
      c("R' U'"),
      c("R U R' F'"),
    ],
  },
  {
    id: "pll-jb",
    lesson: "pll-adjacent",
    picture: "R U R' F' R U R' U' R' F R2 U' R'",
    cubeSkills: "(R U R' F') (R U R' U') R' F R2 U' R' [U']",
    alg: "R U R' F' R U R' U' R' F R2 U' R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 뒤 아홉 수가 T퍼뮤의 앞 아홉 수 그대로라 「R U R' F'를 앞에 붙인 T퍼뮤 앞부분」으로 가르쳐요(J Perm도 Jb는 T를 바꾼 것이라고 해요).",
    chunks: [c("R U R' F'"), c("R U R' U' R' F R2 U' R'", part("pll-t"))],
  },
  {
    id: "pll-f",
    lesson: "pll-adjacent",
    picture: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
    cubeSkills: "(R' U' F')(R U R' U')(R' F R2 U')(R' U' R U)(R' U R)",
    alg: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 열세 수가 T퍼뮤에서 끝 F'만 뺀 것이라 「T퍼뮤를 R' U' F'와 U R 사이에 끼운 것」으로 가르쳐요.",
    chunks: [
      c("R' U' F'"),
      c("R U R' U' R' F R2 U' R' U' R U R'", part("pll-t")),
      c("U R"),
    ],
  },
  {
    id: "pll-ja",
    lesson: "pll-adjacent",
    picture: "x R2 F R F' R U2 r' U r U2 x'",
    cubeSkills: "(R' U L' U2) (R U' R' U2 R) L [U']",
    alg: "R' U L' U2 R U' R' U2 R L",
    reason: "cubeskills",
    why: "어느 쪽도 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요. 사이트의 대안이기도 해요. 지금 대표 공식(x R2 F R F' R U2 r' U r U2 x')은 대안으로 남겨요.",
    chunks: [c("R' U L' U2"), c("R U' R' U2 R"), c("L")],
  },
  {
    id: "pll-ra",
    lesson: "pll-adjacent",
    picture: "R U' R' U' R U R D R' U' R D' R' U2 R'",
    cubeSkills: "(R U' R' U') (R U R D) (R' U' R D') (R' U2 R') [U']",
    alg: "R U' R' U' R U R D R' U' R D' R' U2 R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [c("R U' R' U'"), c("R U R D"), c("R' U' R D'"), c("R' U2 R'")],
  },
  {
    id: "pll-rb",
    lesson: "pll-adjacent",
    picture: "R2 F R U R U' R' F' R U2 R' U2 R",
    cubeSkills: "(R' U2 R U2') R' F (R U R' U') R' F' R2 [U']",
    alg: "R' U2 R U2 R' F R U R' U' R' F' R2",
    reason: "chunks",
    why: "CubeSkills 제안은 가운데에 R U R' U' 덩어리가 그대로 들어 있어 골랐어요(한 수 더 길어요). 지금 대표 공식(R2 F R U R U' R' F' R U2 R' U2 R)은 대안으로 남겨요.",
    chunks: [c("R' U2 R U2"), c("R' F"), c("R U R' U'", TWIST), c("R' F' R2")],
  },
  // ── PLL: 대각선 코너 블럭 둘 바꾸기 ──
  {
    id: "pll-y",
    lesson: "pll-diagonal",
    picture: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    cubeSkills: "F (R U' R' U') (R U R' F') (R U R' U') (R' F R F')",
    alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    reason: "2look",
    why: "2단계에서 배운 Y퍼뮤 그대로이고 CubeSkills 제안과도 같아요. 끝 여덟 수가 R U R' U'와 R' F R F' 두 덩어리예요.",
    chunks: [
      c("F"),
      c("R U' R' U'"),
      c("R U R' F'"),
      c("R U R' U'", TWIST),
      c("R' F R F'", HAMMER),
    ],
  },
  {
    id: "pll-v",
    lesson: "pll-diagonal",
    picture: "R' U R' U' y R' F' R2 U' R' U R' F R F",
    cubeSkills: "(R' U R' U') y (R' F' R2 U') (R' U R' F) R F",
    alg: "R' U R' U' y R' F' R2 U' R' U R' F R F",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [
      c("R' U R' U'"),
      c("y"),
      c("R' F' R2 U'"),
      c("R' U R' F"),
      c("R F"),
    ],
  },
  {
    id: "pll-na",
    lesson: "pll-diagonal",
    picture: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
    cubeSkills: "(RUR'U)(RUR'F')(RUR'U')(R'FR2U') R' U2 (RU'R')",
    alg: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 열세 수가 앞 강의 Jb퍼뮤 그대로라 「R U R' U와 U2 R U' R' 사이에 Jb퍼뮤」로 가르쳐요.",
    chunks: [
      c("R U R' U"),
      c("R U R' F' R U R' U' R' F R2 U' R'", whole("pll-jb")),
      c("U2 R U' R'"),
    ],
  },
  {
    id: "pll-nb",
    lesson: "pll-diagonal",
    picture: "R' U R U' R' F' U' F R U R' F R' F' R U' R",
    cubeSkills: "(R' U R U') (R' F' U' F) (R U R' F) R' F' (R U' R)",
    alg: "R' U R U' R' F' U' F R U R' F R' F' R U' R",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [c("R' U R U'"), c("R' F' U' F"), c("R U R' F"), c("R' F' R U' R")],
  },
  // ── PLL: G퍼뮤 넷 ──
  {
    id: "pll-ga",
    lesson: "pll-g",
    picture: "R2 U R' U R' U' R U' R2 U' D R' U R D'",
    cubeSkills: "R2 U (R' U R' U') (R U' R2) D U' (R' U R D') [U]",
    alg: "R2 U R' U R' U' R U' R2 U' D R' U R D'",
    reason: "same",
    why: "사이트와 CubeSkills가 같은 수예요(U'와 D는 서로 다른 층이라 어느 쪽을 먼저 쳐도 같아요).",
    chunks: [
      c("R2 U"),
      c("R' U R' U'"),
      c("R U' R2"),
      c("U' D"),
      c("R' U R D'"),
    ],
  },
  {
    id: "pll-gc",
    lesson: "pll-g",
    picture: "R2 U' R U' R U R' U R2 U D' R U' R' D",
    cubeSkills: "R2 U' (R U' R U) (R' U R2 D') (U R U' R') D [U']",
    alg: "R2 U' R U' R U R' U R2 U D' R U' R' D",
    reason: "same",
    why: "사이트와 CubeSkills가 같은 수예요(U와 D'는 어느 쪽을 먼저 쳐도 같아요).",
    chunks: [
      c("R2 U'"),
      c("R U' R U"),
      c("R' U R2"),
      c("U D'"),
      c("R U' R'"),
      c("D"),
    ],
  },
  {
    id: "pll-gd",
    lesson: "pll-g",
    picture: "R U R' U' D R2 U' R U' R' U R' U R2 D'",
    cubeSkills: "D' (R U R' U') D (R2 U' R U') (R' U R' U) R2 [U]",
    alg: "D' R U R' U' D R2 U' R U' R' U R' U R2",
    reason: "cubeskills",
    why: "두 공식 모두 R U R' U' 덩어리가 들어 있고 길이도 같아 CubeSkills 제안을 골랐어요. 지금 대표 공식은 끝의 D'를 맨 앞으로 옮긴 꼴이라 대안으로 남겨요.",
    chunks: [
      c("D'"),
      c("R U R' U'", TWIST),
      c("D"),
      c("R2 U' R U'"),
      c("R' U R' U"),
      c("R2"),
    ],
  },
  // Gb는 바로 앞 Gd와 짝으로 가르치려고 Gd 뒤에 둔다(Gc가 Ga 뒤에 오는 것과 같은 까닭)
  {
    id: "pll-gb",
    lesson: "pll-g",
    picture: "R' U' R U D' R2 U R' U R U' R U' R2 D",
    cubeSkills: "(F' U' F) (R2 u R' U) (R U' R u') R2'",
    alg: "D R' U' R U D' R2 U R' U R U' R U' R2",
    reason: "chunks",
    why: "바로 앞 Gd퍼뮤의 고른 공식을 수마다 '를 붙이고 뗀 것이라 짝으로 외워요(R2는 그대로). 지금 대표 공식은 이 공식의 맨 앞 D를 맨 뒤로 옮긴 꼴이라 대안으로 남겨요. CubeSkills 제안(F' U' F R2 u R' U R U' R u' R2)은 앞에서 배운 것으로 나뉘지 않아요.",
    chunks: [
      c("D", part("pll-gd", "flip")),
      c("R' U' R U", part("pll-gd", "flip")),
      c("D'", part("pll-gd", "flip")),
      c("R2 U R' U", part("pll-gd", "flip")),
      c("R U' R U'", part("pll-gd", "flip")),
      c("R2", part("pll-gd", "flip")),
    ],
  },
  // ── OLL: 엣지가 다 위를 볼 때(2단계 노란 면 일곱) ──
  ...(
    [
      [27, "R U R' U R U2 R'", "R U R' U R U2' R'", "수네"],
      [26, "R U2 R' U' R U' R'", "R U2 R' U' R U' R'", "안티수네"],
      [
        21,
        "R U2 R' U' R U R' U' R U' R'",
        "(R U2 R') (U' R U R') (U' R U' R')",
        "H 모양 공식",
      ],
      [
        22,
        "R U2 R2 U' R2 U' R2 U2 R",
        "R U2' R2' U' R2 U' R2' U2' R",
        "파이 모양 공식",
      ],
      [
        23,
        "R2 D' R U2 R' D R U2 R",
        "R2 D (R' U2 R) D' (R' U2 R')",
        "U 모양 공식",
      ],
      [24, "r U R' U' r' F R F'", "(r U R' U') (r' F R F')", "T 모양 공식"],
      [
        25,
        "F' r U R' U' r' F R",
        "y F' (r U R' U') r' F R",
        "나비넥타이 모양 공식",
      ],
    ] as const
  ).map(
    ([n, alg, cubeSkills, name]): LlPick => ({
      id: `oll-${n}`,
      lesson: "oll-ocll",
      picture: alg,
      cubeSkills,
      alg,
      reason: "2look",
      why: `2단계 노란 면 걸음에서 배운 ${name} 그대로예요.`,
      chunks: [c(alg, whole(`2look-oll-${n}`))],
    }),
  ),
  // ── OLL: T·네모·C·W ──
  {
    id: "oll-45",
    lesson: "oll-tscw",
    picture: "F R U R' U' F'",
    cubeSkills: "F (R U R' U') F'",
    alg: "F R U R' U' F'",
    reason: "2look",
    why: "2단계 노란 십자 걸음의 가로줄 공식 그대로예요.",
    chunks: [c("F R U R' U' F'", whole("2look-oll-line"))],
  },
  {
    id: "oll-33",
    lesson: "oll-tscw",
    picture: "R U R' U' R' F R F'",
    cubeSkills: "(R U R' U') (R' F R F')",
    alg: "R U R' U' R' F R F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. R U R' U'와 R' F R F' 두 덩어리를 이어 친 것이에요.",
    chunks: [c("R U R' U'", TWIST), c("R' F R F'", HAMMER)],
  },
  {
    id: "oll-6",
    lesson: "oll-tscw",
    picture: "r U2 R' U' R U' r'",
    cubeSkills: "(r U2 R' U' R U' r')",
    alg: "r U2 R' U' R U' r'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 안티수네의 첫 수와 끝 수를 두 층 r로 바꾼 것이에요.",
    chunks: [c("r U2 R' U' R U' r'", whole("2look-oll-26", "wide"))],
  },
  {
    id: "oll-5",
    lesson: "oll-tscw",
    picture: "l' U2 L U L' U l",
    cubeSkills: "(r' U2' R U R' U r)",
    alg: "r' U2 R U R' U r",
    reason: "chunks",
    why: "CubeSkills 제안은 바로 앞 OLL 6의 수마다 '를 붙이고 뗀 것이라 짝으로 외워요. 지금 대표 공식(l' U2 L U L' U l)은 왼손 공식이라 대안으로 남겨요.",
    chunks: [c("r' U2 R U R' U r", whole("oll-6", "flip"))],
  },
  {
    id: "oll-34",
    lesson: "oll-tscw",
    picture: "R U R2 U' R' F R U R U' F'",
    cubeSkills: "(R U R2' U') (R' F R U) R U' F'",
    alg: "R U R2 U' R' F R U R U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [c("R U R2 U'"), c("R' F R U"), c("R U' F'")],
  },
  {
    id: "oll-46",
    lesson: "oll-tscw",
    picture: "R' U' R' F R F' U R",
    cubeSkills: "R' U' (R' F R F') U R",
    alg: "R' U' R' F R F' U R",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. R' F R F' 덩어리 앞뒤에 R' U'와 그 거꾸로 U R을 둘렀어요.",
    chunks: [c("R' U'"), c("R' F R F'", HAMMER), c("U R")],
  },
  {
    id: "oll-38",
    lesson: "oll-tscw",
    picture: "R U R' U R U' R' U' R' F R F'",
    cubeSkills: "(R U R' U) (R U' R' U') (R' F R F')",
    alg: "R U R' U R U' R' U' R' F R F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 끝 네 수가 R' F R F' 덩어리예요.",
    chunks: [c("R U R' U"), c("R U' R' U'"), c("R' F R F'", HAMMER)],
  },
  {
    id: "oll-36",
    lesson: "oll-tscw",
    picture: "L' U' L U' L' U L U L F' L' F",
    cubeSkills: "(R' U' R U') (R' U R U) l U' R' U x",
    alg: "R' U' R U' R' U R U l U' R' U x",
    reason: "chunks",
    why: "CubeSkills 제안의 앞 여덟 수는 바로 앞 OLL 38의 앞 여덟 수에서 '를 붙이고 뗀 것이에요. 지금 대표 공식은 OLL 38을 왼손으로 친 것이라 대안으로 남겨요.",
    chunks: [
      c("R' U' R U'", part("oll-38", "flip")),
      c("R' U R U", part("oll-38", "flip")),
      c("l U' R' U x"),
    ],
  },
  // ── OLL: 코너만 맞음·P ──
  {
    id: "oll-28",
    lesson: "oll-ccp",
    picture: "r U R' U' M U R U' R'",
    cubeSkills: "(r U R' U') M (U R U' R')",
    alg: "r U R' U' M U R U' R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. R U R' U'의 첫 수를 r로 바꾼 덩어리, M, 그리고 ㄱ자 공식 가운데 덩어리예요.",
    chunks: [
      c("r U R' U'", part("2look-oll-line", "wide")),
      c("M"),
      c("U R U' R'", TWIST_BACK),
    ],
  },
  {
    id: "oll-57",
    lesson: "oll-ccp",
    picture: "R U R' U' M' U R U' r'",
    cubeSkills: "(R U R' U') M' (U R U' r')",
    alg: "R U R' U' M' U R U' r'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 바로 앞 OLL 28과 같은 꼴로 r의 자리와 M의 방향만 달라요.",
    chunks: [
      c("R U R' U'", TWIST),
      c("M'"),
      c("U R U' r'", part("2look-oll-l", "wide")),
    ],
  },
  {
    id: "oll-44",
    lesson: "oll-ccp",
    picture: "F U R U' R' F'",
    cubeSkills: "f (R U R' U') f'",
    alg: "F U R U' R' F'",
    reason: "2look",
    why: "2단계 노란 십자 걸음의 ㄱ자 공식 그대로예요. CubeSkills 제안 f R U R' U' f'는 2단계 점 공식의 뒤 절반이라 대안으로 둬요.",
    chunks: [c("F U R U' R' F'", whole("2look-oll-l"))],
  },
  {
    id: "oll-43",
    lesson: "oll-ccp",
    picture: "F' U' L' U L F",
    cubeSkills: "y R' U' F' U F R",
    alg: "R' U' F' U F R",
    reason: "cubeskills",
    why: "지금 대표 공식은 ㄱ자 공식을 왼손으로 친 것이고 CubeSkills 제안은 오른손 공식이에요. 어느 쪽도 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요. 앞의 y는 윗면 돌리기로 바꿔 쥐어요.",
    chunks: [c("R'"), c("U' F' U F"), c("R")],
  },
  {
    id: "oll-31",
    lesson: "oll-ccp",
    picture: "R' U' F U R U' R' F' R",
    cubeSkills: "(R' U' F) (U R U' R') F' R",
    alg: "R' U' F U R U' R' F' R",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데가 ㄱ자 공식 가운데 덩어리예요.",
    chunks: [c("R' U' F"), c("U R U' R'", TWIST_BACK), c("F' R")],
  },
  {
    id: "oll-32",
    lesson: "oll-ccp",
    picture: "L U F' U' L' U L F L'",
    cubeSkills: "R U B' (U' R' U) (R B R')",
    alg: "R U B' U' R' U R B R'",
    reason: "cubeskills",
    why: "지금 대표 공식은 OLL 31을 왼손으로 친 것이에요. 어느 쪽도 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요.",
    chunks: [c("R U B'"), c("U' R' U"), c("R B R'")],
  },
  // ── OLL: 가로줄·물고기 ──
  {
    id: "oll-51",
    lesson: "oll-ifish",
    picture: "F U R U' R' U R U' R' F'",
    cubeSkills: "f (R U R' U') (R U R' U') f'",
    alg: "f R U R' U' R U R' U' f'",
    reason: "cubeskills",
    why: "두 공식 모두 아는 덩어리를 두 번 되풀이해요(지금 대표 공식은 ㄱ자 공식의 가운데를 두 번, CubeSkills 제안은 점 공식 뒤 절반의 가운데 R U R' U'를 두 번). 갈리지 않아 CubeSkills 제안을 골랐어요.",
    chunks: [c("f"), c("R U R' U'", TWIST), c("R U R' U'", TWIST), c("f'")],
  },
  {
    id: "oll-56",
    lesson: "oll-ifish",
    picture: "r' U' r U' R' U R U' R' U R r' U r",
    cubeSkills: "r' U' r (U' R' U R) (U' R' U R) r' U r",
    alg: "r' U' r U' R' U R U' R' U R r' U r",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 네 수짜리 덩어리가 두 번 되풀이되고, 앞뒤의 r' U' r와 r' U r가 둘러싸요.",
    chunks: [c("r' U' r"), c("U' R' U R"), c("U' R' U R"), c("r' U r")],
  },
  {
    id: "oll-52",
    lesson: "oll-ifish",
    picture: "R U R' U R U' B U' B' R'",
    cubeSkills: "(R' U' R U' R' U) y' (R' U R) B",
    alg: "R' U' R U' R' U y' R' U R B",
    reason: "cubeskills",
    why: "어느 쪽도 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요. 지금 대표 공식은 대안으로 남겨요.",
    chunks: [c("R' U' R U' R' U"), c("y'"), c("R' U R B")],
  },
  {
    id: "oll-55",
    lesson: "oll-ifish",
    picture: "R' F R U R U' R2 F' R2 U' R' U R U R'",
    cubeSkills: "y (R' F R U) (R U' R2' F') R2 U' R' (U R U R')",
    alg: "R' F R U R U' R2 F' R2 U' R' U R U R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요(앞의 y는 윗면 돌리기로 바꿔 쥐어요).",
    chunks: [c("R' F R U"), c("R U' R2 F'"), c("R2 U' R'"), c("U R U R'")],
  },
  {
    id: "oll-9",
    lesson: "oll-ifish",
    picture: "R U R' U' R' F R2 U R' U' F'",
    cubeSkills: "(R U R' U') R' F (R2 U R' U') F'",
    alg: "R U R' U' R' F R2 U R' U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 첫 네 수가 R U R' U' 덩어리예요.",
    chunks: [c("R U R' U'", TWIST), c("R' F"), c("R2 U R' U'"), c("F'")],
  },
  {
    id: "oll-10",
    lesson: "oll-ifish",
    picture: "R U R' U R' F R F' R U2 R'",
    cubeSkills: "(R U R' U) (R' F R F') (R U2' R')",
    alg: "R U R' U R' F R F' R U2 R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데가 R' F R F' 덩어리예요.",
    chunks: [c("R U R' U"), c("R' F R F'", HAMMER), c("R U2 R'")],
  },
  {
    id: "oll-35",
    lesson: "oll-ifish",
    picture: "R U2 R2 F R F' R U2 R'",
    cubeSkills: "(R U2') (R2' F R F') (R U2' R')",
    alg: "R U2 R2 F R F' R U2 R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 R2 F R F'는 R'와 R' F R F' 덩어리를 붙여 친 것이에요.",
    chunks: [c("R U2"), c("R2 F R F'"), c("R U2 R'")],
  },
  {
    id: "oll-37",
    lesson: "oll-ifish",
    picture: "F R' F' R U R U' R'",
    cubeSkills: "F (R U' R' U') (R U R' F')",
    alg: "F R' F' R U R U' R'",
    reason: "chunks",
    why: "지금 대표 공식은 앞 강의 OLL 33을 거꾸로 친 것이라(R' F R F'의 거꾸로, ㄱ자 공식 가운데 덩어리) 그대로 둬요. CubeSkills 제안은 앞에서 배운 덩어리로 나뉘지 않아요.",
    chunks: [
      c("F R' F' R", part("oll-33", "inverse")),
      c("U R U' R'", TWIST_BACK),
    ],
  },
  // ── OLL: 기사·어색한 모양 ──
  {
    id: "oll-16",
    lesson: "oll-knight",
    picture: "r U r' R U R' U' r U' r'",
    cubeSkills: "(r U r') (R U R' U') (r U' r')",
    alg: "r U r' R U R' U' r U' r'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데가 R U R' U' 덩어리이고 r U r'로 흐트러뜨렸다가 r U' r'로 되돌려요.",
    chunks: [c("r U r'"), c("R U R' U'", TWIST), c("r U' r'")],
  },
  {
    id: "oll-15",
    lesson: "oll-knight",
    picture: "l' U' l L' U' L U l' U l",
    cubeSkills: "(r' U' r) (R' U' R U) (r' U r)",
    alg: "r' U' r R' U' R U r' U r",
    reason: "chunks",
    why: "CubeSkills 제안은 바로 앞 OLL 16의 수마다 '를 붙이고 뗀 것이라 짝으로 외워요. 지금 대표 공식은 OLL 16을 왼손으로 친 것이라 대안으로 남겨요.",
    chunks: [
      c("r' U' r", part("oll-16", "flip")),
      c("R' U' R U", part("oll-16", "flip")),
      c("r' U r", part("oll-16", "flip")),
    ],
  },
  {
    id: "oll-13",
    lesson: "oll-knight",
    picture: "F U R U' R2 F' R U R U' R'",
    cubeSkills: "(r U' r') (U' r U r') y' (R' U R)",
    alg: "r U' r' U' r U r' y' R' U R",
    reason: "cubeskills",
    why: "어느 쪽도 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요. 지금 대표 공식(CubeSkills의 대안)은 대안으로 남겨요.",
    chunks: [c("r U' r'"), c("U' r U r'"), c("y'"), c("R' U R")],
  },
  {
    id: "oll-14",
    lesson: "oll-knight",
    picture: "R' F R U R' F' R F U' F'",
    cubeSkills: "(R' F R) (U R' F' R) (F U' F')",
    alg: "R' F R U R' F' R F U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [c("R' F R"), c("U R' F' R"), c("F U' F'")],
  },
  {
    id: "oll-29",
    lesson: "oll-knight",
    picture: "R U R' U' R U' R' F' U' F R U R'",
    cubeSkills: "y (R U R' U') (R U' R') (F' U' F) (R U R')",
    alg: "R U R' U' R U' R' F' U' F R U R'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요(앞의 y는 윗면 돌리기로 바꿔 쥐어요). 첫 네 수가 R U R' U' 덩어리예요.",
    chunks: [c("R U R' U'", TWIST), c("R U' R'"), c("F' U' F"), c("R U R'")],
  },
  {
    id: "oll-30",
    lesson: "oll-knight",
    picture: "F R' F R2 U' R' U' R U R' F2",
    cubeSkills: "y' F U (R U2 R' U') (R U2 R' U') F'",
    alg: "F U R U2 R' U' R U2 R' U' F'",
    reason: "chunks",
    why: "CubeSkills 제안은 안티수네의 앞 절반 R U2 R' U'를 두 번 되풀이하고 F U와 F'로 둘러싸 골랐어요(앞의 y'는 윗면 돌리기로 바꿔 쥐어요). 지금 대표 공식은 대안으로 남겨요.",
    chunks: [
      c("F U"),
      c("R U2 R' U'", part("2look-oll-26")),
      c("R U2 R' U'", part("2look-oll-26")),
      c("F'"),
    ],
  },
  {
    id: "oll-41",
    lesson: "oll-knight",
    picture: "R U R' U R U2 R' F R U R' U' F'",
    cubeSkills: "(R U R' U R U2' R') F (R U R' U') F'",
    alg: "R U R' U R U2 R' F R U R' U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 2단계에서 배운 수네와 가로줄 공식을 이어 친 것이에요.",
    chunks: [
      c("R U R' U R U2 R'", whole("2look-oll-27")),
      c("F R U R' U' F'", whole("2look-oll-line")),
    ],
  },
  {
    id: "oll-42",
    lesson: "oll-knight",
    picture: "R' U' R U' R' U2 R F R U R' U' F'",
    cubeSkills: "(R' U' R U' R' U2 R) F (R U R' U') F'",
    alg: "R' U' R U' R' U2 R F R U R' U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 앞 일곱 수는 수네의 수마다 '를 붙이고 뗀 것이고, 뒤는 가로줄 공식이에요.",
    chunks: [
      c("R' U' R U' R' U2 R", whole("2look-oll-27", "flip")),
      c("F R U R' U' F'", whole("2look-oll-line")),
    ],
  },
  // ── OLL: L ──
  {
    id: "oll-48",
    lesson: "oll-l",
    picture: "F R U R' U' R U R' U' F'",
    cubeSkills: "F (R U R' U') (R U R' U') F'",
    alg: "F R U R' U' R U R' U' F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가로줄 공식의 가운데 R U R' U'를 두 번 친 것이에요.",
    chunks: [c("F"), c("R U R' U'", TWIST), c("R U R' U'", TWIST), c("F'")],
  },
  {
    id: "oll-47",
    lesson: "oll-l",
    picture: "R' U' R' F R F' R' F R F' U R",
    cubeSkills: "F' (L' U' L U) (L' U' L U) F",
    alg: "R' U' R' F R F' R' F R F' U R",
    reason: "chunks",
    why: "지금 대표 공식은 R' F R F' 덩어리를 두 번 되풀이하고 R' U'와 U R로 둘러싸 그대로 둬요. CubeSkills 제안은 OLL 48을 왼손으로 친 것이라 앞에서 배운 덩어리가 아니에요.",
    chunks: [
      c("R' U'"),
      c("R' F R F'", HAMMER),
      c("R' F R F'", HAMMER),
      c("U R"),
    ],
  },
  {
    id: "oll-49",
    lesson: "oll-l",
    picture: "r U' r2 U r2 U r2 U' r",
    cubeSkills: "r U' r2' U r2 U r2' U' r",
    alg: "r U' r2 U r2 U r2 U' r",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 r2와 U가 번갈아 되풀이돼요.",
    chunks: [c("r U'"), c("r2 U r2 U r2"), c("U' r")],
  },
  {
    id: "oll-50",
    lesson: "oll-l",
    picture: "r' U r2 U' r2 U' r2 U r'",
    cubeSkills: "r' U r2 U' r2' U' r2 U r'",
    alg: "r' U r2 U' r2 U' r2 U r'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 바로 앞 OLL 49의 수마다 '를 붙이고 뗀 것이에요.",
    chunks: [
      c("r' U", part("oll-49", "flip")),
      c("r2 U' r2 U' r2", part("oll-49", "flip")),
      c("U r'", part("oll-49", "flip")),
    ],
  },
  {
    id: "oll-54",
    lesson: "oll-l",
    picture: "r U2 R' U' R U R' U' R U' r'",
    cubeSkills: "(r U R' U) (R U' R' U) R U2' r'",
    alg: "r U R' U R U' R' U R U2 r'",
    reason: "cubeskills",
    why: "두 공식 모두 앞에서 배운 덩어리로 나뉘지 않아 CubeSkills 제안을 골랐어요. 다음 OLL 53의 CubeSkills 제안과 수마다 '만 다른 짝이에요. 지금 대표 공식은 대안으로 남겨요.",
    chunks: [c("r U R' U"), c("R U' R' U"), c("R U2 r'")],
  },
  {
    id: "oll-53",
    lesson: "oll-l",
    picture: "l' U2 L U L' U' L U L' U l",
    cubeSkills: "(r' U' R U') (R' U R U') R' U2 r",
    alg: "r' U' R U' R' U R U' R' U2 r",
    reason: "chunks",
    why: "CubeSkills 제안은 바로 앞 OLL 54의 수마다 '를 붙이고 뗀 것이라 짝으로 외워요. 지금 대표 공식은 왼손 공식이라 대안으로 남겨요.",
    chunks: [
      c("r' U' R U'", part("oll-54", "flip")),
      c("R' U R U'", part("oll-54", "flip")),
      c("R' U2 r", part("oll-54", "flip")),
    ],
  },
  // ── OLL: 번개 ──
  {
    id: "oll-7",
    lesson: "oll-bolt",
    picture: "r U R' U R U2 r'",
    cubeSkills: "(r U R' U R U2' r')",
    alg: "r U R' U R U2 r'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 수네의 첫 수와 끝 수를 두 층 r로 바꾼 것이에요.",
    chunks: [c("r U R' U R U2 r'", whole("2look-oll-27", "wide"))],
  },
  {
    id: "oll-8",
    lesson: "oll-bolt",
    picture: "l' U' L U' L' U2 l",
    cubeSkills: "(r' U' R U' R' U2 r)",
    alg: "r' U' R U' R' U2 r",
    reason: "chunks",
    why: "CubeSkills 제안은 바로 앞 OLL 7의 수마다 '를 붙이고 뗀 것이라 짝으로 외워요. 지금 대표 공식은 OLL 7을 왼손으로 친 것이라 대안으로 남겨요.",
    chunks: [c("r' U' R U' R' U2 r", whole("oll-7", "flip"))],
  },
  {
    id: "oll-11",
    lesson: "oll-bolt",
    picture: "r U R' U R' F R F' R U2 r'",
    cubeSkills: "r' (R2 U R' U R U2 R') U M'",
    alg: "r U R' U R' F R F' R U2 r'",
    reason: "chunks",
    why: "지금 대표 공식은 앞 강의 OLL 10의 첫 수와 끝 수를 두 층 r로 바꾼 것이고 R' F R F' 덩어리가 들어 있어 그대로 둬요. CubeSkills 제안은 r'·M을 섞어 수네를 끼운 꼴이에요.",
    chunks: [
      c("r U R' U", part("oll-10", "wide")),
      c("R' F R F'", HAMMER),
      c("R U2 r'", part("oll-10", "wide")),
    ],
  },
  {
    id: "oll-12",
    lesson: "oll-bolt",
    picture: "M' R' U' R U' R' U2 R U' M",
    cubeSkills: "M' (R' U' R U' R' U2 R) U' M",
    alg: "M' R' U' R U' R' U2 R U' M",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데 일곱 수는 수네의 수마다 '를 붙이고 뗀 것이에요(OLL 42의 앞 일곱 수와 같아요).",
    chunks: [
      c("M'"),
      c("R' U' R U' R' U2 R", whole("2look-oll-27", "flip")),
      c("U' M"),
    ],
  },
  {
    id: "oll-39",
    lesson: "oll-bolt",
    picture: "L F' L' U' L U F U' L'",
    cubeSkills: "(L F') (L' U' L U) F U' L'",
    alg: "L F' L' U' L U F U' L'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요.",
    chunks: [c("L F'"), c("L' U' L U"), c("F U' L'")],
  },
  {
    id: "oll-40",
    lesson: "oll-bolt",
    picture: "R' F R U R' U' F' U R",
    cubeSkills: "(R' F) (R U R' U') F' U R",
    alg: "R' F R U R' U' F' U R",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 가운데가 R U R' U' 덩어리예요.",
    chunks: [c("R' F"), c("R U R' U'", TWIST), c("F' U R")],
  },
  // ── OLL: 점 ──
  {
    id: "oll-2",
    lesson: "oll-dot",
    picture: "r U r' U2 r U2 R' U2 R U' r'",
    cubeSkills: "F (R U R' U') F' f (R U R' U') f'",
    alg: "F R U R' U' F' f R U R' U' f'",
    reason: "2look",
    why: "2단계 노란 십자 걸음의 점 공식 그대로이고 CubeSkills 제안과도 같아요. 지금 대표 공식은 대안으로 남겨요.",
    chunks: [
      c("F R U R' U' F'", whole("2look-oll-line")),
      c("f R U R' U' f'", part("2look-oll-dot")),
    ],
  },
  {
    id: "oll-1",
    lesson: "oll-dot",
    picture: "R U2 R2 F R F' U2 R' F R F'",
    cubeSkills: "(R U2') (R2' F R F') U2' (R' F R F')",
    alg: "R U2 R2 F R F' U2 R' F R F'",
    reason: "same",
    why: "사이트와 CubeSkills가 같아요. 앞 여섯 수는 앞 강의 OLL 35의 앞 여섯 수 그대로이고 끝이 R' F R F' 덩어리예요.",
    chunks: [
      c("R U2 R2 F R F'", part("oll-35")),
      c("U2"),
      c("R' F R F'", HAMMER),
    ],
  },
  {
    id: "oll-3",
    lesson: "oll-dot",
    picture: "r' R2 U R' U r U2 r' U M'",
    cubeSkills: "f (R U R' U') f' U' F (R U R' U') F'",
    alg: "f R U R' U' f' U' F R U R' U' F'",
    reason: "chunks",
    why: "CubeSkills 제안은 점 공식의 뒤 절반과 가로줄 공식을 U' 하나를 사이에 두고 이어 친 것이라 골랐어요(사이트 대안이기도 해요). 지금 대표 공식은 대안으로 남겨요.",
    chunks: [
      c("f R U R' U' f'", part("2look-oll-dot")),
      c("U'"),
      c("F R U R' U' F'", whole("2look-oll-line")),
    ],
  },
  {
    id: "oll-4",
    lesson: "oll-dot",
    picture: "M U' r U2 r' U' R U' R' M'",
    cubeSkills: "f (R U R' U') f' U F (R U R' U') F'",
    alg: "f R U R' U' f' U F R U R' U' F'",
    reason: "chunks",
    why: "OLL 3과 같은 꼴로 사이의 U'만 U로 바꾼 것이라 골랐어요(사이트 대안이기도 해요). 지금 대표 공식은 대안으로 남겨요.",
    chunks: [
      c("f R U R' U' f'", part("2look-oll-dot")),
      c("U"),
      c("F R U R' U' F'", whole("2look-oll-line")),
    ],
  },
  {
    id: "oll-17",
    lesson: "oll-dot",
    picture: "F R' F' R2 r' U R U' R' U' M'",
    cubeSkills: "(R U R' U) (R' F R F') U2' (R' F R F')",
    alg: "R U R' U R' F R F' U2 R' F R F'",
    reason: "chunks",
    why: "CubeSkills 제안은 R' F R F' 덩어리를 두 번 되풀이하고 앞 네 수는 OLL 10의 앞 네 수 그대로라 골랐어요(사이트 대안이기도 해요). 지금 대표 공식은 대안으로 남겨요.",
    chunks: [
      c("R U R' U", part("oll-10")),
      c("R' F R F'", HAMMER),
      c("U2"),
      c("R' F R F'", HAMMER),
    ],
  },
  {
    id: "oll-18",
    lesson: "oll-dot",
    picture: "r U R' U R U2 r2 U' R U' R' U2 r",
    cubeSkills: "y R U2' (R2' F R F') U2' M' (U R U' r')",
    alg: "r U R' U R U2 r2 U' R U' R' U2 r",
    reason: "chunks",
    why: "지금 대표 공식은 앞 강의 OLL 7과 OLL 8을 이어 친 것이라 그대로 둬요(가운데 r2는 7의 끝 r'와 8의 첫 r'를 붙인 것, CubeSkills도 대안으로 이렇게 나눠 적었어요).",
    chunks: [
      c("r U R' U R U2", part("oll-7")),
      c("r2"),
      c("U' R U' R' U2 r", part("oll-8")),
    ],
  },
  {
    id: "oll-19",
    lesson: "oll-dot",
    picture: "r' R U R U R' U' M' R' F R F'",
    cubeSkills: "M U (R U R' U') M' (R' F R F')",
    alg: "M U R U R' U' M' R' F R F'",
    reason: "chunks",
    why: "지금 대표 공식과 같은 수예요. 첫 두 수 r' R를 한 수 M으로 적은 CubeSkills 꼴로 쓰면 R U R' U'와 R' F R F' 두 덩어리가 바로 보여요.",
    chunks: [c("M U"), c("R U R' U'", TWIST), c("M'"), c("R' F R F'", HAMMER)],
  },
  {
    id: "oll-20",
    lesson: "oll-dot",
    picture: "r U R' U' M2 U R U' R' U' M'",
    cubeSkills: "M U (R U R' U') M2' (U R U' r')",
    alg: "M U R U R' U' M2 U R U' r'",
    reason: "cubeskills",
    why: "두 공식 모두 R U R' U' 덩어리와 앞 강의 OLL 28·57에서 본 끝 덩어리가 들어 있어 갈리지 않아 CubeSkills 제안을 골랐어요. 바로 앞 OLL 19와 앞 여섯 수가 같아요. 지금 대표 공식(CubeSkills의 대안)은 대안으로 남겨요.",
    chunks: [
      c("M U"),
      c("R U R' U'", TWIST),
      c("M2"),
      c("U R U' r'", part("oll-57")),
    ],
  },
];

const h = (auf: UpTurn, look: string, grip: string, after?: UpTurn): LlHold =>
  after === undefined ? { auf, look, grip } : { auf, after, look, grip };

/**
 * 알아보는 법·쥐는 법(앞쪽 기준). 「위를 보는」은 노란 스티커가 윗면에 있는 것, 「앞면 윗줄 왼쪽 두 스티커」는 앞에서 볼 때다.
 * `auf`는 그림 모양에서 이 쥐는 법이 되게 하는 윗면 돌리기라, 쥐는 법 글과 함께 시험이 엔진으로 맞춰 본다
 */
export const LL_HOLDS: Record<string, LlHold> = {
  // PLL: 엣지만
  "pll-ua": h(
    "",
    "옆면 하나만 윗줄 셋이 같은 색이고, 나머지 엣지 블럭 셋이 돌아요.",
    "윗줄 셋이 같은 색인 옆면을 뒤에 두고 쥐어요. 그러면 앞 엣지 블럭의 옆면 스티커가 오른쪽 옆면 헤드라이트 색이라, 그 엣지 블럭은 오른쪽으로 가요.",
    "",
  ),
  "pll-ub": h(
    "",
    "Ua퍼뮤처럼 옆면 하나만 윗줄 셋이 같은 색이고, 엣지 블럭 셋이 반대로 돌아요.",
    "윗줄 셋이 같은 색인 옆면을 뒤에 두고 쥐어요. 그러면 앞 엣지 블럭의 옆면 스티커가 왼쪽 옆면 헤드라이트 색이라, 그 엣지 블럭은 왼쪽으로 가요.",
    "",
  ),
  "pll-h": h(
    "",
    "네 옆면 모두 헤드라이트이고, 마주 보는 엣지 블럭끼리 두 쌍이 맞바뀌어 있어요(가운데 스티커가 맞은편 옆면 헤드라이트 색).",
    "어느 쪽으로 쥐어도 돼요.",
    "",
  ),
  "pll-z": h(
    "",
    "네 옆면 모두 헤드라이트이고, 이웃한 엣지 블럭끼리 두 쌍이 맞바뀌어 있어요(가운데 스티커가 이웃한 옆면 헤드라이트 색).",
    "맞바뀐 두 쌍이 앞·왼쪽 엣지 블럭끼리와 오른쪽·뒤 엣지 블럭끼리가 되게 쥐어요.",
    "",
  ),
  // PLL: 코너만
  "pll-aa": h(
    "",
    "엣지 블럭 넷은 서로 맞아 있고 헤드라이트는 한 옆면에만 있어요. 헤드라이트를 뒤에 두면 앞면 윗줄 왼쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 뒤에 두고 쥐어요.",
    "",
  ),
  "pll-ab": h(
    "",
    "Aa퍼뮤처럼 엣지 블럭 넷은 서로 맞아 있고 헤드라이트는 한 옆면에만 있어요. 헤드라이트를 오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 오른쪽에 두고 쥐어요.",
    "",
  ),
  "pll-e": h(
    "",
    "헤드라이트가 하나도 없고 엣지 블럭 넷은 서로 맞아 있어요(코너 블럭 두 쌍이 맞바뀜).",
    "앞-왼쪽 코너 블럭의 앞면 스티커가 왼쪽 엣지 블럭의 옆면 스티커와 같은 색이 되게 쥐어요.",
    "",
  ),
  // PLL: 이웃한 코너
  "pll-t": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 앞면·뒷면 모두 윗줄의 왼쪽 면 쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-jb": h(
    "",
    "한 옆면 윗줄 셋이 같은 색이고, 그 옆면을 왼쪽에 두면 앞면 윗줄 오른쪽 두 스티커가 같은 색이에요.",
    "윗줄 셋이 같은 색인 옆면을 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-f": h(
    "",
    "한 옆면 윗줄 셋이 같은 색이고, 그 옆면을 왼쪽에 두면 앞면과 뒷면 윗줄은 세 스티커가 모두 달라요.",
    "윗줄 셋이 같은 색인 옆면을 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-ja": h(
    "U'",
    "한 옆면 윗줄 셋이 같은 색이고, 그 옆면을 앞에 두면 오른쪽 면 윗줄의 앞면 쪽 두 스티커가 같은 색이에요.",
    "윗줄 셋이 같은 색인 옆면을 앞에 두고 쥐어요.",
    "",
  ),
  "pll-ra": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 앞면 윗줄 왼쪽 두 스티커만 같은 색이고 뒷면 윗줄은 세 스티커가 모두 달라요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-rb": h(
    "U'",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 앞에 두면 왼쪽 면 윗줄의 앞면 쪽 두 스티커만 같은 색이에요.",
    "헤드라이트를 앞에 두고 쥐어요.",
    "U'",
  ),
  // PLL: 대각선 코너
  "pll-y": h(
    "",
    "헤드라이트가 없고, 같은 색 두 스티커가 두 옆면에 하나씩 있는데 서로 다른 코너 블럭에 붙어 있어요.",
    "앞면 윗줄 왼쪽 두 스티커와 오른쪽 면 윗줄의 뒷면 쪽 두 스티커가 같은 색이 되게 쥐어요.",
    "",
  ),
  "pll-v": h(
    "",
    "헤드라이트가 없고, 같은 색 두 스티커가 한 코너 블럭을 사이에 두고 두 옆면에 붙어 있어요.",
    "같은 색 두 스티커가 둘러싼 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-na": h(
    "",
    "헤드라이트가 없고, 네 옆면 모두 같은 색 두 스티커가 있어요. 각 옆면을 마주 보면 오른쪽 두 스티커예요.",
    "어느 쪽으로 쥐어도 돼요.",
    "",
  ),
  "pll-nb": h(
    "",
    "Na처럼 네 옆면 모두 같은 색 두 스티커가 있는데, 각 옆면을 마주 보면 왼쪽 두 스티커예요.",
    "어느 쪽으로 쥐어도 돼요.",
    "",
  ),
  // PLL: G
  "pll-ga": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 앞면 윗줄 오른쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-gb": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 오른쪽 면 윗줄의 뒷면 쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-gc": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 뒷면 윗줄의 오른쪽 면 쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  "pll-gd": h(
    "",
    "헤드라이트가 한 옆면에 있고, 헤드라이트를 왼쪽에 두면 오른쪽 면 윗줄의 앞면 쪽 두 스티커가 같은 색이에요.",
    "헤드라이트를 왼쪽에 두고 쥐어요.",
    "",
  ),
  // OLL: 엣지가 다 위를 볼 때
  "oll-27": h(
    "",
    "엣지 블럭은 다 위를 보고 위를 보는 노란 코너 블럭이 하나예요. 그 코너 블럭을 앞-왼쪽에 두면 앞-오른쪽 코너 블럭의 노랑이 앞을 봐요(수네 모양).",
    "위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
  ),
  "oll-26": h(
    "",
    "엣지 블럭은 다 위를 보고 위를 보는 노란 코너 블럭이 하나예요. 그 코너 블럭을 뒤-오른쪽에 두면 앞-왼쪽 코너 블럭의 노랑이 앞을 봐요(안티수네 모양).",
    "위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  ),
  "oll-21": h(
    "",
    "위를 보는 노란 코너 블럭이 없고, 마주 보는 두 옆면에 노란 스티커가 둘씩 있어요(H 모양).",
    "노란 스티커가 둘씩 있는 옆면을 앞과 뒤에 두고 쥐어요.",
  ),
  "oll-22": h(
    "",
    "위를 보는 노란 코너 블럭이 없고, 윗줄 양 끝이 노란 옆면이 하나뿐이에요(파이 모양).",
    "윗줄 양 끝이 노란 옆면을 왼쪽에 두고 쥐어요.",
  ),
  "oll-23": h(
    "",
    "위를 보는 노란 코너 블럭 둘이 이웃하고, 그 맞은편 옆면은 윗줄 양 끝이 노래요(U 모양).",
    "윗줄 양 끝이 노란 옆면을 뒤에 두고 쥐어요.",
  ),
  "oll-24": h(
    "",
    "위를 보는 노란 코너 블럭 둘이 이웃하고, 나머지 두 코너 블럭의 노랑이 앞과 뒤를 봐요(T 모양).",
    "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  ),
  "oll-25": h(
    "",
    "위를 보는 노란 코너 블럭 둘이 대각선에 있어요(나비넥타이 모양).",
    "위를 보는 노란 코너 블럭을 앞-왼쪽과 뒤-오른쪽에 두고, 앞-오른쪽 코너 블럭의 노랑이 앞을 보게 쥐어요.",
  ),
  // OLL: T·네모·C·W
  "oll-45": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭 둘이 그 한쪽 끝에 붙어 T 모양이에요. 나머지 두 코너 블럭의 노랑은 같은 옆면을 봐요.",
    "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  ),
  "oll-33": h(
    "",
    "OLL 45와 같은 T 모양인데, 나머지 두 코너 블럭의 노랑이 앞과 뒤를 봐요.",
    "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  ),
  "oll-6": h(
    "",
    "위를 보는 노랑이 엣지 블럭 둘·코너 블럭 하나·센터 블럭으로 네모를 이뤄요. 네모를 뒤-오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 네모를 뒤-오른쪽에 두고 쥐어요.",
  ),
  "oll-5": h(
    "U2",
    "OLL 6과 같은 네모 모양인데, 네모를 앞-오른쪽에 두면 뒷면 윗줄의 왼쪽 면 쪽 두 스티커가 노래요.",
    "노란 네모를 앞-오른쪽에 두고 쥐어요.",
  ),
  "oll-34": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭 둘이 한쪽 옆에 붙어 C 모양이에요. 나머지 두 코너 블럭의 노랑은 왼쪽과 오른쪽을 봐요.",
    "위를 보는 노란 코너 블럭 둘을 앞에 두고 쥐어요.",
  ),
  "oll-46": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭 둘이 한쪽 옆에 붙어 C 모양이에요. 나머지 두 코너 블럭이 있는 옆면은 윗줄 셋이 다 노래요.",
    "위를 보는 노란 코너 블럭 둘을 왼쪽에 두고 쥐어요.",
  ),
  "oll-38": h(
    "",
    "위를 보는 노랑이 계단처럼 이어진 W 모양이에요(코너 블럭·엣지 블럭·엣지 블럭·코너 블럭).",
    "위를 보는 노란 코너 블럭이 뒤-오른쪽과 앞-왼쪽에 오고, 오른쪽 면 윗줄 앞쪽 두 스티커가 노랗게 쥐어요.",
  ),
  "oll-36": h(
    "U2",
    "OLL 38을 거울에 비춘 W 모양이에요.",
    "위를 보는 노란 코너 블럭이 뒤-왼쪽과 앞-오른쪽에 오고, 오른쪽 면 윗줄 뒤쪽 두 스티커가 노랗게 쥐어요.",
  ),
  // OLL: 코너만 맞음·P
  "oll-28": h(
    "",
    "코너 블럭 넷은 다 위를 보고, 이웃한 엣지 블럭 둘만 뒤집혀 있어요.",
    "뒤집힌 엣지 블럭 둘을 오른쪽과 앞에 두고 쥐어요.",
  ),
  "oll-57": h(
    "",
    "코너 블럭 넷은 다 위를 보고, 마주 보는 엣지 블럭 둘이 뒤집혀 있어요.",
    "뒤집힌 엣지 블럭 둘을 앞과 뒤에 두고 쥐어요.",
  ),
  "oll-44": h(
    "",
    "노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 노랑이 P 모양이에요. 노란 엣지 블럭을 뒤와 왼쪽에 두면 오른쪽 면 윗줄 셋이 다 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요.",
  ),
  "oll-43": h(
    "U'",
    "OLL 44와 같은 P 모양인데, 노란 엣지 블럭을 뒤와 왼쪽에 두면 앞면 윗줄 셋이 다 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요.",
  ),
  "oll-31": h(
    "",
    "P 모양인데, 노란 엣지 블럭을 뒤와 오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 오른쪽에 두고 쥐어요.",
  ),
  "oll-32": h(
    "U2",
    "P 모양인데, 노란 엣지 블럭을 앞과 오른쪽에 두면 뒷면 윗줄의 왼쪽 면 쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 앞과 오른쪽에 두고 쥐어요.",
  ),
  // OLL: 가로줄·물고기
  "oll-51": h(
    "U2",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭이 없어요. 가로줄 양 끝의 두 옆면 가운데 한쪽만 윗줄 양 끝이 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 윗줄 양 끝이 노란 옆면을 왼쪽에 두고 쥐어요.",
  ),
  "oll-56": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭이 없어요. 가로줄 양 끝 두 옆면에 노란 스티커가 둘씩 있어요.",
    "가로줄을 왼쪽-오른쪽으로 두고 쥐어요.",
  ),
  "oll-52": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭이 없어요. 가로줄 옆 한 옆면의 윗줄 셋이 다 노래요.",
    "가로줄을 앞-뒤로 두고, 윗줄 셋이 노란 옆면을 오른쪽에 두고 쥐어요.",
  ),
  "oll-55": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭이 없어요. 가로줄 양옆 두 옆면의 윗줄이 셋 다 노래요.",
    "가로줄을 왼쪽-오른쪽으로 두고 쥐어요.",
  ),
  "oll-9": h(
    "",
    "노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 노란 코너 블럭이 그 맞은편에 하나 있어요(물고기 모양). 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요(위를 보는 코너 블럭은 앞-오른쪽).",
  ),
  "oll-10": h(
    "",
    "OLL 9와 같은 물고기 모양인데, 노란 엣지 블럭을 앞과 왼쪽에 두면 뒷면 윗줄의 왼쪽 면 쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 앞과 왼쪽에 두고 쥐어요(위를 보는 코너 블럭은 뒤-오른쪽).",
  ),
  "oll-35": h(
    "",
    "노란 네모와 그 대각선 코너 블럭 하나가 위를 봐요. 네모를 앞-오른쪽에 두면 왼쪽 면과 뒷면 윗줄 가운데 스티커가 노래요.",
    "노란 네모를 앞-오른쪽에 두고 쥐어요.",
  ),
  "oll-37": h(
    "",
    "OLL 35처럼 노란 네모와 대각선 코너 블럭 하나가 위를 보는데, 네모를 뒤-왼쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 네모를 뒤-왼쪽에 두고 쥐어요.",
  ),
  // OLL: 기사·어색한 모양
  "oll-16": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭이 하나예요(기사 모양). 그 코너 블럭을 뒤-오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  ),
  "oll-15": h(
    "U2",
    "기사 모양인데, 위를 보는 노란 코너 블럭을 앞-오른쪽에 두면 앞면 윗줄은 가운데만 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 앞-오른쪽에 두고 쥐어요.",
  ),
  "oll-13": h(
    "",
    "기사 모양인데, 위를 보는 노란 코너 블럭을 앞-왼쪽에 두면 앞면 윗줄 오른쪽 두 스티커가 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
  ),
  "oll-14": h(
    "",
    "기사 모양인데, 위를 보는 노란 코너 블럭을 앞-오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 앞-오른쪽에 두고 쥐어요.",
  ),
  "oll-29": h(
    "",
    "노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 노란 코너 블럭 둘이 ㄱ자 맞은편 한 옆면에 이웃해 있어요(어색한 모양). 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요(위를 보는 코너 블럭 둘은 오른쪽).",
  ),
  "oll-30": h(
    "",
    "어색한 모양인데, 노란 엣지 블럭을 뒤와 왼쪽에 두면 위를 보는 코너 블럭 둘이 앞에 있고 오른쪽 면 윗줄 뒤쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요(위를 보는 코너 블럭 둘은 앞).",
  ),
  "oll-41": h(
    "",
    "어색한 모양인데, 노란 엣지 블럭을 뒤와 왼쪽에 두면 위를 보는 코너 블럭 둘이 앞에 있고 뒷면 윗줄 양 끝이 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요(위를 보는 코너 블럭 둘은 앞).",
  ),
  "oll-42": h(
    "",
    "어색한 모양인데, 노란 엣지 블럭을 왼쪽과 앞에 두면 위를 보는 코너 블럭 둘이 뒤에 있고 앞면 윗줄 양 끝이 노래요.",
    "노란 엣지 블럭 둘을 왼쪽과 앞에 두고 쥐어요(위를 보는 코너 블럭 둘은 뒤).",
  ),
  // OLL: L
  "oll-48": h(
    "",
    "노란 엣지 블럭 둘이 ㄱ자이고 위를 보는 노란 코너 블럭이 없어요(L 모양). ㄱ자를 뒤와 왼쪽에 두면 왼쪽 면 윗줄 양 끝과 앞면 윗줄 오른쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에 두고 쥐어요.",
  ),
  "oll-47": h(
    "",
    "L 모양인데, ㄱ자를 뒤와 오른쪽에 두면 오른쪽 면 윗줄 양 끝과 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 오른쪽에 두고 쥐어요.",
  ),
  "oll-49": h(
    "",
    "L 모양인데, ㄱ자를 뒤와 오른쪽에 두면 왼쪽 면 윗줄 셋이 다 노랗고 앞면 윗줄 오른쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 오른쪽에 두고 쥐어요.",
  ),
  "oll-50": h(
    "",
    "L 모양인데, ㄱ자를 앞과 오른쪽에 두면 왼쪽 면 윗줄 셋이 다 노랗고 뒷면 윗줄의 오른쪽 면 쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 앞과 오른쪽에 두고 쥐어요.",
  ),
  "oll-54": h(
    "U",
    "L 모양인데, ㄱ자를 뒤와 오른쪽에 두면 왼쪽 면 윗줄 셋이 다 노랗고 오른쪽 면 윗줄 양 끝이 노래요.",
    "노란 엣지 블럭 둘을 뒤와 오른쪽에 두고 쥐어요.",
  ),
  "oll-53": h(
    "U",
    "L 모양인데, ㄱ자를 앞과 오른쪽에 두면 왼쪽 면 윗줄 셋이 다 노랗고 오른쪽 면 윗줄 양 끝이 노래요.",
    "노란 엣지 블럭 둘을 앞과 오른쪽에 두고 쥐어요.",
  ),
  // OLL: 번개
  "oll-7": h(
    "",
    "노란 엣지 블럭 둘이 ㄱ자이고, 위를 보는 노란 코너 블럭 하나가 ㄱ자 한 끝에 이어져 번개처럼 비스듬해요. 앞면 윗줄 오른쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에, 위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
  ),
  "oll-8": h(
    "U2",
    "번개 모양인데 OLL 7과 거울로 놓여요. 앞면 윗줄 왼쪽 끝만 노래요.",
    "노란 엣지 블럭 둘을 왼쪽과 앞에, 위를 보는 노란 코너 블럭을 뒤-왼쪽에 두고 쥐어요.",
  ),
  "oll-11": h(
    "",
    "번개 모양인데, 노란 엣지 블럭을 뒤와 왼쪽에 두면 위를 보는 코너 블럭이 뒤-오른쪽에 있고 앞면 윗줄 오른쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 왼쪽에, 위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  ),
  "oll-12": h(
    "",
    "번개 모양인데, 노란 엣지 블럭을 뒤와 오른쪽에 두면 위를 보는 코너 블럭이 뒤-왼쪽에 있고 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "노란 엣지 블럭 둘을 뒤와 오른쪽에, 위를 보는 노란 코너 블럭을 뒤-왼쪽에 두고 쥐어요.",
  ),
  "oll-39": h(
    "",
    "노란 엣지 블럭 둘이 가로줄이고 위를 보는 노란 코너 블럭 둘이 대각선에 있어 큰 번개처럼 보여요. 앞면 윗줄은 가운데만 노래요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 뒤-오른쪽과 앞-왼쪽에 두고 쥐어요.",
  ),
  "oll-40": h(
    "",
    "OLL 39를 거울에 비춘 큰 번개예요.",
    "가로줄을 왼쪽-오른쪽으로, 위를 보는 노란 코너 블럭을 뒤-왼쪽과 앞-오른쪽에 두고 쥐어요.",
  ),
  // OLL: 점
  "oll-2": h(
    "U'",
    "위를 보는 노랑이 센터 블럭뿐이고(점), 한 옆면만 윗줄 셋이 다 노래요.",
    "윗줄 셋이 노란 옆면을 왼쪽에 두고 쥐어요.",
  ),
  "oll-1": h(
    "",
    "점이고, 마주 보는 두 옆면의 윗줄이 셋 다 노래요.",
    "윗줄 셋이 노란 옆면을 왼쪽과 오른쪽에 두고 쥐어요.",
  ),
  "oll-3": h(
    "U'",
    "위를 보는 노랑이 센터 블럭과 코너 블럭 하나예요. 그 코너 블럭을 앞-오른쪽에 두면 앞면 윗줄은 가운데만 노래요.",
    "위를 보는 노란 코너 블럭을 앞-오른쪽에 두고 쥐어요.",
  ),
  "oll-4": h(
    "U'",
    "OLL 3처럼 센터 블럭과 코너 블럭 하나가 위를 보는데, 그 코너 블럭을 뒤-오른쪽에 두면 앞면 윗줄 왼쪽 두 스티커가 노래요.",
    "위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  ),
  "oll-17": h(
    "U2",
    "위를 보는 노랑이 센터 블럭과 대각선 코너 블럭 둘이에요.",
    "위를 보는 노란 코너 블럭을 뒤-왼쪽과 앞-오른쪽에 두고, 왼쪽 면 윗줄 앞쪽 두 스티커가 노랗게 쥐어요.",
  ),
  "oll-18": h(
    "",
    "위를 보는 노랑이 센터 블럭과 이웃한 코너 블럭 둘이고, 그 맞은편 옆면 윗줄이 셋 다 노래요.",
    "위를 보는 노란 코너 블럭 둘을 뒤에 두고 쥐어요.",
  ),
  "oll-19": h(
    "",
    "위를 보는 노랑이 센터 블럭과 이웃한 코너 블럭 둘이고, 코너 블럭 둘의 맞은편 옆면 윗줄은 가운데만 노래요.",
    "위를 보는 노란 코너 블럭 둘을 뒤에 두고 쥐어요.",
  ),
  "oll-20": h(
    "",
    "코너 블럭 넷이 다 위를 보고 엣지 블럭 넷이 모두 뒤집혀 있어요(X 모양).",
    "어느 쪽으로 쥐어도 돼요.",
  ),
};

/** 고른 공식과 쥐는 법을 합친 경우 하나(강·열람 표가 쓸 꼴) */
export type LlCase = LlPick & LlHold;

export const LL_CASES: LlCase[] = LL_PICKS.map((p) => {
  const hold = LL_HOLDS[p.id];
  if (!hold) throw new Error(`쥐는 법 없음: ${p.id}`);
  return { ...p, ...hold };
});
