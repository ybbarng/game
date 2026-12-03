// ZBLL 472경우마다 가르칠 공식 하나를 고른다(docs/59 3-3절, docs/47 16-66). 탐색은 하지 않는다(몇 초).
// 입력: zbll-search.mjs가 만든 learn/zbll-candidates.json. 출력: learn/zbll-picks.json(learn/zbll-picks.ts가 읽음).
//
// 쓰는 법(apps/web에서): node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/zbll-picks.mjs
//
// 고르는 차례(거꾸로·거울 무리마다)
// 1. 앞에서 배운 공식 이어 치기(kind combo): 그 경우를 앞선 공식 하나, 또는 둘을 윗면 돌리기 하나로 이어 푸는 것(최단 + 4수
//    안). ZZ 해법 강에서 배운 공식(2단계·COLL)만 쓴 것, 하나짜리, B·D 면이 없는 것, 짧은 것 차례로 낫다.
// 2. 짝(kind pair): 무리 안 다른 경우의 고른 공식을 거꾸로·거울로 친 것. 이어 치기가 있는 경우가 무리에 있으면 그것에서,
//    없으면 3의 새 공식에서 만든다.
// 3. 새 공식(kind new): 무리에 이어 치기가 하나도 없으면 탐색 후보 가운데 하나를 사람이 치는 꼴로 옮겨 적어 무리 대표에 둔다.
//    옮겨 적기: B·D 면은 맞은편 두 층 돌리기(B → f, D → u)로, R·L은 r·l로 바꿔도 된다(바꾸면 큐브가 통째로 돌아간 셈이라
//    뒤의 수 이름이 바뀐다). 두 층 돌리기 수·끝에 남는 통째 돌리기가 적은 꼴을 고른다.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyMoves,
  parseMoves,
  solvedCube,
} from "../../../packages/cube-engine/src/index.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEARN = path.join(HERE, "../src/cube/learn");
const L = await import("../src/cube/learn/ll-cases.ts");
const K = await import("../src/cube/learn/zbll-known.ts");
const { invertAlg } = await import("../src/cube/learn/notation.ts");
const cand = JSON.parse(
  fs.readFileSync(path.join(LEARN, "zbll-candidates.json"), "utf8"),
);
const SLACK = 4;
const PRE = ["", "U", "U2", "U'"];

// ── 통째 돌리기 표(엔진으로 잰다) ──
const stateKey = (alg) =>
  Array.from(
    (alg.trim()
      ? applyMoves(3, solvedCube(3), parseMoves(3, alg))
      : solvedCube(3)
    ).perm,
  ).join(",");
const ROTS = ["", "x", "x2", "x'", "z", "z'"].flatMap((a) =>
  ["", "y", "y2", "y'"].map((b) => `${a} ${b}`.trim()),
);
const ROT_KEY = ROTS.map(stateKey);
const rotIndex = (alg) => {
  const i = ROT_KEY.indexOf(stateKey(alg));
  if (i < 0) throw new Error(`통째 돌리기가 아님: ${alg}`);
  return i;
};
const FACES = ["U", "R", "F", "D", "L", "B"];
const OPP = { U: "D", D: "U", R: "L", L: "R", F: "B", B: "F" };
/** 그 면을 도는 방향으로 큐브를 통째로 돌리는 것 */
const ROT_LIKE = { R: "x", L: "x'", U: "y", D: "y'", F: "z", B: "z'" };
const SUF = ["", "", "2", "'"];
const amountOf = (t) => (t.endsWith("2") ? 2 : t.endsWith("'") ? 3 : 1);
const rotPow = (r, k) =>
  k === 1
    ? r
    : k === 2
      ? `${r.replace("'", "")}2`
      : r.endsWith("'")
        ? r.slice(0, -1)
        : `${r}'`;
// conj[ρ][X] = 큐브가 ρ만큼 돌아간 채로 면 X(센터 기준)를 돌리려면 누를 이름 Y(ρ Y = X ρ)
const conj = ROTS.map((r) =>
  Object.fromEntries(
    FACES.map((X) => {
      const Y = FACES.find(
        (y) => stateKey(`${r} ${y}`) === stateKey(`${X} ${r}`),
      );
      if (!Y) throw new Error(`이름 바꿈을 못 찾음: ${r} ${X}`);
      return [X, Y];
    }),
  ),
);
const compose = ROTS.map((r) => {
  const out = {};
  for (const f of FACES)
    for (const k of [1, 2, 3]) {
      const g = rotPow(ROT_LIKE[f], k);
      out[g] = rotIndex(`${r} ${g}`);
    }
  return out;
});
const Y_POWERS = new Set(["", "y", "y2", "y'"].map((r) => rotIndex(r)));

/**
 * 면 돌리기 공식(센터 기준) → 사람이 치는 꼴. 두 층 돌리기 r·l은 1점, f·u는 3점, 끝에 남는 통째 돌리기는 y 계열 1점·그 밖 5점.
 * 쓰는 이름은 R U F L r l f u만(B·D는 늘 f·u로 바꿀 수 있다)
 */
