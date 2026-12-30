/*
 * 체스 메이트 문제(docs/23, docs/26). 늘 백이 둘 차례다. 판 모양은 FEN, 정답은 기보(SAN)로 쓴다.
 * 장면은 엔진으로 "메이트 수가 하나뿐인 장면"을 찾아 골랐고(`mateInOneMoves`·`mateInTwoMoves`),
 * study.test.ts가 모든 문제를 다시 확인한다(정답 뒤 메이트인지, 정답 말고 같은 수 안의 메이트가 없는지).
 * 해설은 엔진이 장면에서 만든다.
 */

import {
  type LineMore,
  type MainLine,
  TACTIC_NAMES,
  type Tactic,
} from "./tactics";

/**
 * 전술 문제 자료 한 줄: 판·정답과 주된 수순, 주된 수순을 더 풀어 주는 자료(`LineMore`, 필요한 문제만). 푼 기록이 문제 번호(id)로
 * 남아, 문제를 바꾸거나 앞 문제를 빼면 `no`로 번호를 적어 옛 기록이 다른 문제에 붙지 않게 한다(없으면 묶음 안 차례가 번호다).
 * 쓰지 않게 된 번호는 `RETIRED_TACTIC_IDS`에 둔다
 */
type TacticRaw = Raw & {
  line: MainLine;
  more?: LineMore;
  no?: number;
  picked?: true;
};

/** 바꾸거나 뺀 전술 문제의 번호. 이 기기에 남은 옛 기록이 새 문제에 붙지 않게 다시 쓰지 않는다 */
export const RETIRED_TACTIC_IDS: readonly string[] = [
  "discovered-4",
  "overload-2",
  "intermezzo-2",
  "intermezzo-5",
  "clearance-5",
  "xray-5",
  "discovered-5",
  "interference-7",
  "clearance-1",
  "clearance-2",
  "clearance-7",
  "overload-3",
  "overload-5",
  "overload-6",
  "overload-8",
  "intermezzo-8",
  "undermining-8",
  "xray-7",
];

/** 전술 묶음의 자료를 문제로 */
const tacticPuzzles = (tactic: Tactic, raws: readonly TacticRaw[]) =>
  raws.map((p, i) => ({
    id: `${tactic}-${p.no ?? i + 1}`,
    kind: "tactic" as const,
    tactic,
    ...p,
  }));

/**
 * 메이트 문제의 주제(묶음 「뒷줄 메이트」·「빗나가게 하기」·「이중 체크」).
 * - back-rank: 흑 킹이 자기 폰에 막혀 8번째 가로줄을 벗어나지 못할 때 그 가로줄로 체크해 메이트
 * - deflection: 메이트할 칸을 지키는 흑 기물을 첫 수로 다른 칸에 끌어내고, 다음 수에 그 칸에서 메이트
 * - double-check: 첫 수가 백 기물 둘이 한꺼번에 체크하는 이중 체크
 */
export type MateTheme = "back-rank" | "deflection" | "double-check";

/**
 * 문제 하나. 늘 백이 둘 차례다.
 * - mate: `mateIn`수 만에 메이트. 마지막 수는 메이트면 어느 수든 정답이다. 주제(`theme`)가 있으면 해설에 한 줄 더한다
 * - tactic: 포크·핀·스큐어·발견 공격·지키는 기물 없애기·과부하·사이에 끼우기·중간 수로 기물을 얻는 수. 정답 수 하나뿐
 * - endgame: 킹과 폰 끝내기에서 이기는 수. 정답 수 하나뿐(킹+폰 대 킹 승패표 `@game/chess-ai`의 `kpk.ts`로 확인)
 * - outside: 바깥 패스 폰 끝내기에서 이기는 수. 정답 수 하나뿐(킹과 폰 판 끝까지 읽기 `@game/chess-ai`의 `pawn-ending.ts`로 확인)
 */
export type ChessPuzzle = {
  id: string;
  fen: string;
  /** 첫 정답 수(SAN) */
  solution: string;
} & (
  | { kind: "mate"; mateIn: 1 | 2 | 3; theme?: MateTheme }
  | {
      kind: "tactic";
      tactic: Tactic;
      /** 주된 수순 첫 두 수(해설 마지막 줄이 말한다. 시험이 기물 값만 센 탐색과 같은지 본다) */
      line: MainLine;
      /** 주된 수순 뒤 흑이 되찾는 수·다른 받기(해설이 말한다. 시험이 기물 값만 센 탐색과 같은지 본다, `LineMore`) */
      more?: LineMore;
      /** 문제를 바꿔 새로 받은 번호(묶음 안 차례가 번호인 문제에는 없다) */
      no?: number;
      /** 기물 셈이 고른 백 수가 깊게 읽으니 손해라, 해설 수순을 깊은 읽기로 골라 적음(`tacticLine`·`lineMore`의 `picked`).
       * `interference-9`(화면에서 일곱째)는 판을 바꿀 문제라 끼어든 기물을 잡는 받기를 말하지 않는다 */
      picked?: true;
    }
  | { kind: "endgame" }
  | { kind: "outside" }
);

export interface ChessPuzzleSet {
  id: string;
  title: string;
  summary: string;
  puzzles: readonly ChessPuzzle[];
}

type Raw = { fen: string; solution: string };

const MATE_IN_ONE: readonly Raw[] = [
  // 끝줄(백랭크): 자기 폰에 갇힌 킹
  { fen: "6k1/5ppp/6r1/1R6/8/6P1/K3P3/8 w - - 0 30", solution: "Rb8#" },
  { fen: "7k/6pp/8/8/8/R7/P1P1K1B1/8 w - - 0 30", solution: "Ra8#" },
  { fen: "k7/pp6/8/N7/8/5P2/1N6/2R2K2 w - - 0 30", solution: "Rc8#" },
  { fen: "7k/2r3pp/8/8/8/5Q2/2P1KP2/8 w - - 0 30", solution: "Qf8#" },
  { fen: "6k1/5ppp/5R2/8/8/4Q3/1K5P/8 w - - 0 30", solution: "Qe8#" },
  // 지키는 기물을 잡으며 메이트
  { fen: "1r4k1/1B3ppp/8/8/4N3/7P/1K3P1Q/8 w - - 0 30", solution: "Qxb8#" },
  { fen: "1k6/Rp3prR/2Q5/8/8/5P2/4P3/1K6 w - - 0 30", solution: "Qxb7#" },
  // 다른 기물이 도망칠 칸을 막아 준다
  { fen: "7k/1n4pp/2n2N2/8/4R3/3P4/K7/8 w - - 0 30", solution: "Re8#" },
  { fen: "4k3/2Q5/4bp2/8/3R4/5P1P/5K2/8 w - - 0 30", solution: "Rd8#" },
  { fen: "k7/p7/1Q6/8/8/N7/2R1P1P1/1K6 w - - 0 30", solution: "Rc8#" },
  { fen: "2k5/1pp2N2/3p4/4Q3/8/5P2/7R/6K1 w - - 0 30", solution: "Qe8#" },
  { fen: "4k3/3ppp1r/7B/8/8/2R4R/PPP1K3/8 w - - 0 30", solution: "Rc8#" },
];

