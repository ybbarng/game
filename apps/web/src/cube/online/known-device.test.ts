import { beforeAll, describe, expect, it } from "vitest";

import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { createHostIdentity, type HostIdentity } from "@/net/identity";
import {
  memoryStore,
  openProofRoom,
  printsOf,
  racing,
} from "./proof-room-fixture";
import type { CubeRoom } from "./room";

/**
 * 지문을 확정한 참가자의 연결 아이디로 다른 인증서의 기기가 이어지면 방에 없는 것으로 본다(docs/47 9-11 「연결마다 방장
 * 확인」 7)
 */
describe("큐브 대결 방: 지문을 확정한 참가자", () => {
  let key: HostIdentity;
  beforeAll(async () => {
    key = await createHostIdentity();
  });

  const chat = { type: "cube-chat", id: "1", name: "손님 g", text: "안녕" };

  /** 방장과 손님 둘. 모두가 `g`의 지문을 확정했다 */
  async function known() {
    const room = openProofRoom(key);
    const { net, host, guest, until } = room;
    const said: string[] = [];
    const onChat = ({ text }: { text: string }) => said.push(text);
    const h = host("h", undefined, onChat);
    const g = guest("g");
    const seat = memoryStore();
    const n = guest("n", { seat, onChat });
    const keeps = () => JSON.parse(seat.data.get("seat") ?? "{}").prints?.g;
    await until(() => [h, g, n].every((r) => printsOf(r).g !== undefined));
    await until(() => keeps() !== undefined);
    /** 같은 아이디, 다른 인증서로 잇는다 */
    const other = async (id: string, noticed: "both" | "none") => {
      net.disconnect(id, noticed);
      await cryptoIdle();
      net.certificates.set(id, `other-${id}`);
      const line = net.join(id);
      const heard: unknown[] = [];
      line.onMessage((m) => heard.push((m as { type?: string }).type));
      net.reconnect(id);
      await cryptoIdle();
      return { line, heard };
    };
    return { ...room, h, g, n, seat, said, onChat, other };
  }

  const statusOf = (room: CubeRoom, id: string) =>
    room
      .session()
      ?.snapshot()
      .peers.find((p) => p.id === id)?.status;
  const retire = (room: CubeRoom, id: string) => ({
    type: "cube-race",
    f: id,
    m: {
      type: "race-retire",
      race: room.state?.race?.id,
      attempt: 0,
      reason: "그만둠",
    },
  });

  it.each([
    ["g", "both"],
    ["g", "none"],
    ["h", "both"],
    ["h", "none"],
  ] as const)(
    "%s의 아이디로 이어진 다른 기기의 대결 메시지와 채팅은 받지 않는다(알아챈 쪽: %s)",
    async (id, noticed) => {
      const { h, g, n, said, until, other } = await known();
      h.startRound();
      await until(() => [h, g, n].every(racing));
      const { line } = await other(id, noticed);
      line.send(retire(n, id));
      line.send(chat);
      await cryptoIdle();
      const others = id === "g" ? [h, n] : [n];
      expect(others.map((r) => statusOf(r, id))).toEqual(
        others.map(() => "playing"),
      );
      expect(said).toEqual([]);
    },
  );

  it("새로 고친 손님은 앞에서 확정한 지문으로 견준다", async () => {
    const { net, n, seat, said, onChat, guest, leave, other } = await known();
    leave(n);
    // 방장과 이어지기 전이라 남긴 것만으로 견준다
    net.keepUnlinked("h", "n2");
    const { line, heard } = await other("g", "both");
    guest("n2", { seat, onChat });
    await cryptoIdle();
    line.send(chat, "n2");
    await cryptoIdle();
    expect(said).toEqual([]);
    expect(heard).not.toContain("cube-link-ask");
  });

  it("처음 온 손님은 방장이 알린 지문으로 견준다", async () => {
    const { net, guest, onChat, said, until, other } = await known();
    const { line } = await other("g", "both");
    net.keepUnlinked("g", "k");
    const k = guest("k", { onChat });
    await until(() => printsOf(k).g !== undefined);
    net.link("g", "k");
    await cryptoIdle();
    line.send(chat, "k");
    await cryptoIdle();
    expect(k.state?.players.map((p) => p.device)).toContain("g");
    expect(k.isConnected("g")).toBe(false);
    expect(said).toEqual([]);
  });
});
