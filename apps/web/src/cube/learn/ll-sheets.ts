// 전체 OLL 57·PLL 21 묶음 열람 표(docs/57 3절 2, 고정 규칙 1절 「공식이 많은 단계는 윗면 평면도와 공식을 나란히 열람,
// 누르면 훈련, 다 익혔는지 확인」). 화면은 components/LlSheet.tsx가 그린다. 강(docs/57 6절 3·4번)은 쪽의 `sheet`에
// 이 이름을 적어 쓴다. 글은 `sheetText`가 읽어 용어 순서 시험이 강 글과 함께 본다.
import {
  applyMoves,
  invertMoves,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import { ro } from "@/lib/josa";
import { COLL_PICKS, type CollPick, collGrip, collLook } from "./coll-picks";
import { LL_CASES, type LlCase } from "./full-ll-picks";
import { zbllCatalog } from "./ll-cases";
import {
  LL_GROUPS,
  LL_SET_CASES,
  type LlGroup,
  type LlSet,
  llGroupsOf,
} from "./ll-groups";
import type { SheetName } from "./types";
import { ZBLL_PICKS } from "./zbll-picks";
import { tranRule } from "./zbll-recog";

export type LlSheetName = Exclude<
  Extract<SheetName, `ll-${string}`>,
  "ll-compare"
>;

export const isLlSheet = (name: SheetName): name is LlSheetName =>
  name.startsWith("ll-") && name !== "ll-compare";

/** 「-all」 표인가(묶음별 평면도만) */
export const isLlOverview = (name: LlSheetName) => name.endsWith("-all");

/** 표가 보이는 묶음과 그 묶음 이름(PLL·OLL·COLL) */
export function llSheetGroups(name: LlSheetName): {
  set: LlSet;
  groups: LlGroup[];
} {
  if (name === "ll-pll-all") return { set: "pll", groups: llGroupsOf("pll") };
  if (name === "ll-oll-all") return { set: "oll", groups: llGroupsOf("oll") };
  if (name === "ll-coll-all")
    return { set: "coll", groups: llGroupsOf("coll") };
  if (name === "ll-zbll-all")
    return { set: "zbll", groups: llGroupsOf("zbll") };
  const g = LL_GROUPS.find((x) => `ll-${x.key}` === name);
  if (!g) throw new Error(`묶음 표 없음: ${name}`);
  return { set: g.set, groups: [g] };
}

/** 표에 보이는 경우 하나: 그림을 만드는 공식, 공식(덩어리), 알아보는 법·쥐는 법 */
export type LlShown = Pick<
  LlCase,
  "id" | "picture" | "auf" | "alg" | "chunks" | "look" | "grip"
>;

/**
 * COLL 경우를 표의 꼴로: 그림은 알아보는 쥔 모양(공식 앞 윗면 돌리기 `pre`까지 거꾸로 친 것)이고, 공식은 `pre`를 첫
 * 덩어리로 붙인 것이다(그림 그대로 쥐고 차례대로 치면 코너 블럭이 맞는다)
 */
function collShown(p: CollPick): LlShown {
  const alg = `${p.pre} ${p.alg}`.trim();
  return {
    id: p.id,
    picture: alg,
    auf: "",
    alg,
    chunks: p.pre ? [{ moves: p.pre }, ...p.chunks] : p.chunks,
    look: collLook(p),
    grip: collGrip(p),
  };
}

const COLL_SHOWN = COLL_PICKS.map(collShown);

/**
 * ZBLL 경우를 표의 꼴로(docs/47 16-67): 그림은 COLL 강 쥔 모양(Tran 꼴 알아보는 글이 이 쥔 모양 기준이다)이고, 공식은 공식 앞
 * 윗면 돌리기 + 고른 공식 + 공식 뒤 윗면 돌리기(그림 그대로 쥐고 차례대로 치면 다 맞는다)
 */
function zbllShown(id: string): LlShown | undefined {
  const p = ZBLL_PICKS[id];
  const c = zbllCatalog().cases.find((x) => x.id === id);
  if (!p || !c) return undefined;
  const solve = [p.pre, p.alg, p.post].filter((m) => m !== "").join(" ");
  const grip = p.pre
    ? `알아본 뒤 ${ro(p.pre)} 윗면을 돌리고 공식을 쳐요.`
    : "알아본 그대로 공식을 쳐요.";
  return {
    id,
    picture: solve,
    auf: "",
    alg: solve,
    chunks: [
      ...(p.pre ? [{ moves: p.pre }] : []),
      ...p.chunks.map((k) => ({ moves: k.moves })),
      ...(p.post ? [{ moves: p.post }] : []),
    ],
    look: tranRule(c.held).say,
    grip: p.post ? `${grip} 끝나면 ${ro(p.post)} 윗면을 맞춰요.` : grip,
  };
}
const zbllShownCache = new Map<string, LlShown | undefined>();

/** 표에 보이는 경우(전체 OLL·PLL 고른 것, COLL, ZBLL). 없으면 undefined */
export function llShownById(id: string): LlShown | undefined {
  if (id.startsWith("zbll-")) {
    if (!zbllShownCache.has(id)) zbllShownCache.set(id, zbllShown(id));
    return zbllShownCache.get(id);
  }
  return (
    LL_CASES.find((x) => x.id === id) ?? COLL_SHOWN.find((x) => x.id === id)
  );
}

export function llCase(id: string): LlShown {
  const c = llShownById(id);
  if (!c) throw new Error(`경우 없음: ${id}`);
  return c;
}

/**
 * 경우 이름. 강 글과 같은 꼴: PLL은 「Ua퍼뮤」(사이트 자료 이름 「Ua 퍼뮤(엣지 셋 돌리기, …)」의 띄어쓰기와 괄호 풀이를 뺀
 * 것: 강 글은 공식 이름에 「퍼뮤」를 붙여 쓰고, 풀이의 「엣지 셋」은 블럭 낱말 규칙과 어긋난다), OLL은 「OLL 57」(사이트 자료
 * 이름 「H(엣지 둘 뒤집힘)」 등은 「모양」 없는 H와 블럭 없는 엣지를 써서 강 글의 번호로 부른다. 자료 이름은 Cubie 공식
 * 연습과 함께 쓰여 그대로 둔다)
 */
export function llCaseName(set: LlSet, id: string): string {
  if (set === "oll") return `OLL ${id.slice(4)}`;
  if (set === "coll") return COLL_PICKS.find((p) => p.id === id)?.name ?? id;
  if (set === "zbll")
    return zbllCatalog().cases.find((c) => c.id === id)?.name ?? id;
  const name = LL_SET_CASES[set].find((c) => c.id === id)?.name ?? id;
  return name.replace(/\s*\(.*\)$/, "").replace(/ 퍼뮤$/, "퍼뮤");
}

/**
 * 표에 그리는 모양: 맞춘 큐브를 흰 면 아래로(z2) 쥐고 그림 공식의 거꾸로, 그다음 쥐는 법대로 윗면 돌리기. 그래서 그림
 * 그대로 쥐고 고른 공식을 치면 된다(PLL은 공식 뒤 윗면 돌리기가 남을 수 있다)
 */
export function llShownState(c: Pick<LlShown, "picture" | "auf">): PuzzleState {
  return applyMoves(3, solvedCube(3), [
    ...parseMoves(3, "z2"),
    ...invertMoves(parseMoves(3, c.picture)),
    ...parseMoves(3, c.auf),
  ]);
}

/** 표의 글(용어 순서 시험용): 묶음 이름, 경우마다 이름·알아보는 법·쥐는 법 */
export function llSheetText(name: LlSheetName): string {
  const { set, groups } = llSheetGroups(name);
  return groups
    .flatMap((g) =>
      isLlOverview(name)
        ? [g.label]
        : [
            g.label,
            ...g.caseIds.flatMap((id) => {
              const c = llCase(id);
              return [llCaseName(set, id), c.look, c.grip];
            }),
          ],
    )
    .join("\n");
}
