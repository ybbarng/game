"use client";

import { botSkillLabel, levelText } from "@game/cube-ai";
import { useEffect, useRef, useState } from "react";

import { ChatBox } from "@/components/ChatBox";
import { ConnectingNotice } from "@/components/ConnectingNotice";
import { InviteLink } from "@/components/InviteLink";
import { LiveBox } from "@/components/LiveBox";
import {
  INPUT_TEXT,
  RoomError,
  usePlayerNameField,
} from "@/components/online-room";
import { useSettings } from "@/game/settings";
import { cn } from "@/lib/cn";
import { useChat } from "@/net/chat";
import {
  createHostIdentity,
  type HostIdentity,
  restoreHostIdentity,
} from "@/net/identity";
import { raceClock } from "@/net/race/race-session";
import { holdNew, holdRoom, type RoomHold } from "@/net/room-hold";
import { SEAT_IN_OTHER_TAB } from "@/net/seat-hold";
import { inviteUrl, isLocalNet } from "@/net/session";
import { joinBroadcast, randomId, type Transport } from "@/net/transport";
import { KindPicker } from "../components/KindPicker";
import { MyMethodPick } from "../components/MethodSelect";
import { SizePicker } from "../components/SizePicker";
import { loadCurrentSize, setCurrentSize } from "../current-size";
import { shapeSupports } from "../patterns/race";
import { ShapeRulePicker } from "../patterns/ShapeRulePicker";
import { kindsFor } from "../picture/kind";
import { stageById } from "../practice/stages";
import {
  pictureScrambleInWorker,
  planInWorker,
  scrambleInWorker,
  warmUpScramble,
} from "../worker";
import { botChoices } from "./bot-choices";
import { botSupports } from "./bot-racer";
import { HandicapPanel } from "./HandicapPanel";
import { localAverages } from "./handicap";
import { nextLabel } from "./MatchBoard";
import { PracticeRulePicker } from "./PracticeRulePicker";
import { PARTY_MODE_LABELS, PARTY_MODES } from "./party";
import { RaceView } from "./RaceView";
import { eventForSize } from "./race-game";
import {
  CubeRoom,
  initialRoomSettings,
  MAX_PLAYERS,
  NAME_MAX,
  ROOM_SIZES,
  TIME_LIMIT_SEC,
} from "./room";
import {
  clearGuestSeat,
  guestSeat,
  hostSeatStore,
  isLatestHost,
  newGuestSeat,
} from "./seat";
import {
  FORMAT_LABELS,
  type MatchFormat,
  POINTS_ROUNDS,
  SCORING_LABELS,
  type Scoring,
} from "./standings";
import { useCubeRoom } from "./use-room";

/**
 * 온라인 n명 대결(`/cube/online`, docs/47 9절). 방장이 방을 만들어 초대 링크를 보내고(`?room=`), 2~8명이 같은 섞기로 겨룬다.
 * 연결은 다른 게임과 같은 WebRTC 그물(`?net=local`이면 같은 브라우저 탭끼리). 판정은 대결 틀이 모든 기기에서 한다.
 * 키보드 기기만 참가한다(휴대폰은 안내만).
 */

type Phase = "name" | "connecting" | "room" | "error";

const TIME_CHOICES = [60, 120, 180, 300, 600, 1200, 2400];

/** 키보드가 없을 것 같은 기기(손가락만 쓰는 휴대폰·태블릿) */
function touchOnly(): boolean {
  try {
    return (
      window.matchMedia("(pointer: coarse)").matches &&
      !window.matchMedia("(any-pointer: fine)").matches
    );
  } catch {
    return false;
  }
}

/**
 * 손님이 이 탭에서 들어간 방(sessionStorage, 탭을 닫으면 사라진다). 판 중에 새로 고쳐도 이름 화면에서 멈추지 않고
 * 기억한 이름으로 바로 다시 들어가고, 탭에 남긴 자리 정보(`guestSeat`)로 예전 자리를 되찾는다(docs/47 9-11)
 */
const REJOIN_KEY = "cube.online.joined";

function joinedRoom(): string | null {
  try {
    return sessionStorage.getItem(REJOIN_KEY);
  } catch {
    return null;
  }
}

