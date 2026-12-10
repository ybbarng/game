/*
 * 체스 수 배우기 「기본 엔드게임」(docs/23): 킹+퀸 대 킹, 킹+룩 대 킹, 킹+룩 둘 대 킹을 메이트하는 단원과 연습.
 * 단원 글의 방법은 `endgame-guide.ts`의 `guideMove`와 한 단계씩 같다. 퀸과 룩이 같은 방법을 쓴다.
 * 룩 둘(사다리 메이트)은 `ladder-guide.ts`의 `ladderMove`, 글은 `ladder-lesson.ts`. 흑은 메이트 거리 표 대신
 * 짧은 깊이 탐색으로 버틴다(`@game/chess-ai` `krrk.ts`).
 * - 단원: 읽는 쪽 차례대로 늘어놓은 쪽(page). 쪽마다 판 그림(FEN)과, 그 판에서 방법이 고르는 수를 초록 고리로
 * - 연습: 시작 판(FEN)에서 흑 킹(컴퓨터)이 메이트 거리 표로 가장 오래 버틴다. 정해진 수 안에 메이트하면 성공,
 *   스테일메이트·퀸(룩)을 내줌·수를 넘김은 실패
 * 시험: `endgame-guide.test.ts`(방법이 정해진 수 안에 메이트, 그림의 수가 그 단계의 수), `endgame-terms.test.ts`(용어 순서)
 * 킹과 폰(P)은 메이트 대신 폰을 무사히 퀸으로 바꾸면 성공이다. 방법은 `pawn-guide.ts`, 글은 `pawn-lesson.ts`,
 * 흑 킹은 킹+폰 대 킹 승급 거리 표로 가장 오래 버틴다(`@game/chess-ai` `kpk.ts`의 `kpkDefense`).
 * 룩 끝내기 필리도르 자리(PH)는 지키는 쪽이 되어 흑(킹+룩+폰)을 막는다. 정해진 수를 버티거나 흑 폰을 잡거나 룩을 바꿔
 * 비기는 판이 되면 성공. 방법은 `@game/chess-ai` `rook-ending.ts`의 `philidorMove`, 글은 `rook-lesson.ts`,
 * 흑은 `philidorAttack`으로 둔다(docs/26 6절 「룩 끝내기 기초」).
 * 룩 끝내기 루세나 자리(LU)는 이기는 쪽이 되어 폰을 퀸으로 만들거나 흑 룩을 잡아 이기는 판을 만들면 성공, 흑이 다음 수에
 * 비기는 판을 만들 수 있게 되거나 아무도 지키지 않는 내 룩을 잡을 수 있게 되거나 정해진 수를 넘기면 실패. 방법은
 * `lucenaMove`, 글은 `rook-lesson.ts`, 흑은 `lucenaDefense`(지키지 않은 룩 잡기 → 바로 비기는 수 → 방법이 이기기까지
 * 가장 오래 걸리는 수). 시험은 `lucena-lesson.test.ts`.
 * 비숍과 나이트(BN)는 가운데에서 구석 둘레로 모는 수순과 W 기동 수순(`@game/chess-ai` `kbnk-line.ts`)으로 흑 킹을
 * 바른 구석으로 몰아 메이트하면 성공. 정해진 수는 연습마다 다르다(`kbnkDrillLimits`). 글은
 * `kbnk-lesson.ts`, 흑은 킹+비숍+나이트 대 킹 메이트 거리 표로 가장 오래 버틴다(`kbnkDefense`). 판정은 `kbnkVerdict`:
 * 스테일메이트·비숍이나 나이트를 내줌·비기는 판은 실패, 흑이 가장 오래 버티면 정해진 수 안에 메이트할 수 없게 된 수도
 * 실패(limit). 표는 몇 초 걸려 화면이 일꾼(`kbnk-load.ts`)에서 만든다. 시험은 `kbnk-lesson.test.ts`, 표·수순 확인은 bench.
 */

import {
  inCheckSide,
  type KrrkBoard,
  type KxkPiece,
  kbnkDefense,
  kbnkDrillLines,
  kbnkFastest,
  kbnkLineMove,
  kbnkPlay,
  kbnkVerdict,
  kbnkWhiteDistance,
  kbnkWhiteMoves,
  kpkBlackMoves,
  kpkDefense,
  kpkWhiteDistance,
  kpkWins,
  krrkBlackMoves,
  krrkBlackPlayed,
  krrkDefense,
  krrkMated,
  krrkStalemate,
  krrkWhiteMoves,
  krrkWhitePlayed,
  kxkDefense,
  kxkMated,
  kxkStalemate,
  kxkWhiteDistance,
  kxkWhiteMoves,
  type LucenaRule,
  lucenaDefense,
  lucenaMove,
  lucenaVerdict,
  type PhilidorRule,
  philidorAttack,
  philidorMove,
  playRook,
  type QpState,
  qpDefense,
  qpFind,
  qpMated,
  qpMoves,
  qpPlay,
  qpVerdict,
  type RookEnding,
  type RpState,
  rookCells,
  rookMoves,
  rookOutcome,
  rpDefense,
  rpFind,
  rpMated,
  rpMoves,
  rpPlay,
  rpVerdict,
  toRookEnding,
} from "@game/chess-ai";
import { type Cell, parseFen } from "@game/chess-engine";

import { obj, ro, subj, topic, wa } from "@/lib/josa";

import {
  type Frame,
  type GuideRule,
  guideMove,
  type KxkBoard,
  type Tie,
  whitePlayed,
} from "./endgame-guide";
import {
  KBNK_RULE,
  type KbnkRule,
  kbnkDrillFen,
  kbnkMoveNote,
  kbnkPages,
  kbnkSteps,
} from "./kbnk-lesson";
import {
  QP_LIMIT,
  type QpRule,
  qpCells,
  qpDrillFen,
  qpDrillLimits,
  qpDrillLines,
  qpFromFen,
  qpGuide,
  qpPages,
  qpSteps,
} from "./kqkp-lesson";
import {
  RP_LIMIT,
  type RpRule,
  rpCells,
  rpDrillFen,
  rpDrillLimits,
  rpDrillLines,
  rpFromFen,
  rpGuide,
  rpPages,
  rpSteps,
} from "./krkp-lesson";
import { type LadderRule, ladderMove } from "./ladder-guide";
import { ladderPages, ladderSteps } from "./ladder-lesson";
import {
  type PawnRule,
  pawnGuide,
  pawnPlayed,
  pawnStalemate,
  pawnWhiteMoves,
  safeQueen,
} from "./pawn-guide";
import { pawnPages, pawnSteps } from "./pawn-lesson";
import {
  lucenaPages,
  lucenaSteps,
  philidorPages,
  philidorSteps,
} from "./rook-lesson";

/**
 * 연습 기물: 퀸 하나(Q), 룩 하나(R), 룩 둘(RR), 폰 하나(P, 퀸으로 만들기),
 * 룩 끝내기 루세나 자리(LU, 이기기)·필리도르 자리(PH, 지키기), 비숍과 나이트(BN), 퀸 대 폰(QP), 룩 대 폰(RP)
 */
