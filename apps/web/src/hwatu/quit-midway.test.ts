// @vitest-environment node
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES } from "@game/minhwatu-engine";
import { describe } from "vitest";

import { minhwatuRoomKit } from "@/minhwatu/fair-table";
import { BACK_AT_ROUND_END, describePasses } from "@/net/quit-midway-suite";

import { openTable, TABLES } from "./two-round-fixture";

const MINHWATU = {
  name: "민화투",
  kit: minhwatuRoomKit,
  rules: { ...STANDARD_RULES, rounds: 2 },
  bot: minhwatuBeginnerBot,
};
const tables = [...TABLES.filter((t) => t.name === "고스톱"), MINHWATU];

describe.each(tables)("$name 암호화방", (table) => {
  describePasses(
    async () => (await openTable(table as never)) as never,
    [BACK_AT_ROUND_END],
  );
});
