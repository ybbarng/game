// @vitest-environment node
/** 이어진 연결의 인증서 지문을 읽는다(`mighty-welcome-v2`의 방장 확인이 견주는 값) */
import { ManualClock } from "@game/fair-play";
import { afterEach, describe, expect, it, vi } from "vitest";

import { roomTransport, type WireRoom } from "./room-transport";
import { trackedPeerConnections } from "./rtc-diag";
import {
  connectionFingerprints,
  sdpFingerprint,
  UNREADABLE,
} from "./transport";

const HOST =
  "77:B1:B0:59:85:EA:C4:BB:B3:2A:90:8C:0D:7C:F5:B6:71:ED:1C:AE:45:A5:11:8B:DB:FD:D6:6D:BB:65:93:22";
const GUEST =
  "4A:AD:B9:B1:3F:82:18:3B:54:02:12:DF:3E:5D:49:6B:19:E5:7C:AB:3E:16:42:F2:6F:0C:0E:91:A0:7B:4C:D2";
const line = (value: string) => `a=fingerprint:sha-256 ${value}`;

const START = [
  "v=0",
  "o=- 1604109358013708086 2 IN IP4 127.0.0.1",
  "s=-",
  "t=0 0",
];
const MEDIA = [
  "m=application 56431 UDP/DTLS/SCTP webrtc-datachannel",
  "c=IN IP4 127.0.0.1",
  "a=ice-ufrag:test",
  "a=ice-pwd:test-ice-pwd-test-ice-pwd",
  "a=ice-options:trickle",
];
const END = [
  "a=setup:actpass",
  "a=mid:0",
  "a=sctp-port:5000",
  "a=max-message-size:262144",
];
const sdp = (...lines: string[]) => [...lines, ""].join("\r\n");
/** 크로미엄 159가 다시 적은 상대의 연결 정보: 지문은 미디어 줄 아래에 있다 */
const chromium = (...values: string[]) =>
  sdp(
    ...START,
    "a=group:BUNDLE 0",
    "a=extmap-allow-mixed",
    "a=msid-semantic: WMS",
    ...MEDIA,
    ...values.map(line),
    ...END,
  );
/** Firefox는 지문을 맨 앞 묶음에 적는다(JsepSessionImpl.cpp `CreateGenericSDP`) */
const firefox = (value: string) =>
  sdp(...START, line(value), "a=group:BUNDLE 0", ...MEDIA, ...END);

/** 지문이 아닌 줄의 값 안에 줄 가르기 글자와 다른 지문이 든 연결 정보 */
const inValue = (mark: string) =>
  chromium(HOST).replace("trickle", `trickle${mark}${line(GUEST)}`);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ["크로미엄", chromium(HOST)],
  ["Firefox", firefox(HOST)],
  ["소문자로 적은", chromium(HOST.toLowerCase())],
  ["같은 지문을 두 번 적은", chromium(HOST, HOST)],
])("%s 연결 정보에서 지문을 읽는다", (_name, text) => {
  expect(sdpFingerprint(text)).toBe(`sha-256 ${HOST}`);
});

it.each([
  ["연결 정보가 없으면", undefined],
  ["지문이 없으면", chromium()],
  ["서로 다른 지문이 둘이면", chromium(HOST, GUEST)],
  [
    "맨 앞 묶음과 미디어 줄의 지문이 다르면",
    sdp(...START, line(HOST), ...MEDIA, line(GUEST), ...END),
  ],
  [
    "온전한 줄과 깨진 줄이 섞였으면",
    sdp(...START, ...MEDIA, line(HOST), "a=fingerprint:sha-256", ...END),
  ],
  // 연결 정보의 줄은 CRLF로 가른다. 다른 줄의 값에 든 줄 가르기 글자는 줄을 가르지 않는다.
  ["다른 줄의 값 안에 CR과 지문이 들었으면", inValue("\r")],
  ["다른 줄의 값 안에 U+2028과 지문이 들었으면", inValue("\u2028")],
  ["다른 줄의 값 안에 U+2029와 지문이 들었으면", inValue("\u2029")],
])("%s 읽지 못한 것으로 한다", (_name, text) => {
  expect(sdpFingerprint(text)).toBeNull();
});