export type EndgamePiece =
  | KxkPiece
  | "RR"
  | "P"
  | "LU"
  | "PH"
  | "BN"
  | "QP"
  | "RP";

/** 방법의 단계 이름(퀸·룩 하나, 룩 둘, 폰, 루세나, 필리도르, 비숍과 나이트, 퀸 대 폰, 룩 대 폰) */
export type MethodRule =
  | GuideRule
  | LadderRule
  | PawnRule
  | LucenaRule
  | PhilidorRule
  | KbnkRule
  | QpRule
  | RpRule;

/**
 * 연습의 목표: 메이트(mate), 폰을 퀸으로(queen), 이기는 판 만들기(win), 버티기(hold),
 * 흑 폰을 막아 이기기(stop, 폰이나 승급한 기물을 잡아 킹+퀸(룩) 대 킹이 되거나 메이트)
 */
export const DRILL_GOAL: Record<
  EndgamePiece,
  "mate" | "queen" | "win" | "hold" | "stop"
> = {
  Q: "mate",
  R: "mate",
  RR: "mate",
  P: "queen",
  LU: "win",
  PH: "hold",
  BN: "mate",
  QP: "stop",
  RP: "stop",
};

/**
 * 기물마다 연습에서 메이트해야 하는 수(백의 수). 방법대로 두면 모든 판에서 퀸 22수·룩 27수 안에 끝난다.
 * 룩 둘은 흑이 어떻게 받아도 표본 8만여 판에서 18수 안에 끝났다(ladder-guide.test.ts).
 * 폰은 퀸이 될 때까지의 수다. 방법이 쓰는 범위의 판 모두에서 흑이 어떻게 받아도 8수 안에 퀸이 됐다(pawn-guide.test.ts).
 * 단계를 하나씩 빼 보면 「쉬기」 60판·「옆에서 밀기」 196판·「스테일메이트 피하기」 10판이 실패한다.
 * 필리도르는 버텨야 하는 수다(그 사이 흑이 바로 이기는 수가 생기지 않으면 성공, 끝까지 비기는지는 판정하지 않는다).
 * 방법대로 두면 표본 판(흑 폰 4번째 가로줄의 필리도르 자리, a~h폰) 모두에서 흑이 어떻게 두어도 끝까지 이기지 못함을
 * bench(`chess-ai` `rook-ending.strength.ts`)가 확인했다.
 * 루세나는 이기는 판을 만들 때까지의 수다. 방법대로 두면 강의 범위 490판(거울 포함) 모두에서 흑이 어떻게 두어도 10수 안에
 * 이긴다(bench)
 * 비숍과 나이트는 W 기동 수순(21수, 흑이 가장 오래 버틸 때)에 몇 수 여유를 둔 수다. 흑 킹이 W 기동 둘레에 있는 연습 판
 * 셋 모두에서 수순대로 두면 흑 컴퓨터가 수순 그대로 받아 이 수 안에 메이트한다(bench `kbnk.strength.ts`). 흑 킹이 가운데에
 * 있는 연습 판 둘은 따로 `KBNK_CENTER_LIMIT`
 */
export const ENDGAME_LIMIT: Record<EndgamePiece, number> = {
  Q: 25,
  R: 35,
  RR: 20,
  P: 10,
  LU: 12,
  PH: 12,
  BN: 25,
  QP: QP_LIMIT,
  RP: RP_LIMIT,
};

/**
 * 비숍과 나이트에서 흑 킹이 가운데에 있는 연습 판 둘의 정해진 수. W 기동 전체 연습과 같은 여유를 둔다: 시작 판의
 * 메이트 거리(표) + (W 기동 전체 연습의 정해진 수 − 그 시작 판의 메이트 거리). 두 거리는 bench 기록에 있고
 * `kbnk-lesson.test.ts`가 이 값이 그 셈과 같은지 본다
 */
export const KBNK_CENTER_LIMIT = 35;

/** 기물 이름. 뒤 조사는 조사 도우미로 고른다(룩 둘의 「잡을 수 있는 룩」도 「룩」) */
export const PIECE_WORD: Record<EndgamePiece, string> = {
  Q: "퀸",
  R: "룩",
  RR: "룩",
  P: "폰",
  LU: "룩",
  PH: "룩",
  BN: "비숍이나 나이트",
  QP: "퀸",
  RP: "룩",
};

/**
 * 연습 판: 백 킹·흑 킹·퀸이나 룩 자리. 룩 둘이면 둘째 룩(`q`)과, 방법이 지금 미는 쪽(`frame`)도 둔다.
 * 룩 끝내기(PH)는 다섯 기물 판 전체를 `rook`에 둔다(`wk`·`bk`도 같은 자리, `p`는 쓰지 않는다)
 */
export interface DrillBoard extends KxkBoard {
  q?: number;
  /** 비숍과 나이트 연습의 나이트 자리(비숍은 `p`) */
  n?: number;
  frame?: Frame | null;
  rook?: RookEnding;
  /** 퀸 대 폰 연습 판 전체(`wk`·`bk`도 같은 자리, `p`는 퀸, 잡히면 -1) */
  qp?: QpState;
  /** 룩 대 폰 연습 판 전체(`wk`·`bk`도 같은 자리, `p`는 룩, 잡히면 -1) */
  rp?: RpState;
}

/** 단원 한 쪽 */
export interface EndgamePage {
  title: string;
  /** 문단. `**굵게**`만 쓴다 */
  body: string[];
  /** 판 그림(백 차례). 없으면 글만 */
  fen?: string;
  /** 판 그림에서 초록 고리로 보일 수(칸 이름 둘)와, 그 수가 방법의 어느 단계인지(시험이 맞춰 본다) */
  shows?: { from: string; to: string; rule: MethodRule };
}

/** 방법의 단계 하나(단원 글과 연습 화면의 「수 보기」 설명이 함께 쓴다) */
export interface MethodStep {
  rule: MethodRule;
  name: string;
  text: string;
}

