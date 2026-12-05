// ZZ(COLL·EPLL) 해법의 COLL 42경우에서 가르칠 공식 고르기(고정 규칙 1절 「모든 경우」, docs/47 16-60).
// COLL은 엣지 블럭 방향이 다 맞은(윗면 노란 십자) 큐브에서 코너 블럭 넷의 방향과 자리를 한 번에 맞추는 공식이다. 끝나면
// 위 층 엣지 블럭 자리만 남는다(EPLL, 2단계 엣지 자리 공식 넷).
//
// 출처
// - CubeSkills 「COLL Algorithms (Corners and Orientation of Last Layer)」(Feliks Zemdegs·Andy Klise), 2026-12-02 받아 읽음:
//   https://cubeskills.com/uploads/pdf/tutorials/coll-algorithms.pdf
//   모양 일곱(Sune·Anti-Sune·L·T·U·Pi·H)에 40경우, 경우마다 제안 공식 하나와 「괄호는 외우기 쉽게 덩어리를 나눈 것」.
//   `cubeSkills`는 그 공식을 괄호·y까지 그대로 옮긴 것이다. 어느 그림이 어느 경우인지는 글로 읽히지 않아 공식을 엔진으로
//   돌려 경우를 갈랐다(시험 `zz-coll-lessons.test.ts`가 40 + 2가 서로 다른 42경우인지 본다).
// - 코너 방향이 다 맞은 두 경우(이웃한 코너 블럭 둘·대각선 코너 블럭 둘을 바꿈)는 CubeSkills 표에 없다. 엣지 블럭 방향을 지키며 코너
//   블럭만 맞추면 되니 2단계 코너 자리 걸음의 T퍼뮤·Y퍼뮤 그대로다(`algs-2look.ts`).
// - SpeedSolving 위키 COLL 쪽·speedcubedb는 막혀(403) 읽지 못했다(확인 안 함).
//
// 고르는 기준(고정 규칙 1절, CFOP 전체 OLL·PLL과 같다, docs/57 4절): ① 앞에서 배운 공식 그대로(2단계 노란 면 일곱·코너 자리
// 둘, 3×3 처음 맞추기 「코너 자리」 공식) ② 앞에서 배운 덩어리로 나뉘거나 되풀이가 보이는 것 ③ 그 밖에는 CubeSkills 제안.
// CubeSkills 공식 앞의 y·y'·y2는 빼고 윗면 돌리기(`pre`)로 쥔다(위 층만 보면 같은 일이다). 손가락으로 치기 편한지는 보지 않는다.
// 덩어리 `R U R' U'`·`R' F R F'`에는 이름을 붙이지 않는다(사용자가 정하는 중).
//
// 알아보는 법: 모양마다 2단계 노란 면 걸음과 같은 방향으로 쥐고(`COLL_SHAPES` hold), 옆면 윗줄 양 끝 스티커(코너 블럭의 옆
// 스티커) 가운데 같은 색인 두 스티커·맞은편 색인 두 스티커로 여섯 경우를 가른다(`spot`). 시험이 엔진으로 그 모양에서 정말
// 그런지, 같은 모양의 다른 경우는 그렇지 않은지 본다.
import { ro, subj, topic, wa } from "@/lib/josa";
import type { ChunkFrom, LlChunk, PickReason } from "./full-ll-picks";

/** 모양(묶음 강). 차례는 CubeSkills 표의 차례(수네 → 안티수네 → L → T → U → Pi → H), 맨 앞은 코너 방향이 다 맞은 둘 */
export const COLL_SHAPES = [
  {
    key: "coll-o",
    name: "윗면이 다 노랑",
    hold: "",
  },
  {
    key: "coll-s",
    name: "수네 모양",
    hold: "위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요.",
  },
  {
    key: "coll-as",
    name: "안티수네 모양",
    hold: "위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
  },
  {
    key: "coll-l",
    name: "나비넥타이 모양",
    hold: "위를 보는 노란 코너 블럭을 앞-왼쪽과 뒤-오른쪽에, 노랑이 앞을 보는 코너 블럭을 앞-오른쪽에 두고 쥐어요.",
  },
  {
    key: "coll-t",
    name: "T 모양",
    hold: "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
  },
  {
    key: "coll-u",
    name: "U 모양",
    hold: "위를 보는 노란 코너 블럭 둘을 앞에 두고 쥐어요.",
  },
  {
    key: "coll-pi",
    name: "파이 모양",
    hold: "윗줄 양 끝이 노란 옆면을 왼쪽에 두고 쥐어요.",
  },
  {
    key: "coll-h",
    name: "H 모양",
    hold: "노란 스티커가 둘씩 있는 옆면을 앞과 뒤에 두고 쥐어요.",
  },
] as const;
export type CollKey = (typeof COLL_SHAPES)[number]["key"];

/**
 * 옆면 윗줄 양 끝 스티커(코너 블럭의 옆 스티커). 앞면은 왼→오른, 오른쪽 면은 앞→뒤, 왼쪽 면은 뒤→앞, 뒷면은 앞에서 볼 때의
 * 왼쪽·오른쪽으로 부른다
 */
export const ENDS = {
  앞왼: "앞면 왼쪽 끝",
  앞오: "앞면 오른쪽 끝",
  오앞: "오른쪽 면 앞쪽 끝",
  오뒤: "오른쪽 면 뒤쪽 끝",
  뒤오: "뒷면 오른쪽 끝",
  뒤왼: "뒷면 왼쪽 끝",
  왼뒤: "왼쪽 면 뒤쪽 끝",
  왼앞: "왼쪽 면 앞쪽 끝",
} as const;
export type End = keyof typeof ENDS;

/**
 * 알아보는 법의 조건 하나: 두 스티커가 같은 색(same)·같지 않음(differ)·맞은편 색(opposite, 빨강↔주황·초록↔파랑).
 * 같은 옆면의 양 끝이 같은 색이면 그 옆면이 헤드라이트다
 */
export interface SpotRule {
  kind: "same" | "differ" | "opposite";
  a: End;
  b: End;
}

export interface CollPick {
  id: string;
  lesson: CollKey;
  /** 열람 표·강 글의 이름 */
  name: string;
  /** CubeSkills 제안 공식 그대로(괄호·y 포함). 코너 방향이 다 맞은 둘은 빈 글 */
  cubeSkills: string;
  /** 고른 공식(윗면 돌리기 없이, 훈련 자료의 대표 공식) */
  alg: string;
  reason: PickReason;
  why: string;
  /** 덩어리(이으면 `alg`와 같은 일을 한다. 앞뒤 덩어리 사이 R' R'처럼 합쳐 치는 곳은 나눠 적는다) */
  chunks: LlChunk[];
  /** 알아보는 쥔 모양(모양 쥐는 법)에서 공식 앞에 칠 윗면 돌리기(엔진으로 정함) */
  pre: "" | "U" | "U'" | "U2";
  /** 알아보는 법(쥔 모양에서). 시험이 엔진으로 본다 */
  spot: SpotRule[];
  /**
   * 알아보는 글을 가르는 차례대로 직접 쓴 것(파이·U·H 모양: 헤드라이트부터 차례로 닫는다). 없으면 `spot`에서 만든다.
   * 글이 말하는 조건은 모두 `spot`에도 있어야 한다
   */
  say?: string;
  /** 공식 짜임 한 문장 */
  plan: string;
  /** 덩어리마다 하는 일(덩어리 차례·수와 같게) */
  says: string[];
}

const c = (moves: string, from?: ChunkFrom): LlChunk =>
  from ? { moves, from } : { moves };
