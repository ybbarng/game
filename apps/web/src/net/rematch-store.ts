import { create } from "zustand";

/**
 * 온라인 판 끝 「한 판 더」 상태. 모든 게임의 판 끝 단추(`RoundEndButtons`)가 이 하나를 본다.
 * 방 화면(`RoomScreen`)이 방에 들어갈 때 채우고, 방을 떠나면(`endRoomSession`) 지운다
 */
interface RematchState {
  /**
   * 지금 들어가 있는 온라인 방에서 내 역할. 방 밖(혼자 하기·다시 보기)이면 null. `left`는 연결이 막힌 사이 나를 두고 새
   * 게임이 시작된 참가자, `kicked`는 결과 화면을 보는 사이 방장이 내보낸 참가자다
   */
  role: "host" | "guest" | "left" | "kicked" | null;
  /** 자리를 잃었지만 방장이 다음 게임에 부른다 */
  again: boolean;
  /** 방장: 지금은 한 판 더를 시작할 수 없다(친구가 들어와야 하는 게임인데 이어진 친구가 없다) */
  blocked: boolean;
  /** 방장: 한 판 더를 시작하는 중(참가자 약속을 모으고 새로 섞는 동안) */
  busy: boolean;
  /** 방장: 한 판 더를 시작한다 */
  start: (() => void) | null;
  /**
   * 방장: 첫 판을 나누는 중(`dealing`)이거나 친구가 빠져 시작하지 못했다(`stopped`, 까닭은 `text`). 시작을 알렸는데 답한
   * 친구가 없으면 `dealing`에도 `text`가 있다(`HostRoom.silentFriends`)
   */
  waiting: {
    why: "dealing" | "stopped";
    text: string | null;
    /** 내보낼 수 있는 친구 */
    friends: { seat: number; name: string; connected: boolean }[];
    /** 첫 판을 나누며 지금 기다리는 자리(`HostRoom.dealingWaitsFor`). 바뀌어도 알리지 않으니 볼 때마다 부른다 */
    waitsFor: () => number[];
  } | null;
  /** 방장: 이 자리의 친구를 방에서 내보낸다 */
  kick: ((seat: number) => void) | null;
  reset(): void;
}

const OUT = {
  role: null,
  again: false,
  blocked: false,
  busy: false,
  start: null,
  waiting: null,
  kick: null,
};

export const useRematch = create<RematchState>()((set) => ({
  ...OUT,
  reset: () => set(OUT),
}));

/**
 * 같은 방의 게임마다 다른 기록 열쇠. 첫 게임은 예전과 같은 `online:<방>`이라 새로고침해도 같은 기록을 이어 쓰고,
 * 한 판 더로 시작한 게임은 `online:<방>:<번째>`로 따로 남는다(앞 게임 기록을 덮지 않는다)
 */
export function roomGameKey(room: string, gameNo: number): string {
  return gameNo > 1 ? `${room}:${gameNo}` : room;
}