/** 방법의 단계들. 위에서부터 차례로 보고, 처음 맞는 단계의 수를 둔다 */
export function methodSteps(piece: EndgamePiece): MethodStep[] {
  if (piece === "RR") return ladderSteps(ENDGAME_LIMIT.RR);
  if (piece === "P") return pawnSteps();
  if (piece === "PH") return philidorSteps();
  if (piece === "LU") return lucenaSteps();
  if (piece === "BN") return kbnkSteps();
  if (piece === "QP") return qpSteps();
  if (piece === "RP") return rpSteps();
  const P = PIECE_WORD[piece];
  const far = `막는 줄을 따라 흑 킹에서 가장 먼 칸`;
  const steps: MethodStep[] = [
    {
      rule: "mate",
      name: "메이트",
      text: `두면 체크메이트가 되는 수가 있으면 둬요. 메이트는 흑 킹이 가장자리 줄에 있을 때만 생기니, 그때만 찾으면 돼요. 흑 킹이 가장자리 줄에서 내 킹과 마주 볼 때, ${ro(P)} 그 가장자리 줄을 체크하면 메이트예요.`,
    },
    {
      rule: "rescue",
      name: "살리기",
      text: `${subj(P)} 흑 킹 바로 옆에 있는데 내 킹이 지키지 않으면, ${obj(P)} ${ro(far)} 옮겨요. 막는 줄이 없으면 다음 단계(자르기)로 가요.`,
    },
    {
      rule: "cut",
      name: "자르기",
      text: `막는 줄이 없으면 ${obj(P)} 두 킹 사이의 가로줄이나 세로줄로 옮겨요. 그 줄 위라면 어느 칸이든 괜찮아요. 그런 줄이 여럿이면 흑 킹 쪽에 남는 줄이 가장 적어지는 줄로 가요. 옮길 수 없으면 내 킹을 흑 킹을 향해 한 걸음 옮겨요.`,
    },
    {
      rule: "push",
      name: "밀기",
      text: `흑 킹이 바로 너머 줄에 있고 내 킹이 마주 볼 칸에 있으면, ${obj(P)} 흑 킹 쪽으로 똑바로 한 칸(흑 킹이 있는 줄로) 옮겨 체크해요. 흑 킹은 한 줄 물러나야 해요. 옮길 칸이 흑 킹 바로 옆이면 그 대신 ${obj(P)} ${ro(far)} 옮겨요.`,
    },
    {
      rule: "shrink",
      name: "좁히기",
      text: `흑 킹과 막는 줄 사이에 빈 줄이 하나라도 있으면, ${obj(P)} 흑 킹 쪽으로 똑바로 한 칸 옮겨 막는 줄을 한 줄 당겨요.${piece === "Q" ? " 그 칸이 막혔거나 늘 지킬 것 셋에 걸리면 비스듬히 한 칸 앞으로 옮겨요(두 칸 가운데 흑 킹에서 먼 칸)." : ""} 둘 수 없으면 다음 단계로 가요.`,
    },
    {
      rule: "tempo",
      name: "쉬기",
      text: `흑 킹이 바로 너머 줄에 있고 내 킹이 바로 이쪽 줄에서 마주 볼 칸보다 한 칸 옆에 있으면, ${obj(P)} ${ro(far)} 옮겨요. 내 킹이 마주 볼 칸으로 가면 흑 킹이 옆으로 비켜서니, 한 수 쉬어 흑 킹이 먼저 움직이게 해요.`,
    },
    {
      rule: "walk",
      name: "데려오기",
      text: `그 밖에는 내 킹을 마주 볼 칸 쪽으로 한 걸음 옮겨요. 그 칸에서 마주 볼 칸까지 킹이 가야 하는 걸음 수가 가장 적은 칸으로 가고, 같으면 마주 볼 칸까지 가로 칸 수와 세로 칸 수를 더한 값이 적은 칸으로 가요. ${wa(P)} 같은 가로줄·세로줄의 칸으로는 가지 않아요(${P}의 길을 가려요). 갈 칸이 없으면 ${obj(P)} ${ro(far)} 옮겨요. 그것도 안 되면 ${subj(P)} 갈 수 있는 칸 가운데 흑 킹에서 킹 걸음 수로 가장 먼 칸으로 옮겨요.`,
    },
  ];
  // 퀸은 바로 옆 여덟 칸을 모두 노려, 흑 킹이 스스로 다가와 퀸을 노리는 일이 없다(살리기 단계가 없다)
  return piece === "Q" ? steps.filter((s) => s.rule !== "rescue") : steps;
}