const MATE_IN_TWO: readonly Raw[] = [
  // 체크로 몰아 막는 기물을 떼어 낸다
  { fen: "1k6/ppp5/8/3q4/4R3/8/1K6/8 w - - 0 30", solution: "Re8+" },
  { fen: "6k1/5p2/8/6N1/8/7Q/6P1/3N2K1 w - - 0 30", solution: "Qh7+" },
  { fen: "2k5/1p1p4/R7/3Q4/8/2P5/2P2P2/2K5 w - - 0 30", solution: "Ra8+" },
  // 핀: g7 폰은 비숍에 묶여 퀸을 잡지 못한다
  { fen: "q6k/6p1/3p4/4B3/8/8/3Q2PP/1K6 w - - 0 30", solution: "Qh6+" },
  // 조용한 첫 수: 체크 없이 킹이 갈 곳을 먼저 막는다
  { fen: "k7/1p6/p7/1Q6/3R4/3P4/P7/K7 w - - 0 30", solution: "Qb6" },
  { fen: "3k4/8/8/5Q2/1R6/8/3BK2P/8 w - - 0 30", solution: "Rb7" },
  { fen: "7k/7p/5Np1/R5p1/8/3P4/P1KQ4/8 w - - 0 30", solution: "Ra7" },
  // 2026-11-03 더함(엔진으로 찾음). 끝줄로 끌어내기·막는 기물 떼어 내기
  { fen: "7k/6pp/3b4/N7/8/P7/1R3PQ1/3K4 w - - 0 30", solution: "Qa8+" },
  { fen: "7k/R2b2pp/8/8/N7/7P/3P4/K7 w - - 0 30", solution: "Ra8+" },
  { fen: "8/1k6/1p6/pQ5R/8/8/1P3P2/2K5 w - - 0 30", solution: "Rh7+" },
  { fen: "4kN2/3ppp2/4B3/8/2PQ4/8/8/3K4 w - - 0 30", solution: "Bxd7+" },
  { fen: "6k1/4pppp/8/6R1/4PNR1/8/5K2/8 w - - 0 30", solution: "Rxg7+" },
  // 조용한 첫 수: 그물을 먼저 치고 다음 수에 끝낸다
  { fen: "6k1/5p1p/6p1/2R3B1/2Q3P1/5P2/8/K7 w - - 0 30", solution: "Bh6" },
  { fen: "6Nk/7p/8/8/1P6/6R1/3K2P1/8 w - - 0 30", solution: "Nf6" },
  { fen: "4N1k1/6pp/8/8/4Q3/4N2P/K3P3/8 w - - 0 30", solution: "Qe7" },
  { fen: "k7/pp5n/8/8/1Q4B1/4P3/7P/1K6 w - - 0 30", solution: "Bf3" },
  { fen: "1k6/p3p3/1pR5/1Q6/1P3P2/8/2K5/8 w - - 0 30", solution: "Qa6" },
];

/*
 * 세 수 메이트(2026-11-17): 기물을 무작위로 놓은 판에서 엔진으로 "한 수·두 수 메이트는 없고, 세 수 메이트의
 * 첫 수가 하나뿐인" 판을 찾아 골랐다(`mateInThreeMoves`). 남의 문제집에서 옮긴 것은 없다.
 * mate3.test.ts가 흑의 모든 응수에 대해 정말 세 수 안에 메이트가 되는지 다시 확인한다.
 * 둘째 수부터는 남은 수 안에 메이트가 되면 어느 수든 정답이다.
 */
const MATE_IN_THREE: readonly Raw[] = [
  // 조용한 첫 수: 체크 없이 킹이 갈 곳을 먼저 줄인다
  { fen: "3k4/2p5/2p5/8/6R1/6Q1/8/4K3 w - - 0 30", solution: "Rg7" },
  { fen: "5k2/2P3R1/8/8/1n6/8/5K2/4N3 w - - 0 30", solution: "Rd7" },
  { fen: "3k4/B1p5/2P5/5B2/1R6/K7/8/8 w - - 0 30", solution: "Bc5" },
  { fen: "k6B/8/1P6/8/2R5/2R5/8/2K5 w - - 0 30", solution: "Rc7" },
  { fen: "k7/8/8/8/8/3P4/2b2K2/4R2R w - - 0 30", solution: "Re7" },
  { fen: "3Bk3/5p2/3p4/2B5/1P6/5Q2/8/6K1 w - - 0 30", solution: "Qf6" },
  { fen: "2k5/2pp4/3p4/2N5/8/3Q4/K7/8 w - - 0 30", solution: "Qd5" },
  { fen: "8/5Nk1/6pp/6p1/8/1N6/3P4/2K2Q2 w - - 0 30", solution: "Ne5" },
  { fen: "5k2/8/1R2pp2/8/1P6/1R5K/1P6/8 w - - 0 30", solution: "Rb7" },
  // 체크로 시작한다
  { fen: "2k5/2p5/2p5/8/8/3RB1P1/3R4/7K w - - 0 30", solution: "Rd8+" },
  { fen: "4R2N/7k/8/8/8/1R4P1/2K5/8 w - - 0 30", solution: "Rb7+" },
  { fen: "8/k7/1p1B4/2N3R1/8/8/2K5/8 w - - 0 30", solution: "Rg7+" },
  { fen: "2B4k/7p/6pp/8/8/8/8/4K1Q1 w - - 0 30", solution: "Qd4+" },
  // 흑 퀸을 잡으며 시작한다
  { fen: "k7/1p6/3q4/8/1Q2R3/8/2K5/8 w - - 0 30", solution: "Qxd6" },
];

/*
 * 킹과 폰 끝내기(2026-11-03): 킹+폰 대 킹 승패표(`@game/chess-ai`의 `kpk.ts`)로 "이기는 수가 킹 수 하나뿐이고,
 * 폰부터 밀면 비기는" 판을 찾아 골랐다. kpk.test.ts가 모든 문제를 다시 확인한다.
 */
/**
 * 바깥 패스 폰: 폰 수는 두 편이 같다. 백은 판 가장자리 쪽(a·b줄)에 패스 폰 하나와 반대쪽 폰 하나, 흑은 반대쪽에 폰 둘.
 * 직접 만든 판을 킹과 폰 끝까지 읽기(`pawn-ending.ts`)로 찾아 골랐다(「이기는 수는 정답 하나뿐, 다른 수는 모두 이기지 못함」).
 * outside.test.ts가 같은 방식으로 다시 확인한다
 */
const OUTSIDE_PAWN: readonly Raw[] = [
  // 흑 킹이 a폰을 잡으러 가는 사이 백 킹은 반대쪽 흑 폰으로 간다
  { fen: "8/7p/8/2k2p2/P7/5KP1/8/8 w - - 0 40", solution: "Kf4" },
  { fen: "8/8/7p/5p2/Pk6/6P1/3K4/8 w - - 0 40", solution: "Ke3" },
  { fen: "8/5p2/8/6p1/Pk4P1/8/2K5/8 w - - 0 40", solution: "Kd3" },
  { fen: "8/8/5pp1/2k5/P7/6P1/6K1/8 w - - 0 40", solution: "Kf3" },
  // b줄 패스 폰도 반대쪽 폰들과 멀리 떨어져 있으면 바깥 패스 폰이다
  { fen: "8/8/6p1/1k3p2/1P1K4/6P1/8/8 w - - 0 40", solution: "Ke5" },
  // 흑 킹이 a폰 옆에 왔다: 폰을 한 칸 더 밀어 흑 킹을 더 멀리 끌고 간다
  { fen: "8/5pp1/8/8/P3KP2/1k6/8/8 w - - 0 40", solution: "a5" },
  { fen: "8/6pp/8/8/P7/1k3KP1/8/8 w - - 0 40", solution: "a5" },
];

const KING_AND_PAWN: readonly Raw[] = [
  // 마주 보기(옵포지션): 킹끼리 한 칸 띄우고 마주 서서 흑 킹을 비키게 한다
  { fen: "3k4/8/8/2K1P3/8/8/8/8 w - - 0 50", solution: "Kd6" },
  { fen: "8/8/3k4/8/8/3PK3/8/8 w - - 0 50", solution: "Kd4" },
  { fen: "8/8/5k2/8/8/4PK2/8/8 w - - 0 50", solution: "Kf4" },
  // 킹이 폰보다 먼저: 폰 앞 칸을 킹이 차지한다
  { fen: "8/8/2k5/4K3/3P4/8/8/8 w - - 0 50", solution: "Ke6" },
  { fen: "8/8/2k5/4P3/4K3/8/8/8 w - - 0 50", solution: "Kf5" },
  { fen: "5k2/8/7K/5P2/8/8/8/8 w - - 0 50", solution: "Kg6" },
  // 돌아 나가기: 흑 킹을 옆으로 밀어내며 앞으로
  { fen: "8/3k4/8/5P2/5K2/8/8/8 w - - 0 50", solution: "Kg5" },
  { fen: "8/8/8/4k3/8/6P1/7K/8 w - - 0 50", solution: "Kh3" },
  // 2026-11-17 더함(승패표로 찾아 고름, 직접 만든 판)
  // 옆으로 마주 보기: 같은 가로줄에서 한 칸 띄우고 마주 선다
  { fen: "8/8/4k3/2K5/3P4/8/8/8 w - - 0 50", solution: "Kc6" },
  // 마주 보기: 폰이 멀리 앞서 있어도 킹끼리 먼저 마주 선다
  { fen: "3k4/8/2P1K3/8/8/8/8/8 w - - 0 50", solution: "Kd6" },
  // 먼 마주 보기: 킹끼리 세 칸 띄우고 마주 선다. 흑 킹이 다가오면 백도 다가가 한 칸 띄운 마주 보기가 된다
  { fen: "5k2/8/8/8/8/3P2K1/8/8 w - - 0 50", solution: "Kf4" },
  { fen: "8/4k3/8/8/8/8/2P2K2/8 w - - 0 50", solution: "Ke3" },
  { fen: "8/4k3/8/8/8/8/3K2P1/8 w - - 0 50", solution: "Ke3" },
  // 킹이 폰보다 먼저: 폰 옆에 있던 킹이 폰 앞 칸으로 올라선다
  { fen: "8/4k3/8/8/1K1P4/8/8/8 w - - 0 50", solution: "Kc5" },
  { fen: "8/3k4/8/8/K1P5/8/8/8 w - - 0 50", solution: "Kb5" },
  { fen: "8/8/6k1/8/4KP2/8/8/8 w - - 0 50", solution: "Ke5" },
];

