// @vitest-environment node
import { testsRoundEndCut } from "@/hwatu/round-end-cut-suite";
import { TABLES } from "@/hwatu/two-round-fixture";

testsRoundEndCut(TABLES[1] as never);