/** 단원: 맥락 → 낱말 → 늘 지킬 것 → 방법 → 그림으로 보기 → 연습 */
export function endgamePages(piece: EndgamePiece): EndgamePage[] {
  if (piece === "RR") return ladderPages(ENDGAME_LIMIT.RR);
  if (piece === "P") return pawnPages(ENDGAME_LIMIT.P);
  if (piece === "PH") return philidorPages(ENDGAME_LIMIT.PH);
  if (piece === "LU") return lucenaPages(ENDGAME_LIMIT.LU);
  if (piece === "BN") return kbnkPages(ENDGAME_LIMIT.BN, KBNK_CENTER_LIMIT);
  if (piece === "QP") return qpPages();
  if (piece === "RP") return rpPages();
  const P = PIECE_WORD[piece];
  const K = piece;
  const limit = ENDGAME_LIMIT[piece];
  const steps = methodSteps(piece);
  const numbered = steps.map((s, i) => `${i + 1}. **${s.name}**: ${s.text}`);
  return [
    {
      title: `${P} 하나로 끝내기`,
      body: [
        `규칙 배우기에서 체크메이트와 스테일메이트를 익혔어요. 기물을 다 잡아 흑에게 킹만 남아도, 체크메이트를 해야 이겨요. 이번에는 내 킹과 ${P} 하나로 흑 킹을 메이트하는 방법을 익혀요.`,
        `판에는 내 킹, 내 ${P}, 흑 킹 셋만 있어요. 아래 방법을 차례대로 따라 두면 흑이 가장 오래 버티는 수를 골라도 **${limit}수 안에** 메이트돼요(모든 시작 판을 컴퓨터로 확인했어요). 50수 규칙(폰을 움직이지도 기물을 잡지도 않고 양쪽이 50수씩 두면 비김)보다 훨씬 빨라요.`,
        `하는 일은 둘이에요. ${ro(P)} 흑 킹이 넘어오지 못하는 줄을 긋고 그 줄을 한 줄씩 당겨 흑 킹이 다닐 곳을 줄여요. 더 당길 수 없으면 내 킹을 데려와 ${wa(P)} 함께 한 줄씩 밀어요. 그렇게 흑 킹을 판 끝 줄까지 몰아 메이트해요.${piece === "Q" ? "" : " 룩은 흑 킹이 다가와 잡으려 할 수 있어서, 룩을 살리는 단계가 하나 더 있어요."}`,
      ],
    },
    {
      title: "막는 줄",
      body: [
        `${topic(P)} 가로줄과 세로줄을 끝까지 노려요.${piece === "Q" ? " 퀸은 대각선도 노리지만, 막는 줄은 가로줄·세로줄로만 만들어요." : ""} 그 줄 하나를 사이에 두고 내 킹과 흑 킹이 서로 반대쪽에 있으면, 흑 킹은 그 줄을 넘어오지 못해요. 이 줄을 **막는 줄**이라고 불러요. 그림에서는 ${subj(P)} 있는 6번째 가로줄이 막는 줄이에요.`,
        `막는 줄 너머 흑 킹이 있는 쪽을 **흑 킹 쪽**이라고 불러요. 막는 줄과 붙은 흑 킹 쪽 줄을 **바로 너머 줄**, 막는 줄과 붙은 내 킹 쪽 줄을 **바로 이쪽 줄**이라고 불러요. 그림에서는 7번째 가로줄이 바로 너머 줄, 5번째 가로줄이 바로 이쪽 줄이에요. 판 끝 줄(1·8번째 가로줄과 a·h 세로줄)은 **가장자리 줄**이라고 불러요.`,
        `${P}의 가로줄과 세로줄이 둘 다 막는 줄이면, 흑 킹 쪽에 남는 줄이 더 적은 쪽을 막는 줄로 봐요. 둘이 같으면 어느 쪽이든 괜찮아요.`,
        `「막는 줄을 따라 흑 킹에서 가장 먼 칸」은 ${subj(P)} 막는 줄 위에서 갈 수 있는 칸 가운데, 흑 킹과 옆으로 가장 많이 떨어진 칸이에요. 그림이라면 a6이나 h6 가운데 흑 킹(e7)과 더 떨어진 a6이에요.`,
      ],
      fen: `8/4k3/1${K}6/8/8/4K3/8/8 w - - 0 1`,
    },
    {
      title: "마주 보기",
      body: [
        "두 킹이 같은 줄에서 한 칸을 띄우고 서는 것을 **마주 보기**라고 해요. 킹끼리는 바로 옆에 설 수 없으니, 마주 보면 사이 줄의 세 칸에는 흑 킹이 갈 수 없어요.",
        "흑 킹이 바로 너머 줄에 있을 때, 바로 이쪽 줄에서 흑 킹과 마주 보게 되는 칸을 **마주 볼 칸**이라고 불러요. 그림에서는 e5예요.",
        `그림에서 내 킹(e5)과 흑 킹(e7)이 마주 보고, ${topic(P)} 막는 줄(6번째 가로줄)에 있어요. 이제 ${obj(P)} 흑 킹이 있는 7번째 줄로 옮겨 체크하면, 6번째 줄의 d6·e6·f6은 내 킹이 지키고 있어 흑 킹은 8번째 줄로 물러나야 해요. 이렇게 한 줄씩 밀어요.`,
      ],
      fen: `8/4k3/1${K}6/4K3/8/8/8/8 w - - 0 1`,
      shows: { from: "b6", to: "b7", rule: "push" },
    },
    {
      title: "늘 지킬 것 셋",
      body: [
        `① ${obj(P)} 흑 킹 바로 옆에 두지 않아요. 내 킹이 ${P} 바로 옆에서 지키고 있을 때만 괜찮아요. 잡히면 킹 둘만 남아 비겨요.`,
        "② 체크는 「메이트」와 「밀기」 단계에서만 해요. 다른 단계의 수가 체크가 되면 그 수는 빼요. 아무 때나 체크하면 흑 킹이 막는 줄을 벗어날 수 있어요.",
        "③ 스테일메이트가 되는 수는 두지 않아요. 체크가 아닌 수를 둘 때는, 두고 나서 흑 킹이 갈 수 있는 칸이 하나라도 남는지 세어 봐요.",
        "아래 단계의 수가 이 셋을 어기면 그 수는 빼고 같은 단계의 다른 칸을 봐요. 다른 칸이 없으면 다음 단계로 가요.",
      ],
    },
    {
      title: "방법: 위에서부터 차례로",
      body: [
        "내 차례마다 1번부터 차례로 보고, **처음 맞는 단계의 수를 둬요**. 「가장 먼 칸」처럼 고를 칸이 둘 이상 같으면 어느 칸이든 괜찮아요.",
        ...numbered,
      ],
    },
    {
      title: "그림으로 보기: 데려오기",
      body: [
        `흑 킹(e7)은 바로 너머 줄에 있지만, 내 킹(e3)은 아직 마주 볼 칸(e5)에 오지 않았어요. 앞 단계는 모두 맞지 않으니 「데려오기」예요. 마주 볼 칸까지 걸음 수가 가장 적은 e4로 한 걸음 옮겨요.`,
      ],
      fen: `8/4k3/1${K}6/8/8/4K3/8/8 w - - 0 1`,
      shows: { from: "e3", to: "e4", rule: "walk" },
    },
    {
      title: "그림으로 보기: 쉬기",
      body: [
        `내 킹(d5)이 마주 볼 칸(e5)보다 한 칸 옆에 있어요. 「쉬기」예요. ${obj(P)} 막는 줄을 따라 흑 킹에서 가장 먼 a6으로 옮겨요.`,
        `흑 킹은 꼭 움직여야 해요. d7로 오면 마주 보니 다음에 「밀기」, 8번째 줄로 물러나면 「좁히기」, 옆의 f7로 비키면 다시 「데려오기」를 해요.`,
      ],
      fen: `8/4k3/1${K}6/3K4/8/8/8/8 w - - 0 1`,
      shows: { from: "b6", to: "a6", rule: "tempo" },
    },
    {
      title: "그림으로 보기: 좁히기",
      body: [
        `흑 킹(e8)과 막는 줄(6번째 줄) 사이에 빈 줄(7번째 줄)이 있어요. 「좁히기」예요. ${obj(P)} b7로 똑바로 한 칸 옮겨 막는 줄을 7번째 줄로 당겨요. 이제 흑 킹은 8번째 줄에 갇혀요.`,
      ],
      fen: `4k3/8/1${K}6/8/8/4K3/8/8 w - - 0 1`,
      shows: { from: "b6", to: "b7", rule: "shrink" },
    },
    {
      title: "그림으로 보기: 마지막 메이트",
      body: [
        `흑 킹(e8)이 가장자리 줄에 있고 내 킹(e6)과 마주 봐요. ${obj(P)} a8로 옮겨 8번째 줄을 체크하면 흑 킹은 갈 칸이 없어요. 체크메이트예요.`,
      ],
      fen: `4k3/${K}7/4K3/8/8/8/8/8 w - - 0 1`,
      shows: { from: "a7", to: "a8", rule: "mate" },
    },
  ];
}

/** 연습 하나 */
export interface EndgameDrill {
  id: string;
  piece: EndgamePiece;
  /** 시작 판(백 차례) */
  fen: string;
  /** 정해진 수(이 수 안에 끝내면 성공) */
  limit: number;
}

export interface EndgameSet {
  id: string;
  piece: EndgamePiece;
  title: string;
  summary: string;
  drills: readonly EndgameDrill[];
}

/** 연습들. `limits`가 없으면 모두 그 기물의 정해진 수(`ENDGAME_LIMIT`) */
const drills = (
  piece: EndgamePiece,
  fens: readonly string[],
  limits?: readonly number[],
): EndgameDrill[] =>
  fens.map((fen, i) => ({
    id: `end-${piece.toLowerCase()}-${i + 1}`,
    piece,
    fen,
    limit: limits?.[i] ?? ENDGAME_LIMIT[piece],
  }));

/** 비숍과 나이트 연습 수순마다 정해진 수: 흑 킹이 W 기동 둘레에 있는 셋은 `ENDGAME_LIMIT.BN`, 가운데에 있는 둘은 `KBNK_CENTER_LIMIT` */
export const kbnkDrillLimits = (): number[] =>
  kbnkDrillLines().map((line) =>
    kbnkDriveStarts(line) ? KBNK_CENTER_LIMIT : ENDGAME_LIMIT.BN,
  );

/** 가운데에서 시작하는 수순인가(첫 수가 「벽 세우기」) */
const kbnkDriveStarts = (line: { white: readonly { stage: string }[] }) =>
  line.white[0]?.stage === "wall";