function humanize(alg) {
  const toks = alg.split(/\s+/).filter(Boolean);
  // 최소 비용 경로: 상태 = 지금 통째로 돌아간 정도
  let best = new Map([[0, { cost: 0, out: [] }]]);
  for (const t of toks) {
    const X = t[0];
    const k = amountOf(t);
    const next = new Map();
    const put = (rho, cost, out) => {
      const cur = next.get(rho);
      if (!cur || cost < cur.cost) next.set(rho, { cost, out });
    };
    for (const [rho, s] of best) {
      const Y = conj[rho][X];
      if ("RUFL".includes(Y)) put(rho, s.cost, [...s.out, Y + SUF[k]]);
      const W = OPP[Y];
      if ("RLFU".includes(W) && "RLBD".includes(Y)) {
        // Y^k = (두 층 W)^k · (W 방향 통째 돌리기)^k
        const nr = compose[rho][rotPow(ROT_LIKE[W], k)];
        put(nr, s.cost + ("RL".includes(W) ? 1 : 3), [
          ...s.out,
          W.toLowerCase() + SUF[k],
        ]);
      }
    }
    best = next;
  }
  let pick = null;
  for (const [rho, s] of best) {
    const c = s.cost + (rho === 0 ? 0 : Y_POWERS.has(rho) ? 1 : 5);
    if (!pick || c < pick.cost) pick = { cost: c, alg: s.out.join(" ") };
  }
  return pick;
}

