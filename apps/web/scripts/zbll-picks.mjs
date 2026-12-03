// ZBLL 472경우마다 가르칠 공식 하나를 고른다(docs/59 3-3절, docs/47 16-66). 탐색은 하지 않는다(10초 남짓).
// 입력: zbll-search.mjs가 만든 learn/zbll-candidates.json. 출력: learn/zbll-picks.json(learn/zbll-picks.ts가 읽음).
//
// 쓰는 법(apps/web에서): node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/zbll-picks.mjs
//
// 고르는 차례(거꾸로·거울 무리마다, HQ 결정 2026-12-03)
// 1. 이어 치기(kind combo): ZZ 해법 강에서 배운 공식(2단계 OLL·PLL, COLL)과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로
//    이어 그 경우를 푸는 것(최단 + 4수 안). 하나짜리·짧은 것 차례로 낫다. 전체 OLL·PLL(CFOP 강)은 ZZ로 오는 사람이 배우지
//    않았으니 쓰지 않는다(1LLL에서는 써도 된다). 거꾸로·거울은 이어 치기를 이어 치기로 옮기니 무리는 모두 이어 치기이거나
//    하나도 없다.
// 2. 이어 치기가 없는 무리는 새 공식(kind new) 하나를 고르고 나머지는 그 거꾸로·거울(kind pair)로 친다. 새 공식 후보는
//    ① 탐색 후보를 사람이 치는 꼴로 옮겨 적은 것 ② 앞에서 배운 공식을 짧은 수로 감싼 것(흐트러뜨리고 → 배운 공식 → 되돌리기,
//    엔진으로 그 경우를 푸는지 봄)이다. 덩어리로 나뉘고 되풀이가 보이는 것, F2·L2 같은 반 바퀴가 적은 것을 먼저
//    (zbll-chunks.ts `memoCost`). 길이는 최단 + 4수 안.
//    옮겨 적기: B·D 면은 맞은편 두 층 돌리기(B → f, D → u)로, R·L은 r·l로 바꿔도 된다(바꾸면 큐브가 통째로 돌아간 셈이라
//    뒤의 수 이름이 바뀐다). 엔진으로 잰 통째 돌리기 24가지 표 위에서 두 층 돌리기·끝에 남는 통째 돌리기가 적은 꼴을 고른다.
// 공식마다 덩어리(zbll-chunks.ts `chunkAlg`, 이어 치기는 그 근거)를 자료로 남긴다.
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
const C = await import("../src/cube/learn/zbll-chunks.ts");
const { invertAlg } = await import("../src/cube/learn/notation.ts");
const { obj } = await import("../src/lib/josa.ts");
const cand = JSON.parse(
  fs.readFileSync(path.join(LEARN, "zbll-candidates.json"), "utf8"),
);
// ③ zbll-memorable.mjs가 찾은 감싼 꼴(앞 수 X → 가운데 → X의 거꾸로) 후보. 없으면 비어 있다
const wrapsFile = path.join(LEARN, "zbll-wraps.json");
const wraps = fs.existsSync(wrapsFile)
  ? JSON.parse(fs.readFileSync(wrapsFile, "utf8")).cases
  : {};
const SLACK = 4;
const PRE = ["", "U", "U2", "U'"];
const t0 = Date.now();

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

