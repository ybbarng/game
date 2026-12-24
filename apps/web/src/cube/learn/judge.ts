// 배우기·훈련 자료의 이름(GOALS·MASKS·SCRAMBLE_RULES)을 엔진으로 판정하는 얇은 층(docs/47 2-3, 8-1).
// 모두 "지금 보이는 색"으로 본다. 홀수 크기는 면 정가운데 색이 기준이고(큐브를 어느 쪽으로 들든 같다),
// 짝수 크기는 센터가 움직이므로 큐브 전체 방향 24가지 중 하나라도 맞으면 맞은 것으로 본다.
import {
  applyMove,
  applyMoves,
  CUBE_ROTATIONS,
  type CubeMove,
  createRngFromSeed,
  cubeGroups,
  cubeTopology,
  FACE_INDEX,
  FACE_NAMES,
  faceColors,
  formatMoves,
  invertMoves,
  isRotation,
  isSolved,
  maskFromPieces,
  OPPOSITE_FACE,
  parseMoves,
  pieceFaces,
  pieceName,
  piecesOfKind,
  randomCubeState,
  rotatedSolved,
  type Seed,
  type StickerMask,
  solvedCube,
  stageMask,
  stickerFace,
  U,
} from "@game/cube-engine";
import { nextInt, type RngState } from "@game/mighty-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { caseSetupMoves } from "../practice/turn-back";
import { setHold } from "./alg-hold";
import type { AlgSetInfo } from "./alg-sets";
import { EDGES_5X5 } from "./algs-big";
// 단원 글(lessons-333)의 CORNER_TWIST와 같은 값. 채점기가 단원 글에 기대지 않게 원본에서 바로 가져온다
import { TWIST as CORNER_TWIST } from "./beginner-path";
import { LAST_EDGE_WINGS } from "./big-path";
import { isMethodGoal, methodGoalMet } from "./judge-methods";
import type {
  AlgCase,
  CubeSize,
  GoalName,
  Lesson,
  LessonStep,
  MaskName,
  ScrambleRule,
} from "./types";

const WHITE = U; // 색 번호 = 맞춘 상태에서 있던 면(U 흰)
const YELLOW = OPPOSITE_FACE[U] as number;

// ── 기준 방향 ──────────────────────────────────────────────

const rotationFrames = new Map<number, Uint8Array[]>();

/** 큐브 전체 방향 24가지마다 "자리 면 → 있어야 할 색" */
function allFrames(n: number): Uint8Array[] {
  let hit = rotationFrames.get(n);
  if (!hit) {
    const nn = n * n;
    hit = CUBE_ROTATIONS.map((g) => {
      const c = faceColors(n, rotatedSolved(n, g));
      return Uint8Array.from({ length: 6 }, (_, f) => c[f * nn] as number);
    });
    rotationFrames.set(n, hit);
  }
  return hit;
}

/** 판정에 쓸 기준 방향들. 홀수 크기는 정가운데 색 하나로 정해진다 */
function framesOf(n: number, colors: Uint8Array): Uint8Array[] {
  if (n % 2 === 0) return allFrames(n);
  const nn = n * n;
  const mid = (nn - 1) / 2;
  return [
    Uint8Array.from({ length: 6 }, (_, f) => colors[f * nn + mid] as number),
  ];
}

interface View {
  n: number;
  colors: Uint8Array;
  frame: Uint8Array;
  /** 흰색이 있어야 할 자리 면 */
  white: number;
  top: number;
}

function pieceOk(v: View, piece: number): boolean {
  const topo = cubeTopology(v.n);
  return (topo.pieces[piece]?.stickers ?? []).every(
    (s) => v.colors[s] === v.frame[topo.stickers[s]?.face as number],
  );
}

const allOk = (v: View, pieces: readonly number[]) =>
  pieces.every((p) => pieceOk(v, p));

/** 조각 하나가 제자리인가(방향은 안 본다): 그 자리 색들이 그 자리 면의 기준 색들과 같다 */
function piecePlaced(v: View, piece: number): boolean {
  const topo = cubeTopology(v.n);
  const stickers = topo.pieces[piece]?.stickers ?? [];
  const have = stickers.map((s) => v.colors[s] as number).sort();
  const want = stickers
    .map((s) => v.frame[topo.stickers[s]?.face as number] as number)
    .sort();
  return have.every((c, i) => c === want[i]);
}

const cornersPlaced = (v: View, pieces: readonly number[]) =>
  pieces.every((p) => piecePlaced(v, p));

/** 자리 면 f의 칸이 모두 color인가 */
function faceIs(n: number, colors: Uint8Array, f: number, color: number) {
  const nn = n * n;
  for (let k = 0; k < nn; k++) if (colors[f * nn + k] !== color) return false;
  return true;
}

/** 마지막 층 엣지의 윗면 칸이 위 색인가 */
function topEdgesOriented(v: View, edges: readonly number[]): boolean {
  const topo = cubeTopology(v.n);
  return edges.every((p) =>
    (topo.pieces[p]?.stickers ?? []).every(
      (s) => topo.stickers[s]?.face !== v.top || v.colors[s] === v.frame[v.top],
    ),
  );
}

/** 자리 면 f를 k번 돌린 상태 */
function turnFace(n: number, state: PuzzleState, f: number, k: number) {
  if (k === 0) return state;
  const m = parseMoves(n, FACE_NAMES[f] as string)[0] as CubeMove;
  let s = state;
  for (let i = 0; i < k; i++) s = applyMove(n, s, m);
  return s;
}

// ── 큰 큐브 ──────────────────────────────────────────────

/** 면마다 센터 블럭(정가운데·안쪽 센터) 칸이 한 색인가 */
export function centersSolved(n: number, state: PuzzleState): boolean {
  const topo = cubeTopology(n);
  const colors = faceColors(n, state);
  const byFace = new Map<number, number>();
  for (const p of piecesOfKind(n, "center", "innerCenter")) {
    for (const s of topo.pieces[p]?.stickers ?? []) {
      const f = topo.stickers[s]?.face as number;
      const c = colors[s] as number;
      const seen = byFace.get(f);
      if (seen === undefined) byFace.set(f, c);
      else if (seen !== c) return false;
    }
  }
  return true;
}

