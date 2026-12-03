// 마지막 층 공식 탐색의 공통 부분(docs/47 16-65·16-72). ZBLL(`zbll-search.mjs`)과 1LLL(`ll1-search.mjs`)이 함께 쓴다.
// 시험에 넣지 않는 오래 걸리는 탐색이다.
//
// 하는 일(무리 대표 하나마다, `solveRep`)
// 1. 모든 면 돌리기(U R F D L B, 반 바퀴는 한 수)로 가장 짧은 공식 길이(최단)와 그 길이의 공식 몇 개. 공식 앞 윗면
//    돌리기(쥔 모양 기준)와 끝 윗면 돌리기는 수에 넣지 않는다. 마디 예산을 넘으면 최단을 「하한 이상」으로 적는다
//    (그 길이보다 짧은 공식은 없음을 다 찾아 확인한 길이).
// 2. 사람이 자주 쓰는 수 묶음(R·U, R·U·F, R·U·D, R·U·L)마다 그 묶음 안 가장 짧은 공식 몇 개(최단(또는 하한) + 4수 안만).
// 후보 늘리기(`solveExtra`): R·U, R·U·F, R·U·L 묶음마다 그 묶음 최단부터 두 수 더 긴 것까지(최단 + 4수 안) 길이마다 몇 개.
//
// 탐색: 조각 좌표(코너 블럭 여덟의 자리·방향, 엣지 블럭 여섯씩 두 무리의 자리·방향)의 거리 표 셋을 쓰는 IDA*(Korf 방식).
// 거리 표는 끝 윗면 돌리기 넷을 모두 출발점으로 잰다. 모든 면 돌리기로 잰 거리라 좁은 수 묶음 탐색에서도 쓸 수 있다.
// 거리 표는 처음 한 번 만들어 캐시 폴더에 둔다(약 220MB, 10초 안쪽).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { faceMoveCubies } from "../../../packages/cube-solver/src/cubie.ts";

export const FACE = "URFDLB";
export const moveName = (m) => FACE[(m / 3) | 0] + ["", "2", "'"][m % 3];
export const MOVES = faceMoveCubies();
export const PRE = ["", "U", "U2", "U'"];

/** 수 묶음(이름 → 쓰는 면) */
export const SETS = {
  all: "URFDLB",
  RU: "RU",
  RUF: "RUF",
  RUD: "RUD",
  RUL: "RUL",
  RUFL: "RUFL",
  RUFD: "RUFD",
};
/** 무리 대표 탐색에서 보는 수 묶음(ZBLL 기본). 엣지 블럭을 뒤집어야 하는 1LLL은 F가 든 묶음만 쓴다(R·U·L·D는 못 뒤집는다) */
export const REP_SETS = ["RU", "RUF", "RUD", "RUL"];
export const EXTRA_SETS = ["RU", "RUF", "RUL"];
const CAP_ALL = 6;
const CAP_SET = 4;
export const SLACK = 4;
const BUDGET_ALL = Number(process.env.LL_BUDGET_ALL ?? 1e9);
const BUDGET_SET = 6e7;

// ── 좌표 ──
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function rankPerm8(p) {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    let c = 0;
    for (let j = i + 1; j < 8; j++) if (p[j] < p[i]) c++;
    r += c * FACT[7 - i];
  }
  return r;
}
function unrankPerm8(r) {
  const avail = [0, 1, 2, 3, 4, 5, 6, 7];
  const p = [];
  for (let i = 0; i < 8; i++) {
    const f = FACT[7 - i];
    const c = Math.floor(r / f);
    r -= c * f;
    p.push(avail.splice(c, 1)[0]);
  }
  return p;
}
const coCode = (co) => {
  let r = 0;
  for (let i = 0; i < 7; i++) r = r * 3 + co[i];
  return r;
};
function coDecode(r) {
  const co = new Array(8).fill(0);
  let s = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = r % 3;
    s += co[i];
    r = Math.floor(r / 3);
  }
  co[7] = (3 - (s % 3)) % 3;
  return co;
}
function rankTuple6(t) {
  let used = 0;
  let r = 0;
  for (let i = 0; i < 6; i++) {
    let c = t[i];
    for (let q = 0; q < t[i]; q++) if (used & (1 << q)) c--;
    r = r * (12 - i) + c;
    used |= 1 << t[i];
  }
  return r;
}
function unrankTuple6(r) {
  const cs = new Array(6);
  for (let i = 5; i >= 0; i--) {
    const base = 12 - i;
    cs[i] = r % base;
    r = Math.floor(r / base);
  }
  const avail = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  return cs.map((c) => avail.splice(c, 1)[0]);
}
const N_CP = 40320;
const N_CO = 2187;
const N_POS = 665280;
const N_C = N_CP * N_CO;
const N_E = N_POS * 64;

