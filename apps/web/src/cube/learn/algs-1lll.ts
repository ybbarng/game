// 1LLL 가운데 ZBLL을 알면 남는 3,422경우의 훈련 묶음과 가벼운 자료(docs/47 16-73).
//
// 경우 목록을 화면에서 다시 세면(`ll1-cases.ts` `ll1Catalog`) 700ms 걸려서, 화면은 생성 스크립트(scripts/ll1-slim.mjs)가 만든 작은
// 자료만 쓴다.
// - `ll1-ids.json`(gzip 3.4KB, 처음부터): OLL마다 경우 id 꼬리와 강에서 가르치는 갈래. 경우 이름·OLL·남는 PLL은 id에서
//   읽는다(「ll1-o33-ua-ui」 → 「OLL 33 + U' + Ua퍼뮤」). 해법 화면 공식 수, 묶음 키, 훈련 묶음 이름, 강 요약·해 보기 수가 쓴다.
// - `ll1-algs.json`(gzip 22KB, 1LLL 훈련·표·강을 열 때만): 경우마다 「공식 앞 윗면 돌리기|공식」. 그림은 흰 면 아래로 쥐고
//   「공식 앞 윗면 돌리기 + 공식」을 거꾸로 친 모양이다(OLL 강 쥔 모양에서 그대로 치면 다 맞는다).
// 단위 시험은 `ll1-data-sync.ts` 별칭이 자료를 바로 넣어 준다(사이트에서는 null).
import { LL_PICKS } from "./full-ll-picks";
import type { Ll1BundleKey } from "./ll1-cases";
import { LL1_DATA_SYNC } from "./ll1-data-sync";
// 화면 시험(Playwright)이 강 자료를 노드 ESM으로 불러와 JSON 표시가 있어야 한다
import idData from "./ll1-ids.json" with { type: "json" };
import type { AlgCase } from "./types";

export type Ll1Turn = "" | "U" | "U'" | "U2";

export interface Ll1OllInfo {
  /** 「oll-33」 */
  oll: string;
  /** 묶음 차례 번호(「33」) */
  num: string;
  bundle: Ll1BundleKey;
  caseIds: string[];
}

const RAW = idData as [string, string, string][];

/** OLL 50(묶음 차례 → OLL 강 차례), 경우는 경우 목록 차례 */
export const LL1_OLLS: Ll1OllInfo[] = RAW.map(([num, tails]) => {
  const oll = `oll-${num}`;
  const bundle = LL_PICKS.find((p) => p.id === oll)?.lesson as Ll1BundleKey;
  return {
    oll,
    num,
    bundle,
    caseIds: tails.split(" ").map((t) => `ll1-o${num}-${t}`),
  };
});

export const LL1_IDS: string[] = LL1_OLLS.flatMap((o) => o.caseIds);

/** 강에서 가르치는 갈래(ll1-picks.ts `ll1TeachRoles`가 정한 것, 생성 스크립트가 id 자료에 적어 둠) */
export type Ll1TeachRole =
  | { role: "combo" }
  | { role: "new" }
  | {
      role: "pair";
      src: string;
      rel: "inverse" | "mirror" | "inverse-mirror";
    };

const REL_LETTER = {
  i: "inverse",
  m: "mirror",
  b: "inverse-mirror",
} as const;

const ROLES: Map<string, Ll1TeachRole> = new Map(
  RAW.flatMap(([, , roles], k) => {
    const ids = (LL1_OLLS[k] as Ll1OllInfo).caseIds;
    return roles.split(" ").map((t, i): [string, Ll1TeachRole] => {
      const id = ids[i] as string;
      if (t === "c") return [id, { role: "combo" }];
      if (t === "n") return [id, { role: "new" }];
      return [
        id,
        {
          role: "pair",
          src: LL1_IDS[Number(t.slice(1))] as string,
          rel: REL_LETTER[t[0] as keyof typeof REL_LETTER],
        },
      ];
    });
  }),
);

/** 경우를 강에서 가르치는 갈래 */
export function ll1Role(id: string): Ll1TeachRole {
  const r = ROLES.get(id);
  if (!r) throw new Error(`1LLL 갈래 없음: ${id}`);
  return r;
}

const TURN_OF: Record<string, Ll1Turn> = {
  "0": "",
  u: "U",
  ui: "U'",
  u2: "U2",
};

