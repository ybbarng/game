// @vitest-environment node
import { it } from "vitest";

import { passesFirstGiven } from "./pass-repick-suite";

it("카드를 다시 골라도 방장은 처음 건넨 석 장을 받는다", () =>
  passesFirstGiven([3]));
