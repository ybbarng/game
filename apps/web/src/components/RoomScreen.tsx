"use client";

import type { Clock } from "@game/fair-play/clock";
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { ChatBox } from "@/components/ChatBox";
import { ConnectingNotice } from "@/components/ConnectingNotice";
import { FairLine, RoomKindPicker } from "@/components/FairLine";
import { HOST_AWAY_TEXT } from "@/components/fair-texts";
import { InviteLink } from "@/components/InviteLink";
import { KeepJosa } from "@/components/KeepJosa";
import { KickButton } from "@/components/KickButton";
import { LiveBox } from "@/components/LiveBox";
import { useLobbyChange } from "@/components/lobby-change";
import {
  NameForm,
  NameInput,
  RoomBackLink,
  RoomError,
  RoomFootnote,
  usePlayerNameField,
} from "@/components/online-room";
import { ActionButton } from "@/components/panels/common";
import { FRIEND_NEEDED } from "@/components/RematchFriends";
import { SEAT_AGAIN } from "@/components/RoundEndButtons";
import { watchLateChange } from "@/components/rules/late-change";
import { RuleDiffList } from "@/components/rules/RuleDiffList";
import { ruleChange } from "@/components/rules/rule-change";
import {
  type RuleList,
  type RuleTexts,
  ruleListOf,
} from "@/components/rules/rule-list";
import { SAFE_P4 } from "@/components/safe-area";
import { workerBotOption } from "@/game/bot-runner";
import type { MatchHost, Snapshot } from "@/game/host";
import type { GameKit, KitBot } from "@/game/kit";
import { leaveQuietly } from "@/game/screen-history";
import { useSettings } from "@/game/settings";
import { cn } from "@/lib/cn";
import { recordAudit, takeBackHostLeft } from "@/net/audit-history";
import {
  type AuditOutcome,
  auditCaveat,
  auditChatText,
  auditNotice,
  failedText,
  HOST_LEFT_TEXTS,
  type HostLeft,
  isHostLeftFailure,
  KICKED,
} from "@/net/audit-text";
import { useChat } from "@/net/chat";
import type { ClaimHub } from "@/net/claim-hub";
import {
  announceRoundVerified,
  bindFair,
  endVoteOf,
  reportIncident,
  useFairBar,
} from "@/net/fair-bar";
import { withFairTable } from "@/net/fair-table";
import { FoldedStart, foldedText, waitingText } from "@/net/folded-start";
import {
  type AuditAbout,
  type AuditPlace,
  type AuditResult,
  GuestRoom,
  OTHER_GAME_ROOM,
} from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";
import {
  type HostRestore,
  isLatestHere,
  sessionHostStore,
  setHostingRoom,
} from "@/net/host-store";
import { useLateNotice } from "@/net/late-notice";
import {
  noteRefusedAudit,
  settleOwnAudit,
  takeBackOwnAudit,
} from "@/net/own-audit";
import { hostIsOutdated, type LobbyState } from "@/net/protocol";
import { roomGameKey, useRematch } from "@/net/rematch-store";
import { holdRoom, type RoomHold } from "@/net/room-hold";
import { endRoomSession } from "@/net/room-session";
import { holdSeat, SEAT_IN_OTHER_TAB, type SeatHold } from "@/net/seat-hold";
import {
  hostFingerprintFromUrl,
  inviteUrl,
  openTransport,
  testVoteDelayMs,
} from "@/net/session";
import { randomId } from "@/net/transport";
import {
  type ArchiveSource,
  type ArchiveTarget,
  saveGuestArchive,
} from "@/review/recorder";
import { checkedStats } from "@/stats/checked";
import { otherPeople, sessionPeople } from "@/stats/people";
import type { StatsTarget } from "@/stats/recorder";

type Phase = "name" | "connecting" | "lobby" | "full" | "kicked" | "error";

/** 빈자리·끊긴 자리를 맡는 컴퓨터의 기본 단계(중수) */
const DEFAULT_BOT_LEVEL = 1;

const EMPTY_LOBBY: LobbyState = { seats: [], ruleCode: "", started: true };

/**
 * 「시작하기」는 규칙 목록이 길어도 늘 보이게 창 아래에 붙는다. 낮은 창(휴대폰 가로, 키보드가 올라온 때)에서는 QR·채팅을
 * 가려서 붙이지 않는다
 */
const STUCK_START =
  "bottom-[max(0.75rem,env(safe-area-inset-bottom))] [@media(min-height:500px)]:sticky [@media(min-height:500px)]:z-10";

/**
 * 붙은 「시작하기」 아래 틈으로 뒤 글이 비치지 않게 상자 바탕색(`theme.panel`)으로 가린다. 따로 창 맨 아래에 붙고,
 * 단추가 제자리에 있을 때는 음수 여백으로 단추 뒤에 숨어 자리도 차지하지 않는다(상자의 `gap-4`까지 되돌린다)
 */
const UNDER_START = [
  "pointer-events-none bottom-0 z-[9] hidden shrink-0",
  "[@media(min-height:500px)]:sticky [@media(min-height:500px)]:block",
  "h-[calc(max(0.75rem,env(safe-area-inset-bottom))+0.5rem)]",
  "-mt-[calc(max(0.75rem,env(safe-area-inset-bottom))+2rem)] mb-2",
].join(" ");

/** Tab으로 옮겨 간 것이 붙은 「시작하기」 뒤에 숨지 않게, 굴려 보일 때 단추 높이만큼 여유를 둔다 */
const CLEAR_OF_START =
  "[@media(min-height:500px)]:[&_:is(a,button,input)]:scroll-mb-24";

/** 방 화면이 게임 저장소에서 쓰는 부분(모든 게임 저장소가 갖췄다) */
export interface RoomStore {
  reconnecting: boolean;
  hostLeft: HostLeft | false;
  /** 내 기기의 판 끝 검증이 실패했으면 그 사유(이 게임은 무효) */
  invalid: string | null;
  offlineSeats: number[];
  notice: string | null;
  setSeatNames(seatNames: string[]): void;
}

