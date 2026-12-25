import { type Clock, realClock } from "@game/fair-play/clock";

import type { Transport } from "./transport";

/**
 * 새로고침한 방장이 앞 페이지가 방을 놓기를 기다리는 시간. 보통은 기다리지 않고 바로 잡는다. 다른 탭이 정말 방을 열고
 * 있을 때만 끝까지 기다린다
 */
export const HOLD_WAIT_MS = 5_000;

/** 방장 탭이 방 하나를 잡고 있다. 방 하나는 한 탭에서만 연다 */
export interface RoomHold {
  /**
   * 페이지가 뒤로 가기 저장소(bfcache)로 들어가며 방을 놓았다. 다른 탭이 열었을 수 있으니 방에 남긴 것을 고치지 않는다
   */
  readonly lost: boolean;
  /**
   * 방을 놓치면 이 연결도 그 자리에서 끊는다. 되살아난 직후 저장되지 않는 수가 참가자에게 가지 않는다. 방을 닫는다는
   * 말은 하지 않아, 참가자는 방장을 기다린다
   */
  leaveWhenLost(transport: Transport): void;
  release(): void;
}

/** 방 잡기에 쓰는 브라우저 기능(Web Locks). 탭이 닫히거나 새로고침하면 브라우저가 저절로 놓는다 */
export type Locks = Pick<LockManager, "request">;

/** 잡는 기능이 없는 브라우저. 잡지 않고 연다 */
const NOT_HELD: RoomHold = {
  lost: false,
  leaveWhenLost: () => {},
  release: () => {},
};

/**
 * 방을 잡는다. 다른 탭이 잡고 있어 `HOLD_WAIT_MS` 안에 잡지 못하면 null. 기다리는 중에 페이지를 떠나면 그만두고 답하지
 * 않는다. 못 잡았다고 답하면 이 탭이 연 방이라는 표시까지 지워, 거듭 새로고침한 방장이 돌아오지 못한다
 */
export function holdRoom(
  room: string,
  options: {
    locks?: Locks | undefined;
    clock?: Clock;
    reload?: () => void;
    /** 기다리지 않는다. 지금 다른 탭이 잡고 있으면 바로 null */
    now?: boolean;
  } = {},
): Promise<RoomHold | null> {
  const {
    now = false,
    locks = navigator.locks,
    clock = realClock,
    reload = () => window.location.reload(),
  } = options;
  // 보안 문맥이 아니거나 오래된 브라우저에는 없다
  if (!locks) return Promise.resolve(NOT_HELD);
  const giveUp = new AbortController();
  return new Promise((resolve) => {
    let waiting = true;
    const stopWaiting = () => {
      waiting = false;
      stopClock();
      window.removeEventListener("pagehide", onHide);
    };
    const stopClock = clock.after(HOLD_WAIT_MS, () => {
      stopWaiting();
      giveUp.abort();
      resolve(null);
    });
    const onHide = () => {
      stopWaiting();
      giveUp.abort();
      reloadWhenBack(reload);
    };
    window.addEventListener("pagehide", onHide);
    // 브라우저는 둘을 함께 받지 않는다
    const how = now ? { ifAvailable: true } : { signal: giveUp.signal };
    locks
      .request(`mighty-host-${room}`, how, (lock) => {
        if (!waiting) return;
        stopWaiting();
        if (!lock) return resolve(null);
        return new Promise<void>((release) => resolve(held(release, reload)));
      })
      .catch(() => {
        if (!waiting) return;
        stopWaiting();
        resolve(NOT_HELD);
      });
  });
}

/** 방금 새로 지은 이름을 잡는다. 다른 탭이 쓸 수 없는 이름이라, 브라우저가 늦게 답해도 잡지 않은 채 연다 */
export async function holdNew(
  name: string,
  options?: Parameters<typeof holdRoom>[1],
): Promise<RoomHold> {
  return (await holdRoom(name, options)) ?? NOT_HELD;
}

/** 뒤로 가기로 되살아나면 새로고침해 처음부터 다시 잡는다. 돌려주는 함수를 부르면 그만둔다 */
function reloadWhenBack(reload: () => void): () => void {
  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted) reload();
  };
  window.addEventListener("pageshow", onShow);
  return () => window.removeEventListener("pageshow", onShow);
}

/**
 * 뒤로 가기로 되살아난 페이지는 잡은 것이 풀렸을 수 있다. 떠날 때 스스로 놓고, 돌아오면 다시 잡는다. 그사이 다른 탭이
 * 방을 열었으면 잡지 못해 첫 화면으로 간다
 */
function held(unlock: () => void, reload: () => void): RoomHold {
  let lost = false;
  let stopReload = () => {};
  const transports: Transport[] = [];
  const drop = (transport: Transport) => {
    transport.leave();
    transport.send = () => {};
  };
  const onHide = (event: PageTransitionEvent) => {
    if (!event.persisted || lost) return;
    lost = true;
    transports.forEach(drop);
    unlock();
    stopReload = reloadWhenBack(reload);
  };
  window.addEventListener("pagehide", onHide);
  return {
    get lost() {
      return lost;
    },
    leaveWhenLost(transport) {
      if (lost) drop(transport);
      else transports.push(transport);
    },
    release() {
      window.removeEventListener("pagehide", onHide);
      stopReload();
      unlock();
    },
  };
}
