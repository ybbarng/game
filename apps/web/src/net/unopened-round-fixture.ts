/** 시험 도우미: 고친 방장 기기·열리지 않는 판을 흉내 낸다(게임 끝 검증 시험, docs/13 4절) */

import type { FairDevice } from "@game/fair-play";

import type { BusyCoordinator } from "./fair-bar";
import type { HostStore } from "./host-store";

/**
 * 고친 방장 기기. 참가자에게 나가는 화면(`snapshot`)을 `rewrite`로 바꾼다. null을 돌려주면 그 화면을 보내지 않는다
 * (판 끝 화면 숨기기). 방장 메시지는 서명 없이 통로로 나가므로 통로의 `send`를 감싼다
 */
export function forgeHostViews(
  host: { transport: { send(message: unknown, to?: string): void } },
  rewrite: (view: Record<string, unknown>) => Record<string, unknown> | null,
): void {
  const transport = host.transport;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const m = message as { t?: unknown; view?: Record<string, unknown> };
    if (m.t !== "snapshot" || !m.view) return send(message, to);
    const view = rewrite(m.view);
    if (view) send({ ...m, view }, to);
  };
}

/**
 * 참가자 기기가 멘탈 포커 메시지 한 가지를 보내지 않는다(그 순간에 끊긴 것과 같다). `chain`은 섞기 차례의 답이라
 * 그 판이 섞는 중에 멈추고, `keys`는 카드 열쇠라 남이 먹은 카드가 열리지 않는다. `when`이 있으면 맞는 것만 버린다
 */
export function neverSends(
  guest: { transport: { send(message: unknown, to?: string): void } },
  kind: "chain" | "keys" | "handover",
  when: (deal: number) => boolean = () => true,
): void {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const m = message as { k?: unknown; deal?: unknown };
    if (m.k === kind && when(Number(m.deal))) return;
    send(message, to);
  };
}

/**
 * 고친 방장 기기가 이 참가자의 `kind` 행동을 기록에 넣지도 거절하지도 않는다(받지 못한 척한다). 정직한 방장이 그
 * 행동을 처리하기 전에 게임이 끝난 것도 참가자에게는 똑같이 보인다. `count`는 삼킨 수, `release`를 부르면 그 행동이
 * 그제야 방장에게 닿는다(통로가 느렸던 것과 같다)
 */
export function hostSwallows(
  guest: { transport: { send(message: unknown, to?: string): void } },
  kind: string,
): { count(): number; release(): void } {
  return holdsFromHost(guest, (m) => {
    const action = m.action as { type?: unknown } | undefined;
    return m.t === "action" && action?.type === kind;
  });
}

/** 거짓 거절을 보낼 방장(자리 번호로 참가자의 연결 아이디를 찾는다) */
interface LyingHost {
  transport: { send(message: unknown, to?: string): void };
  lobby(): { seats: readonly { seat: number; peerId?: string }[] };
  match: { actionLog(): readonly unknown[] } | null;
}

/**
 * 고친 방장 기기가 이 참가자의 첫 `kind` 행동을 엔진에 넣어 보지도 않고 거절한다. `claim`으로 거절에 실을 말(기록 길이
 * `at`, 까닭 `why`)을 바꾼다. 없으면 「엔진이 거절했다」고 한다. `count`는 거짓으로 거절한 수
 */
export function hostRejects(
  host: LyingHost,
  guest: {
    seat: number | null;
    transport: { send(message: unknown, to?: string): void };
  },
  kind: string,
  claim: (at: number) => Record<string, unknown> = () => ({}),
): { count(): number } {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  let count = 0;
  transport.send = (message, to) => {
    const m = message as {
      t?: unknown;
      nth?: number;
      id?: string;
      action?: { type?: unknown };
    };
    if (m.t !== "action" || m.action?.type !== kind || count > 0)
      return send(message, to);
    count++;
    const at = host.match?.actionLog().length ?? 0;
    const peer = host.lobby().seats.find((s) => s.seat === guest.seat)?.peerId;
    host.transport.send(
      {
        t: "rejected",
        error: "지금은 할 수 없어요.",
        nth: m.nth,
        id: m.id,
        at,
        ...claim(at),
      },
      peer,
    );
  };
  return { count: () => count };
}

/**
 * 참가자 기기가 판을 다 열려고 공개한 열쇠(`audit`)가 늦게 닿는다(마지막 턴에 잠깐 끊겼다 돌아온 것과 같다).
 * `count`는 붙잡아 둔 열쇠 메시지 수, `release`를 부르면 그때 모두 보낸다
 */
