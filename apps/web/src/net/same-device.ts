/*
 * 다시 이어진 연결이 같은 기기인지 확인한다.
 *
 * 기기는 페이지마다 인증서 하나를 모든 연결에 쓰므로(`p2p-transport.ts`), 앞서 확정한 지문과 같으면 같은 기기다. 다른
 * 연결은 방에 없는 것으로 보인다: 이어졌다고 알리지 않고, 그 연결의 메시지를 넘기지도 그 연결에 보내지도 않는다.
 *
 * 지문은 방장이 자리로 알린 참가자의 것을 이어져 있을 때 확정하고, 방장이 함께 알린 지문(`LobbySeat.print`)과 같아야
 * 한다. 방장은 이어질 때마다 서명으로 확인한다. 큐브 대결 방(`cube/online/room.ts`)도 같은 것을 쓴다.
 */
import { diag } from "./diag";
import { type LobbySeat, ONE_CERTIFICATE } from "./protocol";
import { connectionFingerprints, type Transport } from "./transport";

/**
 * 지문을 읽는 사이 맡아 두는 수와 글자 수. 넘으면 빠진 채 잇지 않고 연결을 닫는다. 재 보니 일곱 명이 하는 마이티 한 판에
 * 방장이 한 사람에게 보내는 것이 115개, 40만 7천 자이고, 끊겼다 돌아온 사람에게 한꺼번에 보내는 것이 63만 5천 자다
 */
export const MAX_HELD = 2_000;
export const MAX_HELD_CHARS = 8_000_000;

export interface SameDeviceOptions {
  /** 연결 아이디 → 확정한 지문. 새로고침 전에 확정한 것을 채워 두면 이어서 견준다 */
  known: Map<string, string>;
  /** 지문을 확정했다 */
  onKnown?(peerId: string): void;
  /** 지금 이어진 기기의 지문을 확정해도 되나. 달라지면 `seated`를 다시 부른다 */
  mayKnow?(peerId: string): boolean;
}

export interface SameDevice {
  transport: Transport;
  /** 방장이 알린 자리 */
  seated(seats: readonly Pick<LobbySeat, "kind" | "peerId" | "print">[]): void;
  /** 지금 이어진 기기를 가리키는 값. 같은 아이디로 다른 기기가 이어지면 달라진다. 이어져 있지 않으면 undefined */
  deviceOf(peerId: string): unknown;
}

interface Link {
  state: "checking" | "open" | "refused";
  print: string | null;
  /** 이 연결에 쓴 내 지문 */
  mine: string | null;
  /** 인증서 하나만 쓴다고 이 연결에 말했다 */
  told: boolean;
  /** 상대가 인증서 하나만 쓴다고 이 연결로 말했다 */
  oneCertificate: boolean;
  /** 지문을 읽는 사이 받은 메시지와 부른 보내기. 받은 차례와 부른 차례를 지킨다 */
  received: unknown[];
  chars: number;
  sends: { send: () => void; lost?: () => void }[];
}

