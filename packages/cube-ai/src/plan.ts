import {
  applyMove,
  applyMoves,
  type CubeMove,
  formatMove,
  invertMove,
  isRotation,
  isSolved,
  parseMoves,
  shapeMatcher,
  solvedCube,
} from "@game/cube-engine";
import { ReductionStuckError } from "@game/cube-reduction";
import type { PuzzleState } from "@game/puzzle-core";
import { type SolveMethod, solveHuman } from "./methods";
import {
  BOT_TARGET_MS,
  type BotLevel,
  type BotSkill,
  fitLevel,
  type LegacyBotLevel,
  levelMethod,
  type OldPlanVersion,
  readBotSkill,
} from "./skill";
import type { HumanSolve, SolveStage, StageName } from "./solve";

/**
 * 속도 흉내(docs/46 6절, docs/47 10-1): 해법 수에 "언제 두나"를 붙인다.
 * 단계마다 생각 멈춤(다음 단계 모양 알아보기) 뒤 그 단계 빠르기로 두고, 수마다 작은 흔들림을 준다.
 * 공식을 외워 두는 단계(OLL·PLL 등)는 찾으며 두는 단계(십자·F2L·층별·축소)보다 빠르다.
 * 한 단계 안에서도 공식을 되풀이하면 공식 묶음 사이에 짧게 살핀다(`HumanSolve.looks`).
 * 낮은 단계는 가끔 헛수(반대로 돌림)를 두었다가 알아차리고 되돌린다. 판마다 컨디션도 조금 다르다.
 * 흔들림·헛수는 씨앗에서 나오므로 같은 씨앗이면 시각까지 같다(복기·시험·다른 기기에서 다시 계산).
 */

export interface BotSpeed {
  /** 공식을 외워 두는 단계(OLL·PLL·노란 면 등)의 초당 수(TPS) */
  tps: number;
  /** 찾으며 두는 단계(십자·F2L·층별·가운데·모서리 짝)의 초당 수 */
  searchTps: number;
  /** 단계 사이 생각 멈춤(ms) */
  pauseMs: number;
  /** 단계 안 공식 묶음 사이 살피는 멈춤(ms) */
  lookMs: number;
  /** 수 사이 시간의 흔들림 폭(0.3 = ±30%) */
  jitter: number;
  /** 면 돌리기 하나마다 헛수를 둘 확률 */
  slip: number;
  /** 헛수를 알아차리는 멈춤(ms) */
  slipMs: number;
  /** 판마다 컨디션 흔들림(0.1 = 모든 시간 ±10%) */
  form: number;
}

/**
 * 단계별 빠르기 모양(시간 배율 1). 크기·단계마다 `BASE_MEAN_MS`로 나눠 목표 시간에 맞춘다(`botSpeed`).
 * 사람 손 빠르기의 비율: 공식 단계가 찾는 단계보다 1.5~2배 빠르고, 높은 단계일수록 멈춤이 짧고 헛수가 드물다
 */
export const LEVEL_SHAPES: Readonly<Record<BotLevel, BotSpeed>> = {
  novice: {
    tps: 2,
    searchTps: 1.2,
    pauseMs: 3000,
    lookMs: 1200,
    jitter: 0.35,
    slip: 0.04,
    slipMs: 1500,
    form: 0.12,
  },
  casual: {
    tps: 3,
    searchTps: 2,
    pauseMs: 1500,
    lookMs: 700,
    jitter: 0.3,
    slip: 0.02,
    slipMs: 900,
    form: 0.1,
  },
  club: {
    tps: 4.5,
    searchTps: 2.8,
    pauseMs: 1000,
    lookMs: 400,
    jitter: 0.3,
    slip: 0.01,
    slipMs: 600,
    form: 0.08,
  },
  fast: {
    tps: 7,
    searchTps: 4,
    pauseMs: 500,
    lookMs: 200,
    jitter: 0.25,
    slip: 0.003,
    slipMs: 400,
    form: 0.07,
  },
  pro: {
    tps: 10,
    searchTps: 7,
    pauseMs: 250,
    lookMs: 80,
    jitter: 0.2,
    slip: 0,
    slipMs: 300,
    form: 0.06,
  },
};

