import { create } from "zustand";

/**
 * 방장이 시작 직전에 바꾼 것을 알리는 글(`watchLateChange`). 잘못 누름 같은 게임 알림(`notice`)과 자리를 나눠, 다른 알림이
 * 와도 지워지지 않는다. 다 보이면(`LateNotice`), 새 대국을 붙이면, 방을 떠나면(`endRoomSession`) 비운다
 */
export const useLateNotice = create<{ text: string | null }>()(() => ({
  text: null,
}));