/** 엣지 자리(두 면 사이 한 줄)마다의 조각들. 열쇠는 닿은 두 면 */
function edgeLines(n: number): Map<string, number[]> {
  const topo = cubeTopology(n);
  const lines = new Map<string, number[]>();
  for (const p of piecesOfKind(n, "edge", "wing")) {
    const faces = (topo.pieces[p]?.stickers ?? [])
      .map((s) => topo.stickers[s]?.face as number)
      .sort((a, b) => a - b);
    const key = faces.join(",");
    lines.set(key, [...(lines.get(key) ?? []), p]);
  }
  return lines;
}

/** 엣지 한 줄이 두 면 모두 한 색으로 묶였나 */
function linePaired(n: number, colors: Uint8Array, pieces: number[]) {
  const topo = cubeTopology(n);
  const byFace = new Map<number, number>();
  for (const p of pieces) {
    for (const s of topo.pieces[p]?.stickers ?? []) {
      const f = topo.stickers[s]?.face as number;
      const seen = byFace.get(f);
      if (seen === undefined) byFace.set(f, colors[s] as number);
      else if (seen !== colors[s]) return false;
    }
  }
  return true;
}

/** 묶이지 않은 엣지 줄 수 */
export function unpairedEdgeLines(n: number, state: PuzzleState): number {
  const colors = faceColors(n, state);
  let count = 0;
  for (const pieces of edgeLines(n).values())
    if (!linePaired(n, colors, pieces)) count++;
  return count;
}

// ── 조각 하나 ──────────────────────────────────────────────

/** 조각 이름(엔진 pieceName, 예: UFR·UF·U) → 조각 자리 번호. 없으면 -1 */
export function pieceByName(n: number, name: string): number {
  const count = cubeTopology(n).pieces.length;
  for (let p = 0; p < count; p++) if (pieceName(n, p) === name) return p;
  return -1;
}

const PIECE_PREFIX = "piece:";

// ── 목표 판정 ──────────────────────────────────────────────

/** 윗면 돌리기 몇 번까지 봐주나: 강 판정은 넷 다, 연습 통과(`exact`)는 돌리지 않은 것만(docs/47 16-84) */
const topTurns = (exact: boolean) => (exact ? [0] : [0, 1, 2, 3]);

function frameGoal(
  goal: GoalName,
  v: View,
  state: PuzzleState,
  exact = false,
): boolean {
  const { n } = v;
  const g = cubeGroups(n, v.white);
  switch (goal) {
    case "white-cross":
    case "cross":
      return allOk(v, g.cross);
    case "first-layer":
    case "2x2-first-layer":
      return allOk(v, g.cross) && allOk(v, g.firstLayerCorners);
    case "second-layer":
    case "f2l":
      return allOk(v, g.f2l);
    case "f2l-pair:FR":
    case "f2l-pair:FL":
    case "f2l-pair:BR":
    case "f2l-pair:BL": {
      const sides = [goal.at(-2), goal.at(-1)].map(
        (c) => FACE_INDEX[c as string] as number,
      );
      const topo = cubeTopology(n);
      const pair = g.f2lPairs.find((p) =>
        sides.every((f) =>
          (topo.pieces[p.corner]?.stickers ?? []).some(
            (s) => topo.stickers[s]?.face === f,
          ),
        ),
      );
      if (!pair) return false;
      return allOk(v, g.cross) && allOk(v, [pair.corner, ...pair.edges]);
    }
    case "yellow-cross":
      return allOk(v, g.f2l) && topEdgesOriented(v, g.lastLayerEdges);
    case "oll":
    case "2x2-top-face":
      return (
        allOk(v, g.f2l) && faceIs(n, v.colors, v.top, v.frame[v.top] as number)
      );
    case "yellow-corners": {
      if (!frameGoal("oll", v, state)) return false;
      for (const k of topTurns(exact)) {
        const s = turnFace(n, state, v.top, k);
        const tv = { ...v, colors: faceColors(n, s) };
        if (allOk(tv, g.lastLayerCorners)) return true;
      }
      return false;
    }
    // 초보자 마지막 층(2026-11-04): 옆면 맞추기 → 코너 자리 → 코너 방향. 강 판정은 윗면 돌리기 하나를 봐준다
    case "yellow-edges":
      if (!allOk(v, g.f2l)) return false;
      return topTurns(exact).some((k) =>
        allOk(
          { ...v, colors: faceColors(n, turnFace(n, state, v.top, k)) },
          g.lastLayerEdges,
        ),
      );
    case "ll-corners-placed":
      if (!allOk(v, g.f2l)) return false;
      return topTurns(exact).some((k) => {
        const tv = {
          ...v,
          colors: faceColors(n, turnFace(n, state, v.top, k)),
        };
        return (
          allOk(tv, g.lastLayerEdges) && cornersPlaced(tv, g.lastLayerCorners)
        );
      });
    case "2x2-corners-placed":
      if (!allOk(v, g.firstLayerCorners)) return false;
      return topTurns(exact).some((k) =>
        cornersPlaced(
          { ...v, colors: faceColors(n, turnFace(n, state, v.top, k)) },
          g.lastLayerCorners,
        ),
      );
    default:
      return false;
  }
}

/** 목표가 됐나(GOALS 이름, 크기 n의 상태) */
export function goalMet(
  n: number,
  state: PuzzleState,
  goal: GoalName,
): boolean {
  return judgeGoal(n, state, goal, false);
}

