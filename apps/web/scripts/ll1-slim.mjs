// 1LLL 3,422경우의 작은 자료 두 개를 만든다(docs/47 16-73). 고른 공식(learn/ll1-picks/<묶음>.json)과 경우 목록
// (learn/ll1-cases.ts)에서 읽어 쓴다. 탐색·고르기는 하지 않는다.
// - learn/ll1-ids.json: OLL마다 [번호, 경우 id 꼬리(「ua-ui」·「skip」)를 경우 목록 차례대로 띄어 이은 것, 강에서 가르치는 갈래]
//   (gzip 몇 KB). 갈래는 c(이어 치기)·n(외우는 공식)·짝(i·m·b = 거꾸로·거울·거울 거꾸로 + 그 공식 경우의 전체 차례 번호),
//   ll1-picks.ts `ll1TeachRoles`가 정한다. 해법 화면 공식 수·묶음 키·훈련 묶음 이름·강 해 보기 수가 처음부터 쓴다. 경우 목록을
//   화면에서 다시 세면 700ms 걸리고, 무리는 묶음을 넘나들어 묶음 파일 하나로는 갈래를 못 정해서 둔다.
// - learn/ll1-algs.json: 같은 차례로 「공식 앞 윗면 돌리기|공식」(gzip 22KB). 훈련·표 그림이 1LLL을 열 때만 불러온다.
//
// 쓰는 법(apps/web에서): node --experimental-transform-types --import ./scripts/ts-hook.mjs scripts/ll1-slim.mjs
// 고른 공식을 다시 고르면(ll1-picks.mjs) 이것도 다시 돌린다. 시험 `algs-1lll.test.ts`가 두 자료가 고른 공식·경우 목록과 같은지 본다.
import { execFileSync } from "node:child_process";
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
const P = await import("../src/cube/learn/ll1-picks.ts");
const order = olls.flatMap((o) => o.caseIds);
const roles = P.ll1TeachRoles(order, picks);
const at = new Map(order.map((id, i) => [id, i]));
const REL = { inverse: "i", mirror: "m", "inverse-mirror": "b" };
const roleToken = (id) => {
  const r = roles.get(id);
  if (!r) throw new Error(`갈래 없음: ${id}`);
  if (r.role === "combo") return "c";
  if (r.role === "new") return "n";
  return `${REL[r.rel]}${at.get(r.src)}`;
};
const ids = [];
const algs = {};
for (const o of olls) {
  const num = o.id.replace("oll-", "");
  const tails = o.caseIds.map((id) => id.replace(`ll1-o${num}-`, ""));
  ids.push([num, tails.join(" "), o.caseIds.map(roleToken).join(" ")]);
  algs[`o${num}`] = o.caseIds.map((id) => {
    const p = picks[id];
    if (!p) throw new Error(`고른 공식 없음: ${id}`);
    return `${p.pre}|${p.alg}`;
  });
}
const files = [
  path.join(LEARN, "ll1-ids.json"),
  path.join(LEARN, "ll1-algs.json"),
];
fs.writeFileSync(files[0], `${JSON.stringify(ids)}\n`);
fs.writeFileSync(files[1], `${JSON.stringify(algs)}\n`);
// 저장소의 꼴(biome)로 맞춰 둔다(안 그러면 다시 돌릴 때마다 줄 전체가 바뀐 것처럼 보인다)
execFileSync(
  path.join(HERE, "../../../node_modules/.bin/biome"),
  ["format", "--write", ...files],
  { stdio: "inherit" },
);
console.log(
  `OLL ${olls.length}, 경우 ${olls.reduce((n, o) => n + o.caseIds.length, 0)}`,
);
