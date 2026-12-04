// 짜임이 보이지 않는 1LLL 새 공식을 「흐트러뜨리고 되돌리기」 꼴 후보로 다시 찾는다(docs/47 16-75, ZBLL은 16-71
// `zbll-memorable.mjs`, 고정 규칙 1절 「가장 짧은 것보다 외우기 좋은 것」). 시험에 넣지 않는 오래 걸리는 탐색이다. 찾은 것은
// `src/cube/learn/ll1-wraps.json`에 남기고, 고르기(`scripts/ll1-picks.mjs`)가 후보로 쓴다. 시험(`ll1-candidates.test.ts`)은
// 남긴 공식이 정말 감싼 꼴이고 그 경우를 푸는지 본다.
//
// 쓰는 법(apps/web에서):
//   LL1_CACHE=<거리 표 폴더> LL1_WORKERS=2 node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/ll1-memorable.mjs [경우 id 앞부분…]
//   - 거리 표는 `ll1-search.mjs`·ZBLL 탐색과 같은 것을 쓴다(LL1_CACHE). 탐색기는 공통 모듈 `ll-search-core.mjs`.
//   - (경우, 앞 수)마다 찾은 것을 같은 폴더 ll1-memorable.json에 쌓아, 끊겨도 다시 돌리면 이어 간다.
//   - 일꾼 스레드 수는 LL1_WORKERS(기본 2, 둘을 넘기지 않는다). LL1_BUDGET=<일 하나 마디 예산, 기본 400만>(늘리면 전에 예산에서
//     멈춘 일만 다시 한다), LL1_PREFIXES=wide(앞 수 세 수 전부, 경우 id를 주어 몇 무리에만).
//
// 하는 일: 고른 새 공식 가운데 짜임(`zbll-chunks.ts` `hasShape`, 덩어리 범위 ll1)이 없는 무리마다 그 새 공식 경우 하나에서,
// 앞 수 X(`wrapPrefixes`, 135가지)를 정하고 가운데를 R·U·F·L로 찾아 X의 거꾸로로 닫는 공식 [앞 윗면 돌리기] X 가운데 X′
// (모든 면 돌리기 최단 + 4수 안)을 모은다. 무리의 다른 경우(거꾸로·거울)는 고르기가 옮겨 쓴다(감싼 꼴은 거꾸로·거울로 옮겨도
// 감싼 꼴이다). 두 수 앞 수의 일을 모든 무리에 먼저 돌리고 세 수 앞 수를 뒤에 돌린다(끊겨도 모든 무리가 두 수는 본다).
// 자료에는 진행 기록에 있는 모든 경우를 쓴다(고른 공식이 바뀌어 대상이 줄어도 전에 찾은 것을 남긴다).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildTables,
  runWrappedJobs,
  wrapPrefixes,
} from "./ll-search-core.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEARN = path.join(HERE, "../src/cube/learn");
const OUT = path.join(LEARN, "ll1-wraps.json");
const CACHE = process.env.LL1_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Math.min(2, Number(process.env.LL1_WORKERS ?? 2));
const SLACK = 4;
const PER_JOB = 6;
const BUDGET = Number(process.env.LL1_BUDGET ?? 4e6);
// 두 수 앞 수를 먼저, 그 안에서 F로 시작하는 것을 먼저(R·L로 시작하는 것은 무리 안 거울 경우끼리 서로 옮겨지지만 F는 아니다)
const FIRST = { F: 0, R: 1, L: 2 };
const PREFIXES = wrapPrefixes(process.env.LL1_PREFIXES ?? "basic").sort(
  (a, b) => a.length - b.length || FIRST[a[0][0]] - FIRST[b[0][0]],
);
const CHECKPOINT = path.join(CACHE, "ll1-memorable.json");

const C1 = await import("../src/cube/learn/ll1-cases.ts");
const Ch = await import("../src/cube/learn/zbll-chunks.ts");
const picks = {};
for (const b of C1.LL1_BUNDLES)
  Object.assign(
    picks,
    JSON.parse(
      fs.readFileSync(path.join(LEARN, "ll1-picks", `${b.short}.json`), "utf8"),
    ).cases,
  );
const { cases } = C1.ll1Catalog();
const only = process.argv.slice(2);
// 대상: 지금 짜임 없는 새 공식 경우와, 진행 기록에 이미 있는 경우(감싼 꼴 후보로 고른 공식이 바뀐 뒤에도 같은 무리를 이어 찾는다)
const started = new Set(
  fs.existsSync(CHECKPOINT)
    ? Object.keys(JSON.parse(fs.readFileSync(CHECKPOINT, "utf8"))).map(
        (k) => k.split("|")[0],
      )
    : [],
);
const targets = cases.filter(
  (c) =>
    (started.has(c.id) ||
      (picks[c.id]?.kind === "new" &&
        !Ch.hasShape(Ch.chunkAlg(picks[c.id].alg, "ll1")))) &&
    (only.length === 0 || only.some((p) => c.id.startsWith(p))),
);
process.stderr.write(
  `대상 ${targets.length}무리, 앞 수 ${PREFIXES.length}가지, 예산 ${BUDGET}\n`,
);

const t0 = Date.now();
const tables = buildTables(CACHE);
process.stderr.write(
  `거리 표 준비 ${((Date.now() - t0) / 1000).toFixed(1)}초\n`,
);

const jobs = [];
for (const prefix of PREFIXES)
  for (const c of targets) {
    const p = picks[c.id];
    const maxMid = (p.opt ?? p.lb) + SLACK - 2 * prefix.length;
    if (maxMid < 1) continue;
    jobs.push({
      kind: "wrapped",
      key: `${c.id}|${prefix.join(" ")}`,
      held: c.held,
      faces: "RUFL",
      prefix,
      maxMid,
      cap: PER_JOB,
      budget: BUDGET,
    });
  }
const { checkpoint, seconds } = await runWrappedJobs(
  tables,
  WORKERS,
  jobs,
  CHECKPOINT,
);

// 경우마다 모아 쓴다(같은 공식은 한 번, 경우 목록 차례)
const out = {};
let aborted = 0;
for (const [key, v] of Object.entries(checkpoint)) {
  const id = key.split("|")[0];
  const list = out[id] ?? [];
  for (const [pre, alg] of v.algs)
    if (!list.some((x) => x[0] === pre && x[1] === alg)) list.push([pre, alg]);
  out[id] = list;
  if (v.aborted) aborted++;
}
const order = new Map(cases.map((c, i) => [c.id, i]));
const sorted = Object.fromEntries(
  Object.entries(out).sort((a, b) => order.get(a[0]) - order.get(b[0])),
);
const found = targets.filter((c) => (out[c.id] ?? []).length > 0).length;
fs.writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      about:
        "scripts/ll1-memorable.mjs가 찾은 감싼 꼴 후보(앞 수 X → 가운데(R·U·F·L) → X의 거꾸로, 모든 면 돌리기 최단 + 4수 안). 경우마다 [OLL 강 쥔 모양에서 앞 윗면 돌리기, 공식]",
      cases: sorted,
    },
    null,
    0,
  )}\n`,
);
execFileSync(
  path.join(HERE, "../../../node_modules/.bin/biome"),
  ["format", "--write", OUT],
  { stdio: "inherit" },
);
process.stderr.write(
  `썼다: ${OUT} (이번 대상 가운데 후보가 있는 경우 ${found}/${targets.length}, 예산에서 멈춘 일 ${aborted}/${Object.keys(checkpoint).length}, ${seconds.toFixed(0)}초)\n`,
);