/** zustand 저장소 훅에서 이 화면이 쓰는 부분 */
export interface StoreHook<T> {
  <U>(selector: (state: T) => U): U;
  getState(): T;
  setState(partial: Partial<T>): void;
}

/** 방장이 연 대국(`LocalMatch`)이나 참가자가 받은 대국(`RemoteMatch`) */
export type RoomMatch<View, ActionT, Event> = MatchHost<
  View,
  ActionT,
  Event
> & {
  drain(): Snapshot<View, Event>[];
};

/** 대국을 게임 저장소에 붙일 때 넘기는 것 */
export interface RoomAttach<View> {
  seatNames: string[];
  /** 내 기록(같은 방은 같은 대국이라 새로고침해도 같은 판을 두 번 남기지 않는다) */
  stats: StatsTarget;
  /** 방장: 복기용 기록은 방이 내준다(참가자는 판 끝 검증 뒤 방에서 받아 남긴다) */
  archive?: ArchiveTarget;
  /** 방장을 거치지 않고 모두에게 가는 청구(원카드 「원카드!」) */
  claims: ClaimHub<View> | null;
}

/** 이 화면이 그리는 방 단계에서 게임마다 넣는 조각 */
export interface RoomLobbyProps<Rules> {
  lobby: LobbyState;
  isHost: boolean;
  rules: Rules;
}

/**
 * 게임마다 다른 것. 나머지(이름·대기실·초대·채팅·검증·재연결·기록·암호화방)는 `RoomScreen`이 같이 맡는다.
 * 판 게임은 `boardRoom`(board-room.ts)으로 만든다
 */
export interface RoomGame<
  Rules,
  State,
  View extends { decision: unknown },
  ActionT,
  Event,
  Extra,
> extends RuleTexts<Rules> {
  kit: GameKit<Rules, State, View, ActionT, Event, Extra>;
  /** 화면에 보이는 게임 이름. 예: "오목" */
  name: string;
  /** 제목. 없으면 「○○ 방 만들기」·「초대받은 ○○ 방에 들어가기」 */
  title?: { host: string; guest: string };
  /** 초대 링크를 보낼 때 제목. 예: "오목 한 판 하자" */
  shareTitle: string;
  /** 지금 들어가 있는 방. 화면이 바뀌어도(대기실 → 대국) 연결은 이어진다 */
  session: {
    host: HostRoom<Rules, State, View, ActionT, Event, Extra> | null;
    guest: GuestRoom<Rules, State, View, ActionT, Event, Extra> | null;
  };
  useStore: StoreHook<RoomStore>;
  /** 대국을 게임 저장소에 붙인다 */
  attach(match: RoomMatch<View, ActionT, Event>, ctx: RoomAttach<View>): void;
  /** 단계별 컴퓨터 */
  botFor(level: number): KitBot<View, ActionT>;
  /** 빈자리·끊긴 자리를 맡는 컴퓨터 단계. 없으면 중수 */
  botLevel?(): number;
  /** 컴퓨터 수를 웹 워커에서 센다(`workerBotOption`). 기본은 켬 */
  workerBot?: boolean;
  /** 컴퓨터 수 사이에 차례를 넘기는 방법. 없으면 바로 */
  pace?(next: () => void): void;
  /** 끊긴 사람 대신 컴퓨터가 두기까지 기다리는 시간. 없으면 방 기본값 */
  standInMs?: number;
  /** 온라인 방에서 쓰는 규칙(혼자 하기 규칙과 다르면) */
  hostRules?(rules: Rules): Rules;
  /** 방장이 저장해 둔 내 규칙이면 그 이름 */
  ruleName?(rules: Rules): string | undefined;
  /** 규칙 요약 아래 설명 문장(있으면) */
  rulesNote?(rules: Rules): string;
  /** 친구가 한 명이라도 들어와야 시작할 수 있다 */
  needsFriend?: boolean;
  /** 대기실에서 컴퓨터가 앉은 자리 옆 글 */
  botSeatLabel: string;
  /** 방장이 내보냈을 때 글. 없으면 `KICKED` */
  kickedText?: string;
  /** 맨 아래 연결 안내 글 */
  footnote: string;
  /** 이름 칸 안내 */
  namePlaceholder?: string;
  /** 바탕. `panel`은 대기실 상자 가운데쯤의 색(바탕에 검정 40%)으로, 붙은 「시작하기」 아래 틈을 가린다(`bg-…`) */
  theme: { background: string; panel: string; dataGame?: string };
  /** 제목 위 그림(있으면) */
  header?: ReactNode;
  /**
   * 멘탈 포커(암호화방)를 쓰는 카드 게임. 방 종류 고르기, 대기실 암호화방 줄, 「이 방은 어떻게 지켜지나요?」,
   * 섞는 중·부정 알림·끝내기 투표(`useFairBar`)를 잇는다
   */
  fair?: boolean;
  /** 판 끝 검증 알림 제목과 통과 글. 없으면 「기록 확인」·「진행에 문제가 없어요.」 */
  auditNotice?: { title: string; ok: string };
  /** 참가자: 판 끝 검증 결과를 저장소에도 남긴다(있으면) */
  onAudit?(result: AuditResult): void;
  /** 참가자 복기 기록에 적을 판 번호. 없으면 `view.roundNumber` */
  roundOf?(view: View): number;
  /** 대기실에 규칙 문자열을 보인다 */
  showRuleCode?: boolean;
  /** 대기실 맨 위 규칙 줄(있으면, 예: 마이티 규칙 고르기) */
  LobbyRules?: ComponentType<RoomLobbyProps<Rules>>;
  /** 이름 단계 맨 아래(있으면, 예: 마이티 지난 게임 공정성 검증 기록) */
  NameExtra?: ComponentType;
}

