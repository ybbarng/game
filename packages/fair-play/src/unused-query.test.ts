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
import { UNDONE_DIFFERS } from "./key-release";
import type { FairQuery } from "./messages";

const first = createMatch({ rules: presetRules("standard6"), seed: 1 }).state;
const second: MatchState = { ...first, roundNumber: 2 };

const by = (seat: number, action: unknown): FairLogged => ({
  seat,
  action: action as Action,
});
const PASS = by(2, { type: "pass" });
const KILL = by(0, { type: "kill", card: "SA" });
const OTHER_KILL = by(0, { type: "kill", card: "HA" });
const PLAY = by(3, { type: "play", card: "H5", deckSlot: 12 });
const OTHER_PLAY = by(3, { type: "play", card: "H7", deckSlot: 9 });
const QUIT = by(0, { type: "retire" });

const kill: FairQuery = { kind: "kill", deal: 1, card: "SA" };
const friend: FairQuery = { kind: "friend", deal: 1, seat: 1, slot: 12 };

/** 방장이 기록 `at`번째(0부터)에 이 행동을 한다고 약속한 물음 */
const promised = (
  query: FairQuery,
  { seat, action }: FairLogged,
  at = 1,
): AnsweredQuery => ({
  query,
  at,
  by: { at, seat, action },
  hostReloaded: false,
});
const blamed = (query: FairQuery, index = 1) => ({
  ok: false,
  index,
  seat: 0,
  reason: askedForNothing(query),
});

