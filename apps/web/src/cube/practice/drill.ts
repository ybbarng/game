// 상황 반복 연습(docs/47 16-52). Rust 코어 `native/cube-core/src/drill.rs`를 그대로 옮긴 것이고, 같은 씨앗이면 같은 상황·
// 같은 시작 모양을 낸다(공통 시험 자료 `fixtures/drill.json`이 견준다). 사이트 Cubie 미니 화면이 쓴다.
//
// 공식 연습 단계의 상황 하나(또는 그 단계 상황을 섞어서)를 섞기 키마다 새로 만들고, 사용자는 공식 강요 없이 자유롭게
// 돌린다. 상황의 통과 모양(`drillGoalMet`: `goalMet`과 같되 남은 윗면 돌리기를 봐주지 않는다, docs/47 16-84)에 닿으면
// 통과로 알리고 걸린 시간·수를 낸다. 맞추기 기록·티어에는 넣지 않는다.
//
// 상황 만들기: 쥐기 → 단계가 보지 않는 곳을 흐트러뜨리는 수(채우기) → 상황 만들기 수의 큐브 돌리기를 상쇄하는 돌리기 →
// 상황 만들기(setup, 없으면 흔한 공식의 거꾸로) → 위치만 바꾸는 층 돌리기(고르기 창 「시작 위치를 무작위로」를 켰을 때만,
// 무작위). 그래서 기준 모양은 쥔 방향 그대로 놓인 상황 그림 모양이다.
// 채우기 수는 맞춘 큐브(쥔 방향)에서 그 단계가 보는 것을 그대로 두는 공식만 쓴다.
//
// 시계를 갖지 않는다. 시각(ms)은 부르는 쪽이 넣는다.
import {
  applyMove,
  applyMoves,
  type CubeMove,
  cubeTopology,
  faceColors,
  invertMove,
  invertMoves,
  isRotation,
  maskAtSlots,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { createRng, nextInt, type RngState } from "@game/mighty-engine";
import { type PuzzleState, statesEqual } from "@game/puzzle-core";

import { countMoves } from "../keys/formula";
import { drillGoalMet, goalMet, maskFor } from "../learn/judge";
import { algTokens } from "../learn/notation";
import { choicesOf } from "./pick-alg";
import { cubieStageById } from "./size-stages";
import { type AnyStage, type DrillCase, stageSize } from "./types";

/** 위치만 바꾸는 층 X를 돌리는 넷(X 자리에 U·D) */
const TURN_SUFFIXES = ["", "X", "X2", "X'"] as const;
/** 채우기 공식을 이만큼 이어 붙인다 */
const FILL_STEPS = 24;

// 채우기 공식(쥔 방향, 첫 두 층이 아래·마지막 층이 위). 모두 첫 두 층을 그대로 둔다
const SUNE = "R U R' U R U2 R'";
const ANTI_SUNE = "R U2 R' U' R U' R'";
const T_PERM = "R U R' U' R' F R2 U' R' U' R U R' F'";
const UA_PERM = "R U' R U R U R U' R' U' R2";
const EDGE_FLIP = "F R U R' U' F'";
const AA_PERM = "x R' U R' D2 R U' R' D2 R2 x'";
const AB_PERM = "x R2 D2 R U R' D2 R U' R x'";
/** 위 층 코너 둘을 반대로 비튼다(아래 두 층은 그대로) */
const TWIST_PAIR =
  "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'";
/** 둘째 층 엣지 넣기(첫 층은 그대로) */
const SECOND_IN = "U R U' R' U' F' U F";
/**
 * 코너 블럭과 센터 블럭만 보는 단계(코너 먼저 「코너 여덟」): 엣지 블럭만 옮기거나 뒤집는 공식(위·옆·아래 층 엣지 셋 돌리기,
 * 위 엣지 둘 뒤집기). 어느 쪽으로 쥐어도 코너·센터는 그대로다
 */
const CORNERS_CENTERS_FILL = [
  UA_PERM,
  `y ${UA_PERM} y'`,
  `x2 ${UA_PERM} x2`,
  `z ${UA_PERM} z'`,
  "M' U M' U M' U2 M U M U M U2",
];

/** 단계가 보지 않는 곳을 흐트러뜨리는 공식들(쥔 방향, 코어 `fill_algs`). 빈 목록이면 흐트러뜨리지 않는다 */
export function fillAlgs(stage: AnyStage): readonly string[] {
  const whiteUp = stage.hold === "";
  const n = stageSize(stage);
  if (n === 2) {
    if (stage.mask === "f2l-oll") return ["U", T_PERM];
    if (stage.mask === "oll") return ["U", "D", T_PERM, `x2 ${T_PERM} x2`];
    return [];
  }
  if (n !== 3) return [];
  switch (stage.mask) {
    case "first-layer":
      return whiteUp
        ? [
            "D",
            "x2 R U R' U R U2 R' x2",
            "x2 R U R' U' R' F R2 U' R' U' R U R' F' x2",
            "x2 F R U R' U' F' x2",
            "x2 U R U' R' U' F' U F x2",
          ]
        : ["U", SUNE, T_PERM, EDGE_FLIP, SECOND_IN];
    case "ll-twist":
      return whiteUp
        ? [
            "x2 x R' U R' D2 R U' R' D2 R2 x' x2",
            "x2 x R2 D2 R U R' D2 R U' R x' x2",
            "y x2 x R' U R' D2 R U' R' D2 R2 x' x2 y'",
          ]
        : [AA_PERM, AB_PERM, "y x R' U R' D2 R U' R' D2 R2 x' y'"];
    case "petrus-f2l":
      return ["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM];
    case "eo-edges":
      return stage.method === "roux"
        ? []
        : [AA_PERM, AB_PERM, "y x R' U R' D2 R U' R' D2 R2 x' y'", TWIST_PAIR];
    case "petrus-222":
      return ["R", "U", "F", "R'", "U'", "F'", "R2", "U2", "F2"];
    case "petrus-223":
      return ["R", "U", "R'", "U'", "R2", "U2"];
    case "cross":
      return whiteUp
        ? [
            "D",
            "R D R'",
            "R' D R",
            "L D L'",
            "L' D L",
            "F D F'",
            "F' D F",
            "B D B'",
            "B' D B",
          ]
        : [];
    case "f2l":
      return stage.method === "zz"
        ? ["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM]
        : ["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM, EDGE_FLIP];
    case "ll-cross":
      return ["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM];
    case "ll-edges":
      return [AA_PERM, AB_PERM, TWIST_PAIR];
    case "oll":
      return ["U", T_PERM, UA_PERM];
    case "coll":
      // ZZ(COLL·EPLL) COLL(코너 블럭만 봄): 위 층 엣지 블럭 자리만 섞는 3-사이클 둘(코너 블럭은 그대로라 윗면 돌리기 없이
      // 같은 상황, 둘을 섞어 짝 맞는 엣지 자리 열두 가지가 모두 나온다)
      return [UA_PERM, `y ${UA_PERM} y'`];
    case "corners-centers":
      return CORNERS_CENTERS_FILL;
    default:
      return [];
  }
}

const parse = (n: number, alg: string): CubeMove[] =>
  alg.trim() ? parseMoves(n, alg) : [];

/**
 * 상황 만들기 수: 자료의 setup이 있으면 그것(경우 표 그림을 만드는 수), 없으면 대표 공식의 거꾸로(공식 모음 그림과 같은
 * 모양)다. 대표 공식 맨 앞의 윗면 돌리기도 그대로 거꾸로 한다. 빼면 같은 상황의 다른 공식들이 앞에 윗면 돌리기를 더 쳐야
 * 하고, 처음 맞추기 둘째 층 「U R U' R' U' F' U F」처럼 맨 앞 U가 공식의 일부인 상황은 조각이 이름과 다른 자리에 놓인다
 * (docs/47 16-84)
 */
export function caseSetup(stage: AnyStage, c: DrillCase): CubeMove[] {
  const n = stageSize(stage);
  if (c.setup) return parse(n, c.setup);
  return invertMoves(parse(n, c.algs[0] as string));
}

/** 큐브 전체 방향 24가지(윗면에 올 면 여섯 × 세로축 넷)를 큐브 돌리기 글로 */
const ORIENTATIONS: readonly string[] = [
  "",
  "x",
  "x2",
  "x'",
  "z",
  "z'",
].flatMap((a) => ["", "y", "y2", "y'"].map((b) => `${a} ${b}`.trim()));

/**
 * 상황 만들기 수 안의 큐브 돌리기(x·y·z)를 상쇄하는 돌리기(docs/47 16-84). 시작 모양 = 쥐기 → 채우기 → 이 돌리기 → 상황
 * 만들기라, 상황 만들기가 큐브를 통째로 돌려도 시작 모양은 쥔 방향 그대로 놓인다. 공식에 큐브 돌리기가 있으면(마주 봄
 * 「… U' y' …」) 공식을 다 친 뒤의 큐브는 그만큼 돌아간 채 맞는다(통과 판정은 센터 색 기준이라 상관없다). 드러난 큐브
 * 돌리기만 상쇄한다: 가운데 줄(M·E)·넓게 돌리기가 가운데 칸을 블럭과 따로 옮기는 상황(루·코너 먼저 11)은 블럭 기준으로
 * 두어 가운데 칸이 쥔 방향과 다르다(가운데 칸에 맞춰 돌리면 루 블록·맞춘 코너 블럭이 제자리를 떠난다)
 */
export function setupTurnBack(n: number, setup: readonly CubeMove[]): string {
  const rots = setup.filter((m) => isRotation(n, m));
  if (rots.length === 0) return "";
  const solved = solvedCube(n);
  for (const g of ORIENTATIONS)
    if (statesEqual(applyMoves(n, solved, [...parse(n, g), ...rots]), solved))
      return g;
  throw new Error("큐브 돌리기를 상쇄할 방향이 없다");
}

/** 상황의 시작 모양(채우기 공식 차례·윗면 돌리기를 정해서) */
export function drillStartWith(
  stage: AnyStage,
  c: DrillCase,
  fill: readonly string[],
  turn: string,
): PuzzleState {
  const n = stageSize(stage);
  const setup = caseSetup(stage, c);
  const moves = parse(n, stage.hold);
  for (const f of fill) moves.push(...parse(n, f));
  moves.push(...parse(n, setupTurnBack(n, setup)), ...setup);
  moves.push(...parse(n, turn));
  return applyMoves(n, solvedCube(n), moves);
}

/**
 * 씨앗으로 상황 하나의 시작 모양을 만든다(같은 씨앗이면 같은 모양). `randomPlace`(고르기 창의 「시작 위치를 무작위로」)면
 * 위치만 바꾸는 층(`freeFace`)을 0~3번 무작위로 돌린다. 꺼져 있거나 그런 층이 없으면 난수를 뽑지 않는다
 */
export function drillStart(
  stage: AnyStage,
  c: DrillCase,
  rng: RngState,
  randomPlace = false,
): PuzzleState {
  const algs = fillAlgs(stage);
  const fill: string[] = [];
  if (algs.length > 0)
    for (let i = 0; i < FILL_STEPS; i++)
      fill.push(algs[nextInt(rng, algs.length)] as string);
  const face = randomPlace ? freeFace(stage) : "";
  const turn = face
    ? (TURN_SUFFIXES[nextInt(rng, 4)] as string).replace("X", face)
    : "";
  return drillStartWith(stage, c, fill, turn);
}

/**
 * 「연습할 상황 고르기」의 상황 그림 모양(docs/47 16-61, 코어 `picture_state`): 연습을 시작할 때와 같은 쥐기·상황
 * 만들기이고, 섞을 때마다 달라지는 채우기와 윗면 돌리기는 두지 않는다
 */
export const pictureState = (stage: AnyStage, c: DrillCase): PuzzleState =>
  drillStartWith(stage, c, [], "");

const freeFaces = new Map<string, FreeFace>();

/** 상황을 바꾸지 않고 위치만 바꾸는 층(쥔 방향의 윗면 U·아랫면 D), 없으면 "" */
export type FreeFace = "U" | "D" | "";

/**
 * 시작 위치를 무작위로 바꿀 때 돌리는 층(docs/47 16-84, 코어 자료 `free_face`). 쥔 방향 맞춘 큐브에서 그 층을 한 번
 * 돌려도 그 단계 모든 상황의 통과 목표(강 판정 `goalMet`)가 그대로인 층이다. 그 단계가 맞추는 조각도, 이미 맞춘 조각도
 * 그 층 돌리기로 흐트러지지 않는다는 뜻이라 상황은 그대로 두고 놓인 위치만 바뀐다(F2L·OLL·PLL은 윗면, 흰 면 위로 쥔
 * 십자·첫 층 코너는 아랫면). 쥐기 z2면 윗면을 먼저, 흰 면 위로 쥐면 아랫면을 먼저 본다. 둘 다 아니면 ""(위치를 바꾸지
 * 않는다)
 */
export function freeFace(stage: AnyStage): FreeFace {
  const hit = freeFaces.get(stage.id);
  if (hit !== undefined) return hit;
  const n = stageSize(stage);
  const held = applyMoves(n, solvedCube(n), parse(n, stage.hold));
  const order: FreeFace[] = stage.hold === "z2" ? ["U", "D"] : ["D", "U"];
  const face =
    stage.cases.length === 0
      ? ""
      : (order.find((f) => {
          const turned = applyMoves(n, held, parse(n, f));
          // 큐브를 다 맞추는 단계(마지막 층 끝 걸음)는 「윗면 돌리기 하나 남음」까지 본다
          return stage.cases.every((c) => {
            const g = stage.goal(c);
            return goalMet(n, turned, g === "solved" ? "ll" : g);
          });
        }) ?? "");
  freeFaces.set(stage.id, face);
  return face;
}

/** 상황 그림의 칸 색(스티커 자리마다 0~5, 단계의 가리기로 가린 칸은 null, 코어 `picture_colors`) */
export function pictureColors(
  stage: AnyStage,
  c: DrillCase,
): (number | null)[] {
  return maskedColors(stage, pictureState(stage, c));
}

function maskedColors(stage: AnyStage, s: PuzzleState): (number | null)[] {
  const n = stageSize(stage);
  const mask = maskFor(n, stage.mask);
  const shown = mask ? maskAtSlots(s, mask) : null;
  return Array.from(faceColors(n, s), (c, i) =>
    shown && shown[i] !== "visible" ? null : c,
  );
}

/**
 * 상황 그림을 윗면 평면도로 그리나(아니면 비스듬한 입체 그림, 코어 `picture_is_top`). 그 단계 모든 상황에서 그림에 보이는
 * 칸 가운데 쥔 방향의 맞춘 큐브(세로축으로 돌린 넷 가운데 하나)와 다른 칸이 모두 위 층에 있으면 평면도다
 */
export function pictureIsTop(stage: AnyStage): boolean {
  const n = stageSize(stage);
  const held = applyMoves(n, solvedCube(n), parse(n, stage.hold));
  const turned = ["", "y", "y2", "y'"].map((y) =>
    maskedColors(stage, applyMoves(n, held, parse(n, y))),
  );
  const topo = cubeTopology(n);
  const isTop = (i: number) => {
    const piece = topo.stickers[i]?.piece ?? -1;
    // 사이트 조각 좌표는 0.5 단위(코어는 두 배 정수)
    return topo.pieces[piece]?.position[1] === (n - 1) / 2;
  };
  return (
    stage.cases.length > 0 &&
    stage.cases.every((c) => {
      const pic = pictureColors(stage, c);
      return turned.some((h) => pic.every((a, i) => a === h[i] || isTop(i)));
    })
  );
}

/** 낱말 하나 → 면·돌리기 이름과 시계 방향 쿼터 수(「U」 1, 「U2」·「U2'」 2, 「U'」 3) */
function turnOf(token: string): [string, number] {
  if (token.endsWith("2'")) return [token.slice(0, -2), 2];
  if (token.endsWith("2")) return [token.slice(0, -1), 2];
  if (token.endsWith("'")) return [token.slice(0, -1), 3];
  return [token, 1];
}

/**
 * 앞 돌리기(`pre`, U·y)와 공식(`alg`)을 잇는다(코어 `join_aligned`). 이음매에서 같은 면 수가 이어지면 하나로 합친다
 * (U2 + U → U', U + U' → 없앰, y + y' → 없앰). 서로 지워지면 그 앞 낱말과 공식의 다음 낱말을 다시 견준다. 합쳐지는 것은
 * 앞 돌리기 낱말과 공식 낱말 사이뿐이다(공식 안의 낱말끼리는 합치지 않는다)
 */
export function joinAligned(pre: string, alg: string): string[] {
  const out = algTokens(pre);
  const rest = algTokens(alg);
  let i = 0;
  while (i < rest.length && out.length > 0) {
    const [fa, ka] = turnOf(out.at(-1) as string);
    const [fb, kb] = turnOf(rest[i] as string);
    if (fa !== fb) break;
    const k = (ka + kb) % 4;
    i += 1;
    if (k === 0) {
      out.pop();
      continue;
    }
    out[out.length - 1] = k === 1 ? fa : k === 2 ? `${fa}2` : `${fa}'`;
    break;
  }
  return [...out, ...rest.slice(i)];
}

/** 맞춤에 쓰는 층(위치만 바꾸는 층, 없으면 윗면) 돌리기 넷. 붙일 것 없는 것이 먼저 */
const layerTurns = (stage: AnyStage) => {
  const f = freeFace(stage) || "U";
  return ["", f, `${f}'`, `${f}2`];
};

/**
 * 이 시작 모양을 이 공식으로 정확히 통과 모양까지 풀려면 앞(큐브 세로축 돌리기 y와 층 돌리기)과 뒤(층 돌리기)에 무엇을
 * 붙여야 하나(코어 `drill_align`). 층은 위치만 바꾸는 층(`freeFace`, 없으면 윗면)이다. 연습 통과는 남은 층 돌리기를 봐주지
 * 않아(docs/47 16-84), 끝 돌리기가 자료 공식과 다른 고를 공식은 뒤에 층 돌리기를 붙인다. 뒤에 붙일 것 없는 맞춤이
 * 먼저다. 어느 것을 붙여도 안 풀리면 null
 */
export function drillAlign(
  stage: AnyStage,
  c: DrillCase,
  start: PuzzleState,
  alg: string,
): { pre: string; post: string } | null {
  const n = stageSize(stage);
  let body: CubeMove[];
  try {
    body = parseMoves(n, alg);
  } catch {
    return null;
  }
  if (body.length === 0) return null;
  const goal = stage.goal(c);
  const turns = layerTurns(stage);
  const pres = ["", "y", "y'", "y2"].flatMap((r) =>
    turns.map((u) => `${r} ${u}`.trim()),
  );
  for (const post of turns)
    for (const pre of pres) {
      const moves = [...parse(n, pre), ...body, ...parse(n, post)];
      if (drillGoalMet(n, applyMoves(n, start, moves), goal))
        return { pre, post };
    }
  return null;
}

/** 공식 낱말 뒤에 윗면 돌리기 `post`를 잇는다(끝 낱말과 같은 면이면 합친다, 코어 `join_post`) */
export function joinPost(tokens: readonly string[], post: string): string[] {
  if (!post) return [...tokens];
  const last = tokens.at(-1);
  if (last === undefined) return [post];
  const [fa, ka] = turnOf(last);
  const [fb, kb] = turnOf(post);
  if (fa !== fb) return [...tokens, post];
  const k = (ka + kb) % 4;
  const head = tokens.slice(0, -1);
  if (k === 0) return head;
  return [...head, k === 1 ? fa : k === 2 ? `${fa}2` : `${fa}'`];
}

/** 상황의 공식 목록(자료의 공식 다음에 고를 공식, 같은 것은 한 번) */
export function caseAlgs(c: DrillCase): string[] {
  const out: string[] = [];
  for (const a of [...c.algs, ...choicesOf(c)])
    if (!out.includes(a)) out.push(a);
  return out;
}

/** 돌리는 중 · 통과 모양에 닿음 · 맞추기 키로 맞춘 모양을 보임(통과로 치지 않는다) */
export type DrillPhase = "play" | "passed" | "shown";

/** 부르는 쪽에 알릴 일: 장면을 통째 다시 칠한다 · 통과(소리) */
export type DrillEvent = "repaint" | "passed";

export interface DrillResult {
  /** 첫 수부터 통과까지 */
  ms: number;
  /** 둔 수(큐브 돌리기 빼고, 되돌리기도 한 수) */
  moves: number;
}

interface Follow {
  index: number;
  tokens: string[];
  /** 시작 모양에서 앞 k수를 둔 모양(k = 0..=수 개수) */
  prefix: PuzzleState[];
}

/** 상황 반복 연습 진행기(코어 `DrillSession`) */
export class DrillSession {
  readonly stage: AnyStage;
  readonly n: number;
  /** 고른 상황 id(섞어서면 null) */
  readonly pick: string | null;
  case: DrillCase;
  start: PuzzleState;
  state: PuzzleState;
  phase: DrillPhase = "play";
  result: DrillResult | null = null;
  /** 통과한 횟수(이번 연습) */
  passes = 0;
  /** 시작 위치를 무작위로(고르기 창 스위치, 기본 꺼짐). 바꾸면 다음 상황부터 따른다 */
  randomPlace: boolean;
  private readonly rng: RngState;
  private startedAt: number | null = null;
  private moves = 0;
  private history: CubeMove[] = [];
  private follow: Follow | null = null;
  private events: DrillEvent[] = [];

  /** 단계와 상황(빈 글이면 섞어서)으로 연다. 모르는 단계·상황이면 null */
  static open(
    stageId: string,
    caseId: string,
    seed: number,
    randomPlace = false,
  ): DrillSession | null {
    const stage = cubieStageById(stageId);
    if (!stage || stage.cases.length === 0) return null;
    if (caseId && !stage.cases.some((c) => c.id === caseId)) return null;
    return new DrillSession(stage, caseId || null, seed, randomPlace);
  }

  private constructor(
    stage: AnyStage,
    pick: string | null,
    seed: number,
    randomPlace: boolean,
  ) {
    this.stage = stage;
    this.n = stageSize(stage);
    this.randomPlace = randomPlace;
    this.pick = pick;
    this.case = stage.cases[0] as DrillCase;
    this.start = solvedCube(this.n);
    this.state = this.start;
    this.rng = createRng(seed);
    this.next();
  }

  takeEvents(): DrillEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** 다음 상황(섞기 키). 섞어서면 앞 상황과 다른 상황(상황이 하나뿐이면 같은 상황) */
  next(): void {
    const cases = this.stage.cases;
    if (this.pick !== null) {
      this.case = cases.find((c) => c.id === this.pick) as DrillCase;
    } else {
      const prev = this.case.id;
      const pool =
        cases.length > 1 && this.passes + this.moves > 0
          ? cases.filter((c) => c.id !== prev)
          : cases;
      this.case = pool[nextInt(this.rng, pool.length)] as DrillCase;
    }
    this.start = drillStart(this.stage, this.case, this.rng, this.randomPlace);
    this.state = this.start;
    this.phase = "play";
    this.result = null;
    this.startedAt = null;
    this.moves = 0;
    this.history = [];
    // 섞어서 연습하면 상황마다 공식이 달라 고른 공식을 놓는다. 상황 하나면 같은 공식을 새 모양에 맞춰 다시 단다
    const keep = this.pick !== null && this.follow ? this.follow.index : null;
    this.follow = null;
    if (keep !== null) this.setFollow(keep);
    this.events.push("repaint");
  }

  /** 수 하나(시각 `now`). 상태를 고치고 통과를 본다 */
  input(m: CubeMove, now: number): void {
    this.state = applyMove(this.n, this.state, m);
    this.history.push(m);
    if (!isRotation(this.n, m)) {
      if (this.startedAt === null) this.startedAt = now;
      this.moves += 1;
    }
    this.check(now);
  }

  private check(now: number): void {
    if (
      this.phase !== "play" ||
      !drillGoalMet(this.n, this.state, this.stage.goal(this.case))
    )
      return;
    this.phase = "passed";
    this.passes += 1;
    this.result = {
      ms: Math.max(0, now - (this.startedAt ?? now)),
      moves: this.moves,
    };
    this.events.push("passed");
  }

  /** 마지막 수를 되돌린다(장면에 넣을 수를 돌려준다) */
  undo(now: number): CubeMove | null {
    const last = this.history.pop();
    if (!last) return null;
    const back = invertMove(last);
    this.state = applyMove(this.n, this.state, back);
    if (!isRotation(this.n, back)) this.moves += 1;
    this.check(now);
    return back;
  }

  /** 맞추기 키: 그 상황을 맞춘 모양으로 바로 둔다(흔한 공식, 안 되면 다른 공식으로). 통과로 치지 않는다 */
  showSolved(): boolean {
    for (const alg of caseAlgs(this.case)) {
      const fit = drillAlign(this.stage, this.case, this.start, alg);
      if (fit === null) continue;
      const moves = [
        ...parse(this.n, fit.pre),
        ...parse(this.n, algTokens(alg).join(" ")),
        ...parse(this.n, fit.post),
      ];
      this.state = applyMoves(this.n, this.start, moves);
      this.history = [];
      if (this.phase === "play") this.phase = "shown";
      this.events.push("repaint");
      return true;
    }
    return false;
  }

  /** 지금 상황의 공식 목록: 공식과 수 개수 */
  algs(): { alg: string; moves: number }[] {
    return caseAlgs(this.case).map((alg) => ({
      alg,
      moves: countMoves(algTokens(alg)),
    }));
  }

  /** 따라 칠 공식을 고른다(null이면 끈다). 지금 모양에 맞출 수 없는 공식이면 false */
  setFollow(index: number | null): boolean {
    if (index === null) {
      this.follow = null;
      return true;
    }
    const alg = caseAlgs(this.case)[index];
    if (alg === undefined) return false;
    const fit = drillAlign(this.stage, this.case, this.start, alg);
    if (fit === null) return false;
    const tokens = joinPost(joinAligned(fit.pre, alg), fit.post);
    const prefix = [this.start];
    for (const t of tokens)
      prefix.push(
        applyMoves(this.n, prefix.at(-1) as PuzzleState, parse(this.n, t)),
      );
    this.follow = { index, tokens, prefix };
    return true;
  }

  /** 고른 공식 차례(없으면 null) */
  get followIndex(): number | null {
    return this.follow?.index ?? null;
  }

  /** 따라 치는 공식의 낱말(앞 돌리기 포함) */
  get followTokens(): readonly string[] {
    return this.follow?.tokens ?? [];
  }

  /**
   * 친 수: 지금 모양과 같은 가장 긴 앞부분의 수 개수(`at`)와 지금 모양이 그 앞부분 모양과 같은가(`onTrack`).
   * 벗어났으면 지금까지 둔 수가 앞부분과 겹치는 데까지를 친 수로 본다. 공식이 없으면 null
   */
  followProgress(): { at: number; onTrack: boolean } | null {
    const f = this.follow;
    if (!f) return null;
    for (let k = f.prefix.length - 1; k >= 0; k--)
      if (statesEqual(f.prefix[k] as PuzzleState, this.state))
        return { at: k, onTrack: true };
    let st = this.start;
    let at = 0;
    for (const m of this.history) {
      st = applyMove(this.n, st, m);
      const j = f.prefix.findIndex((s) => statesEqual(s, st));
      if (j > at) at = j;
    }
    return { at, onTrack: false };
  }

  /** 수 개수 표시용(큐브 돌리기 빼고) */
  get moveCount(): number {
    return this.moves;
  }
}