export function delaysOpeningKeys(guest: {
  transport: { send(message: unknown, to?: string): void };
}): { count(): number; release(): void } {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  const held: [unknown, string | undefined][] = [];
  let open = false;
  transport.send = (message, to) => {
    const m = message as { k?: unknown; reason?: unknown };
    if (!open && m.k === "keys" && m.reason === "audit")
      held.push([message, to]);
    else send(message, to);
  };
  return {
    count: () => held.length,
    release: () => {
      open = true;
      for (const [message, to] of held.splice(0)) send(message, to);
    },
  };
}

/**
 * 판을 끝내는 걸음을 약속하기 전에 연 예전 화면의 방장: 대기실 소식에 약속 번호가 없고, 약속 없이 열쇠를 달라고 하며, 탭에도
 * 약속을 남기지 않는다. `store`는 그 탭의 저장소다
 */
export function actsAsOldHost(
  host: { transport: { send(message: unknown, to?: string): void } },
  store: HostStore,
): void {
  const { transport } = host;
  const send = transport.send.bind(transport);
  const bare = (message: unknown): unknown => {
    const m = message as {
      t?: unknown;
      k?: unknown;
      lobby?: { roomPlan?: number };
      items?: { from: number; message: unknown }[];
    };
    if (m.k === "all") {
      const { end: _, ...rest } = m as { end?: unknown };
      return rest;
    }
    if (m.lobby) {
      const { roomPlan: _, ...lobby } = m.lobby;
      return { ...m, lobby };
    }
    if (m.items)
      return {
        ...m,
        items: m.items.map((x) => ({ ...x, message: bare(x.message) })),
      };
    // 게임 번호는 환영과 한 판 더에만 적었다
    if (m.t !== "welcome" && m.t !== "rematch") {
      const { gameNo: _, ...rest } = m as { gameNo?: number };
      return rest;
    }
    return m;
  };
  transport.send = (message, to) => send(bare(message), to);
  const save = store.save.bind(store);
  store.save = (saved) => {
    const { match } = saved;
    if (!match?.table) return save(saved);
    const { promise: _, ...table } = match.table as { promise?: unknown };
    save({ ...saved, match: { ...match, table: table as never } });
  };
  // 예전 화면은 제가 보낸 메시지만 보낸 자리 없이 남겼다
  const saveFair = store.saveFair.bind(store);
  store.saveFair = (deal, items) =>
    saveFair(
      deal,
      items
        .filter(({ from }) => from === 0)
        .map(({ message }) => bare(message)) as never,
    );
}

/**
 * 고친 방장: 판의 열쇠를 내지 않는다. 다시 이어진 참가자에게 모아 보내는 것(`fpRelay`)에서도 뺀다. `when`이 있으면 맞는
 * 섞기(번호)의 것만 뺀다
 */
export function hidesHostKeys(
  host: { transport: { send(message: unknown, to?: string): void } },
  when: (deal: number) => boolean = () => true,
): void {
  const { transport } = host;
  const send = transport.send.bind(transport);
  const own = (m: unknown) => {
    const { k, reason, deal } = m as Record<string, unknown>;
    return k === "keys" && reason === "audit" && when(Number(deal));
  };
  transport.send = (m, to) => {
    const { t, items } = m as {
      t?: unknown;
      items?: { from: number; message: unknown }[];
    };
    if (t === "fpRelay" && items) {
      const kept = items.filter((x) => x.from !== 0 || !own(x.message));
      send({ ...(m as object), items: kept }, to);
    } else if (!own(m)) send(m, to);
  };
}

/** 고친 방장: 이 까닭으로 판을 멈췄다고 알리기만 한다. 대국은 그대로다 */
export function saysStopped(
  host: { transport: { send(message: unknown, to?: string): void } },
  reason: string,
): void {
  host.transport.send({ t: "incident", reporter: 0, seat: null, reason });
}

/** 고친 방장: `when`에 맞는 섞기(번호)를 다 열 때 제 열쇠를 한 장만 낸다. `count`는 그렇게 낸 수 */
export function opensOneHostKey(
  host: { fair: unknown },
  when: (deal: number) => boolean,
): { count(): number } {
  const { device } = host.fair as { device: FairDevice };
  const reveal = device.reveal.bind(device);
  let count = 0;
  device.reveal = (deal, slots, reason) => {
    const few = reason === "audit" && when(deal);
    if (few) count++;
    reveal(deal, few ? slots.slice(0, 1) : slots, reason);
  };
  return { count: () => count };
}

/** 고친 방장: 다시 이어진 참가자에게 모아 보내는 것(`fpRelay`)에서 `from`의 섞은 덱 가운데 `when`에 맞는 섞기의 것을 뺀다 */
export function omitsRelayedChains(
  host: { transport: { send(message: unknown, to?: string): void } },
  from: number,
  when: (deal: number) => boolean,
): void {
  rewritesItems<{ from: number; message: { k?: unknown; deal?: unknown } }>(
    host,
    "fpRelay",
    (items) =>
      items.filter(
        ({ from: sender, message: m }) =>
          sender !== from || m.k !== "chain" || !when(Number(m.deal)),
      ),
  );
}