function seatNamesOf(lobby: LobbyState): string[] {
  return lobby.seats.map((s) => s.name);
}

function offlineSeatsOf(lobby: LobbyState): number[] {
  return lobby.seats
    .filter((s) => s.kind === "guest" && !s.connected)
    .map((s) => s.seat);
}

function roundNumberOf(view: unknown): number {
  const round = (view as { roundNumber?: unknown }).roundNumber;
  return typeof round === "number" ? round : 0;
}

/**
 * 대기실에서 모두가 보는 이 방의 규칙. 방장이 보낸 이름이 아니라 규칙 문자열을 읽은 값으로 그린다.
 * 방장이 규칙을 바꾸면 대기실 소식(`lobby`)이 와서 함께 바뀐다. `tellChanges`(참가자)면 바뀐 줄을 잠깐 밝히고
 * 화면 낭독기에도 알린다
 */
export function LobbyRuleList<Rules>({
  game,
  lobby,
  tellChanges = false,
  clock,
}: {
  game: RuleTexts<Rules> & {
    kit: {
      decodeRules(
        code: string,
      ): { ok: true; rules: Rules } | { ok: false; reason: string };
    };
  };
  lobby: Pick<LobbyState, "ruleCode" | "ruleName">;
  tellChanges?: boolean;
  /** 시험이 넣는 시계 */
  clock?: Clock;
}) {
  const decoded = game.kit.decodeRules(lobby.ruleCode);
  if (!decoded.ok) return null;
  const list = ruleListOf(game, decoded.rules, lobby.ruleName);
  return tellChanges ? (
    <ToldRuleList list={list} clock={clock} />
  ) : (
    <RuleDiffList {...list} />
  );
}

function ToldRuleList({
  list,
  clock,
}: {
  list: RuleList;
  clock: Clock | undefined;
}) {
  const { shown, spoken } = useLobbyChange(list, ruleChange, clock);
  return (
    <>
      <RuleDiffList {...list} change={shown} />
      <p role="status" className="sr-only">
        {spoken}
      </p>
    </>
  );
}

/** 친구와 하기: 방장은 방을 만들어 초대 링크를 보내고, 친구는 링크로 들어온다. 빈자리는 컴퓨터가 앉는다 */
export function RoomScreen<
  Rules,
  State,
  View extends { decision: unknown },
  ActionT,
  Event,
  Extra,
