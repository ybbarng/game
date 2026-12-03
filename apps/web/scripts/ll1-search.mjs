// 1LLL 가운데 ZBLL을 알면 남는 3,422경우(거꾸로·거울 무리 1,035)의 공식 후보를 엔진 탐색으로 만들어 자료로 남긴다
// (docs/59 4-2절·6절 7번, docs/47 16-72). 시험에 넣지 않는 오래 걸리는 탐색이다(이 맥에서 일꾼 둘로 몇 시간).
// 시험(`ll1-candidates.test.ts`)은 남긴 공식이 그 경우를 푸는지만 빠르게 본다.
//
// 쓰는 법(apps/web에서):
//   node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/ll1-search.mjs [경우 id 앞부분…]
//   - 거리 표는 ZBLL 탐색과 같은 것을 같은 캐시 폴더에서 쓴다(LL1_CACHE, 기본: 운영체제 임시 폴더 zbll-tables-v1).
//   - 무리마다 찾은 것을 같은 폴더 ll1-reps.json에 쌓아, 끊겨도 다시 돌리면 이어 간다. 진행은 표준 오류에 한 줄씩.
//   - 일꾼 스레드 수는 LL1_WORKERS(기본 2). 이 맥은 사용자가 함께 쓰니 둘을 넘기지 않는다.
//   - 경우 id 앞부분을 주면 그 경우의 무리만 찾아 화면에 찍고 자료 파일은 쓰지 않는다(시간 재기용).
//
// 하는 일(무리 대표마다, 공통 모듈 `ll-search-core.mjs`)
// 1. 모든 면 돌리기 최단과 그 길이 공식 몇 개, 수 묶음(R·U·F, R·U·F·L, R·U·F·D)마다 최단 + 4수 안 가장 짧은 공식 몇 개.
//    엣지 블럭을 뒤집어야 하니 F가 없는 묶음(ZBLL이 보는 R·U, R·U·D, R·U·L)은 보지 않는다. 마디 예산(10억)을 넘으면
//    최단 대신 하한을 적고 후보는 하한 + 4수 안.
// 2. 앞에서 배운 공식(2단계 OLL·PLL, COLL, CFOP 전체 OLL·PLL)과 그 거꾸로·거울 하나나 둘을 윗면 돌리기 하나로 이은
//    이어 치기가 무리 안 어느 경우에도 없으면(최단 + 4수 안, B·D 면 없음) 후보 늘리기(R·U·F, R·U·F·L 묶음 최단부터
//    두 수 더 긴 것까지). 이어 치기는 고르기(`ll1-picks.mjs`)가 다시 계산한다.
// 출력: learn/ll1-candidates/<묶음>.json(무리 대표가 든 묶음에, 대표의 쥔 모양 기준), learn/ll1-candidates/stats.json.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildTables, PRE, runPool, SLACK } from "./ll-search-core.mjs";

/** 엣지 블럭을 뒤집어야 하니 F가 든 묶음만(R·U·L·D만으로는 엣지 블럭을 뒤집지 못한다) */
const REP_SETS = ["RUF", "RUFL", "RUFD"];
const EXTRA_SETS = ["RUF", "RUFL"];

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(HERE, "../src/cube/learn/ll1-candidates");
const CACHE = process.env.LL1_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Math.min(2, Number(process.env.LL1_WORKERS ?? 2));

const C = await import("../src/cube/learn/ll1-cases.ts");
const L = await import("../src/cube/learn/ll-cases.ts");
const K = await import("../src/cube/learn/zbll-known.ts");

const t0 = Date.now();
const tables = buildTables(CACHE);
const tablesSec = (Date.now() - t0) / 1000;
process.stderr.write(`수 표·거리 표 준비 ${tablesSec.toFixed(1)}초\n`);

const { cases } = C.ll1Catalog();
const order = new Map(cases.map((c, i) => [c.id, i]));
const only = process.argv.slice(2);
const byKey = new Map(cases.map((c) => [c.key, c]));
const allFamilies = L.pairFamilies(
  new Map(cases.map((c) => [c.key, c.held])),
).map((fam) =>
  fam
    .map((k) => byKey.get(k))
    .sort((a, b) => order.get(a.id) - order.get(b.id)),
);
allFamilies.sort((a, b) => order.get(a[0].id) - order.get(b[0].id));
const families = only.length
  ? allFamilies.filter((f) =>
      f.some((c) => only.some((p) => c.id.startsWith(p))),
    )
  : allFamilies;

