// 마지막 층 경우 열거(docs/59, docs/47 16-65): ZBLL 472·1LLL 3,915를 엔진으로 세고 묶는다.
//
// 아래 두 층과 센터 블럭이 맞은 큐브에서 위 층 조각만 본 상태(`Ll`)를 모두 늘어놓고, 공식 앞뒤 윗면 돌리기로 같아지는
// 것을 한 경우로 묶는다. 조각 번호와 방향 뜻은 cube-solver와 같다(꼭짓점 URF UFL ULB UBR, 모서리 UR UF UL UB, 상태 A에
// 수 M을 두면 A·M). 공식의 효과는 엔진(`applyMoves`)으로 읽는다. 맞춘 큐브는 흰 면이 위지만 위 층만 보는 셈은 어느 면이
// 위든 같아, 사이트 마지막 층 공식(노란 면 위)을 그대로 넣는다.
//
// ZBLL 묶음: COLL 경우 하나(`COLL_PICKS`, 코너 방향이 다 맞은 둘은 빼고 40) = 묶음 하나. 묶음 안 경우는 COLL 강 쥔 모양에서
// 그 COLL 공식(공식 앞 윗면 돌리기 포함)을 쳤다면 남았을 엣지 자리 꼴(엣지 맞음·H퍼뮤·Z퍼뮤 둘·Ua퍼뮤 넷·Ub퍼뮤 넷)로
// 부른다. 쥔 모양이 대칭이면 꼴 몇이 같은 경우가 되어 묶음이 12보다 작다(H 모양).
import {
  applyMoves,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { FACES, faceletsToCubie } from "@game/cube-solver";
import { TWO_LOOK_PLL } from "./algs-2look";
import { COLL_PICKS, type CollKey, type CollPick } from "./coll-picks";
import { algTokens } from "./notation";

/** 위 층 조각만 본 상태(자리 0..3) */
export interface Ll {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export const LL_SOLVED: Ll = {
  cp: [0, 1, 2, 3],
  co: [0, 0, 0, 0],
  ep: [0, 1, 2, 3],
  eo: [0, 0, 0, 0],
};

/** 센터 블럭을 제자리로 되돌릴 통째 돌리기 후보 24가지 */
const ROTS = ["", "x", "x2", "x'", "z", "z'"].flatMap((a) =>
  ["", "y", "y2", "y'"].map((b) => `${a} ${b}`.trim()),
);

/** 공식을 치고 나면 센터 블럭이 제자리인가(큐브를 통째로 돌린 채 끝나지 않는가). 아니면 뒤에 이어 친 공식의 뜻이 바뀐다 */
export function keepsCenters(alg: string): boolean {
  const toks = algTokens(alg);
  if (toks.length === 0) return true;
  const s = applyMoves(3, solvedCube(3), parseMoves(3, toks.join(" ")));
  const col = faceColors(3, s);
  return [0, 1, 2, 3, 4, 5].every((k) => col[k * 9 + 4] === k);
}

/**
 * 공식을 맞춘 큐브에 친 상태의 위 층. 공식이 큐브를 통째로 돌린 채 끝나면(두 층 돌리기·큐브 돌리기) 센터 블럭이 제자리에
 * 오게 다시 쥐고 읽는다. 아래 두 층을 바꾸는 공식이면 오류
 */
export function llOfAlg(alg: string): Ll {
  const toks = algTokens(alg);
  const base =
    toks.length === 0
      ? solvedCube(3)
      : applyMoves(3, solvedCube(3), parseMoves(3, toks.join(" ")));
  let f = "";
  for (const r of ROTS) {
    const s = r === "" ? base : applyMoves(3, base, parseMoves(3, r));
    f = "";
    for (const c of faceColors(3, s)) f += FACES[c];
    if ([0, 1, 2, 3, 4, 5].every((k) => f[k * 9 + 4] === FACES[k])) break;
  }
  const c = faceletsToCubie(f);
  for (let i = 4; i < 8; i++)
    if (c.cp[i] !== i || c.co[i] !== 0)
      throw new Error(`아래 층 코너 블럭을 바꾸는 공식: ${alg}`);
  for (let i = 4; i < 12; i++)
    if (c.ep[i] !== i || c.eo[i] !== 0)
      throw new Error(`아래 두 층 엣지 블럭을 바꾸는 공식: ${alg}`);
  return {
    cp: c.cp.slice(0, 4),
    co: c.co.slice(0, 4),
    ep: c.ep.slice(0, 4),
    eo: c.eo.slice(0, 4),
  };
}

/** a 다음 b(a·b) */
export function llMul(a: Ll, b: Ll): Ll {
  const cp = [0, 0, 0, 0];
  const co = [0, 0, 0, 0];
  const ep = [0, 0, 0, 0];
  const eo = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const bc = b.cp[i] as number;
    cp[i] = a.cp[bc] as number;
    co[i] = ((a.co[bc] as number) + (b.co[i] as number)) % 3;
    const be = b.ep[i] as number;
    ep[i] = a.ep[be] as number;
    eo[i] = ((a.eo[be] as number) + (b.eo[i] as number)) % 2;
  }
  return { cp, co, ep, eo };
}

export function llInverse(a: Ll): Ll {
  const cp = [0, 0, 0, 0];
  const co = [0, 0, 0, 0];
  const ep = [0, 0, 0, 0];
  const eo = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const c = a.cp[i] as number;
    cp[c] = i;
    co[c] = (3 - (a.co[i] as number)) % 3;
    const e = a.ep[i] as number;
    ep[e] = i;
    eo[e] = a.eo[i] as number;
  }
  return { cp, co, ep, eo };
}

