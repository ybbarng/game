import { omokBotFor } from "@game/omok-ai";
import type {
  Action,
  GameEvent,
  OmokRules,
  OmokState,
  OmokView,
} from "@game/omok-engine";

import { boardRoom } from "@/components/board-room";

import { omokKit } from "./kit";
import { omokSession } from "./session";
import { useOmok } from "./store";

/** 옵션 설명(`VARIANT_INFO`)을 보지 않은 참가자도 알게 금지 자리까지 적는다 */
const VARIANT_SUMMARY: Record<OmokRules["variant"], string> = {
  standard: "일반 규칙(3·3 금지, 여섯은 이기지 않음)",
  free: "자유 규칙(금지 자리 없음, 다섯 이상이면 이김)",
  renju: "렌주 규칙(흑만 3·3, 4·4, 여섯 이상 금지)",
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
    return `${VARIANT_SUMMARY[rules.variant]} · 첫 판 흑은 무작위 · 판마다 흑백 바꿈`;
  },
});