/*
 * 메이트 주제 묶음(2026-11-24): 흑 킹을 구석에 자기 폰과 함께 두고 나머지 기물을 무작위로 놓은 판에서
 * 엔진으로 "메이트 수가 하나뿐인 판"을 찾아 골랐다(`mateInOneMoves`·`mateInTwoMoves`, 남의 문제집에서 옮긴 것은 없다).
 * study.test.ts가 정답 유일성을, puzzle-themes.test.ts가 주제 모양을 다시 확인한다.
 */
type ThemedRaw = Raw & { mateIn: 1 | 2 };

/** 뒷줄 메이트: 한 수 둘로 모양을 익히고, 뒷줄을 지키는 흑 기물을 먼저 떼어 내는 두 수로 */
const BACK_RANK: readonly ThemedRaw[] = [
  // 한 수: 흑 킹 앞 가로줄이 자기 폰으로 막혔다
  {
    fen: "1k6/ppp5/3p3R/4p3/4P3/1P6/K7/4N2N w - - 0 30",
    solution: "Rh8#",
    mateIn: 1,
  },
  {
    fen: "7k/6pp/2n2R2/3n3p/8/4P3/2P3K1/1BQ5 w - - 0 30",
    solution: "Rf8#",
    mateIn: 1,
  },
  // 두 수: 체크로 끝줄을 막게 한 뒤 막은 기물을 잡으며 메이트
  {
    fen: "r1n3k1/5ppp/6p1/1p6/4r1P1/2NR4/8/6K1 w - - 0 30",
    solution: "Rd8+",
    mateIn: 2,
  },
  {
    fen: "7k/3n2pp/8/2Q5/2P4R/8/5K2/8 w - - 0 30",
    solution: "Qc8+",
    mateIn: 2,
  },
  {
    fen: "6k1/2B2ppp/q2p4/8/1R2P3/8/6PK/8 w - - 0 30",
    solution: "Rb8+",
    mateIn: 2,
  },
  // 두 수: 뒷줄을 지키는 흑 룩을 잡아 없앤다
  {
    fen: "r5k1/1R3ppp/8/Qp1r4/1n1p4/8/NK4P1/8 w - - 0 30",
    solution: "Qxa8+",
    mateIn: 2,
  },
  {
    fen: "k4r2/pp2B3/1q6/8/8/8/K7/5R2 w - - 0 30",
    solution: "Rxf8+",
    mateIn: 2,
  },
  {
    fen: "4r2k/6pp/5r2/4Q3/8/7B/1R4P1/2K5 w - - 0 30",
    solution: "Qxe8+",
    mateIn: 2,
  },
];

/**
 * 빗나가게 하기(모두 두 수): 첫 수로 기물을 내주면 지키던 흑 기물이 잡으러 와 자리를 비운다.
 * 같은 칸에서 되잡는 판(Qf8+ Rxf8 Qxf8#)은 「지키는 기물 없애기」라 뺐다
 */
const DEFLECTION: readonly Raw[] = [
  // 8번째 가로줄을 지키는 룩을 7번째 가로줄로 끌어낸다
  { fen: "6rk/6pp/8/Q7/3B4/8/8/Q4K2 w - - 0 30", solution: "Bxg7+" },
  { fen: "kr6/pp6/2B5/5p2/2P5/Q4B2/K7/8 w - - 0 30", solution: "Bxb7+" },
  { fen: "kr6/pp6/1Q2R3/8/2p5/8/4P1B1/3K4 w - - 0 30", solution: "Qxb7+" },
  { fen: "kr4b1/pp4Q1/2Q5/8/8/8/3P2P1/2K2R2 w - - 0 30", solution: "Qgxb7+" },
  { fen: "6rk/b5pp/6Q1/6p1/6P1/P7/1QR5/2K5 w - - 0 30", solution: "Qgxg7+" },
  // 킹 앞 폰을 지키는 퀸을 8번째 가로줄로 끌어낸다
  { fen: "3r3k/6pp/3QN3/6q1/6Q1/6P1/8/K7 w - - 0 30", solution: "Qxd8+" },
  { fen: "k2r4/pp6/1q3Q2/2Q3n1/8/R6P/8/7K w - - 0 30", solution: "Qxd8+" },
  // 8번째 가로줄의 룩을 지키는 퀸을 g7로 끌어낸다
  {
    fen: "4r1k1/3Q1ppp/6RQ/p3q3/1P1b2P1/8/3K4/8 w - - 0 30",
    solution: "Qxg7+",
  },
];

/*
 * 전술 더하기(2026-12-08, docs/26 6절 「전술 더하기」): 모두 직접 만든 판이다. 기물을 무작위로 놓은 판에서 엔진으로
 * 골랐고(남의 문제집에서 옮긴 것은 없다), 기물 수는 처음 판에서 나올 수 있는 만큼(퀸 하나, 룩·비숍·나이트 둘,
 * 비숍 둘은 서로 다른 색 칸)만 썼다. 규칙에 맞는 판인지는 시험이 엔진 `setupProblems`로 본다.
 */

/** 이중 체크: 한 수 셋으로 모양을 익히고, 이중 체크로 킹을 몰아 다음 수에 메이트하는 두 수 다섯 */
const DOUBLE_CHECK: readonly ThemedRaw[] = [
  // 한 수: 비킨 기물도 체크하고, 길이 열린 뒤 기물도 체크한다
  { fen: "2k1N2R/2p1K3/8/8/8/8/8/8 w - - 0 30", solution: "Nd6#", mateIn: 1 },
  { fen: "k1K5/8/8/8/4R3/8/8/5b1B w - - 0 30", solution: "Ra4#", mateIn: 1 },
  { fen: "6bk/2K5/8/3pR3/8/8/1B6/8 w - - 0 30", solution: "Rh5#", mateIn: 1 },
  // 두 수: 이중 체크로 킹을 움직이게 한 뒤 메이트
  { fen: "3K2k1/7p/4R3/8/8/8/B4N2/8 w - - 0 30", solution: "Rg6+", mateIn: 2 },
  { fen: "8/3k1N1Q/2R2p2/8/4K3/8/8/8 w - - 0 30", solution: "Ne5+", mateIn: 2 },
  {
    fen: "5k2/3r4/6K1/8/5B2/5R2/4r3/8 w - - 0 30",
    solution: "Bd6+",
    mateIn: 2,
  },
  { fen: "1k6/3p4/8/4RK2/8/6B1/2Q5/8 w - - 0 30", solution: "Rb5+", mateIn: 2 },
  {
    fen: "4RN1k/8/2p2K2/5b2/8/8/3n4/8 w - - 0 30",
    solution: "Ng6+",
    mateIn: 2,
  },
];

