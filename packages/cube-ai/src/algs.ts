/**
 * 공식 표. 모두 "흰 십자를 아래(D), 노란 면을 위(U)"에 두고 쓰는 공식이다.
 * 맞는지는 시험(`algs.test.ts`)이 확인한다: 첫 두 층을 깨지 않는지, 상황마다 하나씩 빠짐없이 덮는지.
 */

/** 초보자 공식(층별 맞추기, 사람이 처음 배우는 그대로) */
export const BEGINNER = {
  /** 첫 층 꼭짓점: 앞 오른쪽 위에 둔 꼭짓점을 맞을 때까지 되풀이 */
  cornerTrigger: "R U R' U'",
  /** 둘째 층: 앞 위 모서리를 오른쪽 자리로 */
  edgeRight: "U R U' R' U' F' U F",
  /** 둘째 층: 앞 위 모서리를 왼쪽 자리로 */
  edgeLeft: "U' L' U L U F U' F'",
  /** 노란 십자: 가로줄일 때 */
  crossLine: "F R U R' U' F'",
  /** 노란 십자: 뒤·왼쪽 ㄱ자일 때 */
  crossL: "F U R U' R' F'",
  /** 노란 면(수네) */
  sune: "R U R' U R U2 R'",
  /** 위 꼭짓점 자리: 같은 색 두 개(전조등)를 뒤에 두고 */
  cornerSwap: "R' F R' B2 R F' R' B2 R2",
  /** 위 모서리 자리: 다 맞은 면을 뒤에 두고 */
  edgeCycle: "R U' R U R U R U' R' U' R2",
} as const;

/*
 * 마지막 층 표는 해법마다 그 해법 강이 가르치는 공식이다(2026-12-02, docs/47 16-50). 홈 시연·대결 컴퓨터가 강에서 배운 것과
 * 다른 공식을 보이지 않게 한다. 같은지는 사이트 시험 `cube/learn/ai-algs-match-picks.test.ts`가 본다.
 * - 2단계 OLL·PLL(3×3 중수·4단계 마지막 층 CFOP, 큰 큐브·야우의 같은 단계): `EO_2LOOK`·`OCLL`·`CPLL`·`EPLL` = 2단계 OLL·PLL 강
 *   (`algs-2look.ts`)의 첫 공식
 * - ZZ: ZZ 마지막 층 강(`zz-path.ts` `nextZzLl`)이 2단계 코너 일곱과 2단계 PLL을 그대로 쓴다: `OCLL`·`CPLL`·`EPLL`
 * - 루 CMLL: 강이 코너 방향은 2단계 코너 일곱(`OCLL`), 자리는 헤드라이트를 뒤에 둔 A퍼뮤·Y퍼뮤(`ROUX_CMLL_CP`)로 가르친다
 * - 2×2: `OCLL_2X2`·`CPLL_2X2`(2×2 처음 맞추기의 위 층 코너 바꾸기 A퍼뮤, 대각 바꾸기 Y퍼뮤)
 * - CFOP: `OLL`·`PLL`(CFOP 강의 고른 공식)
 */

/** 2단계 OLL 첫째: 노란 십자(가로줄, ㄱ자, 점) */
export const EO_2LOOK: readonly string[] = [
  "F R U R' U' F'",
  "F U R U' R' F'",
  "F R U R' U' F' f R U R' U' f'",
];

/** 2단계 OLL 둘째: 꼭짓점 방향 7가지(모서리 방향을 지킨다) */
export const OCLL: readonly string[] = [
  "R U R' U R U2 R'", // 수네
  "R U2 R' U' R U' R'", // 안티수네
  "R U2 R' U' R U R' U' R U' R'", // H
  "R U2 R2 U' R2 U' R2 U2 R", // 파이
  "R2 D' R U2 R' D R U2 R", // U(전조등)
  "r U R' U' r' F R F'", // T
  "F' r U R' U' r' F R", // 나비넥타이
];

/**
 * 2×2 윗면 7가지. 2×2에서 r는 큐브 전체 돌리기가 되어 버리므로 바깥 면 수만 쓴다
 * (모서리가 없어 모서리 방향을 바꾸는 공식도 된다).
 */
export const OCLL_2X2: readonly string[] = [
  "R U R' U R U2 R'", // 수네
  "R U2 R' U' R U' R'", // 안티수네
  "R2 U2 R U2 R2", // H
  "R U2 R2 U' R2 U' R2 U2 R", // 파이
  "R2 D R' U2 R D' R' U2 R'", // 전조등
  "R U R' U' R' F R F'", // T
  "F R' F' R U R U' R'", // 나비넥타이
];

