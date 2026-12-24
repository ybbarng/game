// @vitest-environment node
import { describe } from "vitest";

import {
  AT_NEXT_ROUND,
  BACK_AT_ROUND_END,
  describePasses,
  LOG_COMES_LATE,
} from "./quit-midway-suite";
import { openLongTrickRoom, TRICK_TABLES } from "./trick-room-fixture";

const tables = TRICK_TABLES.filter((t) => t.name === "마이티");

describe.each(tables)("$name 암호화방", (table) => {
  describePasses(
    () => openLongTrickRoom(table),
    [AT_NEXT_ROUND, LOG_COMES_LATE, BACK_AT_ROUND_END],
  );
});