/*
 * 전술 문제: 엔진으로 찾은 장면이다. tactics.test.ts가 모든 문제를 다시 확인한다.
 * - 정답 수가 그 전술 모양이다(`tacticsOf`)
 * - 세 수(흑·백·흑) 앞과 잡기 끝까지 읽으면 정답이 기물을 폰 둘 이상 얻고, 다른 수는 정답보다 폰 둘 이상 못하다
 * - 기물 값만 센 탐색(material-line.ts)으로도 흑이 어떻게 받든 기물을 폰 둘 이상 얻고 메이트로 끝나지 않는다
 * - 흑이 어떻게 받아도 전술이 노린 흑 기물을 잡는 백 수가 기물 셈으로 폰 둘 이상에 닿는다(`tacticLine`)
 * 그냥 공짜 기물을 잡는 수는 정답에서 뺐다. `line`은 흑의 가장 좋은 받기와 그 뒤 전술이 노린 기물을 잡는 백 수이다(해설 마지막
 * 줄이 말하고, 시험이 탐색과 같은지 본다). 기준이나 판 조건에 걸린 문제는 2026-12-13 고르기 도구로 다시 골랐다(docs/26 6절
 * 「기존 전술 묶음 다시 고르기」).
 */
const TACTIC_SETS: readonly {
  tactic: Tactic;
  summary: string;
  puzzles: readonly TacticRaw[];
}[] = [
  {
    tactic: "fork",
    summary:
      "한 기물로 두 곳을 함께 노려요. 흑은 하나만 지킬 수 있어요. 이런 수를 포크라고 해요.",
    puzzles: [
      {
        fen: "7k/8/8/Pp1Q4/8/1K1n4/3p4/5b2 w - - 0 30",
        solution: "Qh1+",
        line: ["Kg7", "Qxf1", "some"],
      },
      {
        fen: "8/7k/7r/1N6/5b2/2K2B2/Q7/8 w - - 0 30",
        solution: "Qf7+",
        line: ["Kh8", "Qxf4"],
      },
      {
        fen: "5R2/8/B2nk1q1/8/8/5K2/6NR/8 w - - 0 30",
        solution: "Nf4+",
        line: ["Ke5", "Nxg6+", "every"],
      },
      {
        fen: "8/1k6/8/6p1/6rb/8/1P1Q4/5K2 w - - 0 30",
        solution: "Qd7+",
        line: ["Kb6", "Qxg4", "every"],
      },
      {
        fen: "4n3/5b2/2k5/8/6p1/1P1R1NK1/7P/8 w - - 0 30",
        solution: "Ne5+",
        line: ["Kc5", "Nxf7", "some"],
      },
      {
        fen: "1KN1B3/5p2/2Q2R2/8/8/k6q/8/8 w - - 0 30",
        solution: "Rf3+",
        line: ["Qxf3", "Qxf3+"],
        more: {
          others: [
            ["Kb2", "Rxh3"],
            ["Ka2", "#"],
            ["Kb4", "#"],
          ],
        },
      },
      {
        fen: "8/8/n5k1/8/1R1N4/8/Kp6/8 w - - 0 30",
        solution: "Rb6+",
        line: ["Kh5", "Rxa6", "every"],
      },
      {
        fen: "1q5k/8/1N5n/3B4/8/8/5K1N/2R5 w - - 0 30",
        solution: "Rc8+",
        line: ["Qxc8", "Nxc8"],
        more: {
          others: [
            ["Kh7", "Rxb8"],
            ["Kg7", "Rxb8"],
            ["Ng8", "Rxb8"],
          ],
        },
      },
    ],
  },
  {
    tactic: "pin",
    summary:
      "기물은 퀸, 룩, 비숍과 나이트, 폰 차례로 값이 높아요. 내 룩·비숍·퀸이 한 줄로 흑 기물을 노리는데 그 너머 같은 줄에 값이 더 높은 흑 기물이 있으면, 앞 기물이 비킬 때 뒤 기물이 잡혀요. 뒤가 킹이면 앞 기물은 그 줄을 벗어날 수 없고, 움직여도 그 줄 위로만 갈 수 있어요. 이렇게 앞 기물을 그 줄에 묶는 수를 핀이라고 해요.",
    puzzles: [
      {
        fen: "8/2b4k/8/3b4/8/R4p2/5R2/2K5 w - - 0 30",
        solution: "Ra7",
        line: ["Kh6", "Rxc7", "some"],
      },
      {
        fen: "3bk3/5b2/8/8/8/6K1/8/2RR4 w - - 0 30",
        solution: "Rc8",
        line: ["Kf8", "Rcxd8+", "some"],
      },
      {
        fen: "8/8/2k2n2/4p3/6R1/6P1/7K/8 w - - 0 30",
        solution: "Rg6",
        line: ["Kd6", "Rxf6+", "every"],
      },
      {
        fen: "4kq2/8/8/p7/4P2R/7R/1K6/5n1B w - - 0 30",
        solution: "Rh8",
        line: ["Qxh8+", "Rxh8+", "some"],
      },
      {
        fen: "4n3/8/6k1/8/8/K7/4P1n1/2R5 w - - 0 30",
        solution: "Rg1",
        line: ["Nf6", "Rxg2+", "every"],
      },
      {
        fen: "6k1/4p3/8/6nP/8/R7/2K5/8 w - - 0 30",
        solution: "Rg3",
        line: ["Kh8", "Rxg5", "some"],
      },
      {
        fen: "2R5/1p3K2/8/3n3k/8/8/3P4/8 w - - 0 30",
        solution: "Rc5",
        line: ["b6", "Rxd5+", "some"],
      },
      {
        fen: "8/6k1/8/8/8/2q5/8/1KBB4 w - - 0 30",
        solution: "Bb2",
        line: ["Qxb2+", "Kxb2", "some"],
      },
    ],
  },
  {
    tactic: "skewer",
    summary:
      "내 룩·비숍·퀸으로 흑 킹이나 퀸을 한 줄로 노려 비키게 하고, 그 너머 같은 줄에 있던 흑 기물을 잡아요. 핀과 반대로 앞에 값이 더 높은 기물이 있어요. 이런 수를 스큐어라고 해요.",
    puzzles: [
      {
        fen: "3kq3/8/3p2PQ/3P4/8/8/1R6/3K4 w - - 0 30",
        solution: "Rb8+",
        line: ["Kd7", "Rxe8"],
        more: {
          regain: ["Kxe8"],
          others: [
            ["Ke7", "#"],
            ["Kc7", "Rxe8"],
          ],
        },
      },
      {
        fen: "8/4Q3/K7/8/5k1P/8/3b4/8 w - - 0 30",
        solution: "Qg5+",
        line: ["Kf3", "Qxd2", "every"],
      },
      {
        fen: "8/8/1B3k2/8/5p1r/2N5/4K1b1/1N6 w - - 0 30",
        solution: "Bd8+",
        line: ["Kg6", "Bxh4", "every"],
      },
      {
        fen: "5bq1/8/1B1k4/5Q2/8/P5p1/1n2K3/7R w - - 0 30",
        solution: "Bc5+",
        line: ["Kc6", "Bxf8", "every"],
        more: { guard: ["Qxf8", "Qxf8"] },
      },
      {
        fen: "8/8/3b1p2/7Q/5k2/8/R5K1/8 w - - 0 30",
        solution: "Qh2+",
        line: ["Kg4", "Qxd6", "some"],
      },
      {
        fen: "6q1/6k1/2P5/8/3N4/7K/7R/5B2 w - - 0 30",
        solution: "Rg2+",
        line: ["Kh7", "Rxg8", "every"],
        more: { regain: ["Kxg8"], promote: ["c7", "c8=Q"] },
      },
      {
        fen: "8/K7/5Q2/8/8/4k1P1/4r3/6q1 w - - 0 30",
        solution: "Qb6+",
        line: ["Kf3", "Qxg1"],
      },
    ],
  },
  {
    tactic: "discovered",
    summary:
      "내 룩·비숍·퀸의 길을 막고 있던 내 기물이 비키면, 그 길이 열려 흑 기물을 노리게 돼요. 비킨 기물도 다른 곳을 노려서, 흑은 두 노림을 한 번에 막지 못해요. 이런 수를 발견 공격이라고 해요.",
    puzzles: [
      {
        fen: "8/k7/8/8/7p/r1B1RR2/8/3K4 w - - 0 30",
        solution: "Bd4+",
        line: ["Kb7", "Rxa3", "every"],
      },
      {
        fen: "6K1/3R4/8/1P6/1r1N4/3k4/n6q/3B4 w - - 0 30",
        solution: "Nf3+",
        line: ["Ke3", "Nxh2", "some"],
        more: { regain: ["Rxb5"] },
      },
      {
        fen: "8/5k2/2R5/4p3/2N3nP/3R4/2q5/7K w - - 0 30",
        solution: "Nd6+",
        line: ["Kg7", "Rxc2", "every"],
      },
      {
        no: 8,
        fen: "7K/7p/1q6/8/8/2kB4/3R4/1rNR4 w - - 0 30",
        solution: "Ne2+",
        line: ["Kb3", "Rxb1+", "every"],
      },
      {
        no: 9,
        fen: "R7/5q1k/6r1/N5p1/8/1R2K3/B7/8 w - - 0 30",
        solution: "Rb7",
        line: ["Qxb7", "Nxb7", "some"],
      },
      {
        fen: "8/q7/8/4Pk2/2N2r2/2K5/B7/R7 w - - 0 30",
        solution: "Bb1+",
        line: ["Kg5", "Rxa7", "some"],
      },
      {
        fen: "B2k4/8/1R2P3/B4r2/8/6r1/8/1K4n1 w - - 0 30",
        solution: "Rb5+",
        line: ["Ke7", "Rxf5"],
        more: {
          regain: ["Kxe6"],
          others: [
            ["Ke8", "Rxf5"],
            ["Kc8", "Rxf5"],
          ],
        },
      },
    ],
  },
];