function judgeGoal(
  n: number,
  state: PuzzleState,
  goal: GoalName,
  exact: boolean,
): boolean {
  if (isMethodGoal(goal)) return methodGoalMet(n, state, goal, exact);
  const colors = faceColors(n, state);
  if (goal.startsWith(PIECE_PREFIX)) {
    // 조각 하나가 제자리·바른 방향(센터 색 기준). 다른 조각은 보지 않는다
    // 그 조각이 지금 든 자리를 색으로 찾는다(큐브를 통째로 돌려도 같은 조각을 본다)
    const home = pieceByName(n, goal.slice(PIECE_PREFIX.length));
    if (home < 0) return false;
    const want = pieceFaces(n, home)
      .sort((a, b) => a - b)
      .join(",");
    const topo = cubeTopology(n);
    const slot = topo.pieces.findIndex(
      (pc) =>
        pc.stickers
          .map((s) => colors[s] as number)
          .sort((a, b) => a - b)
          .join(",") === want,
    );
    if (slot < 0) return false;
    return framesOf(n, colors).some((frame) =>
      pieceOk({ n, colors, frame, white: 0, top: 0 }, slot),
    );
  }
  switch (goal) {
    case "solved":
      // 엔진과 같은 기준: 큐브 전체 방향만 봐주고 층 돌리기는 봐주지 않는다(2×2 포함, #45 검토)
      return isSolved(n, state);
    case "picture-solved":
      return isSolved(n, state, { orientCenters: true });
    case "ll": {
      if (exact) return isSolved(n, state);
      // 윗면 돌리기 하나 남아도 된다: 어느 면이든 한 번 돌려 맞으면 된다
      for (let f = 0; f < 6; f++)
        for (let k = 0; k < 4; k++)
          if (isSolved(n, turnFace(n, state, f, k))) return true;
      return false;
    }
    case "2x2-first-face":
      return [0, 1, 2, 3, 4, 5].some((f) => faceIs(n, colors, f, WHITE));
    case "2x2-both-faces":
      return [0, 1, 2, 3, 4, 5].some(
        (f) =>
          faceIs(n, colors, f, WHITE) &&
          faceIs(n, colors, OPPOSITE_FACE[f as 0] as number, YELLOW),
      );
    case "centers":
      return centersSolved(n, state);
    case "edges-paired":
      return centersSolved(n, state) && unpairedEdgeLines(n, state) === 0;
    case "edges-ten":
      // 5×5 엣지 셋 묶기 단원: 마지막 두 줄은 다음 단원에서 따로 묶는다
      return centersSolved(n, state) && unpairedEdgeLines(n, state) <= 2;
    case "edge-pair:UF": {
      const pieces = edgeLines(n).get([U, FACE_INDEX.F].sort().join(","));
      return pieces !== undefined && linePaired(n, colors, pieces);
    }
    default:
      break;
  }
  for (const frame of framesOf(n, colors)) {
    const white = frame.indexOf(WHITE);
    const v: View = {
      n,
      colors,
      frame,
      white,
      top: OPPOSITE_FACE[white as 0] as number,
    };
    if (frameGoal(goal, v, state, exact)) return true;
  }
  return false;
}

/**
 * 상황 반복 연습의 통과(docs/47 16-84, 코어 `drill_goal_met`). `goalMet`과 같되 남은 윗면 돌리기를 봐주지 않는다: 강
 * 판정이 윗면 돌리기 하나를 봐주는 마지막 층 자리 목표(「ll」·옆면 맞추기·코너 자리·코너 방향·2×2 코너 자리·루 LSE 왼오른 엣지)도
 * 돌리지 않은 모양에서 맞아야 통과다. 판정은 센터 색(짝수 크기는 큐브 전체 방향) 기준이라 큐브를 통째로 돌려도 맞으면
 * 통과다. 방향만 보는 목표(노란 십자·OLL 등)는 윗면 돌리기가 결과를 바꾸지 않아 `goalMet`과 같다
 */
export function drillGoalMet(
  n: number,
  state: PuzzleState,
  goal: GoalName,
): boolean {
  return judgeGoal(n, state, goal, true);
}

/**
 * 첫 층(흰 코너 넷)이 맞은 방향에서, 지금 위층 코너 중 제자리(방향은 안 봄)인 것의 수.
 * 첫 층이 맞은 방향이 없으면 -1. 초보자 「코너 자리」 단계의 고르기·시험이 쓴다
 */
export function placedTopCorners(n: number, state: PuzzleState): number {
  const colors = faceColors(n, state);
  for (const frame of framesOf(n, colors)) {
    const white = frame.indexOf(WHITE);
    const v: View = {
      n,
      colors,
      frame,
      white,
      top: OPPOSITE_FACE[white as 0] as number,
    };
    const g = cubeGroups(n, white);
    if (!allOk(v, g.firstLayerCorners)) continue;
    return g.lastLayerCorners.filter((p) => piecePlaced(v, p)).length;
  }
  return -1;
}

// ── 가리기 ──────────────────────────────────────────────

