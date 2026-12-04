// 1LLL 가운데 ZBLL을 알면 남는 3,422경우마다 가르칠 공식 하나를 고른다(docs/59 4-2절, docs/47 16-72). 탐색은 하지 않는다.
// 입력: ll1-search.mjs가 만든 learn/ll1-candidates/*.json. 출력: learn/ll1-picks/<묶음>.json(learn/ll1-picks.ts가 묶음마다
// 열 때 불러온다)과 learn/ll1-picks/stats.json.
//
// 쓰는 법(apps/web에서): node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/ll1-picks.mjs
//   - LL1_CHECKPOINT=<ll1-reps.json 경로>를 주면 후보 파일 대신 탐색 중간 기록에서 끝난 무리만 골라 숫자만 찍는다(시험용, LL1_WRITE=1이면 그 일부로 자료 파일도 쓴다).
//
// 고르는 차례(거꾸로·거울 무리마다, ZBLL 고르기와 같은 기준, docs/59 3-3절)
// 1. 이어 치기(kind combo): 앞에서 배운 공식과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로 이어 그 경우를 푸는 것(최단 +
//    4수 안, B·D 면 없음). 1LLL은 CFOP 학습자라 2단계 OLL·PLL, COLL에 더해 CFOP 전체 OLL·PLL도 앞에서 배운 공식이고(HQ 결정
//    2026-12-03), 1LLL 강이 ZBLL 강을 함께 쓰니 ZBLL 고른 공식 472도 앞에서 배운 공식이다. 하나짜리·짧은 것 차례로 낫다.
// 2. 이어 치기가 없는 무리는 새 공식(kind new) 하나를 고르고 나머지는 그 거꾸로·거울(kind pair)로 친다. 새 공식 후보는
//    ① 탐색 후보를 사람이 치는 꼴로 옮겨 적은 것 ② 앞에서 배운 공식을 짧은 수로 감싼 것 ③ ll1-memorable.mjs가 찾은 감싼 꼴
//    (앞 수 X → 가운데 → X의 거꾸로, learn/ll1-wraps.json, 무리의 다른 경우로 거꾸로·거울로 옮겨 넣음)이다. 짜임(흐트러뜨리고
//    되돌리기·되풀이, `hasShape`)이 보이고 F·L 반 바퀴가 둘 이하인 후보를 먼저, 같은 갈래 안에서는 외우기 점수(zbll-chunks.ts
//    `memoCost`, 앞에서 배운 공식 범위는 ll1)로 고른다(고정 규칙 1절 「가장 짧은 것보다 외우기 좋은 것」, docs/47 16-75). 최단(하한) + 4수 안.
// 덩어리는 자료에 두지 않는다(ll1-picks.ts가 근거·공식에서 다시 나눈다, 자료 크기).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { humanize, joinAlgs } from "./alg-humanize.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEARN = path.join(HERE, "../src/cube/learn");
const L = await import("../src/cube/learn/ll-cases.ts");
const C1 = await import("../src/cube/learn/ll1-cases.ts");
const K = await import("../src/cube/learn/zbll-known.ts");
const Ch = await import("../src/cube/learn/zbll-chunks.ts");
const { invertAlg } = await import("../src/cube/learn/notation.ts");
const SLACK = 4;
const PRE = ["", "U", "U2", "U'"];
const t0 = Date.now();
// ③ ll1-memorable.mjs가 찾은 감싼 꼴 후보. 없으면 비어 있다
const wrapsFile = path.join(LEARN, "ll1-wraps.json");
const wraps = fs.existsSync(wrapsFile)
  ? JSON.parse(fs.readFileSync(wrapsFile, "utf8")).cases
  : {};
/** 짜임이 보이고 F·L 반 바퀴가 둘 이하인가(고르기에서 먼저 볼 갈래) */
const halfFL = (alg) => alg.split(" ").filter((m) => /^[FLfl]2/.test(m)).length;
const isShaped = (alg) =>
  Ch.hasShape(Ch.chunkAlg(alg, "ll1")) && halfFL(alg) <= 2;

