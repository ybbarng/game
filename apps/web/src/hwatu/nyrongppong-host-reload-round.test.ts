// @vitest-environment node
import { hostReloadPasses } from "./host-reload-round-room";
import { TABLES } from "./two-round-fixture";

hostReloadPasses(TABLES.filter((t) => t.name === "나이롱뽕"));
