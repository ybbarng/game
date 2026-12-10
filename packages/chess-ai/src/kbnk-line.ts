/*
 * 비숍과 나이트로 메이트하는 수순(docs/26 6절 「비숍과 나이트로 메이트」). 강의와 연습이 함께 쓴다.
 * 수순은 영어 위키백과 「Bishop and knight checkmate」의 W 기동(흑 킹 h8, 백 킹 f6·나이트 e5·비숍 d3, 백 차례)을
 * 그대로 옮겼다. 흑 킹을 잘못된 구석(비숍과 다른 색, h8)에서 바른 구석(비숍과 같은 색, a8)으로 몰아 21수에 메이트한다.
 * 위키백과는 수순을 한 덩어리로 보인다. 단계 셋(1~9수, 10~17수, 18~21수)은 이 단원이 나눈 것이다: 흑 킹이 d8로
 * 물러날 때까지, 바른 구석 둘레(b8)에 갇힐 때까지, 메이트까지.
 * 흑의 수는 메이트 거리 표로 가장 오래 버티는 수(`kbnkDefense`)와 모두 같다(bench `kbnk.strength.ts`가 확인).
 * 연습의 흑도 `kbnkDefense`로 두므로, 수순대로 두면 연습에서 늘 이 수순 그대로 메이트한다.
 * 흑 킹이 판 가운데에 있는 판에서 W 기동까지 오는 앞 수순(`kbnkDriveLine`)도 둔다. 시작 판과 처음 다섯 수(비숍·나이트·
 * 킹으로 벽 세우기)는 영어 위키백과 같은 문서의 「Phase 1」(Seirawan 「Winning Chess Endings」에서 옮김)과 같다. 흑의 수는
 * 그 문서와 달리 `kbnkDefense`이고, 6수부터의 백 수는 이 단원이 고른 것이다(킹으로 밀기, 나이트 e5 → f7, 비숍 f5).
 * 12수 뒤 판이 W 기동 수순에서 2수를 둔 판과 같아, 그 뒤는 W 기동 3수째부터 잇는다.
 * 칸 번호는 엔진과 같다(y*8+x, a8=0·h1=63).
 */

import {
  type KbnkBoard,
  kbnkBlackDistance,
  kbnkBlackMoves,
  kbnkMated,
  kbnkMirror,
  kbnkStalemate,
  kbnkWhiteMoves,
} from "./kbnk";

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/**
 * 수순 단계. W 기동: 흑 킹을 d8로 데려오기(1~9수), 바른 구석 둘레에 가두기(10~17수), 메이트(18~21수).
 * 가운데에서 몰기: 벽 세우기(1~5수), 킹으로 밀기(6~9수), W 기동으로 들어가기(10~12수)
 */
export type KbnkStage = "wall" | "push" | "enter" | "walk" | "box" | "mate";

/** 백의 수 하나: 옮기는 기물, 칸, 단계 */
export interface KbnkLineMove {
  piece: "K" | "B" | "N";
  from: number;
  to: number;
  stage: KbnkStage;
}

/** 수순 하나: 시작 판(백 차례), 백의 수와 그 뒤 흑 킹이 가는 칸(마지막 수는 메이트라 흑 수가 없다) */
export interface KbnkLine {
  start: KbnkBoard;
  white: KbnkLineMove[];
  black: number[];
}

/** 위키백과 W 기동 수순(백 수·흑 수 차례). 마지막 수 Bc6은 메이트 */
export const KBNK_W_TEXT =
  "Nf7 Kg8 Bf5 Kf8 Bh7 Ke8 Ne5 Kd8 Ke6 Kc7 Nd7 Kb7 Bd3 Kc6 Be2 Kc7 Bf3 Kd8 Kd6 Ke8 Bh5 Kd8 Bf7 Kc8 Nc5 Kd8 Nb7 Kc8 Kc6 Kb8 Kb6 Kc8 Be6 Kb8 Nc5 Ka8 Bd7 Kb8 Na6 Ka8 Bc6";

/** W 기동 시작 판: 흑 킹 h8, 백 킹 f6·비숍 d3·나이트 e5 */
export const KBNK_W_START: KbnkBoard = {
  wk: square("f6"),
  bk: square("h8"),
  b: square("d3"),
  n: square("e5"),
};

/** 백 수 번호(1부터)로 단계: 1~9수, 10~17수, 18~21수(이 단원이 나눈 단계) */
export const kbnkStageOf = (moveNumber: number): KbnkStage =>
  moveNumber <= 9 ? "walk" : moveNumber <= 17 ? "box" : "mate";

