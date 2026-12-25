import {
  type Action,
  createMatch,
  type MatchState,
  presetRules,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import {
  type AnsweredQuery,
  askedForNothing,
  type FairLogged,
  QUERY_USE_UNKNOWN,
  unusedQuery,
} from "./audit";
import type { FairQuery } from "./messages";

const first = createMatch({ rules: presetRules("standard6"), seed: 1 }).state;
const second: MatchState = { ...first, roundNumber: 2 };

const by = (seat: number, action: unknown): FairLogged => ({
  seat,
  action: action as Action,
});
const PASS = by(2, { type: "pass" });
const KILL = by(0, { type: "kill", card: "SA" });
const PLAY = by(3, { type: "play", card: "H5", deckSlot: 12 });
const QUIT = by(0, { type: "retire" });

const kill: FairQuery = { kind: "kill", deal: 1, card: "SA" };
const friend: FairQuery = { kind: "friend", deal: 1, seat: 1, slot: 12 };

/** 방장이 기록 1번째(0부터)에 쓴다고 한 물음 */
const asked = (
  query: FairQuery,
  more: Partial<AnsweredQuery> = {},
): AnsweredQuery => ({
  query,
  by: { at: 1, seat: 0, action: {} },
  hostReloaded: false,
  ...more,
});
const blamed = (query: FairQuery) => ({
  ok: false,
  index: 1,
  seat: 0,
  reason: askedForNothing(query),
});

describe("답해 준 물음의 걸음이 기록에 있는지(unusedQuery)", () => {
  it.each([
    ["죽이기 물음은 그 카드의 죽이기가 있으면", kill, KILL],
    ["프렌드 물음은 그 자리의 카드를 냈으면", friend, PLAY],
  ])("%s 문제없다", (_, query, used) => {
    const log = [PASS, used, QUIT];
    expect(unusedQuery([asked(query)], log, [first, first, first])).toEqual({
      ok: true,
    });
  });

  it.each([
    ["다른 카드를 죽였으면", kill, by(0, { type: "kill", card: "HA" })],
    [
      "다른 자리의 카드를 냈으면",
      friend,
      by(3, { ...PLAY.action, deckSlot: 9 }),
    ],
  ])("%s 방장을 짚는다", (_, query, other) => {
    const log = [PASS, other, QUIT];
    expect(unusedQuery([asked(query)], log, [first, first, first])).toEqual(
      blamed(query),
    );
  });

  it("같은 걸음이 다른 판에만 있으면 방장을 짚는다", () => {
    const log = [PASS, PASS, KILL, QUIT];
    const states = [first, first, second, second];
    expect(unusedQuery([asked(kill)], log, states)).toEqual(blamed(kill));
  });

  it("쓴다고 한 자리에서 게임을 그만뒀으면 문제없다", () => {
    expect(unusedQuery([asked(kill)], [PASS, QUIT], [first, first])).toEqual({
      ok: true,
    });
  });

  it("쓴다고 한 자리를 지나서 그만뒀으면 방장을 짚는다", () => {
    const log = [PASS, PASS, QUIT];
    expect(unusedQuery([asked(kill)], log, [first, first, first])).toEqual(
      blamed(kill),
    );
  });

  it("아직 하는 중인 판의 물음은 보지 않는다", () => {
    expect(unusedQuery([asked(kill)], [PASS, PASS], [first, first])).toEqual({
      ok: true,
    });
  });

  describe("무엇에 쓰는지 알리지 않는 예전 화면의 방장", () => {
    const log = [PASS, PASS, PASS];
    const states = [first, first, second, second];

    it("걸음이 없으면 방장을 짚는다", () => {
      const query = asked(kill, { by: null });
      expect(unusedQuery([query], log, states)).toMatchObject({
        ok: false,
        seat: 0,
        reason: askedForNothing(kill),
      });
    });

    it("답한 뒤 방장이 새로고침했으면 확인하지 못한 것으로 둔다", () => {
      const query = asked(kill, { by: null, hostReloaded: true });
      expect(unusedQuery([query], log, states)).toEqual({
        ok: true,
        unchecked: QUERY_USE_UNKNOWN,
      });
    });

    it("그 판에서 그만뒀으면 확인하지 못한 것으로 둔다", () => {
      const query = asked(kill, { by: null });
      expect(unusedQuery([query], [PASS, QUIT], [first, first])).toEqual({
        ok: true,
        unchecked: QUERY_USE_UNKNOWN,
      });
    });
  });

  it("쓰는 걸음을 알린 방장은 새로고침해도 그 걸음을 해야 한다", () => {
    const log = [PASS, PASS, PASS];
    const query = asked(kill, { hostReloaded: true });
    expect(unusedQuery([query], log, [first, first, second])).toEqual(
      blamed(kill),
    );
  });
});
