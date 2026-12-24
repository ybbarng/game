import { chessBotFor } from "@game/chess-ai";
import type {
  Action,
  ChessRules,
  ChessState,
  ChessView,
  GameEvent,
} from "@game/chess-engine";

import { boardRoom } from "@/components/board-room";

import { chessKit } from "./kit";
import { chessSession } from "./session";
import { useChess } from "./store";

/** 친구와 체스(`BoardOnlineScreen`)에서 체스만 다른 것 */
export const chessOnline = boardRoom<
  ChessRules,
  ChessState,
  ChessView,
  Action,
  GameEvent
>({
  kit: chessKit,
  name: "체스",
  shareTitle: "체스 한 판 두자",
  session: chessSession,
  useStore: useChess,
  botFor: chessBotFor,
  rulesSummary: () => "첫 판 백(먼저 둠)은 무작위 · 판마다 백·흑 바꿈",
});
