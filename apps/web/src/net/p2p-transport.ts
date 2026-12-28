import { realClock } from "@game/fair-play/clock";
import { selfId } from "@trystero-p2p/core";

import { type DiagContext, diag, startDiag } from "./diag";
import { LATENCY_PROBE, withLatency } from "./latency";
import { performanceClock } from "./monotonic-clock";
import { roomTransport } from "./room-transport";
import { trackedPeerConnections } from "./rtc-diag";
import { negotiatedUnordered, rtcSample } from "./rtc-latency";
import { joinRoom } from "./signal";
import type { Transport } from "./transport";
import { turnConfig } from "./turn";

/** 같은 앱끼리만 서로를 찾도록 쓰는 이름 */
const APP_ID = "mighty-card-game-v1";

/** 인증서를 쓸 수 있는 동안. 기본 30일이 지나면 새 연결을 만들지 못해, 표준이 허락하는 가장 긴 1년으로 둔다 */
const CERTIFICATE_MS = 365 * 24 * 60 * 60 * 1000;

/** 남은 기간이 이보다 짧으면 새로 만든다 */
const RENEW_MS = 7 * 24 * 60 * 60 * 1000;

/** 이만큼 기다려도 만들어지지 않으면 없이 잇는다 */
const CERTIFICATE_WAIT_MS = 3_000;

/** 탭이나 기기에 저장하지 않는다. 새로고침하면 새것이다 */
let certificate: Promise<RTCCertificate | null> | null = null;

/** 인증서의 지문. 물을 수 없는 브라우저면 null */
function printOf(own: RTCCertificate): string | null {
  const found = own
    .getFingerprints?.()
    .find(({ algorithm }) => algorithm?.toLowerCase() === "sha-256");
  return found?.value ? `sha-256 ${found.value.toUpperCase()}` : null;
}

/**
 * 이 페이지의 모든 연결이 함께 쓰는 인증서. 끊겼다 다시 이어져도 지문이 같아 상대가 같은 기기인지 안다(`same-device.ts`).
 * 만들지 못하면 null
 */
async function pageCertificate(): Promise<RTCCertificate | null> {
  const make = async () => {
    const kind = {
      name: "ECDSA",
      namedCurve: "P-256",
      expires: CERTIFICATE_MS,
    };
    try {
      return await RTCPeerConnection.generateCertificate(kind);
    } catch {
      return null;
    }
  };
  certificate ??= make();
  const made = await certificate;
  // 탭을 오래 열어 두었으면 방에 들어갈 때 새로 만든다.
  if (made && made.expires < Date.now() + RENEW_MS) certificate = make();
  return certificate;
}

/**
 * 인터넷 대전: WebRTC로 기기끼리 바로 잇는다. 서로를 찾는 단계(시그널링)만 우리 신호 서버(`./signal`)를 거친다. 방 코드를 비밀번호로도 써서 서버를 지나는 연결 정보를 암호화한다.
 */
export async function joinP2P(
  roomId: string,
  context: DiagContext,
): Promise<Transport> {
  await startDiag(roomId, context);
  const certified = Promise.race([
    pageCertificate(),
    new Promise<null>((resolve) =>
      realClock.after(CERTIFICATE_WAIT_MS, () => resolve(null)),
    ),
  ]);
  const turnStarted = performance.now();
  const turn = await turnConfig();
  diag("turn", {
    ok: turn !== null,
    ms: Math.round(performance.now() - turnStarted),
  });
  const own = await certified;
  const tracking = trackedPeerConnections();
  const room = joinRoom(
    {
      appId: APP_ID,
      password: roomId,
      rtcPolyfill: tracking.Tracked,
      ...(turn ? { turnConfig: turn } : {}),
      ...(own ? { rtcConfig: { certificates: [own] } } : {}),
    },
    roomId,
  );
  const wired = roomTransport(room, selfId, realClock);
  let peers = 0;
  // 참가자는 방장과 이어지기 전, 방장은 첫 참가자가 오기 전까지 연결 시도 상황을 보낸다.
  const stopWatching = tracking.watchWaiting(() => peers > 0);
  wired.onPeerJoin(() => {
    peers++;
    diag("peer", { peers });
  });
  wired.onPeerLeave(() => {
    peers--;
    diag("peerLeave", { peers });
  });

  const transport: Transport = {
    ...wired,
    ...(own ? { ownPrint: printOf(own) } : {}),
    leave: () => {
      stopWatching();
      diag("leave");
      wired.leave();
    },
  };
  if (!LATENCY_PROBE.enabled) return transport;
  // 쌍별 지연을 방 안에서 잰다(docs/43 0-1). 요약은 서버(/diag)로 보내지 않는다 — 진단 기록은
  // 디버깅 통로라 게임 자료를 쌓지 않는다. 방 안 판정을 만들 때 그 판정이 요약을 꺼내 쓰게 붙인다.
  // 측정 메시지는 withLatency가 걸러 방 코드에 닿지 않는다.
  const connectionOf = (peerId: string) => room.getPeers()[peerId];
  return withLatency(transport, {
    clock: realClock,
    mono: performanceClock,
    pingMs: LATENCY_PROBE.pingMs,
    rtcStats: async (peerId) => {
      const pc = connectionOf(peerId);
      return pc ? rtcSample(pc) : null;
    },
    unordered: negotiatedUnordered(connectionOf),
    hidden: () => document.visibilityState === "hidden",
    beacon: context.role === "host",
  });
}