/** 왼쪽·오른쪽 거울: 꼭짓점 URF↔UFL·ULB↔UBR, 모서리 UR↔UL, 돌아간 방향은 반대로 */
const MC = [1, 0, 3, 2];
const ME = [2, 1, 0, 3];
export function llMirror(a: Ll): Ll {
  const cp = [0, 0, 0, 0];
  const co = [0, 0, 0, 0];
  const ep = [0, 0, 0, 0];
  const eo = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    cp[MC[i] as number] = MC[a.cp[i] as number] as number;
    co[MC[i] as number] = (3 - (a.co[i] as number)) % 3;
    ep[ME[i] as number] = ME[a.ep[i] as number] as number;
    eo[ME[i] as number] = a.eo[i] as number;
  }
  return { cp, co, ep, eo };
}

/** 공식의 왼쪽·오른쪽 거울(R↔L, 수 방향은 반대로. M은 그대로, E·S·y·z는 반대로) */
export function mirrorAlg(alg: string): string {
  const SWAP: Record<string, string> = { R: "L", L: "R", r: "l", l: "r" };
  return algTokens(alg)
    .map((t) => {
      const m = /^([A-Za-z]+?)(w?)(2'|2|')?$/.exec(t);
      if (!m) throw new Error(`읽지 못한 수: ${t}`);
      const face = m[1] as string;
      const suf = m[3] ?? "";
      const f = SWAP[face] ?? face;
      if (face === "M" || face === "x") return t;
      if (suf === "2" || suf === "2'") return `${f}${m[2]}2`;
      return `${f}${m[2]}${suf === "'" ? "" : "'"}`;
    })
    .join(" ");
}

export const llKey = (a: Ll): string =>
  `${a.cp.join("")}${a.co.join("")}${a.ep.join("")}${a.eo.join("")}`;

const U1 = llOfAlg("U");
const U_POW: Ll[] = [LL_SOLVED, U1, llMul(U1, U1), llMul(llMul(U1, U1), U1)];

/** 공식 앞뒤 윗면 돌리기로 같아지는 상태 16가지 */
export function aufOrbit(a: Ll): Ll[] {
  const out: Ll[] = [];
  for (const pre of U_POW)
    for (const post of U_POW) out.push(llMul(llMul(pre, a), post));
  return out;
}

