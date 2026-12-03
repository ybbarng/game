// 1LLL 3,422경우를 알아보는 두 걸음(docs/59 4절, docs/47 16-73). 1LLL 알아보기 체계를 정리한 자료가 없어(docs/59 8절) ZBLL에서
// 가르친 꼴(코너 블럭으로 묶음 → 기준 스티커로 엣지 꼴, docs/59 3-5절)을 OLL 모양 안으로 옮겼다.
//
// 1. OLL 모양으로 그 OLL 강처럼 쥔다(노란 스티커 자리가 정해진다).
// 2. 기준 스티커: 코너 블럭 스티커 가운데 정한 차례(앞면·오른쪽 면 윗줄 끝 → 윗면 → 왼쪽 면·뒷면)에서 노랗지 않은 첫 것.
//    OLL 모양마다 같다.
// 3. 코너 꼴(OLL 모양마다 여섯): 위 층 코너 블럭 넷이 서로 제자리인지, 대각선 둘이 바뀌었는지, 이웃한 둘이 바뀌었는지(어느
//    옆인지). 코너 블럭 스티커 둘이 기준과 같은 색인지·맞은편 색인지로 가른다(엔진으로 고른 가장 적은 조건, 늘 둘).
// 4. 엣지 꼴: 노랗지 않은 스티커가 기준과 같은 색인 엣지 블럭, 맞은편 색인 엣지 블럭이 어느 옆(앞·오른쪽·뒤·왼쪽)에 있는지.
//    엣지 블럭이 뒤집혀 있으면 그 스티커는 윗면에 있다. 코너 꼴 여섯 × 4 × 3 = 72가 모두 갈린다.
// 대칭인 OLL 모양(1·20·55·56·57)은 OLL 강처럼 쥐는 방향이 둘·넷이다. 어느 쪽으로 쥐었든 위 두 걸음이 맞는 줄은 하나뿐이고,
// 그 줄이 경우와 그 쪽에서 칠 공식 앞 윗면 돌리기를 알려 준다(`Ll1Unit`). 그래서 줄은 OLL 모양마다 늘 72다.
//
// 경우 목록(`ll1-cases.ts`)을 세지 않고 고른 공식(`algs-1lll.ts`)에서 그림을 만든다: 흰 면 아래로 쥐고 「공식 앞 윗면
// 돌리기 + 공식」을 거꾸로 친 모양. 시험(`ll1-recog.test.ts`)이 경우 목록의 3,422경우 모두를 엔진으로 맞춰 본다.
import { cubieToFacelets } from "@game/cube-solver";
import { copula, subj, wa } from "@/lib/josa";
import { type Ll1Turn, ll1Alg, ll1Name, ll1OllInfo } from "./algs-1lll";
import { LL_SOLVED, type Ll, llInverse, llMul, llOfAlg } from "./ll-cases";

/** 위 층 스티커 번호(면 U R F D L B 차례) → 이름 */
export const STICKER_NAME: Record<number, string> = {
  0: "윗면 뒤-왼쪽 스티커",
  1: "윗면 뒤 스티커",
  2: "윗면 뒤-오른쪽 스티커",
  3: "윗면 왼쪽 스티커",
  5: "윗면 오른쪽 스티커",
  6: "윗면 앞-왼쪽 스티커",
  7: "윗면 앞 스티커",
  8: "윗면 앞-오른쪽 스티커",
  9: "오른쪽 면 앞쪽 끝",
  10: "오른쪽 면 가운데",
  11: "오른쪽 면 뒤쪽 끝",
  18: "앞면 왼쪽 끝",
  19: "앞면 가운데",
  20: "앞면 오른쪽 끝",
  36: "왼쪽 면 뒤쪽 끝",
  37: "왼쪽 면 가운데",
  38: "왼쪽 면 앞쪽 끝",
  // 뒷면은 앞에서 본 왼쪽·오른쪽과 뒤에서 본 쪽이 반대라 옆면 이름으로 부른다(독자 검토)
  45: "뒷면에서 오른쪽 면과 맞닿은 끝",
  46: "뒷면 가운데",
  47: "뒷면에서 왼쪽 면과 맞닿은 끝",
};

