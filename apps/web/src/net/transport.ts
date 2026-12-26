/**
 * 기기 사이 통신 창구. 대국 코드는 이것만 알고, 실제로 무엇으로 연결되는지(WebRTC, 같은 브라우저 안 채널,
 * 테스트용 메모리)는 모른다. 나중에 BLE를 붙일 때도 이 인터페이스를 구현한다.
 */
export interface Transport {
  /** 이 기기의 아이디. 방 안에서 겹치지 않는다 */
  readonly selfId: string;
  /**
   * `to`가 없으면 방 안 모두에게. `onLost`는 줄을 서지 않는 메시지(외침 등)를 그 상대에게 보내지 못했을 때 부른다.
   * 연결이 살아 있어도 보내기가 오래 막히면 그 메시지만 사라진다
   */
  send(message: unknown, to?: string, onLost?: (peerId: string) => void): void;
  onMessage(handler: (message: unknown, from: string) => void): void;
  onPeerJoin(handler: (peerId: string) => void): void;
  onPeerLeave(handler: (peerId: string) => void): void;
  leave(): void;
  /**
   * 그 상대에게 지금까지 부른 것을 다 보내면 한 번 부른다(내 손을 떠난 것이지 닿았다는 뜻은 아니다). 그 전에 끊기면
   * 부르지 않는다. 섞기 증명과 줄을 서지 않는 메시지는 기다리지 않는다
   */
  onceSent?(peerId: string, handler: () => void): void;
  /**
   * 그 상대에게 보내던 방 메시지 하나가 닿지 못하고 사라졌다(연결이 살아 있는데 보내지 못했을 때도). 그대로 두면 다음
   * 것부터 이어 보낸다. 빠진 것이 있으면 안 되는 상대면 여기서 `cut`을 부른다. 섞기 증명과 줄을 서지 않는 메시지는
   * 알리지 않는다. `message`는 사라진 것이다
   */
  onSendFailed?(handler: (peerId: string, message: unknown) => void): void;
  /**
   * 그 상대와의 연결을 닫는다. 끊긴 것을 양쪽이 알고(`onPeerLeave`) 곧 다시 이어진다. 그때까지 그 상대에게 부르는 것은
   * 모두 버린다
   */
  cut?(peerId: string): void;
  /**
   * 그 상대와의 연결을 암호화하는 인증서(DTLS)의 지문. 내 것과 상대 것.
   * 신호 릴레이가 연결 정보를 바꿔치기해 가운데 끼면 상대 지문이 진짜 상대의 것과 달라진다(identity.ts).
   * WebRTC가 아닌 연결(같은 브라우저 탭)은 없다. 연결이 아직이면 null
   */
  fingerprints?(
    peerId: string,
  ): Promise<ConnectionFingerprints | typeof UNREADABLE | null>;
  /**
   * 모든 연결에 쓰라고 브라우저에 준 인증서의 지문. 주지 않았으면 없고, 지문을 물을 수 없는 브라우저면 null이다. 정말
   * 썼는지는 연결마다 `fingerprints`의 `local`로 본다
   */
  ownPrint?: string | null;
}

export interface ConnectionFingerprints {
  local: string;
  remote: string;
}

/** 이어진 연결의 지문을 하나로 읽을 수 없다. 더 기다려도 달라지지 않는다 */
export const UNREADABLE = "unreadable";

/** 브라우저가 쓰는 꼴(sha-256)의 지문인가 */
export const isPrint = (value: unknown): value is string =>
  typeof value === "string" &&
  /^sha-256 [0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(value);

/**
 * SDP의 인증서 지문(`a=fingerprint:sha-256 AB:CD:…`). 우리가 받는 꼴은 한 연결에 인증서 하나라, 여러 번 적혀 있어도
 * 값이 같다. 지문을 적은 줄이 모두 온전하고 값이 하나일 때만 그 값이고, 아니면 읽지 못한 것(null)이다
 */
export function sdpFingerprint(sdp: string | undefined): string | null {
  const found = new Set<string | null>();
  for (const line of sdp?.split(/\r?\n/) ?? []) {
    if (!/fingerprint:/i.test(line)) continue;
    const match = line.match(
      /^a=fingerprint:([\w-]+) ([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2})+)$/,
    );
    found.add(
      match
        ? `${(match[1] as string).toLowerCase()} ${(match[2] as string).toUpperCase()}`
        : null,
    );
  }
  const [only = null] = found;
  return found.size === 1 ? only : null;
}

/**
 * 연결의 인증서 지문. 메시지는 오가는데 연결 정보가 아직 다 붙지 않았을 수 있어 잠깐(3초) 다시 본다.
 * WebRTC가 아니거나 연결이 나갔으면(`gone`) 바로 null
 */