// ── 이어 치기(앞에서 배운 공식) ──
const U = L.llOfAlg("U");
const UP = [L.LL_SOLVED, U, L.llMul(U, U), L.llMul(L.llMul(U, U), U)];
const solved = (s) => L.llKey(s) === L.llKey(L.LL_SOLVED);
const preOf = (held, eff) => {
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 4; b++)
      if (solved(L.llMul(L.llMul(L.llMul(held, UP[a]), eff), UP[b]))) return a;
  return -1;
};
const joinAlgs = (parts) => {
  const out = [];
  const faceOf = (t) => t.replace(/['2]+$/, "");
  for (const t of parts.join(" ").split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (
      last &&
      faceOf(last) === faceOf(t) &&
      /^[URFDLBurfdlb]$/.test(faceOf(t))
    ) {
      const s = (amountOf(last) + amountOf(t)) % 4;
      out.pop();
      if (s !== 0) out.push(faceOf(t) + SUF[s]);
    } else out.push(t);
  }
  return out.join(" ");
};
const known = [];
const seenAlg = new Set();
for (const k of K.KNOWN_ALGS)
  for (const v of K.VARIANTS) {
    const ref = v ? `${k.id}:${v}` : k.id;
    const alg = K.refAlg(ref);
    if (seenAlg.has(alg) || !L.keepsCenters(alg)) continue;
    seenAlg.add(alg);
    known.push({
      ref,
      alg,
      len: K.htm(alg),
      basic: k.basic,
      eff: L.llOfAlg(alg),
    });
  }

const { cases } = L.zbllCatalog();
const byKey = new Map(cases.map((c) => [c.key, c]));
const optOf = (id) => cand.cases[id].opt;
const maxLen = Math.max(...cases.map((c) => optOf(c.id))) + SLACK;
const combos = new Map();
for (const A of known)
  for (const mid of [-1, 0, 1, 2, 3]) {
    const list = mid < 0 ? [null] : known;
    for (const B of list) {
      if (B && A.len + B.len + (mid ? 1 : 0) > maxLen + 2) continue;
      const eff = B ? L.llMul(L.llMul(A.eff, UP[mid]), B.eff) : A.eff;
      const c = byKey.get(L.caseKey(L.llInverse(eff)));
      if (!c) continue;
      const parts = B
        ? mid
          ? [A.alg, PRE[mid], B.alg]
          : [A.alg, B.alg]
        : [A.alg];
      const alg = joinAlgs(parts);
      const len = K.htm(alg);
      if (len > optOf(c.id) + SLACK) continue;
      const refs = B
        ? mid
          ? [A.ref, PRE[mid], B.ref]
          : [A.ref, B.ref]
        : [A.ref];
      const basic = A.basic && (!B || B.basic);
      const bd = K.usesBD(alg);
      // 점수: 낮을수록 낫다
      const score =
        (basic ? 0 : 20) + (bd ? 10 : 0) + (B ? 2 : 0) + (len - optOf(c.id));
      const cur = combos.get(c.id);
      if (!cur || score < cur.score)
        combos.set(c.id, {
          alg,
          refs: refs.join(" + "),
          len,
          basic,
          bd,
          score,
          pre: PRE[preOf(c.held, eff)],
        });
    }
  }

// ── 무리마다 고르기 ──
const families = L.pairFamilies(new Map(cases.map((c) => [c.key, c.held]))).map(
  (fam) =>
    fam
      .map((k) => byKey.get(k))
      .sort((a, b) => cases.indexOf(a) - cases.indexOf(b)),
);
const TRANSFORMS = [
  { name: "inverse", key: (h) => L.caseKey(L.llInverse(h)), alg: invertAlg },
  { name: "mirror", key: (h) => L.caseKey(L.llMirror(h)), alg: L.mirrorAlg },
  {
    name: "inverse-mirror",
    key: (h) => L.caseKey(L.llMirror(L.llInverse(h))),
    alg: (a) => invertAlg(L.mirrorAlg(a)),
  },
];
const relation = (from, to) =>
  TRANSFORMS.find((t) => t.key(from.held) === to.key);

const picks = {};
const setPenalty = {
  all: 2,
  RU: 0,
  LU: 0,
  RUF: 0,
  LUF: 0,
  RUL: 0,
  RUD: 1,
  LUD: 1,
};
for (const fam of families) {
  // 이어 치기가 있는 경우는 그것을 고른다(B·D가 있는 것은 뒤로)
  const withCombo = fam.filter((c) => combos.has(c.id) && !combos.get(c.id).bd);
  for (const c of withCombo) {
    const k = combos.get(c.id);
    picks[c.id] = {
      kind: "combo",
      alg: k.alg,
      pre: k.pre,
      refs: k.refs,
      basic: k.basic,
    };
  }
  let anchor = null;
  if (withCombo.length > 0) {
    anchor = withCombo.reduce((a, b) =>
      combos.get(b.id).score < combos.get(a.id).score ? b : a,
    );
  } else {
    // 새 공식: 무리 대표의 탐색 후보를 옮겨 적어 가장 나은 것
    const rep = fam[0];
    const opt = optOf(rep.id);
    let best = null;
    for (const [set, , alg] of cand.cases[rep.id].algs) {
      const h = humanize(alg);
      const len = K.htm(h.alg);
      const score = (len - opt) * 2 + h.cost + (setPenalty[set] ?? 2);
      if (!best || score < best.score) best = { alg: h.alg, score, set };
    }
    const pre = preOf(rep.held, L.llOfAlg(best.alg));
    if (pre < 0)
      throw new Error(`옮겨 적은 공식이 풀지 않음: ${rep.id} ${best.alg}`);
    picks[rep.id] = {
      kind: "new",
      alg: best.alg,
      pre: PRE[pre],
      set: best.set,
    };
    anchor = rep;
  }
  for (const c of fam) {
    if (picks[c.id]) continue;
    const t = relation(anchor, c);
    const alg = t.alg(picks[anchor.id].alg);
    const pre = preOf(c.held, L.llOfAlg(alg));
    if (pre < 0) throw new Error(`짝 공식이 풀지 않음: ${c.id} ${alg}`);
    picks[c.id] = {
      kind: "pair",
      alg,
      pre: PRE[pre],
      from: [anchor.id, t.name],
    };
  }
}

// 차례대로 쓰고 숫자를 낸다
const out = {};
for (const c of cases) {
  const p = picks[c.id];
  out[c.id] = { ...p, len: K.htm(p.alg), opt: optOf(c.id) };
}
const vals = Object.values(out);
const count = (f) => vals.filter(f).length;
const stats = {
  cases: vals.length,
  families: families.length,
  lenAverage: +(vals.reduce((s, v) => s + v.len, 0) / vals.length).toFixed(2),
  lenMax: Math.max(...vals.map((v) => v.len)),
  overOptHistogram: Object.fromEntries(
    [0, 1, 2, 3, 4].map((g) => [g, count((v) => v.len - v.opt === g)]),
  ),
  combo: count((v) => v.kind === "combo"),
  comboBasic: count((v) => v.kind === "combo" && v.basic),
  pairFromCombo: count(
    (v) => v.kind === "pair" && out[v.from[0]].kind === "combo",
  ),
  pairFromNew: count((v) => v.kind === "pair" && out[v.from[0]].kind === "new"),
  newAlgs: count((v) => v.kind === "new"),
  usesBD: count((v) => K.usesBD(v.alg)),
  usesWideFU: count((v) => /(^|\s)[fu]/.test(v.alg)),
  usesWideRL: count((v) => /(^|\s)[rl]/.test(v.alg)),
};
process.stderr.write(`${JSON.stringify(stats, null, 2)}\n`);
const file = path.join(LEARN, "zbll-picks.json");
fs.writeFileSync(
  file,
  `${JSON.stringify(
    {
      about:
        "scripts/zbll-picks.mjs가 고른 ZBLL 공식. kind: combo(앞에서 배운 공식 이어 치기, refs가 근거) · pair(from 경우의 공식을 거꾸로·거울로) · new(새로 외울 공식, 탐색 후보를 사람이 치는 꼴로 옮겨 적음). pre: COLL 강 쥔 모양에서 공식 앞 윗면 돌리기. len: 수(반 바퀴·두 층 돌리기 한 수, M 두 수). opt: 모든 면 돌리기 최단",
      stats,
      cases: out,
    },
    null,
    2,
  )}\n`,
);
execFileSync(
  path.join(HERE, "../../../node_modules/.bin/biome"),
  ["format", "--write", file],
  { stdio: "inherit" },
);
process.stderr.write(`썼다: ${file}\n`);
