// 열람 표에 보이는 1LLL 경우(docs/47 16-73). 고른 공식 묶음(`ll1-picks/<묶음>.json`)과 알아보기(`ll1-recog.ts`)가 들어 이 모듈은
// 1LLL OLL 표를 열 때만 불러온다(`ll-sheets.ts` `loadLl1Shown`). 그림은 OLL 강 쥔 모양(흰 면 아래로 쥐고 「공식 앞 윗면 돌리기 +
// 공식」을 거꾸로 친 것)이고, 공식은 공식 앞 윗면 돌리기 + 고른 공식(덩어리)이다. 그림 그대로 쥐고 차례대로 치면 다 맞는다
// (끝에 윗면 돌리기가 남을 수 있다).
import { copula, ro } from "@/lib/josa";
import { ll1Alg, ll1OllInfo, ll1Parse } from "./algs-1lll";
import { LL_HOLDS } from "./full-ll-picks";
import type { LlShown } from "./ll-sheets";
import { ll1Pick, ll1PickChunks } from "./ll1-picks";
import { ll1OllLook, mainUnit, STICKER_NAME, unitText } from "./ll1-recog";

const cache = new Map<string, LlShown>();

/** 표의 코너 꼴 칸 하나: 꼴 이름과 그림 방향으로 쥐었을 때 그 꼴인 경우 */
export interface Ll1SheetForm {
  name: string;
  ids: string[];
}

/**
 * OLL 열람 표를 코너 꼴(여섯)로 나눈 칸(접고 펴는 칸, 휴대폰에서 72줄이 한 번에 펼쳐지지 않게). 꼴 차례는 알아보기 ① 표와
 * 같고, 경우는 그 OLL 경우 목록 차례다. 대칭인 OLL은 그림 방향 줄이 없는 꼴을 뺀다(합치면 경우 목록과 같다)
 */
export function ll1SheetForms(oll: string, ids: string[]): Ll1SheetForm[] {
  const look = ll1OllLook(oll);
  return look.forms
    .map((f, k) => ({
      name: f.name,
      ids: ids.filter((id) => mainUnit(look, id).form === k),
    }))
    .filter((f) => f.ids.length > 0);
}

/** 1LLL 경우의 표 꼴(그 묶음 고른 공식을 불러온 뒤) */
export function ll1Shown(id: string): LlShown {
  const hit = cache.get(id);
  if (hit) return hit;
  const { oll } = ll1Parse(id);
  const { pre, alg } = ll1Alg(id);
  const pick = ll1Pick(ll1OllInfo(oll).bundle, id);
  const look = ll1OllLook(oll);
  const hold = LL_HOLDS[oll]?.grip ?? "";
  const turn = pre
    ? `알아본 뒤 ${ro(pre)} 윗면을 돌리고 공식을 쳐요.`
    : "알아본 그대로 공식을 쳐요.";
  const out: LlShown = {
    id,
    picture: `${pre} ${alg}`.trim(),
    auf: "",
    alg: `${pre} ${alg}`.trim(),
    chunks: [
      ...(pre ? [{ moves: pre }] : []),
      ...ll1PickChunks(pick).map((c) => ({ moves: c.moves })),
    ],
    look: unitText(look, mainUnit(look, id)),
    grip: `${hold} ${turn}`.trim(),
    // 열람 표 묶음 머리(docs/47 16-82): 줄 글의 「기준」이 어느 스티커인지
    head: `엣지 블럭 색을 견주는 기준 스티커는 ${copula(STICKER_NAME[look.ref] as string)}.`,
  };
  cache.set(id, out);
  return out;
}