/** 코너 블럭 자리마다 스티커(위, 옆 둘): 앞-오른쪽, 앞-왼쪽, 뒤-왼쪽, 뒤-오른쪽(이 차례로 돌면 이웃한다) */
const CORNERS: [number, number, number][] = [
  [8, 20, 9],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
];
/** 코너 블럭 자리의 두 옆면(맞춘 큐브에서) */
const CORNER_HOME = ["FR", "FL", "BL", "BR"];
/** 코너 블럭 스티커를 기준으로 고르고 조건을 볼 차례(보기 쉬운 곳 먼저) */
export const CORNER_SCAN = [20, 18, 9, 11, 8, 6, 2, 0, 38, 36, 47, 45];
/** 엣지 블럭 자리(위, 옆) */
const EDGES: Record<Side, [number, number]> = {
  f: [7, 19],
  r: [5, 10],
  b: [1, 46],
  l: [3, 37],
};
export type Side = "f" | "r" | "b" | "l";
export const SIDE_WORD: Record<Side, string> = {
  f: "앞",
  r: "오른쪽",
  b: "뒤",
  l: "왼쪽",
};
/** 앞에서 비스듬히 보면 보이는 스티커(윗면·앞면·오른쪽 면) */
export const FRONT_VIEW = new Set([
  0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20,
]);
const OPP: Record<string, string> = {
  U: "D",
  D: "U",
  R: "L",
  L: "R",
  F: "B",
  B: "F",
};
const RING = ["F", "R", "B", "L"];

/** 스티커 글자(맞춘 큐브에서 그 색이 있던 면, 위 층 색은 「U」) */
export function facelets(held: Ll): string {
  return cubieToFacelets({
    cp: [...held.cp, 4, 5, 6, 7],
    co: [...held.co, 0, 0, 0, 0],
    ep: [...held.ep, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [...held.eo, 0, 0, 0, 0, 0, 0, 0, 0],
  });
}

const orientOf = (a: Ll): string => `${a.co.join("")}${a.eo.join("")}`;
const U1 = llOfAlg("U");
const TURN_LL: Ll[] = [LL_SOLVED, U1, llMul(U1, U1), llMul(llMul(U1, U1), U1)];
const QUARTER: Record<Ll1Turn, number> = { "": 0, U: 1, U2: 2, "U'": 3 };
const TURNS: Ll1Turn[] = ["", "U", "U2", "U'"];

/** 경우의 그림 모양(OLL 강 쥔 모양, 흰 면 아래로 쥐고 「공식 앞 윗면 돌리기 + 공식」을 거꾸로 친 것) */
export function ll1Held(id: string): Ll {
  const { pre, alg } = ll1Alg(id);
  return llInverse(llOfAlg(`${pre} ${alg}`.trim()));
}

/** 알아보기 표 한 줄: OLL 강처럼 쥔 한 방향의 모습 */
export interface Ll1Unit {
  id: string;
  /** 그림 모양에서 이 방향까지 돌린 윗면 돌리기(대칭이 아닌 OLL은 늘 빈 글) */
  view: Ll1Turn;
  /** 이 방향으로 쥐었을 때 공식 앞에 칠 윗면 돌리기 */
  pre: Ll1Turn;
  facelets: string;
  /** 코너 꼴 번호(`Ll1OllLook.forms`) */
  form: number;
  /** 기준과 같은 색인 엣지 블럭이 있는 옆 */
  same: Side;
  /** 기준과 맞은편 색인 엣지 블럭이 있는 옆 */
  opp: Side;
}

export interface Ll1CornerForm {
  /** 「코너 블럭이 서로 제자리」·「대각선 코너 블럭 둘이 바뀜」·「앞 코너 블럭 둘이 바뀜」 */
  name: string;
  /** 기준과 같은 색인 코너 블럭 스티커 */
  same: number[];
  /** 기준과 맞은편 색인 코너 블럭 스티커 */
  opp: number[];
}

export interface Ll1OllLook {
  oll: string;
  /** 기준 스티커 */
  ref: number;
  /** 쥐는 방향 수(대칭이 아니면 1) */
  views: number;
  forms: Ll1CornerForm[];
  /** 72줄(코너 꼴 차례 → 같은 색 엣지 블럭 → 맞은편 색 엣지 블럭) */
  units: Ll1Unit[];
}

/** 색을 기준 색에 맞춰 돌려 적은 글(같은 꼴이면 같다) */
const relative = (f: string, ref: number, xs: number[]): string => {
  const k = RING.indexOf(f[ref] as string);
  return xs
    .map((s) =>
      f[s] === "U" ? "U" : RING[(RING.indexOf(f[s] as string) - k + 4) % 4],
    )
    .join("");
};

const ALL_STICKERS = Object.keys(STICKER_NAME).map(Number);
const CORNER_STICKERS = CORNERS.flat();

/** 코너 블럭 자리마다 놓인 블럭의 제자리(0~3) */
function cornerPieces(f: string): number[] {
  return CORNERS.map((ss) => {
    const cols = ss
      .map((s) => f[s] as string)
      .filter((c) => c !== "U")
      .sort()
      .join("");
    const home = CORNER_HOME.findIndex((h) => [...h].sort().join("") === cols);
    if (home < 0) throw new Error(`코너 블럭을 못 알아봄: ${f}`);
    return home;
  });
}

const PAIR_SIDE: Record<string, string> = {
  "0,1": "앞",
  "1,2": "왼쪽",
  "2,3": "뒤",
  "0,3": "오른쪽",
};

/** 코너 꼴 이름: 서로 제자리 / 대각선 둘이 바뀜 / 이웃한 둘이 바뀜(그 둘이 있는 옆) */
export function cornerFormName(f: string): string {
  const p = cornerPieces(f);
  for (let k = 0; k < 4; k++) {
    const wrong = [0, 1, 2, 3].filter(
      (i) => ((p[i] as number) - i - k + 8) % 4 !== 0,
    );
    if (wrong.length === 0) return "코너 블럭이 서로 제자리";
    if (wrong.length === 2) {
      const key = wrong.join(",");
      return key === "0,2" || key === "1,3"
        ? "대각선 코너 블럭 둘이 바뀜"
        : `${PAIR_SIDE[key]} 코너 블럭 둘이 바뀜`;
    }
  }
  throw new Error(`코너 꼴을 못 정함: ${f}`);
}

function edgeSide(f: string, color: string): Side {
  const s = (Object.keys(EDGES) as Side[]).find((k) =>
    EDGES[k].some((x) => f[x] === color),
  );
  if (!s) throw new Error(`엣지 블럭 없음: ${color}`);
  return s;
}

/** 코너 꼴 조건이 이 모습에서 맞나 */
export function formHolds(
  ref: number,
  form: Pick<Ll1CornerForm, "same" | "opp">,
  f: string,
): boolean {
  const c = f[ref] as string;
  if (c === "U") return false;
  return (
    form.same.every((s) => f[s] === c) && form.opp.every((s) => f[s] === OPP[c])
  );
}

/** 두 걸음으로 알아본 줄(없으면 undefined) */
export function identify(look: Ll1OllLook, f: string): Ll1Unit | undefined {
  const form = look.forms.findIndex((x) => formHolds(look.ref, x, f));
  if (form < 0) return undefined;
  const c = f[look.ref] as string;
  const same = edgeSide(f, c);
  const opp = edgeSide(f, OPP[c] as string);
  return look.units.find(
    (u) => u.form === form && u.same === same && u.opp === opp,
  );
}

function* pairs(n: number): Generator<[number, number]> {
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) yield [i, j];
}

