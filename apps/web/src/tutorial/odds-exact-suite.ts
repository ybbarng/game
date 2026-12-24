/*
 * 시험 도우미: 내 화면이 똑같은 판을 모두 늘어놓아 확률을 센다. 단원의 셈(odds-quiz.ts)과 조합 공식(card-odds.ts)을 쓰지 않는다.
 * 못 본 카드마다 갈 수 있는 자리는 엔진 규칙으로 정하고(void-worlds-suite.ts), 세는 것은 count-deals-suite.ts가 한다.
 */
import type { Card, RuleSet } from "@game/mighty-engine";

import { countDeals, type Found } from "./count-deals-suite";
import type { RecordGame } from "./mighty-record";
import { Worlds } from "./void-worlds-suite";

export type { Found } from "./count-deals-suite";

/** 될 수 있는 판의 수와, 그 가운데 찾는 카드가 `ok`대로 놓인 판의 수. 자리는 묻은 카드(`BURIED`)까지다 */
export const countWorlds = (
  game: RecordGame,
  watch: (card: Card) => boolean,
  ok: (found: Found) => boolean,
  rules?: RuleSet,
): { hits: bigint; all: bigint } =>
  countDeals(new Worlds(game, rules), watch, ok);
