// @vitest-environment node

import type { RuleSet } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRoomKit } from "@/game/mighty-fair-table";

import { commit } from "./fairness";
import { OTHER_RULES } from "./guest-room";
import type { HostMessage } from "./protocol";
import {
  inside,
  openRoom,
  rules,
  type StartRoom,
  type Tell,
  until,
} from "./start-room-fixture";

const otherRules: RuleSet = { ...rules, minGoal: rules.minGoal + 1 };
const usualRules: Tell = (lobby) => ({
  ...lobby,
  ruleCode: mightyRoomKit.encodeRules(rules),
});
const withoutCommitments = (m: HostMessage): HostMessage => {
  if (m.t !== "audit") return m;
  const { commitments: _, ...audit } = m;
  return audit;
};

/** 비밀 값을 다 받고 첫 화면을 보내기 전에 부른다 */
function beforeFirstScreen(room: StartRoom, act: () => Promise<void> | void) {
  const host = inside(room.host);
  const wait = host.waitForReveals.bind(room.host);
  host.waitForReveals = async () => {
    await wait();
    await act();
  };
}

/** 이 뒤의 환영은 새 자리다 */
function reseat(room: StartRoom) {
  const host = inside(room.host);
  const welcome = host.welcome.bind(room.host);
  host.welcome = (peerId, seat, _token, nonce) =>
    welcome(peerId, seat, "reseated0reseated0reseate", nonce);
}

describe("시드는 시작할 때 처음 들은 약속으로만 센다", () => {
  it.each([
    ["기록에 약속이 없을 때", { say: withoutCommitments, reload: false }],
    ["기록에 약속이 있을 때", { reload: false }],
    ["새로고침한 뒤", { reload: true }],
  ])("처음 들은 약속으로만 시드를 센다: %s", async (_, how) => {
    const { reload, ...options } = how;
    const room = await openRoom(options);
    const host = inside(room.host);
    beforeFirstScreen(room, async () => {
      host.hostSecret = "0123456789abcdef0123456789abcdef";
      host.hostCommit = await commit(host.hostSecret);
      host.commitments = host.commitments.map((c) =>
        c.seat === 0 ? { seat: 0, hash: host.hostCommit as string } : c,
      );
      if (!reload) {
        room.host.transport.send({
          t: "started",
          commitments: host.commitments,
        });
        return;
      }
      void room.reload("facts");
      await until(() => room.a.seat !== null);
    });
    await room.start();
    expect(await room.finish()).toEqual([
      { ok: false, reason: "0번 자리 약속이 시작 때와 달라요." },
    ]);
  });

  it.each([
    ["그대로", false],
    ["새로고침한 뒤에", true],
  ])("사람이 앉지 않은 자리의 약속은 %s 문제로 남는다", async (_, reload) => {
    let first = true;
    const room = await openRoom({
      say: (m) => {
        if (m.t !== "started" || !first) return m;
        first = false;
        const stray = { seat: 3, hash: "0".repeat(64) };
        return { ...m, commitments: [...m.commitments, stray] };
      },
    });
    await room.start();
    if (reload) await room.reload("facts");
    expect(await room.finish()).toEqual([
      { ok: false, reason: "3번 자리 약속이 시작 때와 달라요." },
    ]);
  });

  it("한 약속은 한 번만 센다", async () => {
    const room = await openRoom();
    const host = inside(room.host);
    const reveals = host.reveals.bind(room.host);
    beforeFirstScreen(room, () => {
      host.reveals = () => {
        const [own] = host.commitments;
        if (own && host.commitments.length === 2) host.commitments.push(own);
        return reveals();
      };
    });
    await room.start();
    expect(await room.finish()).toEqual([
      { ok: false, reason: "0번 자리 약속이 시작 때와 달라요." },
    ]);
  });
});

describe("시작할 때 들은 값은 자리를 다시 알려도 남는다", () => {
  it("이 화면에서 들은 규칙은 새 자리에서도 그대로 쓴다", async () => {
    let usual = true;
    const room = await openRoom({
      rules: otherRules,
      before: (lobby) => (usual ? usualRules(lobby) : lobby),
    });
    const host = inside(room.host);
    beforeFirstScreen(room, async () => {
      usual = false;
      const nonce = (
        room.a as unknown as { nonces: Map<string, string> }
      ).nonces.get("host") as string;
      room.host.transport.send(
        await host.welcome("a", 1, "reseated0reseated0reseate", nonce),
        "a",
      );
      room.tellAgain();
      room.host.transport.send({ t: "started", commitments: host.commitments });
    });
    await room.start();
    expect(room.audits).toEqual([{ ok: false, reason: OTHER_RULES }]);
  });

  it.each([1, 2])(
    "끝나지 않은 게임에서 들은 값은 새로고침한 뒤 새 자리에서도 그대로 쓴다(%i)",
    async (gameNo) => {
      let changed = false;
      const room = await openRoom({
        rules: otherRules,
        before: usualRules,
        after: (lobby) => (changed ? lobby : usualRules(lobby)),
        view: (view) => (changed ? view : { ...view, rules }),
      });
      await room.start();
      reseat(room);
      changed = true;
      inside(room.host).gameNo = gameNo;
      await room.reload("facts");
      expect(room.audits).toEqual([{ ok: false, reason: OTHER_RULES }]);
    },
  );
});
