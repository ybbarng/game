// 열람 표에 보이는 ZBLL 경우(docs/47 16-68). 고른 공식 자료(`zbll-picks.json`)가 커서 이 모듈은 ZBLL 열람 표·확인 화면을 열 때만
// 불러온다(`ll-sheets.ts` `loadZbllShown`). 그림은 COLL 강 쥔 모양(Tran 꼴 알아보는 글이 이 쥔 모양 기준이다)이고, 공식은 공식 앞
// 윗면 돌리기 + 고른 공식 + 공식 뒤 윗면 돌리기(그림 그대로 쥐고 차례대로 치면 다 맞는다).
import { ro } from "@/lib/josa";
import { zbllCatalog } from "./ll-cases";
import type { LlShown } from "./ll-sheets";
import { ZBLL_PICKS } from "./zbll-picks";
import { tranRule } from "./zbll-recog";

const cache = new Map<string, LlShown | undefined>();

export function zbllShown(id: string): LlShown | undefined {
  if (cache.has(id)) return cache.get(id);
  const p = ZBLL_PICKS[id];
  const c = zbllCatalog().cases.find((x) => x.id === id);
  let out: LlShown | undefined;
  if (p && c) {
    const solve = [p.pre, p.alg, p.post].filter((m) => m !== "").join(" ");
    const rule = tranRule(c.held);
    const grip = p.pre
      ? `알아본 뒤 ${ro(p.pre)} 윗면을 돌리고 공식을 쳐요.`
      : "알아본 그대로 공식을 쳐요.";
    out = {
      id,
      picture: solve,
      auf: "",
      alg: solve,
      chunks: [
        ...(p.pre ? [{ moves: p.pre }] : []),
        ...p.chunks.map((k) => ({ moves: k.moves })),
        ...(p.post ? [{ moves: p.post }] : []),
      ],
      look: rule.say,
      head: rule.refSay,
      rowLook: rule.row,
      grip: p.post ? `${grip} 끝나면 ${ro(p.post)} 윗면을 맞춰요.` : grip,
    };
  }
  cache.set(id, out);
  return out;
}