/** 2단계 PLL 첫째: 꼭짓점 자리(헤드라이트 하나 T퍼뮤, 없으면 Y퍼뮤) */
export const CPLL: readonly string[] = [
  "R U R' U' R' F R2 U' R' U' R U R' F'", // T
  "F R U' R' U' R U R' F' R U R' U' R' F R F'", // Y
];

/** 2단계 PLL 둘째: 모서리 자리 */
export const EPLL: readonly string[] = [
  "M2 U M U2 M' U M2", // Ua
  "M2 U' M U2 M' U' M2", // Ub
  "M2 U M2 U2 M2 U M2", // H
  "M' U M2 U M2 U M' U2 M2", // Z
];

/** 2×2 윗층 꼭짓점 자리: 2×2 처음 맞추기의 위 층 코너 바꾸기(A퍼뮤), 대각 바꾸기(Y퍼뮤) */
export const CPLL_2X2: readonly string[] = [
  "R' F R' B2 R F' R' B2 R2", // A
  "F R U' R' U' R U R' F' R U R' U' R' F R F'", // Y
];

/** 루 CMLL 둘째: 위 코너 자리(헤드라이트를 뒤에 두고 A퍼뮤, 없으면 Y퍼뮤, 루 CMLL 강) */
export const ROUX_CMLL_CP: readonly string[] = CPLL_2X2;

/**
 * 계획 표 7까지(2026-12-02 전) 쓰던 2단계 표. 3×3 중수·4단계 마지막 층(큰 큐브·4×4 야우 포함)의 옛 표 글 컴퓨터를 다른 기기가
 * 그대로 다시 계산하도록 남긴다(`plan.ts`, `HumanOptions.llTable`). 바꾸지 않는다
 */