const checkpointFile = path.join(CACHE, "ll1-reps.json");
const checkpoint = fs.existsSync(checkpointFile)
  ? JSON.parse(fs.readFileSync(checkpointFile, "utf8"))
  : {};
const save = () => {
  const tmp = `${checkpointFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(checkpoint));
  fs.renameSync(tmp, checkpointFile);
};
const pool = (jobs, onResult) =>
  runPool(tables, WORKERS, jobs, (msg) => {
    onResult(msg);
    save();
  });

// ── 1. 무리 대표 탐색 ──
const tSearch = Date.now();
const todo = families.map((m) => m[0]).filter((rep) => !checkpoint[rep.id]);
let done = families.length - todo.length;
await pool(
  todo.map((rep) => ({ id: rep.id, held: rep.held, sets: REP_SETS })),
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

// ── 2. 이어 치기가 있는 무리 가리기 ──
const tCombo = Date.now();
const U = L.llOfAlg("U");
const UP = [L.LL_SOLVED, U, L.llMul(U, U), L.llMul(L.llMul(U, U), U)];
const known = [];
const seenAlg = new Set();
for (const k of K.KNOWN_ALGS)
  for (const v of K.VARIANTS) {
    const alg = K.refAlg(v ? `${k.id}:${v}` : k.id);
    if (seenAlg.has(alg) || !L.keepsCenters(alg)) continue;
    seenAlg.add(alg);
    known.push({ alg, len: K.htm(alg), eff: L.llOfAlg(alg) });
  }
const baseOfKey = new Map();
for (const fam of families)
  for (const c of fam) baseOfKey.set(c.key, checkpoint[fam[0].id].lb);
const maxLen = Math.max(...baseOfKey.values()) + SLACK;
const comboKeys = new Set();
for (const A of known)
  for (const mid of [-1, 0, 1, 2, 3])
    for (const B of mid < 0 ? [null] : known) {
      if (B && A.len + B.len + (mid ? 1 : 0) > maxLen + 2) continue;
      const eff = B ? L.llMul(L.llMul(A.eff, UP[mid]), B.eff) : A.eff;
      const key = L.caseKey(L.llInverse(eff));
      const base = baseOfKey.get(key);
      if (base === undefined || comboKeys.has(key)) continue;
      // 이은 곳에서 같은 면이 합쳐지는 수까지 세려면 글로 이어야 한다(고르기와 같은 셈)
      const alg = B ? [A.alg, mid > 0 ? PRE[mid] : "", B.alg].join(" ") : A.alg;
      if (K.usesBD(alg)) continue;
      if (K.htm(joinAlgs(alg)) <= base + SLACK) comboKeys.add(key);
    }
const comboSec = (Date.now() - tCombo) / 1000;
process.stderr.write(
  `이어 치기가 있는 경우 ${comboKeys.size}, ${comboSec.toFixed(1)}초\n`,
);

function joinAlgs(text) {
  const out = [];
  const amt = (t) => (t.endsWith("2") ? 2 : t.endsWith("'") ? 3 : 1);
  const faceOf = (t) => t.replace(/['2]+$/, "");
  for (const t of text.split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1];
    if (
      last &&
      faceOf(last) === faceOf(t) &&
      /^[URFDLBurfdlb]$/.test(faceOf(t))
    ) {
      const s = (amt(last) + amt(t)) % 4;
      out.pop();
      if (s !== 0) out.push(faceOf(t) + ["", "", "2", "'"][s]);
    } else out.push(t);
  }
  return out.join(" ");
}

// ── 3. 후보 늘리기(이어 치기가 없는 무리) ──
const tExtra = Date.now();
const needsExtra = (fam) => !fam.some((c) => comboKeys.has(c.key));
const extraTodo = families
  .filter(needsExtra)
  .map((m) => m[0])
  .filter((rep) => !checkpoint[rep.id].extra);
let extraDone = 0;
await pool(
  extraTodo.map((rep) => ({
    kind: "extra",
    id: rep.id,
    held: rep.held,
    base: checkpoint[rep.id].lb,
    sets: EXTRA_SETS,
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

// ── 숫자와 자료 ──
const reps = families.map((f) => checkpoint[f[0].id]);
const caseVals = families.flatMap((f) => f.map(() => checkpoint[f[0].id]));
const hist = {};
for (const r of caseVals) {
  const k = r.opt === null ? `≥${r.lb}` : String(r.opt);
  hist[k] = (hist[k] ?? 0) + 1;
}
const stats = {
  cases: caseVals.length,
  families: families.length,
  exactOptFamilies: reps.filter((r) => r.opt !== null).length,
  lowerBoundFamilies: reps.filter((r) => r.opt === null).length,
  optAverageLowerBound: +(
    caseVals.reduce((s, r) => s + r.lb, 0) / caseVals.length
  ).toFixed(2),
  optMax: Math.max(...reps.map((r) => r.lb)),
  optHistogram: hist,
  setReach: Object.fromEntries(
    REP_SETS.map((s) => [
      s,
      reps.filter((r) => typeof r.sets[s] === "number").length,
    ]),
  ),
  casesWithCombo: comboKeys.size,
  extraFamilies: families.filter(needsExtra).length,
  repSecondsTotal: +reps.reduce((s, r) => s + r.seconds, 0).toFixed(1),
  repSecondsMax: +Math.max(...reps.map((r) => r.seconds)).toFixed(1),
  fullNodesTotal: reps.reduce((s, r) => s + r.fullNodes, 0),
  workers: WORKERS,
  tablesSeconds: +tablesSec.toFixed(1),
  searchWallSeconds: +searchSec.toFixed(1),
  extraWallSeconds: +extraSec.toFixed(1),
  comboSeconds: +comboSec.toFixed(1),
};
process.stderr.write(`${JSON.stringify(stats, null, 2)}\n`);

if (only.length === 0) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const files = [];
  const write = (file, data) => {
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
    files.push(file);
  };
  for (const b of C.LL1_BUNDLES) {
    const out = {};
    for (const fam of families) {
      const rep = fam[0];
      if (rep.bundle !== b.key) continue;
      const r = checkpoint[rep.id];
      out[rep.id] = {
        members: fam.slice(1).map((c) => c.id),
        opt: r.opt,
        ...(r.opt === null ? { lb: r.lb } : {}),
        sets: r.sets,
        algs: r.algs,
        ...(needsExtra(fam) && r.extra ? { extra: r.extra } : {}),
      };
    }
    write(path.join(OUT_DIR, `${b.short}.json`), {
      about:
        "scripts/ll1-search.mjs가 만든 1LLL 공식 후보(무리 대표만, 키가 대표 경우 id). members: 같은 무리의 다른 경우(대표 공식의 거꾸로·거울로 푼다). algs: [수 묶음, 공식 앞 윗면 돌리기(대표의 OLL 강 쥔 모양 기준), 공식]. extra: 앞에서 배운 공식 이어 치기가 무리 안 어디에도 없을 때의 후보 늘리기(R·U·F, R·U·F·L 묶음 최단부터 두 수 더 긴 것까지). opt: 모든 면 돌리기 최단(반 바퀴 한 수, 앞뒤 윗면 돌리기 뺌), 탐색 예산을 넘으면 null이고 lb가 하한. sets: 수 묶음마다 최단(하한) + 4수 안 가장 짧은 길이(≥n은 예산을 넘어 n보다 짧은 것은 없음만 확인, null은 + 4수 안에 없음)",
      families: out,
    });
  }
  write(path.join(OUT_DIR, "stats.json"), stats);
  execFileSync(
    path.join(HERE, "../../../node_modules/.bin/biome"),
    ["format", "--write", ...files],
    { stdio: "inherit" },
  );
  for (const f of files)
    process.stderr.write(`썼다: ${f} ${fs.statSync(f).size}바이트\n`);
}