export async function connectionFingerprints(
  transport: Transport,
  peerId: string,
  gone: () => boolean = () => false,
): Promise<ConnectionFingerprints | null> {
  if (!transport.fingerprints) return null;
  for (let i = 0; i < 30 && !gone(); i++) {
    const found = await transport.fingerprints(peerId);
    if (found === UNREADABLE) return null;
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

export function randomId(length = 12): string {
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

type Handlers = {
  message: ((message: unknown, from: string) => void)[];
  join: ((peerId: string) => void)[];
  leave: ((peerId: string) => void)[];
};

function emptyHandlers(): Handlers {
  return { message: [], join: [], leave: [] };
}

/** 시험: 인증서 이름마다 다른, 브라우저가 쓰는 꼴의 지문 */
export function testPrint(name: string): string {
  let hash = 2166136261;
  const bytes = Array.from({ length: 32 }, (_, i) => {
    for (const c of `${i}/${name}`)
      hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
    return (hash >>> 24).toString(16).padStart(2, "0").toUpperCase();
  });
  return `sha-256 ${bytes.join(":")}`;
}

/** 테스트용: 같은 프로세스 안의 여러 참가자를 메모리로 잇는다. 메시지는 비동기로 전달한다(실제 네트워크처럼) */
export class MemoryNetwork {
  private readonly peers = new Map<string, Handlers>();
  /** 시험: WebRTC처럼 연결마다 인증서 지문을 준다(`fingerprints`) */
  dtls = true;
  /** 시험: `a`가 보는 `b`의 인증서를 바꾼다(신호 릴레이가 가운데 낀 것) */
  private readonly forged = new Map<string, string>();

  intercept(a: string, b: string): void {
    this.forged.set(`${a}>${b}`, testPrint(`relay-${b}`));
  }

  /** 시험: 이 아이디로 앞으로 쓰는 인증서. 정하지 않으면 아이디마다 하나다(기기는 페이지마다 하나를 쓴다) */
  readonly certificates = new Map<string, string>();
  /** 시험: 여러 인증서를 쓰는 화면의 아이디 */
  readonly manyCertificates = new Set<string>();

  private printOf(id: string): string {
    return testPrint(this.certificates.get(id) ?? id);
  }
  /** 연결이 잠시 끊긴 참가자. 메시지가 오가지 않는다 */
  private readonly down = new Set<string>();

  /**
   * 연결이 잠깐 끊겨 `id`와 오가는 메시지가 사라진다(처리기는 그대로 둔다). `noticed`는 끊김을 알아챈 쪽: 둘 다,
   * 상대들만, 끊긴 쪽(`id`)만, 아무도 모름(연결만 새것으로 바뀜)
   */
  disconnect(
    id: string,
    noticed: "both" | "others" | "self" | "none" = "both",
  ): void {
    const self = this.peers.get(id);
    if (!self || this.down.has(id)) return;
    this.down.add(id);
    for (const [otherId, other] of this.peers) {
      if (otherId === id || this.isUnlinked(otherId, id)) continue;
      queueMicrotask(() => {
        if (noticed === "both" || noticed === "others")
          for (const h of other.leave) h(id);
        if (noticed === "both" || noticed === "self")
          for (const h of self.leave) h(otherId);
      });
    }
  }

  /** 끊겼던 참가자가 다시 보인다 */
  reconnect(id: string): void {
    const self = this.peers.get(id);
    if (!self || !this.down.delete(id)) return;
    for (const [otherId, other] of this.peers) {
      if (otherId === id || this.down.has(otherId)) continue;
      queueMicrotask(() => {
        for (const h of other.join) h(id);
        for (const h of self.join) h(otherId);
      });
    }
  }

  /** 아직 서로 이어지지 않은 두 사람. WebRTC 연결은 짝마다 따로 이어져 한 짝만 늦을 수 있다 */
  private readonly unlinked = new Set<string>();

  private isUnlinked(a: string, b: string): boolean {
    return this.unlinked.has(`${a}>${b}`) || this.unlinked.has(`${b}>${a}`);
  }

  /**
   * 시험: 이 둘은 `link`를 부를 때까지 서로 이어지지 않는다. 이미 이어져 있었으면 둘 사이만 끊기고, 끊긴 것은
   * `noticeUnlinked`를 부를 때 알아챈다(한쪽이 방을 나가도 그때까지 모른다)
   */
  keepUnlinked(a: string, b: string): void {
    this.unlinked.add(`${a}>${b}`);
  }

  /** 두 사람이 서로 끊긴 것을 알아챈다 */
  noticeUnlinked(a: string, b: string): void {
    queueMicrotask(() => {
      for (const h of this.peers.get(a)?.leave ?? []) h(b);
      for (const h of this.peers.get(b)?.leave ?? []) h(a);
    });
  }

  private readonly failListeners = new Map<
    string,
    (peerId: string, message: unknown) => void
  >();

  /** 시험: `from`이 `to`에게 보내던 것이 사라졌다고 알린다(연결은 살아 있다) */
  failSend(from: string, to: string, message: unknown): void {
    this.failListeners.get(from)?.(to, message);
  }

  /** 늦던 두 사람이 이어진다 */
  link(a: string, b: string): void {
    this.unlinked.delete(`${a}>${b}`);
    this.unlinked.delete(`${b}>${a}`);
    queueMicrotask(() => {
      for (const h of this.peers.get(a)?.join ?? []) h(b);
      for (const h of this.peers.get(b)?.join ?? []) h(a);
    });
  }

  join(selfId = randomId()): Transport {
    const handlers = emptyHandlers();
    const deliver = (fn: () => void) => queueMicrotask(fn);
    for (const [id, other] of this.peers) {
      if (this.isUnlinked(id, selfId)) continue;
      deliver(() => {
        for (const h of other.join) h(selfId);
        for (const h of handlers.join) h(id);
      });
    }
    this.peers.set(selfId, handlers);
    return {
      selfId,
      send: (message, to) => {
        // 실제 네트워크처럼 받는 쪽이 고쳐 쓰지 못하게 복사해서 보낸다.
        const copy = JSON.parse(JSON.stringify(message)) as unknown;
        // 나간 기기의 메시지는 아무에게도 닿지 않는다.
        if (this.down.has(selfId) || this.peers.get(selfId) !== handlers)
          return;
        for (const [id, other] of this.peers) {
          if (id === selfId || (to !== undefined && id !== to)) continue;
          if (this.down.has(id) || this.isUnlinked(id, selfId)) continue;
          deliver(() => {
            for (const h of other.message) h(copy, selfId);
          });
        }
      },
      onMessage: (h) => handlers.message.push(h),
      onPeerJoin: (h) => handlers.join.push(h),
      onPeerLeave: (h) => handlers.leave.push(h),
      onSendFailed: (h) => this.failListeners.set(selfId, h),
      ...(this.dtls
        ? {
            ...(this.manyCertificates.has(selfId)
              ? {}
              : { ownPrint: this.printOf(selfId) }),
            fingerprints: async (peerId: string) =>
              this.peers.has(peerId)
                ? {
                    local: this.printOf(selfId),
                    remote:
                      this.forged.get(`${selfId}>${peerId}`) ??
                      this.printOf(peerId),
                  }
                : null,
          }
        : {}),
      leave: () => {
        this.peers.delete(selfId);
        for (const [id, other] of this.peers) {
          if (this.isUnlinked(id, selfId)) continue;
          deliver(() => {
            for (const h of other.leave) h(selfId);
          });
        }
      },
    };
  }
}

/**
 * 같은 브라우저의 탭끼리 BroadcastChannel로 잇는다. 인터넷 없이 여러 탭으로 대전을 시험하거나
 * 화면 테스트에서 쓴다. 주소에 `?net=local`을 붙이면 이것을 쓴다.
 */
export function joinBroadcast(roomId: string): Transport {
  const selfId = randomId();
  const channel = new BroadcastChannel(`mighty-room-${roomId}`);
  const handlers = emptyHandlers();
  const known = new Set<string>();
  type Wire =
    | { kind: "hello"; from: string; reply: boolean }
    | { kind: "bye"; from: string }
    | { kind: "msg"; from: string; to?: string; message: unknown };

  const post = (wire: Wire) => channel.postMessage(wire);
  const meet = (id: string) => {
    if (known.has(id)) return;
    known.add(id);
    for (const h of handlers.join) h(id);
  };
  channel.onmessage = (event: MessageEvent<Wire>) => {
    const wire = event.data;
    if (wire.from === selfId) return;
    if (wire.kind === "hello") {
      meet(wire.from);
      if (!wire.reply) post({ kind: "hello", from: selfId, reply: true });
    } else if (wire.kind === "bye") {
      known.delete(wire.from);
      for (const h of handlers.leave) h(wire.from);
    } else if (wire.to === undefined || wire.to === selfId) {
      // 실제 연결(WebRTC)처럼 이어졌다고 먼저 알리고 메시지를 전한다. 저쪽 인사보다 메시지가 먼저 올 수 있다
      meet(wire.from);
      for (const h of handlers.message) h(wire.message, wire.from);
    }
  };
  // 이미 있는 탭이 알아채도록 인사한다. 처리기를 붙일 시간을 준다.
  setTimeout(() => post({ kind: "hello", from: selfId, reply: false }), 0);
  const bye = () => post({ kind: "bye", from: selfId });
  window.addEventListener("pagehide", bye);

  return {
    selfId,
    send: (message, to) =>
      post({ kind: "msg", from: selfId, ...(to ? { to } : {}), message }),
    onMessage: (h) => handlers.message.push(h),
    onPeerJoin: (h) => handlers.join.push(h),
    onPeerLeave: (h) => handlers.leave.push(h),
    leave: () => {
      bye();
      window.removeEventListener("pagehide", bye);
      channel.close();
    },
  };
}