/** 자료의 마스크 이름 → 엔진 스티커 마스크. "all"은 가리지 않음(null) */
export function maskFor(
  n: number,
  name: MaskName | undefined,
): StickerMask | null {
  switch (name) {
    case undefined:
    case "all":
      return null;
    case "none":
      return maskFromPieces(n, []);
    case "centers":
      return maskFromPieces(n, cubeGroups(n, U).centers);
    case "centers:U":
    case "centers:UF": {
      // 이름의 면 글자(U, UF)에 든 면의 센터 블럭만 보인다
      const faces = [...name.slice("centers:".length)].map(
        (c) => FACE_INDEX[c] as number,
      );
      return maskFromPieces(
        n,
        cubeGroups(n, U).centers.filter((p) =>
          faces.includes(pieceFaces(n, p)[0] as number),
        ),
      );
    }
    case "corners":
      return maskFromPieces(n, piecesOfKind(n, "corner"));
    case "corners-centers":
      return maskFromPieces(n, [
        ...piecesOfKind(n, "corner"),
        ...cubeGroups(n, U).centers,
      ]);
    case "piece:UFR":
    case "piece:UFL":
    case "piece:UF": {
      const p = pieceByName(n, name.slice(PIECE_PREFIX.length));
      return maskFromPieces(n, [
        ...(p < 0 ? [] : [p]),
        ...cubeGroups(n, U).centers,
      ]);
    }
    case "first-layer": {
      const g = cubeGroups(n, U);
      return maskFromPieces(n, [
        ...g.cross,
        ...g.firstLayerCorners,
        ...g.centers,
      ]);
    }
    case "roux-fb":
      return maskFromPieces(n, rouxPieces(n, "fb"));
    case "roux-fb:F":
      return maskFromPieces(n, rouxPieces(n, "fb", FACE_F));
    case "roux-blocks":
      return maskFromPieces(n, rouxPieces(n, "blocks"));
    case "cmll":
      return maskFromPieces(n, rouxPieces(n, "cmll"), "gray");
    case "petrus-f2l":
      // 노란 면을 위로 쥔 페트루스(docs/47 16-47): 흰 쪽 두 층의 조각(맞춘 상태에서 노란 면에 닿지 않는 조각)과 센터는
      // 색, 노란 쪽 조각은 회색
      return maskFromPieces(
        n,
        [
          ...piecesWhere(n, (f) => !f.includes(FACE_D)),
          ...cubeGroups(n, U).centers,
        ],
        "gray",
      );
    case "petrus-222":
    case "petrus-223":
      // 노란 면을 위로 쥔 페트루스 블록(docs/47 16-48): 맞춘 상태(흰 면 위)에서 아래·왼쪽 면에 닿지 않는 조각이 z2로 쥔
      // 왼쪽 아래 두 층이고, 2×2×2는 앞면에도 닿지 않는 것
      return maskFromPieces(
        n,
        [
          ...piecesWhere(
            n,
            (f) =>
              !f.includes(FACE_D) &&
              !f.includes(FACE_L) &&
              (name === "petrus-223" || !f.includes(FACE_F)),
          ),
          ...cubeGroups(n, U).centers,
        ],
        "gray",
      );
    case "eo-edges":
      return maskFromPieces(
        n,
        [...piecesOfKind(n, "edge", "wing"), ...cubeGroups(n, U).centers],
        "gray",
      );
    case "ll-cross": {
      // 노란 십자 단계는 윗층 엣지의 노란 칸으로 모양(점·ㄱ자·일자·십자)을 본다. 코너의 노란 칸과 엣지의 옆 칸은
      // 회색이라 모양이 묻히지 않는다(2026-11-10 사용자 「모양에는 그게 없잖아. 코너 블럭 색깔도 없애야」)
      const g = cubeGroups(n, U);
      const out = maskFromPieces(n, g.f2l, "gray");
      const topo = cubeTopology(n);
      for (const p of g.lastLayerEdges)
        for (const s of topo.pieces[p]?.stickers ?? [])
          if (stickerFace(n, s) === YELLOW) out[s] = "visible";
      return out;
    }
    case "ll-edges": {
      const g = cubeGroups(n, U);
      return maskFromPieces(n, [...g.f2l, ...g.lastLayerEdges], "gray");
    }
    case "coll": {
      // ZZ(COLL·EPLL) COLL은 코너 블럭만 보고 알아본다: 아래 두 층과 윗층 코너 블럭은 색, 윗층 엣지 블럭은 노란 스티커만
      // 색이고 옆 스티커는 회색(방향은 보이되 자리는 드러나지 않는다. 엣지 블럭 자리는 다음 EPLL)
      const g = cubeGroups(n, U);
      const out = maskFromPieces(n, [...g.f2l, ...g.lastLayerCorners], "gray");
      const topo = cubeTopology(n);
      for (const p of g.lastLayerEdges)
        for (const s of topo.pieces[p]?.stickers ?? [])
          if (stickerFace(n, s) === YELLOW) out[s] = "visible";
      return out;
    }
    case "ll-twist":
    case "f2l-oll": {
      // 앞 단계까지 맞춘 조각(아래 두 층, ll-twist는 윗층 엣지까지)은 색으로, 이번 단계에서 볼 노란 칸도 색으로,
      // 나머지 윗층 칸은 회색(2026-11-27 사용자 「앞 단계까지 맞춘 조각은 색」, docs/47 16-33)
      const g = cubeGroups(n, U);
      const shown =
        name === "ll-twist" ? [...g.f2l, ...g.lastLayerEdges] : [...g.f2l];
      const out = maskFromPieces(n, shown, "gray");
      const topo = cubeTopology(n);
      for (const p of [...g.lastLayerCorners, ...g.lastLayerEdges])
        for (const s of topo.pieces[p]?.stickers ?? [])
          if (stickerFace(n, s) === YELLOW) out[s] = "visible";
      return out;
    }
    default:
      return stageMask(n, name);
  }
}

/** 닿은 면(맞춘 상태 기준)이 조건에 맞는 조각 */
function piecesWhere(n: number, pred: (faces: number[]) => boolean): number[] {
  return cubeTopology(n)
    .pieces.map((_, p) => p)
    .filter((p) => pred(pieceFaces(n, p)));
}

const FACE_R = FACE_INDEX.R as number;
const FACE_L = FACE_INDEX.L as number;
const FACE_D = FACE_INDEX.D as number;
const FACE_F = FACE_INDEX.F as number;

/**
 * 루 조각 묶음(맞춘 상태 기준). 흰 면을 아래로 쥐면(z2) 오른쪽 빨강이 왼쪽으로 가니,
 * 첫 블록은 빨강 면에 닿고 노랑(z2 뒤 위)에 닿지 않는 조각이다. 센터는 모두 넣는다.
 * `side`를 주면 그 면 색 블록을 첫 블록으로 본다(z2 y로 초록을 왼쪽에 두는 섞기).
 */
function rouxPieces(
  n: number,
  what: "fb" | "blocks" | "cmll",
  side: number = FACE_R,
): number[] {
  const centers = cubeGroups(n, U).centers;
  const sides = what === "fb" ? [side] : [FACE_R, FACE_L];
  const blocks = piecesWhere(
    n,
    (f) => sides.some((s) => f.includes(s)) && !f.includes(FACE_D),
  );
  const corners =
    what === "cmll"
      ? piecesWhere(n, (f) => f.length === 3 && f.includes(FACE_D))
      : [];
  return [...new Set([...blocks, ...corners, ...centers])];
}

// ── 스스로 섞기 규칙 ──────────────────────────────────────