/** id 풀기: 「ll1-o33-ua-ui」 → OLL·남는 PLL·그 PLL 공식 앞 윗면 돌리기(PLL이 없으면 null) */
export function ll1Parse(id: string): {
  oll: string;
  pll: string | null;
  pllPre: Ll1Turn;
} {
  const m = id.match(/^ll1-o(\d+)-([a-z]+)(?:-(0|u|ui|u2))?$/);
  if (!m) throw new Error(`1LLL 경우 id가 아님: ${id}`);
  const [, num, p, t] = m;
  return {
    oll: `oll-${num}`,
    pll: p === "skip" ? null : `pll-${p}`,
    pllPre: TURN_OF[t ?? "0"] as Ll1Turn,
  };
}

/** 「pll-ua」 → 「Ua퍼뮤」 */
export const pllShort = (id: string): string => {
  const s = id.replace(/^pll-/, "");
  return `${s[0]?.toUpperCase()}${s.slice(1)}퍼뮤`;
};

/** 경우 이름 「OLL 33 + U' + Ua퍼뮤」, OLL 공식만으로 다 맞으면 「OLL 33 + PLL 없음」(ll1-cases.ts와 같은 꼴) */
export function ll1Name(id: string): string {
  const { oll, pll, pllPre } = ll1Parse(id);
  const o = oll.replace("oll-", "OLL ");
  return `${o} + ${pll && pllPre ? `${pllPre} + ` : ""}${pll ? pllShort(pll) : "PLL 없음"}`;
}

/** 훈련 묶음 키(OLL 하나 = 묶음 하나): 「1lll-o33」 */
export const ll1GroupKey = (oll: string): `1lll-o${string}` =>
  `1lll-o${oll.replace("oll-", "")}`;

export const ll1OllInfo = (oll: string): Ll1OllInfo => {
  const o = LL1_OLLS.find((x) => x.oll === oll);
  if (!o) throw new Error(`1LLL OLL 없음: ${oll}`);
  return o;
};

// ── 공식(나중에 불러옴) ──

let algs: Map<string, { pre: Ll1Turn; alg: string }> | null = null;

function fill(data: Record<string, string[]>): void {
  const m = new Map<string, { pre: Ll1Turn; alg: string }>();
  for (const o of LL1_OLLS) {
    const list = data[`o${o.num}`];
    if (!list || list.length !== o.caseIds.length)
      throw new Error(`1LLL 공식 자료가 경우 목록과 다름: ${o.oll}`);
    o.caseIds.forEach((id, i) => {
      const [pre, alg] = (list[i] as string).split("|") as [Ll1Turn, string];
      m.set(id, { pre, alg });
    });
  }
  algs = m;
}
if (LL1_DATA_SYNC) fill(LL1_DATA_SYNC.algs);

/** 1LLL 공식을 불러왔나 */
export const ll1AlgsReady = (): boolean => algs !== null;

/** 1LLL 공식을 불러온다(1LLL 훈련·표·강을 열 때) */
export async function loadLl1Algs(): Promise<void> {
  if (algs) return;
  const m = await import("./ll1-algs.json");
  if (!algs) fill(m.default as unknown as Record<string, string[]>);
}

/** 경우의 공식 앞 윗면 돌리기와 공식(불러오기 전에는 오류) */
export function ll1Alg(id: string): { pre: Ll1Turn; alg: string } {
  const a = algs?.get(id);
  if (!a)
    throw new Error(`1LLL 공식이 없음(불러오기 전이거나 모르는 id): ${id}`);
  return a;
}

let cases: AlgCase[] | null = null;

/** 훈련 묶음의 경우(불러오기 전에는 빈 목록). 대표 공식은 공식 앞 윗면 돌리기를 뺀 공식(훈련은 앞뒤 윗면 돌리기를 봐준다) */
export function ll1AlgCases(): AlgCase[] {
  if (cases) return cases;
  if (!algs) return [];
  cases = LL1_IDS.map((id) => ({
    id,
    set: "1lll",
    name: ll1Name(id),
    group: ll1Parse(id).oll,
    algs: [ll1Alg(id).alg],
  }));
  return cases;
}

/** 묶음 이름(묶음 값 = OLL id): 「OLL 33」 */
export const LL1_GROUPS: Record<string, string> = Object.fromEntries(
  LL1_OLLS.map((o) => [o.oll, `OLL ${o.num}`]),
);