const cache = new Map<string, Ll1OllLook>();

/** OLL 모양 하나의 알아보기(1LLL 공식을 불러온 뒤) */
export function ll1OllLook(oll: string): Ll1OllLook {
  const hit = cache.get(oll);
  if (hit) return hit;
  const info = ll1OllInfo(oll);
  const first = ll1Held(info.caseIds[0] as string);
  const grip = orientOf(first);
  const f0 = facelets(first);
  const ref = CORNER_SCAN.find((s) => f0[s] !== "U");
  if (ref === undefined) throw new Error(`기준 스티커 없음: ${oll}`);
  // 쥐는 방향마다 한 줄(같은 꼴이면 한 번만)
  const raw: Omit<Ll1Unit, "form">[] = [];
  const seen = new Set<string>();
  let views = 0;
  for (const id of info.caseIds) {
    const held = ll1Held(id);
    const { pre } = ll1Alg(id);
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const v = llMul(held, TURN_LL[k] as Ll);
      if (orientOf(v) !== grip) continue;
      n++;
      const f = facelets(v);
      const sig = relative(f, ref, ALL_STICKERS);
      if (seen.has(sig)) continue;
      seen.add(sig);
      const c = f[ref] as string;
      raw.push({
        id,
        view: TURNS[k] as Ll1Turn,
        pre: TURNS[(QUARTER[pre] - k + 8) % 4] as Ll1Turn,
        facelets: f,
        same: edgeSide(f, c),
        opp: edgeSide(f, OPP[c] as string),
      });
    }
    views = Math.max(views, n);
  }
  // 코너 꼴: 기준에 맞춘 코너 블럭 스티커 꼴로 나눈다
  const formKey = (f: string) => relative(f, ref, CORNER_STICKERS);
  const keys = [...new Set(raw.map((u) => formKey(u.facelets)))];
  if (keys.length !== 6) throw new Error(`코너 꼴이 여섯이 아님: ${oll}`);
  const forms: Ll1CornerForm[] = keys.map((key) => {
    const me = raw.find((u) => formKey(u.facelets) === key) as Ll1Unit;
    const rc = me.facelets[ref] as string;
    const facts = CORNER_SCAN.filter(
      (s) => s !== ref && (me.facelets[s] === rc || me.facelets[s] === OPP[rc]),
    );
    const others = raw.filter((u) => formKey(u.facelets) !== key);
    for (const [i, j] of pairs(facts.length)) {
      const pick = [facts[i], facts[j]] as number[];
      const form = {
        same: pick.filter((s) => me.facelets[s] === rc),
        opp: pick.filter((s) => me.facelets[s] === OPP[rc]),
      };
      if (others.every((u) => !formHolds(ref, form, u.facelets)))
        return { name: cornerFormName(me.facelets), ...form };
    }
    throw new Error(`코너 꼴 조건이 둘로 닫히지 않음: ${oll}`);
  });
  // 코너 꼴은 제자리 → 대각선 → 이웃(앞·오른쪽·뒤·왼쪽) 차례로
  const ORDER = [
    "코너 블럭이 서로 제자리",
    "대각선 코너 블럭 둘이 바뀜",
    "앞 코너 블럭 둘이 바뀜",
    "오른쪽 코너 블럭 둘이 바뀜",
    "뒤 코너 블럭 둘이 바뀜",
    "왼쪽 코너 블럭 둘이 바뀜",
  ];
  const sortedForms = [...forms].sort(
    (a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name),
  );
  const SIDES: Side[] = ["f", "r", "b", "l"];
  const units: Ll1Unit[] = raw
    .map((u) => ({
      ...u,
      form: sortedForms.findIndex((x) => formHolds(ref, x, u.facelets)),
    }))
    .sort(
      (a, b) =>
        a.form - b.form ||
        SIDES.indexOf(a.same) - SIDES.indexOf(b.same) ||
        SIDES.indexOf(a.opp) - SIDES.indexOf(b.opp),
    );
  const look = { oll, ref, views, forms: sortedForms, units };
  cache.set(oll, look);
  return look;
}