/** 고친 방장: 다시 이어진 참가자에게 모아 보내는 것 한 가지(`kind`)의 내용을 바꾼다 */
export function rewritesItems<T>(
  host: { transport: { send(message: unknown, to?: string): void } },
  kind: "fpRelay" | "fpHistory",
  rewrite: (items: T[]) => T[],
): void {
  const { transport } = host;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const m = message as { t?: unknown; items: T[] };
    send(m.t === kind ? { ...m, items: rewrite(m.items) } : message, to);
  };
}

/**
 * 고친 방장: 그 섞기(`deal`)의 제 열쇠를 두 자리씩 바꿔 틀리게 낸다. 다시 이어진 참가자에게 모아 보내는 것(`fpRelay`)도
 * 같다
 */
export function swapsHostKeys(
  host: { transport: { send(message: unknown, to?: string): void } },
  deal: number,
): void {
  const { transport } = host;
  const send = transport.send.bind(transport);
  const swapped = (message: unknown) => {
    const m = message as {
      k?: unknown;
      reason?: unknown;
      deal?: unknown;
      keys?: [number, string][];
    };
    if (m.k !== "keys" || m.reason !== "audit" || m.deal !== deal || !m.keys)
      return message;
    const { keys } = m;
    return {
      ...m,
      keys: keys.map(([slot, key], i) => [slot, keys[i ^ 1]?.[1] ?? key]),
    };
  };
  transport.send = (m, to) => {
    const { t, items } = m as {
      t?: unknown;
      items?: { from: number; message: unknown }[];
    };
    if (t !== "fpRelay" || !items) return send(swapped(m), to);
    const forged = items.map((x) =>
      x.from === 0 ? { ...x, message: swapped(x.message) } : x,
    );
    send({ ...(m as object), items: forged }, to);
  };
}

/** 이 참가자가 판의 열쇠를 모두 낸 횟수(`audit` 열쇠 메시지) */
export function countsOpenedKeys(guest: {
  transport: { send(message: unknown, to?: string): void };
}): () => number {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  let count = 0;
  transport.send = (message, to) => {
    const m = message as { k?: unknown; reason?: unknown };
    if (m.k === "keys" && m.reason === "audit") count++;
    send(message, to);
  };
  return () => count;
}

/**
 * 고친 방장 기기: 참가자에게 가는 다음 화면 메시지를 `rewrite`로 한 번 바꾼다(화면과 사건 모두). null이면 그대로 보내고
 * 다음 화면을 기다린다. `done`은 바꿔 보냈는지
 */
export function forgesOneSnapshot(
  host: { transport: { send(message: unknown, to?: string): void } },
  rewrite: (
    view: Record<string, unknown>,
    events: readonly { type: string }[],
  ) => { view: object; events: readonly object[] } | null,
): { done(): boolean } {
  const { transport } = host;
  const send = transport.send.bind(transport);
  let done = false;
  transport.send = (message, to) => {
    const m = message as {
      t?: unknown;
      view: Record<string, unknown>;
      events: { type: string }[];
    };
    const forged =
      !done && m.t === "snapshot" ? rewrite(m.view, m.events) : null;
    if (forged) done = true;
    send(forged ? { ...m, ...forged } : message, to);
  };
  return { done: () => done };
}

/**
 * 고친 방장 기기: 참가자에게 가는 화면 하나 앞에 지어낸 화면을 끼워 보내고, 곧바로 진짜 화면을 보내 게임을 이어 간다.
 * `rewrite`가 null이면 끼우지 않고 다음 화면을 기다린다. `history`(방장이 다시 보내는 지난 걸음)를 주면 거기에도 끼워,
 * 다시 이어질 때 보내는 걸음이 전에 보낸 것과 같다. `done`은 끼워 보냈는지
 */
export function slipsInSnapshot(
  host: { transport: { send(message: unknown, to?: string): void } },
  rewrite: (view: Record<string, unknown>) => object | null,
  history?: { events: object[] }[],
): { done(): boolean } {
  const { transport } = host;
  const send = transport.send.bind(transport);
  let done = false;
  transport.send = (message, to) => {
    const m = message as { t?: unknown; view: Record<string, unknown> };
    const forged = !done && m.t === "snapshot" ? rewrite(m.view) : null;
    if (forged) {
      done = true;
      // 지금 보내려는 진짜 화면의 걸음 바로 앞이다
      history?.splice(-1, 0, { events: [] });
      send({ ...m, view: forged, events: [] }, to);
    }
    send(message, to);
  };
  return { done: () => done };
}