// ── 큐브 상태(조각 표현)와 좌표 ──
const SOLVED = {
  cp: [0, 1, 2, 3, 4, 5, 6, 7],
  co: [0, 0, 0, 0, 0, 0, 0, 0],
  ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};
export function mul(a, b) {
  return {
    cp: b.cp.map((x) => a.cp[x]),
    co: b.cp.map((x, i) => (a.co[x] + b.co[i]) % 3),
    ep: b.ep.map((x) => a.ep[x]),
    eo: b.ep.map((x, i) => (a.eo[x] + b.eo[i]) % 2),
  };
}
export const fromLl = (l) => ({
  cp: [...l.cp, 4, 5, 6, 7],
  co: [...l.co, 0, 0, 0, 0],
  ep: [...l.ep, 4, 5, 6, 7, 8, 9, 10, 11],
  eo: [...l.eo, 0, 0, 0, 0, 0, 0, 0, 0],
});
const SET_A = [0, 1, 2, 3, 4, 5];
const SET_B = [6, 7, 8, 9, 10, 11];
function edgeCoord(c, set) {
  const t = [];
  let ori = 0;
  set.forEach((piece, i) => {
    const p = c.ep.indexOf(piece);
    t.push(p);
    ori |= c.eo[p] << i;
  });
  return rankTuple6(t) * 64 + ori;
}
const coords = (c) => [
  rankPerm8(c.cp) * N_CO + coCode(c.co),
  edgeCoord(c, SET_A),
  edgeCoord(c, SET_B),
];
export const U_POW = [SOLVED];
for (let i = 1; i < 4; i++) U_POW.push(mul(U_POW[i - 1], MOVES[0]));
const goals = U_POW.map(coords);

// ── 수 표·거리 표(주 스레드가 만들어 일꾼과 나눠 쓴다) ──
const shared = (Ctor, n) =>
  new Ctor(new SharedArrayBuffer(n * Ctor.BYTES_PER_ELEMENT));

function buildMoveTables() {
  const cpMove = shared(Int32Array, N_CP * 18);
  for (let r = 0; r < N_CP; r++) {
    const cp = unrankPerm8(r);
    for (let m = 0; m < 18; m++)
      cpMove[r * 18 + m] = rankPerm8(MOVES[m].cp.map((x) => cp[x]));
  }
  const coMove = shared(Int32Array, N_CO * 18);
  for (let r = 0; r < N_CO; r++) {
    const co = coDecode(r);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      coMove[r * 18 + m] = coCode(M.cp.map((x, q) => (co[x] + M.co[q]) % 3));
    }
  }
  // 엣지 블럭: 자리 p에 있던 조각이 수 m 뒤 가는 자리와 뒤집힘
  const dest = new Int8Array(18 * 12);
  const flip = new Int8Array(18 * 12);
  for (let m = 0; m < 18; m++)
    for (let q = 0; q < 12; q++) {
      dest[m * 12 + MOVES[m].ep[q]] = q;
      flip[m * 12 + MOVES[m].ep[q]] = MOVES[m].eo[q];
    }
  const posMove = shared(Int32Array, N_POS * 18);
  const flipMask = shared(Uint8Array, N_POS * 18);
  const t2 = new Array(6);
  for (let r = 0; r < N_POS; r++) {
    const t = unrankTuple6(r);
    for (let m = 0; m < 18; m++) {
      let mask = 0;
      for (let i = 0; i < 6; i++) {
        t2[i] = dest[m * 12 + t[i]];
        mask |= flip[m * 12 + t[i]] << i;
      }
      posMove[r * 18 + m] = rankTuple6(t2);
      flipMask[r * 18 + m] = mask;
    }
  }
  return { cpMove, coMove, posMove, flipMask };
}