/*
 * 전술 더하기의 기물을 얻는 문제(2026-12-08). 위 「전술 더하기」 머리말처럼 직접 만든 판이고,
 * tactics-more-*.test.ts가 모양(`tacticsOf`)과 엔진 값 차, 기물 셈과 주된 수순(`line`, 위 전술 문제와 같음)을 다시 확인한다.
 */
const MORE_TACTIC_SETS: readonly {
  tactic: Tactic;
  summary: string;
  puzzles: readonly TacticRaw[];
}[] = [
  {
    tactic: "undermining",
    summary:
      "흑 기물 하나가 다른 흑 기물을 지키고 있으면, 지켜지는 기물을 잡아도 지키던 기물이 그 칸에서 내 기물을 다시 잡아요. 이렇게 잡힌 칸에서 다시 잡는 것을 되잡는다고 해요. 그럴 때는 지키는 기물을 먼저 잡아요. 흑이 어떤 기물로 되잡아도 지켜지던 기물은 지키는 흑 기물 없이 남아요. 이렇게 지키는 기물을 잡아 없애는 수를 지키는 기물 없애기라고 해요. 처음 잡는 흑 기물은 되잡히면 잡기만으로는 이득이 없어요. 이득은 지키는 기물을 잃은 다른 기물에서 나와요.",
    puzzles: [
      // 룩·비숍·퀸으로 지키는 기물을 잡는다(일곱째는 2026-12-13 다시 고른 판, docs/26 6절 「기존 전술 묶음 다시 고르기」)
      {
        fen: "6K1/8/b5k1/8/8/4R3/4rB2/4n3 w - - 0 30",
        solution: "Rxe2",
        line: ["Bxe2", "Bxe1", "some"],
      },
      {
        fen: "8/8/5bk1/2n5/7r/6K1/5R2/N7 w - - 0 30",
        solution: "Rxf6+",
        line: ["Kxf6", "Kxh4", "some"],
      },
      {
        fen: "3KR3/8/p7/8/4r1nR/1kn5/8/8 w - - 0 30",
        solution: "Rxe4",
        line: ["Nxe4", "Rxg4"],
      },
      {
        fen: "6k1/8/8/4rb2/1P3N2/K2n4/1Q6/4B3 w - - 0 30",
        solution: "Nxd3",
        line: ["Rb5", "Nc5", "some"],
        picked: true,
      },
      {
        fen: "8/2N5/8/3K3P/3bB1k1/5n2/7r/8 w - - 0 30",
        solution: "Bxf3+",
        line: ["Kxf3", "Kxd4"],
        more: { regain: ["Rxh5"] },
      },
      {
        fen: "r7/8/8/4kp1K/P2n4/4B3/2b5/2Q5 w - - 0 30",
        solution: "Bxd4+",
        line: ["Kxd4", "Qxc2", "some"],
      },
      {
        fen: "2R5/B7/3b4/1k6/8/3n4/2n5/2r2RK1 w - - 0 30",
        solution: "Rxc1",
        line: ["Nxc1", "Rxc2"],
      },
      {
        no: 9,
        fen: "4RK2/8/6R1/2P5/2n1r3/6nk/8/8 w - - 0 30",
        solution: "Rxg3+",
        line: ["Kxg3", "Rxe4"],
      },
    ],
  },
  {
    tactic: "overload",
    summary:
      "흑 기물 하나가 혼자서 두 기물을 지키는 일이 있어요. 그중 하나를 잡으면 그 칸을 되잡을 수 있는 흑 기물은 지키던 그 기물 하나뿐이에요. 되잡으러 가면 다른 하나는 지키는 기물 없이 남아요. 되잡지 않으면 잡힌 기물만큼 흑이 손해를 봐요. 이렇게 한 기물에 지킬 일을 너무 많이 맡겨 무너뜨리는 수를 과부하라고 해요. 처음 잡는 흑 기물은 되잡히면 잡기만으로는 이득이 없어요. 이득은 지키는 기물이 떠난 다른 기물에서 나와요.",
    puzzles: [
      {
        fen: "8/5N2/1n3R2/1R6/k1n5/6K1/1r6/8 w - - 0 30",
        solution: "Rxb2",
        line: ["Nxb2", "Rxb6"],
      },
      {
        no: 9,
        fen: "8/1K6/Qn2B3/6r1/2p3R1/4b3/8/2n4k w - - 0 30",
        solution: "Rxg5",
        line: ["Bxg5", "Qxb6"],
      },
      {
        no: 10,
        fen: "2rk4/1Qb5/1nPn4/8/8/2P4K/7B/8 w - - 0 30",
        solution: "Bxd6",
        line: ["Bxd6", "Qxb6+"],
        more: { close: true },
      },
      {
        fen: "1Q6/1n5k/6b1/pr1n4/8/K1P5/R5B1/8 w - - 0 30",
        solution: "Bxd5",
        line: ["Rxd5", "Qxb7+"],
        more: { close: true },
        picked: true,
      },
      {
        no: 12,
        fen: "8/Q6R/2K5/8/1P1q4/5n2/5k1r/8 w - - 0 30",
        solution: "Rxh2+",
        line: ["Nxh2", "Qxd4+"],
        more: { close: true },
        picked: true,
      },
      {
        no: 13,
        fen: "3K4/5b2/P5Pn/8/6n1/7B/8/3k4 w - - 0 30",
        solution: "Bxg4+",
        line: ["Nxg4", "gxf7"],
        more: { close: true },
        picked: true,
      },
      {
        fen: "qr1n3R/8/1r6/7P/1k1B4/8/Q4N2/4K3 w - - 0 30",
        solution: "Qxa8",
        line: ["Rxa8", "Bxb6", "some"],
      },
      {
        no: 11,
        fen: "8/4R2K/2B5/Nb6/8/1r2Pn2/3n4/3k4 w - - 0 30",
        solution: "Bxf3+",
        line: ["Nxf3", "Nxb3", "some"],
      },
    ],
  },
  {
    tactic: "interference",
    summary:
      "룩·비숍·퀸은 가로·세로·대각선 한 줄로 멀리 떨어진 기물도 지켜요. 그 줄 사이 빈칸에 내 기물을 놓으면 줄이 끊겨 더는 지키지 못해요. 이렇게 지키는 줄 사이에 내 기물을 끼워 넣는 수를 사이에 끼우기라고 해요. 이 묶음은 끼워 넣는 기물이 체크도 해서, 흑은 체크부터 풀어야 해요.",
    puzzles: [
      {
        fen: "3K4/8/1B3R2/7N/8/P2bb2q/8/3B3k w - - 0 30",
        solution: "Bf3+",
        line: ["Qxf3", "Rxf3"],
        more: {
          regain: ["Bxb6+"],
          close: true,
          others: [
            ["Qg2", "Bxe3"],
            ["Kg1", "Bxe3+"],
            ["Kh2", "Bxe3"],
          ],
        },
        picked: true,
      },
      {
        fen: "6B1/7K/R7/Nk6/q4n2/6B1/1r6/8 w - - 0 30",
        solution: "Bc4+",
        line: ["Kc5", "Bxf4"],
        more: { block: ["Qxc4", "Nxc4", "Kxc4", "Bxf4"] },
      },
      {
        fen: "8/8/8/5PR1/3k2n1/4p3/8/2Nq2NK w - - 0 30",
        solution: "Ne2+",
        line: ["Ke5", "Rxg4"],
        more: { regain: ["Kxf5"], block: ["Qxe2", "Nxe2+"] },
      },
      {
        fen: "4B3/2b4q/3N3k/2RKp3/8/2P5/8/7r w - - 0 30",
        solution: "Nf7+",
        line: ["Kh5", "Rxc7", "some"],
        more: { block: ["Qxf7+", "Bxf7"] },
      },
      {
        fen: "8/4N3/3NnR2/k7/6R1/8/q3B1p1/4K3 w - - 0 30",
        solution: "Nc4+",
        line: ["Kb5", "Rxe6", "some"],
        more: { block: ["Qxc4", "Bxc4"] },
      },
      {
        fen: "q7/8/p7/2k2K2/8/5n2/P4N2/3Q4 w - - 0 30",
        solution: "Ne4+",
        line: ["Kb5", "Qxf3", "some"],
        more: { block: ["Qxe4+", "Kxe4"] },
        picked: true,
      },
      {
        no: 9,
        fen: "n4R2/7k/P7/8/4q3/1R6/5K2/8 w - - 0 30",
        solution: "Rb7+",
        line: ["Nc7", "Rxc7+", "some"],
        more: {},
        picked: true,
      },
      {
        fen: "7n/2R5/1B3K2/4r3/4N3/8/k7/q4b2 w - - 0 30",
        solution: "Nc3+",
        line: ["Kb2", "Kxe5", "some"],
        more: { block: ["Qxc3", "Rxc3"] },
      },
    ],
  },
  {
    tactic: "intermezzo",
    summary:
      "잡을 수 있는 흑 기물이 있으면 바로 잡고 싶어져요. 하지만 그 전에 체크를 하면 흑은 체크부터 풀어야 해요. 그사이 잡을 기물은 그대로 남아 있어서, 체크한 뒤에 잡아도 늦지 않아요. 이 묶음에서는 체크부터 두는 쪽이 바로 잡는 쪽보다 더 많이 얻어요. 이렇게 뻔한 수 앞에 상대가 꼭 받아야 하는 수를 끼워 넣는 것을 중간 수라고 해요.",
    puzzles: [
      {
        fen: "2n5/1K6/8/2k3Br/8/2P5/8/8 w - - 0 30",
        solution: "Be3+",
        line: ["Kc4", "Kxc8"],
        more: {
          regain: ["Kxc3"],
          others: [
            ["Kd5", "Kxc8"],
            ["Kb5", "Kxc8"],
            ["Kd6", "Kxc8"],
          ],
        },
      },
      {
        no: 9,
        fen: "8/5R2/7n/5p1B/2k5/3q4/8/KN1R4 w - - 0 30",
        solution: "Rc7+",
        line: ["Kb3", "Rxd3+", "every"],
      },
      {
        fen: "5B2/1R6/qnK5/8/8/8/8/4k3 w - - 0 30",
        solution: "Bb4+",
        line: ["Kf1", "Rxb6", "every"],
        more: { guard: ["Qxb6+", "Kxb6"] },
      },
      {
        fen: "8/q7/8/7B/5k1N/2K3n1/R3Q3/8 w - - 0 30",
        solution: "Qg4+",
        line: ["Ke5", "Rxa7"],
        more: { regain: ["Nxh5", "Qxh5+"], others: [["Ke3", "#"]] },
      },
      {
        no: 10,
        fen: "6k1/8/7b/P4N2/3q4/1p2RB2/6n1/7K w - - 0 30",
        solution: "Re8+",
        line: ["Kf7", "Nxd4"],
        more: {
          regain: ["Kxe8"],
          others: [
            ["Kh7", "Nxd4"],
            ["Bf8", "Nxd4"],
          ],
        },
        picked: true,
      },
      {
        fen: "8/8/7b/7K/8/1r3N1k/3R4/8 w - - 0 30",
        solution: "Ng1+",
        line: ["Kg3", "Kxh6"],
      },
      {
        fen: "8/8/1N6/k5p1/6R1/3n4/4K3/8 w - - 0 30",
        solution: "Nc4+",
        line: ["Kb5", "Kxd3", "every"],
      },
      {
        no: 11,
        fen: "n7/1Kp5/7P/6Br/7Q/5k1r/8/8 w - - 0 30",
        solution: "Qf4+",
        line: ["Kg2", "Kxa8", "every"],
      },
    ],
  },
];

