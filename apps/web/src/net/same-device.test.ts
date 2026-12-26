// @vitest-environment node
/** 다시 이어진 연결이 같은 기기인지 확인한다. 확인하는 동안 받고 보내는 차례도 본다 */
import { expect, it } from "vitest";

import { type LobbySeat, ONE_CERTIFICATE } from "./protocol";
import { MAX_HELD, sameDevice } from "./same-device";
import {
  type ConnectionFingerprints,
  MemoryNetwork,
  testPrint,
} from "./transport";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const SEAT: LobbySeat = {
  seat: 1,
  name: "영희",
  kind: "guest",
  connected: true,
  peerId: "g1",
};
const PRINT = testPrint("g1");
const OTHER = testPrint("other");
/** 외침, 게임 결과, 카드를 여는 값. 모두 같은 길로 온다 */
const KINDS = [
  { kind: "claim", id: 1, call: "onecard" },
  { t: "auditReport", seat: 1, ok: true },
  { t: "fp", k: "keys" },
];

/** 이 기기(`me`)와 상대(`g1`). `me`가 보고 들은 것을 차례대로 적고, 지문 읽기는 `hold`로 늦춘다 */
function pair({
  known = new Map<string, string>(),
  ownPrint,
}: {
  known?: Map<string, string>;
  ownPrint?: string | null;
} = {}) {
  const net = new MemoryNetwork();
  const inner = net.join("me");
  const read = inner.fingerprints?.bind(inner);
  let wait: Promise<void> = Promise.resolve();
  inner.fingerprints = async (peerId) => {
    await wait;
    return (await read?.(peerId)) as ConnectionFingerprints | null;
  };
  // 정하지 않으면 상대가 받은 것에 이 기기의 말이 섞이지 않게 한다.
  if (ownPrint === undefined) delete inner.ownPrint;
  else inner.ownPrint = ownPrint;
  const cut: string[] = [];
  inner.cut = (peerId) => cut.push(peerId);
  /** 지금부터의 읽기를 늦춘다. 돌려준 함수를 부르면 읽는다 */
  const hold = () => {
    let release = () => {};
    wait = new Promise((resolve) => {
      release = resolve;
    });
    return release;
  };
  const { transport: me, seated } = sameDevice(inner, { known });
  const seen: unknown[] = [];
  me.onPeerJoin((id) => seen.push(`${id} 이어짐`));
  me.onPeerLeave((id) => seen.push(`${id} 끊김`));
  me.onMessage((message) => seen.push(message));
  const joinPeer = (id = "g1") => {
    const peer = net.join(id);
    const heard: unknown[] = [];
    peer.onMessage((message) => heard.push(message));
    return { peer, heard };
  };
  return { net, me, seated, seen, hold, joinPeer, known, cut };
}

it("지문을 읽는 사이 온 외침, 게임 결과, 카드를 여는 값은 이어졌다고 알린 뒤에 받은 차례대로 넘긴다", async () => {
  const { seen, hold, joinPeer } = pair();
  const release = hold();
  const { peer } = joinPeer();
  await flush();
  for (const message of KINDS) peer.send(message);
  await flush();
  expect(seen).toEqual([]);
  release();
  await flush();
  expect(seen).toEqual(["g1 이어짐", ...KINDS]);
});

it("지문을 읽는 사이 부른 보내기는 이어졌다고 알릴 때 보낸 것 뒤에 부른 차례대로 닿는다", async () => {
  const { me, hold, joinPeer } = pair();
  me.onPeerJoin((id) => me.send("놓친 것", id));
  const release = hold();
  const { heard } = joinPeer();
  await flush();
  me.send("모두에게");
  me.send("g1에게만", "g1");
  await flush();
  expect(heard).toEqual([]);
  release();
  await flush();
  expect(heard).toEqual(["놓친 것", "모두에게", "g1에게만"]);
});

it("지문을 읽는 사이 끊기면 이어졌다고도 끊겼다고도 알리지 않고, 부른 보내기는 보내지 못했다고 알린다", async () => {
  const { net, me, seen, hold, joinPeer } = pair();
  const release = hold();
  joinPeer();
  await flush();
  const lost: string[] = [];
  me.send("모두에게", undefined, (peerId) => lost.push(peerId));
  net.disconnect("g1");
  await flush();
  release();
  await flush();
  expect(seen).toEqual([]);
  expect(lost).toEqual(["g1"]);
});