/**
 * 시간 배율 1(`LEVEL_SHAPES` 그대로)로 둔 계획의 평균 길이(ms). bench(`balance.strength.ts`)가 잰 값이다.
 * 목표 / 이 값 = 그 크기·단계의 시간 배율. 해법이나 모양을 바꾸면 bench를 다시 돌려 고치고 `BOT_PLAN_VERSION`을 올린다
 */
export const BASE_MEAN_MS: Readonly<Record<number, Record<BotLevel, number>>> =
  {
    // 2026-11-05 bench: 섞기 2×2 400 · 3×3 300 · 4×4 100 · 5×5 60개
    2: {
      novice: 79_180,
      casual: 44_990,
      club: 26_900,
      fast: 5_440,
      pro: 3_300,
    },
    3: {
      novice: 157_940,
      casual: 60_160,
      club: 30_600,
      fast: 14_630,
      pro: 8_500,
    },
    4: {
      novice: 251_680,
      casual: 112_130,
      // 2026-11-17 bench(섞기 100개, 씨앗 1000부터): 야우(docs/47 10-4). 축소법 때는 65_820(`BASE_MEAN_MS_V3`)
      club: 117_800,
      // 2026-11-17 bench(섞기 100개, 씨앗 1000부터): 야우 + 짧은 엣지 짝(docs/47 10-5). 축소법 때는 37_490·21_360(`BASE_MEAN_MS_V4`)
      fast: 55_540,
      pro: 30_690,
    },
    5: {
      novice: 339_830,
      casual: 163_070,
      club: 100_800,
      fast: 61_970,
      pro: 35_020,
    },
  };

/** 공식을 외워 두는 단계(이 밖은 찾으며 두는 단계) */
const ALG_STAGES: ReadonlySet<StageName> = new Set<StageName>([
  "eo",
  "co",
  "cp",
  "ep",
  "oll",
  "pll",
  "ll-edges",
  "ll-corner-place",
  "ll-corner-twist",
  "oll-parity",
  "pll-parity",
  "solve",
  "three",
  "shape",
  "center-orient",
]);

/** 가운데·모서리 짝 단계는 흩어진 조각을 찾느라 단계 앞 멈춤이 더 길다(배수) */
export const STAGE_PAUSE_FACTOR: Readonly<Partial<Record<StageName, number>>> =
  {
    "centers-ud": 2,
    "centers-rest": 2,
    edges: 2,
    "last-edges": 1.5,
    // 4×4 야우: 첫 두 센터는 축소법 센터처럼, 십자 엣지는 날개 둘을 찾아 함께 넣는다
    "yau-centers": 2,
    "yau-cross3": 1.5,
    "yau-last-cross": 1.5,
    // 모양 공식: 목표 그림을 보고 어느 공식인지 떠올린다
    shape: 2,
    // 그림 큐브 센터 방향: 센터 여섯이 얼마나 돌았는지 둘러보고 공식을 떠올린다
    "center-orient": 2,
  };

/**
 * 계획 표 3(2026-11-09~11-17)에서 지금 표와 다른 배율 1 평균: 4×4 중수·고수·초고수가 축소법이던 때(2026-11-05 bench).
 * 버전 3 글의 컴퓨터를 옛 계획 그대로 다시 계산한다. 바꾸지 않는다
 */
export const BASE_MEAN_MS_V3: Readonly<
  Record<number, Partial<Record<BotLevel, number>>>
> = {
  4: { club: 65_820, fast: 37_490, pro: 21_360 },
};

/**
 * 계획 표 4(2026-11-17)에서 지금 표와 다른 배율 1 평균: 4×4 고수·초고수가 축소법이던 때(2026-11-05 bench).
 * 버전 4 글의 컴퓨터를 옛 계획 그대로 다시 계산한다. 바꾸지 않는다
 */
export const BASE_MEAN_MS_V4: Readonly<
  Record<number, Partial<Record<BotLevel, number>>>
> = {
  4: { fast: 37_490, pro: 21_360 },
};

/** 그 표의 배율 1 평균 */
export function baseMeanMs(
  level: BotLevel,
  size: number,
  version?: OldPlanVersion,
): number | undefined {
  const old =
    version === 3
      ? BASE_MEAN_MS_V3
      : version === 4
        ? BASE_MEAN_MS_V4
        : undefined;
  return old?.[size]?.[level] ?? BASE_MEAN_MS[size]?.[level];
}