/** 연습 묶음. 흑 킹이 가운데에 있고 내 킹·기물이 멀리 있는 판부터 */
export const ENDGAME_SETS: readonly EndgameSet[] = [
  {
    id: "end-queen",
    piece: "Q",
    title: "퀸으로 메이트",
    summary: `킹과 퀸 하나로 흑 킹을 ${ENDGAME_LIMIT.Q}수 안에 메이트해요. 처음 열면 방법부터 읽어요.`,
    drills: drills("Q", [
      "8/8/3k4/8/8/8/8/2Q1K3 w - - 0 1",
      "8/8/8/4k3/8/8/8/K6Q w - - 0 1",
      "6Q1/8/8/8/3k4/8/8/7K w - - 0 1",
    ]),
  },
  {
    id: "end-rook",
    piece: "R",
    title: "룩으로 메이트",
    summary: `킹과 룩 하나로 흑 킹을 ${ENDGAME_LIMIT.R}수 안에 메이트해요. 퀸과 같은 방법이고, 룩을 지키는 단계가 하나 더 있어요.`,
    drills: drills("R", [
      "8/8/8/3k4/8/8/8/R3K3 w - - 0 1",
      "8/8/4k3/8/8/8/8/K6R w - - 0 1",
      "R7/8/8/8/4k3/8/8/7K w - - 0 1",
    ]),
  },
  {
    id: "end-rook-ladder",
    piece: "RR",
    title: "룩 둘로 사다리 메이트",
    summary: `룩 둘이 번갈아 체크해 흑 킹을 한 줄씩 판 끝 줄로 밀어요. 내 킹은 거의 쓰지 않고 ${ENDGAME_LIMIT.RR}수 안에 메이트해요.`,
    drills: drills("RR", [
      "8/8/8/3k4/8/8/8/R3K2R w - - 0 1",
      "7R/8/8/4k3/8/8/8/R6K w - - 0 1",
      "R6R/8/8/8/3k4/8/8/4K3 w - - 0 1",
    ]),
  },
  {
    id: "end-pawn",
    piece: "P",
    // 문제 묶음 「킹과 폰」과 헷갈리지 않게 하는 일로 부른다
    title: "폰을 퀸으로 만들기",
    summary: `킹과 폰 하나로 흑 킹을 피해 폰을 ${ENDGAME_LIMIT.P}수 안에 퀸으로 바꿔요. 처음 열면 방법부터 읽어요.`,
    // 사각형 밖 → 이기는 칸에서 마주 보기 → 판 가장자리 옆 세로줄(g) 폰
    drills: drills("P", [
      "8/8/8/8/3P4/7k/8/K7 w - - 0 1",
      "4k3/8/4K3/8/4P3/8/8/8 w - - 0 1",
      "6k1/8/6K1/6P1/8/8/8/8 w - - 0 1",
    ]),
  },
  {
    id: "end-lucena",
    piece: "LU",
    title: "루세나 자리에서 이기기",
    summary: `킹과 룩과 폰으로 흑의 킹·룩을 이겨요. 룩으로 흑 킹을 막고, 킹을 내보낸 뒤 흑 룩의 체크를 룩으로 막아 폰을 퀸으로 만들어요. ${ENDGAME_LIMIT.LU}수 안에 이기는 판을 만들면 성공이에요.`,
    // b폰(룩이 폰 바로 옆이라 먼저 자르는 세로줄로) → d폰(흑 룩이 5번째 가로줄) → f폰(흑 킹이 a쪽인 거울 판).
    // 셋 모두 강의 범위(lucenaDefinition, 거울 포함)이고 흑의 모든 응수에 방법이 이긴다(lucena-lesson.test.ts)
    drills: drills("LU", [
      "1K3k2/1P6/r7/8/8/8/8/2R5 w - - 0 1",
      "3K3k/3P4/8/2r5/8/8/8/4R3 w - - 0 1",
      "k4K2/5P2/8/8/6r1/8/8/3R4 w - - 0 1",
    ]),
  },
  {
    id: "end-philidor",
    piece: "PH",
    title: "필리도르 자리에서 비기기",
    summary: `킹과 룩으로 흑의 킹·룩·폰을 막아 비겨요. 룩을 셋째 줄에 두고 기다리다가, 흑 폰이 다가오면 먼 끝에서 뒤로 체크해요. ${ENDGAME_LIMIT.PH}수를 버티면 성공이에요.`,
    // 위키백과 「Philidor position」 첫 그림(e폰) → 가운데에 가까운 c폰 → 나이트 폰(g폰). 셋 모두 bench 표본 판이다
    // (표본은 흑 폰 4번째 가로줄, a~h폰 모두. rook-lesson.test.ts가 표본에 드는지 센다)
    drills: drills("PH", [
      "8/8/8/8/4pk2/R7/7r/4K3 w - - 0 1",
      "8/8/8/8/2pk4/7R/r7/2K5 w - - 0 1",
      "8/8/8/8/5kp1/R7/1r6/6K1 w - - 0 1",
    ]),
  },
  {
    id: "end-bn",
    piece: "BN",
    title: "비숍과 나이트로 메이트",
    summary: `킹과 비숍·나이트로 판 가운데의 흑 킹을 비숍 색 구석으로 몰아 메이트해요. 나이트가 W 모양으로 옮겨 다니는 수순을 익혀요.`,
    // W 기동 뒤쪽(바른 구석 둘레에서 메이트) → W 기동 전체(밝은 칸 비숍) → 좌우로 뒤집은 W 기동(어두운 칸 비숍) →
    // 가운데에서 메이트까지(밝은 칸 비숍) → 좌우로 뒤집은 것(어두운 칸 비숍).
    // 다섯 모두 수순대로 두면 흑 컴퓨터가 수순 그대로 받는다(bench `kbnk.strength.ts`)
    drills: drills("BN", kbnkDrillLines().map(kbnkDrillFen), kbnkDrillLimits()),
  },
  {
    id: "end-qp",
    piece: "QP",
    title: "퀸 대 폰",
    summary:
      "한 칸만 가면 퀸이 되는 흑 폰을 내 퀸으로 막아요. 체크로 흑 킹을 폰 앞에 세우고 내 킹을 한 걸음씩 데려와 폰을 잡아요.",
    // 폰 줄 갈래 차례: 가운데 폰 → 나이트 폰 → 비숍 폰(내 킹이 가까움) → 룩 폰(내 킹이 가까움).
    // 모두 수순대로 두면 흑 컴퓨터가 수순 그대로 받는다(bench `kqkp.strength.ts`)
    drills: drills("QP", qpDrillLines().map(qpDrillFen), qpDrillLimits()),
  },
  {
    id: "end-rp",
    piece: "RP",
    title: "룩 대 폰",
    summary:
      "흑 폰을 내 룩으로 막아요. 룩으로 흑 킹을 폰에서 자르거나, 내 킹이 승급 칸에 늦지 않게 폰 앞으로 데려와 폰을 잡아요.",
    // 갈래 차례: 경주(내 킹이 폰 앞으로) → 경주(룩을 폰 뒤로) → 자르기.
    // 모두 수순대로 두면 흑 컴퓨터가 수순 그대로 받는다(bench `krkp.strength.ts`)
    drills: drills("RP", rpDrillLines().map(rpDrillFen), rpDrillLimits()),
  },
];

/** 연습 id로 묶음과 차례를 찾는다 */
export function findDrill(id: string) {
  for (const set of ENDGAME_SETS) {
    const index = set.drills.findIndex((d) => d.id === id);
    if (index >= 0)
      return { set, index, drill: set.drills[index] as EndgameDrill };
  }
  return null;
}

