import { badukBotFor } from "@game/baduk-ai";
import type {
  Action,
  BadukRules,
  BadukState,
  BadukView,
  GameEvent,
} from "@game/baduk-engine";

import { boardRoom } from "@/components/board-room";
import { turnOrderLabel } from "@/components/wins-options";

import { badukKit } from "./kit";
import { badukSession } from "./session";
import { useBaduk } from "./store";

/** 친구와 바둑(`BoardOnlineScreen`)에서 바둑만 다른 것 */
export const badukOnline = boardRoom<
  BadukRules,
  BadukState,
  BadukView,
  Action,
  GameEvent
>({
  kit: badukKit,
  name: "바둑",
  shareTitle: "바둑 한 판 두자",
  session: badukSession,
  useStore: useBaduk,
  botFor: badukBotFor,
  rulesSummary: (rules) =>
    `${rules.size}줄 · 덤 ${rules.komi} · ${turnOrderLabel(rules.winsToFinish, {
      first: "흑(먼저 둠)은",
      swap: "흑백",
      draws: false,
    })}`,
});
