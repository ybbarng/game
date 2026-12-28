"use client";

import { realClock } from "@game/fair-play";
import type { Card } from "@game/mighty-engine";
import {
  type Action,
  BLACK_JOKER,
  COLOR_JOKER,
  type GameEvent,
  type OnecardCard,
  type OnecardView,
  rankOf,
  type Suit,
  suitOf,
} from "@game/onecard-engine";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  cardHeight,
  cardWidth,
  DEALT_SCALE,
  DealAnimation,
  DeckShuffle,
  FlightLayer,
  PLAYING_CARD,
  SPREAD_MS,
  type Spot,
  spreadDelay,
  useCardFlights,
  useHandSpread,
} from "@/components/card-fx";
import { FairBar } from "@/components/FairBar";
import { BAR_BUTTON, GameSettingsMenu } from "@/components/GameSettingsMenu";
import { useHandControls } from "@/components/hand-controls";
import { TableOnlineAlerts } from "@/components/OnlineAlerts";
import { OPEN_CHIP, OpenHand } from "@/components/OpenHand";
import { Panel, PanelButtons } from "@/components/panels/common";
import { ResignConfirm } from "@/components/ResignButton";
import { ResultBanner } from "@/components/ResultBanner";
import { PANEL_BUTTONS, RoundEndButtons } from "@/components/RoundEndButtons";
import { type Outcome, RoundOutcome } from "@/components/RoundOutcome";
import { useRelayoutFade } from "@/components/relayout";
import { ruleListOf } from "@/components/rules/rule-list";
import { SeatPlate } from "@/components/SeatPlate";
import { SAFE_STAGE } from "@/components/safe-area";
import { TableBar } from "@/components/TableBar";
import { TableChat } from "@/components/TableChat";
import {
  MissionOverlay,
  type MissionProps,
} from "@/components/tutorial/MissionOverlay";
import { botName } from "@/game/bot-names";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { useSentLock } from "@/game/sent-lock";
import { useSettings } from "@/game/settings";
import { useStimulusShown } from "@/game/stimulus-shown";
import { NO_TURN } from "@/game/stopped-view";
import { prefersReducedMotion } from "@/game/timing";
import { useViewAfterHost } from "@/game/view-after-host";
import {
  computeLayout,
  FAN_PEEK,
  fanCardSize,
  fanSlot,
  type Layout,
  type LayoutInput,
  type Point,
  type Rect,
} from "@/layout/compute-layout";
import { endPanelPlace, onecardEnd } from "@/layout/end-panel";
import { openHandsLayout } from "@/layout/open-hands";
import { useStageSize } from "@/layout/stage-size";
import { statusTags, type TagPlace } from "@/layout/status-tags";
import { ClickOnly } from "@/lib/click-only";
import { cn } from "@/lib/cn";
import { mainPress } from "@/lib/pressed-here";
import { useAutoClear } from "@/lib/use-auto-clear";
import { useBrief } from "@/lib/use-brief";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";
import { CardChip } from "@/review/CardChip";

import { fanFlipId, onecardDealPattern, planFx } from "../card-fx";
import { isRedSuit, onecardChip, SUIT_NAMES, SUIT_SYMBOLS } from "../cards";
import { onecardKit } from "../kit";
import { onecardRoom } from "../online";
import { ONECARD_LEVELS } from "../settings";
import { listenShoutKey, ShoutPress } from "../shout-press";
import { useOnecard } from "../store";
import { ONECARD_CARD, OnecardCardView } from "./OnecardCard";
import { SuitPicker } from "./SuitPicker";
import "@/onecard/components/onecard.css";

/** 원카드 화면 배경(짙은 남색 펠트). 하트는 붉은 펠트, 마이티는 초록 펠트 */
export const ONECARD_BG =
  "bg-[radial-gradient(ellipse_at_center,#1e3a8a_0%,#0b1533_80%)]";

/** 펼친 남의 패의 칩. 폭이 정해져 있어 조커는 두 글자로 줄인다 */
function openCardChip(card: string) {
  if (card === BLACK_JOKER) return { label: "흑백", red: false };
  if (card === COLOR_JOKER) return { label: "컬러", red: true };
  return onecardChip(card);
}

/** 말풍선이 머무는 시간 */
const BUBBLE_MS = 1500;
/** 미션 띠의 높이(두 줄일 때) */
const MISSION_BAND_H = 64;
/** 위쪽 자리 옆으로 좁힐 때 이보다 좁으면 읽기 어렵다 */
const MISSION_BAND_MIN_W = 220;

type Bubble = { text: string; tone: "shout" | "caught" | "false" };

/**
 * 이번 걸음 사건에서 자리별 말풍선을 고른다(docs/42 B안 6번: 외침은 소리와 말풍선으로 잠깐).
 * "누가 외치지 않았나"는 사건에 없다. 잡힌 사람은 "잡혔다!", 잡은 사람은 "원카드!"
 */
export function bubblesOf(events: readonly GameEvent[]): Map<number, Bubble> {
  const out = new Map<number, Bubble>();
  for (const e of events) {
    if (e.type === "shouted" && !out.has(e.seat))
      out.set(e.seat, { text: "원카드!", tone: "shout" });
    if (e.type === "falseShout")
      out.set(e.seat, { text: "헛외침!", tone: "false" });
    if (e.type === "caught")
      out.set(e.target, { text: "잡혔다!", tone: "caught" });
  }
  return out;
}

function BubbleTag({
  bubble,
  // 판이 좁아도 이름을 가리지 않게 판 위로 다 올린다(말풍선 높이 24px)
  className = "-top-6 right-1",
}: {
  bubble: Bubble;
  className?: string;
}) {
  return (
    <span
      data-bubble={bubble.tone}
      className={cn(
        "pop-in pointer-events-none absolute z-20 whitespace-nowrap rounded-full px-2.5 py-0.5 font-black text-sm shadow-lg",
        bubble.tone === "shout" && "bg-amber-300 text-black",
        bubble.tone === "caught" && "bg-rose-600 text-white",
        bubble.tone === "false" && "bg-slate-200 text-slate-900",
        className,
      )}
    >
      {bubble.text}
    </span>
  );
}