const whole = (ref: string, as: ChunkFrom["as"] = "same"): ChunkFrom => ({
  ref,
  as,
});
const part = (ref: string, as: ChunkFrom["as"] = "same"): ChunkFrom => ({
  ref,
  as,
  part: true,
});
const same = (a: End, b: End): SpotRule => ({ kind: "same", a, b });
const differ = (a: End, b: End): SpotRule => ({ kind: "differ", a, b });
const opp = (a: End, b: End): SpotRule => ({ kind: "opposite", a, b });

/** 2단계 가로줄 공식 안의 R U R' U' */
const TWIST = part("2look-oll-line");

export const COLL_PICKS: CollPick[] = [
  // ── 코너 방향이 다 맞음 ──
  {
    id: "coll-o-adj",
    lesson: "coll-o",
    name: "T퍼뮤",
    cubeSkills: "",
    alg: "R U R' U' R' F R2 U' R' U' R U R' F'",
    reason: "2look",
    why: "코너 블럭 방향이 다 맞고 헤드라이트가 한 면이면 2단계 코너 자리 걸음의 T퍼뮤 그대로예요. 엣지 블럭은 바뀌지만 방향은 그대로라 EPLL로 이어져요.",
    chunks: [
      c("R U R' U' R' F R2 U' R' U' R U R' F'", whole("2look-pll-headlights")),
    ],
    pre: "",
    spot: [same("왼뒤", "왼앞")],
    plan: "2단계 OLL·PLL 강의의 코너 자리 걸음에서 배운 T퍼뮤 그대로예요.",
    says: ["헤드라이트를 왼쪽에 두고 T퍼뮤를 쳐요."],
  },
  {
    id: "coll-o-diag",
    lesson: "coll-o",
    name: "Y퍼뮤",
    cubeSkills: "",
    alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    reason: "2look",
    why: "코너 블럭 방향이 다 맞고 헤드라이트가 없으면 2단계 코너 자리 걸음의 Y퍼뮤 그대로예요.",
    chunks: [
      c(
        "F R U' R' U' R U R' F' R U R' U' R' F R F'",
        whole("2look-pll-diagonal"),
      ),
    ],
    pre: "",
    spot: [
      differ("앞왼", "앞오"),
      differ("오앞", "오뒤"),
      differ("뒤오", "뒤왼"),
      differ("왼뒤", "왼앞"),
    ],
    plan: "2단계 OLL·PLL 강의의 코너 자리 걸음에서 배운 Y퍼뮤 그대로예요.",
    says: ["어느 쪽으로 쥐어도 돼요. Y퍼뮤를 쳐요."],
  },
  // ── 수네 모양 ──
  {
    id: "coll-s1",
    lesson: "coll-s",
    name: "수네 모양 1",
    cubeSkills: "R U R' U R U2' R'",
    alg: "R U R' U R U2 R'",
    reason: "2look",
    why: "2단계 노란 면 걸음의 수네 공식 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [c("R U R' U R U2 R'", whole("2look-oll-27"))],
    pre: "",
    spot: [same("앞왼", "오앞"), opp("앞왼", "왼뒤")],
    plan: "2단계에서 배운 수네 공식 그대로예요. 2단계에서는 노란 면을 만드는 공식이었는데, 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "수네 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-s3",
    lesson: "coll-s",
    name: "수네 모양 2",
    cubeSkills: "R U' L' U R' U' L",
    alg: "R U' L' U R' U' L",
    reason: "2look",
    why: "3×3 처음 맞추기 「코너 자리」 공식 U R U' L' U R' U' L에서 앞의 U만 뺀 것이고 CubeSkills 제안과도 같아요.",
    chunks: [c("R U' L' U R' U' L", whole("333-corner-place"))],
    pre: "",
    spot: [same("앞왼", "왼뒤"), opp("앞왼", "뒤오")],
    plan: "3×3 처음 맞추기에서 배운 「코너 자리」 공식 U R U' L' U R' U' L에서 맨 앞 U만 뺀 공식이에요. 처음 맞추기에서는 코너 블럭 셋의 자리를 돌렸는데, 그때 코너 블럭의 방향도 함께 돌아서 이 모양을 한 번에 맞춰요.",
    says: [
      "「코너 자리」 공식에서 앞 U를 뺀 일곱 수예요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-s4",
    lesson: "coll-s",
    name: "수네 모양 3",
    cubeSkills: "L' (R U R' U') L (U2 R U2' R')",
    alg: "L' R U R' U' L U2 R U2 R'",
    reason: "chunks",
    why: "R U R' U' 덩어리를 L'와 L 사이에 끼우고 U2 R U2 R'로 닫는 꼴이라 나눠 외우기 좋아요. CubeSkills 제안 그대로예요.",
    chunks: [c("L'"), c("R U R' U'", TWIST), c("L"), c("U2 R U2 R'")],
    pre: "",
    spot: [same("앞왼", "뒤오"), opp("앞왼", "왼뒤")],
    plan: "왼쪽 층을 L'로 내려 두고 R U R' U' 덩어리를 친 뒤 L로 되돌리고, U2 R U2 R'로 닫아요.",
    says: [
      "L'로 왼쪽 층을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요. 2단계 노란 십자 가로줄 공식 F R U R' U' F'의 가운데 덩어리와 같아요.",
      "L로 왼쪽 층을 되돌려요.",
      "U2 R U2 R'로 오른쪽 층을 올렸다 내려 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-s2",
    lesson: "coll-s",
    name: "수네 모양 4",
    cubeSkills: "F' (R U2' R' U2) R' F2 (R U R U') R' F'",
    alg: "F' R U2 R' U2 R' F2 R U R U' R' F'",
    reason: "cubeskills",
    why: "앞에서 배운 덩어리로 나뉘는 공식이 없어 CubeSkills 제안을 골랐어요. 앞면을 F' · F2 · F'로 돌려 한 바퀴를 채우는 것이 손잡이예요.",
    chunks: [c("F'"), c("R U2 R' U2"), c("R' F2"), c("R U R U' R'"), c("F'")],
    pre: "",
    spot: [same("앞왼", "왼뒤"), opp("앞왼", "오앞")],
    plan: "앞면은 처음 F', 가운데 F2, 끝 F'로 모두 한 바퀴를 돌아 제자리로 와요. 그 사이에 R U2 R' U2로 흐트러뜨리고 R U R U' R'로 오른쪽 층을 정리해요. 외워야 하는 공식이라 앞면 돌리기 셋(F' · F2 · F')을 손잡이로 삼아요.",
    says: [
      "F'로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U2 R' U2로 오른쪽 층을 올렸다 내리고 윗면을 반 바퀴 돌려요.",
      "R' F2로 오른쪽 층과 앞면을 돌려요.",
      "R U R U' R'예요. 오른쪽 층과 윗면을 번갈아 돌려요.",
      "F'로 앞면을 마저 돌려 한 바퀴를 채워요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-s5",
    lesson: "coll-s",
    name: "수네 모양 5",
    cubeSkills: "(L' U2 L U2') R (U' L' U L) R'",
    alg: "L' U2 L U2 R U' L' U L R'",
    reason: "cubeskills",
    why: "CubeSkills 제안 그대로예요. 왼쪽 층 덩어리 둘을 R과 R' 사이에 두는 꼴이에요.",
    chunks: [c("L' U2 L U2"), c("R"), c("U' L' U L"), c("R'")],
    pre: "",
    spot: [same("앞왼", "오앞"), opp("앞왼", "뒤오")],
    plan: "L' U2 L U2로 왼쪽 층을 내렸다 올리고, R로 오른쪽 층을 돌려 둔 채 U' L' U L을 친 뒤 R'로 되돌려요.",
    says: [
      "L' U2 L U2예요. 왼쪽 층을 내렸다 올려요.",
      "R로 오른쪽 층을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "U' L' U L로 왼쪽 층을 다시 내렸다 올려요.",
      "R'로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-s6",
    lesson: "coll-s",
    name: "수네 모양 6",
    cubeSkills: "y' (R U R' U) (R U' R D) (R' U' R D') R2'",
    alg: "R U R' U R U' R D R' U' R D' R2",
    reason: "cubeskills",
    why: "CubeSkills 제안에서 앞의 y'만 빼고 윗면 돌리기로 쥐어요. D와 D'가 짝을 이뤄요.",
    chunks: [c("R U R' U"), c("R U' R D"), c("R' U' R D'"), c("R2")],
    pre: "U'",
    spot: [same("앞왼", "뒤오"), opp("앞왼", "오앞")],
    plan: "수네 공식의 앞 네 수 R U R' U로 열고, D와 D'로 아랫면을 돌렸다 되돌린 뒤 R2로 닫아요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "수네 공식의 앞 네 수 R U R' U예요. 아래 두 층이 흐트러져요.",
      "R U' R 뒤 D로 아랫면을 돌려요.",
      "R' U' R 뒤 D'로 아랫면을 되돌려요.",
      "R2로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 안티수네 모양 ──
  {
    id: "coll-a1",
    lesson: "coll-as",
    name: "안티수네 모양 1",
    cubeSkills: "y R U2' R' U' R U' R'",
    alg: "R U2 R' U' R U' R'",
    reason: "2look",
    why: "2단계 노란 면 걸음의 안티수네 공식 그대로이고 CubeSkills 제안(y 뺌)과도 같아요.",
    chunks: [c("R U2 R' U' R U' R'", whole("2look-oll-26"))],
    pre: "",
    spot: [same("오뒤", "앞오"), opp("오뒤", "뒤왼")],
    plan: "2단계에서 배운 안티수네 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "안티수네 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-a3",
    lesson: "coll-as",
    name: "안티수네 모양 2",
    cubeSkills: "y2 L' U R U' L U R'",
    alg: "L' U R U' L U R'",
    reason: "2look",
    why: "3×3 처음 맞추기 「코너 자리」 공식의 거꾸로 L' U R U' L U R' U'에서 끝 U'만 뺀 것이고 CubeSkills 제안(y2 뺌)과도 같아요.",
    chunks: [c("L' U R U' L U R'", whole("333-corner-place-back"))],
    pre: "U",
    spot: [same("오뒤", "뒤왼"), opp("오뒤", "왼앞")],
    plan: "3×3 처음 맞추기에서 배운 「코너 자리」 공식의 거꾸로 L' U R U' L U R' U'에서 끝 U'만 뺀 공식이에요. 수네 모양 2의 공식을 거꾸로 친 것과 같아요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "「코너 자리」 공식의 거꾸로에서 끝 U'를 뺀 일곱 수예요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-a4",
    lesson: "coll-as",
    name: "안티수네 모양 3",
    cubeSkills: "y2 R (L' U' L U) R' (U2' L' U2 L)",
    alg: "R L' U' L U R' U2 L' U2 L",
    reason: "chunks",
    why: "수네 모양 3의 공식을 좌우 거울에 비춘 꼴(R ↔ L, 도는 방향 반대)이라 함께 외우기 좋아요. CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [c("R"), c("L' U' L U"), c("R'"), c("U2 L' U2 L")],
    pre: "U",
    spot: [same("오뒤", "왼앞"), opp("오뒤", "뒤왼")],
    plan: "수네 모양 3의 L' (R U R' U') L (U2 R U2 R')를 거울에 비춘 공식이에요. 오른쪽 층을 R로 돌려 두고 왼쪽 층 덩어리 L' U' L U를 친 뒤 R'로 되돌리고, U2 L' U2 L로 닫아요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "R로 오른쪽 층을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "L' U' L U예요. 수네 모양 3의 R U R' U'를 거울에 비춘 덩어리예요.",
      "R'로 오른쪽 층을 되돌려요.",
      "U2 L' U2 L로 왼쪽 층을 올렸다 내려 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-a5",
    lesson: "coll-as",
    name: "안티수네 모양 4",
    cubeSkills: "y2 (R U2 R' U2') L' (U R U' R') L",
    alg: "R U2 R' U2 L' U R U' R' L",
    reason: "chunks",
    why: "수네 모양 5의 공식을 거울에 비춘 꼴이에요. CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [c("R U2 R' U2"), c("L'"), c("U R U' R'"), c("L")],
    pre: "U",
    spot: [same("오뒤", "앞오"), opp("오뒤", "왼앞")],
    plan: "수네 모양 5의 (L' U2 L U2) R (U' L' U L) R'를 거울에 비춘 공식이에요. R U2 R' U2로 오른쪽 층을 내렸다 올리고, L'로 왼쪽 층을 돌려 둔 채 U R U' R'를 친 뒤 L로 되돌려요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "R U2 R' U2예요. 오른쪽 층을 내렸다 올려요.",
      "L'로 왼쪽 층을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "U R U' R'로 오른쪽 층을 다시 내렸다 올려요.",
      "L로 왼쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-a2",
    lesson: "coll-as",
    name: "안티수네 모양 5",
    cubeSkills: "(R U' R' U2) (R U' R' U2) (R' D' R) U (R' D R)",
    alg: "R U' R' U2 R U' R' U2 R' D' R U R' D R",
    reason: "chunks",
    why: "R U' R' U2를 두 번 되풀이하고, R' D' R와 그 거꾸로 R' D R 사이에 U를 끼운 꼴이라 외우기 쉬워요. CubeSkills 제안 그대로예요.",
    chunks: [
      c("R U' R' U2"),
      c("R U' R' U2"),
      c("R' D' R"),
      c("U"),
      c("R' D R"),
    ],
    pre: "U'",
    spot: [same("오뒤", "뒤왼"), opp("오뒤", "앞오")],
    plan: "R U' R' U2를 두 번 치고, R' D' R로 흐트러뜨린 뒤 U를 하나 끼우고 R' D R로 되돌려요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "R U' R' U2로 오른쪽 층을 올렸다 내리고 윗면을 반 바퀴 돌려요.",
      "R U' R' U2를 한 번 더 쳐요.",
      "R' D' R로 아랫면까지 돌려요. 아래 두 층이 흐트러져요.",
      "U로 윗면만 돌려요.",
      "R' D R로 앞 덩어리 R' D' R를 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-a6",
    lesson: "coll-as",
    name: "안티수네 모양 6",
    cubeSkills: "y (R' U' R U') (R' U R' D') (R U R' D) R2",
    alg: "R' U' R U' R' U R' D' R U R' D R2",
    reason: "chunks",
    why: "수네 모양 6의 공식에서 수마다 도는 방향을 반대로 바꾼 꼴이라 함께 외우기 좋아요. CubeSkills 제안(y 뺌) 그대로예요.",
    chunks: [c("R' U' R U'"), c("R' U R' D'"), c("R U R' D"), c("R2")],
    pre: "",
    spot: [same("오뒤", "왼앞"), opp("오뒤", "앞오")],
    plan: "수네 모양 6의 (R U R' U) (R U' R D) (R' U' R D') R2에서 수마다 도는 방향을 반대로 바꾼 공식이에요(R2는 그대로).",
    says: [
      "R' U' R U'예요. 아래 두 층이 흐트러져요.",
      "R' U R' 뒤 D'로 아랫면을 돌려요.",
      "R U R' 뒤 D로 아랫면을 되돌려요.",
      "R2로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 나비넥타이 모양(CubeSkills L) ──
  {
    id: "coll-l6",
    lesson: "coll-l",
    name: "나비넥타이 모양 1",
    cubeSkills: "F' (r U R' U') (r' F R)",
    alg: "F' r U R' U' r' F R",
    reason: "2look",
    why: "2단계 노란 면 걸음의 나비넥타이 공식 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [c("F' r U R' U' r' F R", whole("2look-oll-25"))],
    pre: "",
    spot: [same("오앞", "뒤왼"), same("뒤오", "왼앞")],
    plan: "2단계에서 배운 나비넥타이 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "나비넥타이 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-l5",
    lesson: "coll-l",
    name: "나비넥타이 모양 2",
    cubeSkills: "y' (F R' F' r) (U R U' r')",
    alg: "F R' F' r U R U' r'",
    reason: "cubeskills",
    why: "CubeSkills 제안에서 앞의 y'만 빼고 윗면 돌리기로 쥐어요. 네 수 덩어리 둘이에요.",
    chunks: [c("F R' F' r"), c("U R U' r'")],
    pre: "U'",
    spot: [same("오앞", "뒤왼"), same("앞왼", "오뒤")],
    plan: "F R' F' r로 열고 U R U' r'로 닫아요. r은 오른쪽 두 층을 함께 돌리는 수예요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "F R' F' 뒤 r로 오른쪽 두 층을 돌려요. 아래 두 층이 흐트러져요.",
      "U R U' 뒤 r'로 오른쪽 두 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-l3",
    lesson: "coll-l",
    name: "나비넥타이 모양 3",
    cubeSkills: "y' (R U2 R D) (R' U2 R D') R2'",
    alg: "R U2 R D R' U2 R D' R2",
    reason: "cubeskills",
    why: "CubeSkills 제안에서 앞의 y'만 빼고 윗면 돌리기로 쥐어요. D와 D'가 짝을 이뤄요.",
    chunks: [c("R U2 R D"), c("R' U2 R D'"), c("R2")],
    pre: "U'",
    spot: [same("오앞", "뒤오"), same("앞왼", "오뒤")],
    plan: "R U2 R 뒤 D로 아랫면을 돌리고, R' U2 R 뒤 D'로 되돌린 뒤 R2로 닫아요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "R U2 R 뒤 D로 아랫면을 돌려요. 아래 두 층이 흐트러져요.",
      "R' U2 R 뒤 D'로 아랫면을 되돌려요.",
      "R2로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-l4",
    lesson: "coll-l",
    name: "나비넥타이 모양 4",
    cubeSkills: "y2 (R' U2 R' D') (R U2 R' D) R2",
    alg: "R' U2 R' D' R U2 R' D R2",
    reason: "chunks",
    why: "바로 앞 나비넥타이 모양 3의 공식에서 수마다 도는 방향을 반대로 바꾼 꼴이에요. CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [c("R' U2 R' D'"), c("R U2 R' D"), c("R2")],
    pre: "U2",
    spot: [same("오앞", "앞왼"), same("오뒤", "뒤왼")],
    plan: "나비넥타이 모양 3의 (R U2 R D) (R' U2 R D') R2에서 수마다 도는 방향을 반대로 바꾼 공식이에요(R2는 그대로).",
    says: [
      "U2로 윗면을 반 바퀴 돌려 쥐어요.",
      "R' U2 R' 뒤 D'로 아랫면을 돌려요. 아래 두 층이 흐트러져요.",
      "R U2 R' 뒤 D로 아랫면을 되돌려요.",
      "R2로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-l1",
    lesson: "coll-l",
    name: "나비넥타이 모양 5",
    cubeSkills: "y (R U R' U) (R U' R' U) (R U' R' U) R U2' R'",
    alg: "R U R' U R U' R' U R U' R' U R U2 R'",
    reason: "chunks",
    why: "R U R' U로 열고 R U' R' U를 두 번 되풀이한 뒤 R U2 R'로 닫는 꼴이라 길어도 외우기 쉬워요. CubeSkills 제안(y 뺌) 그대로예요.",
    chunks: [c("R U R' U"), c("R U' R' U"), c("R U' R' U"), c("R U2 R'")],
    pre: "U",
    spot: [same("오앞", "앞왼"), same("뒤왼", "왼앞")],
    plan: "수네 공식의 앞 네 수 R U R' U로 열고, R U' R' U를 두 번 치고, 수네 공식처럼 R U2 R'로 닫아요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "수네 공식의 앞 네 수 R U R' U예요. 아래 두 층이 흐트러져요.",
      "R U' R' U예요. 앞 덩어리의 첫 U를 U'로 바꾼 꼴이에요.",
      "R U' R' U를 한 번 더 쳐요.",
      "R U2 R'로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-l2",
    lesson: "coll-l",
    name: "나비넥타이 모양 6",
    cubeSkills: "y' r U2' (R2' F R F') R U2' r'",
    alg: "r U2 R2 F R F' R U2 r'",
    reason: "chunks",
    why: "r U2 R'로 흐트러뜨리고 R' F R F' 덩어리를 친 뒤, 처음 덩어리를 거꾸로 친 R U2 r'로 되돌리는 꼴이에요. 이어 치는 R' R'는 R2로 한 번에 쳐요. CubeSkills 제안(y' 뺌) 그대로예요.",
    chunks: [c("r U2 R'"), c("R' F R F'"), c("R U2 r'")],
    pre: "U'",
    spot: [same("오앞", "뒤오"), same("오뒤", "뒤왼")],
    plan: "r U2 R'로 흐트러뜨리고, R' F R F' 덩어리를 친 뒤, r U2 R'를 거꾸로 친 R U2 r'로 되돌려요. 앞 두 덩어리 사이의 R' R'는 R2로 한 번에 쳐요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "r U2 R'예요. r은 오른쪽 두 층을 함께 돌리는 수예요. 아래 두 층이 흐트러져요.",
      "R' F R F' 덩어리예요. 앞 덩어리의 R'와 이어 쳐서 R2 F R F'가 돼요.",
      "R U2 r'로 처음 덩어리를 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── T 모양 ──
  {
    id: "coll-t6",
    lesson: "coll-t",
    name: "T 모양 1",
    cubeSkills: "y' (r U R' U') (r' F R F')",
    alg: "r U R' U' r' F R F'",
    reason: "2look",
    why: "2단계 노란 면 걸음의 T 모양 공식 그대로이고 CubeSkills 제안(y' 뺌)과도 같아요.",
    chunks: [c("r U R' U' r' F R F'", whole("2look-oll-24"))],
    pre: "",
    spot: [
      differ("오앞", "오뒤"),
      differ("왼뒤", "왼앞"),
      differ("앞오", "뒤오"),
      differ("앞오", "왼앞"),
      same("뒤오", "왼뒤"),
    ],
    say: "왼쪽 면도 오른쪽 면도 헤드라이트가 아니에요. 앞면 오른쪽 끝은 뒷면 오른쪽 끝·왼쪽 면 앞쪽 끝 어느 것과도 색이 달라요(뒷면 오른쪽 끝과 왼쪽 면 뒤쪽 끝이 같은 색이에요).",
    plan: "2단계에서 배운 T 모양 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "T 모양 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-t1",
    lesson: "coll-t",
    name: "T 모양 2",
    cubeSkills: "(R U2' R' U' R U' R2') (U2' R U R' U R)",
    alg: "R U2 R' U' R U' R2 U2 R U R' U R",
    reason: "chunks",
    why: "안티수네 공식을 치고, 이어서 안티수네 공식의 수마다 도는 방향을 반대로 바꾼 R' U2 R U R' U R을 치는 꼴이에요. 이어 치는 R' R'는 R2로 한 번에 쳐요. CubeSkills 제안 그대로예요.",
    chunks: [
      c("R U2 R' U' R U' R'", whole("2look-oll-26")),
      c("R' U2 R U R' U R", whole("2look-oll-26", "flip")),
    ],
    pre: "U",
    spot: [same("오앞", "오뒤"), differ("왼뒤", "왼앞")],
    plan: "2단계 안티수네 공식을 치고, 이어서 그 공식의 수마다 도는 방향을 반대로 바꾼 R' U2 R U R' U R을 쳐요. 두 덩어리 사이의 R' R'는 R2로 한 번에 쳐요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "안티수네 공식이에요. 아래 두 층이 돌아와요.",
      "안티수네 공식의 수마다 도는 방향을 반대로 바꾼 것이에요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-t3",
    lesson: "coll-t",
    name: "T 모양 3",
    cubeSkills: "(R' U R) U2' L' (R' U R U') L",
    alg: "R' U R U2 L' R' U R U' L",
    reason: "cubeskills",
    why: "CubeSkills 제안 그대로예요. L'와 L 사이에 R' U R U'를 끼우는 꼴이에요.",
    chunks: [c("R' U R U2"), c("L'"), c("R' U R U'"), c("L")],
    pre: "U",
    spot: [same("오앞", "오뒤"), same("왼뒤", "왼앞")],
    plan: "R' U R U2로 열고, L'로 왼쪽 층을 돌려 둔 채 R' U R U'를 친 뒤 L로 되돌려요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "R' U R U2로 오른쪽 층을 내렸다 올리고 윗면을 반 바퀴 돌려요.",
      "L'로 왼쪽 층을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R' U R U'로 오른쪽 층을 다시 내렸다 올려요. 첫 덩어리의 끝 U2를 U'로 바꾼 꼴이에요.",
      "L로 왼쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-t4",
    lesson: "coll-t",
    name: "T 모양 4",
    cubeSkills: "(R' U R2 D) (r' U2 r) (D' R2' U' R)",
    alg: "R' U R2 D r' U2 r D' R2 U' R",
    reason: "chunks",
    why: "R' U R2 D로 열고 가운데 r' U2 r을 친 뒤, 처음 덩어리를 거꾸로 친 D' R2 U' R로 되돌리는 꼴이에요. CubeSkills 제안 그대로예요.",
    chunks: [c("R' U R2 D"), c("r' U2 r"), c("D' R2 U' R")],
    pre: "U",
    spot: [differ("오앞", "오뒤"), same("왼뒤", "왼앞")],
    plan: "R' U R2 D로 흐트러뜨리고, r' U2 r을 친 뒤, 처음 덩어리를 거꾸로 친 D' R2 U' R로 되돌려요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "R' U R2 뒤 D로 아랫면을 돌려요. 아래 두 층이 흐트러져요.",
      "r' U2 r이에요. r은 오른쪽 두 층을 함께 돌리는 수예요.",
      "D' R2 U' R로 처음 덩어리를 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-t2",
    lesson: "coll-t",
    name: "T 모양 5",
    cubeSkills: "y2 F (R U R' U') (R U' R' U') (R U R' F')",
    alg: "F R U R' U' R U' R' U' R U R' F'",
    reason: "chunks",
    why: "2단계 가로줄 공식처럼 F와 F' 사이에 덩어리를 끼운 꼴이고, 첫 덩어리가 R U R' U'예요. CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [
      c("F"),
      c("R U R' U'", TWIST),
      c("R U' R' U'"),
      c("R U R'"),
      c("F'"),
    ],
    pre: "U'",
    spot: [
      differ("오앞", "오뒤"),
      differ("왼뒤", "왼앞"),
      same("앞오", "뒤오"),
    ],
    say: "왼쪽 면도 오른쪽 면도 헤드라이트가 아니에요. 앞면 오른쪽 끝과 뒷면 오른쪽 끝이 같은 색이에요.",
    plan: "2단계 노란 십자 가로줄 공식 F R U R' U' F'처럼 F로 열고 F'로 닫아요. 그 사이에 R U R' U', R U' R' U', R U R'를 쳐요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "R U' R' U'예요. 앞 덩어리의 U를 U'로 바꾼 꼴이에요.",
      "R U R'예요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-t5",
    lesson: "coll-t",
    name: "T 모양 6",
    cubeSkills: "y (l' U' L U) (R U' r' F)",
    alg: "l' U' L U R U' r' F",
    reason: "cubeskills",
    why: "CubeSkills 제안에서 앞의 y만 빼고 윗면 돌리기로 쥐어요. 네 수 덩어리 둘이에요.",
    chunks: [c("l' U' L U"), c("R U' r' F")],
    pre: "U2",
    spot: [
      differ("오앞", "오뒤"),
      differ("왼뒤", "왼앞"),
      same("앞오", "왼앞"),
    ],
    say: "왼쪽 면도 오른쪽 면도 헤드라이트가 아니에요. 앞면 오른쪽 끝과 왼쪽 면 앞쪽 끝이 같은 색이에요.",
    plan: "l' U' L U로 흐트러뜨리고 R U' r' F로 되돌려요. 외워야 하는 공식이지만, 두 덩어리가 네 수씩이고 왼쪽 두 층 l·L과 오른쪽 두 층 R·r을 한 번씩 써요. l은 왼쪽 두 층, r은 오른쪽 두 층을 함께 돌리는 수예요.",
    says: [
      "U2로 윗면을 반 바퀴 돌려 쥐어요.",
      "l' U' L U예요. 아래 두 층이 흐트러져요.",
      "R U' r' F로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── U 모양 ──
  {
    id: "coll-u4",
    lesson: "coll-u",
    name: "U 모양 1",
    cubeSkills: "R2' D' (R U2 R') D (R U2 R)",
    alg: "R2 D' R U2 R' D R U2 R",
    reason: "2look",
    why: "2단계 노란 면 걸음의 U 모양 공식 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [c("R2 D' R U2 R' D R U2 R", whole("2look-oll-23"))],
    pre: "",
    spot: [
      differ("앞왼", "앞오"),
      same("앞왼", "왼뒤"),
      differ("앞오", "오뒤"),
    ],
    say: "앞면에는 헤드라이트가 없어요. 앞면 왼쪽 끝은 왼쪽 면 뒤쪽 끝과 같은 색이고, 앞면 오른쪽 끝은 오른쪽 면 뒤쪽 끝과 색이 달라요.",
    plan: "2단계에서 배운 U 모양 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "U 모양 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-u3",
    lesson: "coll-u",
    name: "U 모양 2",
    cubeSkills: "y2 R2 D (R' U2 R) D' (R' U2 R')",
    alg: "R2 D R' U2 R D' R' U2 R'",
    reason: "chunks",
    why: "U 모양 1(2단계 U 모양 공식)의 수마다 도는 방향을 반대로 바꾼 꼴이에요(R2는 그대로). CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [c("R2 D R' U2 R D' R' U2 R'", whole("2look-oll-23", "flip"))],
    pre: "U2",
    spot: [
      differ("앞왼", "앞오"),
      same("앞오", "오뒤"),
      differ("앞왼", "왼뒤"),
    ],
    say: "앞면에는 헤드라이트가 없어요. 앞면 오른쪽 끝은 오른쪽 면 뒤쪽 끝과 같은 색이고, 앞면 왼쪽 끝은 왼쪽 면 뒤쪽 끝과 색이 달라요.",
    plan: "2단계 U 모양 공식 R2 D' R U2 R' D R U2 R에서 수마다 도는 방향을 반대로 바꾼 공식이에요(R2는 그대로).",
    says: [
      "U2로 윗면을 반 바퀴 돌려 쥐어요.",
      "U 모양 공식의 수마다 도는 방향을 반대로 바꿔 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-u6",
    lesson: "coll-u",
    name: "U 모양 3",
    cubeSkills: "(R' U2 R) F (U' R' U' R) U F'",
    alg: "R' U2 R F U' R' U' R U F'",
    reason: "cubeskills",
    why: "CubeSkills 제안 그대로예요. F와 F' 사이에 U' R' U' R U를 끼우는 꼴이에요.",
    chunks: [c("R' U2 R"), c("F"), c("U' R' U' R"), c("U F'")],
    pre: "",
    spot: [differ("앞왼", "앞오"), same("앞왼", "왼뒤"), same("앞오", "오뒤")],
    say: "앞면에는 헤드라이트가 없어요. 앞면 왼쪽 끝은 왼쪽 면 뒤쪽 끝과, 앞면 오른쪽 끝은 오른쪽 면 뒤쪽 끝과 같은 색이에요.",
    plan: "R' U2 R로 열고, F로 앞면을 돌려 둔 채 U' R' U' R을 친 뒤 U F'로 닫아요.",
    says: [
      "R' U2 R로 오른쪽 층을 내렸다 올려요. 아래 두 층이 흐트러져요.",
      "F로 앞면을 돌려 둬요.",
      "U' R' U' R로 오른쪽 층을 다시 내렸다 올려요.",
      "U F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-u1",
    lesson: "coll-u",
    name: "U 모양 4",
    cubeSkills: "y2 (R U R' U R U2' R2') (U' R U' R' U2 R)",
    alg: "R U R' U R U2 R2 U' R U' R' U2 R",
    reason: "chunks",
    why: "수네 공식을 치고, 이어서 수네 공식의 수마다 도는 방향을 반대로 바꾼 R' U' R U' R' U2 R을 치는 꼴이에요. 이어 치는 R' R'는 R2로 한 번에 쳐요. CubeSkills 제안(y2 뺌) 그대로예요.",
    chunks: [
      c("R U R' U R U2 R'", whole("2look-oll-27")),
      c("R' U' R U' R' U2 R", whole("2look-oll-27", "flip")),
    ],
    pre: "U2",
    spot: [same("앞왼", "앞오"), same("오뒤", "왼뒤")],
    say: "앞면이 헤드라이트예요. 오른쪽 면 뒤쪽 끝과 왼쪽 면 뒤쪽 끝이 같은 색이에요.",
    plan: "2단계 수네 공식을 치고, 이어서 그 공식의 수마다 도는 방향을 반대로 바꾼 R' U' R U' R' U2 R을 쳐요. 두 덩어리 사이의 R' R'는 R2로 한 번에 쳐요. T 모양 2가 안티수네 공식으로 같은 꼴이었어요.",
    says: [
      "U2로 윗면을 반 바퀴 돌려 쥐어요.",
      "수네 공식이에요. 아래 두 층이 돌아와요.",
      "수네 공식의 수마다 도는 방향을 반대로 바꾼 것이에요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-u5",
    lesson: "coll-u",
    name: "U 모양 5",
    cubeSkills: "R' F (R U' R' U') (R U R' F') (R U R' U') (R' F R F' R)",
    alg: "R' F R U' R' U' R U R' F' R U R' U' R' F R F' R",
    reason: "chunks",
    why: "길지만 뒤쪽이 R U R' U' 덩어리와 R' F R F' 덩어리로 이어져요. CubeSkills 제안 그대로예요.",
    chunks: [
      c("R' F"),
      c("R U' R' U'"),
      c("R U R' F'"),
      c("R U R' U'", TWIST),
      c("R' F R F'"),
      c("R"),
    ],
    pre: "",
    spot: [same("앞왼", "앞오"), opp("오앞", "오뒤"), opp("왼뒤", "왼앞")],
    say: "앞면이 헤드라이트예요. 오른쪽 면도 왼쪽 면도 양 끝이 맞은편 색이에요.",
    plan: "R' F로 열고 R U' R' U', R U R' F'로 앞면을 되돌린 뒤, R U R' U' 덩어리와 R' F R F' 덩어리를 이어 치고 R로 닫아요.",
    says: [
      "R' F로 오른쪽 층과 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U' R' U'로 오른쪽 층을 올렸다 내려요.",
      "R U R' F'로 앞면을 되돌려요.",
      "R U R' U' 덩어리예요.",
      "R' F R F' 덩어리예요.",
      "R로 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-u2",
    lesson: "coll-u",
    name: "U 모양 6",
    cubeSkills: "F (R U' R' U) (R U R' U) (R U' R' F')",
    alg: "F R U' R' U R U R' U R U' R' F'",
    reason: "chunks",
    why: "2단계 가로줄 공식처럼 F와 F' 사이에 네 수 덩어리를 끼운 꼴이에요. CubeSkills 제안 그대로예요.",
    chunks: [c("F"), c("R U' R' U"), c("R U R' U"), c("R U' R'"), c("F'")],
    pre: "",
    spot: [
      differ("앞왼", "앞오"),
      differ("앞왼", "왼뒤"),
      differ("앞오", "오뒤"),
      same("오앞", "왼앞"),
      same("오뒤", "왼뒤"),
    ],
    say: "앞면에는 헤드라이트가 없고, 앞면 양 끝은 옆면 뒤쪽 끝과 같은 색이 아니에요. 오른쪽 면과 왼쪽 면의 앞쪽 끝끼리, 뒤쪽 끝끼리 같은 색이에요.",
    plan: "2단계 가로줄 공식 F (R U R' U') F'처럼 F로 열고 F'로 닫아요. 그 사이에 R U' R' U, R U R' U, R U' R'를 쳐요.",
    says: [
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U' R' U예요. 오른쪽 층을 올렸다 내리는 R … R' 덩어리 셋 가운데 첫째예요.",
      "R U R' U예요. 첫째의 U'를 U로 바꾼 꼴이에요.",
      "R U' R'예요. 셋째는 끝 U 없이 F'로 이어요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── 파이 모양 ──
  {
    id: "coll-p1",
    lesson: "coll-pi",
    name: "파이 모양 1",
    cubeSkills: "R U2' R2' U' R2 U' R2' U2' R",
    alg: "R U2 R2 U' R2 U' R2 U2 R",
    reason: "2look",
    why: "2단계 노란 면 걸음의 파이 모양 공식 그대로이고 CubeSkills 제안과도 같아요.",
    chunks: [c("R U2 R2 U' R2 U' R2 U2 R", whole("2look-oll-22"))],
    pre: "",
    spot: [differ("오앞", "오뒤"), same("앞왼", "뒤왼")],
    say: "오른쪽 면에는 헤드라이트가 없어요. 앞면 왼쪽 끝과 뒷면 왼쪽 끝이 같은 색이에요.",
    plan: "2단계에서 배운 파이 모양 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "파이 모양 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-p6",
    lesson: "coll-pi",
    name: "파이 모양 2",
    cubeSkills: "y F (U R U' R') (U R U2' R') (U' R U R') F'",
    alg: "F U R U' R' U R U2 R' U' R U R' F'",
    reason: "chunks",
    why: "2단계 ㄱ자 공식 F (U R U' R') F'의 F와 F' 사이에 덩어리 둘을 더 끼운 꼴이에요. CubeSkills 제안(y 뺌) 그대로예요.",
    chunks: [
      c("F"),
      c("U R U' R'", part("2look-oll-l")),
      c("U R U2 R'"),
      c("U' R U R'"),
      c("F'"),
    ],
    pre: "U",
    spot: [same("오앞", "오뒤"), same("앞왼", "뒤왼")],
    say: "오른쪽 면이 헤드라이트예요. 앞면 왼쪽 끝과 뒷면 왼쪽 끝도 같은 색이에요.",
    plan: "2단계 ㄱ자 공식 F (U R U' R') F'처럼 F로 열고 F'로 닫아요. 그 사이에 U R U' R' 다음 U R U2 R', U' R U R'를 더 쳐요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "U R U' R'예요. 2단계 노란 십자 ㄱ자 공식 F U R U' R' F'의 가운데 덩어리와 같아요.",
      "U R U2 R'예요. 앞 덩어리의 U'를 U2로 바꾼 꼴이에요.",
      "U' R U R'예요. 첫 덩어리 U R U' R'에서 U와 U'를 맞바꾼 꼴이에요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-p2",
    lesson: "coll-pi",
    name: "파이 모양 3",
    cubeSkills: "(R U D') (R U R' D) (R2 U' R' U') R2' U2' R",
    alg: "R U D' R U R' D R2 U' R' U' R2 U2 R",
    reason: "cubeskills",
    why: "앞에서 배운 덩어리로 나뉘는 공식이 없어 CubeSkills 제안을 골랐어요. D'와 D가 짝을 이뤄요.",
    chunks: [c("R U D'"), c("R U R' D"), c("R2 U' R' U'"), c("R2 U2 R")],
    pre: "",
    spot: [same("오앞", "오뒤"), differ("앞왼", "뒤왼")],
    say: "오른쪽 면이 헤드라이트예요. 앞면 왼쪽 끝과 뒷면 왼쪽 끝은 색이 달라요.",
    plan: "R U 뒤 D'로 아랫면을 돌려 두고, R U R' 뒤 D로 되돌린 다음 R2 U' R' U'와 R2 U2 R로 닫아요.",
    says: [
      "R U 뒤 D'로 아랫면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U R' 뒤 D로 아랫면을 되돌려요.",
      "R2 U' R' U'로 오른쪽 층을 다시 돌려요.",
      "R2 U2 R로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-p5",
    lesson: "coll-pi",
    name: "파이 모양 4",
    cubeSkills: "y' (R U R' U) F' (R U2' R' U2') (R' F R)",
    alg: "R U R' U F' R U2 R' U2 R' F R",
    reason: "cubeskills",
    why: "CubeSkills 제안에서 앞의 y'만 빼고 윗면 돌리기로 쥐어요. 수네 공식의 앞 네 수로 열어요.",
    chunks: [c("R U R' U"), c("F'"), c("R U2 R' U2"), c("R' F R")],
    pre: "U'",
    spot: [
      differ("오앞", "오뒤"),
      differ("앞왼", "뒤왼"),
      same("앞왼", "오뒤"),
      same("오앞", "뒤왼"),
    ],
    say: "오른쪽 면에는 헤드라이트가 없고, 앞면 왼쪽 끝과 뒷면 왼쪽 끝은 색이 달라요. 대각선 두 쌍(앞면 왼쪽 끝과 오른쪽 면 뒤쪽 끝, 오른쪽 면 앞쪽 끝과 뒷면 왼쪽 끝)이 모두 같은 색이에요.",
    plan: "수네 공식의 앞 네 수 R U R' U로 열고, F'로 앞면을 돌려 둔 채 R U2 R' U2를 친 뒤 R' F R로 닫아요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "수네 공식의 앞 네 수 R U R' U예요. 아래 두 층이 흐트러져요.",
      "F'로 앞면을 돌려 둬요.",
      "R U2 R' U2로 오른쪽 층을 올렸다 내리고 윗면을 반 바퀴 돌려요.",
      "R' F R로 앞면과 오른쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-p3",
    lesson: "coll-pi",
    name: "파이 모양 5",
    cubeSkills: "y F (U R U' R') (U R U' R2') F' R (U R U' R')",
    alg: "F U R U' R' U R U' R2 F' R U R U' R'",
    reason: "chunks",
    why: "U R U' R' 덩어리가 세 번 보여요(가운데 하나는 끝이 R2). CubeSkills 제안(y 뺌) 그대로예요.",
    chunks: [
      c("F"),
      c("U R U' R'", part("2look-oll-l")),
      c("U R U' R2"),
      c("F' R"),
      c("U R U' R'", part("2look-oll-l")),
    ],
    pre: "U",
    spot: [
      differ("오앞", "오뒤"),
      differ("앞왼", "뒤왼"),
      same("앞왼", "오뒤"),
      differ("오앞", "뒤왼"),
    ],
    say: "오른쪽 면에는 헤드라이트가 없고, 앞면 왼쪽 끝과 뒷면 왼쪽 끝은 색이 달라요. 대각선 두 쌍 가운데 앞면 왼쪽 끝과 오른쪽 면 뒤쪽 끝만 같은 색이에요.",
    plan: "F로 열고 U R U' R'와 U R U' R2를 친 뒤, F' R로 앞면과 오른쪽 층을 되돌리고 U R U' R'로 닫아요.",
    says: [
      "U로 윗면을 돌려 쥐어요.",
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "U R U' R'예요. 2단계 ㄱ자 공식 가운데 덩어리와 같아요.",
      "U R U' R2예요. 앞 덩어리의 끝 R'를 R2로 바꾼 꼴이에요.",
      "F' R로 앞면과 오른쪽 층을 되돌려요.",
      "U R U' R'로 닫아요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-p4",
    lesson: "coll-pi",
    name: "파이 모양 6",
    cubeSkills: "(R U R' U') R' F (R2 U R' U') (R U R' U') F'",
    alg: "R U R' U' R' F R2 U R' U' R U R' U' F'",
    reason: "chunks",
    why: "T퍼뮤와 앞 일곱 수 R U R' U' R' F R2가 같고, R U R' U' 덩어리가 두 번 나와요. CubeSkills 제안 그대로예요.",
    chunks: [
      c("R U R' U'", TWIST),
      c("R' F R2", part("2look-pll-headlights")),
      c("U R' U'"),
      c("R U R' U'", TWIST),
      c("F'"),
    ],
    pre: "",
    spot: [
      differ("오앞", "오뒤"),
      differ("앞왼", "뒤왼"),
      same("오앞", "뒤왼"),
      differ("앞왼", "오뒤"),
    ],
    say: "오른쪽 면에는 헤드라이트가 없고, 앞면 왼쪽 끝과 뒷면 왼쪽 끝은 색이 달라요. 대각선 두 쌍 가운데 오른쪽 면 앞쪽 끝과 뒷면 왼쪽 끝만 같은 색이에요.",
    plan: "2단계 T퍼뮤와 앞 일곱 수 R U R' U' R' F R2가 같아요. 이어서 U R' U'와 R U R' U' 덩어리를 치고 F'로 닫아요.",
    says: [
      "R U R' U' 덩어리예요. 아래 두 층이 흐트러져요.",
      "R' F R2예요. 여기까지 T퍼뮤의 앞 일곱 수와 같아요.",
      "U R' U'예요.",
      "R U R' U' 덩어리예요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  // ── H 모양 ──
  {
    id: "coll-h1",
    lesson: "coll-h",
    name: "H 모양 1",
    cubeSkills: "(R U R' U) (R U' R' U) R U2' R'",
    alg: "R U2 R' U' R U R' U' R U' R'",
    reason: "2look",
    why: "2단계 노란 면 걸음의 H 모양 공식 그대로예요. CubeSkills 제안은 이 공식을 거꾸로 친 것이고, 어느 쪽이든 이 경우를 맞추니 이미 아는 공식을 골랐어요.",
    chunks: [c("R U2 R' U' R U R' U' R U' R'", whole("2look-oll-21"))],
    pre: "",
    spot: [
      differ("오앞", "오뒤"),
      differ("왼뒤", "왼앞"),
      same("오앞", "왼앞"),
      same("오뒤", "왼뒤"),
    ],
    say: "왼쪽 면도 오른쪽 면도 헤드라이트가 아니에요. 두 옆면의 앞쪽 끝끼리도, 뒤쪽 끝끼리도 같은 색이에요.",
    plan: "2단계에서 배운 H 모양 공식 그대로예요. 이 경우에는 코너 블럭 자리까지 한 번에 맞춰요.",
    says: [
      "H 모양 공식을 쳐요. 아래 두 층이 돌아오고 코너 블럭 넷이 제자리에 와요.",
    ],
  },
  {
    id: "coll-h2",
    lesson: "coll-h",
    name: "H 모양 2",
    cubeSkills: "y F (R U R' U') (R U R' U') (R U R' U') F'",
    alg: "F R U R' U' R U R' U' R U R' U' F'",
    reason: "chunks",
    why: "2단계 가로줄 공식 F (R U R' U') F'에서 가운데 R U R' U' 덩어리를 세 번 치는 꼴이에요. CubeSkills 제안(y 뺌) 그대로예요.",
    chunks: [
      c("F"),
      c("R U R' U'", TWIST),
      c("R U R' U'", TWIST),
      c("R U R' U'", TWIST),
      c("F'"),
    ],
    pre: "",
    spot: [same("오앞", "오뒤"), same("왼뒤", "왼앞")],
    say: "왼쪽 면과 오른쪽 면 모두 헤드라이트예요.",
    plan: "2단계 가로줄 공식 F (R U R' U') F'에서 가운데 R U R' U' 덩어리를 한 번이 아니라 세 번 쳐요.",
    says: [
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U R' U' 덩어리예요.",
      "R U R' U' 덩어리를 한 번 더 쳐요.",
      "R U R' U' 덩어리를 세 번째로 쳐요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-h3",
    lesson: "coll-h",
    name: "H 모양 3",
    cubeSkills: "F (R U' R' U) (R U2 R' U') (R U R' U') F'",
    alg: "F R U' R' U R U2 R' U' R U R' U' F'",
    reason: "chunks",
    why: "2단계 가로줄 공식처럼 F와 F' 사이에 덩어리를 끼운 꼴이고, 마지막 덩어리가 R U R' U'예요. CubeSkills 제안 그대로예요.",
    chunks: [
      c("F"),
      c("R U' R' U"),
      c("R U2 R' U'"),
      c("R U R' U'", TWIST),
      c("F'"),
    ],
    pre: "U'",
    spot: [same("오앞", "오뒤"), differ("왼뒤", "왼앞")],
    say: "왼쪽 면·오른쪽 면 가운데 한 면만 헤드라이트예요. 그 면을 오른쪽에 두고 쥐어요.",
    plan: "2단계 노란 십자 가로줄 공식 F R U R' U' F'처럼 F로 열고 F'로 닫아요. 그 사이에 R U' R' U, R U2 R' U', R U R' U'를 쳐요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "F로 앞면을 돌려 둬요. 아래 두 층이 흐트러져요.",
      "R U' R' U예요. R U R' U' 덩어리에서 U와 U'를 맞바꾼 꼴이에요.",
      "R U2 R' U'예요. R U R' U' 덩어리의 첫 U를 U2로 바꾼 꼴이에요.",
      "R U R' U' 덩어리예요.",
      "F'로 앞면을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
  {
    id: "coll-h4",
    lesson: "coll-h",
    name: "H 모양 4",
    cubeSkills: "(R U R' U) (R U L' U) R' U' L",
    alg: "R U R' U R U L' U R' U' L",
    reason: "cubeskills",
    why: "CubeSkills 제안 그대로예요. 수네 공식의 앞 네 수로 열어요.",
    chunks: [c("R U R' U"), c("R U L' U"), c("R' U' L")],
    pre: "U'",
    spot: [
      differ("오앞", "오뒤"),
      differ("왼뒤", "왼앞"),
      same("오뒤", "왼뒤"),
      opp("오앞", "왼앞"),
    ],
    say: "왼쪽 면도 오른쪽 면도 헤드라이트가 아니에요. 두 옆면의 끝끼리 한 쌍만 같은 색이고 다른 쌍은 맞은편 색이에요. 같은 색인 쌍이 뒤쪽에 오게 쥐어요.",
    plan: "수네 공식의 앞 네 수 R U R' U로 열고, R U L' U로 왼쪽 층까지 돌린 뒤 R' U' L로 닫아요.",
    says: [
      "U'로 윗면을 돌려 쥐어요.",
      "수네 공식의 앞 네 수 R U R' U예요. 아래 두 층이 흐트러져요.",
      "R U 뒤 L' U로 왼쪽 층을 돌려 둬요.",
      "R' U' L로 오른쪽·왼쪽 층을 되돌려요. 아래 두 층이 돌아와요.",
    ],
  },
];

const ENDS_FACE: Record<End, string> = {
  앞왼: "앞면",
  앞오: "앞면",
  오앞: "오른쪽 면",
  오뒤: "오른쪽 면",
  뒤오: "뒷면",
  뒤왼: "뒷면",
  왼뒤: "왼쪽 면",
  왼앞: "왼쪽 면",
};

export function collShape(key: CollKey) {
  const s = COLL_SHAPES.find((x) => x.key === key);
  if (!s) throw new Error(`COLL 모양 없음: ${key}`);
  return s;
}

/** 같은 모양 안에서 이 경우를 가르는 글(모양대로 쥔 모양에서 본 스티커). 코너 방향이 다 맞은 둘은 따로 */
export function collSpotText(p: CollPick): string {
  if (p.id === "coll-o-adj") return "헤드라이트가 한 면이에요.";
  if (p.id === "coll-o-diag") return "어느 옆면에도 헤드라이트가 없어요.";
  if (p.say) return p.say;
  const out: string[] = [];
  const faceSame = p.spot.filter(
    (r) => r.kind === "same" && ENDS_FACE[r.a] === ENDS_FACE[r.b],
  );
  const faceDiffer = p.spot.filter(
    (r) => r.kind === "differ" && ENDS_FACE[r.a] === ENDS_FACE[r.b],
  );
  const faces = (rs: SpotRule[]) => rs.map((r) => ENDS_FACE[r.a]);
  const both = (rs: SpotRule[]) => {
    const [a, b] = faces(rs) as [string, string];
    return `${wa(a)} ${b}`;
  };
  if (faceSame.length === 2) out.push(`${both(faceSame)} 모두 헤드라이트예요.`);
  else if (faceSame.length === 1)
    out.push(`${subj(faces(faceSame)[0] as string)} 헤드라이트예요.`);
  if (faceDiffer.length === 2)
    out.push(`${both(faceDiffer)} 모두 헤드라이트가 없어요.`);
  else if (faceDiffer.length === 1)
    out.push(`${faces(faceDiffer)[0]}에는 헤드라이트가 없어요.`);
  for (const r of p.spot) {
    if (faceSame.includes(r) || faceDiffer.includes(r)) continue;
    const a = wa(ENDS[r.a]);
    const b = ENDS[r.b];
    if (r.kind === "same") out.push(`${a} ${subj(b)} 같은 색이에요.`);
    else if (r.kind === "opposite")
      out.push(`${a} ${subj(b)} 맞은편 색이에요.`);
    else out.push(`${a} ${topic(b)} 색이 달라요.`);
  }
  return out.join(" ");
}

/** 알아보는 법: 모양대로 쥐는 법, 그다음 가르는 스티커 */
export function collLook(p: CollPick): string {
  if (p.lesson === "coll-o")
    return `코너 블럭이 다 위를 봐요(윗면이 다 노랑). ${collSpotText(p)}`;
  return `${collShape(p.lesson).hold} ${collSpotText(p)}`;
}

/** 쥐는 법: 알아본 모양에서 공식 앞 윗면 돌리기 */
export function collGrip(p: CollPick): string {
  if (p.id === "coll-o-adj") return "헤드라이트를 왼쪽에 두고 쥐어요.";
  if (p.id === "coll-o-diag") return "어느 쪽으로 쥐어도 돼요.";
  return p.pre
    ? `알아본 뒤 ${ro(p.pre)} 윗면을 돌리고 공식을 쳐요.`
    : "알아본 그대로 공식을 쳐요.";
}
