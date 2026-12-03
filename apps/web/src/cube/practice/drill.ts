// 상황 반복 연습(docs/47 16-52). Rust 코어 `native/cube-core/src/drill.rs`를 그대로 옮긴 것이고, 같은 씨앗이면 같은 상황·
// 같은 시작 모양을 낸다(공통 시험 자료 `fixtures/drill.json`이 견준다). 사이트 Cubie 미니 화면이 쓴다.
//
// 공식 연습 단계의 상황 하나(또는 그 단계 상황을 섞어서)를 섞기 키마다 새로 만들고, 사용자는 공식 강요 없이 자유롭게
// 돌린다. 상황의 통과 모양(`drillGoalMet`: `goalMet`과 같되 마지막 층 「ll」은 남은 차이가 쥐기 기준 윗면 돌리기 하나이거나
// 없을 때만, docs/47 16-55)에 닿으면 통과로 알리고 걸린 시간·수를 낸다. 맞추기 기록·티어에는 넣지 않는다.
//
// 상황 만들기: 쥐기 → 단계가 보지 않는 곳을 흐트러뜨리는 수(채우기) → 상황 만들기(setup, 없으면 흔한 공식의 거꾸로)
// → 윗면 돌리기(쥐기가 z2인 단계, 무작위). 채우기 수는 맞춘 큐브(쥔 방향)에서 그 단계가 보는 것을 그대로 두는 공식만 쓴다.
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
import { drillGoalMet, maskFor } from "../learn/judge";
import { algTokens } from "../learn/notation";
import { choicesOf } from "./pick-alg";
import { alignPrefix } from "./problem";
import { cubieStageById } from "./size-stages";
import { type AnyStage, type DrillCase, stageSize } from "./types";

const AUFS = ["", "U", "U2", "U'"] as const;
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

/** 상황을 만들 때 윗면을 무작위로 돌려 두나(쥐기가 z2라 위가 마지막 층인 단계) */
export const randomAuf = (stage: AnyStage): boolean => stage.hold === "z2";

/** 쥔 방향의 윗면 색(맞춘 큐브에 쥐기를 둔 모양의 윗면 칸, 코어 `hold_top_color`). 통과 판정이 남은 윗면 돌리기를 이 색으로 가린다 */
export function holdTopColor(stage: AnyStage): number {
  const n = stageSize(stage);
  const s = applyMoves(n, solvedCube(n), parse(n, stage.hold));
  return faceColors(n, s)[0] as number;
}

const parse = (n: number, alg: string): CubeMove[] =>
  alg.trim() ? parseMoves(n, alg) : [];

/** 상황의 시작 모양(채우기 공식 차례·윗면 돌리기를 정해서) */
export function drillStartWith(
  stage: AnyStage,
  c: DrillCase,
  fill: readonly string[],
  turn: string,
): PuzzleState {
  const n = stageSize(stage);
  const moves = parse(n, stage.hold);
  for (const f of fill) moves.push(...parse(n, f));
  if (c.setup) moves.push(...parse(n, c.setup));
  else moves.push(...invertMoves(parse(n, c.algs[0] as string)));
  moves.push(...parse(n, turn));
  return applyMoves(n, solvedCube(n), moves);
}

/** 씨앗으로 상황 하나의 시작 모양을 만든다(같은 씨앗이면 같은 모양) */
export function drillStart(
  stage: AnyStage,
  c: DrillCase,
  rng: RngState,
): PuzzleState {
  const algs = fillAlgs(stage);
  const fill: string[] = [];
  if (algs.length > 0)
    for (let i = 0; i < FILL_STEPS; i++)
      fill.push(algs[nextInt(rng, algs.length)] as string);
  const turn = randomAuf(stage) ? (AUFS[nextInt(rng, 4)] as string) : "";
  return drillStartWith(stage, c, fill, turn);
}

/**
 * 「연습할 상황 고르기」의 상황 그림 모양(docs/47 16-61, 코어 `picture_state`): 연습을 시작할 때와 같은 쥐기·상황
 * 만들기이고, 섞을 때마다 달라지는 채우기와 윗면 돌리기는 두지 않는다
 */
export const pictureState = (stage: AnyStage, c: DrillCase): PuzzleState =>
  drillStartWith(stage, c, [], "");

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
  /** 쥔 방향의 윗면 색(통과 판정의 남은 윗면 돌리기) */
  private readonly topColor: number;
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
  ): DrillSession | null {
    const stage = cubieStageById(stageId);
    if (!stage || stage.cases.length === 0) return null;
    if (caseId && !stage.cases.some((c) => c.id === caseId)) return null;
    return new DrillSession(stage, caseId || null, seed);
  }

  private constructor(stage: AnyStage, pick: string | null, seed: number) {
    this.stage = stage;
    this.n = stageSize(stage);
    this.topColor = holdTopColor(stage);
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
    this.start = drillStart(this.stage, this.case, this.rng);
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
      !drillGoalMet(
        this.n,
        this.state,
        this.stage.goal(this.case),
        this.topColor,
      )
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
      const pre = alignPrefix(this.stage, this.case, this.start, alg);
      if (pre === null) continue;
      const moves = [
        ...parse(this.n, pre),
        ...parse(this.n, algTokens(alg).join(" ")),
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
    const pre = alignPrefix(this.stage, this.case, this.start, alg);
    if (pre === null) return false;
    const tokens = joinAligned(pre, alg);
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
