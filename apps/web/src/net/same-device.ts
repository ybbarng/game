/*
 * 다시 이어진 연결이 같은 기기인지 확인한다.
 *
 * 기기는 페이지마다 인증서 하나를 모든 연결에 쓰므로(`p2p-transport.ts`), 앞서 확정한 지문과 같으면 같은 기기다. 다른
 * 연결은 방에 없는 것으로 보인다: 이어졌다고 알리지 않고, 그 연결의 메시지를 넘기지도 그 연결에 보내지도 않는다.
 *
 * 지문은 방장이 자리로 알린 참가자의 것만, 이어져 있을 때 확정한다. 방장이 함께 알린 지문(`LobbySeat.print`)이 있으면
 * 그것과 같아야 하고, 없으면(예전 화면의 방장) 인증서 하나만 쓴다고 그 연결로 말한 기기만 확정한다. 그 말을 하지 않는
 * 기기(예전 화면, 인증서를 만들지 못한 브라우저)는 연결마다 인증서가 달라 견줄 수 없다. 방장은 확정하지 않는다: 이어질
 * 때마다 서명으로 확인한다.
 */
import { type LobbySeat, ONE_CERTIFICATE } from "./protocol";
import { connectionFingerprints, type Transport } from "./transport";

/**
 * 지문을 읽는 사이 맡아 두는 수와 글자 수. 넘으면 빠진 채 잇지 않고 연결을 닫는다. 이어지자마자 가장 많이 오는 것은 끊긴
 * 사이 놓친 200개(`MISSED_FAIR`)다. 민화투에서 재 보니 한 사람이 한 판에 보내는 것이 55개, 7만 3천 자였다
 */
const MAX_HELD = 2_000;
const MAX_HELD_CHARS = 8_000_000;

export interface SameDeviceOptions {
  /** 연결 아이디 → 확정한 지문. 새로고침 전에 확정한 것을 채워 두면 이어서 견준다 */
  known: Map<string, string>;
  /** 지문을 확정했다 */
  onKnown?(peerId: string): void;
}

export interface SameDevice {
  transport: Transport;
  /** 방장이 알린 자리 */
  seated(seats: readonly LobbySeat[]): void;
}

interface Link {
  state: "checking" | "open" | "refused";
  print: string | null;
  oneCertificate: boolean;
  /** 지문을 읽는 사이 받은 메시지와 부른 보내기. 받은 차례와 부른 차례를 지킨다 */
  received: unknown[];
  chars: number;
  sends: (() => void)[];
}

export function sameDevice(
  inner: Transport,
  { known, onKnown }: SameDeviceOptions,
): SameDevice {
  // 지문이 없는 연결(같은 브라우저 탭)은 견줄 것이 없다.
  if (!inner.fingerprints) return { transport: inner, seated: () => {} };
  const links = new Map<string, Link>();
  /** 방에 이어져 있다고 알린 상대 → 그때의 지문 */
  const shown = new Map<string, string | null>();
  /** 방장이 참가자 자리로 알린 연결 → 함께 알린 지문(예전 화면의 방장은 알리지 않는다) */
  const told = new Map<string, string | undefined>();
  const onMessage: ((message: unknown, from: string) => void)[] = [];
  const onJoin: ((peerId: string) => void)[] = [];
  const onLeave: ((peerId: string) => void)[] = [];

  const hide = (peerId: string) => {
    if (shown.delete(peerId)) for (const h of onLeave) h(peerId);
  };
  const hear = (message: unknown, from: string) => {
    for (const h of onMessage) h(message, from);
  };
  const refuse = (peerId: string, link: Link) => {
    link.state = "refused";
    link.received.length = 0;
    link.sends.length = 0;
    hide(peerId);
    // 같은 아이디의 연결은 하나뿐이라, 닫아야 원래 기기가 이어질 수 있다.
    inner.cut?.(peerId);
  };

  /** 확정할 수 있으면 확정한다. 방장이 알린 것과 다르면 닫는다 */
  const confirm = (peerId: string, link: Link) => {
    if (link.state !== "open" || known.has(peerId) || !told.has(peerId)) return;
    const print = told.get(peerId);
    if (print !== undefined && print !== link.print) refuse(peerId, link);
    else if (link.print !== null && (print || link.oneCertificate)) {
      known.set(peerId, link.print);
      onKnown?.(peerId);
    }
  };

  const settle = (peerId: string, link: Link, print: string | null) => {
    link.print = print;
    const sure = known.get(peerId) ?? told.get(peerId);
    if (sure !== undefined && sure !== print) {
      refuse(peerId, link);
      return;
    }
    // 끊긴 것을 모르는 사이 인증서가 다른 연결로 바뀌었다.
    if (shown.get(peerId) !== print) hide(peerId);
    link.state = "open";
    confirm(peerId, link);
    for (const send of link.sends.splice(0)) send();
    shown.set(peerId, print);
    for (const h of onJoin) h(peerId);
    for (const message of link.received.splice(0)) hear(message, peerId);
  };

  inner.onPeerJoin((peerId) => {
    const link: Link = {
      state: "checking",
      print: null,
      oneCertificate: false,
      received: [],
      chars: 0,
      sends: links.get(peerId)?.sends ?? [],
    };
    links.set(peerId, link);
    if (inner.oneCertificate) inner.send(ONE_CERTIFICATE, peerId);
    const gone = () => links.get(peerId) !== link || link.state !== "checking";
    void connectionFingerprints(inner, peerId, gone).then((found) => {
      if (!gone()) settle(peerId, link, found?.remote ?? null);
    });
  });
  inner.onPeerLeave((peerId) => {
    links.delete(peerId);
    hide(peerId);
  });
  inner.onMessage((message, from) => {
    const link = links.get(from);
    if (!link || link.state === "refused") return;
    if ((message as { t?: unknown } | null)?.t === ONE_CERTIFICATE.t) {
      link.oneCertificate = true;
      confirm(from, link);
    } else if (link.state === "open") hear(message, from);
    else {
      link.received.push(message);
      link.chars += JSON.stringify(message).length;
      if (link.received.length > MAX_HELD || link.chars > MAX_HELD_CHARS)
        refuse(from, link);
    }
  });

  /** 확인한 연결이면 바로, 확인하는 중이면 확인한 뒤에 보낸다 */
  const whenOpen = (peerId: string, send: () => void, lost?: () => void) => {
    const link = links.get(peerId);
    if (link?.state === "checking") link.sends.push(send);
    else if (link?.state !== "refused") send();
    else if (lost) queueMicrotask(lost);
  };

  const transport: Transport = {
    ...inner,
    send: (message, to, onLost) => {
      if (
        to === undefined &&
        [...links.values()].every((link) => link.state === "open")
      ) {
        inner.send(message, undefined, onLost);
        return;
      }
      for (const peerId of to === undefined ? [...links.keys()] : [to])
        whenOpen(
          peerId,
          () => inner.send(message, peerId, onLost),
          () => onLost?.(peerId),
        );
    },
    onMessage: (h) => onMessage.push(h),
    onPeerJoin: (h) => onJoin.push(h),
    onPeerLeave: (h) => onLeave.push(h),
    ...(inner.onceSent
      ? {
          onceSent: (peerId: string, handler: () => void) =>
            whenOpen(peerId, () => inner.onceSent?.(peerId, handler)),
        }
      : {}),
  };
  return {
    transport,
    seated: (seats) => {
      for (const { kind, peerId, print } of seats)
        if (kind === "guest" && peerId)
          told.set(peerId, print ?? told.get(peerId));
      for (const [peerId, link] of [...links]) confirm(peerId, link);
    },
  };
}
