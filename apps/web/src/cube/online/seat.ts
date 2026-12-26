import { sha256Hex } from "@game/baseball-engine";

import type { RaceResume } from "@/net/race/types";
import {
  behind,
  numbering,
  type TabNumber,
  writeNumber,
} from "@/net/room-number";
import { randomId } from "@/net/transport";

/**
 * 새로고침 뒤 대결 자리 되찾기(docs/47 9-11).
 *
 * 큐브 방은 연결 아이디가 곧 참가자 아이디인데, 새로고침하면 연결 아이디(trystero `selfId`)가 바뀐다. 그래서 「새 연결이
 * 예전 그 사람이다」를 증명해야 한다. 큐브 대결은 방장이 판정하지 않고 모든 기기가 직접 확인하므로(9-2) 방장만 믿는 증명으로는
 * 모자라다(방장이 판 도중 남의 자리를 자기 기기로 옮겨 그 사람 이름으로 수를 둘 수 있다). 그래서 **기기마다 따로 확인한다**:
 *
 * - 사람마다 다른 사람 하나하나에게 그 사람만 아는 토큰을 직접(그 연결에만) 보낸다(`cube-seat`). 받는 기기는 처음 받은 것을
 *   그 사람 몫으로 고정한다. 토큰은 탭(sessionStorage)에 남는다.
 * - 되찾을 때는 받는 사람마다 sha256(토큰 | 새 연결 아이디 | 되찾기 번호)를 보낸다(`cube-hello`의 `seat`). 토큰은 보내지 않는다.
 *   새 연결 아이디가 들어 있어 엿들은 사람이 자기 연결로 다시 써도 맞지 않고, 받는 사람마다 토큰이 달라 한 사람이 받은 증명을
 *   다른 사람에게 써도 맞지 않는다. 번호는 늘기만 해서 옛 증명으로 예전 연결에 자리를 돌려놓지 못한다.
 * - 확인한 기기만 그 사람의 수를 새 연결에서 받는다(판 참가자 표를 그 기기가 직접 고친다). 방장이 알린 방 상태의 기기 칸도
 *   이 기기가 확인한 것과 같을 때만 받는다.
 */

/** 되찾기 증명. 받는 사람의 토큰으로 만든다 */
export function seatProof(token: string, device: string, n: number): string {
  return sha256Hex(`cube-seat|${token}|${device}|${n}`);
}

/** 토큰 글자 수 상한(받는 쪽이 엉뚱하게 긴 글을 쌓아 두지 않게) */
export const SEAT_TOKEN_MAX = 64;

/** 탭에 남기는 자리 정보. 방장·손님 모두 남기고 모두 되찾는다(방장은 방장 자리, docs/47 9-11 「방장 되찾기」) */
export interface SavedSeat {
  v: 1;
  /** 내 참가자 아이디(처음 들어온 연결 아이디) */
  me: string;
  /** 손님: 들어올 때 쓴 초대 링크의 방장 아이디(`k`, 새로고침 뒤 같은 링크인지 견준다). 방장: 내 참가자 아이디 */
  host: string;
  /** 지금 방장 연결(방장이 새로 고쳐 바뀌었으면 이 기기가 확인한 새 연결). 없으면 `host` */
  hostAt?: string;
  /** 방장 참가자 아이디(방장이 새로 고쳐도 그대로). 없으면 아직 방 상태를 받지 못했다 */
  hostPeer?: string;
  /** 이 탭이 확인한 남의 되찾기: 참가자 → 새 연결·번호(새로 고쳐도 다시 확인할 길이 없어서 남긴다) */
  claims?: Record<string, { device: string; n: number }>;
  /** 이 탭이 확정한 기기의 인증서 지문: 연결 아이디 → 지문(`net/same-device.ts`) */
  prints?: Record<string, string>;
  /** 준 토큰으로 다시 이어진 연결을 확인해 줄 수 있다고 알린 참가자(`link-proof.ts`) */
  proves?: string[];
  /** 마지막으로 쓴 되찾기 번호(처음 들어올 때 0) */
  n: number;
  /** 내가 남에게 준 토큰: 받은 참가자 → 토큰 */
  given: Record<string, string>;
  /** 남이 나에게 준 토큰: 준 참가자 → 토큰 */
  got: Record<string, string>;
}

/** 탭에 남기는 판 정보(판 기록·지금 판의 내 몫). 바뀔 때만 따로 적는다 */
export interface SavedMatch {
  v: 1;
  /** 마지막으로 받은 방 상태(돌아오자마자 판을 다시 열고 내 몫을 이어 가려고) */
  state?: unknown;
  /** 이 기기가 낸 판 기록(종합 순위는 각 기기가 자기 기록으로 계산한다) */
  rounds?: unknown[];
}