/**
 * 참가자가 보내는 것 가운데 `when`에 맞는 것이 사라진다(끊기는 순간 보낸 것과 같다). `back`을 부르면 그 뒤로는 모두 닿는다.
 * `count`는 사라진 수
 */
export function losesUntilBack(
  guest: { transport: { send(message: unknown, to?: string): void } },
  when: (message: Record<string, unknown>) => boolean,
): { count(): number; back(): void } {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  let lost = 0;
  let away = true;
  transport.send = (message, to) => {
    if (away && when(message as Record<string, unknown>)) lost++;
    else send(message, to);
  };
  return {
    count: () => lost,
    back: () => {
      away = false;
    },
  };
}

/**
 * 이 기기가 보내는 것 가운데 `when`에 맞는 것이 `lost`에게만 닿지 않는다(둘 사이 연결만 잠깐 끊긴 것과 같다).
 * `count`는 닿지 않은 수, `release`를 부르면 그때까지 닿지 않은 것이 늦게 닿는다
 */
export function losesToOne(
  guest: { transport: { send(message: unknown, to?: string): void } },
  peers: readonly string[],
  lost: string,
  when: (message: Record<string, unknown>) => boolean,
): { count(): number; release(): void } {
  const { transport } = guest;
  const send = transport.send.bind(transport);
  const missed: unknown[] = [];
  transport.send = (message, to) => {
    const reaches = to !== undefined && to !== lost;
    if (reaches || !when(message as Record<string, unknown>)) {
      send(message, to);
      return;
    }
    missed.push(message);
    if (to === undefined)
      for (const peer of peers) if (peer !== lost) send(message, peer);
  };
  return {
    count: () => missed.length,
    release: () => {
      for (const message of missed) send(message, lost);
    },
  };
}

/** 방장이 보내는 것 가운데 `when`에 맞는 것이 늦게 닿는다(보낸 차례와 닿는 차례를 바꾼다). `release`를 부르면 그때 닿는다 */
export function holdsFromHost(
  host: { transport: { send(message: unknown, to?: string): void } },
  when: (message: Record<string, unknown>) => boolean,
): { count(): number; release(): void } {
  const { transport } = host;
  const send = transport.send.bind(transport);
  const held: [unknown, string | undefined][] = [];
  let open = false;
  transport.send = (message, to) => {
    if (!open && when(message as Record<string, unknown>))
      held.push([message, to]);
    else send(message, to);
  };
  let count = 0;
  return {
    count: () => count + held.length,
    release: () => {
      open = true;
      count += held.length;
      for (const [message, to] of held.splice(0)) send(message, to);
    },
  };
}

/** 이 기기에 지금 보이는 화면: 단계, 섞는 중 표시, 자리 표(못 연 카드)가 남았는지 */
export function shownScreen(room: {
  match: { current(): unknown } | null;
  fair: { coordinator: BusyCoordinator } | null;
}) {
  const view = room.match?.current() as { phase?: string } | undefined;
  let busy: unknown;
  room.fair?.coordinator.onBusy((b) => {
    busy = b;
  })();
  return {
    phase: view?.phase,
    busy,
    unopened: JSON.stringify(view ?? null).includes('"?_'),
  };
}

/**
 * 이 기기에 지금 보이는 화면 어디엔가 실린 카드(남의 손패·버린 카드가 새로 드러나지 않았는지 볼 때).
 * 방 규칙에 적힌 카드(마이티 조커콜 ♣3·♠3)는 패가 아니라 뺀다
 */
export function shownCards(
  room: { match: { current(): unknown } | null },
  cards: readonly string[],
): string[] {
  const view = room.match?.current() as Record<string, unknown> | undefined;
  const text = JSON.stringify({ ...view, rules: null });
  return cards.filter((c) => text.includes(`"${c}"`));
}

/**
 * 참가자 기기에서 그 판의 패가 끝내 열리지 않게 한다(방장이 판 끝 열쇠를 숨긴 것과 같은 결과).
 * 판이 다 열리면 멘탈 포커 자리가 판의 진짜 패를 `deals`에 넣는데, 그 판만 넣지 않는다. 네 게임(마이티·하트·
 * 화투·원카드)의 참가자 자리가 모두 `deals` Map을 쓴다. 게임 끝 검증이 그 판을 다시 계산하지 못한다
 */
export function neverOpens(guest: { fair: unknown }, round: number): void {
  const deals = (guest.fair as { deals?: Map<number, unknown> } | null)?.deals;
  if (!deals) throw new Error("멘탈 포커 자리가 아직 없다");
  const set = deals.set.bind(deals);
  deals.set = (key, value) => (key === round ? deals : set(key, value));
}
