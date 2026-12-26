// @vitest-environment node
/** 이어진 연결의 인증서 지문을 읽는다(`mighty-welcome-v2`의 방장 확인이 견주는 값) */
import { ManualClock } from "@game/fair-play";
import { afterEach, expect, it, vi } from "vitest";

import { roomTransport, type WireRoom } from "./room-transport";
import { connectionFingerprints, sdpFingerprint } from "./transport";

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

afterEach(() => {
  vi.useRealTimers();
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
])("%s 읽지 못한 것으로 한다", (_name, text) => {
  expect(sdpFingerprint(text)).toBeNull();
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