/** 면 돌리기 공식(센터 기준) → 사람이 치는 꼴. r·l 1점, f·u 3점, 끝에 남는 통째 돌리기 y 계열 1점·그 밖 5점 */
function humanize(alg) {
  const toks = alg.split(/\s+/).filter(Boolean);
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

// ── LL 셈 도우미 ──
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

// ZZ 강 공식(2단계·COLL)과 그 거꾸로·거울
const known = [];
const seenAlg = new Set();
// 바꿈 차례를 바깥에 둔다: 같은 수인 공식이 여럿이면 바꾸지 않은 공식 이름이 먼저 잡는다(안티수네 공식의 거꾸로 = 수네 공식)
for (const v of K.VARIANTS)
  for (const k of K.KNOWN_ALGS.filter((x) => x.basic)) {
    const ref = v ? `${k.id}:${v}` : k.id;
    const alg = K.refAlg(ref);
    if (seenAlg.has(alg) || !L.keepsCenters(alg)) continue;
    seenAlg.add(alg);
    known.push({ ref, alg, len: K.htm(alg), eff: L.llOfAlg(alg) });
  }

const { cases } = L.zbllCatalog();
const byKey = new Map(cases.map((c) => [c.key, c]));
const optOf = (id) => cand.cases[id].opt;
const maxLen = Math.max(...cases.map((c) => optOf(c.id))) + SLACK;

// ── 1. 이어 치기 ──
const combos = new Map();
for (const A of known)
  for (const mid of [-1, 0, 1, 2, 3]) {
    for (const B of mid < 0 ? [null] : known) {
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
      if (len > optOf(c.id) + SLACK || K.usesBD(alg)) continue;
      const refs = B
        ? mid
          ? [A.ref, PRE[mid], B.ref]
          : [A.ref, B.ref]
        : [A.ref];
      const score = (B ? 2 : 0) + (len - optOf(c.id));
      const cur = combos.get(c.id);
      if (!cur || score < cur.score)
        combos.set(c.id, {
          alg,
          refs,
          len,
          score,
          pre: PRE[preOf(c.held, eff)],
        });
    }
  }
const tCombo = (Date.now() - t0) / 1000;

// ── 2. 새 공식 후보: 앞에서 배운 공식을 짧은 수로 감싼 것 ──
const SETUP_MOVES = [
  "R",
  "R'",
  "R2",
  "L",
  "L'",
  "L2",
  "F",
  "F'",
  "F2",
  "U",
  "U'",
  "U2",
];
const setups = [];
for (const a of SETUP_MOVES.slice(0, 9)) {
  setups.push(a);
  for (const b of SETUP_MOVES) if (b[0] !== a[0]) setups.push(`${a} ${b}`);
}
const wrapped = new Map();
for (const S of setups)
  for (const k of known)
    for (let m = 0; m < 4; m++) {
      const alg = joinAlgs([S, PRE[m], k.alg, invertAlg(S)]);
      let eff;
      try {
        eff = L.llOfAlg(alg);
      } catch {
        continue; // 아래 두 층을 흐트러뜨린 채 끝남
      }
      const c = byKey.get(L.caseKey(L.llInverse(eff)));
      if (!c || K.htm(alg) > optOf(c.id) + SLACK) continue;
      const list = wrapped.get(c.id) ?? [];
      if (!list.includes(alg)) list.push(alg);
      wrapped.set(c.id, list);
    }
const tWrap = (Date.now() - t0) / 1000;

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
const comboChunks = (refs) =>
  refs.map((r) =>
    PRE.includes(r)
      ? { moves: r, kind: "auf", say: "윗면을 돌려요." }
      : {
          moves: K.refAlg(r),
          kind: "known",
          ref: r,
          say: `앞에서 배운 ${obj(K.refName(r))} 쳐요.`,
        },
  );

const picks = {};
for (const fam of families) {
  if (fam.every((c) => combos.has(c.id))) {
    for (const c of fam) {
      const k = combos.get(c.id);
      picks[c.id] = {
        kind: "combo",
        alg: k.alg,
        pre: k.pre,
        refs: k.refs.join(" + "),
        chunks: comboChunks(k.refs),
      };
    }
    continue;
  }
  // 새 공식: 무리 안 모든 경우의 후보(옮겨 적은 탐색 공식·감싼 꼴) 가운데 외우기 가장 좋은 것
  let best = null;
  const rep = fam[0];
  for (const c of fam) {
    const opt = optOf(c.id);
    // 대표에만 있는 늘린 후보는 대표 → 이 경우의 거꾸로·거울로 옮긴다
    const toC = c === rep ? (a) => a : relation(rep, c).alg;
    const pool = [
      ...cand.cases[c.id].algs.map(([set, , alg]) => ({
        alg: humanize(alg).alg,
        from: set,
      })),
      ...(cand.cases[rep.id].extra ?? []).map(([set, , alg]) => ({
        alg: humanize(toC(alg)).alg,
        from: `${set}+`,
      })),
      ...(wrapped.get(c.id) ?? []).map((alg) => ({ alg, from: "wrap" })),
      // 감싼 꼴 탐색은 무리의 한 경우에서 찾았으니 그 경우 → 이 경우의 거꾸로·거울로 옮긴다(감싼 꼴은 그대로 남는다)
      ...fam.flatMap((m) =>
        (wraps[m.id] ?? []).map(([, alg]) => ({
          alg: humanize(m === c ? alg : relation(m, c).alg(alg)).alg,
          from: "conj",
        })),
      ),
    ];
    for (const p of pool) {
      if (
        K.htm(p.alg) > opt + SLACK ||
        K.usesBD(p.alg) ||
        !L.keepsCenters(p.alg)
      )
        continue;
      const cost = C.memoCost(p.alg, opt);
      // 짜임(흐트러뜨리고 되돌리기·되풀이)이 보이고 F·L 반 바퀴가 둘 이하인 후보를 먼저(고정 규칙 1절: 가장 짧은 것보다
      // 외우기 좋은 것, 길이는 최단 + 4수 안). 같은 갈래 안에서는 외우기 점수
      const shaped =
        C.hasShape(C.chunkAlg(p.alg)) &&
        p.alg.split(" ").filter((m) => /^[FLfl]2/.test(m)).length <= 2;
      if (
        !best ||
        (shaped && !best.shaped) ||
        (shaped === best.shaped &&
          (cost < best.cost ||
            (cost === best.cost && K.htm(p.alg) < K.htm(best.alg))))
      )
        best = { ...p, cost, c, shaped };
    }
  }
  // 새 공식은 외우기 점수가 같은 한 배우는 차례가 가장 앞선 경우에 둔다(짝이 「앞에서 익힌」 경우의 공식에서 만들어지게).
  // 거울로 옮기면 R이 L이 되어 점수가 나빠지는 무리는 그대로 둔다
  for (const c of fam) {
    if (c === best.c) break;
    const alg = relation(best.c, c).alg(best.alg);
    if (C.memoCost(alg, optOf(c.id)) <= best.cost) {
      best = { ...best, alg, c };
      break;
    }
  }
  // 새 공식은 외우기 점수가 같은 한 배우는 차례가 가장 앞선 경우에 둔다(짝이 「앞에서 익힌」 경우의 공식에서 만들어지게).
  // 거울로 옮기면 R이 L이 되어 점수가 나빠지는 무리는 그대로 둔다
  for (const c of fam) {
    if (c === best.c) break;
    const alg = relation(best.c, c).alg(best.alg);
    if (C.memoCost(alg, optOf(c.id)) <= best.cost) {
      best = { ...best, alg, c };
      break;
    }
  }
  const anchor = best.c;
  const pre = preOf(anchor.held, L.llOfAlg(best.alg));
  if (pre < 0)
    throw new Error(`고른 공식이 풀지 않음: ${anchor.id} ${best.alg}`);
  picks[anchor.id] = {
    kind: "new",
    alg: best.alg,
    pre: PRE[pre],
    source: best.from,
    chunks: C.chunkAlg(best.alg),
  };
  for (const c of fam) {
    if (picks[c.id]) continue;
    const t = relation(anchor, c);
    const alg = t.alg(best.alg);
    const p = preOf(c.held, L.llOfAlg(alg));
    if (p < 0) throw new Error(`짝 공식이 풀지 않음: ${c.id} ${alg}`);
    picks[c.id] = {
      kind: "pair",
      alg,
      pre: PRE[p],
      from: [anchor.id, t.name],
      chunks: C.chunkAlg(alg),
    };
  }
}

// 차례대로 쓰고 숫자를 낸다
const out = {};
for (const c of cases) {
  const p = picks[c.id];
  // 공식 뒤 윗면 돌리기(쥔 모양에서 pre + 공식 다음 다 맞게)
  const eff = L.llMul(
    L.llMul(c.held, UP[PRE.indexOf(p.pre)]),
    L.llOfAlg(p.alg),
  );
  const post = [0, 1, 2, 3].find((b) => solved(L.llMul(eff, UP[b])));
  if (post === undefined) throw new Error(`다 맞지 않음: ${c.id}`);
  out[c.id] = { ...p, post: PRE[post], len: K.htm(p.alg), opt: optOf(c.id) };
}
const vals = Object.values(out);
const count = (f) => vals.filter(f).length;
const newOnes = vals.filter((v) => v.kind === "new");
const shaped = (v) => C.hasShape(v.chunks);
const stats = {
  cases: vals.length,
  families: families.length,
  lenAverage: +(vals.reduce((s, v) => s + v.len, 0) / vals.length).toFixed(2),
  lenMax: Math.max(...vals.map((v) => v.len)),
  overOptHistogram: Object.fromEntries(
    [0, 1, 2, 3, 4].map((g) => [g, count((v) => v.len - v.opt === g)]),
  ),
  combo: count((v) => v.kind === "combo"),
  newAlgs: newOnes.length,
  pair: count((v) => v.kind === "pair"),
  newFromWrap: newOnes.filter((v) => v.source === "wrap").length,
  newShaped: newOnes.filter(shaped).length,
  newRestMovesAverage: +(
    newOnes.reduce((s, v) => s + C.restMoves(v.chunks), 0) / newOnes.length
  ).toFixed(2),
  newHalfTurnsFLBD: newOnes.reduce(
    (s, v) =>
      s + v.alg.split(" ").filter((m) => /^[FLBDflbdu]2/.test(m)).length,
    0,
  ),
  usesBD: count((v) => K.usesBD(v.alg)),
  usesWideFU: count((v) => /(^|\s)[fu]/.test(v.alg)),
  seconds: {
    combos: tCombo,
    wrapped: +(tWrap - tCombo).toFixed(1),
    total: +((Date.now() - t0) / 1000).toFixed(1),
  },
};
process.stderr.write(`${JSON.stringify(stats, null, 2)}\n`);
// 공식 훈련·해법 화면이 처음부터 쓰는 작은 자료(경우마다 [고른 공식, 갈래]). 나머지(덩어리·근거)는 강·열람 표를 열 때만
// zbll-picks.json을 불러온다(docs/47 16-68)
// 작은 자료의 갈래는 강에서 보이는 갈래다: 원 공식이 배우는 차례에서 뒤에 나오는 짝(거울로 옮기면 왼손 공식이 되어 남긴
// 네 무리)은 강에서 새 공식으로 가르치니 「new」로 적는다(강 요약의 갈래 수가 시연과 맞게)
const learnAt = new Map(cases.map((c, i) => [c.id, i]));
const shownKind = (id, v) =>
  v.kind === "pair" && learnAt.get(v.from[0]) > learnAt.get(id)
    ? "new"
    : v.kind;
const slim = path.join(LEARN, "zbll-algs.json");
fs.writeFileSync(
  slim,
  `${JSON.stringify(Object.fromEntries(Object.entries(out).map(([id, v]) => [id, [v.alg, shownKind(id, v)]])))}\n`,
);
execFileSync(
  path.join(HERE, "../../../node_modules/.bin/biome"),
  ["format", "--write", slim],
  { stdio: "inherit" },
);
const file = path.join(LEARN, "zbll-picks.json");
fs.writeFileSync(
  file,
  `${JSON.stringify(
    {
      about:
        "scripts/zbll-picks.mjs가 고른 ZBLL 공식. kind: combo(ZZ 강 공식 이어 치기, refs가 근거) · pair(from 경우의 공식을 거꾸로·거울로) · new(새로 외울 공식, source: 탐색한 수 묶음 또는 wrap(앞에서 배운 공식을 감싼 꼴)). pre: COLL 강 쥔 모양에서 공식 앞 윗면 돌리기. len: 수(반 바퀴·두 층 돌리기 한 수, M 두 수). opt: 모든 면 돌리기 최단. chunks: 덩어리와 설명",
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