/*
 * 전술 더하기 둘째 묶음(2026-12-12)의 기물을 얻는 문제. 씨앗을 정한 무작위 판에서 고르기 도구(`tactics-select-suite.ts`, bench
 * `tactics-select.strength.ts`)로 골랐다. tactics-more-c·d.test.ts가 모양과 엔진 값 차를, tactics-ideas.test.ts가 개념 짝과
 * 수 겉모습 지름길을 다시 확인한다. `line`은 기물 값만 센 탐색이 고른 주된 수순 첫 두 수이고 해설이 한 줄로 말한다(시험이 같은지
 * 본다). 데스페라도는 설명만 둔다(까닭은 docs/26 6절 「전술 더하기 둘째 묶음」)
 */
const STATIC_TACTIC_SETS: readonly {
  tactic: Tactic;
  summary: string;
  puzzles: readonly TacticRaw[];
}[] = [
  {
    tactic: "trapped",
    summary:
      "흑 기물을 노려도 보통은 다른 칸으로 피하면 그만이에요. 그런데 그 기물이 갈 수 있는 칸마다 내 기물이 노리고 있으면, 그대로 있어도 어디로 옮겨도 잡혀요. 이렇게 도망칠 곳이 없는 기물을 갇힌 기물이라고 해요. 노리려는 흑 기물이 갈 수 있는 칸을 하나씩 짚으며, 그 칸을 내 기물이 노리는지 봐요. 갇힌 기물은 도망칠 칸이 없어 흑이 살리기 어려워요. 그래서 흑은 그 기물이 잡히기 전에 내 기물을 하나라도 잡아 손해를 줄이려 하기도 해요. 이렇게 어차피 잡힐 기물로 먼저 잡는 수를 데스페라도라고 해요. 맞힌 뒤 해설의 마지막 줄은 흑이 받은 뒤 이어지는 수예요.",
    puzzles: [
      {
        fen: "b2K4/8/1R6/1N1k4/2R5/4P1n1/8/1N6 w - - 0 30",
        solution: "Rc8",
        line: ["Bc6", "Rcxc6", "some"],
      },
      {
        fen: "8/8/1n6/3Q2n1/3K2k1/P1B5/8/8 w - - 0 30",
        solution: "Qc6",
        line: ["Nc4", "Qxc4", "some"],
      },
      {
        fen: "3n4/2k3N1/8/3P4/2N5/6b1/2PB4/6K1 w - - 0 30",
        solution: "Nf5",
        line: ["Nf7", "Nxg3", "some"],
      },
      {
        fen: "8/4R3/8/8/5k2/1Q6/6n1/3K4 w - - 0 30",
        solution: "Qh3",
        line: ["Kg5", "Qxg2+", "every"],
      },
      {
        fen: "n1K5/8/8/1p3P2/8/7k/8/1B6 w - - 0 30",
        solution: "Kb7",
        line: ["Nb6", "Kxb6", "every"],
      },
      {
        fen: "3b4/8/5p2/1K6/1Q6/8/2k5/3n4 w - - 0 30",
        solution: "Qd6",
        line: ["Be7", "Qxe7", "some"],
      },
      {
        fen: "8/n7/P2K4/2P5/4Q3/k7/8/8 w - - 0 30",
        solution: "Qb7",
        line: ["Ka2", "Qxa7", "some"],
      },
      {
        fen: "6n1/3k4/8/3K4/P7/8/5n2/7Q w - - 0 30",
        solution: "Qf3",
        line: ["Nh6", "Qxf2", "some"],
      },
    ],
  },
  {
    tactic: "clearance",
    summary:
      "내 기물 하나가 다른 내 기물이 쓰려는 칸이나 길을 막고 있을 때가 있어요. 막고 있는 기물을 먼저 옮기면, 다음 수에 다른 기물이 그 빈칸으로 가거나 그 칸을 지나가서 흑 기물을 잡거나 포크를 걸어요. 이 묶음의 문제에서는 옮기는 기물이 체크도 해서, 흑은 체크부터 풀어야 해요. 흑이 체크를 어떻게 풀어도 방금 비운 칸을 쓰는 다음 수가 남아 있어요. 이렇게 다른 내 기물이 쓰도록 칸이나 길을 비우는 수를 길 비우기라고 해요.",
    // 차례: 10번은 백이 둘 수 있는 체크가 정답 하나뿐이라 개념 없이도 고를 수 있고, 다음 수가 11번과 같은 Nf7+라 앞자리와 바로
    // 옆자리에 두지 않는다(2026-12-28 HQ 리뷰). `no`가 없는 문제는 묶음 안 차례가 번호라 자리를 옮기지 않는다
    puzzles: [
      {
        no: 12,
        fen: "k7/prRN4/4N3/1q6/8/2K5/8/8 w - - 0 30",
        solution: "Rc8+",
        line: ["Rb8", "Nc7+"],
      },
      {
        no: 11,
        fen: "7q/N4Q2/3N2n1/1KB1b1k1/7r/8/8/8 w - - 0 30",
        solution: "Qf5+",
        line: ["Kh6", "Nf7+"],
      },
      {
        fen: "8/K7/8/B2q1p1N/k5r1/8/2R1Q3/7N w - - 0 30",
        solution: "Ra2+",
        line: ["Qxa2", "Qxa2+"],
        more: { others: [["Kb3", "#"]] },
      },
      {
        fen: "5K2/8/1N6/8/2Q4b/k7/3q4/7r w - - 0 30",
        solution: "Qa4+",
        line: ["Kb2", "Nc4+"],
      },
      {
        no: 9,
        fen: "8/8/8/5rr1/P5NK/4p2R/5N2/5bk1 w - - 0 30",
        solution: "Rg3+",
        line: ["Bg2", "Nh3+"],
      },
      {
        fen: "5nbk/8/8/8/6RB/5K2/7q/8 w - - 0 30",
        solution: "Bf6+",
        line: ["Kh7", "Rh4+"],
        more: { regain: ["Qxh4", "Bxh4"] },
      },
      {
        no: 10,
        fen: "5b1N/5R2/P2q2Pk/8/K7/8/8/8 w - - 0 30",
        solution: "Rh7+",
        line: ["Kg5", "Nf7+"],
      },
      {
        fen: "6bk/8/8/8/3R4/7K/1q1n4/6B1 w - - 0 30",
        solution: "Rh4+",
        line: ["Bh7", "Bd4+", "every"],
        more: { regain: ["Qxd4", "Rxd4"] },
      },
    ],
  },
  {
    tactic: "decoy",
    summary:
      "내 나이트로 흑 킹과 퀸을 함께 노리고 싶은데, 둘 가운데 하나가 알맞은 칸에 없을 때가 있어요. 그때 내 기물을 내주어 그 칸으로 불러들이는 수를 끌어들이기라고 해요. 먼저 내 나이트가 한 수로 가서 킹이나 퀸 하나를 노릴 수 있는 칸을 찾아요. 그다음 나머지 하나가 어느 칸으로 오면 나이트에 함께 걸리는지 봐요. 그 칸에 내 기물을 내주며 체크해요. 흑이 잡으면 그 칸으로 끌려와서, 나이트가 둘을 함께 노려 퀸을 얻어요. 흑이 잡지 않고 피하거나 막을 수 있으면, 그때 메이트할 수 있는지도 미리 봐요. 빗나가게 하기는 지키던 흑 기물을 떠나게 하고, 끌어들이기는 내가 노릴 칸으로 오게 해요.",
    // 차례: 흑의 받기가 하나뿐인 둘(퀸 끌어들이기, 킹 끌어들이기) → 킹이 피할 수 있는 킹 끌어들이기 둘 → 퀸으로 막을 수 있는 퀸 끌어들이기 →
    // 4번과 닮은 킹 끌어들이기 → 폰을 잡으며 포크하는 킹 끌어들이기. 닮은 4·6번과, 룩과 나이트가 2번에서 한 칸씩 옆인 4번은 떨어뜨려
    // 둔다(바로 앞 문제를 따라 하면 풀린다). 잡지 않는 받기 뒤에는 모두 백이 한 수로 메이트한다. 문제마다 나이트가 아닌 기물로 하는 다른 조용한 체크가 있다(docs/26 6절 「다른 체크가 있는 끌어들이기」)
    puzzles: [
      {
        fen: "3b4/4q3/Kn6/5B2/5P2/7N/R7/7k w - - 0 30",
        solution: "Be4+",
        line: ["Qxe4", "Nf2+"],
      },
      {
        fen: "k7/p3q3/B4p2/1R2N3/2KP4/8/6n1/8 w - - 0 30",
        solution: "Rb8+",
        line: ["Kxb8", "Nc6+"],
      },
      {
        fen: "8/8/3Pq3/6KN/8/6R1/7k/7n w - - 0 30",
        solution: "Rg2+",
        line: ["Kxg2", "Nf4+"],
        more: { others: [["Kh3", "#"]] },
      },
      {
        fen: "1k6/p4q2/2R5/Kp6/2N5/3P4/8/8 w - - 0 30",
        solution: "Rc8+",
        line: ["Kxc8", "Nd6+"],
        more: { others: [["Kb7", "#"]] },
      },
      {
        fen: "k7/8/NP1q4/7p/7p/8/B3K3/8 w - - 0 30",
        solution: "Bd5+",
        line: ["Qxd5", "Nc7+"],
        more: { others: [["Qc6", "#"]] },
      },
      {
        fen: "5k2/6p1/p3R3/5K2/2q1N3/5P2/8/8 w - - 0 30",
        solution: "Re8+",
        line: ["Kxe8", "Nd6+"],
        more: { others: [["Kf7", "#"]] },
      },
      {
        fen: "3N2kn/3K1R2/1P2p3/2q5/8/8/8/8 w - - 0 30",
        solution: "Rg7+",
        line: ["Kxg7", "Nxe6+"],
        more: { others: [["Kf8", "#"]] },
      },
    ],
  },
  {
    tactic: "xray",
    summary:
      "흑 기물을 잡으면 흑이 그 칸을 되잡을 수 있어 손해로 보일 때가 있어요. 그런데 되잡으러 올 흑 기물 뒤 같은 줄에 내 룩·비숍·퀸이 있으면, 그 흑 기물이 칸을 떠나는 순간 줄이 열려 내 기물이 다시 잡아요. 이렇게 사이에 낀 흑 기물 너머에서 줄로 칸을 지키는 것을 엑스레이라고 해요. 흑 기물이 사이에 끼어 있다고 그 줄의 내 기물을 지킴에서 빼고 세면, 이득인 잡기를 놓쳐요.",
    // 차례: 주된 수순이 엑스레이 되잡기(흑이 되잡고 줄 너머 백 기물이 다시 잡음)인 문제를 앞에 둔다. xray-9는 흑이 되잡지 않고
    // 킹을 피하는 수순이라 맨 뒤에 둔다. 엑스레이 개념 짝 시험(틀린 생각이 정답 아닌 수에도 걸림)은 xray-9의 나이트 수 Ne4+
    // 하나에 기댄다(`tactics-ideas.test.ts`, docs/26 6절 「과부하·중간 수 다시 고르기」)
    puzzles: [
      {
        fen: "1n4R1/1rr3n1/1R6/B7/7P/8/8/1K4k1 w - - 0 30",
        solution: "Rxb8",
        line: ["Rxb8", "Rxb8"],
      },
      {
        fen: "2n2r2/1nR5/1r6/4k3/2B5/1R5K/8/8 w - - 0 30",
        solution: "Rxb7",
        line: ["Rxb7", "Rxb7", "some"],
      },
      {
        fen: "R1n5/8/8/8/2r5/1k6/8/n1rRK3 w - - 0 30",
        solution: "Rxa1",
        line: ["Rxa1", "Rxa1", "some"],
      },
      {
        fen: "4k3/8/2Rb1rR1/2n5/7N/8/5r2/4K3 w - - 0 30",
        solution: "Rxd6",
        line: ["Rxd6", "Rxd6", "some"],
      },
      {
        no: 8,
        fen: "1k4K1/8/5R2/Rnr2Q2/8/b3q2P/8/8 w - - 0 30",
        solution: "Rxb5+",
        line: ["Rxb5", "Qxb5+"],
      },
      {
        fen: "3bQ3/8/2B1n1q1/3R3b/8/8/k4K2/8 w - - 0 30",
        solution: "Rxh5",
        line: ["Bb6+", "Kf1", "some"],
        more: { regain: ["Qxe8", "Bxe8"] },
      },
      {
        no: 9,
        fen: "3RR1n1/3n4/1P2q1P1/5Q1K/5r2/6N1/b2k1r2/8 w - - 0 30",
        solution: "Rxd7+",
        line: ["Kc1", "Rc7+"],
        more: { close: true },
      },
    ],
  },
];