/** 단계·크기의 시간 배율(목표 / 배율 1 평균) */
export function levelScale(
  level: BotLevel,
  size: number,
  version?: OldPlanVersion,
): number {
  const target = BOT_TARGET_MS[size]?.[level];
  const base = baseMeanMs(level, size, version);
  if (target === undefined || base === undefined)
    throw new RangeError(`${size}×${size} 컴퓨터는 아직 없다`);
  return target / base;
}

/** 단계·크기에 맞춘 빠르기(시간 배율을 곱한 것) */
export function botSpeed(
  level: BotLevel,
  size: number,
  scale?: number,
): BotSpeed {
  const k = scale ?? levelScale(level, size);
  const s = LEVEL_SHAPES[level];
  return {
    ...s,
    tps: s.tps / k,
    searchTps: s.searchTps / k,
    pauseMs: s.pauseMs * k,
    lookMs: s.lookMs * k,
    slipMs: s.slipMs * k,
  };
}

/** 컴퓨터 단계 → 쓰는 단계 모양과 시간 배율(「내 실력에 맞춤」은 목표에 가까운 단계를 목표에 맞게 늘이거나 줄인다) */
export function resolveSkill(
  skill: Exclude<BotSkill, { kind: "legacy" }>,
  size: number,
): { level: BotLevel; scale: number; method: SolveMethod } {
  const v = skill.version;
  if (skill.kind === "level")
    return {
      level: skill.level,
      scale: levelScale(skill.level, size, v),
      method: levelMethod(skill.level, size, v),
    };
  const fit = fitLevel(size, skill.targetMs);
  const base = baseMeanMs(fit.level, size, v);
  if (base === undefined)
    throw new RangeError(`${size}×${size} 컴퓨터는 아직 없다`);
  return {
    level: fit.level,
    scale: fit.targetMs / base,
    method: levelMethod(fit.level, size, v),
  };
}

/** 큐브 돌리기(x·y·z)는 면 돌리기보다 조금 빠르다 */
const ROTATION_FACTOR = 0.7;

export interface BotMove {
  move: string;
  /** 시작(살펴보기 포함)부터 이 수를 다 둔 시각(ms) */
  at: number;
  /** 헛수(반대로 돌린 수)나 그것을 되돌린 수. 해법의 수가 아니다 */
  slip?: true;
}

export interface BotPlan {
  moves: BotMove[];
  stages: SolveStage[];
  /** 마지막 수를 둔 시각(ms). 수가 없으면 살펴보기 시간 */
  finishAt: number;
  /** 고른 단계의 3×3 해법이 실패해 2단계 해법 해를 그 단계 빠르기로 대신 두었다 */
  fallback?: true;
}

export interface BotPlanOptions {
  /** 살펴보기 시간(ms). 첫 수는 이 뒤에 둔다. 기본 0 */
  inspectionMs?: number;
  /** 해법 고르기. 시험이 일부러 실패하는 해법을 넣는다. 기본 `solveHuman` */
  solve?: (method: SolveMethod, size: number, state: PuzzleState) => HumanSolve;
  /** bench만: 시간 배율을 정해 둔다(배율 1 평균을 잴 때) */
  scale?: number;
  /**
   * 모양 만들기(대결 docs/47 9-10): 목표 모양의 공식(맞춘 큐브에서 하면 그 모양). 섞인 큐브면 먼저 그 단계 해법으로 맞추고
   * 공식을 한다. 계획은 목표와 같은 모양(`shapeMatcher`, 통째로 돌린 방향·쥐는 법 무시)이 처음 되는 수에서 끝난다
   */
  shape?: string;
  /**
   * 그림 큐브(3×3, docs/55): 조각이 다 맞은 상태에서 센터 방향을 맞추는 공식(이미 맞으면 빈 글). 있으면 해법 끝에 「센터 방향」
   * 단계를 붙이고(`withCenterFix`), 계획은 센터 방향까지 맞은 수에서 끝난다. 3×3만, 모양 만들기와는 함께 쓰지 않는다
   */
  centerFix?: (piecesSolved: PuzzleState) => string;
}