/** 룩 둘 판을 엔진 계산 판으로(잡힌 룩은 -1) */
const rr = (b: DrillBoard): KrrkBoard => ({
  wk: b.wk,
  bk: b.bk,
  p: b.p,
  q: b.q ?? -1,
});

/** FEN을 판(백 킹·흑 킹·퀸이나 룩 자리)으로 */
export function drillBoard(piece: EndgamePiece, fen: string): DrillBoard {
  const pos = parseFen(fen);
  const board = pos.board;
  const wk = board.indexOf("wK");
  const bk = board.indexOf("bK");
  if (piece === "PH" || piece === "LU") {
    const rook = toRookEnding(board, pos.turn);
    if (!rook) throw new Error(`룩 끝내기 판이 아니다: ${fen}`);
    return { wk, bk, p: -1, rook };
  }
  if (piece === "RR") {
    const rooks = board.flatMap((c, i) => (c === "wR" ? [i] : []));
    return { wk, bk, p: rooks[0] ?? -1, q: rooks[1] ?? -1, frame: null };
  }
  if (piece === "BN")
    return { wk, bk, p: board.indexOf("wB"), n: board.indexOf("wN") };
  if (piece === "QP") return withQp(qpFromFen(fen));
  if (piece === "RP") return withRp(rpFromFen(fen));
  return { wk, bk, p: board.indexOf(`w${piece}`) };
}

/** 퀸 대 폰 판을 연습 판으로(킹 자리·퀸 자리도 함께 둔다) */
/** 룩 대 폰 판을 연습 판으로(킹 자리·룩 자리도 함께 둔다) */
const withRp = (rp: RpState): DrillBoard => ({
  wk: rp.s.wk,
  bk: rp.s.bk,
  p: rp.s.a,
  rp,
});

const withQp = (qp: QpState): DrillBoard => ({
  wk: qp.s.wk,
  bk: qp.s.bk,
  p: qp.s.a,
  qp,
});

/** 비숍과 나이트 판을 엔진 계산 판으로(비숍은 `p`) */
const bn = (b: DrillBoard) => ({ wk: b.wk, bk: b.bk, b: b.p, n: b.n ?? -1 });

/** 엔진 계산 판을 비숍과 나이트 연습 판으로 */
const fromBn = (s: { wk: number; bk: number; b: number; n: number }) => ({
  wk: s.wk,
  bk: s.bk,
  p: s.b,
  n: s.n,
});

/** 판을 엔진 판 그림(칸 64개)으로 */
export function drillCells(piece: EndgamePiece, b: DrillBoard): Cell[] {
  if (b.rook) return rookCells(b.rook) as Cell[];
  if (b.qp) return qpCells(b.qp);
  if (b.rp) return rpCells(b.rp);
  const cells: Cell[] = Array<Cell>(64).fill("");
  cells[b.wk] = "wK";
  cells[b.bk] = "bK";
  if (piece === "RR") {
    for (const r of [b.p, b.q ?? -1]) if (r >= 0) cells[r] = "wR";
  } else if (piece === "BN") {
    cells[b.p] = "wB";
    if (b.n !== undefined && b.n >= 0) cells[b.n] = "wN";
  } else if (piece === "P")
    // 끝줄에 닿은 폰은 퀸으로 그린다
    cells[b.p] = b.p < 8 ? "wQ" : "wP";
  else cells[b.p] = `w${kxkPiece(piece)}`;
  return cells;
}

/** 퀸·룩 하나 연습의 기물(다른 연습은 앞에서 따로 다룬다) */
function kxkPiece(piece: EndgamePiece): KxkPiece {
  if (piece !== "Q" && piece !== "R")
    throw new Error(`퀸·룩 하나 연습이 아니다: ${piece}`);
  return piece;
}

/** 백 차례에 둘 수 있는 수 */
export function drillMoves(
  piece: EndgamePiece,
  b: DrillBoard,
): { from: number; to: number }[] {
  if (b.rook) return rookMoves(b.rook);
  if (b.qp) return qpMoves(b.qp).map((m) => ({ from: m.from, to: m.to }));
  if (b.rp) return rpMoves(b.rp).map((m) => ({ from: m.from, to: m.to }));
  if (piece === "RR") return krrkWhiteMoves(rr(b));
  if (piece === "P") return pawnWhiteMoves(b);
  if (piece === "BN")
    return kbnkWhiteMoves(bn(b)).map((m) => ({ from: m.from, to: m.to }));
  return kxkWhiteMoves(kxkPiece(piece), b.wk, b.bk, b.p).map((m) => ({
    from: m.from,
    to: m.to,
  }));
}

/**
 * 방법이 이 판에서 둘 수(「힌트」·「수 보기」). 룩 둘은 판에 적어 둔 미는 쪽을 이어 쓴다.
 * `note`가 있으면 「수 보기」가 단계 글 대신 그 글(지금 판에서 둘 수와 그 까닭)을 보인다(비숍과 나이트)
 */
export function drillGuide(
  piece: EndgamePiece,
  b: DrillBoard,
  tie: Tie = "first",
): { from: number; to: number; rule: MethodRule; note?: string } | null {
  if (b.rook)
    return piece === "LU" ? lucenaMove(b.rook, tie) : philidorMove(b.rook, tie);
  if (b.qp) return qpGuide(b.qp);
  if (b.rp) return rpGuide(b.rp);
  if (piece === "RR") return ladderMove(rr(b), tie, b.frame ?? null);
  if (piece === "P") return pawnGuide(b, tie);
  if (piece === "BN") return kbnkGuide(b);
  return guideMove(kxkPiece(piece), b, tie);
}

/**
 * 비숍과 나이트 「수 보기」: 연습 수순 위의 판이면 수순의 다음 수(그 단계), 아니면 표로 센 가장 빠른 수(「수순 밖」).
 * 글(`note`)은 그 수와, 두면 흑 킹이 갈 수 있는 칸을 판에서 센다(`kbnkMoveNote`, 뒤집은 수순에서도 판과 같은 칸).
 * 가장 빠른 수는 표가 있어야 해서, 표가 아직 없으면 수순 밖 판에서는 null
 */
function kbnkGuide(
  b: DrillBoard,
): { from: number; to: number; rule: MethodRule; note: string } | null {
  const s = bn(b);
  for (const line of kbnkDrillLines()) {
    const at = kbnkLineMove(line, s);
    if (at)
      return {
        from: at.move.from,
        to: at.move.to,
        rule: KBNK_RULE[at.move.stage],
        note: kbnkMoveNote(s, at.move),
      };
  }
  const fast = kbnkFastest(s);
  return fast
    ? {
        from: fast.from,
        to: fast.to,
        rule: "kbnk-fast",
        note: kbnkMoveNote(s, fast),
      }
    : null;
}

/**
 * 백의 수를 둔 판. 룩 둘이면 방법이 이 판에서 고른 미는 쪽을 적어 둔다(내가 방법과 다른 수를 두어도 미는 쪽은 이어 간다)
 */
