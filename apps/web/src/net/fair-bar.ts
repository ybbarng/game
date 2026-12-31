import type { BusyReason, KeyWait } from "@game/fair-play";
import { UNDONE_DIFFERS } from "@game/fair-play/key-release";
import { create } from "zustand";

import { saidBy } from "./audit-text";
import { useChat } from "./chat";
import { SHOUT_TIME_UNSURE } from "./claim";
import type { LobbyState } from "./protocol";
import { randomId } from "./transport";

/** 끊긴 사람을 오래 기다려 연 끝내기 투표. `voters`는 표를 낼 수 있는 자리(연결된 사람) */
export interface EndVoteState {
  votes: { seat: number; end: boolean }[];
  voters: number[];
}

/** 부정 감지(내 기기가 찾았거나, 판을 진행하는 방장이 알렸다) */
export interface IncidentState {
  seat: number | null;
  reason: string;
  own: boolean;
  /** 판이 정말 멈췄다. 외침 이의처럼 까닭만 알리고 판은 이어지는 것도 있다 */
  halted: boolean;
  /** 부정은 확실하지만 누가 했는지 확인하는 중 */
  pending?: boolean;
}

/** 부정 알림(내 기기가 찾은 것과 다른 사람이 알린 것) */
export interface IncidentNoticeLike {
  reporter: number;
  seat: number | null;
  reason: string;
  own: boolean;
  /** 내가 보는 판이 멈췄다 */
  halted: boolean;
  pending?: boolean;
  /** 앞 게임에서 찾은 것이다 */
  past?: boolean;
}

export interface BusyCoordinator {
  onBusy(listener: (busy: BusyReason | null) => void): () => void;
  /** 덜 온 카드 열쇠를 기다리는 자리를 알린다. 없는 판도 있다 */
  readonly keyWait?: KeyWait;
}

/**
 * 암호화방(멘탈 포커) 판의 화면 상태. 모든 카드 게임(마이티·하트·화투 셋·원카드)이 이 하나를 쓴다.
 * 한 번에 한 판만 열려 있으니 게임마다 따로 둘 까닭이 없다
 */
interface FairBarState {
  /**
   * 부정을 찾았다. `own`이면 내 기기가 찾은 것, 아니면 판을 진행하는 방장이 알린 것. 화면은 `halted`일 때만 멈춘다.
   * `seat`가 null이면 누군지 가릴 수 없다
   */
  incident: IncidentState | null;
  /** 내 기기의 게임 끝 검증이 부정을 찾지는 못했지만 「문제없음」도 아닌 까닭(모든 게임, `auditCaveat`) */
  unchecked: string | null;
  /** 끝난 게임 전에 접은 횟수를 알리는 글(`foldTally`) */
  folds: string | null;
  /**
   * 앞 게임의 끝에서 찾은 문제(모든 게임). 참가자가 띠를 닫거나, 방을 나가거나, 새로고침하면 사라진다. 좁은 화면에서 띠가
   * 판을 가리지 않게 가장 최근의 무효 하나만 둔다. 앞서 무효인 게임은 검증 기록(`audit-history.ts`)에 남는다
   */
  invalidBefore: string | null;
  /**
   * 내 카드를 아직 다 열지 못했다. 판 시작 섞기(`deal`), 다시 섞기(`redeal`),
   * 그 밖에 바닥 카드·증명을 기다리는 중(`wait`)
   */
  shuffling: BusyReason | null;
  /** 섞는 연출을 시작한 시각. 나눠 줄 때 남은 섞기 연출 시간을 정한다 */
  shuffleStartedAt: number | null;
  setShuffling(reason: BusyReason | null): void;
  /** 멘탈 포커 판인가(연결이 끊긴 사람을 컴퓨터가 대신하지 않고 기다린다) */
  fair: boolean;
  /** 방장: 연결이 끊긴 사람을 더 기다리지 않고 게임을 끝낸다 */
  endGame: (() => void) | null;
  /** 끊긴 사람을 오래 기다려 연 끝내기 투표와 내 표 내기 */
  endVote: EndVoteState | null;
  voteEnd: ((end: boolean) => void) | null;
  /** 자리 이름과 연결이 끊긴 사람 자리(대기실 정보) */
  names: string[];
  offline: number[];
  /** 판이 카드 열쇠를 기다리는 자리(오래 오지 않을 때만) */
  lateKeys: number[];
  /** 방장이 예전 화면이라 판을 끝낼 수 없다. 방장이 새로고침하면 이어진다 */
  oldHost: boolean;
  /** 하트: 고른 카드를 탭에 남기지 못한 채 새로고침해, 넘길 카드를 건네지 못한다 */
  passUnkept: boolean;
  /** 다시 이어진 방장의 진행이 전에 본 것과 달라 다른 참가자 기기가 판을 멈췄다 */
  stoppedElsewhere: boolean;
  /** 새 판을 붙일 때: 지난 판의 부정 알림과 섞는 중 표시를 지운다 */
  clearRound(): void;
  /**
   * 참가자: 한 판 더. 앞 게임의 검증 실패(`invalid`)를 새 게임으로 넘긴다. 새 게임을 하지 않은 채 한 판 더가 또 와도 앞서
   * 넘긴 것이 남는다. 돌려주는 함수는 앞 게임으로 되돌린다(새 게임에서 자리를 잃었을 때). 그사이 뜬 알림은 둔다
   */
  startNext(invalid: string | null): () => void;
  /** 혼자 하기·다시 보기·방을 떠날 때: 암호화방 표시를 모두 지운다 */
  reset(): void;
}