export interface SavedRace {
  v: 1;
  race: string;
  /** 남길 때 (벽시계 − 세션 시계). 새 페이지에서 세션 시계로 옮길 때 쓴다 */
  at: number;
  resume: RaceResume;
}

/**
 * 방장 탭에 남기는 컴퓨터의 지금 판 몫(컴퓨터 → 몫). 방장이 새로 고치면 풀리기 전이면 같은 약속으로 이어 가고, 풀린 뒤면
 * 그 판을 그만둔다(`BOT_HOST_RELOAD`)
 */
export interface SavedBots {
  v: 1;
  race: string;
  at: number;
  bots: Record<string, RaceResume>;
}

/** 탭에 남기는 것의 이름 */
export type SeatKey = "seat" | "match" | "race" | "bots";

/** 자리 정보를 남기는 곳(제품은 탭의 sessionStorage, 시험은 메모리) */
export interface SeatStore {
  get(key: SeatKey): string | null;
  set(key: SeatKey, value: string): void;
  remove(key: SeatKey): void;
}

/** 방 하나의 자리 정보를 이 탭의 sessionStorage에. 탭을 닫으면 사라진다(닫은 탭 다시 열기는 브라우저가 되살린다) */
export function sessionSeatStore(room: string): SeatStore {
  const key = (k: string) => `cube.online.${k}.${room}`;
  return {
    get(k) {
      try {
        return sessionStorage.getItem(key(k));
      } catch {
        return null;
      }
    },
    set(k, value) {
      try {
        sessionStorage.setItem(key(k), value);
      } catch {
        // 남기지 못하면 새로고침 때 새 손님으로 들어간다
      }
    },
    remove(k) {
      try {
        sessionStorage.removeItem(key(k));
      } catch {
        // 저장소를 쓸 수 없으면 지울 것도 없다
      }
    },
  };
}

const numberKey = (room: string) => `cube.online.no.${room}`;

function tabNumber(room: string): TabNumber {
  try {
    return JSON.parse(sessionStorage.getItem(numberKey(room)) ?? "{}");
  } catch {
    return {};
  }
}

/** 이 탭에 남긴 것으로 방장 자리를 이어 가도 되는가(탭을 복제했으면 마지막으로 남긴 탭만). 방을 잡은 뒤에 본다 */
export function isLatestHost(room: string): boolean {
  return !behind(room, tabNumber(room));
}

/**
 * 방장이 남기는 곳. 남길 때마다 번호를 매겨 마지막으로 남긴 탭만 방을 이어 간다. `hold`를 잃었으면(`RoomHold.lost`)
 * 남긴 것을 고치지 않는다
 */
export function hostSeatStore(
  room: string,
  hold: { readonly lost: boolean },
): SeatStore {
  const seats = sessionSeatStore(room);
  const nextNumber = numbering(room, () => tabNumber(room));
  /** 마지막에 남기지 못한 것. 있는 동안은 옛 번호로 두어, 지난 진행으로 되돌아가지 않고 새 방을 만든다 */
  const unsaved = new Set<SeatKey>();
  const count = () => {
    const number = nextNumber();
    try {
      if (unsaved.size === 0)
        sessionStorage.setItem(numberKey(room), JSON.stringify(number));
    } catch {
      // 번호를 남기지 못해도 옛 번호로 남는다.
    }
    writeNumber(room, number.no);
  };
  return {
    get: seats.get,
    set(k, value) {
      if (hold.lost) return;
      seats.set(k, value);
      if (seats.get(k) === value) unsaved.delete(k);
      else unsaved.add(k);
      count();
    },
    remove(k) {
      if (hold.lost) return;
      seats.remove(k);
      unsaved.delete(k);
      count();
    },
  };
}

const guestIdKey = (room: string) => `cube.online.id.${room}`;

/** 손님 탭이 쓸 자리 */
export interface GuestSeat {
  /** 자리마다 다른 이름. 이 이름으로 자리를 잡는다(`holdRoom`) */
  readonly name: string;
  /** 이 탭에 남긴 자리로 돌아가도 되는가. 자리를 잡은 뒤에 본다 */
  isLatest(): boolean;
  /** 이름을 방금 새로 지었다. 다른 탭이 쓸 수 없다 */
  readonly isNew: boolean;
  store(hold: { readonly lost: boolean }): SeatStore;
}

const guestSeatName = (id: string) => `seat-${id}`;

/** 자리의 이름을 탭에 남긴다 */
function rememberGuestId(room: string, id: string): void {
  try {
    sessionStorage.setItem(guestIdKey(room), id);
  } catch {
    // 이름을 남기지 못하면 자리도 남지 않는다
  }
}