/** 「A」, 「A와 B」 */
const list = (xs: string[]): string =>
  xs.length <= 1
    ? (xs[0] ?? "")
    : `${xs
        .slice(0, -2)
        .map((x) => `${x}, `)
        .join("")}${wa(xs[xs.length - 2] as string)} ${xs[xs.length - 1]}`;

/** 코너 꼴 조건 글: 「앞면 왼쪽 끝이 기준과 같은 색이고, 오른쪽 면 뒤쪽 끝이 맞은편 색이에요.」 */
export function formText(form: Pick<Ll1CornerForm, "same" | "opp">): string {
  const name = (s: number) => STICKER_NAME[s] as string;
  const same = subj(list(form.same.map(name)));
  const opp = subj(list(form.opp.map(name)));
  if (form.opp.length === 0) return `${same} 기준과 같은 색이에요.`;
  if (form.same.length === 0) return `${opp} 기준과 맞은편 색이에요.`;
  return `${same} 기준과 같은 색이고, ${opp} 맞은편 색이에요.`;
}

/** 경우 하나를 알아보는 글(그림 방향에서) */
export function unitText(look: Ll1OllLook, u: Ll1Unit): string {
  const form = look.forms[u.form] as Ll1CornerForm;
  return `코너 꼴은 ${copula(`「${form.name}」`)}(${formText(form).replace(/\.$/, "")}). 기준과 같은 색인 엣지 블럭은 ${SIDE_WORD[u.same]}, 맞은편 색인 엣지 블럭은 ${SIDE_WORD[u.opp]}에 있어요.`;
}

/** 그 경우를 그림 방향으로 쥔 줄 */
export function mainUnit(look: Ll1OllLook, id: string): Ll1Unit {
  const u = look.units.find((x) => x.id === id && x.view === "");
  if (!u) throw new Error(`그림 방향 줄 없음: ${id}`);
  return u;
}

export const unitName = (u: Ll1Unit): string => ll1Name(u.id);