export const TWO_LOOK_V7 = {
  eo: ["F R U R' U' F'", "f R U R' U' f'", "F R U R' U' F' f R U R' U' f'"],
  co: [
    "R U R' U R U2 R'",
    "R U2 R' U' R U' R'",
    "R U R' U R U' R' U R U2 R'",
    "R U2 R2 U' R2 U' R2 U2 R",
    "R2 D R' U2 R D' R' U2 R'",
    "r U R' U' r' F R F'",
    "F' r U R' U' r' F R",
  ],
  cp: [
    "R' F R' B2 R F' R' B2 R2",
    "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  ],
  ep: [
    "R U' R U R U R U' R' U' R2",
    "R2 U R U R' U' R' U' R' U R'",
    "M2 U M2 U2 M2 U M2",
    "M' U M2 U M2 U M' U2 M2",
  ],
} as const satisfies Record<string, readonly string[]>;

/**
 * OLL 57가지(번호 차례). 번호는 널리 쓰는 표준 표(SpeedSolving 위키 「OLL」 쪽)를 따르고, 공식은 CFOP 강에서
 * 가르치는 고른 공식(사이트 `apps/web/src/cube/learn/full-ll-picks.ts`의 `alg`, 훈련 자료 대표 공식)과 같다
 * (2026-12-02, 자동 맞추기·홈 시연이 강에서 배운 공식을 보이게). 같은지는 사이트 시험
 * `cube/learn/ai-algs-match-picks.test.ts`가, 맞는지는 이 파일의 시험이 확인한다.
 */
export const OLL: readonly string[] = [
  "R U2 R2 F R F' U2 R' F R F'",
  "F R U R' U' F' f R U R' U' f'",
  "f R U R' U' f' U' F R U R' U' F'",
  "f R U R' U' f' U F R U R' U' F'",
  "r' U2 R U R' U r",
  "r U2 R' U' R U' r'",
  "r U R' U R U2 r'",
  "r' U' R U' R' U2 r",
  "R U R' U' R' F R2 U R' U' F'",
  "R U R' U R' F R F' R U2 R'",
  "r U R' U R' F R F' R U2 r'",
  "M' R' U' R U' R' U2 R U' M",
  "r U' r' U' r U r' y' R' U R",
  "R' F R U R' F' R F U' F'",
  "r' U' r R' U' R U r' U r",
  "r U r' R U R' U' r U' r'",
  "R U R' U R' F R F' U2 R' F R F'",
  "r U R' U R U2 r2 U' R U' R' U2 r",
  "M U R U R' U' M' R' F R F'",
  "M U R U R' U' M2 U R U' r'",
  "R U2 R' U' R U R' U' R U' R'",
  "R U2 R2 U' R2 U' R2 U2 R",
  "R2 D' R U2 R' D R U2 R",
  "r U R' U' r' F R F'",
  "F' r U R' U' r' F R",
  "R U2 R' U' R U' R'",
  "R U R' U R U2 R'",
  "r U R' U' M U R U' R'",
  "R U R' U' R U' R' F' U' F R U R'",
  "F U R U2 R' U' R U2 R' U' F'",
  "R' U' F U R U' R' F' R",
  "R U B' U' R' U R B R'",
  "R U R' U' R' F R F'",
  "R U R2 U' R' F R U R U' F'",
  "R U2 R2 F R F' R U2 R'",
  "R' U' R U' R' U R U l U' R' U x",
  "F R' F' R U R U' R'",
  "R U R' U R U' R' U' R' F R F'",
  "L F' L' U' L U F U' L'",
  "R' F R U R' U' F' U R",
  "R U R' U R U2 R' F R U R' U' F'",
  "R' U' R U' R' U2 R F R U R' U' F'",
  "R' U' F' U F R",
  "F U R U' R' F'",
  "F R U R' U' F'",
  "R' U' R' F R F' U R",
  "R' U' R' F R F' R' F R F' U R",
  "F R U R' U' R U R' U' F'",
  "r U' r2 U r2 U r2 U' r",
  "r' U r2 U' r2 U' r2 U r'",
  "f R U R' U' R U R' U' f'",
  "R' U' R U' R' U y' R' U R B",
  "r' U' R U' R' U R U' R' U2 r",
  "r U R' U R U' R' U R U2 r'",
  "R' F R U R U' R2 F' R2 U' R' U R U R'",
  "r' U' r U' R' U R U' R' U R r' U r",
  "R U R' U' M' U R U' r'",
];

/**
 * PLL 21가지(이름, 공식). 이름은 널리 쓰는 표준 표(SpeedSolving 위키 「PLL」 쪽)를 따르고, 공식은 OLL처럼
 * CFOP 강의 고른 공식(`full-ll-picks.ts`)과 같다. 같은지·맞는지는 OLL과 같은 시험이 확인한다.
 */
export const PLL: readonly (readonly [string, string])[] = [
  ["Aa", "x R' U R' D2 R U' R' D2 R2 x'"],
  ["Ab", "x R2 D2 R U R' D2 R U' R x'"],
  ["E", "x' R U' R' D R U R' D' R U R' D R U' R' D' x"],
  ["F", "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R"],
  ["Ga", "R2 U R' U R' U' R U' R2 U' D R' U R D'"],
  ["Gb", "D R' U' R U D' R2 U R' U R U' R U' R2"],
  ["Gc", "R2 U' R U' R U R' U R2 U D' R U' R' D"],
  ["Gd", "D' R U R' U' D R2 U' R U' R' U R' U R2"],
  ["H", "M2 U M2 U2 M2 U M2"],
  ["Ja", "R' U L' U2 R U' R' U2 R L"],
  ["Jb", "R U R' F' R U R' U' R' F R2 U' R'"],
  ["Na", "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'"],
  ["Nb", "R' U R U' R' F' U' F R U R' F R' F' R U' R"],
  ["Ra", "R U' R' U' R U R D R' U' R D' R' U2 R'"],
  ["Rb", "R' U2 R U2 R' F R U R' U' R' F' R2"],
  ["T", "R U R' U' R' F R2 U' R' U' R U R' F'"],
  ["Ua", "M2 U M U2 M' U M2"],
  ["Ub", "M2 U' M U2 M' U' M2"],
  ["V", "R' U R' U' y R' F' R2 U' R' U R' F R F"],
  ["Y", "F R U' R' U' R U R' F' R U R' U' R' F R F'"],
  ["Z", "M' U M2 U M2 U M' U2 M2"],
];

/**
 * 계획 표 6까지(2026-12-02 전) 쓰던 OLL 57(번호 차례, SpeedSolving 위키 대표 공식). 옛 표 글(버전 3~6·버전 없는 옛 값)의
 * 컴퓨터를 다른 기기가 그대로 다시 계산하도록 남긴다(`plan.ts`, `HumanOptions.llTable`). 바꾸지 않는다
 */
export const OLL_V6: readonly string[] = [
  "R U2 R2 F R F' U2 R' F R F'",
  "F R U R' U' F' f R U R' U' f'",
  "f R U R' U' f' U' F R U R' U' F'",
  "f R U R' U' f' U F R U R' U' F'",
  "r' U2 R U R' U r",
  "r U2 R' U' R U' r'",
  "r U R' U R U2 r'",
  "l' U' L U' L' U2 l",
  "R U R' U' R' F R2 U R' U' F'",
  "R U R' U R' F R F' R U2 R'",
  "r U R' U R' F R F' R U2 r'",
  "M' R' U' R U' R' U2 R U' M",
  "F U R U' R2 F' R U R U' R'",
  "R' F R U R' F' R F U' F'",
  "r' U' r R' U' R U r' U r",
  "r U r' R U R' U' r U' r'",
  "R U R' U R' F R F' U2 R' F R F'",
  "r U R' U R U2 r2 U' R U' R' U2 r",
  "r' R U R U R' U' M' R' F R F'",
  "r U R' U' M2 U R U' R' U' M'",
  "R U2 R' U' R U R' U' R U' R'",
  "R U2 R2 U' R2 U' R2 U2 R",
  "R2 D' R U2 R' D R U2 R",
  "r U R' U' r' F R F'",
  "F' r U R' U' r' F R",
  "R U2 R' U' R U' R'",
  "R U R' U R U2 R'",
  "r U R' U' M U R U' R'",
  "R U R' U' R U' R' F' U' F R U R'",
  "F R' F R2 U' R' U' R U R' F2",
  "R' U' F U R U' R' F' R",
  "L U F' U' L' U L F L'",
  "R U R' U' R' F R F'",
  "R U R2 U' R' F R U R U' F'",
  "R U2 R2 F R F' R U2 R'",
  "L' U' L U' L' U L U L F' L' F",
  "F R' F' R U R U' R'",
  "R U R' U R U' R' U' R' F R F'",
  "L F' L' U' L U F U' L'",
  "R' F R U R' U' F' U R",
  "R U R' U R U2 R' F R U R' U' F'",
  "R' U' R U' R' U2 R F R U R' U' F'",
  "F' U' L' U L F",
  "F U R U' R' F'",
  "F R U R' U' F'",
  "R' U' R' F R F' U R",
  "R' U' R' F R F' R' F R F' U R",
  "F R U R' U' R U R' U' F'",
  "r U' r2 U r2 U r2 U' r",
  "r' U r2 U' r2 U' r2 U r'",
  "F U R U' R' U R U' R' F'",
  "R U R' U R U' B U' B' R'",
  "l' U2 L U L' U' L U L' U l",
  "r U2 R' U' R U R' U' R U' r'",
  "R' F R U R U' R2 F' R2 U' R' U R U R'",
  "r' U' r U' R' U R U' R' U R r' U r",
  "R U R' U' M' U R U' r'",
];

/** 계획 표 6까지 쓰던 PLL 21(공식만, `PLL` 이름 차례). `OLL_V6`과 같은 까닭으로 남긴다. 바꾸지 않는다 */
export const PLL_V6: readonly string[] = [
  "R' F R' B2 R F' R' B2 R2",
  "R2 B2 R F R' B2 R F' R",
  "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
  "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
  "R2 U R' U R' U' R U' R2 U' D R' U R D'",
  "R' U' R U D' R2 U R' U R U' R U' R2 D",
  "R2 U' R U' R U R' U R2 U D' R U' R' D",
  "R U R' U' D R2 U' R U' R' U R' U R2 D'",
  "M2 U M2 U2 M2 U M2",
  "L' U' L F L' U' L U L F' L2 U L",
  "R U R' F' R U R' U' R' F R2 U' R'",
  "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  "R' U R U' R' F' U' F R U R' F R' F' R U' R",
  "R U' R' U' R U R D R' U' R D' R' U2 R'",
  "R2 F R U R U' R' F' R U2 R' U2 R",
  "R U R' U' R' F R2 U' R' U' R U R' F'",
  "R U' R U R U R U' R' U' R2",
  "R2 U R U R' U' R' U' R' U R'",
  "R' U R' U' y R' F' R2 U' R' U R' F R F",
  "F R U' R' U' R U R' F' R U R' U' R' F R F'",
  "M' U M2 U M2 U M' U2 M2",
];
