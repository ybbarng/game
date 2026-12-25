import { type GameId, track } from "@/stats/track";
import type { DiagContext } from "./diag";
import type { FoldSeen } from "./fold-tally";
import type { FairSaved, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { endRoomSession } from "./room-session";
import type { StartFacts } from "./start-facts";
import { joinBroadcast, type Transport } from "./transport";

/** 지금 들어가 있는 온라인 방. 화면이 바뀌어도(대기실 → 게임) 연결은 이어진다 */
export const onlineSession: { host: HostRoom | null; guest: GuestRoom | null } =
  {
    host: null,
    guest: null,
  };

/** 주소에 `?net=local`이 있으면 같은 브라우저 탭끼리(인터넷 없이), 아니면 WebRTC로 잇는다 */
/** 초대 링크에 들어 있는 방장 열쇠 지문 */
export function hostFingerprintFromUrl(): string | undefined {
  return new URLSearchParams(window.location.search).get("k") ?? undefined;
}

export function isLocalNet(): boolean {
  return new URLSearchParams(window.location.search).get("net") === "local";
}

/** 화면 시험용: 같은 브라우저 탭끼리 할 때(`?net=local`)만 끝내기 투표를 여는 시간을 `?voteDelay=`(ms)로 줄인다 */
export function testVoteDelayMs():
  | { voteDelayMs: number }
  | Record<string, never> {
  if (!isLocalNet()) return {};
  const value = Number(
    new URLSearchParams(window.location.search).get("voteDelay"),
  );
  return value > 0 ? { voteDelayMs: value } : {};
}

export interface OpenTransportOptions {
  /** 멘탈 포커 판을 쓰는 방인가(킷에 `loadFairTable`이 있다). 그때만 잠그기 군과 libsodium을 받는다 */
  mentalPoker: boolean;
  /** 들어가기를 누른 시각(`performance.now()`). 진단 값 `beforeMs`를 여기서부터 잰다 */
  pressedAt: number;
}

export async function openTransport(
  roomCode: string,
  context: DiagContext,
  options: OpenTransportOptions,
): Promise<Transport> {
  track("game-start", {
    game: context.game as GameId,
    mode: "online",
    role: context.role,
  });
  // 멘탈 포커 잠그기 군(타원곡선)을 미리 불러 둔다. 방장이 고른 군은 대기실에서 알게 된다.
  // 판 게임 방은 멘탈 포커를 쓰지 않으니 군도 libsodium도 받지 않는다(docs/54 4절).
  if (options.mentalPoker) {
    const { prepareGroup } = await import("@game/fair-play/group");
    await prepareGroup("r255");
  }
  if (isLocalNet()) return joinBroadcast(roomCode);
  // WebRTC 라이브러리는 친구와 할 때만 받는다.
  const { joinP2P } = await import("./p2p-transport");
  return joinP2P(roomCode, {
    ...context,
    beforeMs: Math.round(performance.now() - options.pressedAt),
  });
}

/**
 * 초대 링크. `k`는 참가자가 방장을 알아보는 값이다. 카드·판 게임은 방장 공개 열쇠의 지문(이 열쇠로 서명한 연결만 방장으로 믿는다, identity.ts),
 * 큐브 대결은 방장 연결 아이디(그 아이디가 보낸 방 상태만 받는다, cube/online/room.ts).
 */
export function inviteUrl(roomCode: string, fingerprint?: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("room", roomCode);
  if (fingerprint) url.searchParams.set("k", fingerprint);
  if (isLocalNet()) url.searchParams.set("net", "local");
  return url.toString();
}

/** 방을 나간다. 방장이면 검증용 기록을 공개하고 닫는다 */
export function endOnlineSession(): void {
  endRoomSession(onlineSession);
}

const tokenKey = (room: string) => `mighty-room-${room}`;
/** 이 탭에 남긴 자리의 번호(`seat-hold.ts`) */
export const seatNumberKey = (room: string) => `mighty-seat-no-${room}`;

export interface SavedSeat {
  token: string;
  secret: string;
  /** 이 자리를 한 탭에서만 쓰려고 붙인 이름(`seat-hold.ts`). 탭을 복제하면 같다. 이것을 남기기 전 화면이면 없다 */
  id?: string;
  /** 시작할 때 들은 값(`GuestRoom.keptStart`). 남기지 못했으면 없다 */
  startFacts?: StartFacts | null | undefined;
  /** 첫 판을 나누다 접은 게임들(`GuestRoom.folds`). 이것을 남기기 전 화면이면 없다 */
  folds?: readonly FoldSeen[];
  /** 이 자리를 준 방장의 열쇠 지문(초대 링크). 지문이 없는 링크이거나 이것을 남기기 전 화면이면 없다 */
  host?: string | undefined;
}

/**
 * 새로고침해도 같은 자리로 돌아오도록 방별 토큰과 비밀 값, 시작할 때 들은 값을 탭에 남긴다. 방 코드가 같아도 방장이
 * 다르면(탭을 닫고 새로 연 방) 다른 방이라, 앞 방에서 남긴 것을 지우고 새 손님으로 들어간다
 */
export function loadSeatToken(room: string, host?: string): SavedSeat | null {
  try {
    const raw = sessionStorage.getItem(tokenKey(room));
    const saved = raw ? (JSON.parse(raw) as SavedSeat) : null;
    if (!saved?.host || !host || saved.host === host) return saved;
    clearSeatToken(room);
    return null;
  } catch {
    return null;
  }
}

/** 이 탭에 남긴 자리와 그 번호, 보낸 행동을 지운다. 새 손님으로 들어간다 */
export function clearSeatToken(room: string): void {
  try {
    sessionStorage.removeItem(tokenKey(room));
    sessionStorage.removeItem(seatNumberKey(room));
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다.
  }
  fairStoreFor(room).clear();
}

export function saveSeatToken(room: string, value: SavedSeat): void {
  const { startFacts: _, ...seat } = value;
  try {
    sessionStorage.setItem(tokenKey(room), JSON.stringify(value));
  } catch {
    // 자리가 모자라면 앞서 남긴 것이 「아직 시작하지 않았다」인 채 남는다. 들은 값을 모른다고 바꿔 둔다.
    try {
      sessionStorage.setItem(tokenKey(room), JSON.stringify(seat));
    } catch {
      // 저장하지 못하면 새로고침 때 새 손님으로 들어간다.
    }
  }
}

/** 맨 끝 행동만 남긴다. 결과를 듣지 못했으면 새로고침한 뒤 다시 보내야 한다 */
const onlyLastMove = (saved: FairSaved): FairSaved => {
  const dropped = saved.sent.length - 1;
  return {
    ...saved,
    sent: saved.sent.slice(-1),
    rejections: [],
    ...(dropped > 0 ? { lost: (saved.lost ?? 0) + dropped } : {}),
  };
};

/** 보낸 행동과 멘탈 포커 열쇠를 방별로 탭에 남긴다(새로고침해도 내 행동을 확인하고 내 카드를 다시 연다) */
export function fairStoreFor(room: string): {
  load(): FairSaved | null;
  save(saved: FairSaved): void;
  clear(): void;
} {
  const key = `mighty-fair-${room}`;
  return {
    load() {
      try {
        const raw = sessionStorage.getItem(key);
        return raw ? (JSON.parse(raw) as FairSaved) : null;
      } catch {
        return null;
      }
    },
    save(saved) {
      try {
        sessionStorage.setItem(key, JSON.stringify(saved));
      } catch {
        // 암호화방은 앞서 남긴 것을 둔다. 지우면 열쇠까지 사라져 내 카드를 다시 열지 못한다.
        if (Object.keys(saved.snapshots).length > 0) return;
        // 일반방은 낡은 목록이 온전한 것처럼 남지 않게, 맨 끝 행동과 남기지 못한 행동의 수만 둔다.
        try {
          sessionStorage.setItem(key, JSON.stringify(onlyLastMove(saved)));
        } catch {
          this.clear();
        }
      }
    },
    clear() {
      try {
        sessionStorage.removeItem(key);
      } catch {
        // 저장소를 쓸 수 없으면 지울 것도 없다.
      }
    },
  };
}
