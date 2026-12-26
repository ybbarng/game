import { vi } from "vitest";

import type { GuestRoom } from "./guest-room";
import { fairStoreFor, saveSeatToken } from "./session";

const ROOM = "k3m9x2";

/**
 * 참가자의 탭에 제품이 쓰는 저장소를 잇는다. `fill`을 부르면 꽉 차서 같은 크기로만 고쳐 적을 수 있다. 시험이 끝나면
 * `vi.unstubAllGlobals()`로 치운다
 */
export function realStore(guest: GuestRoom) {
  const boxes = new Map<string, string>();
  let full = false;
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => boxes.get(key) ?? null,
    removeItem: (key: string) => boxes.delete(key),
    setItem: (key: string, value: string) => {
      if (full && value.length !== boxes.get(key)?.length)
        throw new DOMException("가득 참", "QuotaExceededError");
      boxes.set(key, value);
    },
  });
  const { token, secret } = guest;
  saveSeatToken(ROOM, {
    token: token ?? "",
    secret,
    noted: true,
    passNoted: true,
  });
  const store = fairStoreFor(ROOM);
  store.open();
  Object.assign((guest as unknown as { fairStore: object }).fairStore, store);
  return {
    store,
    fill: () => {
      full = true;
    },
    loseNote: () => boxes.delete(`mighty-note-${ROOM}`),
  };
}