/** 글로 적은 수순(백 수·흑 수 차례)을 수순 자료로. `stageOf`는 백 수 번호(1부터)로 단계 */
function parseLine(
  start: KbnkBoard,
  text: string,
  stageOf: (moveNumber: number) => KbnkStage,
): KbnkLine {
  let s = { ...start };
  const white: KbnkLineMove[] = [];
  const black: number[] = [];
  text.split(" ").forEach((w, k) => {
    const to = square(w.slice(1));
    if (k % 2 === 0) {
      const piece = w[0] as "K" | "B" | "N";
      const key = piece === "K" ? "wk" : piece === "B" ? "b" : "n";
      white.push({ piece, from: s[key], to, stage: stageOf(k / 2 + 1) });
      s = { ...s, [key]: to };
    } else {
      black.push(to);
      s = { ...s, bk: to };
    }
  });
  return { start, white, black };
}

/** W 기동 수순(시작 판과 수) */
export function kbnkWLine(): KbnkLine {
  return parseLine(KBNK_W_START, KBNK_W_TEXT, kbnkStageOf);
}

/**
 * 가운데에서 W 기동까지 오는 앞 수순(백 수·흑 수 차례, 12수). 흑 킹 e3에서 f8까지. 처음 다섯 백 수는 위키백과 「Phase 1」과
 * 같고, 흑 수는 메이트 거리 표로 가장 오래 버티는 수(`kbnkDefense`)다
 */
export const KBNK_DRIVE_TEXT =
  "Bg2 Kd4 Kd2 Ke5 Ke3 Ke6 Nd3 Kf5 Be4 Ke6 Kd4 Ke7 Ke5 Kf7 Kf5 Kf8 Kf6 Kg8 Ne5 Kh8 Nf7 Kg8 Bf5 Kf8";

/** 가운데에서 시작하는 판(위키백과 「Phase 1」 시작 판): 흑 킹 e3, 백 킹 e1·비숍 f1·나이트 c1 */
export const KBNK_DRIVE_START: KbnkBoard = {
  wk: square("e1"),
  bk: square("e3"),
  b: square("f1"),
  n: square("c1"),
};

/**
 * 위키백과 「Phase 1」 수순 그대로(14수, 흑 킹 e3에서 f8까지). 앞 수순은 이 가운데 처음 다섯 백 수만 쓴다.
 * 흑 수가 가장 오래 버티는 수와 어디서 다른지는 bench(`kbnk-check-suite.ts`)가 센다
 */
export const KBNK_PHASE1_TEXT =
  "Bg2 Kd4 Kd2 Ke5 Ke3 Kf5 Nd3 Kg5 Be4 Kf6 Kd4 Ke6 Kc5 Ke7 Kd5 Kf6 Kd6 Kf7 Ke5 Kg7 Ke6 Kg8 Ne5 Kf8 Kf6 Kg8 Nf7 Kf8";

/** 위키백과 「Phase 1」 수순(시작 판은 앞 수순과 같다) */
export function kbnkPhase1Line(): KbnkLine {
  return parseLine(KBNK_DRIVE_START, KBNK_PHASE1_TEXT, kbnkDriveStageOf);
}

/** 앞 수순 뒤에 이어 두는 W 기동의 첫 백 수 번호(앞 수순 끝 판이 W 기동을 2수 둔 판과 같다) */
export const KBNK_DRIVE_JOIN = 3;

/** 앞 수순 백 수 번호(1부터)로 단계: 벽 세우기 1~5수, 킹으로 밀기 6~9수, W 기동으로 들어가기 10~12수 */
export const kbnkDriveStageOf = (moveNumber: number): KbnkStage =>
  moveNumber <= 5 ? "wall" : moveNumber <= 9 ? "push" : "enter";

/** 가운데에서 메이트까지 수순: 앞 수순 12수 + W 기동 3수째부터 */
export function kbnkDriveLine(): KbnkLine {
  const drive = parseLine(KBNK_DRIVE_START, KBNK_DRIVE_TEXT, kbnkDriveStageOf);
  const rest = kbnkLineFrom(kbnkWLine(), KBNK_DRIVE_JOIN);
  return {
    start: drive.start,
    white: [...drive.white, ...rest.white],
    black: [...drive.black, ...rest.black],
  };
}

/** 앞 수순의 백 수 개수(이 수까지가 가운데에서 몰기) */
export const kbnkDriveLength = () => KBNK_DRIVE_TEXT.split(" ").length / 2;

/** 좌우로 뒤집은 수순(a↔h). 비숍 칸 색이 바뀌어 바른 구석도 h8로 바뀐다 */
export function kbnkMirrorLine(line: KbnkLine): KbnkLine {
  const m = kbnkMirror;
  return {
    start: {
      wk: m(line.start.wk),
      bk: m(line.start.bk),
      b: m(line.start.b),
      n: m(line.start.n),
    },
    white: line.white.map((x) => ({ ...x, from: m(x.from), to: m(x.to) })),
    black: line.black.map(m),
  };
}

