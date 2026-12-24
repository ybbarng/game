import { janggiBotFor } from "@game/janggi-ai";
import type {
  Action,
  GameEvent,
  JanggiRules,
  JanggiState,
  JanggiView,
} from "@game/janggi-engine";

import { boardRoom } from "@/components/board-room";

import { janggiKit } from "./kit";
import { janggiSession } from "./session";
import { useJanggi } from "./store";

/** 옵션 설명(`BIKJANG_INFO`)을 보지 않은 참가자도 알게 빅장의 뜻까지 적는다 */
const BIKJANG_SUMMARY: Record<JanggiRules["bikjang"], string> = {
  score: "빅장(두 궁이 마주 봄)은 점수로",
  forbidden: "빅장(두 궁이 마주 봄) 금지",
};

/** 친구와 장기(`BoardOnlineScreen`)에서 장기만 다른 것 */
export const janggiOnline = boardRoom<
  JanggiRules,
  JanggiState,
  JanggiView,
  Action,
  GameEvent
>({
  kit: janggiKit,
  name: "장기",
  shareTitle: "장기 한 판 두자",
  session: janggiSession,
  useStore: useJanggi,
  botFor: janggiBotFor,
  rulesSummary(rules) {
    return `${BIKJANG_SUMMARY[rules.bikjang]} · 첫 판 초(먼저 둠)는 무작위 · 판마다 초·한 바꿈`;
  },
});