const RULE_SIZE: Record<ScrambleRule, CubeSize> = {
  "random-cross": 3,
  "cross-solved": 3,
  "first-layer-solved": 3,
  "second-layer-solved": 3,
  "f2l-solved": 3,
  "oll-solved": 3,
  "yellow-cross-solved": 3,
  "yellow-face-solved": 3,
  "corners-placed": 3,
  "white-cross-up": 3,
  "ll-cross-solved": 3,
  "ll-edges-solved": 3,
  "ll-corners-placed": 3,
  "ll-corners-unplaced": 3,
  "f2l-one-slot": 3,
  "2x2-random": 2,
  "2x2-first-layer-solved": 2,
  "2x2-top-face-solved": 2,
  "2x2-corners-placed": 2,
  "4x4-random": 4,
  "4x4-centers-solved": 4,
  "4x4-last-four-edges": 4,
  "4x4-reduced": 4,
  "5x5-random": 5,
  "5x5-centers-solved": 5,
  "5x5-two-edges-left": 5,
  "5x5-reduced": 5,
  "bld-random": 3,
  "roux-fb-solved": 3,
  "roux-blocks-solved": 3,
  "roux-cmll-solved": 3,
  "roux-eo-solved": 3,
  "roux-ulur-solved": 3,
  "zz-eoline-solved": 3,
  "petrus-eo-solved": 3,
  "petrus-random": 3,
  "petrus-222-solved": 3,
  "roux-random": 3,
  "zz-random": 3,
  "4x4-yau-ud-centers": 4,
  "4x4-yau-cross3": 4,
  "4x4-yau-centers": 4,
  "4x4-yau-cross": 4,
  "cf-white-corners-solved": 3,
  "cf-corners-solved": 3,
  "cf-white-edges-solved": 3,
  "cf-ud-solved": 3,
};

export function ruleSize(rule: ScrambleRule): CubeSize {
  return RULE_SIZE[rule];
}

// 윗층만 바꾸는 공식(면 돌리기만 써서 큐브 방향이 바뀌지 않는다). 흰 면 아래로 쥔 큐브 기준
const PLL_ALGS = [
  "R U R' U' R' F R2 U' R' U' R U R' F'", // T
  "R U' R U R U R U' R' U' R2", // Ua
  "R2 U R U R' U' R' U' R' U R'", // Ub
  "F R U' R' U' R U R' F' R U R' U' R' F R F'", // Y
  "R' F R' B2 R F' R' B2 R2", // Aa
  "R U R' F' R U R' U' R' F R2 U' R'", // Jb
];
const FOUR_C = ["M' U2 M U2", "M U2 M' U2", "M2 U2 M2 U2"];
const SUNES = ["R U R' U R U2 R'", "R U2 R' U' R U' R'"];
/** A퍼뮤(PLL_ALGS[4])를 거꾸로 */
const A_PERM_BACK = "R2 B2 R F R' B2 R F' R";
const EDGE_CYCLES = [PLL_ALGS[1] as string, PLL_ALGS[2] as string];
const PLL_222 = [PLL_ALGS[4] as string, PLL_ALGS[3] as string];

function pick<T>(rng: RngState, list: readonly T[]): T {
  return list[nextInt(rng, list.length)] as T;
}

const uTurn = (k: number) => ["", "U", "U2", "U'"][k] as string;

/**
 * 공식 몇 개를 무작위 윗면 돌리기 사이에 이어 붙인다.
 * `conjugate`면 U·공식·U거꾸로로 끼워 윗층 코너 자리를 지킨다.
 */
function randomLastLayer(
  rng: RngState,
  algs: readonly string[],
  count: number,
  conjugate = false,
): string {
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const k = nextInt(rng, 4);
    const alg = pick(rng, algs);
    parts.push(
      conjugate
        ? `${uTurn(k)} ${alg} ${uTurn((4 - k) % 4)}`
        : `${uTurn(k)} ${alg}`,
    );
  }
  parts.push(uTurn(nextInt(rng, 4)));
  return parts.join(" ");
}

/**
 * 위층 코너 넷의 방향만 무작위로 돌린 수(흰 면 아래 기준). 코너마다 R' D' R D를 0·2·4번 하고 U로 넘긴다.
 * 모두 더해 6의 배수가 되게 마지막 코너 횟수를 정하니 아래 두 층과 자리는 그대로다
 */
function randomTwists(rng: RngState): string {
  const reps = [0, 0, 0].map(() => 2 * nextInt(rng, 3));
  reps.push((6 - (reps.reduce((a, b) => a + b, 0) % 6)) % 6);
  return reps
    .map((r) => `${Array(r).fill(CORNER_TWIST).join(" ")} U`)
    .join(" ");
}

/** 바깥 면만 돌리는 무작위 수(큰 큐브에서 센터·엣지 묶음을 지킨다) */
function randomOuterTurns(rng: RngState, count: number): string {
  const out: string[] = [];
  let prev = -1;
  for (let i = 0; i < count; i++) {
    let f = nextInt(rng, 6);
    if (f === prev) f = (f + 1) % 6;
    prev = f;
    out.push(`${FACE_NAMES[f]}${["", "2", "'"][nextInt(rng, 3)]}`);
  }
  return out.join(" ");
}

/** 두 묶음에서 번갈아 고른 수 `pairs`쌍 */
function randomTurns(
  rng: RngState,
  first: readonly string[],
  second: readonly string[],
  pairs: number,
): string {
  const out: string[] = [];
  for (let i = 0; i < pairs; i++) out.push(pick(rng, first), pick(rng, second));
  return out.join(" ");
}

/** 고른 면만 무작위로(같은 면을 잇달아 두지 않는다) */
function randomOuterFaces(rng: RngState, faces: string, count: number) {
  const out: string[] = [];
  let prev = "";
  for (let i = 0; i < count; i++) {
    let f = faces[nextInt(rng, faces.length)] as string;
    if (f === prev) f = faces[(faces.indexOf(f) + 1) % faces.length] as string;
    prev = f;
    out.push(`${f}${["", "2", "'"][nextInt(rng, 3)]}`);
  }
  return out.join(" ");
}

/** 고른 면들의 센터 블럭 */
function centersOn(n: number, faces: readonly (number | undefined)[]) {
  return piecesOfKind(n, "center", "innerCenter").filter((p) =>
    faces.includes(pieceFaces(n, p)[0]),
  );
}

/** 흰 면(U) 쪽 십자 엣지 줄 `count`개(앞·오른쪽·뒤·왼쪽 차례)의 조각 */
function whiteLines(n: number, count: number): number[] {
  const sides = ["F", "R", "B", "L"]
    .slice(0, count)
    .map((s) => FACE_INDEX[s] as number);
  return piecesOfKind(n, "edge", "wing").filter((p) => {
    const f = pieceFaces(n, p);
    return f.includes(U) && sides.some((s) => f.includes(s));
  });
}

function keepRandom(n: number, rng: RngState, keep: readonly number[]) {
  return randomCubeState(n, rng, { keep });
}

