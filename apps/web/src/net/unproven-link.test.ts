// @vitest-environment node
/** 방장은 새로 이어진 연결을, 자리 토큰을 증명한 뒤에 그 자리의 사람으로 대한다 */
import { describe, expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";

import { SEEDED_TABLES } from "./dealing-room-fixture";
import { startPairRoom } from "./late-peer-link-fixture";
import {
  DROPPED,
  dropSecond,
  inside,
  joinWith,
  second,
  unproven,
} from "./unproven-link-fixture";

describe("토큰을 증명하지 않은 연결", () => {
  it("한 말은 그 자리의 말이 아니다", async () => {
    const room = await startPairRoom();
    const said: string[] = [];
    room.host.onChat((c) => said.push(c.text));
    const link = await unproven(room);
    await link.say({ t: "chat", text: "안녕" });
    expect(said).toEqual([]);
    await link.say({ t: "leave" });
    expect(second(room.host)).toMatchObject(DROPPED);
  });

  it.each([
    ["증명이 없으면", null],
    ["증명이 맞지 않으면", "test-other-proof"],
  ])(
    "들어가겠다고 할 때 %s 자리를 받지 않고, 방장은 그 자리의 사람이 끊긴 것으로 안다",
    async (_when, proof) => {
      const room = await startPairRoom();
      const { got, say } = await unproven(room);
      await say(joinWith(proof));
      await until(() => got.some((m) => m.t === "full"), "답");
      expect(got.filter((m) => m.token)).toEqual([]);
      expect(second(room.host)).toMatchObject(DROPPED);
    },
  );

  it("끝내기 투표 인원에 들지 않는다", async () => {
    const room = await startPairRoom();
    expect(inside(room.host).voters()).toEqual([0, 1, 2]);
    await unproven(room);
    expect(inside(room.host).voters()).toEqual([0, 1]);
  });

  it("한 「나간다」는 이미 끊긴 사람이 나간 것이 아니다", async () => {
    const room = await startPairRoom();
    await dropSecond(room);
    const link = await unproven(room);
    await link.say({ t: "leave" });
    expect(second(room.host)).toMatchObject(DROPPED);
  });

  it("섞는 중에 나간다고 해도 게임을 접지 않는다", async () => {
    const room = await (SEEDED_TABLES[0] as (typeof SEEDED_TABLES)[0]).open(2);
    const host = room.host as unknown as {
      start(): Promise<void>;
      dealing(): boolean;
    };
    host.start().catch(() => {});
    await until(() => host.dealing(), "섞는 중");
    await dropSecond(room as never);
    const link = await unproven(room as never);
    expect(host.dealing()).toBe(true);
    await link.say({ t: "leave" });
    expect(inside(host).folded).toBeNull();
    expect(second(host)).toMatchObject(DROPPED);
  });
});
