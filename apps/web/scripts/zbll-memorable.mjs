// 짜임이 뚜렷하지 않은 ZBLL 새 공식을 「흐트러뜨리고 되돌리기」 꼴 후보로 다시 찾는다(docs/47 16-71, 고정 규칙 1절
// 「공식 구조를 보여 외우기 쉽게」). 시험에 넣지 않는 오래 걸리는 탐색이다. 찾은 것은 `src/cube/learn/zbll-wraps.json`에
// 남기고, 고르기(`scripts/zbll-picks.mjs`)가 후보로 쓴다. 시험(`zbll-candidates.test.ts`)은 남긴 공식이 그 경우를 푸는지 본다.
//
// 쓰는 법(apps/web에서):
//   ZBLL_CACHE=<거리 표 폴더> ZBLL_WORKERS=2 node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/zbll-memorable.mjs
//   - 거리 표는 `zbll-search.mjs`와 같은 것을 쓴다(ZBLL_CACHE, 없으면 만든다). 탐색기는 공통 모듈 `ll-search-core.mjs`.
//   - (경우, 앞 수)마다 찾은 것을 같은 폴더 zbll-memorable.json에 쌓아, 끊겨도 다시 돌리면 이어 간다.
//   - 일꾼 스레드 수는 ZBLL_WORKERS(기본 2). 이 맥은 함께 쓰고 다른 탐색도 돌 수 있다.
//
// 하는 일: 고른 새 공식 가운데 짜임(흐트러뜨리고 되돌리기·되풀이, `zbll-chunks.ts` `hasShape`)이 없는 것의 경우마다, 앞 수
// X(R·L·F로 시작하는 두 수 전부와 「a b a′」 꼴 세 수)를 정하고 가운데를 R·U·F·L로 찾아 X의 거꾸로로 닫는 공식
// [앞 윗면 돌리기] X 가운데 X′(모든 면 돌리기 최단 + 4수 안)을 모은다.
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
import {
  algText,
  buildTables,
  FACE,
  fromLl,
  makeSearcher,
  PRE,
} from "./ll-search-core.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "../src/cube/learn/zbll-wraps.json");
const CACHE =
  process.env.ZBLL_CACHE ?? path.join(os.tmpdir(), "zbll-tables-v1");
const WORKERS = Number(process.env.ZBLL_WORKERS ?? 2);
const SLACK = 4;
const PER_JOB = 6;
const BUDGET = 4e6;
const MID_FACES = "RUFL";

const idx = (name) =>
  FACE.indexOf(name[0]) * 3 + ["", "2", "'"].indexOf(name.slice(1));
const variants = (f) => [f, `${f}2`, `${f}'`];
const inv = (t) =>
  t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;

/** 앞 수 X: R·L·F로 시작하는 두 수 전부, 「a b a′」 꼴 세 수(b는 U도) */
function prefixes() {
  const out = [];
  for (const f of "RLF")
    for (const a of variants(f))
      for (const g of "RLFU") {
        if (g === f) continue;
        for (const b of variants(g)) {
          out.push([a, b]);
          if (!a.endsWith("2")) out.push([a, b, inv(a)]);
        }
      }
  return out;
}

if (!isMainThread) {
  if (workerData?.script === "memorable") {
    const search = makeSearcher(workerData.tables);
    parentPort.on("message", (job) => {
      if (job === null) process.exit(0);
      const r = search.wrapped(
        fromLl(job.held),
        MID_FACES,
        job.prefix.map(idx),
        job.maxMid,
        PER_JOB,
        BUDGET,
      );
      parentPort.postMessage({
        key: job.key,
        algs: r.algs.map((a) => [PRE[a.pre], algText(a.moves)]),
        nodes: r.nodes,
        aborted: r.aborted,
      });
    });
    parentPort.postMessage({ ready: true });
  }
} else {
  await main();
}