/** 경우 열쇠(앞뒤 윗면 돌리기 16가지 가운데 가장 작은 상태 글) */
export function caseKey(a: Ll): string {
  let best = "";
  for (const s of aufOrbit(a)) {
    const k = llKey(s);
    if (best === "" || k < best) best = k;
  }
  return best;
}

/** 공식이 푸는 경우의 열쇠(공식의 거꾸로가 만드는 상태) */
export const caseKeyOfAlg = (alg: string): string =>
  caseKey(llInverse(llOfAlg(alg)));

const PERMS4: number[][] = (() => {
  const out: number[][] = [];
  const rec = (p: number[], rest: number[]) => {
    if (rest.length === 0) out.push(p);
    for (const x of rest)
      rec(
        [...p, x],
        rest.filter((y) => y !== x),
      );
  };
  rec([], [0, 1, 2, 3]);
  return out;
})();
const parity = (p: number[]) => {
  let s = 0;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      if ((p[i] as number) > (p[j] as number)) s ^= 1;
  return s;
};

/** 위 층에 있을 수 있는 모든 상태(62,208 = 24·24/2·27·8) */
export function allLlStates(): Ll[] {
  const out: Ll[] = [];
  const cos: number[][] = [];
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 3; c++) cos.push([a, b, c, (6 - a - b - c) % 3]);
  const eos: number[][] = [];
  for (let a = 0; a < 2; a++)
    for (let b = 0; b < 2; b++)
      for (let c = 0; c < 2; c++) eos.push([a, b, c, (a + b + c) % 2]);
  for (const cp of PERMS4)
    for (const ep of PERMS4) {
      if (parity(cp) !== parity(ep)) continue;
      for (const co of cos) for (const eo of eos) out.push({ cp, co, ep, eo });
    }
  return out;
}

/** 모든 경우(다 맞은 상태 포함 3,916)를 열쇠로 */
let allCases: Map<string, Ll> | null = null;
export function allLlCases(): Map<string, Ll> {
  if (allCases) return allCases;
  const m = new Map<string, Ll>();
  for (const s of allLlStates()) {
    const k = caseKey(s);
    if (!m.has(k)) m.set(k, s);
  }
  // 대표 상태를 열쇠 상태로 맞춘다
  for (const [k, s] of m) {
    for (const t of aufOrbit(s))
      if (llKey(t) === k) {
        m.set(k, t);
        break;
      }
  }
  allCases = m;
  return m;
}

export const edgesOriented = (a: Ll) => a.eo.every((x) => x === 0);
export const cornersOriented = (a: Ll) => a.co.every((x) => x === 0);

/** 방향만 본 열쇠(OLL 경우): 앞 윗면 돌리기로 같아지는 방향 무늬 가운데 가장 작은 것 */
export function orientKey(a: Ll): string {
  let best = "";
  for (const s of aufOrbit(a)) {
    const k = `${s.co.join("")}${s.eo.join("")}`;
    if (best === "" || k < best) best = k;
  }
  return best;
}

/** 코너만 본 열쇠(COLL 경우): 엣지 블럭은 보지 않고 앞뒤 윗면 돌리기로 같아지는 코너 상태 가운데 가장 작은 것 */
export function cornerKey(a: Ll): string {
  let best = "";
  for (const s of aufOrbit(a)) {
    const k = `${s.cp.join("")}${s.co.join("")}`;
    if (best === "" || k < best) best = k;
  }
  return best;
}

// ── ZBLL 묶음과 이름 ──

/** 엣지 꼴: COLL 공식을 친 뒤 남는 엣지 자리 공식과 그 자리(쥔 모양에서) */
export type EdgeKind = "none" | "h" | "z" | "ua" | "ub";
export type Side = "f" | "r" | "b" | "l";
export interface EdgeForm {
  kind: EdgeKind;
  /** Ua·Ub: 제자리에 남는 엣지 블럭 자리. Z: 앞 엣지 블럭과 맞바뀌는 자리(오른쪽·왼쪽) */
  at?: Side;
}
const SIDE_NAME: Record<Side, string> = {
  f: "앞",
  r: "오른쪽",
  b: "뒤",
  l: "왼쪽",
};
/** 모서리 자리 번호 → 옆 */
const EDGE_SIDE: Side[] = ["r", "f", "l", "b"];