const held = (n: number, state: PuzzleState, hold: string) =>
  hold ? applyMoves(n, state, parseMoves(n, hold)) : state;

const fromAlg = (n: number, alg: string, start = solvedCube(n)) =>
  applyMoves(n, start, parseMoves(n, alg));

/** 규칙마다 "아직 안 된" 다음 단계. 섞은 결과가 우연히 이것까지 맞으면 다시 섞는다 */
const RULE_NEXT: Record<ScrambleRule, GoalName> = {
  "random-cross": "white-cross",
  "bld-random": "solved",
  "cross-solved": "first-layer",
  "first-layer-solved": "second-layer",
  "second-layer-solved": "yellow-cross",
  "f2l-solved": "oll",
  "oll-solved": "ll",
  "yellow-cross-solved": "oll",
  "yellow-face-solved": "yellow-corners",
  "corners-placed": "ll",
  "white-cross-up": "first-layer",
  "ll-cross-solved": "yellow-edges",
  "ll-edges-solved": "ll-corners-placed",
  "ll-corners-placed": "solved",
  "ll-corners-unplaced": "solved",
  "f2l-one-slot": "f2l-pair:FR",
  "2x2-random": "2x2-first-layer",
  "2x2-first-layer-solved": "2x2-top-face",
  "2x2-top-face-solved": "solved",
  "2x2-corners-placed": "solved",
  "4x4-random": "centers",
  "4x4-centers-solved": "edges-paired",
  "4x4-last-four-edges": "edges-paired",
  "4x4-reduced": "solved",
  "5x5-random": "centers",
  "5x5-centers-solved": "edges-paired",
  "5x5-two-edges-left": "edges-paired",
  "5x5-reduced": "solved",
  "roux-fb-solved": "roux-sb",
  "roux-blocks-solved": "cmll",
  "roux-cmll-solved": "lse-eo",
  "roux-eo-solved": "lse-ulur",
  "roux-ulur-solved": "solved",
  "zz-eoline-solved": "zz-left",
  "petrus-eo-solved": "petrus-f2l",
  "petrus-random": "petrus-222",
  "petrus-222-solved": "petrus-223",
  "roux-random": "roux-fb",
  "zz-random": "eoline",
  "4x4-yau-ud-centers": "yau-cross3",
  "4x4-yau-cross3": "yau-centers",
  "4x4-yau-centers": "yau-cross",
  "4x4-yau-cross": "edges-paired",
  "cf-white-corners-solved": "cf-corners-placed",
  "cf-corners-solved": "cf-white-edges",
  "cf-white-edges-solved": "cf-yellow-edges",
  "cf-ud-solved": "solved",
};

/** 스스로 섞기 규칙으로 상황을 만든다. 같은 씨앗이면 같은 상황이다 */
export function stateForRule(rule: ScrambleRule, seed: Seed): PuzzleState {
  const n = ruleSize(rule);
  const rng = createRngFromSeed(seed);
  let state = ruleOnce(rule, rng);
  // 이미 다음 단계까지 맞은 상황은 연습이 안 되니 다시 섞는다(같은 난수 흐름이라 결정적이다)
  for (let i = 0; i < 20 && goalMet(n, state, RULE_NEXT[rule]); i++)
    state = ruleOnce(rule, rng);
  return state;
}

