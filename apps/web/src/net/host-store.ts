import type { GroupName, HostTableSaved } from "@game/fair-play";

import type { ResumeState } from "@/game/local-match";

import type { FoldedNotice, Missing } from "./folded-start";
import { packHex, unpackHex } from "./pack-hex";
import type { Commitment, FairMessage, Folded } from "./protocol";

/**
 * 방장 새로고침 이어 가기. 방장 기기는 방(참가자 토큰·비밀 값·서명 열쇠)과 진행(엔진 상태·기록·컴퓨터 난수),
 * 멘탈 포커 열쇠, 오간 섞은 덱과 카드 열쇠를 탭에 남긴다. 참가자가 보낸 것도 남긴다. 참가자는 새로고침하면 제가 보낸 것을
 * 잊어, 방장과 참가자가 함께 새로고침하면 앞 판을 아무도 다시 보여 주지 못한다. 글자 수를 줄여(`packHex`) 다섯 명이 하는
 * 마이티 한 판에 모두 약 6만 5천 글자다
 */
export interface HostSaved {
  v: 1;
  game: string;
  hostName: string;
  rules: unknown;
  ruleName: string | null;
  fair: { group: GroupName } | null;
  /** 방장 서명 열쇠(개인 열쇠 JWK). 초대 링크의 지문이 그대로 맞는다 */
  identity: JsonWebKey;
  hostSecret: string;
  guests: {
    seat: number;
    token: string;
    commit: string;
    secret: string | null;
    name: string;
    /** 끊긴 것이 아니라 스스로 나갔다 */
    quit?: true;
  }[];
  kickedTokens: string[];
  commitments: Commitment[];
  /** 이 방에서 몇 번째 게임인가(한 판 더). 첫 게임이면 없다 */
  gameNo?: number;
  /** 이 게임의 시작을 알렸다(`HostRoom.told`). 아직이면 없다 */
  told?: true;
  /** 시드를 공개하고 첫 판을 나누는 중이다(대국은 아직 없다). 이때 새로고침하면 이어 나눌 수 없어 접는다 */
  dealing?: true;
  /** 바로 앞 게임을 접은 까닭(`LobbyState.folded`) */
  folded?: FoldedNotice;
  /** 그 게임에서 빠진 친구(`HostRoom.missing`) */
  missing?: Missing;
  /** 컴퓨터의 실력 단계(이것을 남기기 전 화면이 남긴 것에는 없다) */
  botLevel?: number;
  /**
   * 이 게임의 컴퓨터 수를 둔 계획 판 번호(net/bot-plan.ts). 새로고침 사이에 번호가 바뀌어 두 번호의 수가 섞인
   * 게임이면 null. 없으면 1(2026-12-23 전에 남긴 것)
   */
  botPlan?: number | null;
  match: {
    seed: number;
    resume: ResumeState<unknown, unknown>;
    audited: boolean;
    table: HostTableSaved<unknown> | null;
  } | null;
  /** 한 판 더를 준비하는 동안: 아직 새 약속을 내지 않은 사람에게 보낼 앞 게임의 끝. 여럿에게 같은 것은 한 번만 남긴다 */
  endings?: SavedEndings;
  /** 확인할 앞 게임 없이 자리를 잃은 사람(`HostRoom.lostTokens`). 없으면 없다 */
  lostTokens?: string[];
  /**
   * 새 게임에 함께하지 못한 사람(`HostRoom.leftBehind`). 그다음 게임을 시작하기 전에 돌아오면 앞 게임의 끝부터 듣고 같은
   * 토큰으로 다시 앉는다. 없으면 없다
   */
  left?: { token: string; seat: number }[];
  /**
   * 그 사람들에게 보낼 앞 게임의 끝. `seat`는 `left`의 자리다. 저장소가 모자라 못 남겼거나 예전 화면이 남긴 것이면 없다.
   * 새 게임 내내 그대로라 바뀌지 않았으면 같은 것을 다시 넘긴다(`HostStore.save`가 다시 쓰지 않는다)
   */
  leftEndings?: SavedEndings;
}

interface SavedEndings {
  messages: unknown[];
  /** `order`는 차례대로 보낼 `messages` 자리 */
  seats: (Omit<SeatEnding, "messages"> & { order: number[] })[];
}

