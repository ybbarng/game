// ZBLL 472경우의 공식 후보를 엔진 탐색으로 만들어 자료 파일로 남긴다(docs/59 6절 2번, docs/47 16-65).
// 시험에 넣지 않는 오래 걸리는 탐색이다. 시험(`zbll-candidates.test.ts`)은 남긴 공식이 그 경우를 푸는지만 빠르게 본다.
//
// 쓰는 법(apps/web에서):
//   node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/zbll-search.mjs [경우 id 앞부분…]
//   - 거리 표는 처음 한 번 만들어 ZBLL_CACHE(기본: 운영체제 임시 폴더 zbll-tables-v1)에 둔다(약 220MB, 10초 안쪽).
//   - 무리마다 찾은 것도 같은 폴더 zbll-reps.json에 쌓아, 끊겨도 다시 돌리면 이어 간다.
//   - 일꾼 스레드 수는 ZBLL_WORKERS(기본 4). 이 맥은 함께 쓰니 코어 수(12)를 넘기지 않는다.
//   - 경우 id 앞부분을 주면 그 경우만 찾아 화면에 찍고 자료 파일은 쓰지 않는다(시간 재기용).
//
// 하는 일
// 1. 모든 면 돌리기(U R F D L B, 반 바퀴는 한 수)로 가장 짧은 공식 길이(최단)와 그 길이의 공식 몇 개. 공식 앞 윗면
//    돌리기(COLL 강 쥔 모양 기준)와 끝 윗면 돌리기는 수에 넣지 않는다. 마디 예산을 넘으면 최단을 「하한 이상」으로 적는다
//    (그 길이보다 짧은 공식은 없음을 다 찾아 확인한 길이).
// 2. 사람이 자주 쓰는 수 묶음(R·U, R·U·F, R·U·D, R·U·L)마다 그 묶음 안 가장 짧은 공식 몇 개(최단(또는 하한) + 4수 안만).
// 3. 앞에서 배운 공식(2단계 OLL·PLL, 전체 OLL·PLL, COLL)과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로 이어 그 경우를
//    푸는 것(+ 4수 안만). 「앞에서 배운 ○○와 △△를 이어 친 것」으로 가르칠 수 있는 후보다.
// 거꾸로·거울 무리(ZBLL 163)마다 대표 하나만 찾고, 나머지는 대표 공식의 거꾸로·거울로 만든다(길이가 같아 최단도 같다).
//
// 탐색: 조각 좌표(코너 블럭 여덟의 자리·방향, 엣지 블럭 여섯씩 두 무리의 자리·방향)의 거리 표 셋을 쓰는 IDA*(Korf 방식).
// 거리 표는 끝 윗면 돌리기 넷을 모두 출발점으로 잰다. 모든 면 돌리기로 잰 거리라 좁은 수 묶음 탐색에서도 쓸 수 있다.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from "node:worker_threads";
import { faceMoveCubies } from "../../../packages/cube-solver/src/cubie.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "../src/cube/learn/zbll-candidates.json");
const CACHE =
  process.env.ZBLL_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Number(process.env.ZBLL_WORKERS ?? 4);

const FACE = "URFDLB";
const moveName = (m) => FACE[(m / 3) | 0] + ["", "2", "'"][m % 3];
const MOVES = faceMoveCubies();
const PRE = ["", "U", "U2", "U'"];