export function edgeFormLabel(e: EdgeForm): string {
  switch (e.kind) {
    case "none":
      return "엣지 맞음";
    case "h":
      return "H퍼뮤";
    case "z":
      return `Z퍼뮤(앞·${SIDE_NAME[e.at as Side]})`;
    case "ua":
      return `Ua퍼뮤(${SIDE_NAME[e.at as Side]})`;
    case "ub":
      return `Ub퍼뮤(${SIDE_NAME[e.at as Side]})`;
  }
}
const edgeFormId = (e: EdgeForm) => (e.at ? `${e.kind}-${e.at}` : e.kind);

const epllAlg = (id: string) =>
  TWO_LOOK_PLL.find((c) => c.id === id)?.algs[0] as string;

/** 엣지 꼴 12가지와 그 상태(COLL 공식을 친 뒤의 상태, 코너 블럭은 모두 제자리). 차례가 묶음 안 경우의 차례다 */
export const EDGE_FORMS: { form: EdgeForm; state: Ll }[] = (() => {
  const conj = (s: Ll, j: number) =>
    llMul(llMul(U_POW[j] as Ll, s), U_POW[(4 - j) % 4] as Ll);
  // 공식(과 뒤 윗면 돌리기)이 푸는 상태 가운데 코너 블럭이 모두 제자리인 것(사이트 Z퍼뮤 공식은 뒤에 U'가 더 든다)
  const solvedBy = (alg: string) => {
    const A = llOfAlg(alg);
    for (const u of U_POW) {
      const s = llInverse(llMul(A, u));
      if (s.cp.join("") === "0123" && cornersOriented(s)) return s;
    }
    throw new Error(`코너 블럭을 지키지 않는 엣지 자리 공식: ${alg}`);
  };
  const out: { form: EdgeForm; state: Ll }[] = [
    { form: { kind: "none" }, state: LL_SOLVED },
  ];
  out.push({ form: { kind: "h" }, state: solvedBy(epllAlg("2look-pll-h")) });
  const z = solvedBy(epllAlg("2look-pll-z"));
  const zs = [z, conj(z, 1)];
  for (const at of ["r", "l"] as const) {
    // 앞(UF, 1번 자리)에 든 엣지 블럭이 at 자리의 것
    const s = zs.find((q) => EDGE_SIDE[q.ep[1] as number] === at) as Ll;
    out.push({ form: { kind: "z", at }, state: s });
  }
  for (const kind of ["ua", "ub"] as const) {
    const base = solvedBy(epllAlg(`2look-pll-${kind}`));
    const all = [0, 1, 2, 3].map((j) => conj(base, j));
    for (const at of ["b", "r", "f", "l"] as const) {
      const s = all.find((q) => {
        const fixed = q.ep.findIndex((e, i) => e === i);
        return EDGE_SIDE[fixed] === at;
      }) as Ll;
      out.push({ form: { kind, at }, state: s });
    }
  }
  return out;
})();

/** COLL 모양 → ZBLL 묶음 글자, 배우는 차례(T·U → 나비넥타이 → H·파이 → 수네·안티수네) */
export const ZBLL_SHAPES: { coll: CollKey; letter: string }[] = [
  { coll: "coll-t", letter: "t" },
  { coll: "coll-u", letter: "u" },
  { coll: "coll-l", letter: "l" },
  { coll: "coll-h", letter: "h" },
  { coll: "coll-pi", letter: "p" },
  { coll: "coll-s", letter: "s" },
  { coll: "coll-as", letter: "a" },
];