export const useFairBar = create<FairBarState>()((set, get) => ({
  incident: null,
  unchecked: null,
  folds: null,
  invalidBefore: null,
  shuffling: null,
  shuffleStartedAt: null,
  setShuffling(reason) {
    const { shuffling, shuffleStartedAt } = get();
    // 판 시작 섞기를 시작할 때 섞는 연출 시작 시각을 적는다(다 나눠 줄 때까지 둔다).
    const starting = reason === "deal" && shuffling !== "deal";
    set({
      shuffling: reason,
      shuffleStartedAt: starting ? Date.now() : shuffleStartedAt,
    });
  },
  fair: false,
  endGame: null,
  endVote: null,
  voteEnd: null,
  names: [],
  offline: [],
  lateKeys: [],
  oldHost: false,
  passUnkept: false,
  stoppedElsewhere: false,
  clearRound: () =>
    set({
      incident: null,
      unchecked: null,
      folds: null,
      shuffling: null,
      shuffleStartedAt: null,
      lateKeys: [],
      oldHost: false,
      passUnkept: false,
      stoppedElsewhere: false,
    }),
  startNext(invalid) {
    const { incident, unchecked, folds, invalidBefore } = get();
    get().clearRound();
    set({ invalidBefore: invalid ?? invalidBefore });
    return () =>
      set({
        incident: get().incident ?? incident,
        unchecked,
        folds,
        // 그사이 참가자가 띠를 닫았으면 다시 띄우지 않는다.
        invalidBefore: get().invalidBefore && invalidBefore,
      });
  },
  reset: () =>
    set({
      incident: null,
      unchecked: null,
      folds: null,
      invalidBefore: null,
      shuffling: null,
      shuffleStartedAt: null,
      fair: false,
      endGame: null,
      endVote: null,
      voteEnd: null,
      names: [],
      offline: [],
      lateKeys: [],
      oldHost: false,
      passUnkept: false,
      stoppedElsewhere: false,
    }),
}));

/**
 * 부정 알림. 채팅에 남기고, 내 기기가 찾은 것이나 판을 진행하는 방장이 알린 것은 화면에 띄운다.
 * 다른 참가자의 알림은 그 사람의 주장으로 채팅에만 남긴다(거짓 알림으로 남의 판을 멈추지 못하게). 다시 이어진 방장의 진행이
 * 달라 그 기기가 멈춘 것은 판이 나아가지 않는 까닭이라 화면에도 알린다. 내 판은 멈추지 않는다
 */
export function reportIncident(n: IncidentNoticeLike, names: string[]): void {
  // 부정을 찾은 것이 아니라 확인하지 못한 것이라 채팅에만 남긴다.
  if (n.own && n.reason === SHOUT_TIME_UNSURE) {
    useChat.getState().receive({
      id: randomId(8),
      seat: -1,
      name: "검증",
      text: n.reason,
    });
    return;
  }
  const who =
    n.seat === null ? "누군지 모름" : (names[n.seat] ?? `${n.seat}번`);
  const from = `${names[n.reporter] ?? `${n.reporter}번`}의 알림`;
  const told = saidBy(n.reason);
  // 정직한 방에서도 생기는 일이라 부정이라고 부르지 않는다.
  const stopped = n.reason === UNDONE_DIFFERS;
  useChat.getState().receive({
    id: randomId(8),
    seat: -1,
    name: stopped ? "검증" : "부정 감지",
    text: stopped
      ? n.own
        ? STOPPED_TEXT
        : `${from} — ${STOPPED_TEXT}`
      : n.pending
        ? `⚠ ${n.own ? `내 기기가 찾음 — ${n.reason}` : `${from} — ${told}`}`
        : n.own
          ? `⚠ 내 기기가 찾음 — ${who}: ${n.reason}`
          : `${from} — ${who}: ${told} (내 기기 확인과 따로 봐요)`,
  });
  // 앞 게임을 멈춘 것은 이 게임과 상관없다.
  if (stopped && n.past) return;
  const { incident: current } = useFairBar.getState();
  if (!n.own && stopped) useFairBar.setState({ stoppedElsewhere: true });
  if (!n.own && n.reporter !== 0) return;
  // 판을 멈춘 까닭이 먼저다. 멈춘 판에서 뒤에 온, 멈추지 않는 알림은 채팅에만 남긴다.
  if (current?.halted && !n.halted) return;
  const stopsNow = n.halted && !current?.halted;
  // 확인하는 중이던 알림은 같은 사람의 확정 알림으로 바꾼다.
  if (n.own || !current || current.pending || stopsNow)
    useFairBar.setState({
      incident: {
        seat: n.seat,
        reason: n.reason,
        own: n.own,
        halted: n.halted,
        ...(n.pending ? { pending: true } : {}),
      },
    });
}