/**
 * 남의 자리 판(공통 `SeatPlate`): 이름·남은 장 수, 차례(빛나는 테두리)·등수·파산·연결 끊김, 외침 말풍선.
 * `computeLayout`이 정한 자리(`rect`)에 놓는다. 손패 뒷면은 판 뒤에 따로 펼친다
 */
function OnecardSeatPlate({
  view,
  seat,
  name,
  bubble,
  rect,
  offline = false,
  tagPlace,
  shortTag,
  gathered = false,
}: {
  view: OnecardView;
  seat: number;
  name: string;
  bubble: Bubble | undefined;
  rect: Rect;
  /** 온라인: 연결이 끊긴 사람 */
  offline?: boolean;
  /** 끊김 표를 다는 자리 */
  tagPlace: TagPlace;
  /** 끊김 표를 짧은 글로 쓴다 */
  shortTag: boolean;
  /** 자리 판이 위아래로 붙어 있어 말풍선을 판 안에 둔다 */
  gathered?: boolean;
}) {
  const fair = useFairBar((s) => s.fair);
  const turn = view.phase === "play" && view.turn === seat;
  const place = view.finished.indexOf(seat);
  const broke = view.bankrupt.includes(seat);
  return (
    <SeatPlate
      rect={rect}
      seat={seat}
      name={name}
      handCount={view.handCounts[seat] ?? 0}
      active={turn}
      offline={offline}
      waiting={fair}
      // 일반방에서 먼저 끝난 사람은 더 낼 것이 없어 컴퓨터가 대신하지도 않는다
      ended={view.phase === "over" || (!fair && (place >= 0 || broke))}
      tagPlace={tagPlace}
      shortTag={shortTag}
      {...(broke ? { className: "opacity-50" } : {})}
      extra={
        <div className="flex items-center gap-1">
          {turn && <span className="font-semibold text-amber-200">차례</span>}
          {place >= 0 && (
            <span className="shrink-0 rounded bg-amber-400 px-1 text-[10px] text-black">
              {place + 1}등
            </span>
          )}
          {broke && (
            <span className="shrink-0 rounded bg-rose-700 px-1 text-[10px]">
              파산
            </span>
          )}
          {bubble && (
            <BubbleTag
              bubble={bubble}
              {...(gathered
                ? { className: "right-1 bottom-1 px-1.5 text-[10px]" }
                : {})}
            />
          )}
        </div>
      }
    />
  );
}

/** 지금 맞출 무늬 글자(7로 바꾼 무늬 포함) */
function SuitChip({ suit }: { suit: Suit | null }) {
  if (suit === null)
    return (
      <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">
        아무 카드나
      </span>
    );
  return (
    <span
      data-suit={suit}
      className={cn(
        "rounded-full bg-white px-2 py-0.5 font-bold text-xs",
        isRedSuit(suit) ? "text-red-600" : "text-slate-900",
      )}
    >
      {SUIT_SYMBOLS[suit]} {SUIT_NAMES[suit]}
    </span>
  );
}