/**
 * 해법 끝에 그림 큐브 「센터 방향」 단계(`center-orient`)를 붙인다. 해법의 수를 다 둔 상태에서 `fix`가 낸 공식을 잇는다.
 * 조각이 다 맞지 않아 `fix`가 던지면 그대로 던진다(`solveOrFallback`이 2단계 해법으로 대신한다)
 */
export function withCenterFix(
  solve: NonNullable<BotPlanOptions["solve"]>,
  fix: (piecesSolved: PuzzleState) => string,
): NonNullable<BotPlanOptions["solve"]> {
  return (method, size, state) => {
    const base = solve(method, size, state);
    const after = applyMoves(
      size,
      state,
      parseMoves(size, base.moves.join(" ")),
    );
    const alg = fix(after);
    const extra = alg ? alg.split(" ") : [];
    const start = base.moves.length;
    return {
      moves: [...base.moves, ...extra],
      stages: [
        ...base.stages,
        { name: "center-orient", start, end: start + extra.length },
      ],
      looks: base.looks,
    };
  };
}

/** 작은 결정적 난수(mulberry32), 0 이상 1 미만 */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isRotationMove = (m: string) => /^[xyz]/.test(m);

/**
 * 고른 해법이 실패하면(축소 뒤 3×3 사람 해법이 못 맞춤 등) 2단계 해법 해(`expert`)로 대신한다. 빠르기는 고른 단계
 * 그대로라 입문이 갑자기 빨라지지 않는다. 같은 상태면 늘 같은 대체라 다른 기기가 다시 계산해도 같은 계획이 나온다.
 * 대체 해도 실패하면 그 오류를 그대로 던진다(화면이 그 판을 기권시킨다).
 *
 * 4×4·5×5 축소법이 막힌 오류(`ReductionStuckError`)는 대신하지 않고 바로 던진다. 축소법은
 * 모든 단계가 함께 쓰고(big.ts `reduction`, 돌려 쥐기까지 다 해 본 뒤의 오류) 같은 상태면
 * 결과가 같아서, 다시 풀어도 똑같이 막힌다.
 */
/**
 * 기본 해법 고르기. 옛 표 글은 그 글을 만든 옛 화면 기기의 마지막 층 표로 푼다(`oldLlTable`): 버전 3~6·버전 없는 옛 값은
 * 계획 표 6까지의 표(계획 표 7에서 CFOP 공식을, 8에서 2단계 공식을 강의 공식으로 바꿈), 버전 7은 계획 표 7의 표.
 * 그래야 옛 기기와 같은 계획이 나온다
 */
function defaultSolve(
  llTable: "v6" | "v7" | undefined,
): NonNullable<BotPlanOptions["solve"]> {
  if (!llTable) return solveHuman;
  return (method, size, state) =>
    solveHuman(method, size, state, undefined, { llTable });
}

/** 옛 표 글이 쓰던 마지막 층 표(계획 표 8, 2026-12-02: 2단계 공식을 2단계 OLL·PLL 강의 공식으로 바꿈) */
function oldLlTable(read: BotSkill): "v6" | "v7" | undefined {
  if (read.kind === "legacy") return "v6";
  if (read.version === undefined) return undefined;
  return read.version === 7 ? "v7" : "v6";
}

function solveOrFallback(
  method: SolveMethod,
  size: number,
  state: PuzzleState,
  solve: NonNullable<BotPlanOptions["solve"]>,
): { solve: HumanSolve; fallback: boolean } {
  try {
    return { solve: solve(method, size, state), fallback: false };
  } catch (e) {
    if (method === "expert" || e instanceof RangeError) throw e;
    if (e instanceof ReductionStuckError) throw e;
    return { solve: solve("expert", size, state), fallback: true };
  }
}

/**
 * 해법을 처음으로 맞춰지는 수까지만 쓴 길이. 사람 해법은 끝에 서로 지우는 수(`U' U`)가 남아 다 두기 전에
 * 맞춰질 때가 있다(2×2 입문 150판 중 1판쯤). 대결은 맞춰지는 순간 그 사람의 수를 끝내므로(`isSolved`, 돌려
 * 쥔 방향은 따지지 않음) 계획도 거기서 끝내야 컴퓨터가 둔 수와 다른 기기가 다시 계산한 계획이 같다
 * (2026-11-04 #90 CI: 52수 계획이 50수째에 맞춰져 「컴퓨터 계획과 다름」)
 */