/** 알림 아래 줄: 누가 확인했는지와 판을 멈췄는지 */
export function foundBy({ own, halted }: IncidentState): string {
  if (own)
    return halted
      ? "내 기기가 직접 확인한 거예요. 이 판을 멈췄어요."
      : "내 기기가 직접 확인한 거예요.";
  return halted
    ? "판을 진행하는 방장 기기가 찾아 판을 멈췄어요(내 기기는 따로 확인하지 못했어요)."
    : "판을 진행하는 방장 기기가 찾았어요(내 기기는 따로 확인하지 못했어요).";
}

/** 멘탈 포커 판: 섞는 중 표시와 끊긴 사람 처리를 화면 상태에 잇는다. 일반방이면 표시를 끈다 */
export function bindFair(
  coordinator: BusyCoordinator | undefined,
  endGame: (() => void) | null,
  voteEnd: (end: boolean) => void,
): void {
  if (!coordinator) {
    useFairBar.setState({
      fair: false,
      endGame: null,
      voteEnd: null,
      shuffling: null,
    });
    return;
  }
  useFairBar.setState({ fair: true, endGame, voteEnd });
  coordinator.onBusy((busy) => useFairBar.getState().setShuffling(busy));
  stopLateKeys();
  stopLateKeys =
    coordinator.keyWait?.onChange((lateKeys, oldHost, passUnkept) =>
      useFairBar.setState({ lateKeys, oldHost, passUnkept }),
    ) ?? (() => {});
}

/** 앞 게임의 열쇠 기다림을 그만 듣는다 */
let stopLateKeys: () => void = () => {};

/** 게임 도중: 방장이 예전 화면이라 판을 끝낼 수 없다 */
export const OLD_HOST_WAIT =
  "방장 화면이 새로고침하지 않은 예전 화면이에요. 방장이 새로고침하면 이어져요.";

/** 하트: 고른 카드를 탭에 남기지 못한 채 새로고침해, 넘길 카드를 건네지 못한다 */
export const PASS_UNKEPT = "이 탭에 저장하지 못해서 카드를 넘길 수 없어요.";

/** 「지호님 기기가 카드를 열어 주기를 기다리고 있어요.」 끊긴 사람은 따로 알리므로 뺀다. 기다리는 사람이 없으면 null */
export function lateKeysText(
  lateKeys: readonly number[],
  offline: readonly number[],
  nameOf: (seat: number) => string,
): string | null {
  const names = lateKeys
    .filter((seat) => !offline.includes(seat))
    .map((seat) => `${nameOf(seat)}님`);
  return names.length > 0
    ? `${names.join(", ")} 기기가 카드를 열어 주기를 기다리고 있어요.`
    : null;
}

/** `UNDONE_DIFFERS`로 멈췄다는 글. 멈춘 사람 탓으로 읽히지 않게 화면에는 이름 없이 이것만 쓴다 */
export const STOPPED_TEXT =
  "방장과 다시 이어진 뒤의 진행이 그 앞에서 본 것과 달라, 판을 멈췄어요.";

/** 이 기기가 판을 멈췄고, 게임을 그만두는 것 말고는 할 수 있는 것이 없다 */
export const mustQuit = (incident: IncidentState): boolean =>
  incident.own && incident.reason === UNDONE_DIFFERS;

/** 대기실 정보에서 끝내기 투표(열려 있을 때). 표를 낼 수 있는 사람은 연결된 사람 자리다 */
export function endVoteOf(lobby: LobbyState): EndVoteState | null {
  if (!lobby.endVote) return null;
  return {
    votes: lobby.endVote.votes,
    voters: lobby.seats
      .filter((s) => s.kind !== "bot" && s.connected)
      .map((s) => s.seat),
  };
}

/** 판마다 진짜 카드로 다시 계산해 문제가 없었다고 채팅에 남긴다 */
export function announceRoundVerified(): void {
  useChat.getState().receive({
    id: randomId(8),
    seat: -1,
    name: "검증",
    text: "이번 판을 진짜 카드로 다시 계산했어요 — 문제없음\u00a0✓",
  });
}
