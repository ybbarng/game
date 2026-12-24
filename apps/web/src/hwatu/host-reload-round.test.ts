// @vitest-environment node
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";

import { hostReloadPasses } from "./host-reload-round-suite";
import { TABLES } from "./two-round-fixture";

// 나이롱뽕은 `nyrongppong-host-reload-round.test.ts`가 나눠 동시에 본다
hostReloadPasses([
  ...TABLES.filter((t) => t.name === "고스톱"),
  {
    name: "민화투",
    kit: minhwatuRoomKit,
    rules: { ...STANDARD_RULES, rounds: 2 },
    bot: minhwatuBeginnerBot,
  },
]);