/** 방장과 이어진 참가자의 연결. `remote`는 이어진 방장의 연결 정보다 */
function linked(remote: string) {
  const pc = {
    currentLocalDescription: { sdp: chromium(GUEST) },
    currentRemoteDescription: { sdp: remote },
    remoteDescription: { sdp: chromium(GUEST) },
  };
  const room = {
    makeAction: () => ({}),
    getPeers: () => ({ host: pc }),
  } as unknown as WireRoom;
  return roomTransport(room, "guest", new ManualClock());
}

it("협상 중인 값이 아니라 이어진 값을 준다", async () => {
  expect(await linked(chromium(HOST)).fingerprints?.("host")).toEqual({
    local: `sha-256 ${GUEST}`,
    remote: `sha-256 ${HOST}`,
  });
});

it("이어진 뒤 값이 달라지면 연결을 닫고, 되돌아와도 읽지 못한 것으로 한다", async () => {
  const pc = {
    currentLocalDescription: { sdp: chromium(GUEST) },
    currentRemoteDescription: { sdp: chromium(HOST) },
    close: vi.fn(),
  };
  const room = {
    makeAction: () => ({}),
    getPeers: () => ({ host: pc }),
  } as unknown as WireRoom;
  const transport = roomTransport(room, "guest", new ManualClock());
  room.onPeerJoin?.("host");

  pc.currentRemoteDescription = { sdp: chromium(GUEST) };
  expect(await transport.fingerprints?.("host")).toBe(UNREADABLE);
  expect(pc.close).toHaveBeenCalledTimes(1);
  pc.currentRemoteDescription = { sdp: chromium(HOST) };
  expect(await transport.fingerprints?.("host")).toBe(UNREADABLE);
});

describe("이어진 연결이 연결 정보를 다시 받을 때", () => {
  /** 방장의 지문으로 이어진 연결 */
  async function connected() {
    class Connection extends EventTarget {
      currentRemoteDescription: { sdp?: string } | null = null;
      async setRemoteDescription(next: { sdp?: string }) {
        this.currentRemoteDescription = next;
      }
    }
    vi.stubGlobal("RTCPeerConnection", Connection);
    const pc = new (trackedPeerConnections().Tracked)();
    await pc.setRemoteDescription({ type: "answer", sdp: chromium(HOST) });
    return pc;
  }

  it("지문이 같으면 받는다", async () => {
    const pc = await connected();
    await pc.setRemoteDescription({ type: "offer", sdp: firefox(HOST) });
    expect(pc.currentRemoteDescription?.sdp).toBe(firefox(HOST));
  });

  it.each([
    ["지문이 다르면", chromium(GUEST)],
    ["지문이 없으면", chromium()],
    ["서로 다른 지문이 둘이면", chromium(HOST, GUEST)],
  ])("%s 받지 않는다", async (_name, text) => {
    const pc = await connected();
    await expect(
      pc.setRemoteDescription({ type: "offer", sdp: text }),
    ).rejects.toThrow("이어진 연결의 인증서 지문이 달라졌어요.");
    expect(pc.currentRemoteDescription?.sdp).toBe(chromium(HOST));
  });
});

it("이어진 값을 하나로 읽을 수 없으면 다시 읽지 않고 끝낸다", async () => {
  vi.useFakeTimers();
  const found = connectionFingerprints(linked(chromium(HOST, GUEST)), "host");
  // 시계를 옮기지 않는다. 다시 읽으려고 기다리면 끝나지 않는다.
  expect(await found).toBeNull();
});

it("이어진 연결의 값이 아직 없으면 잠시 뒤 다시 읽어 내 것과 상대 것을 준다", async () => {
  vi.useFakeTimers();
  const pc: {
    currentLocalDescription: { sdp: string } | null;
    currentRemoteDescription: { sdp: string } | null;
  } = {
    currentLocalDescription: { sdp: chromium(GUEST) },
    currentRemoteDescription: null,
  };
  const room = {
    makeAction: () => ({}),
    getPeers: () => ({ host: pc }),
  } as unknown as WireRoom;
  const found = connectionFingerprints(
    roomTransport(room, "guest", new ManualClock()),
    "host",
  );
  await vi.advanceTimersByTimeAsync(150);
  pc.currentRemoteDescription = { sdp: chromium(HOST) };
  await vi.advanceTimersByTimeAsync(100);
  expect(await found).toEqual({
    local: `sha-256 ${GUEST}`,
    remote: `sha-256 ${HOST}`,
  });
});