// ── 후보 읽기(무리 대표만 있다) ──
const repData = new Map();
const CHECKPOINT = process.env.LL1_CHECKPOINT;
if (CHECKPOINT) {
  for (const [id, r] of Object.entries(
    JSON.parse(fs.readFileSync(CHECKPOINT, "utf8")),
  ))
    repData.set(id, r);
} else {
  for (const b of C1.LL1_BUNDLES) {
    const d = JSON.parse(
      fs.readFileSync(path.join(LEARN, "ll1-candidates", `${b.short}.json`)),
    );
    for (const [id, r] of Object.entries(d.families)) repData.set(id, r);
  }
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

// 앞에서 배운 공식(2단계·COLL·CFOP 전체 OLL·PLL)과 그 거꾸로·거울
const known = [];
const seenAlg = new Set();
for (const k of K.KNOWN_ALGS)
  for (const v of K.VARIANTS) {
    const ref = v ? `${k.id}:${v}` : k.id;
    const alg = K.refAlg(ref);
    if (seenAlg.has(alg) || !L.keepsCenters(alg)) continue;
    seenAlg.add(alg);
    known.push({ ref, alg, len: K.htm(alg), eff: L.llOfAlg(alg) });
  }

const { cases } = C1.ll1Catalog();
const order = new Map(cases.map((c, i) => [c.id, i]));
const byKey = new Map(cases.map((c) => [c.key, c]));
const families = L.pairFamilies(new Map(cases.map((c) => [c.key, c.held])))
  .map((fam) =>
    fam
      .map((k) => byKey.get(k))
      .sort((a, b) => order.get(a.id) - order.get(b.id)),
  )
  .filter((fam) => repData.has(fam[0].id));
const repOf = new Map();
for (const fam of families) for (const c of fam) repOf.set(c.id, fam[0].id);
const caseOf = new Map(cases.map((c) => [c.id, c]));
/** 경우의 최단(예산을 넘은 무리는 하한) */
const baseOf = (id) => {
  const r = repData.get(repOf.get(id));
  // 후보 파일은 최단이 정해지면 lb를 두지 않는다(탐색 중간 기록은 늘 둔다)
  const b = r.opt ?? r.lb;
  if (typeof b !== "number") throw new Error(`최단·하한 없음: ${id}`);
  return b;
};
const optOf = (id) => repData.get(repOf.get(id)).opt;
const maxLen = Math.max(...families.map((f) => baseOf(f[0].id))) + SLACK;

// ── 1. 이어 치기 ──
const combos = new Map();
for (const A of known)
  for (const mid of [-1, 0, 1, 2, 3]) {
    for (const B of mid < 0 ? [null] : known) {
      if (B && A.len + B.len + (mid ? 1 : 0) > maxLen + 2) continue;
      const eff = B ? L.llMul(L.llMul(A.eff, UP[mid]), B.eff) : A.eff;
      const c = byKey.get(L.caseKey(L.llInverse(eff)));
      if (!c || !repOf.has(c.id)) continue;
      const parts = B
        ? mid
          ? [A.alg, PRE[mid], B.alg]
          : [A.alg, B.alg]
        : [A.alg];
      const alg = joinAlgs(parts);
      const len = K.htm(alg);
      if (len > baseOf(c.id) + SLACK || K.usesBD(alg)) continue;
      const refs = B
        ? mid
          ? [A.ref, PRE[mid], B.ref]
          : [A.ref, B.ref]
        : [A.ref];
      const score = (B ? 2 : 0) + (len - baseOf(c.id));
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
process.stderr.write(`이어 치기 ${combos.size}경우 ${tCombo.toFixed(1)}초\n`);

// ── 2. 새 공식 후보: 앞에서 배운 공식을 짧은 수로 감싼 것 ──
const SETUP_MOVES = ["R", "R'", "R2", "L", "L'", "L2", "F", "F'", "F2"];
const SECOND = [...SETUP_MOVES, "U", "U'", "U2"];
const setups = [];
for (const a of SETUP_MOVES) {
  setups.push(a);
  for (const b of SECOND) if (b[0] !== a[0]) setups.push(`${a} ${b}`);
}
const wrapped = new Map();
for (const S of setups)
  for (const k of known)
    for (let m = 0; m < 4; m++) {
      const alg = joinAlgs([S, PRE[m], k.alg, invertAlg(S)]);
      if (K.htm(alg) > maxLen) continue;
      let eff;
      try {
        eff = L.llOfAlg(alg);
      } catch {
        continue; // 아래 두 층을 흐트러뜨린 채 끝남
      }
      const c = byKey.get(L.caseKey(L.llInverse(eff)));
      if (!c || !repOf.has(c.id) || K.htm(alg) > baseOf(c.id) + SLACK) continue;
      const list = wrapped.get(c.id) ?? [];
      if (!list.includes(alg)) list.push(alg);
      wrapped.set(c.id, list);
    }
const tWrap = (Date.now() - t0) / 1000;
process.stderr.write(`감싼 꼴 ${wrapped.size}경우 ${tWrap.toFixed(1)}초\n`);

// ── 무리마다 고르기 ──
const TRANSFORMS = [
  { name: "same", key: (h) => L.caseKey(h), alg: (a) => a },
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
for (const fam of families) {
  if (fam.every((c) => combos.has(c.id))) {
    for (const c of fam) {
      const k = combos.get(c.id);
      picks[c.id] = {
        kind: "combo",
        alg: k.alg,
        pre: k.pre,
        refs: k.refs.join(" + "),
      };
    }
    continue;
  }
  // 새 공식: 무리 안 모든 경우의 후보 가운데 외우기 가장 좋은 것
  const rep = fam[0];
  const r = repData.get(rep.id);
  const opt = baseOf(rep.id);
  let best = null;
  for (const c of fam) {
    const toC = relation(rep, c).alg;
    const pool = [
      ...r.algs.map(([set, , alg]) => ({
        alg: humanize(toC(alg)).alg,
        from: set,
      })),
      ...(r.extra ?? []).map(([set, , alg]) => ({
        alg: humanize(toC(alg)).alg,
        from: `${set}+`,
      })),
      ...(wrapped.get(c.id) ?? []).map((alg) => ({ alg, from: "wrap" })),
      // 감싼 꼴 탐색은 무리의 한 경우에서 찾았으니 그 경우 → 이 경우의 거꾸로·거울로 옮긴다(감싼 꼴은 그대로 남는다)
      ...fam.flatMap((m) =>
        (wraps[m.id] ?? []).map(([, alg]) => ({
          alg: humanize(relation(m, c).alg(alg)).alg,
          from: "conj",
        })),
      ),
      // 이어 치기가 무리 일부에만 있으면 그것도 새 공식 후보다(짝으로 옮기면 덩어리 이름은 잃는다)
      ...(combos.has(c.id)
        ? [{ alg: combos.get(c.id).alg, from: "combo" }]
        : []),
    ];
    for (const p of pool) {
      if (
        K.htm(p.alg) > opt + SLACK ||
        K.usesBD(p.alg) ||
        !L.keepsCenters(p.alg)
      )
        continue;
      const cost = Ch.memoCost(p.alg, opt, Ch.chunkAlg(p.alg, "ll1"));
      const shaped = isShaped(p.alg);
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
  if (!best) throw new Error(`후보 없음: ${rep.id}`);
  const anchor = best.c;
  const pre = preOf(anchor.held, L.llOfAlg(best.alg));
  if (pre < 0)
    throw new Error(`고른 공식이 풀지 않음: ${anchor.id} ${best.alg}`);
  picks[anchor.id] = {
    kind: "new",
    alg: best.alg,
    pre: PRE[pre],
    source: best.from,
  };
  for (const c of fam) {
    if (picks[c.id]) continue;
    const t = relation(anchor, c);
    const alg = t.alg(best.alg);
    const p = preOf(c.held, L.llOfAlg(alg));
    if (p < 0) throw new Error(`짝 공식이 풀지 않음: ${c.id} ${alg}`);
    picks[c.id] = { kind: "pair", alg, pre: PRE[p], from: [anchor.id, t.name] };
  }
}

// ── 숫자 ──
const out = {};
for (const c of cases) {
  const p = picks[c.id];
  if (!p) continue;
  const opt = optOf(c.id);
  out[c.id] = {
    ...p,
    len: K.htm(p.alg),
    opt,
    ...(opt === null ? { lb: baseOf(c.id) } : {}),
  };
}
const statsOf = (vals, fams) => {
  const count = (f) => vals.filter(f).length;
  const newOnes = vals.filter((v) => v.kind === "new");
  const base = (v) => v.opt ?? v.lb;
  return {
    cases: vals.length,
    families: fams,
    lenAverage: +(vals.reduce((s, v) => s + v.len, 0) / vals.length).toFixed(2),
    lenMax: Math.max(...vals.map((v) => v.len)),
    optAverage: +(vals.reduce((s, v) => s + base(v), 0) / vals.length).toFixed(
      2,
    ),
    overOptHistogram: Object.fromEntries(
      [0, 1, 2, 3, 4].map((g) => [g, count((v) => v.len - base(v) === g)]),
    ),
    combo: count((v) => v.kind === "combo"),
    newAlgs: newOnes.length,
    pair: count((v) => v.kind === "pair"),
    newFromWrap: newOnes.filter((v) => v.source === "wrap").length,
    newFromCombo: newOnes.filter((v) => v.source === "combo").length,
    newFromConj: newOnes.filter((v) => v.source === "conj").length,
    newShaped: newOnes.filter((v) => Ch.hasShape(Ch.chunkAlg(v.alg, "ll1")))
      .length,
    newLenAverage: newOnes.length
      ? +(newOnes.reduce((s, v) => s + v.len, 0) / newOnes.length).toFixed(2)
      : 0,
    newLenMax: Math.max(0, ...newOnes.map((v) => v.len)),
    newHalfTurnsFL: newOnes.reduce((s, v) => s + halfFL(v.alg), 0),
    usesBD: count((v) => K.usesBD(v.alg)),
    usesWideFU: count((v) => /(^|\s)[fu]/.test(v.alg)),
  };
};
const vals = Object.values(out);
const stats = {
  ...statsOf(vals, families.length),
  seconds: {
    combos: +tCombo.toFixed(1),
    wrapped: +(tWrap - tCombo).toFixed(1),
    total: +((Date.now() - t0) / 1000).toFixed(1),
  },
};
process.stderr.write(`${JSON.stringify(stats, null, 2)}\n`);

if (!CHECKPOINT || process.env.LL1_WRITE === "1") {
  const dir = path.join(LEARN, "ll1-picks");
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const b of C1.LL1_BUNDLES) {
    const mine = Object.fromEntries(
      Object.entries(out).filter(([id]) => caseOf.get(id).bundle === b.key),
    );
    const file = path.join(dir, `${b.short}.json`);
    fs.writeFileSync(
      file,
      `${JSON.stringify(
        {
          about:
            "scripts/ll1-picks.mjs가 고른 1LLL 공식(이 묶음 경우만). kind: combo(앞에서 배운 공식 이어 치기, refs가 근거, 이름 풀이는 zbll-known.ts) · pair(from 경우의 공식을 거꾸로·거울로) · new(새로 외울 공식, source: 탐색한 수 묶음(「+」는 후보 늘리기), wrap(앞에서 배운 공식을 감싼 꼴), conj(ll1-memorable.mjs가 찾은 감싼 꼴, 앞 수 → 가운데 → 앞 수의 거꾸로), combo(무리 일부에만 있던 이어 치기)). pre: OLL 강 쥔 모양에서 공식 앞 윗면 돌리기. len: 수(반 바퀴·두 층 돌리기 한 수, M 두 수). opt: 모든 면 돌리기 최단(탐색 예산을 넘은 무리는 null, lb가 하한)",
          stats: statsOf(
            Object.values(mine),
            families.filter((f) => f[0].bundle === b.key).length,
          ),
          cases: mine,
        },
        null,
        2,
      )}\n`,
    );
    files.push(file);
  }
  const statsFile = path.join(dir, "stats.json");
  fs.writeFileSync(statsFile, `${JSON.stringify(stats, null, 2)}\n`);
  files.push(statsFile);
  execFileSync(
    path.join(HERE, "../../../node_modules/.bin/biome"),
    ["format", "--write", ...files],
    { stdio: "inherit" },
  );
  for (const f of files)
    process.stderr.write(`썼다: ${f} ${fs.statSync(f).size}바이트\n`);
}