/** 한 사람에게 보낼 앞 게임의 끝 */
interface SeatEnding {
  seat: number;
  gameNo: number;
  commit: string;
  messages: unknown[];
  /** 첫 판을 나누다 접은 게임이면 그 까닭(보낼 끝이 없다) */
  folded?: Folded;
}

export function packEndings(
  endings: readonly SeatEnding[],
): SavedEndings | null {
  if (endings.length === 0) return null;
  const messages: unknown[] = [];
  const places = new Map<string, number>();
  const placeOf = (message: unknown): number => {
    const key = JSON.stringify(message);
    const place = places.get(key) ?? messages.push(message) - 1;
    places.set(key, place);
    return place;
  };
  return {
    seats: endings.map(({ messages: own, ...rest }) => ({
      ...rest,
      order: own.map(placeOf),
    })),
    messages,
  };
}

export function unpackEndings(saved: SavedEndings | undefined): SeatEnding[] {
  return (saved?.seats ?? []).map(({ order, ...rest }) => ({
    ...rest,
    messages: order.map((place) => saved?.messages[place]),
  }));
}

/** 자리 `from`의 기기가 보낸 멘탈 포커 메시지 */
export interface FairItem {
  from: number;
  message: FairMessage;
}

/** 2026-12-24 전에는 방장이 보낸 메시지만 보낸 자리 없이 남겼다 */
const fairItem = (kept: FairItem | FairMessage): FairItem =>
  "message" in kept ? kept : { from: 0, message: kept };

/** 되살릴 때 받는 것: 방 정보와 오간 멘탈 포커 메시지 */
export interface HostRestore {
  saved: HostSaved;
  fair: FairItem[];
}

export interface HostStore {
  load(): HostRestore | null;
  save(saved: HostSaved): void;
  /** 오간 멘탈 포커 메시지. 판별로 나눠 그 판 것만 다시 쓴다 */
  saveFair(deal: number, items: readonly FairItem[]): void;
  clear(): void;
}

const hostKey = (room: string) => `mighty-host-${room}`;

/**
 * 방마다 마지막으로 남긴 진행의 번호. 이 브라우저의 모든 탭이 함께 본다(localStorage). 이 기능을 되돌렸다가 다시 올릴
 * 때는 앞머리를 바꾼다. 되돌린 동안 올리지 않은 옛 번호가 남아 있으면 방을 연 탭과 견줄 수 없다
 */
const NUMBER_PREFIX = "mighty-hosted-";
/** 나가지 않고 닫은 방의 번호를 두는 시간 */
const NUMBER_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** 탭에 남긴 진행의 번호 */
interface TabNumber {
  no?: number | undefined;
  /** 모든 탭이 보는 번호도 적었다. 그런데도 없으면 끝난 방이다 */
  shared?: true | undefined;
}

/** 모든 탭이 보는 번호. 적은 적이 없거나 지웠으면 null, 저장소를 읽을 수 없으면 undefined */
function latestNumber(room: string): number | null | undefined {
  try {
    const raw = localStorage.getItem(NUMBER_PREFIX + room);
    return raw === null ? null : (JSON.parse(raw) as { no: number }).no;
  } catch {
    return undefined;
  }
}