function bfs(n, sources, step, label) {
  const t = shared(Uint8Array, n).fill(255);
  let count = 0;
  for (const s of sources)
    if (t[s] === 255) {
      t[s] = 0;
      count++;
    }
  for (let d = 0; count < n; d++) {
    let next = 0;
    for (let i = 0; i < n; i++) if (t[i] === d) next += step(i, t, d + 1);
    if (next === 0) break;
    count += next;
    process.stderr.write(`  ${label} 거리 ${d + 1}: ${next}\n`);
  }
  return t;
}
function loadOrBuild(cache, name, n, build) {
  const file = path.join(cache, `${name}.bin`);
  if (fs.existsSync(file) && fs.statSync(file).size === n) {
    const t = shared(Uint8Array, n);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, t, 0, n, 0);
    fs.closeSync(fd);
    return t;
  }
  const t = build();
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(file, t);
  return t;
}
/** 수 표와 거리 표(거리 표는 캐시 폴더에서 읽거나 만들어 둔다) */
export function buildTables(cache) {
  const mt = buildMoveTables();
  const { cpMove, coMove, posMove, flipMask } = mt;
  const T_C = loadOrBuild(cache, "corners", N_C, () =>
    bfs(
      N_C,
      goals.map((g) => g[0]),
      (i, t, d) => {
        const cp = (i / N_CO) | 0;
        const co = i - cp * N_CO;
        let k = 0;
        for (let m = 0; m < 18; m++) {
          const j = cpMove[cp * 18 + m] * N_CO + coMove[co * 18 + m];
          if (t[j] === 255) {
            t[j] = d;
            k++;
          }
        }
        return k;
      },
      "코너",
    ),
  );
  const edgeStep = (i, t, d) => {
    const p = i >> 6;
    const o = i & 63;
    let k = 0;
    for (let m = 0; m < 18; m++) {
      const j = (posMove[p * 18 + m] << 6) | (o ^ flipMask[p * 18 + m]);
      if (t[j] === 255) {
        t[j] = d;
        k++;
      }
    }
    return k;
  };
  const T_A = loadOrBuild(cache, "edges-a", N_E, () =>
    bfs(
      N_E,
      goals.map((g) => g[1]),
      edgeStep,
      "엣지 A",
    ),
  );
  const T_B = loadOrBuild(cache, "edges-b", N_E, () =>
    bfs(
      N_E,
      goals.map((g) => g[2]),
      edgeStep,
      "엣지 B",
    ),
  );
  return { ...mt, T_C, T_A, T_B };
}

