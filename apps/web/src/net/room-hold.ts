import { type Clock, realClock } from "@game/fair-play/clock";

import type { Transport } from "./transport";

/** 새로고침한 방장이 앞 페이지가 방을 놓기를 기다리는 시간. 보통은 기다리지 않고 바로 잡는다 */
export const HOLD_WAIT_MS = 2_000;

/** 방장 탭이 방 하나를 잡고 있다. 방 하나는 한 탭에서만 연다 */
export interface RoomHold {
  /** 페이지가 뒤로 가기 저장소로 들어가며 방을 놓았다. 다른 탭이 열었을 수 있으니 방에 남긴 것을 고치지 않는다 */
  readonly lost: boolean;
  release(): void;
}

/** 방 잡기에 쓰는 브라우저 기능(Web Locks). 탭이 닫히거나 새로고침하면 브라우저가 저절로 놓는다 */
export type Locks = Pick<LockManager, "request">;

/** 잡는 기능이 없는 브라우저. 잡지 않고 연다 */
const NOT_HELD: RoomHold = { lost: false, release: () => {} };

/** 방을 잡는다. 다른 탭이 잡고 있어 `HOLD_WAIT_MS` 안에 잡지 못하면 null */
export function holdRoom(
  room: string,
  options: {
    locks?: Locks | undefined;
    clock?: Clock;
    reload?: () => void;
  } = {},
): Promise<RoomHold | null> {
  const {
    locks = navigator.locks,
    clock = realClock,
    reload = () => window.location.reload(),
  } = options;
  // 보안 문맥이 아니거나 오래된 브라우저에는 없다
  if (!locks) return Promise.resolve(NOT_HELD);
  const giveUp = new AbortController();
  const stopWaiting = clock.after(HOLD_WAIT_MS, () => giveUp.abort());
  return new Promise((resolve) => {
    locks
      .request(`mighty-host-${room}`, { signal: giveUp.signal }, () => {
        stopWaiting();
        return new Promise<void>((release) => resolve(held(release, reload)));
      })
      .catch(() => {
        stopWaiting();
        resolve(giveUp.signal.aborted ? null : NOT_HELD);
      });
  });
}

/**
 * 뒤로 가기로 되살아난 페이지는 잡은 것이 풀렸을 수 있다. 떠날 때 스스로 놓고, 돌아오면 새로고침해 처음부터 다시
 * 잡는다. 그사이 다른 탭이 방을 열었으면 잡지 못해 첫 화면으로 간다
 */
function held(unlock: () => void, reload: () => void): RoomHold {
  let lost = false;
  const onHide = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    lost = true;
    unlock();
  };
  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted && lost) reload();
  };
  window.addEventListener("pagehide", onHide);
  window.addEventListener("pageshow", onShow);
  return {
    get lost() {
      return lost;
    },
    release() {
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
      unlock();
    },
  };
}

/** 방 연결을 닫을 때 방도 놓는다 */
export function releaseOnLeave(transport: Transport, hold: RoomHold): void {
  const leave = transport.leave.bind(transport);
  transport.leave = () => {
    leave();
    hold.release();
  };
}