function writeNumber(room: string, no: number): boolean {
  try {
    localStorage.setItem(
      NUMBER_PREFIX + room,
      JSON.stringify({ no, at: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

function dropNumber(room: string): void {
  try {
    localStorage.removeItem(NUMBER_PREFIX + room);
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다.
  }
}

/** 나가지 않고 닫아 남은 오래된 방의 번호를 지운다 */
function dropOldNumbers(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(NUMBER_PREFIX)) continue;
      const { at } = JSON.parse(localStorage.getItem(key) ?? "{}") as {
        at?: number;
      };
      if (Date.now() - (at ?? 0) > NUMBER_KEEP_MS) localStorage.removeItem(key);
    }
  } catch {
    // 지우지 못해도 방은 연다.
  }
}

/** 이 탭에 남긴 것이 이 방의 마지막 진행이 아니다(다른 탭이 더 나아갔거나 방을 끝냈다) */
function behind(room: string, { no = 0, shared }: TabNumber): boolean {
  const latest = latestNumber(room);
  if (latest === undefined) return false;
  return latest === null ? shared === true : no < latest;
}

function tabNumber(room: string): TabNumber {
  try {
    const raw = sessionStorage.getItem(hostKey(room));
    return raw ? (JSON.parse(unpackHex(raw)) as TabNumber) : {};
  } catch {
    return {};
  }
}

/** 이 탭에 남긴 진행으로 방을 이어 가도 되는가. 방을 잡은 뒤에 다시 본다(기다리는 사이 다른 탭이 나아갔을 수 있다) */
export function isLatestHere(room: string): boolean {
  return !behind(room, tabNumber(room));
}

/**
 * 탭에 남긴다(sessionStorage). 같은 탭에서 새로고침할 때만 이어진다. 진행에 번호를 매겨, 탭을 복제해도 마지막 진행을
 * 남긴 탭만 되살린다. `hold`를 잃었으면(`RoomHold.lost`) 남긴 것을 고치지 않는다
 */
export function sessionHostStore(
  room: string,
  hold?: { readonly lost: boolean },
): HostStore {
  const key = hostKey(room);
  /** 마지막으로 매긴 번호. 이 페이지에서 아직 매기지 않았으면 null */
  let no: number | null = null;
  /** 다음 번호. 탭에 먼저 쓰고 나서 모든 탭이 보는 번호를 올린다. 거꾸로면 그 사이에 꺼졌을 때 제 방을 못 연다 */
  const nextNumber = (): TabNumber & { no: number } => {
    if (no === null) dropOldNumbers();
    const latest = latestNumber(room);
    no ??= Math.max(tabNumber(room).no ?? 0, latest ?? 0);
    // 처음 적는 번호는 지금까지의 것이라 앞서지 않는다.
    const shared = typeof latest === "number" || writeNumber(room, no);
    no += 1;
    return { no, ...(shared ? { shared: true } : {}) };
  };
  const fairKey = (deal: number) => `${key}-fp-${deal}`;
  /** 앞 게임의 끝(`HostSaved.leftEndings`)은 게임 하나만큼 커서 따로 두고, 자리가 모자라면 이것부터 비운다 */
  const leftKey = `${key}-left`;
  /** 마지막에 남기려 한 앞 게임의 끝. 아직 남긴 적이 없으면 null(새로고침 전에 남긴 것이 있을 수 있다) */
  let left: SavedEndings | undefined | null = null;
  const write = (k: string, value: unknown): boolean => {
    try {
      sessionStorage.setItem(k, packHex(JSON.stringify(value)));
      return true;
    } catch {
      return false;
    }
  };
  /** 쓴다. 자리가 모자라면 앞 게임의 끝을 비우고 한 번 더 쓴다 */
  const writeFirst = (k: string, value: unknown): boolean => {
    if (write(k, value)) return true;
    if (sessionStorage.getItem(leftKey) === null) return false;
    sessionStorage.removeItem(leftKey);
    return write(k, value);
  };
  /** 마지막에 남기지 못한 판. 진행만 새것이고 이 판의 열쇠가 옛것이면 이어 갈 수 없다 */
  const unsaved = new Set<number>();
  const fairKeys = (): string[] => {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(`${key}-fp-`)) keys.push(k);
    }
    return keys;
  };
  return {
    load() {
      try {
        const raw = sessionStorage.getItem(key);
        if (!raw) return null;
        const { no, shared, ...saved } = JSON.parse(
          unpackHex(raw),
        ) as HostSaved & TabNumber;
        if (saved.v !== 1 || behind(room, { no, shared })) return null;
        const rawLeft = sessionStorage.getItem(leftKey);
        if (rawLeft) saved.leftEndings = JSON.parse(unpackHex(rawLeft));
        const fair = fairKeys()
          .map((k) => ({
            deal: Number(k.slice(`${key}-fp-`.length)),
            kept: JSON.parse(unpackHex(sessionStorage.getItem(k) ?? "[]")) as (
              | FairItem
              | FairMessage
            )[],
          }))
          .sort((a, b) => a.deal - b.deal)
          .flatMap((d) => d.kept.map(fairItem));
        return { saved, fair };
      } catch {
        return null;
      }
    },
    save({ leftEndings, ...progress }) {
      if (hold?.lost) return;
      const number = nextNumber();
      const saved = { ...progress, ...number };
      try {
        if (left !== leftEndings) {
          left = leftEndings;
          // 자리가 모자라 새것을 못 쓰면 옛것도 없어야 한다. 사람 목록(`left`)과 어긋난다.
          sessionStorage.removeItem(leftKey);
          if (leftEndings) write(leftKey, leftEndings);
        }
        if (unsaved.size === 0) {
          if (writeFirst(key, saved)) {
            writeNumber(room, number.no);
            return;
          }
          // 준비하는 동안 두는 앞 게임의 끝이 커서 자리가 모자라면 그것만 빼고 방은 남긴다.
          const light = saved.endings && {
            messages: [],
            seats: saved.endings.seats.map((seat) => ({ ...seat, order: [] })),
          };
          if (light && write(key, { ...saved, endings: light })) {
            writeNumber(room, number.no);
            return;
          }
        }
        // 그래도 못 남기면 앞서 남긴 것도 지운다. 새로고침 뒤 지난 진행으로 되돌아가면 참가자가 이미 본 것과 어긋나 정직한
        // 방장이 부정으로 보인다. 이 방은 이어 가지 못한다. 번호는 올려, 지난 진행이 남은 다른 탭도 이어 가지 않게 한다.
        sessionStorage.removeItem(key);
        writeNumber(room, number.no);
      } catch {
        // 저장소를 쓸 수 없으면 남은 것도 없다.
      }
    },
    saveFair(deal, items) {
      if (hold?.lost) return;
      try {
        if (writeFirst(fairKey(deal), items)) unsaved.delete(deal);
        else unsaved.add(deal);
      } catch {
        unsaved.add(deal);
      }
    },
    clear() {
      if (hold?.lost) return;
      unsaved.clear();
      left = null;
      dropNumber(room);
      try {
        for (const k of fairKeys()) sessionStorage.removeItem(k);
        sessionStorage.removeItem(leftKey);
        sessionStorage.removeItem(key);
      } catch {
        // 저장소를 쓸 수 없으면 지울 것도 없다.
      }
    },
  };
}