function rememberJoined(room: string): void {
  try {
    sessionStorage.setItem(REJOIN_KEY, room);
  } catch {
    // 저장소가 막혀 있으면 새로 고칠 때 이름 화면부터
  }
}

function forgetJoined(): void {
  try {
    sessionStorage.removeItem(REJOIN_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 남은 것도 없다
  }
}

/**
 * 방장이 이 탭에서 연 방(sessionStorage). 방장 주소에는 방 코드가 없어서, 새로 고치면 이것으로 같은 방을 다시 연다
 * (docs/47 9-11 「방장 되찾기」). 새로고침하거나 뒤로·앞으로 가기로 돌아왔을 때만 쓴다. 링크나 주소로 새로 들어오면 지우고
 * 새 방을 만든다
 */
const HOSTING_KEY = "cube.online.hosting";

function hostedRoom(): string | null {
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (nav?.type === "reload" || nav?.type === "back_forward")
      return sessionStorage.getItem(HOSTING_KEY);
  } catch {
    return null;
  }
  forgetHosting();
  return null;
}

function rememberHosting(room: string): void {
  try {
    sessionStorage.setItem(HOSTING_KEY, room);
  } catch {
    // 남기지 못하면 새로 고칠 때 새 방을 만든다
  }
}

function forgetHosting(): void {
  try {
    sessionStorage.removeItem(HOSTING_KEY);
  } catch {
    // 저장소를 쓸 수 없으면 남은 것도 없다
  }
}

/**
 * 방장 방 열쇠(ECDSA P-256, `net/identity.ts`). 방을 열 때 만들어 개인 열쇠를 이 탭(sessionStorage)에 남기고, 새로 고치면
 * 같은 열쇠로 되살린다. 지문은 초대 링크(`f`)에 실려, 방장이 새로 고친 뒤 옛 링크로 처음 들어온 사람이 새 연결을 방장으로
 * 확인한다(docs/47 9-11 「옛 링크로 처음 들어오는 사람」). 열쇠를 만들지 못하면 없이 연다(링크의 방장 연결로만 들어온다)
 */
const HOST_KEY_PREFIX = "cube.online.key.";

async function roomKey(room: string): Promise<HostIdentity | undefined> {
  try {
    const saved = sessionStorage.getItem(HOST_KEY_PREFIX + room);
    if (saved) return await restoreHostIdentity(JSON.parse(saved));
  } catch {
    // 남긴 열쇠를 못 읽으면 새로 만든다
  }
  try {
    const key = await createHostIdentity();
    try {
      sessionStorage.setItem(
        HOST_KEY_PREFIX + room,
        JSON.stringify(await key.exportPrivate()),
      );
    } catch {
      // 남기지 못하면 새로 고친 뒤 옛 링크로 처음 들어오는 사람은 새 링크가 있어야 한다
    }
    return key;
  } catch {
    return undefined;
  }
}

/** 초대 링크: 방 코드 + 방장 연결 아이디(`k`) + 방 열쇠 지문(`f`) */
function cubeInviteUrl(room: string, device: string, fingerprint?: string) {
  const url = new URL(inviteUrl(room, device));
  if (fingerprint) url.searchParams.set("f", fingerprint);
  return url.toString();
}

async function connect(room: string, isHost: boolean): Promise<Transport> {
  if (isLocalNet()) return joinBroadcast(room);
  const { joinP2P } = await import("@/net/p2p-transport");
  return joinP2P(room, { role: isHost ? "host" : "guest", game: "cube" });
}