/** 판 끝 순위표 */
function RankTable({
  view,
  name,
}: {
  view: OnecardView;
  name: (seat: number) => string;
}) {
  const result = view.result;
  if (!result) return null;
  return (
    <table
      aria-label="순위표"
      className="wrap-normal w-full text-sm tabular-nums"
    >
      <thead className="text-white/60 text-xs">
        <tr>
          <th className="text-left font-normal">순위</th>
          <th className="text-right font-normal">남은 장 수</th>
        </tr>
      </thead>
      <tbody>
        {result.order.map((seat) => (
          <tr
            key={seat}
            className={cn(seat === view.mySeat && "font-bold text-amber-200")}
          >
            <td className="wrap-anywhere py-0.5 [@container_panel_(max-height:300px)]:py-0 max-[359px]:py-0">
              {result.ranks[seat]}등 {name(seat)}
              {view.bankrupt.includes(seat) ? " (파산)" : ""}
              {view.resigned === seat ? " (기권)" : ""}
            </td>
            <td className="text-right">{result.scores[seat]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * 가운데 버린 더미. 치면 "원카드!"(docs/43 3-1). 판 상태와 상관없이 늘 같은 모습이다(docs/42 4-3):
 * 두 장일 때 반짝이거나 "외치지 않음"을 보이지 않는다. 누르기 시작한 순간 화면에 그려진 판 번호를 `seen`으로 보낸다.
 * 맨 위 카드는 날아오는 연출 없이 바로 그린다(그린 프레임 시각이 곧 자극을 보인 시각이다)
 */
function Pile({
  view,
  width,
  onShout,
  disabled,
}: {
  view: OnecardView;
  width: number;
  onShout: (seen: number, rtMs?: number) => void;
  /** 치지 못한다(판 끝·다시 보기·멈춘 판). 모습은 그대로다 */
  disabled: boolean;
}) {
  // 마지막으로 그린 프레임을 적은 판 번호. 화면 시험이 "이 판을 다 그렸다"를 조건으로 기다린다
  const [shownTurn, setShownTurn] = useState<number | null>(null);
  const { seen } = useStimulusShown(view.turnNo, {
    onShown: (entry) => setShownTurn(entry.stimulus),
  });
  const turnNoRef = useRef(view.turnNo);
  turnNoRef.current = view.turnNo;
  const shoutRef = useRef(onShout);
  shoutRef.current = onShout;
  const overRef = useRef(disabled);
  overRef.current = disabled;
  const [slap, setSlap] = useState(0);
  const [clickOnly] = useState(() => new ClickOnly());
  const press = useRef<ShoutPress | null>(null);
  if (press.current === null)
    press.current = new ShoutPress(realClock, (s, rt) => {
      // 판이 끝난 뒤·다시 보기의 스페이스도 치지 않는다(단추는 `disabled`)
      if (overRef.current) return;
      setSlap((n) => n + 1);
      shoutRef.current(s, rt);
    });
  // `seen`은 대국 내내 같은 함수라 이것도 같다(키 처리기를 다시 걸지 않는다).
  // 누른 순간의 판 번호와 반응 시간(누른 시각 − 그 판을 그린 프레임 시각, 같은 시계, docs/42 17-3)
  const seenAt = useCallback(
    (at: number): [number, number | undefined] => {
      const s = seen(at);
      return s
        ? [s.stimulus, Math.round(s.rtMs)]
        : [turnNoRef.current, undefined];
    },
    [seen],
  );

  useEffect(() => {
    const stop = listenShoutKey(window, {
      // 판이 끝난 뒤와 다시 보기의 Space는 초점을 둔 단추(「다시 하기」·「자동 재생」 등)의 것이다
      off: () => overRef.current,
      shout: (e) => press.current?.key(...seenAt(e.timeStamp)),
    });
    return () => {
      stop();
      press.current?.dispose();
    };
  }, [seenAt]);

  const top = view.pile.at(-1) ?? null;
  const under = view.pile.at(-2) ?? null;
  const release = (e: React.PointerEvent) =>
    press.current?.release(e.pointerId);
  // 판이 끝나면 더미 치기를 끈다(모습은 그대로, 온라인 방은 판 끝에 청구 통로를 닫는다)
  return (
    <button
      type="button"
      aria-label="버린 더미(치면 원카드!)"
      data-pile
      data-turn-no={view.turnNo}
      data-shown-turn={shownTurn ?? undefined}
      disabled={disabled}
      // 포인터 누름은 `clickOnly.handled`로 적지 않는다. 마우스·손가락의 click은 `detail`로 걸러지고, 화면 읽기 도구가 포인터를
      // 짧게 흉내 낸 누름은 누르고 있기(HOLD_MS)를 채우지 못해, 뒤에 온 click으로 쳐야 외침이 된다
      onPointerDown={(e) => {
        if (!mainPress(e)) return;
        press.current?.press(e.pointerId, ...seenAt(e.timeStamp));
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={release}
      // 키로 누른 것은 창이 맡는다: Space는 외침이고 Enter는 고른 카드의 것이다
      onKeyDown={(e) => clickOnly.handledKey(e)}
      onKeyUp={(e) => clickOnly.handledKey(e)}
      onClick={(e) => {
        if (clickOnly.is(e)) press.current?.key(...seenAt(e.timeStamp));
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="relative select-none rounded-xl p-2 outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      style={{ touchAction: "none" }}
    >
      <span
        key={slap}
        className={cn("relative block", slap > 0 && "onecard-slap")}
        style={{ width, height: Math.round(cardHeight(PLAYING_CARD, width)) }}
      >
        {under && (
          <OnecardCardView
            card={under}
            width={width}
            label=""
            className="absolute inset-0 rotate-[-8deg] opacity-80"
          />
        )}
        {top && (
          <OnecardCardView
            card={top}
            width={width}
            className="absolute inset-0"
            label={`맨 위 카드`}
          />
        )}
      </span>
    </button>
  );
}

/** 무대 기준 요소 가운데와 너비 */
function spotOf(el: Element | null, stage: Element): Spot | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0) return null;
  // 무대의 안전 영역 테두리(SAFE_STAGE)만큼 안쪽이 절대 위치의 기준이다
  const s = stage.getBoundingClientRect();
  return {
    x: r.left - s.left - stage.clientLeft + r.width / 2,
    y: r.top - s.top - stage.clientTop + r.height / 2,
    w: r.width,
  };
}

/** 덱과 버린 더미의 자리(가운데 칸은 flex로 놓여 그린 뒤에 잰다) */
function measureTable(stage: Element | null) {
  if (!stage) return null;
  const deck = spotOf(stage.querySelector("[data-deck] > :first-child"), stage);
  const pile = spotOf(stage.querySelector("[data-pile] > span"), stage);
  return deck && pile ? { deck, pile } : null;
}

const sameSpot = (a: Spot, b: Spot) =>
  Math.round(a.x) === Math.round(b.x) &&
  Math.round(a.y) === Math.round(b.y) &&
  Math.round(a.w) === Math.round(b.w);

/**
 * 미션 띠 자리: 막대 바로 아래 가운데. 위쪽 자리 판을 가리면 가로 화면은 그 왼쪽 빈 곳으로 좁히고,
 * 세로 화면은 그 아래로 내린다(하트와 같은 규칙, 자리가 몇이든)
 */
function missionPlace(
  layout: Layout,
  width: number,
  height: number,
  /** 자리 판 아래로 삐져나온 뒷면 부채 높이 */
  fanBelow: number,
) {
  const below = layout.hud.y + layout.hud.h + 8;
  const bandW = Math.min(width * 0.92, 480);
  const bandX = width / 2 - bandW / 2;
  const blocking = layout.seats
    .slice(1)
    .map((s) => s.plate)
    .filter(
      (p) =>
        p.y < below + MISSION_BAND_H &&
        p.x < bandX + bandW &&
        bandX < p.x + p.w,
    );
  if (blocking.length === 0) return { top: below };
  const left = Math.min(...blocking.map((p) => p.x)) - 2 * layout.gutter;
  if (width > height && left >= MISSION_BAND_MIN_W)
    return { top: below, span: { left: layout.gutter, width: left } };
  return { top: Math.max(...blocking.map((p) => p.y + p.h)) + fanBelow + 8 };
}

/** 다시 보기로 그릴 때(공통 `ReplayView`가 위에 막대를 얹는다) */
export interface OnecardReplayProps {
  /** 다른 사람 손패를 앞면으로 펼친다(자리마다 정렬한 패). null이면 뒷면 부채 */
  openHands: readonly (readonly string[])[] | null;
  /** 위에 막대가 있어 그 아래 공간에만 그린다(px) */
  topInset: number;
}

/**
 * 대국 화면. `mission`이 있으면 튜토리얼 미션 띠를 얹는다. `replay`면 누를 수 있는 것(내기·먹기·더미 치기·그만두기)을
 * 끄고, 그 걸음의 말풍선(외침·잡힘·헛외침)을 걸음 동안 남긴다. 버린 더미 맨 위 카드는 평소처럼 바로 그린다
 */
export function OnecardGame({
  onExit,
  onRestart,
  mission,
  replay,
}: {
  onExit: () => void;
  /** 혼자 하기: 같은 설정으로 새 판(게임이 끝났을 때 「다시 하기」) */
  onRestart?: () => void;
  mission?: MissionProps;
  replay?: OnecardReplayProps;
}) {
  const {
    host,
    local,
    notice,
    level,
    events,
    eventSeq,
    seatNames,
    reconnecting,
    hostLeft,
    invalid,
    offlineSeats,
    shoutEvents,
    dealing,
  } = useOnecard();
  const view = useViewAfterHost(onecardKit, useOnecard);
  const fairShuffling = useFairBar((s) => (hostLeft ? null : s.shuffling));
  const submit = useOnecard((s) => s.submit);
  const shout = useOnecard((s) => s.shout);
  const resign = useOnecard((s) => s.resign);
  const clearNotice = useOnecard((s) => s.clearNotice);
  const botNames = useSettings((s) => s.botNames);
  const chatOpen = useChat((s) => s.open);
  const setChatOpen = useChat((s) => s.setOpen);
  const chatUnread = useChat((s) => s.unread);
  const stage = useStageSize<HTMLElement>();
  const fade = useRelayoutFade(stage.width, stage.height);
  const controls = useHandControls();
  const [selected, setSelected] = useState<OnecardCard | null>(null);
  const [seven, setSeven] = useState<OnecardCard | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  // 결과 띠가 떠 있는 동안은 판 끝 결과 상자를 띄우지 않는다(둘이 한꺼번에 뜨지 않게, 고스톱과 같이)
  const [bannerUp, setBannerUp] = useState(false);
  const pointer = useRef<string>("mouse");
  // 손패를 훑거나 끌어 낸 손은 카드 누르기로 치지 않는다(useHandControls가 손을 뗄 때 처리한다)
  const gestured = useRef(false);
  const liveBubbles = useBrief(bubblesOf(events), eventSeq, BUBBLE_MS);
  // 다시 보기는 앞뒤로 넘기며 보므로 그 걸음의 말풍선을 사라지지 않게 둔다
  const bubbles = replay ? bubblesOf(events) : liveBubbles;
  const fx = useCardFlights<OnecardCard>();
  const [table, setTable] = useState<{ deck: Spot; pile: Spot } | null>(null);
  // 나눠 준 뒤 손패가 손패 가운데에서 펼쳐진다(하트·마이티와 같다)
  const spread = useHandSpread(dealing !== null);

  useAutoClear(notice, clearNotice);

  const handKey = view?.hand.join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: 손패가 바뀔 때만 푼다
  useEffect(() => {
    setSelected(null);
    setSeven(null);
  }, [handKey, view?.turn]);

  const me = host?.seat ?? 0;
  const n = view?.rules.players ?? 2;
  const over = view?.phase === "over";
  const result = view?.result ?? null;
  const hand = view
    ? over && result
      ? (result.hands[me] ?? [])
      : view.hand
    : [];
  // 위쪽 자리 판 아래로 나온 뒷면 부채만큼 판 가운데를 내린다(부채 높이는 자리 판으로 정해져 두 번 놓는다)
  const layoutInput: LayoutInput = {
    width: stage.width,
    height: stage.height,
    playerCount: n,
    handCount: Math.max(hand.length, 1),
  };
  const firstLayout =
    view && stage.width > 0 ? computeLayout(layoutInput) : null;
  // 다시 보기에서 모든 패를 펼치면 서로와 가운데 더미를 가리지 않는 자리로 옮긴다(판이 끝나면 평소 자리에 펼친다)
  const openHands = over ? null : replay?.openHands;
  const open =
    firstLayout && openHands
      ? openHandsLayout({
          ...layoutInput,
          fullHand: hand.length,
          counts: Array.from(
            { length: n },
            (_, offset) => openHands[(me + offset) % n]?.length ?? 0,
          ),
          chip: OPEN_CHIP,
          played: false,
        })
      : null;
  const layout =
    open?.layout ??
    (firstLayout
      ? computeLayout({
          ...layoutInput,
          fanHeight: fanCardSize(firstLayout).h,
        })
      : null);
  /** 보낸 행동의 결과(다음 장면이나 거절)를 기다리는 동안은 내 차례로 보이지 않는다. 외침은 막지 않는다 */
  const sent = useSentLock(host, eventSeq, notice, clearNotice);
  // 나눠 주는 동안은 내 차례여도 손패를 내지 않는다(하트 `canActHearts`와 같다)
  const myTurn =
    !replay &&
    view?.phase === "play" &&
    view.turn === me &&
    !dealing &&
    !sent.waiting;
  const playable = new Set(
    (view?.moves ?? []).flatMap((a) => (a.type === "play" ? [a.card] : [])),
  );

  // 덱·버린 더미 자리를 잰다(나눠 주기·다시 섞기 연출이 그 자리에서 돈다)
  useLayoutEffect(() => {
    const next = measureTable(stage.ref.current);
    if (!next) return;
    setTable((old) =>
      old && sameSpot(old.deck, next.deck) && sameSpot(old.pile, next.pile)
        ? old
        : next,
    );
  });

  // 걸음마다 카드 연출을 짠다. 판 상태는 이미 그렸고(맨 위 카드 포함) 연출은 그 위를 지나가는 겉그림이다
  const prev = useRef<{
    hand: readonly OnecardCard[];
    counts: readonly number[];
    layout: Layout | null;
  }>({ hand: [], counts: [], layout: null });
  // biome-ignore lint/correctness/useExhaustiveDependencies: 사건 묶음이 올 때만(eventSeq) 짠다
  useLayoutEffect(() => {
    if (!view || !layout || prefersReducedMotion()) return;
    const measured = measureTable(stage.ref.current);
    if (!measured) return;
    const before = prev.current;
    const fan = fanCardSize(layout);
    const { steps, duration } = planFx(events, {
      me,
      prevHand: before.hand,
      hand: view.hand,
      prevCounts: before.counts,
      deck: measured.deck,
      pile: measured.pile,
      prevHandSpot: (card) => {
        const slot = before.layout?.hand.slots[before.hand.indexOf(card)];
        return slot && before.layout
          ? { x: slot.x, y: slot.y, w: before.layout.hand.card.w }
          : null;
      },
      handSpot: (card) => {
        const slot = layout.hand.slots[view.hand.indexOf(card)];
        return slot ? { x: slot.x, y: slot.y, w: layout.hand.card.w } : null;
      },
      fanSpot: (seat, index, count) => {
        const offset = (seat - me + n) % n;
        if (!layout.seats[offset] || seat === me) return null;
        const at = fanSlot(layout, offset, index, count, fan);
        return { x: at.x, y: at.y, w: fan.w, rotate: at.rotate };
      },
    });
    fx.run(steps, duration);
  }, [eventSeq]);
  // 다음 걸음이 "걸음 전" 손패·장 수·자리로 쓴다(연출 계획 뒤에 고친다)
  useLayoutEffect(() => {
    prev.current = {
      hand: view?.hand ?? [],
      counts: view?.handCounts ?? [],
      layout,
    };
  });
  // 대국이 바뀌면(다시 하기·온라인 방) 남은 연출을 버린다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 대국이 바뀔 때만
  useEffect(() => fx.clear(), [host]);

  const send = (action: Action) => {
    if (submit(action).ok) sent.mark();
  };
  const play = (card: OnecardCard) => {
    setSelected(null);
    if (rankOf(card) === "7") {
      setSeven(card);
      return;
    }
    send({ type: "play", card });
  };
  controls.update({
    stage: stage.ref.current as HTMLDivElement | null,
    hand: hand as unknown as Card[],
    playable:
      myTurn && !seven ? (playable as unknown as ReadonlySet<Card>) : null,
    selected: selected as Card | null,
    setSelected: (card) => setSelected(card as OnecardCard | null),
    canPlay: myTurn && !seven && layout !== null,
    handTop: layout?.hand.top ?? 0,
    cardHeight: layout?.hand.card.h ?? 0,
    play: (card) => play(card as OnecardCard),
    cancel: () => {
      setSelected(null);
      setSeven(null);
    },
  });

  if (!view || !host) return null;
  const levelName = ONECARD_LEVELS.find((l) => l.value === level)?.label ?? "";
  const online = local === null && !replay;
  // 다시 보기: 온라인 판이면 남긴 자리 이름, 혼자 한 판이면 컴퓨터 이름
  const name = (seat: number) =>
    seat === me
      ? "나"
      : online
        ? (seatNames?.[seat] ?? `자리 ${seat + 1}`)
        : (seatNames?.[seat] ?? botName(botNames, (seat - me + n) % n));
  const canDraw = view.moves.some((a) => a.type === "draw");

  /** 마우스는 누르면 바로 내고, 터치는 한 번 겨누고 다시 눌러 낸다 */
  const onCard = (card: OnecardCard) => {
    const touch = pointer.current === "touch" || pointer.current === "pen";
    pointer.current = "mouse";
    if (gestured.current) return;
    if (!myTurn || !playable.has(card)) return;
    if (!touch || selected === card) play(card);
    else setSelected(card);
  };

  let status: string;
  if (view.turn === NO_TURN) status = "";
  else if (result) {
    const rank = result.ranks[me] ?? n;
    if (view.resigned === me) status = "기권했어요.";
    else if (view.retired) status = QUIT_STATUS;
    else status = rank === 1 ? "1등!" : `${rank}등`;
  } else if (view.retired) status = QUIT_STATUS;
  else if (view.phase === "reshuffle") status = "버린 더미를 섞는 중…";
  else if (view.finished.includes(me))
    status = `다 냈어요! ${view.finished.indexOf(me) + 1}등 · 남은 사람을 기다려요.`;
  else if (view.bankrupt.includes(me)) status = "파산했어요 · 남은 판을 봐요.";
  else if (replay && view.phase === "play" && view.turn === me)
    status = view.attack > 0 ? `내 차례 · 공격 +${view.attack}` : "내 차례";
  else if (sent.waiting) status = "보내는 중…";
  else if (myTurn)
    status =
      view.attack > 0
        ? `공격 +${view.attack}! 받아치거나 ${view.attack}장 먹으세요.`
        : playable.size > 0
          ? "내 차례 — 낼 카드를 누르세요."
          : "낼 카드가 없어요. 먹으세요.";
  else status = `${name(view.turn)} 차례…`;

  const ended = events.find(
    (e): e is Extract<GameEvent, { type: "ended" }> => e.type === "ended",
  );
  // 중간에 끝낸 게임(온라인 방 끝내기)은 끝까지 하지 않아 승패로 세지 않는다. 배너는 띄우지 않고 순위는 순위표에 보인다
  const banner: Banner | null =
    ended && !ended.retired
      ? {
          won: ended.result.ranks[me] === 1,
          detail: `${view.resigned === me ? "기권" : `${ended.result.ranks[me]}등`} · 남은 카드 ${ended.result.scores[me]}장`,
        }
      : null;
  const outcome: Outcome | null =
    result && !view.retired ? (result.ranks[me] === 1 ? "win" : "loss") : null;

  const top = view.pile.at(-1) ?? null;
  const changedSuit =
    top !== null && view.suit !== null && suitOf(top) !== view.suit;
  const offsets = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const seatOf = (offset: number) => (me + offset) % n;
  const fanCard = layout ? fanCardSize(layout) : { w: 0, h: 0 };
  const tableCenter: Point = layout
    ? {
        x: layout.center.x + layout.center.w / 2,
        y: layout.center.y + layout.center.h / 2,
      }
    : { x: 0, y: 0 };
  /** 판 끝 패널의 자리(위 막대 바로 아래부터). 결과 띠가 사라진 뒤에 띄운다. 그 전에는 null */
  const endPanel =
    layout && over && !bannerUp
      ? endPanelPlace(layout, {
          top: layout.hud.y + layout.hud.h + layout.gutter,
          stageHeight: stage.height,
          handEmpty: hand.length === 0,
          need: onecardEnd(n),
        })
      : null;
  const canResign = !over && !online && !mission && !replay;
  // 판 가운데 칸: computeLayout의 바닥(center, 위쪽 자리 판 아래 뒷면 부채는 `fanHeight`로 이미 피했다)에서
  // 손패 위 차례 안내를 피한다(낮은 가로 화면에서 겹치지 않게). 카드 크기는 남은 높이에 맞춘다.
  const middle = layout
    ? (() => {
        const c = layout.center;
        const top = c.y;
        const bottom = Math.max(
          top + 70,
          Math.min(c.y + c.h, layout.hand.top - 32),
        );
        const h = bottom - top;
        // 낮으면 무늬 줄·먹기 단추를 버린 더미 오른쪽 세로 줄로 옮겨 높이를 모두 더미에 준다
        const side = h < 200;
        // 버린 더미(위아래 여백 16) + 아래 무늬 줄(약 34)
        const pileW = Math.max(
          44,
          Math.min(
            layout.trick.card.w,
            cardWidth(PLAYING_CARD, h - 16 - (side ? 0 : 34)),
          ),
        );
        // 낮은 가로 화면은 옆으로 늘어놓으므로 폭을 조금 넓힌다(양옆 자리 판은 가장자리에 있다)
        const w = side ? Math.max(c.w, 340) : c.w;
        return { x: c.x + c.w / 2 - w / 2, y: top, w, h, pileW, side };
      })()
    : null;
  const tags = layout && middle ? statusTags(layout, [middle]) : null;
  /** 가운데 칸의 무늬 줄·공격 줄. 낮은 화면은 줄마다 나누고, 그 밖은 모두 한 줄에 잇는다 */
  const middleRow = middle?.side ? "flex items-center gap-1.5" : "contents";
  const drawButton = myTurn && canDraw && (
    <button
      type="button"
      onClick={() => send({ type: "draw" })}
      className={cn(
        "whitespace-nowrap rounded-xl bg-white/15 px-3 font-semibold text-sm hover:bg-white/25",
        middle?.side ? "py-1" : "py-1.5",
      )}
    >
      {view.attack > 0 ? `${view.attack}장 먹기` : "한 장 먹기"}
    </button>
  );

  return (
    <main
      ref={stage.ref}
      data-game="onecard"
      // 받은 외침·잡기·헛외침 사건 수를 자리 순서로(말풍선은 잠깐이라 화면 시험은 이 값을 기다린다)
      data-shouts-by={shoutEvents.join(",")}
      data-my-seat={view.mySeat}
      data-replay={replay ? "" : undefined}
      className={cn(
        "relative h-dvh w-full overflow-hidden text-white",
        SAFE_STAGE,
        ONECARD_BG,
        fade.className,
      )}
      style={
        replay && replay.topInset > 0
          ? {
              ...fade.style,
              marginTop: replay.topInset,
              height: `calc(100dvh - ${replay.topInset}px)`,
            }
          : fade.style
      }
      {...controls.handlers}
      onPointerUpCapture={(e) => {
        controls.handlers.onPointerUpCapture(e);
        gestured.current = controls.gestureMoved();
      }}
      onPointerDownCapture={() => {
        gestured.current = false;
      }}
    >
      {layout && (
        <>
          {/* 위쪽 막대(하트와 같은 자리·모양) */}
          <TableBar
            className="z-[30]"
            rect={layout.hud}
            stacked={layout.orientation === "portrait"}
            title={<span className="font-bold text-sky-300">♣ 원카드</span>}
            info={
              mission
                ? `배우기 · ${mission.title}`
                : `${n}명 · ${view.rules.handSize}장 · ${replay ? "다시 보기" : online ? "친구와" : `컴퓨터(${levelName})`}`
            }
            count={
              <span className="opacity-90">
                나 {view.handCounts[me] ?? 0}장
              </span>
            }
          >
            {online && (
              <button
                type="button"
                onClick={() => setChatOpen(!chatOpen)}
                className={BAR_BUTTON}
              >
                채팅
                {chatUnread > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] leading-4">
                    {chatUnread}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className={BAR_BUTTON}
            >
              설정
            </button>
            {canResign && !confirmResign && (
              <button
                type="button"
                onClick={() => setConfirmResign(true)}
                className={BAR_BUTTON}
              >
                기권
              </button>
            )}
            {/* 위험한 「기권」과 붙지 않게 사이를 띄운다(넓힌 누르는 자리끼리 겹치지 않게) */}
            <button
              type="button"
              onClick={onExit}
              className={cn(BAR_BUTTON, canResign && !confirmResign && "ml-4")}
            >
              나가기
            </button>
          </TableBar>

          {/* 남의 손패: 판 동안은 뒷면 부채, 판이 끝나면 펼친 앞면 */}
          {offsets.flatMap((offset) => {
            const seat = seatOf(offset);
            const plate = layout.seats[offset]?.plate;
            if (!plate) return [];
            const revealed = result?.hands[seat] ?? replay?.openHands?.[seat];
            if (revealed) {
              if (revealed.length === 0) return [];
              return [
                <OpenHand
                  key={`open-${seat}`}
                  owner={name(seat)}
                  cards={revealed}
                  rect={
                    open?.boxes[offset] ?? {
                      ...plate,
                      y: plate.y + plate.h + 4,
                    }
                  }
                  renderCard={(card) => (
                    <CardChip card={card} short {...openCardChip(card)} />
                  )}
                />,
              ];
            }
            if (dealing) return [];
            const count = view.handCounts[seat] ?? 0;
            return [
              <span
                key={`fan-${seat}`}
                role="img"
                aria-label={`${name(seat)} 뒷면 ${count}장`}
              >
                {Array.from({ length: count }, (_, i) => {
                  const at = fanSlot(layout, offset, i, count, fanCard);
                  return (
                    <OnecardCardView
                      // biome-ignore lint/suspicious/noArrayIndexKey: 뒷면은 순서가 곧 정체다
                      key={i}
                      card={null}
                      width={fanCard.w}
                      label=""
                      className="absolute top-0 left-0 transition-transform duration-300"
                      style={{
                        zIndex: 1 + i,
                        // 덱에서 날아오는 중인 카드는 내려앉을 때까지 가린다
                        ...(fx.isHidden(fanFlipId(seat, i))
                          ? { opacity: 0 }
                          : {}),
                        transform: `translate(${at.x - fanCard.w / 2}px, ${at.y - fanCard.h / 2}px) rotate(${at.rotate}deg)`,
                      }}
                    />
                  );
                })}
              </span>,
            ];
          })}

          {/* 자리 판 */}
          {offsets.map((offset) => {
            const seat = seatOf(offset);
            const plate = layout.seats[offset]?.plate;
            return plate ? (
              <OnecardSeatPlate
                key={seat}
                view={view}
                seat={seat}
                name={name(seat)}
                bubble={bubbles.get(seat)}
                rect={plate}
                gathered={open?.gathered ?? false}
                offline={offlineSeats.includes(seat)}
                tagPlace={tags?.places[offset] ?? "above"}
                shortTag={!tags?.full}
              />
            ) : null;
          })}

          {/* 판 가운데: 더미(먹기)·버린 더미(치면 원카드!)·맞출 무늬·공격·방향 */}
          <section
            aria-label="가운데"
            className={cn(
              "absolute z-[40] flex items-center justify-center",
              middle?.side ? "flex-row gap-2" : "flex-col gap-1.5",
            )}
            style={{
              left: (middle?.x ?? 0) - layout.gutter,
              top: middle?.y ?? 0,
              width: (middle?.w ?? 0) + 2 * layout.gutter,
              height: middle?.h ?? 0,
            }}
          >
            <div
              className={cn(
                "flex items-center",
                middle?.side ? "gap-2" : "gap-3",
              )}
            >
              <div className="flex flex-col items-center gap-1" data-deck>
                <OnecardCardView
                  card={null}
                  width={Math.round(
                    (middle?.pileW ?? 0) * (middle?.side ? 0.55 : 0.7),
                  )}
                  label={`가져올 더미 ${view.deckCount}장`}
                />
                {/* 배우기·규칙과 같은 이름. 「더미」만 쓰면 「버린 더미를 치세요」에서 이쪽을 치기 쉽다 */}
                <span className="whitespace-nowrap text-center text-white/70 text-xs tabular-nums">
                  가져올 더미{" "}
                  {/* 옆으로 늘어놓는 좁은 화면은 장수를 아랫줄로 내려 폭을 아낀다 */}
                  <span className={middle?.side ? "block" : undefined}>
                    {view.deckCount}장
                  </span>
                </span>
                {!middle?.side && drawButton}
              </div>
              <Pile
                view={view}
                width={Math.round(middle?.pileW ?? 0)}
                onShout={shout}
                disabled={over || replay !== undefined || view.turn === NO_TURN}
              />
            </div>
            <div
              className={cn(
                "flex gap-1.5 text-xs",
                middle?.side
                  ? // 공격 표시와 단추가 들고 나도 더미가 옆으로 움직이지 않게 가장 넓을 때의 폭을 비워 둔다
                    "w-36 shrink-0 flex-col items-start gap-[3px] whitespace-nowrap"
                  : "flex-wrap items-center justify-center",
              )}
            >
              <div className={middleRow}>
                <SuitChip suit={view.suit} />
                {changedSuit && (
                  <span className="text-white/70" data-changed-suit>
                    7로 바뀜
                  </span>
                )}
              </div>
              <div className={middleRow}>
                {view.attack > 0 && (
                  <span
                    data-attack={view.attack}
                    className="rounded-full bg-rose-600 px-2 py-0.5 font-black"
                  >
                    공격 +{view.attack}
                  </span>
                )}
                <span className="text-white/70" data-direction={view.direction}>
                  {view.direction === 1 ? "↻ 순서대로" : "↺ 거꾸로"}
                </span>
              </div>
              {middle?.side && drawButton}
            </div>
          </section>

          {/* 판 끝: 결과·순위표·다시 하기 */}
          {endPanel && (
            <div
              className="panel-area absolute z-[200] flex items-end justify-center"
              style={{
                left:
                  tableCenter.x -
                  Math.min(170, stage.width / 2 - layout.gutter),
                width: Math.min(340, stage.width - 2 * layout.gutter),
                top: endPanel.top,
                height: endPanel.height,
              }}
            >
              <div className="flex max-h-full w-full flex-col justify-end">
                <Panel title="판 끝">
                  <RoundOutcome
                    outcome={outcome}
                    status={status}
                    // 가장 좁고 낮은 휴대폰(320×568)에서 다섯 명 순위표와 단추까지 굴리지 않고 다 보이게 줄인다
                    className="[@container_panel_(max-height:300px)]:py-1.5 max-[359px]:px-2 [@container_panel_(max-height:300px)]:[&>p:first-child]:text-xl max-[359px]:[&>p:first-child]:text-xl"
                    summary={
                      result
                        ? `남은 카드 ${result.scores[me]}장 · ${n}명 중 ${result.ranks[me]}등`
                        : undefined
                    }
                  />
                  <RankTable view={view} name={name} />
                  {!mission && !replay && (
                    <PanelButtons>
                      <RoundEndButtons
                        onRestart={online ? undefined : onRestart}
                        onHome={onExit}
                        {...PANEL_BUTTONS}
                      />
                    </PanelButtons>
                  )}
                </Panel>
              </div>
            </div>
          )}

          {/* 손패 바로 위: 차례 안내, 7 무늬 고르기, 터치로 겨눈 카드 내기, 기권 묻기 */}
          {!over && (
            <div
              className="wrap-anywhere pointer-events-none absolute z-[240] flex flex-col items-center justify-end gap-1.5 break-keep"
              style={{
                left: layout.gutter,
                width: stage.width - 2 * layout.gutter,
                bottom: stage.height - layout.hand.top + 4,
              }}
            >
              {seven && myTurn && (
                <SuitPicker
                  onPick={(suit) => {
                    setSeven(null);
                    send({ type: "play", card: seven, suit });
                  }}
                  onCancel={() => setSeven(null)}
                />
              )}
              {confirmResign && canResign && (
                <ResignConfirm
                  onResign={() => {
                    setConfirmResign(false);
                    resign();
                  }}
                  onKeep={() => setConfirmResign(false)}
                  className="pointer-events-auto w-fit rounded-2xl border border-white/15 bg-black/70 px-3 py-2 shadow-2xl backdrop-blur"
                />
              )}
              {myTurn && selected && (
                <button
                  type="button"
                  onClick={() => play(selected)}
                  className="pointer-events-auto rounded-xl bg-amber-300 px-4 py-1.5 font-semibold text-black text-sm shadow"
                >
                  이 카드 내기
                </button>
              )}
              {/* 나눠 주는 동안은 차례 안내를 띄우지 않는다(아직 아무도 둘 수 없다).
                  7의 무늬를 고르는 동안도 「낼 카드를 누르세요」가 무늬 고르기와 어긋나 숨긴다(알림은 보인다) */}
              {(notice || (status && !dealing && !(seven && myTurn))) && (
                <RoundOutcome
                  outcome={null}
                  status={notice ?? status}
                  className={cn(
                    "rounded-full px-3 py-0.5 text-xs shadow [&>p]:min-h-0",
                    notice
                      ? "bg-black"
                      : myTurn
                        ? "animate-pulse bg-amber-400 font-bold text-black"
                        : "bg-black/45",
                  )}
                />
              )}
            </div>
          )}

          {/* 내 손패(하트와 같은 자리·크기, computeLayout의 손패 칸) */}
          <section
            aria-label="내 손패"
            data-turn={myTurn || undefined}
            // 나눠 받은 패가 손패 가운데에서 펼쳐지는 중(화면 시험이 끝나기를 기다린다)
            data-spreading={spread !== "idle" || undefined}
            onPointerDownCapture={(e) => {
              pointer.current = e.pointerType;
            }}
            className="absolute left-0 z-[50]"
            style={{
              top: layout.hand.top,
              width: stage.width,
              height: stage.height - layout.hand.top,
            }}
          >
            {bubbles.get(me) && (
              <BubbleTag
                bubble={bubbles.get(me) as Bubble}
                className="top-0 left-1/2 -translate-x-1/2"
              />
            )}
            {(dealing || endPanel?.onHand ? [] : hand).map((card, i) => {
              const slot = layout.hand.slots[i];
              if (!slot) return null;
              const { w, h } = layout.hand.card;
              const arriving = fx.isHidden(card);
              const at =
                spread === "gathered"
                  ? { x: stage.width / 2, scale: DEALT_SCALE }
                  : { x: slot.x, scale: 1 };
              const lift =
                controls.dragArmed && selected === card ? h * 0.4 : 0;
              const canPlay = myTurn && playable.has(card);
              return (
                <OnecardCardView
                  key={card}
                  card={card}
                  width={w}
                  playable={canPlay}
                  selected={selected === card || seven === card}
                  dim={myTurn && !playable.has(card)}
                  // 끝나거나 멈춘 뒤의 손패는 보기만 한다
                  {...(over || view.turn === NO_TURN
                    ? {}
                    : { onClick: () => onCard(card) })}
                  className="absolute top-0 left-0"
                  style={{
                    zIndex: 10 + i,
                    transform: `translate(${at.x - w / 2}px, ${slot.y - layout.hand.top - h / 2 - lift}px) scale(${at.scale})`,
                    // 낼 수 없는 카드에서 훑기 시작해도 브라우저가 화면 밀기로 끊지 않게 한다
                    ...(myTurn ? { touchAction: "none" } : {}),
                    ...(spread === "spreading"
                      ? {
                          transitionDuration: `${SPREAD_MS}ms`,
                          transitionDelay: `${spreadDelay(i)}ms`,
                        }
                      : {}),
                    ...(arriving
                      ? { opacity: 0, pointerEvents: "none" as const }
                      : {}),
                  }}
                />
              );
            })}
          </section>

          {/* 섞고 나눠 주기(하트와 같은 DealAnimation, 덱 자리에서) · 멘탈 포커로 섞는 동안 */}
          {table &&
            (dealing || (fairShuffling && fairShuffling !== "wait")) && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 z-[245]"
              >
                {dealing ? (
                  <DealAnimation
                    key={dealing.key}
                    center={{ x: table.deck.x, y: table.deck.y }}
                    kind={PLAYING_CARD}
                    width={table.deck.w}
                    targets={Array.from({ length: n }, (_, k) => {
                      const seat = (dealing.first + k) % n;
                      if (seat === me)
                        return {
                          x: stage.width / 2,
                          y: layout.hand.slots[0]?.y ?? layout.hand.top,
                        };
                      const offset = (seat - me + n) % n;
                      if (!layout.seats[offset]) return tableCenter;
                      const at = fanSlot(layout, offset, 0, 1, fanCard);
                      return { x: at.x, y: at.y };
                    })}
                    handSize={dealing.handSize}
                    kittyCount={0}
                    startDelay={0}
                    pattern={onecardDealPattern(dealing.handSize)}
                    shuffleMs={dealing.shuffleMs}
                  />
                ) : (
                  <DeckShuffle kind={PLAYING_CARD} deck={table.deck} />
                )}
              </div>
            )}
          {/* 카드 내기·먹기·다시 섞기 겉그림(판 상태는 이미 그렸다) */}
          <FlightLayer fx={fx} kind={ONECARD_CARD} />

          {mission && (
            <MissionOverlay
              mission={mission}
              {...missionPlace(
                layout,
                stage.width,
                stage.height,
                fanCard.h * FAN_PEEK,
              )}
            />
          )}

          <ResultBanner
            banner={banner}
            seq={eventSeq}
            center={tableCenter}
            stageHeight={stage.height}
            onShowChange={setBannerUp}
          />

          {online && (
            <TableChat
              mySeat={me}
              top={56}
              tone="bg-[#0b1533]/95"
              reconnecting={reconnecting}
              hostLeft={hostLeft}
            />
          )}

          {online && (
            <TableOnlineAlerts
              top={layout.hud.y + layout.hud.h + 4}
              invalid={invalid}
              reconnecting={reconnecting}
              hostLeft={hostLeft}
              onExit={onExit}
            >
              <FairBar me={me} over={over || !!hostLeft} onExit={onExit} />
            </TableOnlineAlerts>
          )}

          {showSettings && (
            <GameSettingsMenu
              onClose={() => setShowSettings(false)}
              tone="bg-[#0b1533]/95"
              rules={online ? ruleListOf(onecardRoom, view.rules) : undefined}
              cards
            />
          )}
        </>
      )}
    </main>
  );
}
