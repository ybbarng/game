// @vitest-environment node
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";

import { testsRoundEndCut } from "@/hwatu/round-end-cut-suite";

import { minhwatuRoomKit } from "./fair-table";

testsRoundEndCut({
  name: "민화투",
  kit: minhwatuRoomKit,
  rules: { ...STANDARD_RULES, players: 2, rounds: 2 },
  bot: minhwatuBeginnerBot,
} as never);