function solvedLength(
  size: number,
  start: PuzzleState,
  moves: readonly string[],
  done: (state: PuzzleState) => boolean = (s) => isSolved(size, s),
): number {
  let state = start;
  for (let i = 0; i < moves.length; i++) {
    for (const m of parseMoves(size, moves[i] as string))
      state = applyMove(size, state, m);
    if (done(state)) return i + 1;
  }
  return moves.length;
}

/** 헛수: 반대 방향(반 바퀴면 한 칸만) */
function slipOf(m: CubeMove): CubeMove {
  return m.turns === 2 ? { ...m, turns: 1 } : invertMove(m);
}

/**
 * 컴퓨터가 맞추는 계획: 수와 둘 시각, 단계 경계. 처음 맞춰지는 수에서 끝난다.
 * `skill`은 단계(글 `botSkillText`도 받는다). 모르는 글이면 RangeError
 */
export function botPlan(
  skill: BotSkill | string,
  size: number,
  startState: PuzzleState,
  seed: number,
  given: BotPlanOptions = {},
): BotPlan {
  const read = typeof skill === "string" ? readBotSkill(skill) : skill;
  if (!read) throw new RangeError(`모르는 컴퓨터 단계: ${String(skill)}`);
  const opts = {
    ...given,
    solve: given.solve ?? defaultSolve(oldLlTable(read)),
  };
  if (read.kind === "legacy") {
    if (opts.shape !== undefined)
      throw new RangeError("옛 단계는 모양 만들기를 모른다");
    return legacyPlan(read.level, size, startState, seed, opts);
  }
  const { level, scale, method } = resolveSkill(read, size);
  const centerFix = opts.centerFix;
  if (centerFix !== undefined) {
    if (opts.shape !== undefined)
      throw new RangeError("모양 만들기는 그림 큐브와 함께 쓰지 않는다");
    if (size !== 3) throw new RangeError("그림 큐브는 3×3만");
  }
  if (opts.shape !== undefined)
    return shapePlan(
      level,
      method,
      scale,
      size,
      startState,
      seed,
      opts.shape,
      opts,
    );
  const base = opts.solve ?? solveHuman;
  const { solve, fallback } = solveOrFallback(
    method,
    size,
    startState,
    centerFix ? withCenterFix(base, centerFix) : base,
  );
  const speed = botSpeed(level, size, opts.scale ?? scale);
  const done = centerFix
    ? (s: PuzzleState) => isSolved(size, s, { orientCenters: true })
    : (s: PuzzleState) => isSolved(size, s);
  return {
    ...timeSolve(solve, size, startState, seed, speed, opts.inspectionMs, done),
    ...(fallback ? { fallback: true as const } : {}),
  };
}

/**
 * 해법 수에 둘 시각을 붙인다(단계 앞 멈춤·공식 묶음 사이 살피기·헛수·컨디션). `done`이 처음 참이 되는 수에서 끝난다
 * (맞춤, 모양 만들기면 목표 모양). 헛수로 우연히 `done`이 되는 자리에서는 헛수를 두지 않는다
 */