export function sameDevice(
  inner: Transport,
  { known, onKnown, mayKnow = () => true }: SameDeviceOptions,
): SameDevice {
  // 지문이 없는 연결(같은 브라우저 탭)은 견줄 것이 없다.
  if (!inner.fingerprints)
    return { transport: inner, seated: () => {}, deviceOf: () => undefined };
  const links = new Map<string, Link>();
  /** 방에 이어져 있다고 알린 상대 → 그때의 지문 */
  const shown = new Map<string, string | null>();
  /** 방장이 참가자 자리로 알린 연결 → 함께 알린 지문 */
  const told = new Map<string, string | undefined>();
  /** 내 지문 → 그 지문으로 이은 연결 수 */
  const used = new Map<string, number>();
  const onMessage: ((message: unknown, from: string) => void)[] = [];
  const onJoin: ((peerId: string) => void)[] = [];
  const onLeave: ((peerId: string) => void)[] = [];

  const hide = (peerId: string) => {
    if (shown.delete(peerId)) for (const h of onLeave) h(peerId);
  };
  const hear = (message: unknown, from: string) => {
    for (const h of onMessage) h(message, from);
  };
  /** 확인하는 사이 부른 보내기를 보내지 않는다. 보내지 못했다고 부른 쪽에 알린다 */
  const dropSends = (link: Link) => {
    for (const { lost } of link.sends.splice(0)) if (lost) queueMicrotask(lost);
  };
  const refuse = (
    peerId: string,
    link: Link,
    why: "known" | "told" | "tooMuch",
  ) => {
    diag("otherDevice", { why, unread: link.print === null });
    link.state = "refused";
    link.received.length = 0;
    dropSends(link);
    hide(peerId);
    // 다른 기기의 연결은 닫는다.
    inner.cut?.(peerId);
  };

  /** 확정할 수 있으면 확정한다. 방장이 알린 것과 다르면 닫는다 */
  const confirm = (peerId: string, link: Link) => {
    if (link.state !== "open" || known.has(peerId) || !told.has(peerId)) return;
    const print = told.get(peerId);
    if (print !== undefined && print !== link.print)
      refuse(peerId, link, "told");
    else if (
      link.print !== null &&
      (print || link.oneCertificate) &&
      mayKnow(peerId)
    ) {
      known.set(peerId, link.print);
      onKnown?.(peerId);
    }
  };

  /** 이 연결에 쓴 인증서가 이 페이지의 것인지 확인한 뒤에 말한다 */
  const tellOne = () => {
    if (inner.ownPrint === undefined) return;
    for (const [peerId, link] of links) {
      if (link.state !== "open" || link.told || link.mine === null) continue;
      const sure =
        inner.ownPrint === null
          ? (used.get(link.mine) ?? 0) > 1
          : inner.ownPrint === link.mine;
      if (!sure) continue;
      link.told = true;
      inner.send(ONE_CERTIFICATE, peerId);
    }
  };

  const settle = (peerId: string, link: Link) => {
    const { print } = link;
    const sure = known.get(peerId) ?? told.get(peerId);
    if (sure !== undefined && sure !== print) {
      refuse(peerId, link, known.has(peerId) ? "known" : "told");
      return;
    }
    // 끊긴 것을 모르는 사이 인증서가 다른 연결로 바뀌었다.
    if (shown.get(peerId) !== print) hide(peerId);
    link.state = "open";
    confirm(peerId, link);
    tellOne();
    shown.set(peerId, print);
    // 이어진 것을 알고 보내는 것(놓친 묶음)이 확인하는 사이 부른 것보다 앞선다.
    for (const h of onJoin) h(peerId);
    for (const { send } of link.sends.splice(0)) send();
    for (const message of link.received.splice(0))
      if (link.state === "open") hear(message, peerId);
  };

  inner.onPeerJoin((peerId) => {
    const link: Link = {
      state: "checking",
      print: null,
      mine: null,
      told: false,
      oneCertificate: false,
      received: [],
      chars: 0,
      sends: links.get(peerId)?.sends ?? [],
    };
    links.set(peerId, link);
    const gone = () => links.get(peerId) !== link || link.state !== "checking";
    void connectionFingerprints(inner, peerId, gone).then((found) => {
      if (gone()) return;
      link.print = found?.remote ?? null;
      link.mine = found?.local ?? null;
      if (link.mine) used.set(link.mine, (used.get(link.mine) ?? 0) + 1);
      settle(peerId, link);
    });
  });
  inner.onPeerLeave((peerId) => {
    const link = links.get(peerId);
    links.delete(peerId);
    if (link) dropSends(link);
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
        refuse(from, link, "tooMuch");
    }
  });

  /** 확인한 연결이면 바로, 확인하는 중이면 확인한 뒤에 보낸다 */
  const whenOpen = (peerId: string, send: () => void, lost?: () => void) => {
    const link = links.get(peerId);
    if (link?.state === "checking")
      link.sends.push({ send, ...(lost ? { lost } : {}) });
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
    deviceOf: (peerId) => {
      const link = links.get(peerId);
      return link && (link.print ?? link);
    },
  };
}