describe("답해 준 물음의 행동이 기록에 있는지(unusedQuery)", () => {
  it.each([
    ["죽이기 물음은 그 자리에서 그 카드를 죽였으면", kill, KILL],
    ["프렌드 물음은 그 자리에서 그 카드를 냈으면", friend, PLAY],
  ])("%s 문제없다", (_, query, step) => {
    const log = [PASS, step, QUIT];
    expect(
      unusedQuery([promised(query, step)], log, [first, first, first]),
    ).toEqual({ ok: true });
  });

  it.each([
    ["다른 카드를 죽였으면", kill, KILL, OTHER_KILL],
    ["다른 카드를 냈으면", friend, PLAY, OTHER_PLAY],
    ["다른 사람이 냈으면", friend, PLAY, { ...PLAY, seat: 4 }],
  ])(
    "약속한 자리에서 %s 뒤에 약속한 행동을 해도 방장을 짚는다",
    (_, query, step, done) => {
      const log = [PASS, done, step, QUIT];
      expect(
        unusedQuery([promised(query, step)], log, [first, first, first, first]),
      ).toEqual(blamed(query));
    },
  );

  it("한 판에 두 번 죽이면 물음마다 약속한 자리에서 찾는다", () => {
    const second: FairQuery = { kind: "kill", deal: 1, card: "HA" };
    const queries = [promised(kill, KILL, 1), promised(second, OTHER_KILL, 2)];
    const states = [first, first, first, first];
    expect(
      unusedQuery(queries, [PASS, KILL, OTHER_KILL, QUIT], states),
    ).toEqual({ ok: true });
    expect(unusedQuery(queries, [PASS, KILL, KILL, QUIT], states)).toEqual(
      blamed(second, 2),
    );
  });

  it("약속한 자리에서 게임을 그만뒀으면 문제없다", () => {
    expect(
      unusedQuery([promised(kill, KILL)], [PASS, QUIT], [first, first]),
    ).toEqual({ ok: true });
  });

  it("방장이 새로고침해도 약속한 행동을 해야 한다", () => {
    const query = { ...promised(kill, KILL), hostReloaded: true };
    const log = [PASS, PASS, QUIT];
    expect(unusedQuery([query], log, [first, first, first])).toEqual(
      blamed(kill),
    );
  });

  it("되돌려진 약속과 다르게 했으면 누구도 짚지 않고, 그대로 한 약속은 문제없다", () => {
    const undone = { ...promised(kill, KILL), undone: true as const };
    const states = [first, first, first];
    expect(unusedQuery([undone], [PASS, PASS, QUIT], states)).toEqual({
      ok: false,
      index: 1,
      seat: null,
      reason: UNDONE_DIFFERS,
    });
    expect(unusedQuery([undone], [PASS, KILL, QUIT], states)).toEqual({
      ok: true,
    });
  });

  it("되돌려지지 않은 약속도 어겼으면 방장을 짚는다", () => {
    const queries = [
      { ...promised(kill, KILL), undone: true as const },
      promised(friend, PLAY),
    ];
    expect(
      unusedQuery(queries, [PASS, PASS, QUIT], [first, first, first]),
    ).toEqual(blamed(friend));
  });

  it("아직 하지 않은 약속은 게임이 끝나기 전에는 보지 않는다", () => {
    expect(unusedQuery([promised(kill, KILL)], [PASS], [first, first])).toEqual(
      { ok: true },
    );
  });

  describe("카드를 다 열지 못해 다시 계산하지 못한 둘째 판(states는 첫 판에서 끝난다)", () => {
    const query: FairQuery = { ...kill, deal: 2 };
    const states = [first, first];

    it("약속한 행동이 기록에 있으면 문제없다", () => {
      const log = [PASS, PASS, KILL, QUIT];
      expect(unusedQuery([promised(query, KILL, 2)], log, states)).toEqual({
        ok: true,
      });
    });

    it("약속한 행동이 기록에 없으면 방장을 짚는다", () => {
      const log = [PASS, PASS, OTHER_KILL, QUIT];
      expect(unusedQuery([promised(query, KILL, 2)], log, states)).toEqual(
        blamed(query, 2),
      );
    });
  });

  describe("약속하지 않는 예전 화면의 방장", () => {
    const asked: AnsweredQuery = {
      query: kill,
      at: 1,
      by: null,
      hostReloaded: false,
    };
    const log = [PASS, PASS, PASS];
    const states = [first, first, second, second];
    const unchecked = { ok: true, unchecked: QUERY_USE_UNKNOWN };

    it.each([
      ["죽이기 물음에 답한 바로 다음 행동이 그 죽이기면", kill, KILL],
      ["프렌드 물음에 답한 바로 다음 행동이 그 카드 내기면", friend, PLAY],
    ])("%s 문제없다", (_, query, step) => {
      const log = [PASS, step, PASS];
      expect(unusedQuery([{ ...asked, query }], log, states)).toEqual({
        ok: true,
      });
    });

    it.each([
      ["없으면", log],
      ["다른 판에만 있으면", [PASS, PASS, KILL]],
    ])("그 판에 그 행동이 %s 방장을 짚는다", (_, done) => {
      expect(unusedQuery([asked], done, states)).toEqual(blamed(kill, 2));
    });

    it.each([
      ["죽이기", kill, KILL],
      ["프렌드", friend, PLAY],
    ])(
      "%s 물음의 카드를 바로 다음이 아니라 그 판의 뒤 행동에서 쓰면 확인하지 못한 것으로 둔다",
      (_, query, step) => {
        const done = [PASS, PASS, step];
        const sameRound = [first, first, first, second];
        expect(unusedQuery([{ ...asked, query }], done, sameRound)).toEqual(
          unchecked,
        );
      },
    );

    it("답한 뒤 방장이 새로고침했으면 확인하지 못한 것으로 둔다", () => {
      expect(
        unusedQuery([{ ...asked, hostReloaded: true }], log, states),
      ).toEqual(unchecked);
    });

    it("그 판에서 그만뒀으면 확인하지 못한 것으로 둔다", () => {
      expect(unusedQuery([asked], [PASS, QUIT], [first, first])).toEqual(
        unchecked,
      );
    });

    it("다시 계산하지 못한 판의 물음이면 확인하지 못한 것으로 둔다", () => {
      const later = { ...asked, query: { ...kill, deal: 2 } };
      expect(
        unusedQuery([later], [PASS, PASS, PASS, QUIT], [first, first]),
      ).toEqual(unchecked);
    });

    it("아직 하는 중인 판의 물음은 보지 않는다", () => {
      expect(unusedQuery([asked], [PASS, PASS], [first, first])).toEqual({
        ok: true,
      });
    });
  });
});
