// @vitest-environment node
/** 나이롱뽕 암호화방: 참가자가 열쇠를 모두 낸 판에 다시 계산이 닿지 못한 경우(고스톱은 unreached-round.test.ts) */
import { TABLES } from "./two-round-fixture";
import { unreachedRoundSuite } from "./unreached-round-suite";

unreachedRoundSuite(TABLES[1] as (typeof TABLES)[number]);