>({
  game,
  rules: chosen,
  roomFromUrl,
  resume,
  onBack,
  onPlaying,
}: {
  game: RoomGame<Rules, State, View, ActionT, Event, Extra>;
  /** 옵션 화면에서 고른 규칙 */
  rules: Rules;
  /** 초대 링크로 들어왔으면 방 코드 */
  roomFromUrl: string | null;
  /** 방장이 새로고침했으면 이 탭이 연 방과 남긴 것 */
  resume?: { room: string; restore: HostRestore };
  onBack: () => void;
  onPlaying: () => void;
}) {
  const { kit, session, useStore, LobbyRules, NameExtra } = game;
  const gameId = kit.id;
  /** 방을 만들 때 보이는 규칙과 실제로 여는 방의 규칙. 두 곳이 이것 하나를 쓴다 */
  const rules = game.hostRules ? game.hostRules(chosen) : chosen;
  const setPlayerName = useSettings((s) => s.setPlayerName);
  const reconnecting = useStore((s) => s.reconnecting);
  const hostLeft = useStore((s) => s.hostLeft);
  const invalid = useStore((s) => s.invalid);
  const unchecked = useFairBar((s) => s.unchecked);
  const [name, setName] = usePlayerNameField();
  const [phase, setPhase] = useState<Phase>("name");
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [roomCode] = useState(
    () => roomFromUrl ?? resume?.room ?? randomId(16),
  );
  /** 이 방 `gameNo`번째 게임의 내 기록 대상(한 판 더로 시작한 게임은 따로 남는다) */
  const statsFor = (gameNo: number) => ({
    game: gameId,
    mode: "online" as const,
    key: `online:${roomGameKey(roomCode, gameNo)}`,
    /** 같이 앉은 사람(나와 컴퓨터 빼고). 이 기기 내 기록에만 남는다 */
    people: sessionPeople(session),
  });
  /** 방장: 복기용 기록은 방이 내준다(암호화방이면 판별 실제 패까지) */
  const hostArchive = (
    host: HostRoom<Rules, State, View, ActionT, Event, Extra>,
  ): ArchiveTarget => ({
    ...statsFor(host.gameNo),
    seat: 0,
    seatNames: seatNamesOf(host.lobby()),
    source: () => host.archiveSource(),
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seatAgain = useRematch((s) => s.again);
  /** 이 탭에 남긴 자리를 다른 탭이 쓰고 있어, 아직 앉지 못한 새 손님이다 */
  const [seatTaken, setSeatTaken] = useState(false);
  /** 방장 공개 열쇠 지문. 초대 링크에 넣는다 */
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const isHost = roomFromUrl === null;
  const started = useRef(false);
  /** 화면에 붙인 대국이 이 방의 몇 번째 게임인지. 아직 붙이지 않았으면 null */
  const shownGame = useRef<number | null>(null);

  /** 이 화면을 떠났다. 들어가는 중이었으면 방을 열지 않는다 */
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  // 방장이 새로고침했으면 이름을 다시 묻지 않고 그 방을 다시 연다.
  const resumed = useRef(false);
  useEffect(() => {
    if (!resume || resumed.current) return;
    resumed.current = true;
    void enter();
  });

  /**
   * 판 끝 검증 결과를 채팅에 남긴다. 게임을 무효로 표시하는 것은 **내 기기의 검증**뿐이다.
   * 다른 사람의 실패 알림은 그 사람의 주장으로만 보여 준다. 판 끝 기록은 모두 같은 것을 받으므로,
   * 남이 거짓으로 "실패"라고 알려 게임을 무효로 만드는 것을 막는다(모의 침투 B3). 내 검증인지는 `own`으로만 가린다
   * (이름 「나」로 가리면 이름을 「나」로 지은 참가자의 주장이 내 검증이 된다). `source`는 내 검증이 다시 계산한 기록이다
   */
  const onAuditReport = (
    who: string,
    own: boolean,
    result: AuditOutcome,
    source: ArchiveSource | null = null,
    { gameNo, refused }: AuditAbout = { gameNo: 1, refused: false },
    place: AuditPlace | null = null,
  ) => {
    useChat.getState().receive({
      id: randomId(8),
      seat: -1,
      name: "검증",
      text: auditChatText(who, own, result),
    });
    if (own) {
      const failure = result.ok
        ? null
        : `${who}: ${result.reason ?? "알 수 없는 문제"}`;
      if (failure) useStore.setState({ invalid: failure });
      else useFairBar.setState({ unchecked: auditCaveat(result) });
      useFairBar.setState({ folds: result.folds ?? null });
      // 어느 게임인지 모르면 화면에만 보인다. 다른 게임의 기록에 적지 않는다
      if (gameNo === null) return;
      const target = statsFor(gameNo);
      // 방장이 나간 것으로 봤던 결과는 이번 결과로 바꾼다(그 뒤 새로고침해 돌아왔어도 남은 표시를 지운다). 끝 기록을 보지
      // 못하고 알린 결과로는 바꾸지 않는다.
      if (!refused) takeBackHostLeft(roomGameKey(roomCode, gameNo));
      recordAudit(roomGameKey(roomCode, gameNo), failure, result, refused);
      if (refused) {
        void noteRefusedAudit(target.key, failure, result.unchecked);
        return;
      }
      // 기다리던 내 기록을 확정하거나(통과, 다시 계산한 값으로) 버린다(실패, 복기에는 무효 표시).
      // 자리와 함께 앉은 사람은 확인을 시작한 때의 것이다. 그사이 방을 나갔을 수 있다
      const checked =
        source && place && place.seat !== null
          ? checkedStats(kit, source, place.seat, {
              ...target,
              people: () => otherPeople(place.lobby, place.seat),
            })
          : null;
      void settleOwnAudit(
        target.key,
        failure,
        result.unchecked,
        checked ?? undefined,
      );
    }
  };

  /** 나간 것으로 봤던 방장이 돌아왔다: 그 까닭으로 단 무효 표시를 띠·검증 기록·복기에서 거둔다. 다른 까닭의 실패는 남는다 */
  const takeBackHostLeftAudit = (gameNo: number) => {
    if (isHostLeftFailure(useStore.getState().invalid)) {
      useStore.setState({ invalid: null });
      // 결과와 함께 보인 것이라 게임이 끝나면 다시 알린다
      useFairBar.setState({ folds: null });
    }
    takeBackHostLeft(roomGameKey(roomCode, gameNo));
    void takeBackOwnAudit(statsFor(gameNo).key);
  };

  /** 방장: 시작을 알렸는데 답한 친구가 없으면 할 수 있는 일을 알리는 글 */
  const silenceText = (host: typeof session.host): string | null => {
    const silent = host?.silentFriends;
    return silent ? waitingText(silent, game.needsFriend === true) : null;
  };

  /** 방장: 결과 화면의 「한 판 더」를 막을지와, 시작하지 못한 까닭·내보낼 수 있는 친구 */
  const syncRematch = (
    host: NonNullable<typeof session.host>,
    l: LobbyState,
  ) => {
    const friends = l.seats.filter((s) => s.kind === "guest");
    const why = host.waitingOn;
    // 막 끝난 게임은 이어진 친구가 없어도 누를 수 있게 둔다. 누르면 멈추고, 그때부터 친구를 내보내거나 새로 들일 수 있다
    const blocked =
      game.needsFriend === true &&
      !friends.some((s) => s.connected) &&
      (friends.length === 0 || why === "stopped");
    const folded = host.foldedNotice;
    useRematch.setState({
      blocked,
      waiting: why && {
        why,
        text: folded ? foldedText(folded) : silenceText(host),
        friends,
        waitsFor: () => host.dealingWaitsFor,
      },
    });
  };

  const syncLobby = (l: LobbyState) => {
    setLobby(l);
    if (session.host) syncRematch(session.host, l);
    // 다음 게임을 준비하며 자리가 바뀌어도, 결과 화면의 이름은 그 게임을 한 사람 그대로 둔다
    if (shownGame.current === null || shownGame.current === (l.gameNo ?? 1))
      useStore.getState().setSeatNames(seatNamesOf(l));
    useStore.setState({ offlineSeats: offlineSeatsOf(l) });
    if (game.fair)
      useFairBar.setState({
        endVote: endVoteOf(l),
        names: seatNamesOf(l),
        offline: offlineSeatsOf(l),
      });
  };

  /** 방장: 대국을 저장소에 붙이고, 암호화방이면 섞는 중·부정 알림·끝내기를 화면에 잇는다 */
  const attachHost = (
    host: HostRoom<Rules, State, View, ActionT, Event, Extra>,
    match: RoomMatch<View, ActionT, Event>,
  ) => {
    // 앞 게임이나 나누다 멈춘 게임의 부정 알림·섞는 중 표시는 새 게임에 남기지 않는다. 들은 문제는 채팅에 남는다.
    useFairBar.getState().clearRound();
    useRematch.setState({ waiting: null });
    shownGame.current = host.gameNo;
    game.attach(match, {
      seatNames: seatNamesOf(host.lobby()),
      stats: statsFor(host.gameNo),
      archive: hostArchive(host),
      claims: host.claims,
    });
    if (game.fair)
      bindFair(
        host.fair?.coordinator,
        () => host.abandon(),
        (end) => host.vote(end),
      );
  };

  /** 방장: 판 끝 「한 판 더」. 같은 방·같은 규칙으로 새 게임을 시작해 대국 화면에 붙인다 */
  const rematch = async (
    host: HostRoom<Rules, State, View, ActionT, Event, Extra>,
  ) => {
    if (useRematch.getState().busy) return;
    useRematch.setState({ busy: true });
    try {
      const match = await host.rematch();
      if (match && session.host === host) {
        useStore.setState({ invalid: null, notice: null });
        attachHost(host, match);
      }
    } catch (e) {
      // 친구가 빠져 시작하지 못한 까닭은 결과 화면의 단추 아래(`RematchFriends`)에 보인다
      if (session.host === host && !(e instanceof FoldedStart))
        useStore.setState({
          notice: e instanceof Error ? e.message : String(e),
        });
    } finally {
      if (session.host === host) useRematch.setState({ busy: false });
    }
  };

  const enter = async () => {
    const trimmed = name.trim() || (isHost ? "방장" : "손님");
    setPlayerName(trimmed);
    setPhase("connecting");
    shownGame.current = null;
    // 앞서 있던 방이나 앞 연결의 결과가 남아 있을 수 있다. 이 방의 결과는 들어가며 다시 알린다
    useStore.setState({ invalid: null });
    const pressedAt = performance.now();
    let hold: RoomHold | null = null;
    let seat: SeatHold | null = null;
    const hostKey = isHost ? undefined : hostFingerprintFromUrl();
    try {
      // 카드 게임의 멘탈 포커 판은 따로 불러온다. 연결을 열기 전에 불러 두어, 연결과 방 만들기 사이에
      // 기다림이 끼지 않게 한다(방은 판을 바로 꺼내 쓴다).
      const roomKit = await withFairTable(kit);
      if (isHost) {
        hold = await holdRoom(roomCode);
        if (left.current) return hold?.release();
        // 다른 탭이 연 방이거나, 기다리는 사이 다른 탭에서 더 나아간 방이다. 이 탭에서는 열지 않는다.
        if (!hold || (resume && !isLatestHere(roomCode))) {
          hold?.release();
          leaveQuietly(onBack);
          return;
        }
      } else {
        seat = await holdSeat(roomCode, hostKey);
        hold = seat.hold;
        if (left.current) return hold.release();
        setSeatTaken(seat.inOtherTab);
      }
      const transport = await openTransport(
        roomCode,
        { role: isHost ? "host" : "guest", game: gameId },
        { mentalPoker: roomKit.fairTable !== undefined, pressedAt },
      );
      if (left.current) {
        transport.leave();
        return hold?.release();
      }
      seat?.releaseWith(transport);
      hold?.leaveWhenLost(transport);
      // 뒤로 가기로 되살아난 페이지는 `room-hold`가 새로고침한다.
      if (hold?.lost) return;
      if (!seat) {
        // 새로고침한 방은 다른 탭에서 단계를 바꿨어도 그 방의 단계로 이어 둔다(참가자가 컴퓨터 수를 다시 계산한다).
        const level =
          resume?.restore.saved.botLevel ??
          game.botLevel?.() ??
          DEFAULT_BOT_LEVEL;
        const ruleName = game.ruleName?.(rules);
        const host = new HostRoom<Rules, State, View, ActionT, Event, Extra>({
          kit: roomKit,
          transport,
          hostName: resume?.restore.saved.hostName ?? trimmed,
          rules,
          ...(ruleName ? { ruleName } : {}),
          store: sessionHostStore(roomCode, hold ?? undefined),
          onClosed: () => hold?.release(),
          ...(resume ? { restore: resume.restore } : {}),
          bot: game.botFor(level),
          botLevel: level,
          ...(game.workerBot === false
            ? {}
            : workerBotOption({ game: gameId, level })),
          botNames: useSettings.getState().botNames,
          ...(game.standInMs !== undefined
            ? { standInDelayMs: game.standInMs }
            : {}),
          pace: game.pace ?? ((next) => setTimeout(next, 0)),
          ...(game.fair ? testVoteDelayMs() : {}),
          ...(game.fair && useSettings.getState().fairPlay
            ? { fair: { group: "r255" as const } }
            : {}),
        });
        session.host = host;
        const fingerprint = await host.fingerprint();
        // 그사이 방을 나갔다.
        if (session.host !== host) return;
        setFingerprint(fingerprint);
        useChat.getState().reset();
        useChat.setState({ send: (text) => host.chat(text) });
        host.onChat((m) => useChat.getState().receive(m));
        host.onReport((r) => onAuditReport(r.name, false, r));
        if (game.fair)
          host.onIncident((n) => reportIncident(n, seatNamesOf(host.lobby())));
        host.onOwnError((e) => useStore.setState({ notice: e }));
        useRematch.setState({
          role: "host",
          busy: false,
          start: () => void rematch(host),
          kick: (seat) => host.kick(seat),
        });
        host.onLobby(syncLobby);
        setHostingRoom(gameId, roomCode);
        setPhase("lobby");
        // 새로고침 전에 게임 중이었으면 바로 게임 화면으로 간다. 참가자들은 토큰으로 다시 들어온다.
        if (host.match) {
          started.current = true;
          attachHost(host, host.match);
          onPlaying();
        }
      } else {
        const { saved, save, fairStore } = seat;
        const guest = new GuestRoom<Rules, State, View, ActionT, Event, Extra>({
          kit: roomKit,
          transport,
          name: trimmed,
          token: saved?.token ?? null,
          ...(saved ? { secret: saved.secret } : {}),
          ...(saved?.startFacts !== undefined
            ? { startFacts: saved.startFacts }
            : {}),
          ...(saved?.folds ? { folds: saved.folds } : {}),
          ...(hostKey ? { hostFingerprint: hostKey } : {}),
          fairStore,
        });
        session.guest = guest;
        useChat.getState().reset();
        useChat.setState({ send: (text) => guest.chat(text) });
        guest.on("chat", (m) => useChat.getState().receive(m));
        guest.on("seat", (_seat, token) => {
          setSeatTaken(false);
          save({
            token,
            secret: guest.secret,
            startFacts: guest.keptStart,
            folds: guest.folds,
            host: hostKey,
          });
        });
        const lateChange = watchLateChange(guest, (l) => {
          const decoded = game.kit.decodeRules(l.ruleCode);
          return decoded.ok
            ? ruleListOf(game, decoded.rules, l.ruleName)
            : null;
        });
        // 새 게임을 준비하며 지운 앞 게임의 검증 결과와 부정 알림
        let cleared: (() => void) | null = null;
        const clearLast = () => {
          const { invalid, notice } = useStore.getState();
          const back = useFairBar.getState().startNext(invalid);
          cleared = () => {
            // 새 게임의 확인 결과가 이미 나왔으면 덮지 않는다
            const { unchecked } = useFairBar.getState();
            if (useStore.getState().invalid || unchecked) return;
            useStore.setState({ invalid, notice });
            back();
          };
          useStore.setState({ invalid: null, notice: null });
        };
        /** 자리를 잃었고 아직 다시 앉지 않았다 */
        let seatLost = false;
        guest.on("lobby", (l) => {
          // 이 기기가 읽지 못하는 규칙(아직 열지 않은 하늘 등)이면 방에 들어가지 않는다.
          const decoded = kit.decodeRules(l.ruleCode);
          if (!decoded.ok) {
            guest.leave();
            session.guest = null;
            setError(`이 방의 규칙을 열 수 없어요: ${decoded.reason}`);
            setPhase("error");
            return;
          }
          syncLobby(l);
          setPhase("lobby");
          // 자리를 잃었다가 다음 게임에 다시 앉았다
          if (seatLost || useRematch.getState().role === "left") {
            seatLost = false;
            useRematch.setState({ role: "guest" });
            if (guest.match === null && !cleared) clearLast();
          }
        });
        /** 자리가 없어졌다. 게임을 한 사람이면 앞 게임 화면에 까닭을 알리고, 지운 결과를 되살린다 */
        const loseSeat = (role: "left" | "kicked") => {
          seatLost = true;
          // 60초 넘게 끊겨 방장이 나간 것으로 봤다가 돌아왔을 수도 있다
          useStore.setState({ reconnecting: false, hostLeft: false });
          if (guest.match === null && cleared === null) return;
          useRematch.setState({ role });
          cleared?.();
          cleared = null;
        };
        guest.on("full", (again) => {
          setPhase("full");
          useRematch.setState({ again });
          loseSeat("left");
        });
        guest.on("kicked", () => {
          setPhase("kicked");
          loseSeat("kicked");
        });
        useRematch.setState({ role: "guest", busy: false, start: null });
        guest.on("hostLeft", (why) => {
          useStore.setState({ hostLeft: why, reconnecting: false });
          // 방장이 나갔으니 한 판 더를 기다리지 않는다.
          useRematch.setState({ role: null, again: false });
        });
        // 한 판 더: 앞 게임 검증을 마치고 새 게임을 기다린다. 다음 첫 화면을 새 대국으로 붙인다.
        guest.on("rematch", (_gameNo, problem, folded) => {
          if (folded && !problem) {
            // 새 화면을 받은 적이 없다. 대기실이면 대기실이, 앞 게임 화면이면 알림이 말한다.
            if (cleared) useStore.setState({ notice: foldedText(folded) });
            // 접은 게임의 부정 알림은 새 게임에 남기지 않는다. 새 게임에서 첫 화면 전에 찾은 문제는 지우지 않게 여기서 지운다.
            useFairBar.getState().clearRound();
            return;
          }
          started.current = false;
          // 새 게임을 하지 않은 채 또 왔으면 이미 지운 화면이다. 처음 지운 것을 남겨 둔다.
          const first = problem ? null : cleared;
          clearLast();
          if (first) cleared = first;
        });
        guest.on("connection", (state) => {
          // 나간 것으로 봤던 방장이 돌아올 수도 있다
          useStore.setState({
            reconnecting: state === "reconnecting",
            hostLeft: false,
          });
          if (state === "connected") takeBackHostLeftAudit(guest.playing());
          useRematch.setState((s) =>
            s.role === "left" || s.role === "kicked" ? s : { role: "guest" },
          );
        });
        guest.on("rejected", (e) => {
          useStore.setState({ notice: e });
          if (e === OTHER_GAME_ROOM) {
            setError(e);
            setPhase("error");
            useRematch.setState({ role: null });
          }
        });
        guest.on("audit", (result, checked, about, place) => {
          const texts = game.auditNotice ?? {
            title: "기록 확인",
            ok: "진행에 문제가 없어요.",
          };
          game.onAudit?.(result);
          useStore.setState({
            notice: auditNotice(result, texts.title, texts.ok),
          });
          onAuditReport("나", true, result, checked, about, place);
        });
        guest.on("report", (r) => onAuditReport(r.name, false, r));
        if (game.fair) {
          guest.on("incident", (n) =>
            reportIncident(n, seatNamesOf(guest.lobby ?? EMPTY_LOBBY)),
          );
          guest.on("roundVerified", announceRoundVerified);
        }
        // 판 검증(암호화방)·게임 끝 검증을 통과할 때마다 복기용으로 남긴다.
        guest.on("archive", (source, gameNo, { seat, lobby }) => {
          if (seat === null) return;
          const view = guest.match?.current();
          saveGuestArchive(
            {
              ...statsFor(gameNo),
              seat,
              seatNames: seatNamesOf(lobby ?? EMPTY_LOBBY),
            },
            source,
            view ? (game.roundOf ?? roundNumberOf)(view) : 0,
            view ? kit.isOver(view) : false,
          );
        });
        guest.on("match", (match) => {
          if (started.current) return;
          started.current = true;
          cleared = null;
          shownGame.current = guest.gameNo;
          game.attach(match, {
            seatNames: seatNamesOf(guest.lobby ?? EMPTY_LOBBY),
            // 참가자의 내 기록은 이 기기의 게임 끝 검증을 통과한 뒤에 넣는다.
            stats: { ...statsFor(guest.playing()), hold: true },
            claims: guest.claims,
          });
          useLateNotice.setState({ text: lateChange() });
          if (game.fair)
            bindFair(guest.fair?.coordinator, null, (end) => guest.vote(end));
          onPlaying();
        });
      }
    } catch (e) {
      if (!session.host) hold?.release();
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  };

  /** 연결하지 못했거나 다른 탭이 자리를 쓰고 있었을 때, 지금 연결을 놓고 같은 방 주소로 다시 잇는다 */
  const retry = () => {
    endRoomSession(session);
    setError(null);
    void enter();
  };

  const start = async () => {
    const host = session.host;
    if (!host || starting) return;
    setStarting(true);
    setError(null);
    try {
      const match = await host.start();
      // 시작하는 사이 방을 나갔으면 붙일 화면이 없다
      if (session.host !== host) return;
      attachHost(host, match);
      onPlaying();
    } catch (e) {
      // 접은 까닭은 대기실 소식(`folded`)으로 모두에게 보인다.
      if (session.host === host && !(e instanceof FoldedStart))
        setError(e instanceof Error ? e.message : String(e));
      setStarting(false);
    }
  };

  const link =
    typeof window === "undefined" || !fingerprint
      ? ""
      : inviteUrl(roomCode, fingerprint);
  const inLobby = phase === "lobby" && lobby !== null;
  const shutOut = phase === "full" || phase === "kicked" || phase === "error";
  const friends = lobby?.seats.filter((s) => s.kind === "guest") ?? [];
  // 끊긴 친구는 자리에 있어도 함께 시작할 수 없다. 돌아올 때까지 기다린다.
  const waitFriend =
    game.needsFriend === true && !friends.some((s) => s.connected);
  const noFriend = game.needsFriend === true && friends.length === 0;
  const folded = (isHost ? session.host : session.guest)?.foldedNotice;
  const silence = isHost && starting ? silenceText(session.host) : null;
  // 게임을 시작하지 못한 까닭, 또는 답한 친구가 없어 기다리는 동안 방장이 할 수 있는 일
  const foldedLine = folded ? foldedText(folded) : silence;
  const told = isHost && (session.host?.told ?? false);
  const title = game.title ?? {
    host: `${game.name} 방 만들기`,
    guest: `초대받은 ${game.name} 방에 들어가기`,
  };

  return (
    <main
      {...(game.theme.dataGame ? { "data-game": game.theme.dataGame } : {})}
      className={cn(
        // 낱말 중간에서 줄이 바뀌지 않게(방 종류 설명이 「해 / 요」로 끊겼다)
        "flex min-h-dvh items-center justify-center break-keep p-4 text-white wrap-anywhere",
        SAFE_P4,
        game.theme.background,
      )}
    >
      <div
        className={cn(
          "flex w-full max-w-md flex-col gap-4 rounded-3xl border border-white/10 bg-black/40 p-6 shadow-2xl",
          isHost && phase === "lobby" && !waitFriend && CLEAR_OF_START,
        )}
      >
        {game.header}
        <h2 className="text-center font-bold text-lg">
          {isHost ? title.host : title.guest}
        </h2>

        {phase === "name" && (
          <NameForm onSubmit={() => void enter()}>
            <NameInput
              value={name}
              onChange={setName}
              {...(game.namePlaceholder
                ? { placeholder: game.namePlaceholder }
                : {})}
            />
            {isHost && (
              <RuleDiffList title={game.rulesSummary(rules)} diffs={[]} />
            )}
            {isHost && game.rulesNote && (
              <p className="text-white/60 text-xs">
                <KeepJosa text={game.rulesNote(rules)} />
              </p>
            )}
            {isHost && game.fair && <RoomKindPicker />}
            <ActionButton type="submit" className="py-3 text-base">
              {isHost ? "방 만들기" : "들어가기"}
            </ActionButton>
            {NameExtra && <NameExtra />}
          </NameForm>
        )}

        {phase === "connecting" && (
          <ConnectingNotice isHost={isHost} mayRefuse />
        )}

        {/* 대기실에 들어설 때 이미 알릴 것이 있기도 해서, 알림 상자 둘은 방에 들어가기 전부터 빈 채로 둔다. 들어가지 못한 까닭도 여기서 알린다 */}
        <LiveBox partly className="flex flex-col gap-4">
          {inLobby && (reconnecting || hostLeft) && (
            <p className="rounded-xl bg-rose-700/80 px-3 py-2 text-center text-sm">
              {hostLeft ? HOST_LEFT_TEXTS[hostLeft].lobby : HOST_AWAY_TEXT}
            </p>
          )}
          {inLobby && !isHost && hostIsOutdated(lobby) && (
            <p className="rounded-xl bg-amber-700/80 px-3 py-2 text-center text-sm">
              방장 화면이 새로고침하지 않은 예전 화면이에요. 시작하기 전에
              방장이 새로고침해야 해요.
            </p>
          )}
          {phase === "full" && (
            <p className="text-center text-sm">
              {seatTaken
                ? SEAT_IN_OTHER_TAB
                : "자리가 다 찼거나 이미 시작한 방이에요."}
              {seatAgain && !seatTaken && <KeepJosa text={` ${SEAT_AGAIN}`} />}
            </p>
          )}
          {phase === "kicked" && (
            <p className="text-center text-sm">{game.kickedText ?? KICKED}</p>
          )}
          {/* 게임을 하다 새로고침했으면 그 게임의 결과를 보일 판이 없다 */}
          {shutOut && (invalid || unchecked) && (
            <p
              className={cn(
                "break-keep rounded-xl px-3 py-2 text-center text-sm wrap-anywhere",
                invalid ? "bg-rose-700/80" : "bg-slate-800/95",
              )}
            >
              <KeepJosa
                text={invalid ? failedText("하던", invalid) : (unchecked ?? "")}
              />
            </p>
          )}
        </LiveBox>
        {phase === "full" && seatTaken && (
          <ActionButton className="py-3 text-base" onClick={retry}>
            다시 시도
          </ActionButton>
        )}
        {inLobby && isHost && (
          <InviteLink
            link={link}
            roomCode={roomCode}
            shareTitle={game.shareTitle}
          />
        )}
        <LiveBox partly className="flex flex-col gap-4">
          {inLobby && foldedLine && (
            <p className="break-keep rounded-xl bg-amber-700/80 px-3 py-2 text-center text-sm wrap-anywhere">
              <KeepJosa text={foldedLine} />
            </p>
          )}
          {inLobby && told && !starting && (
            <p className="break-keep rounded-xl bg-amber-700/80 px-3 py-2 text-center text-sm wrap-anywhere">
              <KeepJosa
                text={
                  // 시작을 알린 게임에는 새 친구가 들어올 수 없다.
                  noFriend
                    ? "이미 시작을 알린 게임인데 함께할 친구가 없어요. 방을 새로 만들어 주세요."
                    : waitFriend
                      ? "이미 시작을 알린 게임이라 규칙과 방 종류를 바꿀 수 없어요. 끊긴 친구가 돌아오면 이어 갈 수 있어요."
                      : "이미 시작을 알린 게임이라 규칙과 방 종류를 바꿀 수 없어요. 「시작하기」를 눌러 이어 가 주세요."
                }
              />
            </p>
          )}
        </LiveBox>
        {phase === "lobby" && lobby && (
          <>
            {/* 시작을 알린 뒤에는 방이 규칙과 방 종류를 바꾸지 않는다(`HostRoom.told`) */}
            <fieldset
              disabled={told || starting}
              className="contents [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-50"
            >
              <legend className="sr-only">규칙과 방 종류</legend>
              {LobbyRules && (
                <LobbyRules lobby={lobby} isHost={isHost} rules={rules} />
              )}
              <LobbyRuleList game={game} lobby={lobby} tellChanges={!isHost} />
              {game.fair && (
                <FairLine
                  lobby={lobby}
                  isHost={isHost}
                  setFair={(fair) => session.host?.setFair(fair)}
                />
              )}
            </fieldset>
            {game.showRuleCode && (
              <p className="text-white/70 text-xs">
                규칙 문자열{" "}
                <span className="select-all font-mono">{lobby.ruleCode}</span>
              </p>
            )}
            <div className="flex flex-col gap-1">
              {lobby.seats.map((s) => (
                <div
                  key={s.seat}
                  data-lobby-seat={s.seat}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm",
                    s.kind === "bot" ? "bg-white/5 opacity-60" : "bg-white/10",
                  )}
                >
                  {/* 사람 이름(12자까지)은 줄을 바꾸고, 짧은 컴퓨터 이름은 옆의 긴 빈자리 글이 대신 줄을 바꾼다 */}
                  <span className={cn(s.kind === "bot" && "shrink-0")}>
                    {s.name}
                    {s.kind === "host" && (
                      <span className="ml-2 inline-block whitespace-nowrap rounded bg-amber-400 px-1 text-[10px] text-black">
                        방장
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "flex items-center gap-2 text-xs opacity-70",
                      s.kind === "bot"
                        ? "text-right"
                        : "shrink-0 whitespace-nowrap",
                    )}
                  >
                    {s.kind === "bot"
                      ? game.botSeatLabel
                      : s.connected
                        ? "들어옴"
                        : "연결 끊김"}
                    {isHost && s.kind === "guest" && (
                      <KickButton
                        name={s.name}
                        onClick={() => session.host?.kick(s.seat)}
                      />
                    )}
                  </span>
                </div>
              ))}
            </div>
            <ChatBox mySeat={isHost ? 0 : (session.guest?.seat ?? null)} />
            {isHost ? (
              <>
                {error && !starting && (
                  <p
                    role="alert"
                    className="break-keep rounded-xl bg-rose-700/80 px-3 py-2 text-center text-sm wrap-anywhere"
                  >
                    게임을 시작하지 못했어요. {error}
                  </p>
                )}
                <ActionButton
                  // 시작하는 중에도 붙어 있으니 뒤 글이 비치지 않게 칠한다
                  className={cn(
                    "py-3 text-base shadow-lg disabled:bg-stone-600 disabled:text-white/70 disabled:opacity-100",
                    !waitFriend && STUCK_START,
                  )}
                  disabled={starting || waitFriend}
                  onClick={() => void start()}
                >
                  {starting
                    ? friends.some((s) => !s.connected)
                      ? "끊긴 친구를 기다리는 중…"
                      : silence
                        ? "친구를 기다리는 중…"
                        : "시작하는 중…"
                    : noFriend
                      ? FRIEND_NEEDED
                      : waitFriend
                        ? "친구가 돌아오면 시작할 수 있어요."
                        : "시작하기"}
                </ActionButton>
                {!waitFriend && (
                  <div
                    aria-hidden
                    className={cn(UNDER_START, game.theme.panel)}
                  />
                )}
              </>
            ) : (
              <p className="text-center text-sm opacity-80">
                방장이 시작하기를 기다리는 중…
              </p>
            )}
          </>
        )}

        {phase === "error" && (
          <RoomError error={error} onRetry={retry} onBack={onBack} />
        )}

        {game.fair && (
          <a
            href="/security"
            target="_blank"
            rel="noreferrer"
            className="text-center text-sky-300 text-xs underline opacity-80"
          >
            이 방은 어떻게 지켜지나요?
          </a>
        )}
        <RoomFootnote>
          <KeepJosa text={game.footnote} />
        </RoomFootnote>
        {phase !== "error" && <RoomBackLink onBack={onBack} phase={phase} />}
      </div>
    </main>
  );
}
