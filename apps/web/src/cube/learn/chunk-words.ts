// 공식 덩어리(zbll-chunks.ts `chunkAlg`)를 강 시연 말풍선으로 옮기는 말(ZBLL 강 docs/47 16-68·16-70, 1LLL 강 16-73이 함께 쓴다).
// ZBLL 강 모듈에서 떼어 냈다: 1LLL 강이 ZBLL 고른 공식 자료(447KB)를 함께 받지 않게.
//
// 이름 댈 것이 없는 수(앞에서 배운 공식 조각이 아닌 수)는 수 개수가 아니라 뜻으로 나눈다(docs/47 16-76).
// 1. 알려진 덩어리를 먼저 찾는다: R U R' U' 덩어리·R' F R F' 덩어리(와 그 거꾸로·거울), 옆면 하나를 돌렸다 윗면을 돌리고
//    되돌리는 세 수(R U R'처럼 짝을 꺼내거나 넣는 수). 바로 앞뒤 윗면 돌리기 한 수는 그 덩어리에 붙인다.
// 2. 남는 수는 두~다섯 수로 묶되, 덩어리 끝에서 흐트러진 짝이 바뀌는 곳에서 끊기를 좋아한다.
// 3. 한 수짜리 덩어리는 앞이나 뒤 덩어리에 붙인다.
// 4. 덩어리마다 엔진으로 앞뒤 상태를 견줘 하는 일을 말한다: 어느 짝(F2L 자리 넷)을 꺼내거나 흐트러뜨리고 넣는지, 짝이 모두
//    제자리인 채로 끝나면 위 층 블럭을 어떻게 옮기는지. 말할 수 없으면(큐브 돌리기 x·y·z, 아래 층 엣지만 흐트러짐 등) 예전 말
//    「새로 외우는 덩어리예요」를 쓴다.
import {
  applyMoves,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { copula, obj, ro, topic, wa } from "@/lib/josa";
import { goalMet } from "./judge";
import { mirrorAlg } from "./ll-cases";
import { invertAlg } from "./notation";
import type { AlgChunk } from "./types";
import type { AlgChunk as PickChunk } from "./zbll-chunks";
import { refName } from "./zbll-known";

/**
 * 덩어리 하나의 이름 글(시연 덩어리 말풍선). 앞에서 배운 공식의 일부는 짧고 잘 아는 2단계 공식의 앞부분·뒷부분만 이름을 대고,
 * 다른 공식의 가운데 몇 수에 맞춘 것은 떠올릴 수 없어 이름을 대지 않는다(뜻으로 다시 나눈다)
 */
export function chunkSays(c: PickChunk): string | null {
  switch (c.kind) {
    case "known":
      return `앞에서 배운 ${copula(refName(c.ref as string))}.`;
    case "part": {
      const name = refName(c.ref as string);
      if (!name.startsWith("2단계") || c.say.includes("가운데")) return null;
      const where = c.say.includes("앞부분") ? "앞부분" : "뒷부분";
      return `${name}의 ${wa(where)} 같은 수예요.`;
    }
    case "setup":
      return "먼저 이 수로 블럭을 옮겨 둬요. 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.";
    case "undo":
      return "처음에 옮겨 둔 수를 거꾸로 쳐 되돌려요.";
    case "repeat":
      return "같은 덩어리를 한 번 더 쳐요.";
    default:
      return null;
  }
}

/** 되돌리기 덩어리의 말: 처음에 친 수(이 덩어리의 거꾸로)를 적는다 */
export const undoWords = (moves: string): string =>
  `처음에 친 ${obj(invertAlg(moves))} 거꾸로 쳐 옮겨 둔 블럭을 되돌려요.`;

/** 하는 일을 말할 수 없는 덩어리의 말(예전 말) */
export const NEW_CHUNK = "새로 외우는 덩어리예요.";
export const NEXT_CHUNK = "이어서 외우는 덩어리예요.";

// ── 엔진으로 보는 상태 ──

const N = 3;
const toks = (a: string) => a.split(/\s+/).filter(Boolean);
const isTurnU = (m: string) => /^U[2']?$/.test(m);
const isRotation = (m: string) => /^[xyz]/.test(m);

/** F2L 자리 넷(글에서 부르는 차례) */
export const PAIRS = ["앞-오른쪽", "앞-왼쪽", "뒤-오른쪽", "뒤-왼쪽"] as const;
export type Pair = (typeof PAIRS)[number];

// 스티커 번호(엔진 차례 U R F D L B, 면마다 9칸). 짝 = 그 자리 코너 블럭 스티커 셋 + 엣지 블럭 스티커 둘
const PAIR_CORNER: Record<Pair, number[]> = {
  "앞-오른쪽": [29, 26, 15],
  "앞-왼쪽": [27, 24, 44],
  "뒤-오른쪽": [35, 17, 51],
  "뒤-왼쪽": [33, 53, 42],
};
const PAIR_EDGE: Record<Pair, number[]> = {
  "앞-오른쪽": [23, 12],
  "앞-왼쪽": [21, 41],
  "뒤-오른쪽": [14, 48],
  "뒤-왼쪽": [50, 39],
};
/** 위 층 자리(첫 스티커가 윗면): 코너 넷, 엣지 넷 */
const U_CORNERS = [
  [8, 20, 9],
  [6, 18, 38],
  [2, 11, 45],
  [0, 36, 47],
];
const U_EDGES = [
  [7, 19],
  [5, 10],
  [1, 46],
  [3, 37],
];
/** 위 층 스티커 자리 */
const U_LAYER = new Set([...U_CORNERS.flat(), ...U_EDGES.flat(), 4]);

const play = (s: PuzzleState, moves: string) =>
  moves.trim() === "" ? s : applyMoves(N, s, parseMoves(N, moves));

/** 흐트러진 짝: 그 자리 스티커가 지금 센터 색과 하나라도 다르다 */
export function brokenPairsOf(s: PuzzleState): Pair[] {
  const c = faceColors(N, s);
  const center = (i: number) => c[Math.floor(i / 9) * 9 + 4];
  return PAIRS.filter((p) =>
    [...PAIR_CORNER[p], ...PAIR_EDGE[p]].some((i) => c[i] !== center(i)),
  );
}

/** 아래 층 엣지 블럭 넷의 자리(스티커 둘)와 글에서 부르는 옆 */
export const DOWN_EDGE_SPOTS: [string, number[]][] = [
  ["앞", [28, 25]],
  ["오른쪽", [32, 16]],
  ["뒤", [34, 52]],
  ["왼쪽", [30, 43]],
];
const DOWN_EDGES = DOWN_EDGE_SPOTS.flatMap(([, xs]) => xs);

/** 제자리가 아닌 아래 층 엣지 블럭(센터 색 기준)의 옆 이름 */
export function downEdgesOff(s: PuzzleState): string[] {
  const c = faceColors(N, s);
  return DOWN_EDGE_SPOTS.filter(([, xs]) =>
    xs.some((i) => c[i] !== c[Math.floor(i / 9) * 9 + 4]),
  ).map(([side]) => side);
}

/** 아래 두 층(짝 넷과 아래 층 엣지 블럭 넷)이 모두 제자리인가(센터 색 기준) */
export function bottomTwoDone(s: PuzzleState): boolean {
  const c = faceColors(N, s);
  return (
    brokenPairsOf(s).length === 0 &&
    DOWN_EDGES.every((i) => c[i] === c[Math.floor(i / 9) * 9 + 4])
  );
}

/** 조각 자리(스티커 자리 묶음): 코너 여덟, 엣지 열둘 */
const PIECE_SPOTS: number[][] = [
  ...U_CORNERS,
  ...U_EDGES,
  ...PAIRS.flatMap((p) => [PAIR_CORNER[p], PAIR_EDGE[p]]),
  [28, 25],
  [32, 16],
  [34, 52],
  [30, 43],
];

/**
 * 짝의 코너 블럭·엣지 블럭(그 자리 둘레 센터 색과 같은 색의 조각)이 모두 위 층에 있나. 색으로 찾아 쥔 방향(흰 면 아래)과
 * 상관없다
 */
function pairInUpLayer(s: PuzzleState, p: Pair): boolean {
  const c = faceColors(N, s);
  const center = (i: number) => c[Math.floor(i / 9) * 9 + 4] as number;
  const colorsAt = (spot: number[], f: (i: number) => number) =>
    spot.map(f).sort().join();
  return [PAIR_CORNER[p], PAIR_EDGE[p]].every((home) => {
    const want = colorsAt(home, center);
    const holder = PIECE_SPOTS.find(
      (spot) =>
        spot.length === home.length &&
        colorsAt(spot, (i) => c[i] as number) === want,
    );
    return holder?.some((i) => U_LAYER.has(i)) ?? false;
  });
}

const NUM = ["", "하나", "둘", "셋", "넷"];
const TIMES = ["", "한", "두", "세", "네"];
const pairList = (ps: Pair[]) => PAIRS.filter((p) => ps.includes(p)).join("·");

/** 짝이 모두 제자리인 채로 끝나는 덩어리가 위 층 블럭을 어떻게 옮기나(위 층 자리마다 덩어리 앞뒤로 든 조각을 견준다) */
export function upLayerWords(
  before: PuzzleState,
  after: PuzzleState,
  moves: string,
): string | null {
  if (toks(moves).every(isTurnU)) return "윗면을 돌려요.";
  const count = (spots: number[][]) => {
    let moved = 0;
    let turned = 0;
    for (const spot of spots) {
      const b = spot.map((i) => before.perm[i] as number);
      const a = spot.map((i) => after.perm[i] as number);
      if ([...b].sort().join() !== [...a].sort().join()) moved++;
      else if (b.join() !== a.join()) turned++;
    }
    return { moved, turned };
  };
  const c = count(U_CORNERS);
  const e = count(U_EDGES);
  const parts: [string, string][] = [];
  if (c.moved)
    parts.push([`코너 블럭 ${NUM[c.moved]}의 자리를 바꾸고`, "바꿔요"]);
  if (c.turned)
    parts.push([
      `${c.moved ? "다른 " : ""}코너 블럭 ${obj(NUM[c.turned] as string)} 제자리에서 돌리고`,
      "돌려요",
    ]);
  if (e.moved)
    parts.push([`엣지 블럭 ${NUM[e.moved]}의 자리를 바꾸고`, "바꿔요"]);
  if (e.turned)
    parts.push([
      `${e.moved ? "" : "엣지 블럭 "}${obj(NUM[e.turned] as string)} 제자리에서 뒤집고`,
      "뒤집어요",
    ]);
  if (parts.length === 0) return null;
  const last = parts.length - 1;
  const words = parts.map(([w, end], i) =>
    i === last ? w.replace(/[가-힣]+고$/, end) : w,
  );
  return `짝은 모두 제자리에 둔 채 위 층에서 ${words.join(" ")}.`;
}

const slotIds = (s: PuzzleState, p: Pair) =>
  [...PAIR_CORNER[p], ...PAIR_EDGE[p]].map((i) => s.perm[i] as number);
const posOf = (s: PuzzleState) => {
  const where = new Map<number, number>();
  s.perm.forEach((id, pos) => {
    where.set(id as number, pos);
  });
  return where;
};

/**
 * 흐트러진 짝이 그대로인 덩어리가 짝 자리(F2L 자리)에서 하는 일: 자리 블럭을 건드리지 않으면 「위 층 블럭만」, 자리에 든 블럭이
 * 모두 위 층으로 가고 위 층에 있던 블럭이 들어오면 「위 층 블럭과 바꿔 넣어요」, 위 층으로 가기만 하면 「꺼내요」
 */
export function slotWords(
  before: PuzzleState,
  after: PuzzleState,
): string | null {
  const changed = PAIRS.filter(
    (p) => slotIds(before, p).join() !== slotIds(after, p).join(),
  );
  if (changed.length === 0) return "짝 자리는 그대로 두고 위 층 블럭만 옮겨요.";
  const wAfter = posOf(after);
  const wBefore = posOf(before);
  const up = (where: Map<number, number>, ids: number[]) =>
    [ids[0], ids[3]].every((id) =>
      U_LAYER.has(where.get(id as number) as number),
    );
  const out = changed.every((p) => up(wAfter, slotIds(before, p)));
  const came = changed.every((p) => up(wBefore, slotIds(after, p)));
  const list = pairList(changed);
  if (out && came)
    return `${list} 자리에 든 블럭을 위 층으로 올리고, 위 층 블럭을 그 자리에 넣어요.`;
  if (out) return `${list} 자리에 든 블럭을 위 층으로 올려요.`;
  return null;
}

/** 덩어리가 하는 일(앞 상태 → 뒤 상태). 말할 수 없으면 null */
export function effectWords(before: PuzzleState, moves: string): string | null {
  if (toks(moves).some(isRotation)) return null;
  const after = play(before, moves);
  const b = brokenPairsOf(before);
  const a = brokenPairsOf(after);
  const f2l = bottomTwoDone(after);
  if (a.length === 0) {
    if (!f2l) {
      // 짝은 모두 돌아왔는데 아래 층 엣지 블럭이 아직 비켜나 있다(처음 옮겨 둔 수가 아래 층 엣지 블럭까지 옮긴 공식,
      // ZBLL 수네 모양 3의 U2 R' U2 R. 되돌리는 수가 그 블럭을 돌려놓는다)
      const off = downEdgesOff(after);
      if (b.length === 0 || off.length === 0) return null;
      return `${pairList(b)} 짝을 제자리에 넣어요. 아래 층 ${off.join("·")} 엣지 블럭은 아직 제자리가 아니에요.`;
    }
    if (b.length === 0) return upLayerWords(before, after, moves);
    return `${pairList(b)} 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.`;
  }
  const out = (ps: Pair[]) => ps.every((p) => pairInUpLayer(after, p));
  const now =
    a.length === 4
      ? "네 짝 모두 흐트러져요."
      : `이제 ${pairList(a)} 짝만 흐트러져 있어요.`;
  if (b.length === 0) {
    if (a.length === 4) return "네 짝 모두 흐트러져요.";
    return out(a)
      ? `${pairList(a)} 짝을 위 층으로 꺼내요. 다른 짝은 제자리예요.`
      : `${pairList(a)} 짝만 흐트러뜨려요.`;
  }
  const fresh = a.filter((p) => !b.includes(p));
  const back = b.filter((p) => !a.includes(p));
  if (fresh.length === 0 && back.length === 0) {
    const still =
      a.length === 4
        ? "네 짝 모두 흐트러진 채예요."
        : `흐트러진 것은 여전히 ${pairList(a)} 짝뿐이에요.`;
    return slotWords(before, after) ?? still;
  }
  // 한 짝이 돌아오고 다른 짝이 흐트러지면 「대신」으로 이어 좋아진 것과 나빠진 것을 가른다(독자 검토)
  const freshWords = out(fresh)
    ? `${pairList(fresh)} 짝을 위 층으로 꺼내요.`
    : `${pairList(fresh)} 짝이 흐트러져요.`;
  const said =
    back.length && fresh.length
      ? `${pairList(back)} 짝은 제자리로 돌아오고, 대신 ${freshWords}`
      : back.length
        ? `${pairList(back)} 짝은 제자리로 돌아와요.`
        : freshWords.replace("짝이 흐트러져요", "짝도 흐트러져요");
  return `${said} ${now}`;
}

/** 끝 맞추기 덩어리의 예전 말(엔진으로 까닭을 확인하지 못했을 때) */
export const END_TURN = "끝으로 윗면을 돌려 맞춰요.";

/**
 * 공식 끝 윗면 돌리기의 말(docs/47 16-81). 그 앞에서 위 층 블럭끼리는 다 맞았는데 위 층이 옆 센터와 어긋나 있고, 이 수로 다 맞으면
 * 까닭을 함께 말한다. `before`는 끝 윗면 돌리기 바로 앞 상태
 */
export function endTurnSays(before: PuzzleState, move: string): string {
  const after = play(before, move);
  if (
    isTurnU(move) &&
    goalMet(N, before, "ll") &&
    !goalMet(N, before, "solved") &&
    goalMet(N, after, "solved")
  )
    return `공식을 치면 위 층 블럭끼리는 서로 맞지만 위 층이 옆 센터와 ${move === "U2" ? "반 바퀴" : "4분의 1바퀴"} 어긋나 있어요. 끝으로 ${ro(move)} 윗면을 돌려 제자리에 맞춰요.`;
  return END_TURN;
}

/** 시연 큐브의 공식 앞 상태: 흰 면 아래로 쥔 모양(`z2` 뒤 시연 공식을 거꾸로 친 것)에서 공식 앞 윗면 돌리기까지 친 것 */
export function demoStart(demoAlg: string, pre: string): PuzzleState {
  return play(solvedCube(N), `z2 ${invertAlg(demoAlg)} ${pre}`);
}

// ── 알려진 덩어리 ──

const turnOf = (alg: string, v: string) =>
  v === "거꾸로"
    ? invertAlg(alg)
    : v === "거울"
      ? mirrorAlg(alg)
      : v === "거울 거꾸로"
        ? invertAlg(mirrorAlg(alg))
        : alg;
const VARIANT_WORD: Record<string, string> = {
  거꾸로: "거꾸로",
  거울: "거울에 비춰",
  "거울 거꾸로": "거울에 비춰 거꾸로",
};
/**
 * 2단계 OLL에서 배운 덩어리. 그 거꾸로·거울은 「R U R' U' 덩어리를 거꾸로 친 수」로 부른다. R' F R F'는 ZZ로 오는 사람이 배우지
 * 않았을 수 있어 그대로 나올 때만 수로 부르고, 거꾸로·거울은 하는 일만 말한다(독자 검토)
 */
const LEARNED_TRIGGER = "R U R' U'";

/** 알려진 네 수 덩어리(그 거꾸로·거울 포함) → [본디 이름, 바꿈] */
export const KNOWN_TRIGGERS: Map<string, [string, string]> = (() => {
  const m = new Map<string, [string, string]>();
  for (const base of ["R U R' U'", "R' F R F'"])
    for (const v of ["", "거꾸로", "거울", "거울 거꾸로"]) {
      const t = turnOf(base, v);
      if (!m.has(t)) m.set(t, [base, v]);
    }
  return m;
})();

/** 옆면 하나를 돌렸다 윗면을 돌리고 되돌리는 세 수(R U R'·F' U' F 같은, 짝을 꺼내거나 넣는 수) */
const isInOut = (t: string[]) =>
  t.length === 3 &&
  !isTurnU(t[0] as string) &&
  !/^[UDudEMSxyz]/.test(t[0] as string) &&
  isTurnU(t[1] as string) &&
  invertAlg(t[0] as string) === t[2];

// ── 나누기 ──

interface Piece {
  /** 가운데 수 */
  core: string;
  /** 알려진 네 수 덩어리면 그 이름 */
  trigger?: [string, string] | undefined;
  /** 이름 붙은 덩어리(앞에서 배운 공식 등)의 이름 글 */
  named?: string | undefined;
  /** 앞에서 배운 공식 통째(위 층에서 하는 일은 이름이 이미 말한다) */
  known?: boolean | undefined;
  /** 처음 흐트러뜨리기·되돌리기 */
  role?: "setup" | "undo" | undefined;
  /** 앞뒤에 붙인 수(윗면 돌리기·한 수짜리 덩어리)와 그 말 */
  lead: { moves: string; says: string }[];
  tail: { moves: string; says: string }[];
}

const movesOf = (p: Piece) =>
  [...p.lead.map((x) => x.moves), p.core, ...p.tail.map((x) => x.moves)].join(
    " ",
  );

const leadSays = (m: string, role?: "setup" | "undo") =>
  role === "setup"
    ? `먼저 ${obj(m)} 쳐 블럭을 옮겨 둬요. 공식 끝에서 거꾸로 쳐 되돌려요.`
    : isTurnU(m)
      ? `먼저 ${ro(m)} 윗면을 돌려요.`
      : `먼저 ${obj(m)} 쳐요.`;
const tailSays = (m: string, role?: "setup" | "undo") =>
  role === "undo"
    ? `끝의 ${topic(m)} 처음에 옮겨 둔 수를 거꾸로 친 거예요.`
    : isTurnU(m)
      ? `이어서 ${ro(m)} 윗면을 돌려요.`
      : `이어서 ${obj(m)} 쳐요.`;

/**
 * 이름 댈 것이 없는 수 묶음을 뜻으로 나눈다. `boundary[i]`는 묶음 i번째 수 앞 상태의 흐트러진 짝(끝 하나 더).
 * 비용: 이름 붙은 네 수 덩어리 1, 짝 꺼내고 넣기 세 수 1.5, 그 밖 두~다섯 수 3(흐트러진 짝이 그대로인 채 끝나면 +1),
 * 한 수 10(묶음이 한 수일 때만, 뒤에서 붙인다)
 */
function splitRun(t: string[], boundary: string[]): Piece[] {
  const n = t.length;
  type Best = { cost: number; pieces: Piece[] };
  const best: (Best | null)[] = [{ cost: 0, pieces: [] }];
  for (let j = 1; j <= n; j++) best[j] = null;
  const offer = (j: number, cost: number, pieces: Piece[]) => {
    const cur = best[j];
    if (
      !cur ||
      cost < cur.cost ||
      (cost === cur.cost && pieces.length < cur.pieces.length)
    )
      best[j] = { cost, pieces };
  };
  for (let i = 0; i < n; i++) {
    const prev = best[i];
    if (!prev) continue;
    // 알려진 덩어리(앞뒤 윗면 돌리기 한 수씩 붙일 수 있다)
    for (const lead of [0, 1]) {
      if (lead && !isTurnU(t[i] as string)) continue;
      for (const len of [3, 4]) {
        const s = i + lead;
        const core = t.slice(s, s + len);
        if (core.length < len) continue;
        const trig = len === 4 ? KNOWN_TRIGGERS.get(core.join(" ")) : undefined;
        if (!trig && !(len === 3 && isInOut(core))) continue;
        for (const tail of [0, 1]) {
          const e = s + len;
          if (tail && !isTurnU((t[e] ?? "") as string)) continue;
          const piece: Piece = {
            core: core.join(" "),
            trigger: trig,
            lead: lead
              ? [{ moves: t[i] as string, says: leadSays(t[i] as string) }]
              : [],
            tail: tail
              ? [{ moves: t[e] as string, says: tailSays(t[e] as string) }]
              : [],
          };
          // 이름 붙은 네 수 덩어리를 세 수(짝 꺼내고 넣기)보다 먼저 잡는다
          offer(e + tail, prev.cost + (trig ? 1 : 1.5), [
            ...prev.pieces,
            piece,
          ]);
        }
      }
    }
    // 그 밖의 수 묶음
    for (let len = 2; len <= 5 && i + len <= n; len++) {
      const same = boundary[i] === boundary[i + len] && boundary[i] !== "";
      offer(i + len, prev.cost + 3 + (same ? 1 : 0), [
        ...prev.pieces,
        { core: t.slice(i, i + len).join(" "), lead: [], tail: [] },
      ]);
    }
    if (n === 1)
      offer(1, prev.cost + 10, [
        ...prev.pieces,
        { core: t[0] as string, lead: [], tail: [] },
      ]);
  }
  return best[n]?.pieces ?? [];
}

/** 이름 없는 덩어리인가(뒤에서 하는 일로 말한다) */
const plain = (p: Piece) => !p.named && !p.role && !p.trigger;

/** 한 수짜리 덩어리를 앞이나 뒤 덩어리에 붙인다(이름 없는 덩어리를 먼저, 앞을 먼저) */
function attachSingles(ps: Piece[]): Piece[] {
  const out = [...ps];
  for (let i = 0; i < out.length; ) {
    const p = out[i] as Piece;
    if (toks(movesOf(p)).length !== 1 || out.length === 1) {
      i++;
      continue;
    }
    const m = p.core;
    const prev = out[i - 1];
    const next = out[i + 1];
    // 처음 흐트러뜨리기는 다음 덩어리 앞에, 되돌리기는 앞 덩어리 뒤에
    const toPrev =
      p.role === "undo" ||
      (p.role !== "setup" &&
        prev !== undefined &&
        (plain(prev) || !next || !plain(next)));
    const target = toPrev ? prev : next;
    if (!target) {
      i++;
      continue;
    }
    if (
      plain(target) &&
      !p.role &&
      target.lead.length === 0 &&
      target.tail.length === 0
    )
      target.core = toPrev ? `${target.core} ${m}` : `${m} ${target.core}`;
    else if (toPrev) target.tail.push({ moves: m, says: tailSays(m, p.role) });
    else target.lead.unshift({ moves: m, says: leadSays(m, p.role) });
    out.splice(i, 1);
    if (toPrev) i = Math.max(0, i - 1);
  }
  return out;
}

const triggerName = ([base]: [string, string]) => `${base} 덩어리`;

/** 흐트러진 짝이 그대로라는 말(잇따르면 짧게 줄인다) */
const STILL =
  /^(흐트러진 것은 여전히 .+ 짝뿐이에요|네 짝 모두 흐트러진 채예요)\.$/;

/**
 * 앞 덩어리와 하는 일이 같을 때의 짧은 말(docs/47 16-81: 같은 말풍선이 잇따랐다). `times`는 같은 일이 몇 번째 잇따르는지
 * (둘째부터 2). 흐트러진 짝이 그대로인 덩어리는 「이번에도」, 셋째부터 「계속」으로 갈라 말풍선끼리도 같지 않게 한다
 */
export function againWords(effect: string, times: number): string {
  if (STILL.test(effect))
    return times <= 2
      ? "흐트러진 짝은 앞 덩어리와 같아요."
      : "흐트러진 짝은 여전히 앞 덩어리와 같아요.";
  return times <= 2
    ? "앞 덩어리와 같은 일을 한 번 더 해요."
    : "같은 일을 또 한 번 해요.";
}

/** 덩어리 하나의 말: 붙인 수 말 → 이름 → 하는 일. `effect`는 하는 일 문장(줄이기 전), 잇따름을 견주려고 돌려준다 */
function pieceSays(
  p: Piece,
  before: PuzzleState,
  prev: Piece | undefined,
  again: { effect: string | null; times: number },
): { says: string | null; effect: string | null } {
  const raw = effectWords(before, movesOf(p));
  // 앞에서 배운 공식이 짝을 모두 제자리에 둔 채 위 층만 옮기면 이름으로 충분하다
  const full =
    p.known && raw?.startsWith("짝은 모두 제자리에 둔 채") ? null : raw;
  // 앞 덩어리와 하는 일이 같으면 짧게(같은 말풍선이 잇따르지 않게)
  const effect =
    full !== null && full === again.effect
      ? againWords(full, again.times + 1)
      : full;
  const lead = p.lead.map((x) => x.says);
  const tail = p.tail.map((x) => x.says);
  let name: string | null = null;
  if (p.named)
    // 앞에서 배운 공식을 두 번 이어 치면 둘째는 「한 번 더」로(이름 말이 잇따르지 않게)
    name =
      prev?.named === p.named && prev.core === p.core && p.known
        ? "같은 공식을 한 번 더 쳐요."
        : p.named;
  else if (p.trigger) {
    const [base, v] = p.trigger;
    if (prev?.trigger && prev.core === p.core && p.lead.length === 0)
      name = "같은 덩어리를 한 번 더 쳐요.";
    else
      name = !v
        ? `${base} 덩어리예요.`
        : base === LEARNED_TRIGGER
          ? `${topic(p.core)} ${obj(triggerName(p.trigger))} ${VARIANT_WORD[v]} 친 수예요.`
          : null;
  }
  if (name === null && effect === null) return { says: null, effect: full };
  return {
    says: [
      ...lead,
      ...(name ? [name] : []),
      ...(effect ? [effect] : []),
      ...tail,
    ].join(" "),
    effect: full,
  };
}

/**
 * 고른 공식의 덩어리(가운데는 펼침)를 시연 덩어리로. 이름 댈 것이 있는 덩어리(앞에서 배운 공식, 2단계 공식의 앞부분·뒷부분,
 * 흐트러뜨리기·되돌리기, 되풀이)는 그대로 두고, 나머지 수는 이어 묶어 뜻으로 다시 나눈 뒤, 덩어리마다 하는 일을 엔진으로 말한다.
 * `start`는 시연 큐브의 공식 앞 상태(쥔 모양에서 공식 앞 윗면 돌리기까지 친 것). 짝·자리 말은 이 큐브에서 잰다(두 층 돌리기로
 * 센터가 옮겨 가면 섞인 위 층 조각이 우연히 센터 색과 맞을 수 있어, 맞춘 큐브로 재면 시연과 달라진다)
 */
export function teachChunks(
  chunks: PickChunk[],
  start: PuzzleState = solvedCube(N),
): AlgChunk[] {
  const flat = chunks.flatMap((x) => x.inner ?? [x]);
  // 수마다 앞 상태(흐트러진 짝)
  const all = flat.flatMap((c) => toks(c.moves));
  const marks: string[] = [];
  let s = start;
  for (const m of all) {
    marks.push(brokenPairsOf(s).join("·"));
    s = play(s, m);
  }
  marks.push(brokenPairsOf(s).join("·"));

  const pieces: Piece[] = [];
  let run: string[] = [];
  let runAt = 0;
  let at = 0;
  let seenRepeat = false;
  const flush = () => {
    if (run.length)
      pieces.push(...splitRun(run, marks.slice(runAt, runAt + run.length + 1)));
    run = [];
  };
  for (const c of flat) {
    const says = chunkSays(c);
    const t = toks(c.moves);
    if (says === null) {
      if (!run.length) runAt = at;
      run.push(...t);
    } else {
      flush();
      // 되풀이의 첫 덩어리는 몇 번 치는지 말한다(「한 번 더」는 둘째부터)
      const reps = flat.filter((x) => x.kind === "repeat").length;
      const firstRep = c.kind === "repeat" && !seenRepeat;
      if (c.kind === "repeat") seenRepeat = true;
      pieces.push({
        core: c.moves,
        named:
          c.kind === "setup" || c.kind === "undo"
            ? undefined
            : firstRep
              ? `같은 덩어리를 ${TIMES[reps] ?? reps} 번 이어 쳐요. 먼저 한 번 쳐요.`
              : says,
        role:
          c.kind === "setup" ? "setup" : c.kind === "undo" ? "undo" : undefined,
        known: c.kind === "known",
        lead: [],
        tail: [],
      });
    }
    at += t.length;
  }
  flush();

  const joined = attachSingles(pieces);
  const out: AlgChunk[] = [];
  let state = start;
  let lastPlain = false;
  // 앞 덩어리의 하는 일과 그것이 몇 번 잇따랐는지(같은 말풍선 줄이기)
  let again: { effect: string | null; times: number } = {
    effect: null,
    times: 0,
  };
  joined.forEach((p, i) => {
    const moves = movesOf(p);
    let says: string;
    if (p.role === "setup" && p.lead.length === 0 && p.tail.length === 0) {
      // 옮겨 둔 뒤 어느 짝이 흐트러졌는지 말해 두면 다음 덩어리 말(「이제 …만」)과 견줄 수 있다(독자 검토)
      const moved = effectWords(state, moves);
      // 아래 층 엣지 블럭까지 옮겨 두면 그것도 말한다(뒤 덩어리의 「아직 제자리가 아니에요」가 갑작스럽지 않게)
      const offNow = downEdgesOff(play(state, moves)).filter(
        (x) => !downEdgesOff(state).includes(x),
      );
      const down = offNow.length
        ? ` 아래 층 ${offNow.join("·")} 엣지 블럭도 비켜나요.`
        : "";
      says = moved
        ? `먼저 이 수로 블럭을 옮겨 둬요. ${moved}${down} 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.`
        : (chunkSays({ moves, kind: "setup", say: "" }) as string);
    } else if (p.role === "undo" && p.lead.length === 0 && p.tail.length === 0)
      // 처음에 친 수를 적어 무엇을 되돌리는지 보인다(독자 검토: 「옮겨 둔 수」가 무엇인지 흐렸다)
      says = undoWords(p.core);
    else if (p.role) {
      // 처음 흐트러뜨리기·되돌리기에 한 수를 붙였으면 그 수 말을 앞뒤에 둔다
      const base =
        p.role === "setup"
          ? `먼저 ${ro(p.core)} 블럭을 옮겨 둬요. 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.`
          : `${ro(p.core)} ${undoWords(p.core)}`;
      says = [
        ...p.lead.map((x) => x.says),
        base,
        ...p.tail.map((x) => x.says),
      ].join(" ");
    } else {
      const said = pieceSays(p, state, joined[i - 1], again);
      says = said.says ?? (lastPlain ? NEXT_CHUNK : NEW_CHUNK);
      lastPlain = said.says === null;
      again =
        said.effect !== null && said.effect === again.effect
          ? { effect: said.effect, times: again.times + 1 }
          : { effect: said.effect, times: 1 };
    }
    if (p.role) again = { effect: null, times: 0 };
    if (p.role || p.named || p.trigger) lastPlain = false;
    out.push({ moves, says });
    state = play(state, moves);
  });
  return out;
}

/** 짝 시연: 원 공식 덩어리를 하나씩 바꾼 것의 말. 같은 수 덩어리가 둘 넘으면 몇째인지 붙여 가른다 */
export function turnedSays(
  name: string,
  src: readonly AlgChunk[],
  how: string,
): string[] {
  return src.map((c, i) => {
    const same = src.filter((x) => x.moves === c.moves).length;
    const nth = src.slice(0, i + 1).filter((x) => x.moves === c.moves).length;
    const which =
      same > 1
        ? `「${c.moves}」 덩어리 가운데 ${obj(ORDINAL[nth] as string)}`
        : `「${c.moves}」 덩어리를`;
    return `${name} 공식의 ${which} ${how} 친 수예요.`;
  });
}
const ORDINAL = ["", "첫째", "둘째", "셋째", "넷째", "다섯째"];
