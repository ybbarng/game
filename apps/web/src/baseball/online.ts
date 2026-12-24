import { baseballBotFor } from "@game/baseball-ai";
import type {
  Action,
  BaseballRules,
  BaseballState,
  BaseballView,
  GameEvent,
} from "@game/baseball-engine";

import { boardRoom } from "@/components/board-room";
import { turnOrderLabel } from "@/components/wins-options";

import { baseballKit } from "./kit";
import { baseballSession } from "./session";
import { useBaseball } from "./store";

/**
 * 친구와 숫자야구(`BoardOnlineScreen`)에서 숫자야구만 다른 것.
 * 판 게임 공통 화면을 그대로 쓴다: 비밀은 방 화면이 아니라 저장소(`store.ts`)가 이 기기에만 두고,
 * 답하기·공개는 저장소가 화면을 받을 때 자동으로 낸다. 방·초대·검증·재연결은 오목과 같다
 */
export const baseballOnline = boardRoom<
  BaseballRules,
  BaseballState,
  BaseballView,
  Action,
  GameEvent
>({
  kit: baseballKit,
  name: "숫자야구",
  shareTitle: "숫자야구 한 판 하자",
  session: baseballSession,
  useStore: useBaseball,
  botFor: baseballBotFor,
  rulesSummary(rules) {
    const order = turnOrderLabel(rules.winsToFinish, {
      first: "선은",
      swap: "선",
      // 후공이 마지막 기회에 맞히면 비긴다. 먼저 맞히면 이기는 규칙에는 비기는 판이 없다
      draws: rules.fair,
    });
    return `${rules.digits}자리 · ${rules.zero ? "0~9" : "1~9"} · ${rules.fair ? "후공에게 한 번 더(공정 규칙)" : "먼저 맞히면 승"} · ${order}`;
  },
  rulesNote: () => "비밀 수는 각자 기기에만 있고 방장도 몰라요.",
});
