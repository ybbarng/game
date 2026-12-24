// @vitest-environment node
import { describe } from "vitest";

import { BACK_AT_ROUND_END, describePasses } from "@/net/quit-midway-suite";

import { openTable, TABLES } from "./two-round-fixture";

const tables = TABLES.filter((t) => t.name === "나이롱뽕");

describe.each(tables)("$name 암호화방", (table) => {
  describePasses(
    async () => (await openTable(table)) as never,
    [BACK_AT_ROUND_END],
  );
});
