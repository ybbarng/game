// 탐색이 낸 면 돌리기 공식(센터 기준, U R F D L B)을 사람이 치는 꼴로 옮겨 적는다(docs/47 16-66). ZBLL 고르기
// (`zbll-picks.mjs`)와 1LLL 고르기(`ll1-picks.mjs`)가 함께 쓴다.
//
// B·D 면은 맞은편 두 층 돌리기(B → f, D → u)로, R·L은 r·l로 바꿔도 된다(바꾸면 큐브가 통째로 돌아간 셈이라 뒤의 수 이름이
// 바뀐다). 엔진으로 잰 통째 돌리기 24가지 표 위에서 두 층 돌리기·끝에 남는 통째 돌리기가 적은 꼴을 고른다.
import {
  applyMoves,
  parseMoves,
  solvedCube,
} from "../../../packages/cube-engine/src/index.ts";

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
export function humanize(alg) {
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

/** 이어 붙인 곳에서 같은 면 수를 합친다(R' R → 없음, R R → R2) */
export function joinAlgs(parts) {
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
}