async function main() {
  const L = await import("../src/cube/learn/ll-cases.ts");
  const C = await import("../src/cube/learn/zbll-chunks.ts");
  const picks = JSON.parse(
    fs.readFileSync(
      path.join(HERE, "../src/cube/learn/zbll-picks.json"),
      "utf8",
    ),
  ).cases;
  const { cases } = L.zbllCatalog();
  const only = process.argv.slice(2);
  const targets = cases.filter(
    (c) =>
      picks[c.id]?.kind === "new" &&
      !C.hasShape(picks[c.id].chunks) &&
      (only.length === 0 || only.some((p) => c.id.startsWith(p))),
  );
  process.stderr.write(`대상 ${targets.length}경우\n`);

  const t0 = Date.now();
  const tables = buildTables(CACHE);
  process.stderr.write(
    `거리 표 준비 ${((Date.now() - t0) / 1000).toFixed(1)}초\n`,
  );

  const checkpointFile = path.join(CACHE, "zbll-memorable.json");
  const checkpoint = fs.existsSync(checkpointFile)
    ? JSON.parse(fs.readFileSync(checkpointFile, "utf8"))
    : {};
  const jobs = [];
  for (const c of targets) {
    const opt = picks[c.id].opt;
    for (const prefix of prefixes()) {
      const key = `${c.id}|${prefix.join(" ")}`;
      if (checkpoint[key]) continue;
      const maxMid = opt + SLACK - 2 * prefix.length;
      if (maxMid < 1) continue;
      jobs.push({ key, held: c.held, prefix, maxMid });
    }
  }
  const total = Object.keys(checkpoint).length + jobs.length;
  process.stderr.write(`일 ${jobs.length}개 남음(모두 ${total})\n`);

  const tSearch = Date.now();
  let done = total - jobs.length;
  let lastWrite = Date.now();
  await new Promise((resolve, reject) => {
    if (jobs.length === 0) return resolve();
    let running = 0;
    const n = Math.min(WORKERS, jobs.length);
    for (let w = 0; w < n; w++) {
      const worker = new Worker(fileURLToPath(import.meta.url), {
        workerData: { tables, script: "memorable" },
      });
      running++;
      const giveJob = () => worker.postMessage(jobs.shift() ?? null);
      worker.on("message", (msg) => {
        if (msg.ready) return giveJob();
        checkpoint[msg.key] = { algs: msg.algs, aborted: msg.aborted };
        done++;
        // 진행 파일은 몇 초마다 쓴다(일이 많아 매번 쓰면 느리다)
        if (Date.now() - lastWrite > 5000) {
          fs.writeFileSync(checkpointFile, JSON.stringify(checkpoint));
          lastWrite = Date.now();
          const sec = (Date.now() - tSearch) / 1000;
          process.stderr.write(
            `${done}/${total} ${sec.toFixed(0)}초 (${msg.key} ${msg.algs.length}개)\n`,
          );
        }
        giveJob();
      });
      worker.on("error", reject);
      worker.on("exit", () => {
        running--;
        if (running === 0) resolve();
      });
    }
  });
  fs.writeFileSync(checkpointFile, JSON.stringify(checkpoint));

  // 경우마다 모아 쓴다(같은 공식은 한 번)
  const out = {};
  for (const c of targets) {
    const list = [];
    for (const [key, v] of Object.entries(checkpoint)) {
      if (!key.startsWith(`${c.id}|`)) continue;
      for (const [pre, alg] of v.algs)
        if (!list.some((x) => x[0] === pre && x[1] === alg))
          list.push([pre, alg]);
    }
    out[c.id] = list;
  }
  const found = Object.values(out).filter((l) => l.length > 0).length;
  fs.writeFileSync(
    OUT,
    `${JSON.stringify(
      {
        about:
          "scripts/zbll-memorable.mjs가 찾은 감싼 꼴 후보(앞 수 X → 가운데(R·U·F·L) → X의 거꾸로, 모든 면 돌리기 최단 + 4수 안). 경우마다 [앞 윗면 돌리기, 공식]",
        cases: out,
      },
      null,
      0,
    )}\n`,
  );
  process.stderr.write(
    `썼다: ${OUT} (후보가 있는 경우 ${found}/${targets.length}, ${((Date.now() - tSearch) / 1000).toFixed(0)}초)\n`,
  );
}