/** 코너 자리 꼴: 코너 블럭이 서로 제자리(윗면만 돌리면 맞음)·대각선 둘 바뀜·이웃한 둘 바뀜 */
export type CornerPlace = "solved" | "diagonal" | "adjacent";
export function cornerPlace(a: Ll): CornerPlace {
  const perms = aufOrbit(a).map((s) => s.cp.join(""));
  if (perms.includes("0123")) return "solved";
  if (perms.includes("2103") || perms.includes("0321")) return "diagonal";
  return "adjacent";
}

export interface ZbllGroup {
  /** 「zbll-t3」: 모양 글자 + COLL 경우 이름의 번호 */
  key: string;
  coll: CollPick;
  place: CornerPlace;
  caseIds: string[];
}
export interface ZbllCase {
  /** 「zbll-t3-ua-b」 */
  id: string;
  group: string;
  /** 「T 모양 3 + Ua퍼뮤(뒤)」 */
  name: string;
  edge: EdgeForm;
  /** COLL 강 쥔 모양에서의 상태(이 상태에서 COLL 공식을 치면 `edge` 꼴이 남는다) */
  held: Ll;
  key: string;
}

const PLACE_ORDER: CornerPlace[] = ["solved", "diagonal", "adjacent"];

let zbll: { groups: ZbllGroup[]; cases: ZbllCase[] } | null = null;
/** ZBLL 묶음 40과 경우(배우는 차례) */
export function zbllCatalog(): { groups: ZbllGroup[]; cases: ZbllCase[] } {
  if (zbll) return zbll;
  const groups: ZbllGroup[] = [];
  const cases: ZbllCase[] = [];
  for (const { coll, letter } of ZBLL_SHAPES) {
    const picks = COLL_PICKS.filter((p) => p.lesson === coll).map((p) => {
      const P = llOfAlg(`${p.pre} ${p.alg}`);
      return { p, P, held: llInverse(P) };
    });
    picks.sort(
      (x, y) =>
        PLACE_ORDER.indexOf(cornerPlace(x.held)) -
        PLACE_ORDER.indexOf(cornerPlace(y.held)),
    );
    for (const { p, P, held } of picks) {
      const num = /(\d+)$/.exec(p.name)?.[1] ?? "";
      const key = `zbll-${letter}${num}`;
      const g: ZbllGroup = {
        key,
        coll: p,
        place: cornerPlace(held),
        caseIds: [],
      };
      const seen = new Set<string>();
      const invP = llInverse(P);
      for (const { form, state } of EDGE_FORMS) {
        const x = llMul(state, invP);
        const k = caseKey(x);
        if (seen.has(k)) continue;
        seen.add(k);
        const id = `${key}-${edgeFormId(form)}`;
        g.caseIds.push(id);
        cases.push({
          id,
          group: key,
          name: `${p.name} + ${edgeFormLabel(form)}`,
          edge: form,
          held: x,
          key: k,
        });
      }
      groups.push(g);
    }
  }
  zbll = { groups, cases };
  return zbll;
}

/** 경우 열쇠 → 거꾸로·거울 짝의 열쇠(거꾸로 = 공식을 거꾸로 치면 풀리는 경우, 거울 = 공식을 거울로 치면 풀리는 경우) */
export const inverseKey = (a: Ll): string => caseKey(llInverse(a));
export const mirrorKey = (a: Ll): string => caseKey(llMirror(a));

/**
 * 거꾸로·거울로 이어지는 경우끼리 묶은 무리(크기 1·2·4). 무리 하나에 공식 하나를 외우면 나머지는 그 공식의 거꾸로·거울로
 * 칠 수 있다
 */
export function pairFamilies(states: Map<string, Ll>): string[][] {
  const done = new Set<string>();
  const out: string[][] = [];
  for (const [k, s] of states) {
    if (done.has(k)) continue;
    const fam = new Set([
      k,
      inverseKey(s),
      mirrorKey(s),
      caseKey(llMirror(llInverse(s))),
    ]);
    for (const x of fam) done.add(x);
    out.push([...fam].sort());
  }
  return out;
}