function ruleOnce(rule: ScrambleRule, rng: RngState): PuzzleState {
  const n = ruleSize(rule);
  const g = cubeGroups(n, U);
  const z2 = (s: PuzzleState) => held(n, s, "z2");
  const z2Solved = () => z2(solvedCube(n));
  switch (rule) {
    case "random-cross":
    case "bld-random":
    case "2x2-random":
    case "4x4-random":
    case "5x5-random":
      return keepRandom(n, rng, []);
    case "cross-solved":
      return z2(keepRandom(n, rng, g.cross));
    case "white-cross-up":
      return keepRandom(n, rng, g.cross);
    case "ll-edges-solved":
      return z2(keepRandom(n, rng, [...g.f2l, ...g.lastLayerEdges]));
    case "ll-corners-placed":
    case "2x2-corners-placed":
      return fromAlg(n, randomTwists(rng), z2Solved());
    case "ll-corners-unplaced":
      // 위 코너 셋을 돌리는 A퍼뮤와 그 거꾸로를 돌려 쥔 채 몇 번: 위 엣지와 윗면은 그대로, 코너 자리만 섞인다
      return fromAlg(
        n,
        Array.from(
          { length: 3 },
          () =>
            `${pick(rng, ["", "y", "y'", "y2"])} ${pick(rng, [PLL_ALGS[4] as string, A_PERM_BACK])}`,
        ).join(" "),
        z2Solved(),
      );
    case "first-layer-solved":
    case "2x2-first-layer-solved":
      return z2(keepRandom(n, rng, [...g.cross, ...g.firstLayerCorners]));
    case "second-layer-solved":
    case "f2l-solved":
      return z2(keepRandom(n, rng, g.f2l));
    case "f2l-one-slot": {
      // 흰 면을 아래로 쥐면(z2) 앞-오른쪽 칸에는 맞춘 상태의 위-앞-왼쪽 짝이 온다
      const topo = cubeTopology(n);
      const touches = (p: number, f: number) =>
        (topo.pieces[p]?.stickers ?? []).some(
          (s) => topo.stickers[s]?.face === f,
        );
      const pair = g.f2lPairs.find(
        (p) =>
          touches(p.corner, FACE_INDEX.F as number) &&
          touches(p.corner, FACE_INDEX.L as number),
      );
      const drop = new Set([pair?.corner, ...(pair?.edges ?? [])]);
      return z2(
        keepRandom(
          n,
          rng,
          g.f2l.filter((p) => !drop.has(p)),
        ),
      );
    }
    case "oll-solved":
    case "yellow-face-solved":
      return fromAlg(n, randomLastLayer(rng, PLL_ALGS, 4), z2Solved());
    case "yellow-cross-solved":
    case "ll-cross-solved":
      return fromAlg(
        n,
        randomLastLayer(rng, [...SUNES, ...PLL_ALGS], 5),
        z2Solved(),
      );
    case "corners-placed":
      return fromAlg(n, randomLastLayer(rng, EDGE_CYCLES, 3, true), z2Solved());
    case "2x2-top-face-solved":
      return fromAlg(n, randomLastLayer(rng, PLL_222, 3), z2Solved());
    case "4x4-centers-solved":
    case "5x5-centers-solved":
      return keepRandom(n, rng, piecesOfKind(n, "center", "innerCenter"));
    case "4x4-last-four-edges": {
      // 가운데 줄 넷의 날개 여덟만 섞는다(센터·코너·위·아래 층 엣지는 맞은 채)
      const wings = new Set(Object.values(LAST_EDGE_WINGS).flat());
      const keep = cubeTopology(n)
        .pieces.map((_, i) => i)
        .filter((i) => !wings.has(i));
      return keepRandom(n, rng, keep);
    }
    case "4x4-reduced":
    case "5x5-reduced":
      return fromAlg(n, randomOuterTurns(rng, 30));
    case "roux-fb-solved":
      return z2(keepRandom(n, rng, rouxPieces(n, "fb")));
    case "roux-blocks-solved":
      return z2(keepRandom(n, rng, rouxPieces(n, "blocks")));
    case "roux-cmll-solved":
      return z2(keepRandom(n, rng, rouxPieces(n, "cmll")));
    case "roux-eo-solved":
      // M2와 U는 엣지 방향을 바꾸지 않는다
      return fromAlg(
        n,
        randomTurns(rng, ["M2"], ["U", "U2", "U'"], 12),
        z2Solved(),
      );
    case "roux-ulur-solved":
      // 가운데 줄 엣지만 바꾸는 묶음(U2 두 번, M은 되돌림)을 이어 붙인다
      return fromAlg(
        n,
        Array.from({ length: 4 }, () => pick(rng, FOUR_C)).join(" "),
        z2Solved(),
      );
    case "zz-eoline-solved":
      // R·U·L은 엣지 방향과 아래 앞·뒤 엣지를 건드리지 않는다
      return fromAlg(n, randomOuterFaces(rng, "RUL", 25), z2Solved());
    case "petrus-eo-solved":
      // 노란 면 위(z2). R·U는 왼쪽 아래 2×2×3 블록과 엣지 방향을 건드리지 않는다
      return fromAlg(n, randomOuterFaces(rng, "RU", 25), z2Solved());
    case "petrus-random":
    case "roux-random":
    case "zz-random":
      // 모두 섞고 그 강의처럼 흰 면을 아래로(노란 면 위로) 쥔다
      return z2(keepRandom(n, rng, []));
    case "petrus-222-solved":
      // 맞춘 상태(흰 면 위)에서 아래·왼쪽·앞면에 닿지 않는 조각이 z2로 쥔 뒤-왼쪽 아래 2×2×2 블록
      return z2(
        keepRandom(
          n,
          rng,
          piecesWhere(
            n,
            (f) =>
              !f.includes(FACE_INDEX.D as number) &&
              !f.includes(FACE_INDEX.L as number) &&
              !f.includes(FACE_INDEX.F as number),
          ),
        ),
      );
    case "4x4-yau-ud-centers":
      return keepRandom(n, rng, centersOn(n, [FACE_INDEX.U, FACE_D]));
    case "4x4-yau-cross3":
      return z2(
        keepRandom(n, rng, [
          ...centersOn(n, [FACE_INDEX.U, FACE_D]),
          ...whiteLines(n, 3),
        ]),
      );
    case "4x4-yau-centers":
      return z2(
        keepRandom(n, rng, [
          ...piecesOfKind(n, "center", "innerCenter"),
          ...whiteLines(n, 3),
        ]),
      );
    case "4x4-yau-cross":
      return z2(
        keepRandom(n, rng, [
          ...piecesOfKind(n, "center", "innerCenter"),
          ...whiteLines(n, 4),
        ]),
      );
    // 코너 먼저(docs/47 16-59): 맞춘 상태(흰 면 위)의 코너 블럭은 닿은 면이 셋, 엣지 블럭은 둘
    case "cf-white-corners-solved":
      return z2(
        keepRandom(
          n,
          rng,
          piecesWhere(n, (f) => f.length === 3 && f.includes(U)),
        ),
      );
    case "cf-corners-solved":
      return keepRandom(
        n,
        rng,
        piecesWhere(n, (f) => f.length === 3),
      );
    case "cf-white-edges-solved":
      return z2(
        keepRandom(
          n,
          rng,
          piecesWhere(
            n,
            (f) => f.length === 3 || (f.length === 2 && f.includes(U)),
          ),
        ),
      );
    case "cf-ud-solved": {
      // 가운데 층 엣지 넷만 섞고, 강에서처럼 가운데 층을 돌려 센터도 비켜 둔 뒤 가운데 층을 세로로 쥔다(노란 면 위 → z)
      const ud = keepRandom(
        n,
        rng,
        piecesWhere(
          n,
          (f) =>
            f.length === 3 ||
            (f.length === 2 && (f.includes(U) || f.includes(FACE_D))),
        ),
      );
      return held(n, ud, `${pick(rng, ["", "E", "E'", "E2"])} z2 z`);
    }
    case "5x5-two-edges-left": {
      const pairAlg =
        EDGES_5X5.find((c) => c.id === "edges-5x5-pair")?.algs[0] ?? "";
      const start = applyMoves(
        n,
        solvedCube(n),
        invertMoves(parseMoves(n, pairAlg)),
      );
      return fromAlg(n, randomOuterTurns(rng, 25), start);
    }
  }
}

// ── 단원 ──────────────────────────────────────────────

/** 단원 단계의 시작 상황 */
export function stepStart(
  lesson: Lesson,
  step: LessonStep,
  seed: Seed,
): PuzzleState {
  const n = lesson.size;
  const setup = step.setup;
  if (!setup) return solvedCube(n);
  if ("alg" in setup) return fromAlg(n, setup.alg);
  return stateForRule(setup.rule, seed);
}

/** 단계가 무작위 상황을 쓰나(「다른 상황」을 보여 줄 수 있나) */
export function stepIsRandom(step: LessonStep): boolean {
  return step.setup !== undefined && "rule" in step.setup;
}

/** 수 하나가 면 돌리기인가(큐브 전체 돌리기 x·y·z는 수로 세지 않는다) */
export function countsAsMove(n: number, m: CubeMove): boolean {
  return !isRotation(n, m);
}