it("같은 기기가 끊겼다 다시 이어지면 다시 이어졌다고 알리고 메시지를 주고받는다", async () => {
  const { net, me, seated, seen, joinPeer, known } = pair();
  const { peer, heard } = joinPeer();
  await flush();
  seated([{ ...SEAT, print: PRINT }]);
  net.disconnect("g1");
  await flush();
  net.reconnect("g1");
  await flush();
  peer.send("돌아왔어요");
  me.send("어서 와요", "g1");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 끊김", "g1 이어짐", "돌아왔어요"]);
  expect(heard).toEqual(["어서 와요"]);
  expect([...known]).toEqual([["g1", PRINT]]);
});

it("내가 끊긴 것을 모르는 사이 상대가 다시 이어지면 이어졌다고 한 번 더 알린다", async () => {
  const { net, seen, joinPeer } = pair();
  joinPeer();
  await flush();
  net.disconnect("g1", "self");
  net.reconnect("g1");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 이어짐"]);
});

it("인증서 하나를 쓴다고 말한 참가자의 지문을 확정한다", async () => {
  const { seated, joinPeer, known } = pair();
  const { peer } = joinPeer();
  await flush();
  seated([SEAT]);
  peer.send(ONE_CERTIFICATE);
  await flush();
  expect([...known]).toEqual([["g1", PRINT]]);
});

it("확정한 지문과 다른 연결은 방에 보이지 않고, 메시지를 주고받지 않으며, 닫는다", async () => {
  const { net, me, seated, seen, joinPeer, cut } = pair();
  joinPeer();
  await flush();
  seated([{ ...SEAT, print: PRINT }]);
  net.disconnect("g1");
  await flush();
  net.certificates.set("g1", "other");
  const { peer, heard } = joinPeer();
  await flush();
  for (const message of KINDS) peer.send(message);
  me.send("g1에게", "g1");
  me.send("모두에게");
  await flush();
  expect(seen).toEqual(["g1 이어짐", "g1 끊김"]);
  expect(heard).toEqual([]);
  expect(cut).toEqual(["g1"]);
});

it.each([
  ["이어진 뒤에", true],
  ["이어지기 전에", false],
])("방장이 %s 알린 지문과 다르면 닫는다", async (_when, linkedFirst) => {
  const { seated, joinPeer, known, cut } = pair();
  if (linkedFirst) joinPeer();
  await flush();
  seated([{ ...SEAT, print: OTHER }]);
  if (!linkedFirst) joinPeer();
  await flush();
  expect(cut).toEqual(["g1"]);
  expect([...known]).toEqual([]);
});

it("새로고침 뒤에도 앞서 확정한 지문으로 본다", async () => {
  const { seen, joinPeer, cut } = pair({ known: new Map([["g1", OTHER]]) });
  joinPeer();
  await flush();
  expect(seen).toEqual([]);
  expect(cut).toEqual(["g1"]);
});

it("지문을 읽는 사이 맡아 두는 수를 넘으면 닫는다", async () => {
  const { seen, hold, joinPeer, cut } = pair();
  const release = hold();
  const { peer } = joinPeer();
  await flush();
  for (let i = 0; i < MAX_HELD; i++) peer.send("글");
  await flush();
  expect(cut).toEqual([]);
  peer.send("글");
  await flush();
  release();
  await flush();
  expect(cut).toEqual(["g1"]);
  expect(seen).toEqual([]);
});

it.each([
  ["쓴 연결에는 말한다", testPrint("me"), [ONE_CERTIFICATE]],
  ["쓰지 않은 연결에는 말하지 않는다", OTHER, []],
])(
  "인증서 하나를 쓴다는 말은 그 인증서를 보고 정한다: %s",
  async (_what, ownPrint, expected) => {
    const { joinPeer } = pair({ ownPrint });
    const { heard } = joinPeer();
    await flush();
    expect(heard).toEqual(expected);
  },
);

it("제 인증서의 지문을 물을 수 없는 브라우저는 두 연결의 제 지문이 같은 것을 보고 말한다", async () => {
  const { joinPeer } = pair({ ownPrint: null });
  const first = joinPeer("g1");
  await flush();
  expect(first.heard).toEqual([]);
  const second = joinPeer("g2");
  await flush();
  expect(first.heard).toEqual([ONE_CERTIFICATE]);
  expect(second.heard).toEqual([ONE_CERTIFICATE]);
});