/** 수 묶음(이름 → 쓰는 면) */
const SETS = { all: "URFDLB", RU: "RU", RUF: "RUF", RUD: "RUD", RUL: "RUL" };
const CAP_ALL = 6;
const CAP_SET = 4;
const SLACK = 4;
const BUDGET_ALL = 1e9;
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
function mul(a, b) {
  return {
    cp: b.cp.map((x) => a.cp[x]),
    co: b.cp.map((x, i) => (a.co[x] + b.co[i]) % 3),
    ep: b.ep.map((x) => a.ep[x]),
    eo: b.ep.map((x, i) => (a.eo[x] + b.eo[i]) % 2),
  };
}
const fromLl = (l) => ({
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
const U_POW = [SOLVED];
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
function loadOrBuild(name, n, build) {
  const file = path.join(CACHE, `${name}.bin`);
  if (fs.existsSync(file) && fs.statSync(file).size === n) {
    const t = shared(Uint8Array, n);
    const fd = fs.openSync(file, "r");
    fs.readSync(fd, t, 0, n, 0);
    fs.closeSync(fd);
    return t;
  }
  const t = build();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, t);
  return t;
}
function buildTables() {
  const mt = buildMoveTables();
  const { cpMove, coMove, posMove, flipMask } = mt;
  const T_C = loadOrBuild("corners", N_C, () =>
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
  const T_A = loadOrBuild("edges-a", N_E, () =>
    bfs(
      N_E,
      goals.map((g) => g[1]),
      edgeStep,
      "엣지 A",
    ),
  );
  const T_B = loadOrBuild("edges-b", N_E, () =>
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
function makeSearcher(tables) {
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
  /** 끝에 붙일 고정 수(감싼 꼴 탐색: 흐트러뜨린 수의 거꾸로). 비어 있으면 보통 탐색 */
  let suf = [];
  /** 고정 수를 이어 쳐 목표에 닿나 */
  function suffixGoal(cp, co, pa, oa, pb, ob) {
    for (const m of suf) {
      const ncp = cpMove[cp * 18 + m];
      const nco = coMove[co * 18 + m];
      const npa = posMove[pa * 18 + m];
      oa ^= flipMask[pa * 18 + m];
      const npb = posMove[pb * 18 + m];
      ob ^= flipMask[pb * 18 + m];
      cp = ncp;
      co = nco;
      pa = npa;
      pb = npb;
    }
    return isGoal(cp * N_CO + co, (pa << 6) | oa, (pb << 6) | ob);
  }

  // 마디 하나: 자식의 거리를 먼저 재서 넘는 자식은 부르지 않는다
  function dfs(g, bound, cp, co, pa, oa, pb, ob, prev) {
    nodes++;
    if (nodes > budget) {
      aborted = true;
      return;
    }
    const g1 = g + 1;
    const left = bound - g1;
    // 고정 수가 있으면 그만큼 더 칠 수 있다(거리 표는 목표까지 남은 수의 하한)
    const room = left + suf.length;
    const list = nextMoves[prev];
    const cp18 = cp * 18;
    const co18 = co * 18;
    const pa18 = pa * 18;
    const pb18 = pb * 18;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      // 끝 수는 U 면이 아니다(끝 윗면 돌리기는 수에 넣지 않는다). 고정 수가 있으면 그 첫 수와 같은 면이 아니다
      if (
        left === 0 &&
        (suf.length === 0 ? m < 3 : ((m / 3) | 0) === ((suf[0] / 3) | 0))
      )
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
          suf.length > 0
            ? suffixGoal(ncp, nco, npa, noa, npb, nob)
            : isGoal(c, a, b)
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
   * 감싼 꼴(흐트러뜨리기 X → 가운데 → X의 거꾸로) 탐색: 쥔 모양 x에서 앞 윗면 돌리기 넷 각각에 X를 친 상태부터, 가운데 길이
   * 1..maxMid 가운데 고정 수(X의 거꾸로)를 이어 쳐 다 맞는 것을 길이마다 maxCount개까지. 수는 수 번호(moveName)
   */
  function wrapped(x, faces, prefix, maxMid, maxCount, maxNodes) {
    setAllowed(faces);
    budget = maxNodes;
    nodes = 0;
    // 수 번호 m % 3: 0 한 번, 1 반 바퀴, 2 거꾸로 한 번 → 거꾸로는 2 - m % 3
    const inv = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));
    suf = prefix.map(inv).reverse();
    const out = [];
    try {
      for (let pre = 0; pre < 4; pre++) {
        let s = mul(x, U_POW[pre]);
        for (const m of prefix) s = mul(s, MOVES[m]);
        const [c, a, b] = coords(s);
        const cp = (c / N_CO) | 0;
        const last = (prefix[prefix.length - 1] / 3) | 0;
        for (let bound = 1; bound <= maxMid; bound++) {
          found = [];
          cap = maxCount;
          aborted = false;
          if (Math.max(T_C[c], T_A[a], T_B[b]) > bound + suf.length) continue;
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
            out.push({ pre, moves: [...prefix, ...p, ...suf] });
          if (nodes > budget) return { algs: out, nodes, aborted: true };
        }
      }
      return { algs: out, nodes, aborted: false };
    } finally {
      suf = [];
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

const algText = (moves) => moves.map(moveName).join(" ");

/** 무리 대표 하나 찾기 */
function solveRep(search, held) {
  const t0 = Date.now();
  const x = fromLl(held);
  const full = search(x, SETS.all, 0, 20, CAP_ALL, BUDGET_ALL);
  const base = full.len ?? full.lb;
  const algs = full.algs.map((a) => ["all", PRE[a.pre], algText(a.moves)]);
  const sets = { all: full.len ?? `≥${full.lb}` };
  let n = full.nodes;
  for (const [name, faces] of Object.entries(SETS)) {
    if (name === "all") continue;
    const s = search(x, faces, base, base + SLACK, CAP_SET, BUDGET_SET);
    n += s.nodes;
    sets[name] = s.len ?? (s.lb <= base + SLACK ? `≥${s.lb}` : null);
    for (const a of s.algs) algs.push([name, PRE[a.pre], algText(a.moves)]);
  }
  // 스스로 확인: 쥔 모양에서 앞 윗면 돌리기 + 공식 + 끝 윗면 돌리기로 다 맞는지
  for (const [, pre, alg] of algs) {
    let s = mul(x, U_POW[PRE.indexOf(pre)]);
    for (const t of alg.split(" "))
      s = mul(
        s,
        MOVES[FACE.indexOf(t[0]) * 3 + ["", "2", "'"].indexOf(t.slice(1))],
      );
    if (!U_POW.some((u) => JSON.stringify(u) === JSON.stringify(s)))
      throw new Error(`스스로 확인 실패: ${pre} ${alg}`);
  }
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

/**
 * 후보 늘리기(외우기 좋은 공식 고르기용, 2026-12-03 HQ 결정): R·U, R·U·F, R·U·L 묶음마다 그 묶음 최단부터 두 수 더 긴
 * 것까지(최단 + 4수 안) 길이마다 CAP_EXTRA개
 */
const EXTRA_SETS = ["RU", "RUF", "RUL"];
const CAP_EXTRA = 6;
const BUDGET_EXTRA = 3e7;
function solveExtra(search, held, base) {
  const x = fromLl(held);
  const algs = [];
  for (const name of EXTRA_SETS) {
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
  return algs;
}

// 다른 스크립트(zbll-memorable.mjs)가 탐색기만 불러 쓸 때는 이 파일의 일꾼·main을 돌리지 않는다
const IS_ENTRY =
  !!process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

export {
  algText,
  buildTables,
  FACE,
  fromLl,
  MOVES,
  makeSearcher,
  moveName,
  mul,
  PRE,
  U_POW,
};

if (!isMainThread) {
  if (workerData?.script === "search") startWorker();
} else if (IS_ENTRY) {
  await main();
}

function startWorker() {
  const search = makeSearcher(workerData.tables);
  parentPort.on("message", (job) => {
    if (job === null) process.exit(0);
    if (job.kind === "extra")
      parentPort.postMessage({
        id: job.id,
        extra: solveExtra(search, job.held, job.base),
      });
    else parentPort.postMessage({ id: job.id, r: solveRep(search, job.held) });
  });
  parentPort.postMessage({ ready: true });
}

async function main() {
  const { TWO_LOOK_OLL, TWO_LOOK_PLL } = await import(
    "../src/cube/learn/algs-2look.ts"
  );
  const { COLL_PICKS } = await import("../src/cube/learn/coll-picks.ts");
  const L = await import("../src/cube/learn/ll-cases.ts");
  const { invertAlg } = await import("../src/cube/learn/notation.ts");

  const t0 = Date.now();
  const tables = buildTables();
  const tablesSec = (Date.now() - t0) / 1000;
  process.stderr.write(`수 표·거리 표 준비 ${tablesSec.toFixed(1)}초\n`);

  const { cases } = L.zbllCatalog();
  const only = process.argv.slice(2);
  const targets = only.length
    ? cases.filter((c) => only.some((p) => c.id.startsWith(p)))
    : cases;
  const byKey = new Map(targets.map((c) => [c.key, c]));
  const families = L.pairFamilies(
    new Map(targets.map((c) => [c.key, c.held])),
  ).map((fam) => {
    const members = fam.map((k) => byKey.get(k)).filter(Boolean);
    members.sort((a, b) => cases.indexOf(a) - cases.indexOf(b));
    return members;
  });

  const checkpointFile = path.join(CACHE, "zbll-reps.json");
  const checkpoint = fs.existsSync(checkpointFile)
    ? JSON.parse(fs.readFileSync(checkpointFile, "utf8"))
    : {};
  const runPool = (jobs, onResult) =>
    new Promise((resolve, reject) => {
      if (jobs.length === 0) return resolve();
      let running = 0;
      const n = Math.min(WORKERS, jobs.length);
      for (let w = 0; w < n; w++) {
        const worker = new Worker(fileURLToPath(import.meta.url), {
          workerData: { tables, script: "search" },
        });
        running++;
        const giveJob = () => worker.postMessage(jobs.shift() ?? null);
        worker.on("message", (msg) => {
          if (msg.ready) return giveJob();
          onResult(msg);
          fs.writeFileSync(checkpointFile, JSON.stringify(checkpoint));
          giveJob();
        });
        worker.on("error", reject);
        worker.on("exit", () => {
          running--;
          if (running === 0) resolve();
        });
      }
    });
  const tSearch = Date.now();
  const todo = families.map((m) => m[0]).filter((rep) => !checkpoint[rep.id]);
  let done = families.length - todo.length;
  await runPool(
    todo.map((rep) => ({ id: rep.id, held: rep.held })),
    (msg) => {
      checkpoint[msg.id] = msg.r;
      done++;
      const r = msg.r;
      process.stderr.write(
        `무리 ${done}/${families.length} ${msg.id} 최단 ${r.opt ?? `≥${r.lb}`} ${JSON.stringify(r.sets)} 마디 ${r.nodes} ${r.seconds.toFixed(1)}초\n`,
      );
    },
  );
  const searchSec = (Date.now() - tSearch) / 1000;
  const tExtra = Date.now();
  const extraTodo = families
    .map((m) => m[0])
    .filter((rep) => !checkpoint[rep.id].extra);
  let extraDone = 0;
  await runPool(
    extraTodo.map((rep) => ({
      kind: "extra",
      id: rep.id,
      held: rep.held,
      base: checkpoint[rep.id].lb,
    })),
    (msg) => {
      checkpoint[msg.id].extra = msg.extra;
      extraDone++;
      process.stderr.write(
        `후보 늘리기 ${extraDone}/${extraTodo.length} ${msg.id} ${msg.extra.length}개\n`,
      );
    },
  );
  const extraSec = (Date.now() - tExtra) / 1000;

  // 무리 대표 → 모든 경우(거꾸로·거울)
  const MIRROR_SET = {
    all: "all",
    RU: "LU",
    RUF: "LUF",
    RUD: "LUD",
    RUL: "RUL",
  };
  const TRANSFORMS = [
    { name: "same", key: (h) => L.caseKey(h), alg: (a) => a, set: (s) => s },
    {
      name: "inverse",
      key: (h) => L.caseKey(L.llInverse(h)),
      alg: invertAlg,
      set: (s) => s,
    },
    {
      name: "mirror",
      key: (h) => L.caseKey(L.llMirror(h)),
      alg: L.mirrorAlg,
      set: (s) => MIRROR_SET[s],
    },
    {
      name: "inverse-mirror",
      key: (h) => L.caseKey(L.llMirror(L.llInverse(h))),
      alg: (a) => invertAlg(L.mirrorAlg(a)),
      set: (s) => MIRROR_SET[s],
    },
  ];
  const U = L.llOfAlg("U");
  const UP = [L.LL_SOLVED, U, L.llMul(U, U), L.llMul(L.llMul(U, U), U)];
  const solvedLl = (s) => L.llKey(s) === L.llKey(L.LL_SOLVED);
  /** 쥔 모양 held에서 효과 eff 앞에 칠 윗면 돌리기(없으면 -1) */
  const preOf = (held, eff) => {
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++)
        if (solvedLl(L.llMul(L.llMul(L.llMul(held, UP[a]), eff), UP[b])))
          return a;
    return -1;
  };

  const result = {};
  const baseOf = new Map();
  const reps = [];
  for (const members of families) {
    const rep = members[0];
    const r = checkpoint[rep.id];
    reps.push(r);
    for (const m of members) {
      const t = TRANSFORMS.find((tr) => tr.key(rep.held) === m.key);
      const algs = [];
      for (const [set, , alg] of r.algs) {
        const a = t.alg(alg);
        if (algs.some((x) => x[2] === a)) continue;
        const pre = preOf(m.held, L.llOfAlg(a));
        if (pre < 0) throw new Error(`옮긴 공식이 풀지 않음: ${m.id} ${a}`);
        algs.push([t.set(set), PRE[pre], a]);
      }
      const sets = Object.fromEntries(
        Object.entries(r.sets).map(([s, v]) => [t.set(s), v]),
      );
      baseOf.set(m.id, r.lb);
      result[m.id] = {
        opt: r.opt,
        ...(r.opt === null ? { lb: r.lb } : {}),
        ...(m === rep ? {} : { from: [rep.id, t.name] }),
        sets,
        algs,
        // 후보 늘리기는 무리 대표에만 둔다(짝은 고를 때 거꾸로·거울로 옮긴다, 자료 크기를 줄이려고)
        ...(m === rep && r.extra ? { extra: r.extra } : {}),
      };
    }
  }

  // 앞에서 배운 공식 이어 치기
  /** 반 바퀴는 한 수, 가운데 층(M·E·S)은 두 수, 큐브 돌리기는 0(모든 면 돌리기로 잰 최단과 같은 셈) */
  const htm = (alg) =>
    alg
      .split(/\s+/)
      .filter((t) => t && !/^[xyz]/.test(t))
      .reduce((n, t) => n + (/^[MES]/.test(t) ? 2 : 1), 0);
  /** 이어 붙인 곳에서 같은 면 수를 합친다(R' R → 없음, R R → R2) */
  const joinAlgs = (parts) => {
    const out = [];
    const amt = (t) =>
      t.endsWith("2") || t.endsWith("2'") ? 2 : t.endsWith("'") ? 3 : 1;
    const faceOf = (t) => t.replace(/['2]+$/, "");
    for (const t of parts.join(" ").split(/\s+/).filter(Boolean)) {
      const last = out[out.length - 1];
      if (
        last &&
        faceOf(last) === faceOf(t) &&
        /^[URFDLBurfdlb]w?$/.test(faceOf(t))
      ) {
        const s = (amt(last) + amt(t)) % 4;
        out.pop();
        if (s !== 0) out.push(faceOf(t) + ["", "", "2", "'"][s]);
      } else out.push(t);
    }
    return out.join(" ");
  };
  const known = [];
  const seen = new Set();
  const addKnown = (ref, alg) => {
    for (const [r2, a] of [
      [ref, alg],
      [`${ref}:거꾸로`, invertAlg(alg)],
      [`${ref}:거울`, L.mirrorAlg(alg)],
      [`${ref}:거울 거꾸로`, invertAlg(L.mirrorAlg(alg))],
    ]) {
      // 큐브를 돌린 채 끝나는 공식은 뒤에 이은 공식이 다른 쥔 모양에서 쳐지니 빼 둔다
      if (seen.has(a) || !L.keepsCenters(a)) continue;
      seen.add(a);
      known.push({ ref: r2, alg: a, len: htm(a), eff: L.llOfAlg(a) });
    }
  };
  // ZZ 강 공식(2단계·COLL)만(HQ 결정 2026-12-03). 고르기는 zbll-picks.mjs가 다시 하고, 여기서는 이어 치기가 있는
  // 무리를 가려 후보 늘리기를 그 밖의 무리에만 남긴다(자료 크기)
  for (const c of [...TWO_LOOK_OLL, ...TWO_LOOK_PLL]) addKnown(c.id, c.algs[0]);
  for (const p of COLL_PICKS) addKnown(p.id, p.alg);
  const tCombo = Date.now();
  const maxLen = Math.max(...baseOf.values()) + SLACK;
  const combos = new Map();
  const consider = (refs, parts, eff) => {
    const c = byKey.get(L.caseKey(L.llInverse(eff)));
    if (!c) return;
    const alg = joinAlgs(parts);
    // 고르기(zbll-picks.mjs)와 같은 기준: B·D 면을 쓰는 이어 치기는 세지 않는다
    if (htm(alg) > baseOf.get(c.id) + SLACK || /(^|\s)[BDbd]/.test(alg)) return;
    const list = combos.get(c.id) ?? [];
    if (list.some((x) => x[1] === alg)) return;
    list.push([PRE[preOf(c.held, eff)], alg, refs.join(" + ")]);
    combos.set(c.id, list);
  };
  for (const A of known) {
    if (A.len <= maxLen) consider([A.ref], [A.alg], A.eff);
    for (let mid = 0; mid < 4; mid++)
      for (const B of known) {
        // 이은 곳에서 수가 합쳐질 수 있어 두 수 넉넉히 거른다
        if (A.len + B.len + (mid ? 1 : 0) > maxLen + 2) continue;
        consider(
          mid ? [A.ref, PRE[mid], B.ref] : [A.ref, B.ref],
          mid ? [A.alg, PRE[mid], B.alg] : [A.alg, B.alg],
          L.llMul(L.llMul(A.eff, UP[mid]), B.eff),
        );
      }
  }
  for (const members of families)
    if (members.some((m) => combos.has(m.id)))
      delete result[members[0].id].extra;
  const comboSec = (Date.now() - tCombo) / 1000;

  const opts = Object.values(result).map((r) => r.opt ?? r.lb);
  const exact = Object.values(result).filter((r) => r.opt !== null).length;
  const hist = {};
  for (const r of Object.values(result)) {
    const k = r.opt === null ? `≥${r.lb}` : String(r.opt);
    hist[k] = (hist[k] ?? 0) + 1;
  }
  const stats = {
    cases: targets.length,
    families: families.length,
    exactOpt: exact,
    optAverageLowerBound: +(
      opts.reduce((s, x) => s + x, 0) / opts.length
    ).toFixed(2),
    optHistogram: hist,
    setReach: Object.fromEntries(
      Object.keys(SETS)
        .filter((s) => s !== "all")
        .map((s) => [
          s,
          reps.filter((r) => typeof r.sets[s] === "number").length,
        ]),
    ),
    casesWithBasicCombo: combos.size,
    repSecondsTotal: +reps.reduce((s, r) => s + r.seconds, 0).toFixed(1),
    repSecondsMax: +Math.max(...reps.map((r) => r.seconds)).toFixed(1),
    fullNodesTotal: reps.reduce((s, r) => s + r.fullNodes, 0),
    workers: WORKERS,
    tablesSeconds: +tablesSec.toFixed(1),
    searchWallSeconds: +searchSec.toFixed(1),
    extraAlgs: Object.values(result).reduce(
      (s, r) => s + (r.extra?.length ?? 0),
      0,
    ),
    extraWallSeconds: +extraSec.toFixed(1),
    comboSeconds: +comboSec.toFixed(1),
  };
  process.stderr.write(`${JSON.stringify(stats, null, 2)}\n`);

  if (only.length === 0) {
    const data = {
      about:
        "scripts/zbll-search.mjs가 만든 ZBLL 공식 후보. algs: [수 묶음, 공식 앞 윗면 돌리기(COLL 강 쥔 모양 기준), 공식]. extra: 무리 대표에만, ZZ 강 공식 이어 치기가 없는 무리의 후보 늘리기(R·U, R·U·F, R·U·L 묶음 최단부터 두 수 더 긴 것까지, 꼴은 algs와 같음). 이어 치기는 zbll-picks.mjs가 고른다. opt: 모든 면 돌리기 최단(반 바퀴 한 수, 앞뒤 윗면 돌리기 뺌), 탐색 예산을 넘으면 null이고 lb가 하한. sets: 수 묶음마다 하한 + 4수 안 가장 짧은 길이(≥n은 예산을 넘어 n보다 짧은 것은 없음만 확인, null은 + 4수 안에 없음). from: 이 경우를 만든 무리 대표와 바꿈(거꾸로·거울)",
      stats,
      cases: result,
    };
    fs.writeFileSync(OUT, `${JSON.stringify(data, null, 2)}\n`);
    // 저장소 형식 검사(biome)와 같은 꼴로
    execFileSync(
      path.join(HERE, "../../../node_modules/.bin/biome"),
      ["format", "--write", OUT],
      {
        stdio: "inherit",
      },
    );
    process.stderr.write(`썼다: ${OUT}\n`);
  }
}