// ── IDA*(일꾼) ──
/** 일꾼 하나의 탐색기(`search`, 감싼 꼴 탐색 `search.wrapped`). zbll-memorable.mjs처럼 제 일꾼을 띄우는 스크립트도 쓴다 */
export function makeSearcher(tables) {
  const { cpMove, coMove, posMove, flipMask, T_C, T_A, T_B } = tables;
  let nodes = 0;
  let budget = 0;
  let found = [];
  let cap = 0;
  let aborted = false;
  const path_ = new Int8Array(32);
  /** 앞 수의 면(처음은 U 면으로 두어 첫 수가 U가 아니게) → 다음에 둘 수 있는 수(같은 면 금지, 맞은편 면은 한 차례로만) */
  let nextMoves = [];
  const setAllowed = (faces) => {
    const ok = [];
    for (const f of faces) {
      const k = FACE.indexOf(f);
      ok.push(k * 3, k * 3 + 1, k * 3 + 2);
    }
    nextMoves = [0, 1, 2, 3, 4, 5].map((prev) =>
      Int32Array.from(
        ok.filter((m) => {
          const face = (m / 3) | 0;
          return face !== prev && !(face % 3 === prev % 3 && face < prev);
        }),
      ),
    );
  };
  const isGoal = (c, a, b) =>
    goals.some((q) => q[0] === c && q[1] === a && q[2] === b);
  /**
   * 감싼 꼴 탐색의 가운데: 끝 수가 이 면이 아니고(뒤에 X의 거꾸로가 이어진다), 윗면 돌리기 없이 정확히 다 맞아야 한다.
   * -1이면 보통 탐색(끝 수는 U 면이 아니고 끝 윗면 돌리기 넷 가운데 하나로 맞으면 된다)
   */
  let banLast = -1;
  const [G0C, G0A, G0B] = goals[0];

  // 마디 하나: 자식의 거리를 먼저 재서 넘는 자식은 부르지 않는다
  function dfs(g, bound, cp, co, pa, oa, pb, ob, prev) {
    nodes++;
    if (nodes > budget) {
      aborted = true;
      return;
    }
    const g1 = g + 1;
    const left = bound - g1;
    const room = left;
    const list = nextMoves[prev];
    const cp18 = cp * 18;
    const co18 = co * 18;
    const pa18 = pa * 18;
    const pb18 = pb * 18;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      // 끝 수는 U 면이 아니다(끝 윗면 돌리기는 수에 넣지 않는다). 감싼 꼴 가운데면 뒤에 이을 수와 같은 면이 아니다
      if (left === 0 && (banLast < 0 ? m < 3 : ((m / 3) | 0) === banLast))
        continue;
      const ncp = cpMove[cp18 + m];
      const nco = coMove[co18 + m];
      const c = ncp * N_CO + nco;
      if (T_C[c] > room) continue;
      const npa = posMove[pa18 + m];
      const noa = oa ^ flipMask[pa18 + m];
      const a = (npa << 6) | noa;
      if (T_A[a] > room) continue;
      const npb = posMove[pb18 + m];
      const nob = ob ^ flipMask[pb18 + m];
      const b = (npb << 6) | nob;
      if (T_B[b] > room) continue;
      path_[g] = m;
      if (left === 0) {
        if (
          banLast >= 0 ? c === G0C && a === G0A && b === G0B : isGoal(c, a, b)
        ) {
          found.push(Array.from(path_.subarray(0, g1)));
          if (found.length >= cap) {
            aborted = true;
            return;
          }
        }
        continue;
      }
      dfs(g1, bound, ncp, nco, npa, noa, npb, nob, (m / 3) | 0);
      if (aborted) return;
    }
  }

  /**
   * 상태 x(쥔 모양)의 공식: 앞 윗면 돌리기 넷에서 시작해 길이 from..to 가운데 처음 찾은 길이의 공식들.
   * 예산을 넘으면 len 없이 lb(그보다 짧은 공식이 없음을 다 확인한 길이)를 돌려준다
   */
  /**
   * 감싼 꼴(흐트러뜨리기 X → 가운데 M → X의 거꾸로) 탐색: 쥔 모양 x에서 [앞 윗면 돌리기 U^a] X M X′ [끝 윗면 돌리기 U^c]로 다
   * 맞는 공식. x·U^a·X·M·X′·U^c = 맞춤이면 M은 상태 X′·U^-c·x·U^a·X를 윗면 돌리기 없이 정확히 맞추는 수이니, 그 상태 16가지
   * (a, c)를 뿌리로 보통 IDA*를 돌린다(고정 수를 끝에 붙여 맞는지 보면 거리 표 하한에 그 수만큼 여유를 줘야 해 마디가 수백 배였다,
   * docs/47 16-75). 가운데 길이 1..maxMid를 짧은 것부터, 길이마다 maxCount개까지. 수는 수 번호(moveName)
   */
  function wrapped(x, faces, prefix, maxMid, maxCount, maxNodes) {
    setAllowed(faces);
    budget = maxNodes;
    nodes = 0;
    // 수 번호 m % 3: 0 한 번, 1 반 바퀴, 2 거꾸로 한 번 → 거꾸로는 2 - m % 3
    const inv = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));
    const suf = prefix.map(inv).reverse();
    const last = (prefix[prefix.length - 1] / 3) | 0;
    const roots = [];
    for (let pre = 0; pre < 4; pre++)
      for (let post = 0; post < 4; post++) {
        let s = SOLVED;
        for (const m of suf) s = mul(s, MOVES[m]);
        s = mul(mul(mul(s, U_POW[(4 - post) % 4]), x), U_POW[pre]);
        for (const m of prefix) s = mul(s, MOVES[m]);
        roots.push({ pre, c: coords(s) });
      }
    const out = [];
    banLast = (suf[0] / 3) | 0;
    try {
      for (let bound = 1; bound <= maxMid; bound++) {
        let got = 0;
        for (const r of roots) {
          found = [];
          cap = maxCount - got;
          aborted = false;
          const [c, a, b] = r.c;
          if (Math.max(T_C[c], T_A[a], T_B[b]) > bound) continue;
          const cp = (c / N_CO) | 0;
          dfs(
            0,
            bound,
            cp,
            c - cp * N_CO,
            a >> 6,
            a & 63,
            b >> 6,
            b & 63,
            last,
          );
          for (const p of found)
            out.push({ pre: r.pre, moves: [...prefix, ...p, ...suf] });
          got += found.length;
          if (nodes > budget) return { algs: out, nodes, aborted: true };
          if (got >= maxCount) break;
        }
      }
      return { algs: out, nodes, aborted: false };
    } finally {
      banLast = -1;
    }
  }

  const search = function search(
    x,
    faces,
    from,
    to,
    maxCount,
    maxNodes,
    span = 0,
  ) {
    setAllowed(faces);
    budget = maxNodes;
    nodes = 0;
    const roots = U_POW.map((u, pre) => ({ pre, c: coords(mul(x, u)) }));
    // span > 0: 처음 찾은 길이부터 span수 더 긴 것까지 길이마다 maxCount개씩 모은다(후보 늘리기)
    const all = [];
    let first = null;
    for (let bound = from; bound <= to; bound++) {
      if (first !== null && bound > first + span) break;
      const out = [];
      for (const r of roots) {
        found = [];
        cap = maxCount - out.length;
        aborted = false;
        const [c, a, b] = r.c;
        if (Math.max(T_C[c], T_A[a], T_B[b]) > bound) continue;
        const cp = (c / N_CO) | 0;
        dfs(0, bound, cp, c - cp * N_CO, a >> 6, a & 63, b >> 6, b & 63, 0);
        for (const p of found) out.push({ pre: r.pre, moves: p });
        if (nodes > budget || out.length >= maxCount) break;
      }
      if (span > 0) {
        if (out.length > 0 && first === null) first = bound;
        all.push(...out.slice(0, maxCount));
        if (nodes > budget) break;
        continue;
      }
      if (out.length > 0)
        return { len: bound, algs: out.slice(0, maxCount), nodes };
      if (nodes > budget) return { len: null, lb: bound, algs: [], nodes };
    }
    if (span > 0) return { len: first, algs: all, nodes };
    return { len: null, lb: to + 1, algs: [], nodes };
  };
  search.wrapped = wrapped;
  return search;
}