/**
 * 이 탭의 손님 자리. 이름은 탭에 남아, 탭을 복제하면 같고 따로 들어온 탭이면 다르다. 이름을 남기기 전 화면이 남긴 자리면
 * 새로 짓고 그 자리를 이어 간다
 */
export function guestSeat(room: string): GuestSeat {
  let kept: string | null = null;
  try {
    kept = sessionStorage.getItem(guestIdKey(room));
  } catch {
    // 저장소를 쓸 수 없으면 남은 것도 없다
  }
  const id = kept ?? randomId();
  if (kept === null) rememberGuestId(room, id);
  const name = guestSeatName(id);
  return {
    name,
    isLatest: () => kept === null || !behind(name, tabNumber(room)),
    isNew: kept === null,
    store: (hold) => guestSeatStore(room, name, hold),
  };
}

/**
 * 새 손님의 자리. 이 탭에 다른 탭이 쓰는 자리의 것이 남아 있으면, 새 자리를 처음 남길 때 비우고 시작한다. 그 전에는 읽지도
 * 고치지도 않는다
 */
export function newGuestSeat(room: string): GuestSeat {
  const id = randomId();
  const name = guestSeatName(id);
  return {
    name,
    isLatest: () => true,
    isNew: true,
    store(hold) {
      const seats = guestSeatStore(room, name, hold);
      let mine = false;
      return {
        get: (k) => (mine ? seats.get(k) : null),
        set(k, value) {
          if (!mine && !hold.lost) {
            clearGuestSeat(room);
            rememberGuestId(room, id);
            mine = true;
          }
          if (mine) seats.set(k, value);
        },
        remove(k) {
          if (mine) seats.remove(k);
        },
      };
    },
  };
}

/** 이 탭에 남긴 손님 자리를 지운다. 다음에는 새 손님으로 들어간다 */
export function clearGuestSeat(room: string): void {
  const seats = sessionSeatStore(room);
  for (const k of ["seat", "match", "race", "bots"] as const) seats.remove(k);
  try {
    sessionStorage.removeItem(guestIdKey(room));
    sessionStorage.removeItem(numberKey(room));
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다
  }
}

/** 손님이 남기는 곳. 이 탭의 번호를 못 올렸으면 모든 탭이 보는 번호도 그대로 두어, 새로고침한 제 자리를 잃지 않게 한다 */
function guestSeatStore(
  room: string,
  name: string,
  hold: { readonly lost: boolean },
): SeatStore {
  const seats = sessionSeatStore(room);
  const nextNumber = numbering(name, () => tabNumber(room));
  const write = (put: () => void) => {
    if (hold.lost) return;
    put();
    const number = nextNumber();
    try {
      sessionStorage.setItem(numberKey(room), JSON.stringify(number));
    } catch {
      return;
    }
    writeNumber(name, number.no);
  };
  return {
    get: seats.get,
    set: (k, value) => write(() => seats.set(k, value)),
    remove: (k) => write(() => seats.remove(k)),
  };
}

export function readSeat(raw: string | null): SavedSeat | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as SavedSeat;
    const records = (r: unknown) =>
      typeof r === "object" &&
      r !== null &&
      Object.values(r).every((t) => typeof t === "string");
    if (
      s?.v !== 1 ||
      typeof s.me !== "string" ||
      typeof s.host !== "string" ||
      !Number.isInteger(s.n) ||
      s.n < 0 ||
      !records(s.given) ||
      !records(s.got) ||
      (s.hostAt !== undefined && typeof s.hostAt !== "string") ||
      (s.hostPeer !== undefined && typeof s.hostPeer !== "string") ||
      !claimsOk(s.claims) ||
      (s.prints !== undefined && !records(s.prints)) ||
      (s.proves !== undefined &&
        !(Array.isArray(s.proves) && records(s.proves)))
    )
      return null;
    return s;
  } catch {
    return null;
  }
}

function claimsOk(c: unknown): boolean {
  if (c === undefined) return true;
  if (typeof c !== "object" || c === null) return false;
  return Object.values(c).every((x) => {
    const r = x as { device?: unknown; n?: unknown } | null;
    return (
      typeof r === "object" &&
      r !== null &&
      typeof r.device === "string" &&
      Number.isInteger(r.n)
    );
  });
}

export function readJson<T extends { v: 1 }>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as T;
    return value?.v === 1 ? value : null;
  } catch {
    return null;
  }
}

/** 제품의 벽시계: 페이지가 바뀌어도 이어지는 ms(새로고침하면 `performance.now`는 0부터 다시 잰다) */
export function pageWallClock(): number {
  return performance.timeOrigin + performance.now();
}
