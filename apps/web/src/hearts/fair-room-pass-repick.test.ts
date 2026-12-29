// @vitest-environment node
import { it } from "vitest";

import { passesFirstGiven } from "./pass-repick-suite";

it("카드를 다시 골라도 다른 참가자와 컴퓨터는 처음 건넨 석 장을 받는다", () =>
  passesFirstGiven([1, 2]));