function timeSolve(
  solve: HumanSolve,
  size: number,
  startState: PuzzleState,
  seed: number,
  speed: BotSpeed,
  inspectionMs: number | undefined,
  done: (state: PuzzleState) => boolean,
  /** 모양 공식 단계(`shape`)의 빠르기. 없으면 `speed` */
  shapeSpeed: BotSpeed = speed,
): Pick<BotPlan, "moves" | "stages" | "finishAt"> {
  const next = rng(seed);
  const form = 1 + speed.form * (2 * next() - 1);
  const wobble = (base: number) =>
    base * form * (1 + speed.jitter * (2 * next() - 1));
  const looks = new Set(solve.looks);
  const length = solvedLength(size, startState, solve.moves, done);
  let t = inspectionMs ?? 0;
  let state = startState;
  const moves: BotMove[] = [];
  const stages: SolveStage[] = [];
  /** 계획에 더한 헛수 수(단계 경계를 계획 차례로 옮긴다) */
  let extra = 0;
  for (const st of solve.stages) {
    if (st.start >= length && length < solve.moves.length) break;
    const end = Math.min(st.end, length);
    const startAt = st.start + extra;
    const sp = st.name === "shape" ? shapeSpeed : speed;
    if (end > st.start)
      t += wobble(sp.pauseMs * (STAGE_PAUSE_FACTOR[st.name] ?? 1));
    const step = 1000 / (ALG_STAGES.has(st.name) ? sp.tps : sp.searchTps);
    for (let i = st.start; i < end; i++) {
      const move = solve.moves[i] as string;
      if (i > st.start && looks.has(i)) t += wobble(sp.lookMs);
      const parsed = parseMoves(size, move);
      const one = parsed.length === 1 ? (parsed[0] as CubeMove) : null;
      if (
        sp.slip > 0 &&
        !isRotationMove(move) &&
        one &&
        !isRotation(size, one) &&
        next() < sp.slip
      ) {
        const wrong = slipOf(one);
        const after = applyMove(size, state, wrong);
        // 헛수로 우연히 맞춰지면 대결이 거기서 끝나 계획과 어긋난다: 그때는 헛수를 두지 않는다
        if (!done(after)) {
          t += wobble(step);
          moves.push({
            move: formatMove(size, wrong),
            at: Math.round(t),
            slip: true,
          });
          t += wobble(sp.slipMs);
          t += wobble(step);
          moves.push({
            move: formatMove(size, invertMove(wrong)),
            at: Math.round(t),
            slip: true,
          });
          extra += 2;
        }
      }
      t += wobble(step) * (isRotationMove(move) ? ROTATION_FACTOR : 1);
      moves.push({ move, at: Math.round(t) });
      for (const m of parsed) state = applyMove(size, state, m);
    }
    stages.push({ name: st.name, start: startAt, end: end + extra });
  }
  return {
    moves,
    stages,
    finishAt: moves.at(-1)?.at ?? inspectionMs ?? 0,
  };
}

/**
 * 모양 만들기 계획(docs/47 9-10): 사람처럼 섞인 큐브면 먼저 그 단계 해법으로 맞추고, 맞춘 큐브에서 목표 모양 공식을 한다
 * (공식 단계는 외워 두는 단계 빠르기, 앞에 공식을 떠올리는 멈춤). 맞춘 큐브를 어느 방향으로 쥐었든 같은 공식이면 같은 모양으로
 * 보므로(`shapeMatcher`) 맞춘 뒤 다시 쥐지 않는다
 */
function shapePlan(
  level: BotLevel,
  method: SolveMethod,
  scale: number,
  size: number,
  startState: PuzzleState,
  seed: number,
  alg: string,
  opts: BotPlanOptions,
): BotPlan {
  const algMoves = parseMoves(size, alg).map((m) => formatMove(size, m));
  if (algMoves.length === 0) throw new RangeError("모양 공식이 비었다");
  const target = applyMoves(size, solvedCube(size), parseMoves(size, alg));
  const matcher = shapeMatcher(size, target);
  let fallback = false;
  let first: HumanSolve = { moves: [], stages: [], looks: [] };
  if (!isSolved(size, startState)) {
    const made = solveOrFallback(
      method,
      size,
      startState,
      opts.solve ?? solveHuman,
    );
    fallback = made.fallback;
    const cut = solvedLength(size, startState, made.solve.moves);
    first = {
      moves: made.solve.moves.slice(0, cut),
      stages: made.solve.stages
        .filter((st) => st.start < cut)
        .map((st) => ({ ...st, end: Math.min(st.end, cut) })),
      looks: made.solve.looks.filter((i) => i < cut),
    };
  }
  const k = first.moves.length;
  const solve: HumanSolve = {
    moves: [...first.moves, ...algMoves],
    stages: [
      ...first.stages,
      { name: "shape", start: k, end: k + algMoves.length },
    ],
    looks: first.looks,
  };
  const speed = botSpeed(level, size, opts.scale ?? scale);
  // 공식 치는 손 빠르기는 크기의 맞추기 배율을 따르지 않는다: 2×2는 맞추기 해법이 단계마다 길이가 크게 달라 배율이 거꾸로
  // 가는 데가 있어(중수 0.37·고수 1.01) 3×3 배율을 쓴다. 4×4·5×5는 그 크기 배율(큰 큐브는 손이 느리다)
  const shapeSpeed =
    opts.scale !== undefined
      ? speed
      : size <= 3
        ? botSpeed(
            level,
            3,
            levelScale(level, 3) * (scale / levelScale(level, size)),
          )
        : speed;
  return {
    ...timeSolve(
      solve,
      size,
      startState,
      seed,
      speed,
      opts.inspectionMs,
      (s) => matcher.matches(s),
      shapeSpeed,
    ),
    ...(fallback ? { fallback: true as const } : {}),
  };
}