export function drillPlayed(
  piece: EndgamePiece,
  b: DrillBoard,
  move: { from: number; to: number },
): DrillBoard {
  if (b.rook) return withRook(playRook(b.rook, move));
  if (b.qp) {
    const mv = qpFind(b.qp, move.from, move.to);
    if (!mv) throw new Error("둘 수 없는 수");
    return withQp(qpPlay(b.qp, mv));
  }
  if (b.rp) {
    const mv = rpFind(b.rp, move.from, move.to);
    if (!mv) throw new Error("둘 수 없는 수");
    return withRp(rpPlay(b.rp, mv));
  }
  if (piece === "P") return pawnPlayed(b, move);
  if (piece === "BN") return fromBn(kbnkPlay(bn(b), move));
  if (piece !== "RR") return whitePlayed(b, move);
  const frame = ladderMove(rr(b), "first", b.frame ?? null)?.frame;
  return {
    ...krrkWhitePlayed(rr(b), move),
    frame: frame ?? b.frame ?? null,
  };
}

/**
 * 이 시작 판을 가장 빨리 끝내는 수(메이트 거리 표가 있는 퀸·룩 하나는 메이트까지, 폰은 무사히 퀸이 될 때까지). 모르면 null
 */
export function drillBest(piece: EndgamePiece, b: DrillBoard): number | null {
  if (
    piece === "RR" ||
    piece === "PH" ||
    piece === "LU" ||
    piece === "QP" ||
    piece === "RP"
  )
    return null;
  if (piece === "P") return kpkWhiteDistance(b.wk, b.bk, b.p);
  if (piece === "BN") return kbnkWhiteDistance(bn(b));
  return kxkWhiteDistance(piece, b.wk, b.bk, b.p);
}

/**
 * 실패한 까닭. stalemate: 스테일메이트(루세나도), lost: 흑 킹이 퀸·룩(폰)을 잡을 수 있음, limit: 정해진 수를 넘김,
 * draw: 폰 연습에서 이길 수 없는 판이 됨, 루세나에서 비기는 판이 됐거나 흑이 다음 수에 비기는 판을 만들 수 있음,
 * beaten: 필리도르 연습에서 흑이 이기는 수가 생김, rook: 루세나에서 흑이 다음 수에 아무도 지키지 않는 내 룩을 잡아
 * 이기는 판이 아니게 할 수 있음(루세나의 셋은 `@game/chess-ai` `lucenaVerdict`가 정한다)
 */
export type DrillMiss =
  | "stalemate"
  | "lost"
  | "limit"
  | "draw"
  | "beaten"
  | "rook"
  | "promoted";

/** 다섯 기물 판을 연습 판으로(킹 자리도 함께 둔다) */
const withRook = (rook: RookEnding): DrillBoard => ({
  wk: rook.wk,
  bk: rook.bk,
  p: -1,
  rook,
});

/**
 * 필리도르 연습 판정(내 수를 둔 뒤): 흑 폰을 잡거나 룩을 바꿔 비기는 판이 되면 성공, 흑이 바로 이기는 수(퀸 되기,
 * 지키지 않은 내 룩 잡기, 메이트 등)가 생기면 실패, 정해진 수를 버티면 성공
 */
function judgePhilidor(
  before: DrillBoard,
  move: { from: number; to: number },
  step: number,
): { verdict: "solved" | "next" } | { verdict: "wrong"; miss: DrillMiss } {
  const a = playRook(before.rook as RookEnding, move);
  const out = rookOutcome(a);
  if (out === "hold") return { verdict: "solved" };
  if (out === "win") return { verdict: "wrong", miss: "beaten" };
  if (rookMoves(a).some((m) => rookOutcome(playRook(a, m)) === "win"))
    return { verdict: "wrong", miss: "beaten" };
  if (step + 1 >= ENDGAME_LIMIT.PH) return { verdict: "solved" };
  return { verdict: "next" };
}

/**
 * 루세나 연습 판정(내 수를 둔 뒤): 폰이 무사히 퀸이 되거나 흑 룩을 잡아 이기는 판이 되면 성공, 비기는 판이 되거나
 * 흑이 다음 수에 비기는 판(폰 잡기, 스테일메이트 등)을 만들 수 있거나 아무도 지키지 않는 내 룩을 잡을 수 있으면 실패,
 * 정해진 수를 넘기면 실패
 */
function judgeLucena(
  before: DrillBoard,
  move: { from: number; to: number },
  step: number,
): { verdict: "solved" | "next" } | { verdict: "wrong"; miss: DrillMiss } {
  // 실패 조건은 증명(`proveLucena`)과 같은 함수 하나로 센다: 강의 범위 판 모두 실패 0이면 방법대로 두는 한
  // 연습에서 어떤 실패도 나오지 않는다. 정해진 수(가장 긴 10수보다 길다)만 판정이 따로 본다
  const v = lucenaVerdict(before.rook as RookEnding, move);
  if (v === "win") return { verdict: "solved" };
  if (v !== "next") return { verdict: "wrong", miss: v };
  if (step + 1 >= ENDGAME_LIMIT.LU) return { verdict: "wrong", miss: "limit" };
  return { verdict: "next" };
}

/**
 * 루세나 연습을 끝낸 내 수가 무엇을 했나(성공 해설이 실제로 일어난 일만 말하게): 폰이 퀸이 됨, 흑 룩을 잡음,
 * 흑 킹을 메이트함, 그 밖(이기는 판이 됐다고만 말한다)
 */
export function lucenaEnding(
  before: DrillBoard,
  move: { from: number; to: number },
): "queen" | "rook" | "mate" | "other" {
  if (!before.rook) return "other";
  const a = playRook(before.rook, move);
  if (a.queen >= 0) return "queen";
  if (a.br < 0) return "rook";
  if (rookMoves(a).length === 0 && inCheckSide(a, "b")) return "mate";
  return "other";
}

/**
 * 퀸 대 폰 연습을 끝낸 내 수가 한 일(성공 해설이 실제로 일어난 일만 말하게): 「체크메이트했어요」, 「폰을 잡았어요」,
 * 「승급한 룩을 잡았어요」. 퀸 대 폰 연습이 아니면 빈 글
 */
export function qpEndingText(
  before: DrillBoard,
  move: { from: number; to: number },
): string {
  const qp = before.qp;
  if (!qp) return "";
  const mv = qpFind(qp, move.from, move.to);
  if (!mv) return "";
  const after = qpPlay(qp, mv);
  if (qpMated(after)) return "체크메이트했어요";
  if (!mv.capture || !qp.m.black) return "";
  if (qp.m.black === "P") return "폰을 잡았어요";
  const word = { Q: "퀸", R: "룩", B: "비숍", N: "나이트" }[qp.m.black];
  return `승급한 ${obj(word)} 잡았어요`;
}

/** 룩 대 폰 연습을 끝낸 내 수가 한 일(`qpEndingText`와 같은 꼴). 룩 대 폰 연습이 아니면 빈 글 */
export function rpEndingText(
  before: DrillBoard,
  move: { from: number; to: number },
): string {
  const rp = before.rp;
  if (!rp) return "";
  const mv = rpFind(rp, move.from, move.to);
  if (!mv) return "";
  const after = rpPlay(rp, mv);
  if (rpMated(after)) return "체크메이트했어요";
  if (!mv.capture || !rp.m.black) return "";
  if (rp.m.black === "P") return "폰을 잡았어요";
  const word = { Q: "퀸", R: "룩", B: "비숍", N: "나이트" }[rp.m.black];
  return `승급한 ${obj(word)} 잡았어요`;
}