export const algText = (moves) => moves.map(moveName).join(" ");

// ── 감싼 꼴(흐트러뜨리기 X → 가운데 → X의 거꾸로) 탐색, docs/47 16-71·16-75 ──
const variantsOf = (f) => [f, `${f}2`, `${f}'`];
const invName = (t) =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;
const moveIdx = (name) =>
  FACE.indexOf(name[0]) * 3 + ["", "2", "'"].indexOf(name.slice(1));

/**
 * 앞 수 X 목록. basic: R·L·F로 시작하는 두 수 전부와 「a b a′」 꼴 세 수(b는 U도, 135가지).
 * wide: basic에 R·L·F로 시작하는 세 수 전부를 더한다(이웃한 수는 다른 면, 뒷면·아랫면 없음)
 */
export function wrapPrefixes(mode = "basic") {
  const out = [];
  const seen = new Set();
  const add = (p) => {
    const k = p.join(" ");
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  for (const f of "RLF")
    for (const a of variantsOf(f))
      for (const g of "RLFU") {
        if (g === f) continue;
        for (const b of variantsOf(g)) {
          add([a, b]);
          if (!a.endsWith("2")) add([a, b, invName(a)]);
        }
      }
  if (mode === "wide")
    for (const p of [...out])
      if (p.length === 2)
        for (const h of "RLFU") {
          if (h === p[1][0]) continue;
          for (const c of variantsOf(h)) add([...p, c]);
        }
  return out;
}

/** 감싼 꼴 일 하나: 쥔 모양 held에서 [앞 윗면 돌리기] X 가운데 X′ */
function solveWrapped(search, job) {
  const r = search.wrapped(
    fromLl(job.held),
    job.faces,
    job.prefix.map(moveIdx),
    job.maxMid,
    job.cap,
    job.budget,
  );
  const algs = r.algs.map((a) => [PRE[a.pre], algText(a.moves)]);
  for (const [pre, alg] of algs)
    if (!solvesHeld(fromLl(job.held), pre, alg))
      throw new Error(`스스로 확인 실패: ${pre} ${alg}`);
  return { algs, nodes: r.nodes, aborted: r.aborted };
}

/** 쥔 모양 x에서 앞 윗면 돌리기 + 공식 + 끝 윗면 돌리기로 다 맞는가 */
function solvesHeld(x, pre, alg) {
  let s = mul(x, U_POW[PRE.indexOf(pre)]);
  for (const t of alg.split(" "))
    s = mul(
      s,
      MOVES[FACE.indexOf(t[0]) * 3 + ["", "2", "'"].indexOf(t.slice(1))],
    );
  return U_POW.some((u) => JSON.stringify(u) === JSON.stringify(s));
}

/** 무리 대표 하나 찾기 */
function solveRep(search, held, repSets = REP_SETS) {
  const t0 = Date.now();
  const x = fromLl(held);
  const full = search(x, SETS.all, 0, 20, CAP_ALL, BUDGET_ALL);
  const base = full.len ?? full.lb;
  const algs = full.algs.map((a) => ["all", PRE[a.pre], algText(a.moves)]);
  const sets = { all: full.len ?? `≥${full.lb}` };
  let n = full.nodes;
  for (const name of repSets) {
    const s = search(x, SETS[name], base, base + SLACK, CAP_SET, BUDGET_SET);
    n += s.nodes;
    sets[name] = s.len ?? (s.lb <= base + SLACK ? `≥${s.lb}` : null);
    for (const a of s.algs) algs.push([name, PRE[a.pre], algText(a.moves)]);
  }
  // 스스로 확인
  for (const [, pre, alg] of algs)
    if (!solvesHeld(x, pre, alg))
      throw new Error(`스스로 확인 실패: ${pre} ${alg}`);
  return {
    opt: full.len,
    lb: full.len ?? full.lb,
    sets,
    algs,
    nodes: n,
    fullNodes: full.nodes,
    seconds: (Date.now() - t0) / 1000,
  };
}

/** 후보 늘리기(외우기 좋은 공식 고르기용, 2026-12-03 HQ 결정) */
const CAP_EXTRA = 6;
const BUDGET_EXTRA = 3e7;
function solveExtra(search, held, base, extraSets = EXTRA_SETS) {
  const x = fromLl(held);
  const algs = [];
  for (const name of extraSets) {
    const s = search(
      x,
      SETS[name],
      base,
      base + SLACK,
      CAP_EXTRA,
      BUDGET_EXTRA,
      2,
    );
    for (const a of s.algs) algs.push([name, PRE[a.pre], algText(a.moves)]);
  }
  for (const [, pre, alg] of algs)
    if (!solvesHeld(x, pre, alg))
      throw new Error(`스스로 확인 실패: ${pre} ${alg}`);
  return algs;
}

/**
 * 일꾼 workers개로 일을 나눠 돌린다. 일: { kind: "rep" | "extra", id, held, base? } 또는 감싼 꼴
 * { kind: "wrapped", key, held, faces, prefix, maxMid, cap, budget }. 결과가 올 때마다 onResult({ id, r }, { id, extra } 또는
 * { key, algs, nodes, aborted }). 일꾼은 이 파일을 다시 띄운 스레드다(부모의 --import 설정을 물려받는다)
 */
export function runPool(tables, workers, jobs, onResult) {
  return new Promise((resolve, reject) => {
    if (jobs.length === 0) return resolve();
    let running = 0;
    const n = Math.min(workers, jobs.length);
    for (let w = 0; w < n; w++) {
      const worker = new Worker(fileURLToPath(import.meta.url), {
        workerData: { llSearchTables: tables },
      });
      running++;
      const giveJob = () => worker.postMessage(jobs.shift() ?? null);
      worker.on("message", (msg) => {
        if (msg.ready) return giveJob();
        onResult(msg);
        giveJob();
      });
      worker.on("error", reject);
      worker.on("exit", () => {
        running--;
        if (running === 0) resolve();
      });
    }
  });
}

/**
 * 감싼 꼴 일들을 돌리고 진행을 checkpointFile에 쌓는다(키마다 { algs, aborted, nodes }, 끊겨도 다시 돌리면 남은 일만).
 * 이미 기록된 키의 일은 건너뛴다. 진행 파일은 몇 초마다 쓴다(일이 많아 매번 쓰면 느리다)
 */
export async function runWrappedJobs(tables, workers, jobs, checkpointFile) {
  const checkpoint = fs.existsSync(checkpointFile)
    ? JSON.parse(fs.readFileSync(checkpointFile, "utf8"))
    : {};
  // 예산에서 멈췄던 일은 예산을 늘려 다시 돌리면 다시 한다(기록에 예산이 없으면 처음 쓴 400만)
  const todo = jobs.filter((j) => {
    const r = checkpoint[j.key];
    return !r || (r.aborted && (r.budget ?? 4e6) < j.budget);
  });
  const total = jobs.length;
  let done = total - todo.length;
  process.stderr.write(`일 ${todo.length}개 남음(모두 ${total})\n`);
  const save = () => {
    const tmp = `${checkpointFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(checkpoint));
    fs.renameSync(tmp, checkpointFile);
  };
  const t0 = Date.now();
  let lastWrite = Date.now();
  const budgetOf = new Map(todo.map((j) => [j.key, j.budget]));
  await runPool(tables, workers, todo, (msg) => {
    checkpoint[msg.key] = {
      algs: msg.algs,
      aborted: msg.aborted,
      nodes: msg.nodes,
      budget: budgetOf.get(msg.key),
    };
    done++;
    if (Date.now() - lastWrite > 5000) {
      save();
      lastWrite = Date.now();
      process.stderr.write(
        `${done}/${total} ${((Date.now() - t0) / 1000).toFixed(0)}초 (${msg.key} ${msg.algs.length}개)\n`,
      );
    }
  });
  save();
  return { checkpoint, seconds: (Date.now() - t0) / 1000 };
}

if (!isMainThread && workerData?.llSearchTables) {
  const search = makeSearcher(workerData.llSearchTables);
  parentPort.on("message", (job) => {
    if (job === null) process.exit(0);
    if (job.kind === "wrapped")
      parentPort.postMessage({ key: job.key, ...solveWrapped(search, job) });
    else if (job.kind === "extra")
      parentPort.postMessage({
        id: job.id,
        extra: solveExtra(search, job.held, job.base, job.sets),
      });
    else
      parentPort.postMessage({
        id: job.id,
        r: solveRep(search, job.held, job.sets),
      });
  });
  parentPort.postMessage({ ready: true });
}
