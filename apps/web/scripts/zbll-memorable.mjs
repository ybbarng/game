// 짜임이 뚜렷하지 않은 ZBLL 새 공식을 「흐트러뜨리고 되돌리기」 꼴 후보로 다시 찾는다(docs/47 16-71·16-75, 고정 규칙 1절
// 「공식 구조를 보여 외우기 쉽게」). 시험에 넣지 않는 오래 걸리는 탐색이다. 찾은 것은 `src/cube/learn/zbll-wraps.json`에
// 남기고, 고르기(`scripts/zbll-picks.mjs`)가 후보로 쓴다. 시험(`zbll-candidates.test.ts`)은 남긴 공식이 그 경우를 푸는지 본다.
//
// 쓰는 법(apps/web에서):
//   ZBLL_CACHE=<거리 표 폴더> ZBLL_WORKERS=2 node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/zbll-memorable.mjs [경우 id 앞부분…]
//   - 거리 표는 `zbll-search.mjs`와 같은 것을 쓴다(ZBLL_CACHE, 없으면 만든다). 탐색기는 공통 모듈 `ll-search-core.mjs`.
//   - (경우, 앞 수)마다 찾은 것을 같은 폴더 zbll-memorable.json에 쌓아, 끊겨도 다시 돌리면 이어 간다.
//   - 일꾼 스레드 수는 ZBLL_WORKERS(기본 2). 이 맥은 함께 쓰고 다른 탐색도 돌 수 있다.
//   - 넓혀 찾기: ZBLL_PREFIXES=wide(앞 수 세 수 전부), ZBLL_BUDGET=<일 하나 마디 예산, 기본 400만>. 예산을 늘리면 전에 예산에서
//     멈춘 일만 다시 한다.
//
// 하는 일: 고른 새 공식 가운데 짜임(흐트러뜨리고 되돌리기·되풀이, `zbll-chunks.ts` `hasShape`)이 없는 것의 경우마다, 앞 수
// X(`wrapPrefixes`)를 정하고 가운데를 R·U·F·L로 찾아 X의 거꾸로로 닫는 공식 [앞 윗면 돌리기] X 가운데 X′(모든 면 돌리기
// 최단 + 4수 안)을 모은다. 자료에는 진행 기록에 있는 모든 경우를 쓴다(고른 공식이 바뀌어 대상이 줄어도 전에 찾은 것을 남긴다).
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
const OUT = path.join(HERE, "../src/cube/learn/zbll-wraps.json");
const CACHE =
  process.env.ZBLL_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Math.min(2, Number(process.env.ZBLL_WORKERS ?? 2));
const SLACK = 4;
const PER_JOB = 6;
const BUDGET = Number(process.env.ZBLL_BUDGET ?? 4e6);
const PREFIXES = wrapPrefixes(process.env.ZBLL_PREFIXES ?? "basic");

const L = await import("../src/cube/learn/ll-cases.ts");
const C = await import("../src/cube/learn/zbll-chunks.ts");
const picks = JSON.parse(
  fs.readFileSync(path.join(HERE, "../src/cube/learn/zbll-picks.json"), "utf8"),
).cases;
const { cases } = L.zbllCatalog();
const only = process.argv.slice(2);
const targets = cases.filter(
  (c) =>
    picks[c.id]?.kind === "new" &&
    !C.hasShape(picks[c.id].chunks) &&
    (only.length === 0 || only.some((p) => c.id.startsWith(p))),
);
process.stderr.write(
  `대상 ${targets.length}경우, 앞 수 ${PREFIXES.length}가지, 예산 ${BUDGET}\n`,
);

const t0 = Date.now();
const tables = buildTables(CACHE);
process.stderr.write(
  `거리 표 준비 ${((Date.now() - t0) / 1000).toFixed(1)}초\n`,
);

const jobs = [];
for (const c of targets) {
  const opt = picks[c.id].opt;
  for (const prefix of PREFIXES) {
    const maxMid = opt + SLACK - 2 * prefix.length;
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
}
const { checkpoint, seconds } = await runWrappedJobs(
  tables,
  WORKERS,
  jobs,
  path.join(CACHE, "zbll-memorable.json"),
);

// 경우마다 모아 쓴다(같은 공식은 한 번). 진행 기록의 모든 경우
const out = {};
for (const [key, v] of Object.entries(checkpoint)) {
  const id = key.split("|")[0];
  const list = out[id] ?? [];
  for (const [pre, alg] of v.algs)
    if (!list.some((x) => x[0] === pre && x[1] === alg)) list.push([pre, alg]);
  out[id] = list;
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
        "scripts/zbll-memorable.mjs가 찾은 감싼 꼴 후보(앞 수 X → 가운데(R·U·F·L) → X의 거꾸로, 모든 면 돌리기 최단 + 4수 안). 경우마다 [앞 윗면 돌리기, 공식]",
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
  `썼다: ${OUT} (이번 대상 가운데 후보가 있는 경우 ${found}/${targets.length}, ${seconds.toFixed(0)}초)\n`,
);