export const CHESS_PUZZLE_SETS: readonly ChessPuzzleSet[] = [
  {
    id: "mate1",
    title: "한 수 메이트",
    summary: "한 수로 체크를 걸어 킹이 피할 곳을 없애요.",
    puzzles: MATE_IN_ONE.map((p, i) => ({
      id: `mate1-${i + 1}`,
      kind: "mate",
      mateIn: 1,
      ...p,
    })),
  },
  {
    id: "mate2",
    title: "두 수 메이트",
    summary: "상대가 어떻게 받아도 다음 수에 메이트가 되는 첫 수를 찾아요.",
    puzzles: MATE_IN_TWO.map((p, i) => ({
      id: `mate2-${i + 1}`,
      kind: "mate",
      mateIn: 2,
      ...p,
    })),
  },
  {
    id: "mate3",
    title: "세 수 메이트",
    summary:
      "상대가 어떻게 받아도 세 수 안에 메이트가 되는 첫 수를 찾아요. 둘째 수부터는 메이트로 가는 수면 무엇이든 돼요.",
    puzzles: MATE_IN_THREE.map((p, i) => ({
      id: `mate3-${i + 1}`,
      kind: "mate",
      mateIn: 3,
      ...p,
    })),
  },
  {
    id: "king-pawn",
    title: "킹과 폰",
    summary:
      "킹과 폰 하나가 킹 하나를 이기는 판이에요. 폰부터 밀면 비겨요. 폰보다 킹을 먼저 움직여 이기는 한 수를 찾아요.",
    puzzles: KING_AND_PAWN.map((p, i) => ({
      id: `king-pawn-${i + 1}`,
      kind: "endgame" as const,
      ...p,
    })),
  },
  {
    id: "outside-pawn",
    title: "바깥 패스 폰",
    summary:
      "폰 앞쪽으로 같은 세로줄과 바로 옆 세로줄에 상대 폰이 하나도 없으면, 끝줄까지 가는 길을 막을 폰이 없어요. 이런 폰을 패스 폰이라고 해요. 판 가장자리 쪽에서 다른 폰들과 멀리 떨어진 패스 폰은 바깥 패스 폰이라고 해요. 폰은 서 있는 세로줄 이름을 붙여 a폰·b폰처럼 불러요. 「폰을 퀸으로 만들기」에서 배웠듯 흑 킹이 폰의 사각형 밖에 있으면 폰은 퀸이 돼요. 그래서 흑 킹은 바깥 패스 폰의 사각형 안에 머물러야 해서 판 가장자리 쪽에 붙잡혀요. 그사이 백 킹은 반대쪽 흑 폰을 잡으러 가요. 이기는 단 하나의 수를 찾아요.",
    puzzles: OUTSIDE_PAWN.map((p, i) => ({
      id: `outside-pawn-${i + 1}`,
      kind: "outside" as const,
      ...p,
    })),
  },
  ...TACTIC_SETS.map((s) => ({
    id: s.tactic,
    title: TACTIC_NAMES[s.tactic],
    summary: s.summary,
    puzzles: tacticPuzzles(s.tactic, s.puzzles),
  })),
  {
    id: "back-rank",
    title: "뒷줄 메이트",
    summary:
      "흑 킹이 흑 쪽 끝 가로줄(8번째 가로줄)에 있고, 킹 바로 아래 7번째 가로줄 칸들을 흑 폰이 막고 있으면 킹은 8번째 가로줄을 벗어나지 못해요. 그때 룩이나 퀸으로 8번째 가로줄을 따라 체크하면 킹이 피할 곳이 없어요. 흑 쪽에서 보면 맨 뒷줄이라 이런 메이트를 뒷줄 메이트라고 해요. 처음 두 문제는 한 수로 메이트해요. 나머지는 두 수 메이트예요. 8번째 가로줄을 지키는 흑 기물을 첫 수로 잡거나, 체크로 막으러 오게 한 뒤 다음 수에 그 기물을 잡으며 메이트해요.",
    puzzles: BACK_RANK.map(({ mateIn, ...p }, i) => ({
      id: `back-rank-${i + 1}`,
      kind: "mate" as const,
      mateIn,
      theme: "back-rank" as const,
      ...p,
    })),
  },
  {
    id: "deflection",
    title: "빗나가게 하기",
    summary:
      "흑 기물 하나가 메이트할 칸을 지키고 있으면 그 칸에서 메이트할 수 없어요. 그 기물이 잡거나 막으러 갈 수밖에 없는 수를 먼저 두면, 그 기물은 다른 칸으로 끌려가고 지키던 칸이 비어요. 이렇게 지키는 기물을 제자리에서 끌어내는 수를 빗나가게 하기라고 해요. 모두 두 수 메이트예요. 첫 수로 지키는 기물을 끌어내고, 다음 수에 그 기물이 지키던 칸에서 메이트해요.",
    puzzles: DEFLECTION.map((p, i) => ({
      id: `deflection-${i + 1}`,
      kind: "mate" as const,
      mateIn: 2 as const,
      theme: "deflection" as const,
      ...p,
    })),
  },
  {
    id: "double-check",
    title: "이중 체크",
    summary:
      "체크하는 기물이 하나면 흑은 킹을 피하거나, 사이를 막거나, 체크한 기물을 잡아서 체크를 풀어요. 발견 공격에서처럼 내 룩·비숍·퀸의 길을 막던 내 기물이 비키면, 길이 열린 기물이 체크해요. 이때 비킨 기물도 체크하면 두 기물이 한꺼번에 체크해요. 이런 체크를 이중 체크라고 해요. 한 수로 두 체크를 함께 막거나 잡을 수는 없어서 흑은 킹을 옮길 수밖에 없어요. 처음 세 문제는 한 수로 메이트해요. 나머지 다섯은 이중 체크로 킹을 움직이게 한 뒤 다음 수에 메이트하는 두 수 메이트예요.",
    puzzles: DOUBLE_CHECK.map(({ mateIn, ...p }, i) => ({
      id: `double-check-${i + 1}`,
      kind: "mate" as const,
      mateIn,
      theme: "double-check" as const,
      ...p,
    })),
  },
  ...[...MORE_TACTIC_SETS, ...STATIC_TACTIC_SETS].map((s) => ({
    id: s.tactic,
    title: TACTIC_NAMES[s.tactic],
    summary: s.summary,
    puzzles: tacticPuzzles(s.tactic, s.puzzles),
  })),
];