// ── 훈련 ──────────────────────────────────────────────

export type TrainMode = "mask" | "normal";

/** 공식 묶음·상황의 통과 조건(결과 모양으로 채점한다) */
export function goalForCase(set: AlgSetInfo, c: AlgCase): GoalName {
  switch (set.set) {
    case "oll":
      return "oll";
    case "pll":
    case "zbll":
    case "1lll":
      return "ll";
    case "f2l":
      return "f2l";
    case "2look-oll":
      return c.group === "edges" ? "yellow-cross" : "oll";
    case "2look-pll":
      return c.group === "corners" ? "yellow-corners" : "ll";
    case "ortega-oll":
      return "2x2-both-faces";
    // COLL: 코너 블럭 넷이 방향·자리 모두 맞으면 된다(엣지 블럭 자리는 다음 EPLL)
    case "coll":
      return "yellow-corners";
    default:
      return "solved";
  }
}

/** 흰 면을 아래로(z2) 쥐는 묶음(공식 모음 그림과 같은 `setHold`) */
const heldSet = (set: AlgSetInfo): boolean => setHold(set.set) === "z2";

/** 상황 앞뒤에 무작위 윗면 돌리기를 붙이는 묶음(3×3 마지막 층·F2L, 2×2 오르테가 OLL) */
function aufSet(set: AlgSetInfo): boolean {
  return [
    "oll",
    "pll",
    "f2l",
    "2look-oll",
    "2look-pll",
    "ortega-oll",
    "coll",
    "zbll",
    "1lll",
  ].includes(set.set);
}

/** 「보통」 모드에서 상황 밖 조각을 섞어 둘 바탕(흰 면 아래로 쥔 상태) */
function normalBase(set: AlgSetInfo, c: AlgCase, rng: RngState): PuzzleState {
  const n = set.size;
  const z2Solved = () => held(n, solvedCube(n), "z2");
  switch (set.set) {
    case "oll":
      return fromAlg(n, randomLastLayer(rng, PLL_ALGS, 4), z2Solved());
    case "f2l":
      return held(n, keepRandom(n, rng, cubeGroups(n, U).f2l), "z2");
    case "2look-oll":
      return c.group === "edges"
        ? fromAlg(
            n,
            randomLastLayer(rng, [...SUNES, ...PLL_ALGS], 5),
            z2Solved(),
          )
        : fromAlg(n, randomLastLayer(rng, PLL_ALGS, 4), z2Solved());
    case "2look-pll":
    case "coll":
      // 코너 블럭만 보는 상황: 위 층 엣지 블럭 자리를 섞어 둔다(방향은 그대로)
      return set.set === "coll" || c.group === "corners"
        ? fromAlg(n, randomLastLayer(rng, EDGE_CYCLES, 3, true), z2Solved())
        : z2Solved();
    case "ortega-oll":
      return fromAlg(
        n,
        `${randomLastLayer(rng, PLL_222, 2)} x2 ${randomLastLayer(rng, PLL_222, 2)} x2`,
        z2Solved(),
      );
    default:
      return heldSet(set) ? z2Solved() : solvedCube(n);
  }
}

export interface TrainCase {
  n: number;
  state: PuzzleState;
  mask: StickerMask | null;
  goal: GoalName;
  /** 대표 공식 앞에 둘 윗면 돌리기(없으면 "") */
  preAuf: string;
  /** 모범 답: 윗면 돌리기 + 대표 공식(끝의 윗면 돌리기는 채점에서 봐준다) */
  answer: string;
}

/**
 * 훈련 상황 하나를 만든다(docs/47 2-3).
 * - 가리기: 맞춘 큐브 + 상황 + 묶음의 마스크
 * - 보통: 상황 밖 조각도 맞출 수 있는 범위에서 무작위 + 상황, 가리지 않음
 * 마지막 층 묶음은 공식 앞뒤에 무작위 윗면 돌리기(AUF)를 붙인다.
 */
export function makeTrainCase(
  set: AlgSetInfo,
  c: AlgCase,
  mode: TrainMode,
  seed: Seed,
): TrainCase {
  const n = set.size;
  const rng = createRngFromSeed(seed);
  const base =
    mode === "normal"
      ? normalBase(set, c, rng)
      : heldSet(set)
        ? held(n, solvedCube(n), "z2")
        : solvedCube(n);
  const alg = c.algs[0] as string;
  const auf = aufSet(set);
  const after = auf ? nextInt(rng, 4) : 0;
  const before = auf ? nextInt(rng, 4) : 0;
  // 상황 만들기 수와 큐브 돌리기 상쇄는 공식 모음 그림·공식 연습과 같다(docs/47 16-85)
  const setup = [
    ...parseMoves(n, uTurn(before)),
    ...caseSetupMoves(n, c),
    ...parseMoves(n, uTurn(after)),
  ];
  const state = applyMoves(n, base, setup);
  const goal = goalForCase(set, c);
  // 대표 공식이 상황 만드는 공식(setup)의 거꾸로가 아니면(강의 고른 공식으로 옮긴 OLL·PLL) 쥐는 윗면 돌리기가 더 붙는다.
  // 뒤에 붙인 윗면 돌리기를 되돌리는 것부터 네 가지를 차례로 보고 대표 공식이 목표를 이루는 첫 것을 쓴다
  const undo = (4 - after) % 4;
  const tries = auf ? [0, 1, 2, 3].map((k) => uTurn((undo + k) % 4)) : [""];
  const preAuf =
    tries.find((pre) =>
      goalMet(
        n,
        applyMoves(n, state, parseMoves(n, `${pre} ${alg}`.trim())),
        goal,
      ),
    ) ?? uTurn(undo);
  return {
    n,
    state,
    mask: mode === "mask" ? maskFor(n, set.mask) : null,
    goal,
    preAuf,
    answer: `${preAuf} ${alg}`.trim(),
  };
}

/** 공식 글 → 수(엔진 표기). 화면의 한 수씩 보기가 쓴다 */
export function movesOf(n: number, alg: string): CubeMove[] {
  return parseMoves(n, alg);
}

export function formatAlg(n: number, moves: readonly CubeMove[]): string {
  return formatMoves(n, moves);
}