export function CubeOnlineApp() {
  const savedName = useSettings((s) => s.playerName);
  const setPlayerName = useSettings((s) => s.setPlayerName);
  const [name, setName] = usePlayerNameField();
  const [phase, setPhase] = useState<Phase>("name");
  const [roomFromUrl, setRoomFromUrl] = useState<string | null | undefined>(
    undefined,
  );
  /** 초대 링크에 실린 방장 연결 아이디(`k`). 옛 링크면 없다 */
  const [hostFromUrl, setHostFromUrl] = useState<string | undefined>();
  /** 초대 링크에 실린 방 열쇠 지문(`f`). 옛 링크면 없다 */
  const [keyFromUrl, setKeyFromUrl] = useState<string | undefined>();
  const [roomCode, setRoomCode] = useState("");
  /** 방장이 새로 고쳐 다시 열 방(이 탭이 연 방) */
  const [hostResume, setHostResume] = useState<string | null>(null);
  const [phone, setPhone] = useState(false);
  const [room, setRoom] = useState<CubeRoom | null>(null);
  const version = useCubeRoom(room);
  const roomRef = useRef<CubeRoom | null>(null);
  const transportRef = useRef<Transport | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("room");
    setRoomFromUrl(code);
    setHostFromUrl(params.get("k") ?? undefined);
    setKeyFromUrl(params.get("f") ?? undefined);
    const hosted = code ? null : hostedRoom();
    if (hosted) setHostResume(hosted);
    setRoomCode(code ?? hosted ?? randomId(16));
    setPhone(touchOnly());
  }, []);
  /** 이 탭이 잡은 방(방장)이나 자리(손님). 하나는 한 탭에서만 쓴다 */
  const holdRef = useRef<RoomHold | null>(null);
  /** 손님: 이 탭에 남긴 자리를 다른 탭이 쓰고 있었다 */
  const [seatTaken, setSeatTaken] = useState(false);
  /** 화면을 떠났다. 여는 중이던 방은 열지 않는다 */
  const left = useRef(false);
  const close = useRef(() => {
    roomRef.current?.dispose();
    roomRef.current = null;
    transportRef.current?.leave();
    transportRef.current = null;
    holdRef.current?.release();
    holdRef.current = null;
  }).current;
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      close();
      useChat.getState().reset();
    };
  }, [close]);

  const isHost = roomFromUrl === null;

  const enter = async (as: string = name) => {
    const trimmed = as.trim() || (isHost ? "방장" : "손님");
    setPlayerName(trimmed);
    setPhase("connecting");
    try {
      let seat = isHost ? null : guestSeat(roomCode);
      let hold = seat?.isNew
        ? await holdNew(seat.name)
        : await holdRoom(seat?.name ?? roomCode, { now: seatTaken });
      if (seatTaken && !(hold && seat?.isLatest())) {
        // 다른 탭이 아직 쓰고 있거나 그사이 더 나아갔다
        hold?.release();
        seat = newGuestSeat(roomCode);
        hold = await holdNew(seat.name);
      }
      if (left.current) return hold?.release();
      if (!hold || !(seat ? seat.isLatest() : isLatestHost(roomCode))) {
        // 다른 탭이 쓰고 있거나 다른 탭에서 더 나아갔다. 이 탭에서는 새 방을 만들거나 새 손님으로 들어간다.
        hold?.release();
        if (seat) {
          setSeatTaken(hold === null);
          // 쓰는 중일 뿐이면 남긴 것을 둔다. 그 탭이 닫힌 뒤 다시 들어가면 제 자리로 돌아온다.
          if (hold) {
            forgetJoined();
            clearGuestSeat(roomCode);
          }
        } else {
          forgetHosting();
          setHostResume(null);
          setRoomCode(randomId(16));
        }
        setPhase("name");
        return;
      }
      holdRef.current = hold;
      setSeatTaken(false);
      if (seat) rememberJoined(roomCode);
      else rememberHosting(roomCode);
      const hostKey = isHost ? await roomKey(roomCode) : undefined;
      const transport = await connect(roomCode, isHost);
      if (left.current) return transport.leave();
      transportRef.current = transport;
      hold.leaveWhenLost(transport);
      // 뒤로 가기로 되살아난 페이지는 `room-hold`가 새로고침한다.
      if (hold.lost) return;
      useChat.getState().reset();
      const r = new CubeRoom({
        transport,
        clock: raceClock,
        isHost,
        ...(!isHost && hostFromUrl ? { hostId: hostFromUrl } : {}),
        ...(!isHost && keyFromUrl ? { hostFingerprint: keyFromUrl } : {}),
        ...(hostKey ? { hostKey } : {}),
        // 방장·손님 모두 자리를 남기고 되찾는다(방장은 손님마다 방장 자리 증명을 확인받는다, docs/47 9-11)
        seat: seat ? seat.store(hold) : hostSeatStore(roomCode, hold),
        name: trimmed,
        // 방장: 처음 방 크기는 내 지금 크기(손님은 방 크기를 따르고 지금 크기를 바꾸지 않는다, docs/47 16-28)
        ...(isHost ? { settings: initialRoomSettings(loadCurrentSize()) } : {}),
        ...withAverages(),
        scrambler: scrambleInWorker,
        pictureScrambler: pictureScrambleInWorker,
        botPlan: planInWorker,
        onChat: (m) =>
          useChat.getState().receive({
            id: m.id,
            seat: m.mine ? 0 : 1,
            name: m.name,
            text: m.text,
          }),
      });
      useChat.setState({ send: (text) => r.chat(text) });
      roomRef.current = r;
      setRoom(r);
      setPhase("room");
    } catch {
      setPhase("error");
    }
  };

  // 이 탭에서 이미 들어갔던 방을 새로 고쳤으면 기억한 이름으로 바로 다시 들어간다
  const rejoined = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 주소를 읽은 뒤 한 번만 본다
  useEffect(() => {
    if (rejoined.current || phase !== "name" || !roomFromUrl || phone) return;
    if (!savedName || joinedRoom() !== roomFromUrl) return;
    rejoined.current = true;
    void enter(savedName);
  }, [roomFromUrl, savedName, phone]);
  // 방장이 새로 고쳤으면 같은 방을 기억한 이름으로 바로 다시 연다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 방 코드를 정한 뒤 한 번만 본다
  useEffect(() => {
    if (rejoined.current || phase !== "name" || !hostResume || phone) return;
    if (!savedName || roomCode !== hostResume) return;
    rejoined.current = true;
    void enter(savedName);
  }, [hostResume, roomCode, savedName, phone]);

  const state = room?.state;
  useEffect(() => {
    if (state) warmUpScramble(eventForSize(state.settings.n));
  }, [state?.settings.n, state]);

  return (
    <div data-game="cube" className="min-h-dvh bg-neutral-900 text-white">
      <main
        className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4"
        data-cube-online={state?.status ?? phase}
      >
        <header className="flex flex-wrap items-center gap-3">
          <a
            href="/cube"
            className="-ml-1 inline-flex min-h-8 items-center px-1 text-sm text-white/70 hover:text-white"
          >
            ← 큐브
          </a>
          <h1 className="font-bold text-lg">친구와 대결</h1>
          {state && state.round > 0 && (
            <span className="text-sm text-white/60">
              {state.round}번째 판 · {FORMAT_LABELS[state.settings.format]}
              {state.settings.party
                ? ` · ${PARTY_MODE_LABELS[state.settings.party].replace("파티: ", "")}`
                : ""}
              {state.settings.shape ? " · 모양 만들기" : ""}
              {room?.kind() === "picture" ? " · 그림 큐브" : ""}
              {state.settings.practice
                ? ` · 공식 연습 ${stageById(state.settings.practice.stage)?.title ?? ""}`
                : ""}
            </span>
          )}
        </header>

        <LiveBox>
          {phone && (
            <p className="rounded-xl bg-amber-400/15 p-3 text-amber-100 text-sm">
              친구와 대결은 키보드가 있는 기기에서만 참가할 수 있어요. 컴퓨터나
              키보드를 연결한 태블릿으로 들어와 주세요.
            </p>
          )}
          {phase === "name" && seatTaken && (
            <p className="wrap-anywhere break-keep text-center text-sm">
              {SEAT_IN_OTHER_TAB}
            </p>
          )}
        </LiveBox>

        {!phone && phase === "name" && roomFromUrl !== undefined && (
          <form
            className="mx-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl bg-white/5 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void enter();
            }}
          >
            <input
              value={name}
              maxLength={NAME_MAX}
              onChange={(e) => setName(e.target.value)}
              placeholder="이름"
              aria-label="이름"
              enterKeyHint="go"
              autoComplete="nickname"
              className={cn(
                "rounded-lg border border-white/15 bg-black/40 px-2 py-1.5",
                INPUT_TEXT,
              )}
            />
            <button
              type="submit"
              data-cube-enter
              className="rounded-xl bg-sky-500 py-2 font-semibold text-black"
            >
              {isHost ? "방 만들기" : "들어가기"}
            </button>
          </form>
        )}
        {phase === "connecting" && <ConnectingNotice isHost={isHost} />}
        {phase === "error" && (
          <RoomError
            error={null}
            onRetry={() => {
              close();
              setRoom(null);
              void enter();
            }}
          />
        )}
        <LiveBox partly>
          {room?.hostLeft && (
            <p className="text-center text-amber-300 text-sm">
              방장 연결이 끊김
            </p>
          )}
          {room?.hostAway && (
            <p
              data-cube-host-away
              className="text-center text-amber-200 text-sm"
            >
              방장을 기다리는 중
            </p>
          )}
        </LiveBox>
        {phase === "room" && room && !state && (
          <ConnectingNotice isHost={false} />
        )}

        {room && state && (
          <>
            {state.status === "lobby" ? (
              <Lobby room={room} roomCode={roomCode} />
            ) : (
              <RaceView
                room={room}
                version={version}
                resultActions={<NextActions room={room} />}
              />
            )}
            <section className="flex flex-col gap-1">
              <h2 className="font-semibold text-sm">채팅</h2>
              <ChatBox mySeat={0} emptyText="아직 아무 말도 없어요" />
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function Lobby({ room, roomCode }: { room: CubeRoom; roomCode: string }) {
  const state = room.state;
  const [botLevel, setBotLevel] = useState(levelText("casual"));
  // 방장 연결 아이디를 실어 손님이 처음부터 방장을 알게 한다(먼저 방 상태를 보낸 다른 손님을 믿지 않게).
  // 방장이 새로 고쳤으면 새 연결 아이디(이미 들어온 손님은 방장 자리 증명으로 새 연결을 받는다, docs/47 9-11).
  // 방 열쇠 지문도 실어, 새로 고친 뒤 옛 링크로 처음 들어온 사람이 새 연결을 방장으로 확인하게 한다
  const link = cubeInviteUrl(roomCode, room.device, room.hostKeyFingerprint);
  if (!state) return null;
  const s = state.settings;
  const host = room.isHost;
  const bots = botSupports(s.n);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        {host && (
          <InviteLink
            link={link}
            roomCode={roomCode}
            shareTitle="큐브 대결하자"
          />
        )}
        <div className="rounded-2xl bg-white/5 p-3">
          <h2 className="mb-2 font-semibold text-sm">
            참가자 {state.players.length}/{MAX_PLAYERS}
          </h2>
          <ul className="flex flex-col gap-1" data-cube-players>
            {state.players.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <span>{p.bot ? "🤖" : "🧑"}</span>
                <span
                  className={cn(
                    "wrap-anywhere",
                    p.id === room.me && "text-amber-200",
                  )}
                >
                  {p.name}
                  {p.bot ? ` (${botSkillLabel(p.bot, s.n)})` : ""}
                  {!p.bot && p.device === state.host ? " · 방장" : ""}
                </span>
                {!p.bot && !room.isConnected(p.device) && (
                  <span className="text-red-300 text-xs">끊김</span>
                )}
                {host && p.id !== room.me && (
                  <button
                    type="button"
                    onClick={() => room.removePlayer(p.id)}
                    className="ml-auto text-white/50 text-xs hover:text-white"
                  >
                    빼기
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!s.practice && !s.shape && (
            <div className="mt-3">
              <MyMethodPick n={s.n} />
            </div>
          )}
          {host && bots && state.players.length < MAX_PLAYERS && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <select
                value={botLevel}
                onChange={(e) => setBotLevel(e.target.value)}
                className="rounded bg-white/10 px-2 py-1"
                aria-label="컴퓨터 단계"
                data-cube-bot-level
              >
                {botChoices(s.n, room.myAverage(s.n)).map((c) => (
                  <option
                    key={c.value}
                    value={c.value}
                    className="bg-neutral-800"
                  >
                    {/* 공식 연습 대결은 맞추기 시간이 아니라 단계 이름만. 그림 큐브도 이름만(시간은 일반 큐브 평균) */}
                    {s.practice || room.kind() === "picture"
                      ? c.label
                      : `${c.label} · ${c.time}`}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => room.addBot(botLevel)}
                className="rounded-lg bg-white/10 px-3 py-1"
              >
                컴퓨터 더하기
              </button>
              <button
                type="button"
                onClick={() => room.fillWithBots(botLevel)}
                className="rounded-lg bg-white/10 px-3 py-1"
              >
                빈자리 모두 채우기
              </button>
            </div>
          )}
        </div>
        <HandicapPanel room={room} />
      </section>
      <section className="flex flex-col gap-3 self-start rounded-2xl bg-white/5 p-3 text-sm">
        <h2 className="font-semibold">판 설정 {host ? "" : "(방장이 정함)"}</h2>
        {/* 크기 단추는 label 안에 두지 않는다(글을 누르면 첫 단추가 눌린다) */}
        <div className="flex items-center justify-between gap-2">
          종목
          <SizePicker
            attr="data-cube-room-size"
            sizes={ROOM_SIZES}
            value={s.n}
            disabled={!host}
            onPick={(k) => {
              // 방장이 고르면 방장의 지금 크기도 바뀐다(손님은 단추가 막혀 있다)
              setCurrentSize(k);
              room.setSettings({
                n: k,
                timeLimitSec: TIME_LIMIT_SEC[k] ?? s.timeLimitSec,
              });
            }}
          />
        </div>
        {/* 종류(일반·그림)는 3×3에서만 보인다. 방 설정이라 방장의 기억한 종류는 바꾸지 않는다 */}
        {kindsFor(s.n).length > 1 && (
          <div className="flex items-center justify-between gap-2">
            종류
            <KindPicker
              n={s.n}
              value={room.kind()}
              disabled={!host}
              onPick={(kind) => room.setKind(kind)}
            />
          </div>
        )}
        <Field label="규칙">
          <select
            disabled={!host}
            data-cube-party
            value={
              s.practice
                ? "practice"
                : s.shape
                  ? "shape"
                  : (s.party ?? "normal")
            }
            onChange={(e) => {
              if (e.target.value === "practice") {
                room.setPractice({ stage: "beginner-second" });
                return;
              }
              if (s.practice) room.setPractice(null);
              if (e.target.value === "shape") {
                room.setShape({ start: "solved", pick: "easy" });
                return;
              }
              if (s.shape) room.setShape(s.shape, false);
              room.setParty(
                PARTY_MODES.find((m) => m === e.target.value) ?? null,
              );
            }}
            className="rounded bg-white/10 px-2 py-1"
          >
            <option value="normal" className="bg-neutral-800">
              일반
            </option>
            {PARTY_MODES.map((m) => (
              <option key={m} value={m} className="bg-neutral-800">
                {PARTY_MODE_LABELS[m]}
              </option>
            ))}
            {shapeSupports(s.n) && (
              <option value="shape" className="bg-neutral-800">
                모양 만들기
              </option>
            )}
            <option value="practice" className="bg-neutral-800">
              공식 연습
            </option>
          </select>
        </Field>
        {s.practice && (
          <PracticeRulePicker
            value={s.practice}
            disabled={!host}
            onChange={(rule) => room.setPractice(rule)}
          />
        )}
        {s.shape && (
          <ShapeRulePicker
            n={s.n}
            start={s.shape.start}
            pick={s.shape.pick}
            disabled={!host}
            onStart={(start) => s.shape && room.setShape({ ...s.shape, start })}
            onPick={(pick) => s.shape && room.setShape({ ...s.shape, pick })}
            formula={s.shape.formula !== false}
            onFormula={(on) =>
              s.shape && room.setShape({ ...s.shape, formula: on })
            }
          />
        )}
        <Field label="방식">
          <select
            disabled={!host}
            value={s.format}
            onChange={(e) =>
              room.setSettings({ format: e.target.value as MatchFormat })
            }
            className="rounded bg-white/10 px-2 py-1"
          >
            {(Object.keys(FORMAT_LABELS) as MatchFormat[])
              // 체력바는 시간 평균을 내지 않는다
              .filter((f) => !(s.party && f === "ao5"))
              .map((f) => (
                <option key={f} value={f} className="bg-neutral-800">
                  {FORMAT_LABELS[f]}
                </option>
              ))}
          </select>
        </Field>
        {s.format === "points" && (
          <>
            <Field label="판 수">
              <select
                disabled={!host}
                data-cube-rounds
                value={s.rounds ?? 5}
                onChange={(e) =>
                  room.setSettings({ rounds: Number(e.target.value) })
                }
                className="rounded bg-white/10 px-2 py-1"
              >
                {POINTS_ROUNDS.map((k) => (
                  <option key={k} value={k} className="bg-neutral-800">
                    {k}판
                  </option>
                ))}
              </select>
            </Field>
            <Field label="점수">
              <select
                disabled={!host}
                data-cube-scoring
                value={s.scoring ?? "wins"}
                onChange={(e) =>
                  room.setSettings({ scoring: e.target.value as Scoring })
                }
                className="rounded bg-white/10 px-2 py-1"
              >
                {(Object.keys(SCORING_LABELS) as Scoring[]).map((k) => (
                  <option key={k} value={k} className="bg-neutral-800">
                    {SCORING_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {s.format === "firstTo" && (
          <Field label="몇 판 먼저">
            <select
              disabled={!host}
              value={s.target}
              onChange={(e) =>
                room.setSettings({ target: Number(e.target.value) })
              }
              className="rounded bg-white/10 px-2 py-1"
            >
              {[2, 3, 4, 5].map((k) => (
                <option key={k} value={k} className="bg-neutral-800">
                  {k}판
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="살펴보기" hidden={!!s.practice}>
          <select
            disabled={!host}
            value={s.inspection ? "15" : "0"}
            onChange={(e) =>
              room.setSettings({ inspection: e.target.value === "15" })
            }
            className="rounded bg-white/10 px-2 py-1"
          >
            <option value="15" className="bg-neutral-800">
              15초
            </option>
            <option value="0" className="bg-neutral-800">
              없음
            </option>
          </select>
        </Field>
        <Field label="제한 시간">
          <select
            disabled={!host}
            value={s.timeLimitSec}
            onChange={(e) =>
              room.setSettings({ timeLimitSec: Number(e.target.value) })
            }
            className="rounded bg-white/10 px-2 py-1"
          >
            {TIME_CHOICES.map((t) => (
              <option key={t} value={t} className="bg-neutral-800">
                {t / 60}분
              </option>
            ))}
          </select>
        </Field>
        {host ? (
          <button
            type="button"
            data-cube-start
            disabled={state.players.length < 2}
            onClick={() => room.startRound()}
            className="rounded-xl bg-sky-500 py-2 font-semibold text-black disabled:opacity-50"
          >
            {state.players.length < 2 ? "두 명부터 시작" : "시작"}
          </button>
        ) : (
          <p className="text-white/60 text-xs">방장이 시작하기를 기다리는 중</p>
        )}
      </section>
    </div>
  );
}

/** 이 기기의 크기별 내 평균(핸디캡 「평균 대비」·출발 늦추기 추천에 방으로 알린다) */
function withAverages(): { avgs?: Record<string, number> } {
  const avgs = localAverages();
  return avgs ? { avgs } : {};
}

function Field({
  label,
  children,
  hidden = false,
}: {
  label: string;
  children: React.ReactNode;
  hidden?: boolean;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: 고르기 칸(select)을 children으로 받아 label 안에 둔다
    <label
      className={`flex items-center justify-between gap-2 ${hidden ? "hidden" : ""}`}
    >
      {label}
      {children}
    </label>
  );
}

/**
 * 판이 끝난 뒤 다음 길(결과 상자 안). 방장은 「다음 판」·「새 경기」, 손님은 기다린다는 글.
 * 예전에는 종합 순위 옆에 있어 휴대폰·작은 창에서 화면 밖으로 밀렸다(2026-11-04 점검)
 */
function NextActions({ room }: { room: CubeRoom }) {
  const state = room.state;
  if (!state || (state.status !== "between" && state.status !== "over"))
    return null;
  if (!room.isHost)
    return (
      <span className="text-white/60 text-xs">
        {room.matchOver()
          ? "경기가 끝났어요. 방장이 새 경기를 열기를 기다리는 중"
          : "방장이 다음 판을 열기를 기다리는 중"}
      </span>
    );
  return state.status === "between" ? (
    <button
      type="button"
      data-cube-next
      onClick={() => room.startRound()}
      className="min-h-10 rounded-lg bg-sky-500 px-4 font-semibold text-black text-sm hover:bg-sky-400"
    >
      {nextLabel(room)}
    </button>
  ) : (
    <button
      type="button"
      data-cube-new-match
      onClick={() => room.newMatch()}
      className="min-h-10 rounded-lg bg-sky-500 px-4 font-semibold text-black text-sm hover:bg-sky-400"
    >
      새 경기(대기실로)
    </button>
  );
}