/** 이 탭이 연 방(방장 새로고침 뒤 찾는다) */
const HOSTING_KEY = "mighty-hosting";

/** 새로고침 전에 이 탭이 연 그 게임의 방과 남긴 것. 없으면 null */
export function hostedRoom(
  game: string,
): { room: string; restore: HostRestore } | null {
  try {
    const raw = sessionStorage.getItem(HOSTING_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { game: string; room: string };
    if (value.game !== game) return null;
    const restore = sessionHostStore(value.room).load();
    return restore ? { room: value.room, restore } : null;
  } catch {
    return null;
  }
}

export function setHostingRoom(game: string, room: string): void {
  try {
    sessionStorage.setItem(HOSTING_KEY, JSON.stringify({ game, room }));
  } catch {
    // 남기지 못하면 새로고침 뒤 처음 화면으로 간다.
  }
}

/** 방을 끝냈다(일부러 나갔다) */
export function clearHostingRoom(): void {
  try {
    sessionStorage.removeItem(HOSTING_KEY);
  } catch {
    // 위와 같다.
  }
}

/** 시험용: 메모리에 남긴다 */
export function memoryHostStore(): HostStore & {
  data: { saved: HostSaved | null; fair: Map<number, FairItem[]> };
} {
  const data = {
    saved: null as HostSaved | null,
    fair: new Map<number, FairItem[]>(),
  };
  return {
    data,
    load: () =>
      data.saved
        ? {
            saved: JSON.parse(JSON.stringify(data.saved)),
            fair: [...data.fair.entries()]
              .sort(([a], [b]) => a - b)
              .flatMap(([, items]) => JSON.parse(JSON.stringify(items)))
              .map(fairItem),
          }
        : null,
    save: (saved) => {
      data.saved = JSON.parse(JSON.stringify(saved));
    },
    saveFair: (deal, items) => {
      data.fair.set(deal, [...items]);
    },
    clear: () => {
      data.saved = null;
      data.fair.clear();
    },
  };
}
