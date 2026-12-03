// 1LLL 3,422경우의 작은 자료 두 개를 만든다(docs/47 16-73). 고른 공식(learn/ll1-picks/<묶음>.json)과 경우 목록
// (learn/ll1-cases.ts)에서 읽어 쓴다. 탐색·고르기는 하지 않는다.
// - learn/ll1-ids.json: OLL마다 경우 id 꼬리(「ua-ui」·「skip」)를 경우 목록 차례대로 띄어 이은 것(gzip 1KB 안). 해법 화면 공식 수·
//   묶음 키·훈련 묶음 이름이 처음부터 쓴다. 경우 목록을 화면에서 다시 세면 700ms 걸려서 둔다.
// - learn/ll1-algs.json: 같은 차례로 「공식 앞 윗면 돌리기|공식」(gzip 22KB). 훈련·표 그림이 1LLL을 열 때만 불러온다.
//
// 쓰는 법(apps/web에서): node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/ll1-slim.mjs
// 고른 공식을 다시 고르면(ll1-picks.mjs) 이것도 다시 돌린다. 시험 `algs-1lll.test.ts`가 두 자료가 고른 공식·경우 목록과 같은지 본다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEARN = path.join(HERE, "../src/cube/learn");
const C1 = await import("../src/cube/learn/ll1-cases.ts");
const { olls } = C1.ll1Catalog();
const picks = {};
for (const b of C1.LL1_BUNDLES)
  Object.assign(
    picks,
    JSON.parse(
      fs.readFileSync(path.join(LEARN, `ll1-picks/${b.short}.json`), "utf8"),
    ).cases,
  );
const ids = [];
const algs = {};
for (const o of olls) {
  const num = o.id.replace("oll-", "");
  const tails = o.caseIds.map((id) => id.replace(`ll1-o${num}-`, ""));
  ids.push([num, tails.join(" ")]);
  algs[`o${num}`] = o.caseIds.map((id) => {
    const p = picks[id];
    if (!p) throw new Error(`고른 공식 없음: ${id}`);
    return `${p.pre}|${p.alg}`;
  });
}
fs.writeFileSync(path.join(LEARN, "ll1-ids.json"), `${JSON.stringify(ids)}\n`);
fs.writeFileSync(
  path.join(LEARN, "ll1-algs.json"),
  `${JSON.stringify(algs)}\n`,
);
console.log(
  `OLL ${olls.length}, 경우 ${olls.reduce((n, o) => n + o.caseIds.length, 0)}`,
);
