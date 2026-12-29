import { type GameId, track } from "@/stats/track";
import type { DiagContext } from "./diag";
import type { FoldSeen } from "./fold-tally";
import type { FairSaved, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { type PassNote, passNoteOf, withPassNote } from "./pass-note";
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
  /** 자리를 받을 때 작은 칸을 만들었다(`fairStoreFor`). 칸이 없던 예전 화면이 남긴 자리면 없다 */
  noted?: true;
  /** 자리를 받을 때부터 그 칸에 넘긴 카드도 적는다(`pass-note.ts`). 적지 않던 예전 화면이 남긴 자리면 없다 */
  passNoted?: true;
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

/** 저장소가 꽉 차도 남겨야 하는 것 */
type FairNote = Pick<
  FairSaved,
  | "unsaved"
  | "noteLost"
  | "foundIncident"
  | "foundBefore"
  | "lastTold"
  | "unplayed"
> & {
  pass?: PassNote;
  /** `unsaved`는 앞서 잃은 것이고, 큰 칸은 지금 것까지 모두 남겼다 */
  current?: true;
};

/** `FairNote` 칸의 크기. 늘 이만큼 채운다 */
const NOTE_LENGTH = 1500;
/** 칸에 들어가는 까닭을 모두 더한 길이(한글 한 글자가 여섯 자) */
const NOTE_REASON_LENGTH = 195;

/**
 * 칸에 다 들어가게 까닭을 자른다. 다시 보일 때 먼저 고르는 것(알린 실패, 찾은 문제, 알린 다른 결과)부터 남긴다. 찾은 문제를
 * 그대로 알렸으면 글은 알린 쪽에만 둔다(`fullReasons`가 되살린다)
 */
function fitReasons({ foundIncident, lastTold, ...note }: FairNote): FairNote {
  let left = NOTE_REASON_LENGTH;
  const fit = (reason: string) => {
    const kept = reason.slice(0, left);
    left -= kept.length;
    return kept;
  };
  const told = lastTold?.result;
  const failure = told && !told.ok ? fit(told.reason) : null;
  const same = told && !told.ok && told.reason === foundIncident?.reason;
  const found = foundIncident && (same ? "" : fit(foundIncident.reason));
  const result =
    failure !== null
      ? { ok: false as const, reason: failure }
      : told?.ok && told.unchecked
        ? { ...told, unchecked: fit(told.unchecked) }
        : told;
  return {
    ...note,
    ...(foundIncident && found !== undefined
      ? { foundIncident: { ...foundIncident, reason: found } }
      : {}),
    ...(lastTold && result ? { lastTold: { ...lastTold, result } } : {}),
  };
}

function fullReasons(note: FairNote): FairNote {
  const { foundIncident, lastTold } = note;
  if (foundIncident?.reason !== "" || !lastTold || lastTold.result.ok)
    return note;
  const { reason } = lastTold.result;
  return { ...note, foundIncident: { ...foundIncident, reason } };
}

/**
 * 크기가 늘 같은 글로 적는다. 꽉 찬 저장소도 있던 칸을 같은 크기로 바꾸는 것은 된다. 한글이 섞이면 글자 수가 같아도 크기가
 * 달라지는 브라우저가 있어 ASCII만 쓴다
 */
function noteText(note: FairNote): string {
  return JSON.stringify(fitReasons(note))
    .replace(
      /[^ -~]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
    .padEnd(NOTE_LENGTH);
}

/**
 * 보낸 행동과 멘탈 포커 열쇠를 방별로 탭에 남긴다(새로고침해도 내 행동을 확인하고 내 카드를 다시 연다). 다 남기지 못한 것과
 * 찾은 부정은 자리를 받을 때 만들어 둔 작은 칸에 적는다(`SavedSeat.noted`)
 */
export function fairStoreFor(room: string): {
  load(): FairSaved | null;
  save(saved: FairSaved): void;
  clear(): void;
  /** 새 자리의 작은 칸을 만든다 */
  open(): void;
} {
  const key = `mighty-fair-${room}`;
  const noteKey = `mighty-note-${room}`;
  const read = <T>(from: string): T | null => {
    try {
      return JSON.parse(sessionStorage.getItem(from) ?? "null") as T | null;
    } catch {
      return null;
    }
  };
  const put = (to: string, text: string): boolean => {
    try {
      sessionStorage.setItem(to, text);
      return true;
    } catch {
      return false;
    }
  };
  const remove = (from: string) => {
    try {
      sessionStorage.removeItem(from);
    } catch {
      // 저장소를 쓸 수 없으면 지울 것도 없다.
    }
  };
  const seat = () => read<SavedSeat>(tokenKey(room));
  const noted = () => seat()?.noted === true;
  const passNoted = () => seat()?.passNoted === true;
  /** 남기지 못하면 칸을 지운다. 낡은 칸이 남으면 빠진 것이 없는 것처럼 보인다 */
  const putNote = (note: FairNote): boolean => {
    if (put(noteKey, noteText(note))) return true;
    remove(noteKey);
    return false;
  };
  /** 모두 남겼으면 true */
  const putMoves = (saved: FairSaved): boolean => {
    if (put(key, JSON.stringify(saved))) return true;
    // 암호화방은 이 게임에서 앞서 남긴 것을 둔다. 지우면 열쇠까지 사라져 내 카드를 다시 열지 못한다. 다른 게임의 것이
    // 남으면 작은 칸에 적은 것까지 그 게임의 것으로 읽힌다.
    if (Object.keys(saved.snapshots).length > 0) {
      if (read<FairSaved>(key)?.gameNo !== saved.gameNo) remove(key);
      return false;
    }
    // 일반방은 낡은 목록이 온전한 것처럼 남지 않게, 맨 끝 행동과 남기지 못한 행동의 수만 둔다.
    if (!put(key, JSON.stringify(onlyLastMove(saved)))) remove(key);
    return false;
  };
  return {
    load() {
      const saved = read<FairSaved>(key);
      if (!noted()) return saved;
      const note = read<FairNote>(noteKey) ?? { unsaved: true, noteLost: true };
      if (!saved && Object.keys(note).length === 0) return null;
      const { pass, current, ...rest } = fullReasons(note);
      const { lostUpTo, ...moves } = saved ?? { snapshots: {}, sent: [] };
      const all: FairSaved = {
        ...moves,
        // 그 뒤에 또 남기지 못했으면 어느 판까지인지 모른다
        ...(current && lostUpTo !== undefined ? { lostUpTo } : {}),
        ...rest,
      };
      if (!passNoted()) return all;
      const snapshots = withPassNote(all.snapshots, pass, {
        unsaved: rest.unsaved === true,
        noteLost: rest.noteLost === true,
      });
      return { ...all, snapshots };
    },
    save(saved) {
      if (!noted()) {
        putMoves(saved);
        return;
      }
      const {
        unsaved,
        noteLost,
        foundIncident,
        foundBefore,
        lastTold,
        unplayed,
        ...moves
      } = saved;
      const before = passNoted() ? read<FairNote>(noteKey)?.pass : undefined;
      // 새로고침한 뒤 판을 다시 듣기 전에는 큰 칸에 남은 앞 판만 안다. 작은 칸에 적은 뒤 판을 그것으로 덮지 않는다
      const lastDeal = Math.max(0, ...Object.keys(moves.snapshots).map(Number));
      const pass =
        before && before.deal > lastDeal
          ? before
          : passNoted()
            ? passNoteOf(moves.snapshots)
            : undefined;
      const note = {
        ...(noteLost ? { noteLost } : {}),
        ...(foundIncident ? { foundIncident } : {}),
        ...(foundBefore ? { foundBefore } : {}),
        ...(lastTold ? { lastTold } : {}),
        ...(unplayed ? { unplayed } : {}),
        ...(pass ? { pass } : {}),
      };
      const partly = { ...note, unsaved: true as const };
      // 넘긴 카드가 바뀌었으면 큰 칸을 고치기 전에 먼저 적는다
      if (pass && JSON.stringify(before) !== JSON.stringify(pass))
        putNote(partly);
      const whole = putMoves(moves);
      const kept = putNote(
        !whole ? partly : unsaved ? { ...partly, current: true } : note,
      );
      if (!kept && (foundIncident || foundBefore || lastTold)) putMoves(saved);
    },
    clear() {
      remove(key);
      if (!noted()) {
        remove(noteKey);
        return;
      }
      // 작은 칸을 비웠으면 다음 게임부터는 넘긴 카드도 처음부터 빠짐없이 적는다
      if (putNote({}) && !passNoted())
        put(tokenKey(room), JSON.stringify({ ...seat(), passNoted: true }));
    },
    open() {
      putNote({});
    },
  };
}
