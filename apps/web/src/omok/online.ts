import { omokBotFor } from "@game/omok-ai";
import type {
  Action,
  GameEvent,
  OmokRules,
  OmokState,
  OmokView,
} from "@game/omok-engine";

import { boardRoom } from "@/components/board-room";
import { turnOrderLabel } from "@/components/wins-options";

import { omokKit } from "./kit";
import { omokSession } from "./session";
import { useOmok } from "./store";

/** 옵션 설명(`VARIANT_INFO`)을 보지 않은 참가자도 알게 금지 자리까지 적는다 */
const VARIANT_SUMMARY: Record<OmokRules["variant"], string> = {
  standard: "일반 규칙(흑백 모두 3·3 금지, 여섯 이상은 이기지 않음)",
  free: "자유 규칙(금지 자리 없음, 여섯 이상도 이김)",
  renju: "렌주 규칙(흑만 3·3, 4·4, 여섯 이상 금지, 백은 여섯 이상도 이김)",
};

/** 친구와 오목(`BoardOnlineScreen`)에서 오목만 다른 것 */
export const omokOnline = boardRoom<
  OmokRules,
  OmokState,
  OmokView,
  Action,
  GameEvent
>({
  kit: omokKit,
  name: "오목",
  shareTitle: "오목 한 판 하자",
  session: omokSession,
  useStore: useOmok,
  botFor: omokBotFor,
  rulesSummary(rules) {
    const order = turnOrderLabel(rules.winsToFinish, {
      first: "흑(먼저 둠)은",
      swap: "흑백",
      draws: true,
    });
    return `${VARIANT_SUMMARY[rules.variant]} · ${order}`;
  },
});