/** 수순 뒤쪽(백 수 `from`번째부터, 1부터 셈)만 떼어 낸 수순 */
export function kbnkLineFrom(line: KbnkLine, from: number): KbnkLine {
  return {
    start: kbnkLineBoard(line, from - 1),
    white: line.white.slice(from - 1),
    black: line.black.slice(from - 1),
  };
}

/** 3단계 「메이트」 앞 단계부터 하는 연습의 첫 백 수 번호(2단계 가운데 나이트가 b7로 가는 수) */
export const KBNK_FINISH_FROM = 14;

/**
 * 연습 수순 다섯(쉬운 것부터): W 기동 뒤쪽(14~21수, 바른 구석 둘레에서 메이트), W 기동 전체(밝은 칸 비숍),
 * 좌우로 뒤집은 W 기동 전체(어두운 칸 비숍, 흑 킹 a8에서 바른 구석 h8로), 가운데에서 메이트까지(밝은 칸 비숍),
 * 좌우로 뒤집은 가운데에서 메이트까지(어두운 칸 비숍)
 */
export function kbnkDrillLines(): KbnkLine[] {
  const w = kbnkWLine();
  const drive = kbnkDriveLine();
  return [
    kbnkLineFrom(w, KBNK_FINISH_FROM),
    w,
    kbnkMirrorLine(w),
    drive,
    kbnkMirrorLine(drive),
  ];
}

/** 수순에서 백 수 `played`개와 그 흑 응수를 둔 뒤의 판(백 차례) */
export function kbnkLineBoard(line: KbnkLine, played: number): KbnkBoard {
  let s = { ...line.start };
  for (let i = 0; i < played; i++) {
    s = kbnkPlay(s, line.white[i] as KbnkLineMove);
    s = { ...s, bk: line.black[i] as number };
  }
  return s;
}

/** 백의 수를 둔 판 */
export function kbnkPlay(
  s: KbnkBoard,
  move: { from: number; to: number },
): KbnkBoard {
  if (move.from === s.wk) return { ...s, wk: move.to };
  if (move.from === s.b) return { ...s, b: move.to };
  return { ...s, n: move.to };
}

const same = (a: KbnkBoard, b: KbnkBoard) =>
  a.wk === b.wk && a.bk === b.bk && a.b === b.b && a.n === b.n;

/** 이 판이 수순 위의 판이면 다음 수(백 수 번호도), 아니면 null */
export function kbnkLineMove(
  line: KbnkLine,
  s: KbnkBoard,
): { move: KbnkLineMove; number: number } | null {
  let at = { ...line.start };
  for (let i = 0; i < line.white.length; i++) {
    const move = line.white[i] as KbnkLineMove;
    if (same(at, s)) return { move, number: i + 1 };
    at = { ...kbnkPlay(at, move), bk: line.black[i] ?? at.bk };
  }
  return null;
}

/** 메이트 거리 표로 가장 빨리 메이트하는 수(같으면 앞에 나온 수). 이기는 수가 없으면 null */
export function kbnkFastest(
  s: KbnkBoard,
): { from: number; to: number; after: KbnkBoard } | null {
  let best: { from: number; to: number; after: KbnkBoard } | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const m of kbnkWhiteMoves(s)) {
    if (kbnkMated(m.after)) return m;
    if (kbnkBlackMoves(m.after).some((x) => x.capture)) continue;
    const d = kbnkBlackDistance(m.after);
    if (d !== null && d < bestD) {
      best = m;
      bestD = d;
    }
  }
  return best;
}

/**
 * 연습 판정(내 수를 둔 뒤). `played`는 이 수 앞에 둔 내 수의 개수, `limit`은 메이트해야 하는 수.
 * - mate: 메이트
 * - stalemate: 스테일메이트(비김)
 * - lost: 흑 킹이 지켜지지 않은 비숍·나이트를 잡을 수 있다(남은 기물로는 메이트할 수 없어 비김)
 * - draw: 흑이 바르게 받으면 비기는 판(표)
 * - limit: 흑이 가장 오래 버티면 정해진 수 안에 메이트할 수 없다(지금까지 둔 수 + 표의 메이트 거리 > limit)
 * - next: 그 밖(흑이 받는다)
 * 앞의 셋은 표 없이 판만 보고 정하고, 뒤의 둘만 표를 쓴다
 */
export function kbnkVerdict(
  s: KbnkBoard,
  move: { from: number; to: number },
  played: number,
  limit: number,
): "mate" | "stalemate" | "lost" | "draw" | "limit" | "next" {
  const a = kbnkPlay(s, move);
  if (kbnkMated(a)) return "mate";
  if (kbnkStalemate(a)) return "stalemate";
  if (kbnkBlackMoves(a).some((m) => m.capture)) return "lost";
  const d = kbnkBlackDistance(a);
  if (d === null) return "draw";
  if (played + 1 + d > limit) return "limit";
  return "next";
}