// ---------- 옛 계획(2026-11-05 전 단계 값) ----------

/**
 * 옛 표(버전 없는 값 `beginner`·`intermediate`·`advanced`·`expert`). 옛 화면 방장이 둔 컴퓨터를 이 기기가 다시 계산해
 * 맞춰 보도록 그대로 둔다. 새 방장은 이 값을 만들지 않는다. 바꾸지 않는다(바꾸면 옛 방의 확인이 어긋난다)
 */
interface LegacySpeed {
  tps: number;
  pauseMs: number;
  lookMs: number;
  jitter: number;
}

/** 옛 2×2·3×3 */
export const LEGACY_BOT_SPEEDS: Readonly<Record<LegacyBotLevel, LegacySpeed>> =
  {
    beginner: { tps: 2, pauseMs: 2500, lookMs: 800, jitter: 0.35 },
    intermediate: { tps: 4, pauseMs: 1200, lookMs: 400, jitter: 0.3 },
    advanced: { tps: 8, pauseMs: 400, lookMs: 150, jitter: 0.25 },
    expert: { tps: 10, pauseMs: 150, lookMs: 50, jitter: 0.15 },
  };

/** 옛 4×4·5×5 */
export const LEGACY_BIG_BOT_SPEEDS: Readonly<
  Record<LegacyBotLevel, LegacySpeed>
> = {
  beginner: { tps: 1.5, pauseMs: 2500, lookMs: 800, jitter: 0.35 },
  intermediate: { tps: 3, pauseMs: 1200, lookMs: 400, jitter: 0.3 },
  advanced: { tps: 6, pauseMs: 400, lookMs: 150, jitter: 0.25 },
  expert: { tps: 8, pauseMs: 150, lookMs: 50, jitter: 0.15 },
};

function legacyPlan(
  level: LegacyBotLevel,
  size: number,
  startState: PuzzleState,
  seed: number,
  opts: BotPlanOptions,
): BotPlan {
  // 옛 단계 이름은 해법 이름과 같다. 그림 큐브(`centerFix`)는 대결 컴퓨터로는 쓰지 않고(`botVerifiable`), 사람 풀이가
  // 2단계 해법 + 센터 공식과 같은지 견줄 때만 쓴다(웹 `sameAsBotSolve`)
  const base = opts.solve ?? solveHuman;
  const { solve, fallback } = solveOrFallback(
    level,
    size,
    startState,
    opts.centerFix ? withCenterFix(base, opts.centerFix) : base,
  );
  const speed = (size >= 4 ? LEGACY_BIG_BOT_SPEEDS : LEGACY_BOT_SPEEDS)[level];
  const next = rng(seed);
  const wobble = (base: number) => base * (1 + speed.jitter * (2 * next() - 1));
  const step = 1000 / speed.tps;
  const looks = new Set(solve.looks);
  const length = solvedLength(
    size,
    startState,
    solve.moves,
    opts.centerFix
      ? (s) => isSolved(size, s, { orientCenters: true })
      : undefined,
  );
  let t = opts.inspectionMs ?? 0;
  const moves: BotMove[] = [];
  const stages: SolveStage[] = [];
  for (const st of solve.stages) {
    if (st.start >= length && length < solve.moves.length) break;
    const end = Math.min(st.end, length);
    stages.push(end === st.end ? st : { ...st, end });
    if (end > st.start)
      t += wobble(speed.pauseMs * (STAGE_PAUSE_FACTOR[st.name] ?? 1));
    for (let i = st.start; i < end; i++) {
      const move = solve.moves[i] as string;
      if (i > st.start && looks.has(i)) t += wobble(speed.lookMs);
      t += wobble(step) * (isRotationMove(move) ? ROTATION_FACTOR : 1);
      moves.push({ move, at: Math.round(t) });
    }
  }
  return {
    moves,
    stages,
    finishAt: moves.at(-1)?.at ?? opts.inspectionMs ?? 0,
    ...(fallback ? { fallback: true as const } : {}),
  };
}
