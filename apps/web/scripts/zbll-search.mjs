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
// 탐색(IDA*, 거리 표 셋)은 공통 모듈 `ll-search-core.mjs`에 있다(1LLL 탐색 `ll1-search.mjs`와 함께 쓴다).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildTables,
  PRE,
  REP_SETS,
  runPool,
  SLACK,
} from "./ll-search-core.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "../src/cube/learn/zbll-candidates.json");
const CACHE =
  process.env.ZBLL_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Number(process.env.ZBLL_WORKERS ?? 4);

const { TWO_LOOK_OLL, TWO_LOOK_PLL } = await import(
  "../src/cube/learn/algs-2look.ts"
);
const { COLL_PICKS } = await import("../src/cube/learn/coll-picks.ts");
const L = await import("../src/cube/learn/ll-cases.ts");
const { invertAlg } = await import("../src/cube/learn/notation.ts");

const t0 = Date.now();
const tables = buildTables(CACHE);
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
const pool = (jobs, onResult) =>
  runPool(tables, WORKERS, jobs, (msg) => {
    onResult(msg);
    fs.writeFileSync(checkpointFile, JSON.stringify(checkpoint));
  });
const tSearch = Date.now();
const todo = families.map((m) => m[0]).filter((rep) => !checkpoint[rep.id]);
let done = families.length - todo.length;
await pool(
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
await pool(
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
  if (members.some((m) => combos.has(m.id))) delete result[members[0].id].extra;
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
    REP_SETS.map((s) => [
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