/** 폰 연습 판정: 무사히 퀸이 되면 성공, 폰(퀸)을 잡힐 자리·스테일메이트·비기는 판은 실패 */
function judgePawn(
  before: DrillBoard,
  move: { from: number; to: number },
): { verdict: "solved" | "next" } | { verdict: "wrong"; miss: DrillMiss } {
  if (move.from === before.p && move.to < 8) {
    if (safeQueen(before, move.to)) return { verdict: "solved" };
    const near =
      Math.max(
        Math.abs((move.to & 7) - (before.bk & 7)),
        Math.abs((move.to >> 3) - (before.bk >> 3)),
      ) <= 1;
    return { verdict: "wrong", miss: near ? "lost" : "stalemate" };
  }
  const a = pawnPlayed(before, move);
  if (kpkBlackMoves(a.wk, a.bk, a.p).some((m) => m.capture))
    return { verdict: "wrong", miss: "lost" };
  if (pawnStalemate(a)) return { verdict: "wrong", miss: "stalemate" };
  if (!kpkWins(1, a.wk, a.bk, a.p)) return { verdict: "wrong", miss: "draw" };
  return { verdict: "next" };
}

/**
 * 연습에서 내 수 하나를 판정한다. `step`은 이 수 앞에 둔 내 수의 개수(0부터).
 * - 메이트면 성공(폰은 무사히 퀸이 되면 성공)
 * - 스테일메이트, 흑 킹이 퀸·룩(폰)을 잡을 수 있게 됨, 정해진 수를 다 쓰고도 끝내지 못함은 실패.
 *   폰은 비기는 판이 되는 수도 실패
 * - 그 밖에는 흑이 받는다
 */
export function judgeDrill(
  piece: EndgamePiece,
  before: DrillBoard,
  move: { from: number; to: number },
  step: number,
  limit: number = ENDGAME_LIMIT[piece],
): { verdict: "solved" | "next" } | { verdict: "wrong"; miss: DrillMiss } {
  if (piece === "PH") return judgePhilidor(before, move, step);
  if (piece === "QP") {
    // 판정과 bench 확인이 같은 함수(`qpVerdict`)를 쓴다
    const qp = before.qp as QpState;
    const mv = qpFind(qp, move.from, move.to);
    if (!mv) return { verdict: "wrong", miss: "draw" };
    const v = qpVerdict(qp, mv);
    if (v === "mate" || v === "won") return { verdict: "solved" };
    if (v === "next")
      return step + 1 >= limit
        ? { verdict: "wrong", miss: "limit" }
        : { verdict: "next" };
    if (v === "draw" && qp.m.black !== "P")
      return { verdict: "wrong", miss: "promoted" };
    return { verdict: "wrong", miss: v };
  }
  if (piece === "RP") {
    // 판정과 bench 확인이 같은 함수(`rpVerdict`)를 쓴다
    const rp = before.rp as RpState;
    const mv = rpFind(rp, move.from, move.to);
    if (!mv) return { verdict: "wrong", miss: "draw" };
    const v = rpVerdict(rp, mv);
    if (v === "mate" || v === "won") return { verdict: "solved" };
    if (v === "next")
      return step + 1 >= limit
        ? { verdict: "wrong", miss: "limit" }
        : { verdict: "next" };
    if (v === "draw" && rp.m.black !== "P")
      return { verdict: "wrong", miss: "promoted" };
    return { verdict: "wrong", miss: v };
  }
  if (piece === "LU") return judgeLucena(before, move, step);
  if (piece === "BN") {
    // 판정과 bench 확인이 같은 함수(`kbnkVerdict`)를 쓴다
    const v = kbnkVerdict(bn(before), move, step, limit);
    if (v === "mate") return { verdict: "solved" };
    if (v === "next") return { verdict: "next" };
    return { verdict: "wrong", miss: v };
  }
  if (piece === "P") {
    const verdict = judgePawn(before, move);
    if (verdict.verdict !== "next") return verdict;
  } else if (piece === "RR") {
    const a = krrkWhitePlayed(rr(before), move);
    if (krrkMated(a)) return { verdict: "solved" };
    if (krrkStalemate(a)) return { verdict: "wrong", miss: "stalemate" };
    if (krrkBlackMoves(a).some((m) => m.capture))
      return { verdict: "wrong", miss: "lost" };
  } else {
    const b = whitePlayed(before, move);
    if (kxkMated(piece, b.wk, b.bk, b.p)) return { verdict: "solved" };
    if (kxkStalemate(piece, b.wk, b.bk, b.p))
      return { verdict: "wrong", miss: "stalemate" };
    if (kxkDefense(piece, b.wk, b.bk, b.p)?.capture)
      return { verdict: "wrong", miss: "lost" };
  }
  if (step + 1 >= limit) return { verdict: "wrong", miss: "limit" };
  return { verdict: "next" };
}

/**
 * 흑 킹이 받는 수를 둔 판. 둘 수가 없으면 null.
 * 퀸·룩 하나는 메이트 거리 표로 가장 오래 버티는 수, 룩 둘은 짧은 깊이 탐색(`krrkDefense`),
 * 폰은 승급 거리 표로 가장 오래 버티는 수(`kpkDefense`)
 */
export function blackReply(
  piece: EndgamePiece,
  b: DrillBoard,
): { board: DrillBoard; from: number; to: number } | null {
  if (b.rp) {
    const reply = rpDefense(b.rp);
    if (!reply) return null;
    return {
      board: withRp(rpPlay(b.rp, reply)),
      from: reply.from,
      to: reply.to,
    };
  }
  if (b.qp) {
    const reply = qpDefense(b.qp);
    if (!reply) return null;
    return {
      board: withQp(qpPlay(b.qp, reply)),
      from: reply.from,
      to: reply.to,
    };
  }
  if (b.rook) {
    const reply =
      piece === "LU" ? lucenaDefense(b.rook) : philidorAttack(b.rook);
    if (!reply) return null;
    return {
      board: withRook(playRook(b.rook, reply)),
      from: reply.from,
      to: reply.to,
    };
  }
  if (piece === "BN") {
    const reply = kbnkDefense(bn(b));
    if (!reply) return null;
    return { board: { ...b, bk: reply.to }, from: b.bk, to: reply.to };
  }
  if (piece === "P") {
    const reply = kpkDefense(b.wk, b.bk, b.p);
    if (!reply) return null;
    return { board: { ...b, bk: reply.to }, from: b.bk, to: reply.to };
  }
  if (piece === "RR") {
    const reply = krrkDefense(rr(b));
    if (!reply) return null;
    const after = krrkBlackPlayed(rr(b), reply.to);
    return {
      board: { ...after, frame: b.frame ?? null },
      from: b.bk,
      to: reply.to,
    };
  }
  const reply = kxkDefense(kxkPiece(piece), b.wk, b.bk, b.p);
  if (!reply) return null;
  return { board: { ...b, bk: reply.to }, from: b.bk, to: reply.to };
}
