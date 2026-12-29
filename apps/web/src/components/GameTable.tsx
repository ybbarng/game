"use client";

import { heuristicBot } from "@game/mighty-ai";
import {
  type Card,
  countPoints,
  createRng,
  type Decision,
  deckFor,
  isJoker,
  lastTrickIndex,
  type PlayerView,
  type Suit,
  unplayableReason,
} from "@game/mighty-engine";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { effectFor } from "@/game/effects";
import { mightyKit } from "@/game/mighty-kit";
import { mightyResultBanner } from "@/game/result-banner";
import { botName, useCardTheme, useSettings } from "@/game/settings";
import { NO_TURN } from "@/game/stopped-view";
import { canAct, useGame } from "@/game/store";
import {
  cardTipText,
  friendLabel,
  goalSlang,
  jokerCallLabel,
  jokerSuitLabel,
  slangTerms,
  sortHand,
  unplayableText,
} from "@/game/terms";
import { playUiCue } from "@/game/ui-sound";
import { useViewAfterHost } from "@/game/view-after-host";
import {
  computeLayout,
  fanCardSize,
  fanSlot as fanSlotOf,
  type Point,
} from "@/layout/compute-layout";
import { endPanelBox, mightyEndFull } from "@/layout/end-panel";
import { openHandsLayout } from "@/layout/open-hands";
import { useStageSize } from "@/layout/stage-size";
import { playedCardRects, statusTags } from "@/layout/status-tags";
import { cn } from "@/lib/cn";
import { subj } from "@/lib/josa";
import { useAutoClear } from "@/lib/use-auto-clear";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";
import { useChatBubbles } from "@/net/use-chat-bubbles";
import { CardArt } from "./card-art/CardArt";
import {
  collectTo,
  DEALT_SCALE,
  DealAnimation,
  PLAYING_CARD,
  spreadDelay,
} from "./card-fx";
import { FairNotices, FairShuffle, FairStatus } from "./FairOverlays";
import { BAR_BUTTON } from "./GameSettingsMenu";
import { GoalText } from "./GoalText";
import { useHandControls } from "./hand-controls";
import { TableOnlineAlerts } from "./OnlineAlerts";
import { OPEN_CHIP, OpenHand } from "./OpenHand";
import { PlayingCard } from "./PlayingCard";
import { ElectionPanel } from "./panels/ElectionPanel";
import { ExchangePanel } from "./panels/ExchangePanel";
import { FriendPanel } from "./panels/FriendPanel";
import {
  KillPanel,
  LeadChoicePanel,
  PickPanel,
  RoundResultPanel,
} from "./panels/OtherPanels";
import { ResultBanner } from "./ResultBanner";
import { useRelayoutFade } from "./relayout";
import { Scoreboard } from "./Scoreboard";
import { SeatPlate } from "./SeatPlate";
import { SettingsMenu } from "./SettingsMenu";
import { SuitText } from "./SuitText";
import { SAFE_STAGE } from "./safe-area";
import { TableBar } from "./TableBar";
import { TableChat } from "./TableChat";
import { Term, TermProvider } from "./TermHint";
import { MissionOverlay, type MissionProps } from "./tutorial/MissionOverlay";
import { RichText } from "./tutorial/RichText";

/** 카드 id로 정한 작은 기울기. 같은 판을 다시 그려도 같은 각도다 */
function tilt(card: Card): number {
  let h = 0;
  for (const ch of card) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return (h % 9) - 4;
}

function waitingText(
  view: PlayerView,
  seatName: (s: number) => string,
): string | null {
  if (view.turn === null || view.turn === NO_TURN || view.turn === view.seat)
    return null;
  const who = seatName(view.turn);
  switch (view.phase) {
    case "election":
      return `${who} 공약 생각 중…`;
    case "kill":
      return `${subj(who)} 뺄 사람을 고르는 중…`;
    case "exchange":
      return `${subj(who)} 카드를 고르는 중…`;
    case "friend":
      return `${subj(who)} 프렌드를 정하는 중…`;
    case "pick":
      return `${subj(who)} 카드를 고르는 중…`;
    default:
      return null;
  }
}

export function GameTable({
  onExit,
  onRestart,
  mission,
  hints = false,
  openHands = null,
  topInset = 0,
}: {
  onExit: () => void;
  /** 혼자 하기: 같은 설정으로 새 판(게임이 끝났을 때 「다시 하기」) */
  onRestart?: () => void;
  /** 튜토리얼 미션 목표와 결과 안내 */
  mission?: MissionProps;
  /** 컴퓨터가 추천하는 카드에 빛을 낸다 */
  hints?: boolean;
  /** 다시 보기: 다른 사람 손패를 앞면으로 펼친다(자리마다 정렬한 패) */
  openHands?: readonly (readonly Card[])[] | null;
  /** 다시 보기: 위에 막대가 있어 그 아래 공간에만 그린다(px) */
  topInset?: number;
}) {
  const insetStyle =
    topInset > 0
      ? { marginTop: topInset, height: `calc(100dvh - ${topInset}px)` }
      : undefined;
  const stage = useStageSize();
  const fade = useRelayoutFade(stage.width, stage.height);
  const theme = useCardTheme();
  const hostLeft = useGame((s) => s.hostLeft);
  const view = useViewAfterHost(mightyKit, useGame);
  const shownTrick = useGame((s) => s.shownTrick);
  const collecting = useGame((s) => s.collecting);
  const dealing = useGame((s) => s.dealing);
  const seatNames = useGame((s) => s.seatNames);
  const reconnecting = useGame((s) => s.reconnecting);
  const offlineSeats = useGame((s) => s.offlineSeats);
  const queue = useGame((s) => s.queue);
  const events = useGame((s) => s.events);
  const seq = useGame((s) => s.seq);
  const busy = useGame((s) => s.busy);
  const startMoney = useGame((s) => s.roundStartMoney);
  const beforeTrick = useGame((s) => s.beforeTrick);
  const roundResult = useGame((s) => s.roundResult);
  const notice = useGame((s) => s.notice);
  const submit = useGame((s) => s.submit);
  const clearNotice = useGame((s) => s.clearNotice);

  const [discards, setDiscards] = useState<Card[]>([]);
  const [selected, setSelected] = useState<Card | null>(null);
  const controls = useHandControls();
  const { dragArmed } = controls;
  const [hovered, setHovered] = useState<Card | null>(null);
  const cardTipOn = useSettings((s) => s.cardTip);
  // 은어 보기를 바꾸면 문구를 다시 그린다(문구 함수는 terms.ts가 설정을 따라간다).
  useSettings((s) => s.slangTerms);
  const speedSetting = useSettings((s) => s.speed);
  const botNames = useSettings((s) => s.botNames);
  const network = useGame((s) => s.network);
  const invalid = useGame((s) => s.invalid);
  const incident = useFairBar((s) => s.incident);
  const shuffling = useFairBar((s) => (hostLeft ? null : s.shuffling));
  const fair = useFairBar((s) => s.fair);
  const endGame = useFairBar((s) => s.endGame);
  const endVote = useFairBar((s) => s.endVote);
  const voteEnd = useFairBar((s) => s.voteEnd);
  const chatUnread = useChat((s) => s.unread);
  const chatOpen = useChat((s) => s.open);
  const setChatOpen = useChat((s) => s.setOpen);
  const recentChat = useChatBubbles();
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [choosing, setLeadChoice] = useState<{
    card: Card;
    kind: "jokerSuit" | "jokerCall";
  } | null>(null);

  // 나눠 주고 남은 바닥 카드 수. 주공이 가져가면 0이 되므로 이번 판에 마지막으로 본 수를 기억한다.
  const floorMemo = useRef({ round: -1, count: 0 });
  if (view && view.kittyCount > 0)
    floorMemo.current = { round: view.roundNumber, count: view.kittyCount };

  // 바닥 카드를 받기 전 손패를 기억해 두었다가 새로 들어온 카드에 표를 단다.
  const beforeKitty = useRef<{ round: number; hand: Card[] } | null>(null);
  // 바닥 카드를 고르는 동안 손패 카드 자리를 기억했다가, 버린 카드가 그 자리에서 빠져나가게 한다.
  const exchangeSlots = useRef(new Map<Card, Point>());
  // 바닥 카드를 받기 전 단계(고르기·선거·죽이기)에서만 기억한다. 같은 판 번호로 묻기부터 다시 시작하는 장면(배우기 미션
  // 다시 하기)에서 앞에서 묻은 카드를 바닥에서 온 카드로 잘못 보지 않게 한다.
  if (
    view &&
    (view.phase === "pick" ||
      view.phase === "election" ||
      view.phase === "kill")
  )
    beforeKitty.current = { round: view.roundNumber, hand: view.hand };

  // 단계가 바뀌면 손패에서 고르던 것을 비운다.
  const phaseKey = `${view?.roundNumber}-${view?.phase}-${view?.trickIndex}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만 비운다
  useEffect(() => {
    // 원작처럼 바닥 카드에서 들어온 카드는 처음부터 버릴 카드로 골라 들어 올려 둔다.
    const before = beforeKitty.current;
    const decision = view?.decision;
    if (
      view?.phase === "exchange" &&
      decision?.kind === "exchange" &&
      before?.round === view.roundNumber
    ) {
      const fresh = view.hand.filter((c) => !before.hand.includes(c));
      setDiscards(fresh.length === decision.discardCount ? fresh : []);
    } else {
      setDiscards([]);
    }
    setSelected(null);
    setLeadChoice(null);
  }, [phaseKey]);

  useAutoClear(notice, clearNotice);

  if (!view)
    return (
      <div
        ref={stage.ref}
        className={cn("h-dvh w-full", SAFE_STAGE)}
        style={insetStyle}
      />
    );

  const { rules } = view;
  const n = rules.playerCount;
  const myIndex = view.order.indexOf(view.seat);
  const offsetOf = (seat: number) =>
    (view.order.indexOf(seat) - myIndex + n) % n;
  // 온라인 대전은 대기실 이름을, 혼자 할 때는 앉은 순서대로 컴퓨터 이름(설정 또는 기본)을 쓴다.
  const seatName = (seat: number) =>
    seat === view.seat
      ? "나"
      : (seatNames?.[seat] ?? botName(botNames, offsetOf(seat)));
  const kiruda = view.goal?.kiruda ?? null;
  const hand = sortHand(view.hand, rules, kiruda);
  const freshCards =
    view.phase === "exchange" && beforeKitty.current?.round === view.roundNumber
      ? new Set(hand.filter((c) => !beforeKitty.current?.hand.includes(c)))
      : null;

  const layoutInput = {
    width: stage.width,
    height: stage.height,
    playerCount: n,
    handCount: hand.length,
  };
  // 다시 보기에서 모든 패를 펼치면 서로 가리지 않는 자리로 옮긴다. 판이 끝나면 평소 자리다. 도중에 그만둔 게임은 패가
  // 남아 있지만 결과 상자가 뜨니 펼치지 않는다
  const fullHand = n === 2 ? 13 : 10;
  const ended = view.phase === "roundEnd" || view.phase === "gameOver";
  const open =
    !ended && openHands?.some((cards) => cards.length > 0) && stage.width > 0
      ? openHandsLayout({
          ...layoutInput,
          fullHand,
          counts: view.order.map((_, offset) => {
            const seat = view.order[(myIndex + offset) % n] as number;
            if (view.dead.includes(seat)) return 0;
            return Math.max(fullHand, openHands[seat]?.length ?? 0);
          }),
          chip: OPEN_CHIP,
          played: true,
        })
      : null;
  const layout =
    open?.layout ?? (stage.width > 0 ? computeLayout(layoutInput) : null);

  const acting = canAct({ queue, view, shownTrick, dealing });
  const decision: Decision | null = acting ? view.decision : null;
  const playable = decision?.kind === "play" ? new Set(decision.cards) : null;
  // 낼 수 없게 되면(판이 멈추거나 방장이 나감) 고르던 창도 닫는다
  const leadChoice = playable ? choosing : null;
  const exchanging = decision?.kind === "exchange";
  // 튜토리얼 실전에서는 컴퓨터가 같은 자리라면 낼 카드·버릴 카드를 알려 준다.
  const hintAction =
    hints && (decision?.kind === "play" || decision?.kind === "exchange")
      ? heuristicBot.decide(view, createRng(view.trickIndex))
      : null;
  const hintCards = new Set<Card>(
    hintAction?.type === "play"
      ? [hintAction.card]
      : hintAction?.type === "exchange"
        ? hintAction.discard
        : [],
  );

  const act = (action: Parameters<typeof submit>[0]) => {
    const result = submit(action);
    if (result.ok) {
      setSelected(null);
      setLeadChoice(null);
    }
  };

  const playCard = (card: Card) => {
    if (decision?.kind !== "play") return;
    if (decision.leading && isJoker(card)) {
      setLeadChoice({ card, kind: "jokerSuit" });
      return;
    }
    if (decision.jokerCallCard === card) {
      setLeadChoice({ card, kind: "jokerCall" });
      return;
    }
    act({ type: "play", card, slot: hand.indexOf(card) });
  };

  controls.update({
    stage: stage.ref.current,
    hand,
    playable,
    selected,
    setSelected,
    canPlay:
      decision?.kind === "play" && leadChoice === null && layout !== null,
    handTop: layout?.hand.top ?? 0,
    cardHeight: layout?.hand.card.h ?? 0,
    play: playCard,
    cancel: () => {
      setLeadChoice(null);
      setSelected(null);
    },
  });

  const onCardActivate = (card: Card, pointerType: string) => {
    // 훑거나 끈 것은 손을 뗄 때 따로 처리한다(useHandControls).
    if (controls.gestureMoved()) return;
    if (exchanging && decision?.kind === "exchange") {
      // 원작은 버릴 카드를 고를 때 카드받기 소리를 냈다.
      playUiCue("pickCard");
      setDiscards((d) =>
        d.includes(card)
          ? d.filter((c) => c !== card)
          : d.length < decision.discardCount
            ? [...d, card]
            : d,
      );
      return;
    }
    if (!playable?.has(card)) {
      const reason = unplayableReason(
        { rules, kiruda: kiruda ?? "NT", trickIndex: view.trickIndex },
        view.hand,
        {
          cards: view.trick?.plays.map((p) => p.card) ?? [],
          jokerSuit: view.trick?.jokerSuit ?? null,
          jokerCalled: view.trick?.jokerCalled ?? false,
        },
        card,
      );
      useGame.setState({
        notice: reason ? unplayableText(reason) : "지금 낼 수 없는 카드예요.",
      });
      playUiCue("invalid");
      return;
    }
    // 터치는 두 단계: 골라서 들어 올린 뒤 다시 눌러 낸다.
    if (pointerType === "touch" && selected !== card) {
      setSelected(card);
      return;
    }
    playCard(card);
  };

  // 트릭 도중에 그만둔 게임은 엔진에 낸 카드가 남아 있다. 결과 패널 자리이니 판에서 치운다
  const trick = shownTrick ?? (view.phase === "gameOver" ? null : view.trick);
  // 카드 툴팁은 카드를 낼 때만, 혼자 할 때만 보여 준다(원작도 네트워크 게임에서는 끈다).
  const tipCard =
    cardTipOn && !network && view.phase === "play"
      ? (hovered ?? selected)
      : null;
  const tipIndex = tipCard ? hand.indexOf(tipCard) : -1;
  const tipSlot = tipIndex >= 0 ? (layout?.hand.slots[tipIndex] ?? null) : null;
  const playedCards = new Set<Card>([
    ...view.tricks.flatMap((t) => t.plays.map((p) => p.card)),
    ...(view.trick?.plays.map((p) => p.card) ?? []),
  ]);
  const trickPlays = trick?.plays ?? [];
  const pointsTaken = view.tricks.reduce(
    (sum, t) => sum + countPoints(t.plays.map((p) => p.card)),
    0,
  );
  const plateCenter = (seat: number): Point => {
    if (!layout) return { x: 0, y: 0 };
    const s = layout.seats[offsetOf(seat)];
    if (!s) return { x: 0, y: 0 };
    return offsetOf(seat) === 0
      ? s.anchor
      : { x: s.plate.x + s.plate.w / 2, y: s.plate.y + s.plate.h / 2 };
  };

  // 다른 사람 손패는 자리 판 뒤에 뒷면으로 펼쳐 둔다. 마주 앉아 보므로 그 사람의 왼쪽 끝이 내 쪽에서는 오른쪽 끝이다.
  const fanCard = layout ? fanCardSize(layout) : { w: 0, h: 0 };
  const tags = layout
    ? statusTags(layout, playedCardRects(layout))
    : { full: true, places: [] };
  const fanSlot = (seat: number, index: number, count: number) =>
    layout
      ? fanSlotOf(layout, offsetOf(seat), index, count, fanCard)
      : { x: 0, y: 0, rotate: 0 };
  // 이번에 받은 진행에서 누가 손패 몇 번째 카드를 냈는가
  if (view.phase === "exchange" && layout) {
    exchangeSlots.current = new Map(
      hand.map((card, i) => [card, layout.hand.slots[i] as Point]),
    );
  }
  const playedSlots = new Map<Card, number>();
  for (const e of events)
    if (e.type === "played" && e.slot !== null) playedSlots.set(e.card, e.slot);

  const effect = effectFor(view, events, seatName);
  const banner = roundResult
    ? mightyResultBanner(roundResult.view, roundResult.events, startMoney)
    : null;
  // 이긴 카드를 모으는 동안 자리 판의 점수 카드·돈은 그 트릭 전 값을 보인다.
  const plateView = beforeTrick ?? view;
  const effectCards = effect?.cards ?? null;
  const bigEffect = Boolean(effect?.cards || effect?.lines);

  /** 4초 안에 그 자리에서 한 말 */
  const chatBubble = (seat: number): string | null => {
    const text = network ? recentChat(seat) : null;
    return text === null ? null : `💬 ${text}`;
  };

  /** 마지막에 부른 공약. `short`면 은어를 빼 좁은 자리에 들게 한다 */
  const lastBid = (seat: number, short = false): ReactNode => {
    if (view.phase !== "election") return null;
    const entry = [...view.election.log].reverse().find((e) => e.seat === seat);
    if (!entry) return null;
    if (!entry.bid) return "포기";
    return <GoalText goal={entry.bid} playerCount={n} short={short} />;
  };

  // 세로 화면은 패널이 양옆 자리 판을 가리지 않게 자리 판 아래부터 손패 위까지 쓴다.
  const panelArea = (() => {
    if (!layout) return { left: 0, width: 0, top: 0, bottom: 0 };
    // 판이 끝나 손패가 비면 손패 자리까지 패널이 쓴다.
    const handTop = hand.length === 0 ? stage.height : layout.hand.top;
    const cx = layout.center.x + layout.center.w / 2;
    const half =
      Math.min(
        Math.max(layout.center.w, 340),
        stage.width - 2 * layout.gutter,
      ) / 2;
    const plates = layout.seats.slice(1).map((s) => s.plate);
    if (layout.orientation === "landscape") {
      // 가로 화면도 패널이 맞은편 자리 판을 덮지 않게 그 아래에서 시작하고, 아래로는 손패 위까지 쓴다.
      const above = plates.filter(
        (p) =>
          p.x < cx + half && cx - half < p.x + p.w && p.y < layout.center.y,
      );
      const top = Math.max(
        layout.table.y,
        ...above.map((p) => p.y + p.h + layout.gutter),
      );
      const bottom = handTop - layout.gutter;
      // 눕힌 폰처럼 높이가 모자라면 양옆 자리 판 사이의 빈 곳까지 옆으로 넓힌다.
      let wide = half;
      if (bottom - top < 300) {
        const beside = plates.filter((p) => p.y < bottom && top < p.y + p.h);
        const leftLimit = Math.max(
          layout.gutter,
          ...beside
            .filter((p) => p.x + p.w / 2 < cx)
            .map((p) => p.x + p.w + layout.gutter),
        );
        const rightLimit = Math.min(
          stage.width - layout.gutter,
          ...beside
            .filter((p) => p.x + p.w / 2 >= cx)
            .map((p) => p.x - layout.gutter),
        );
        wide = Math.max(half, Math.min(cx - leftLimit, rightLimit - cx, 300));
      }
      return { left: cx - wide, width: wide * 2, top, bottom };
    }
    const bottom = handTop - layout.gutter;
    const platesBottom = Math.max(...plates.map((p) => p.y + p.h + 24));
    return {
      left: Math.max(layout.gutter, cx - half),
      width: half * 2,
      top: Math.min(platesBottom, bottom - 280),
      bottom,
    };
  })();

  const floorPile =
    floorMemo.current.round === view.roundNumber ? floorMemo.current.count : 0;
  const tableCenter: Point = layout
    ? {
        x: layout.center.x + layout.center.w / 2,
        y: layout.center.y + layout.center.h / 2,
      }
    : { x: 0, y: 0 };
  const effectAt = open?.effectAt ?? tableCenter;
  /** 조커 무늬·조커콜 표시의 자리: 바닥 위. 모든 패를 모아 놓은 배치는 내가 낸 카드 오른쪽 */
  const jokerTagAt = (() => {
    if (!layout) return {};
    const mine = layout.trick.slots[0];
    if (!open?.gathered || !mine)
      return {
        left: tableCenter.x,
        top: layout.center.y - 8,
        transform: "translate(-50%,-100%)",
      };
    const left = mine.x + layout.trick.card.w / 2 + 6;
    return {
      left,
      top: mine.y,
      maxWidth: layout.center.x + layout.center.w - left,
      transform: "translateY(-50%)",
    };
  })();
  const myPile: Point = layout
    ? { x: stage.width / 2, y: layout.hand.slots[0]?.y ?? layout.hand.top }
    : { x: 0, y: 0 };
  // 선부터 차례로 카드를 받는 곳. 다른 사람은 손패 뒷면이 펼쳐질 자리에 쌓인다.
  const beginnerIndex = view.players.indexOf(view.beginner);
  const dealTargets = [
    ...view.players.slice(beginnerIndex),
    ...view.players.slice(0, beginnerIndex),
  ].map((seat) => {
    if (seat === view.seat) return myPile;
    const { x, y } = fanSlot(seat, 0, 1);
    return { x, y };
  });

  const compactHud = layout?.orientation === "portrait";

  const showPanel =
    layout !== null &&
    dealing === null &&
    shownTrick === null &&
    trickPlays.length === 0;
  const showResult =
    showPanel &&
    !busy &&
    (view.phase === "roundEnd" || view.phase === "gameOver");
  /** 패널 자리. 점수가 나온 판 끝은 보통 모양이 다 들지 않으면 촘촘한 모양이 되게 낮춘다 */
  const panelBox =
    showResult && view.result
      ? endPanelBox(
          panelArea.top,
          panelArea.bottom,
          mightyEndFull(
            n,
            view.money.some((m) => m <= 0),
          ),
        )
      : { top: panelArea.top, height: panelArea.bottom - panelArea.top };
  // 모든 패를 모아 놓은 배치는 이 글을 둘 자리가 없다(차례는 자리 판의 빛으로 보인다)
  const waiting = open?.gathered ? null : waitingText(view, seatName);
  /** 차례 안내와 기다림 안내 양옆 빈칸의 가장 좁은 폭. 내 이름표는 손패 위 왼쪽이나 오른쪽 구석에 있다.
   * 손패가 비면 안내가 이름표보다 아래에 떠서 비켜날 일이 없다 */
  const turnGap = { left: 4, right: 4 };
  if (layout && hand.length > 0) {
    const { x, w } = layout.myPlate;
    if (x + w / 2 < stage.width / 2) turnGap.left = x + w + 4;
    else turnGap.right = stage.width - x + 4;
  }

  return (
    <TermProvider>
      <div
        ref={stage.ref}
        className={cn(
          "relative h-dvh w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,#166534_0%,#0a3622_75%)]",
          SAFE_STAGE,
          fade.className,
        )}
        style={{ ...insetStyle, ...fade.style }}
        {...controls.handlers}
      >
        {layout && (
          <>
            {/* HUD */}
            <TableBar
              rect={layout.hud}
              stacked={compactHud}
              title={
                view.goal ? (
                  <Term
                    id={view.goal.kiruda === "NT" ? "noKiruda" : "goal"}
                    className={cn(
                      "font-bold",
                      compactHud ? "text-sm" : "text-base",
                    )}
                  >
                    {/* 두 줄 막대는 은어를 둘째 줄로 보낸다. 「다이아몬드 14 (넷다리)」는 단추 옆에 들지 않는다 */}
                    <GoalText
                      goal={view.goal}
                      playerCount={n}
                      slang={!compactHud}
                    />
                  </Term>
                ) : (
                  <span className="opacity-70">공약 전</span>
                )
              }
              info={
                <>
                  {compactHud &&
                    view.goal &&
                    slangTerms() &&
                    `${goalSlang(view.goal, n)}${view.declarer !== null ? " · " : ""}`}
                  {view.declarer !== null && (
                    <>
                      <Term id="declarer">주공</Term> {seatName(view.declarer)}
                    </>
                  )}
                  {view.friendDeclaration && (
                    <>
                      {" · "}
                      <Term id="friend">
                        <SuitText
                          text={friendLabel(view.friendDeclaration, seatName, {
                            rules,
                            kiruda,
                          })}
                        />
                      </Term>
                      {view.friend !== null && view.friendRevealed
                        ? ` → ${seatName(view.friend)}`
                        : ""}
                    </>
                  )}
                </>
              }
              count={
                shuffling && !dealing && !incident?.halted ? (
                  <FairStatus shuffling={shuffling} />
                ) : (
                  <span className="opacity-80">
                    {view.phase !== "play"
                      ? `${view.roundNumber}판`
                      : n === 2
                        ? // 둘이 하면 점수 카드가 아니라 이긴 턴을 센다
                          `${view.trickIndex + 1}/${lastTrickIndex(rules) + 1}턴`
                        : compactHud
                          ? `${view.trickIndex + 1}/${lastTrickIndex(rules) + 1} · ${20 - pointsTaken}점`
                          : `${view.trickIndex + 1}/${lastTrickIndex(rules) + 1}턴 · 남은 점수 ${20 - pointsTaken}`}
                  </span>
                )
              }
            >
              {network && (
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
              <button
                type="button"
                onClick={() => setShowScoreboard(true)}
                className={BAR_BUTTON}
              >
                점수판
              </button>
              <button type="button" onClick={onExit} className={BAR_BUTTON}>
                나가기
              </button>
            </TableBar>

            {/* 버린 카드: 주공 손패에서 빠져 주공 자리로 빨려 들어간다 */}
            {events.flatMap((e) => {
              if (e.type !== "exchanged") return [];
              if (e.seat === view.seat) {
                return [...exchangeSlots.current]
                  .filter(([card]) => !view.hand.includes(card))
                  .map(([card, from], i) => (
                    <PlayingCard
                      key={`discard-${seq}-${card}`}
                      card={card}
                      width={layout.hand.card.w}
                      height={layout.hand.card.h}
                      from={{ ...from, y: from.y - layout.hand.card.h * 0.2 }}
                      at={{ ...myPile, scale: 0.4, opacity: 0 }}
                      delay={i * 90}
                      duration={600}
                      z={60 + i}
                    />
                  ));
              }
              const count = view.handCounts[e.seat] ?? 0;
              const discarded = floorMemo.current.count;
              return Array.from({ length: discarded }, (_, i) => {
                const from = fanSlot(e.seat, count + i, count + discarded);
                return (
                  <PlayingCard
                    // biome-ignore lint/suspicious/noArrayIndexKey: 뒷면 카드는 순서가 곧 정체다
                    key={`discard-${seq}-${i}`}
                    card={null}
                    width={fanCard.w}
                    height={fanCard.h}
                    from={{ x: from.x, y: from.y }}
                    at={{ ...plateCenter(e.seat), scale: 0.4, opacity: 0 }}
                    rotate={from.rotate}
                    delay={i * 90}
                    duration={600}
                    z={15 + i}
                  />
                );
              });
            })}

            {/* 다른 사람 손패(뒷면). 다시 보기에서 펼치면 `openHandsLayout`이 정한 자리에 칩으로 보인다 */}
            {!dealing &&
              !openHands &&
              view.phase !== "roundEnd" &&
              view.phase !== "gameOver" &&
              layout.seats.slice(1).flatMap((seatLayout) => {
                const seat = view.order[
                  (myIndex + seatLayout.offset) % n
                ] as number;
                if (view.dead.includes(seat)) return [];
                const count = view.handCounts[seat] ?? 0;
                return Array.from({ length: count }, (_, i) => {
                  const at = fanSlot(seat, i, count);
                  return (
                    <PlayingCard
                      // biome-ignore lint/suspicious/noArrayIndexKey: 뒷면 카드는 자리 순서가 곧 정체다
                      key={`fan-${seat}-${i}`}
                      card={null}
                      width={fanCard.w}
                      height={fanCard.h}
                      at={{ x: at.x, y: at.y }}
                      rotate={at.rotate}
                      z={1 + i}
                    />
                  );
                });
              })}

            {openHands &&
              open?.boxes.map((box, offset) => {
                const seat = view.order[(myIndex + offset) % n] as number;
                return box ? (
                  <OpenHand
                    key={`open-${seat}`}
                    owner={seatName(seat)}
                    cards={openHands[seat] ?? []}
                    rect={box}
                  />
                ) : null;
              })}

            {/* 자리 판 */}
            {layout.seats.slice(1).map((seatLayout) => {
              const seat = view.order[
                (myIndex + seatLayout.offset) % n
              ] as number;
              const revealedFriend =
                view.friend === seat && view.friendRevealed;
              // 자리 판 아래 말풍선은 펼친 패를 가린다. 공약하는 동안 비어 있는 점수 카드 줄에 적는다
              const openBid = open ? lastBid(seat, true) : null;
              return (
                <SeatPlate
                  key={seat}
                  {...(openBid
                    ? {
                        extra: (
                          <span
                            data-open-bid
                            className={cn(
                              "shrink-0 rounded px-1 font-bold text-[10px] text-black",
                              view.election.bidder === seat
                                ? "bg-white"
                                : "bg-white/60",
                            )}
                          >
                            {openBid}
                          </span>
                        ),
                      }
                    : {})}
                  seat={seat}
                  rect={seatLayout.plate}
                  name={seatName(seat)}
                  // 나눠 주는 동안은 아직 받지 않은 것으로 센다.
                  handCount={dealing ? 0 : (view.handCounts[seat] ?? 0)}
                  points={plateView.pointPiles?.[seat] ?? null}
                  pointCount={plateView.pointCounts[seat] ?? 0}
                  countsTricks={n === 2}
                  money={plateView.money[seat] ?? 0}
                  declarer={seat === view.declarer}
                  friend={revealedFriend}
                  ruling={seat === view.declarer || revealedFriend}
                  active={
                    view.turn === seat &&
                    view.phase !== "roundEnd" &&
                    view.phase !== "gameOver"
                  }
                  leader={view.phase === "play" && trick?.leader === seat}
                  dead={view.dead.includes(seat)}
                  offline={offlineSeats.includes(seat)}
                  tagPlace={tags.places[seatLayout.offset] ?? "above"}
                  shortTag={!tags.full}
                  waiting={fair}
                  ended={view.phase === "gameOver"}
                  accused={incident?.seat === seat}
                  bubble={open ? null : (chatBubble(seat) ?? lastBid(seat))}
                  bubbleDim={
                    view.phase === "election" && view.election.bidder !== seat
                  }
                  compact={layout.orientation === "portrait" && n >= 6}
                />
              );
            })}
            {/* 내 자리 판: 이름·돈·주공·프렌드 표시·내가 먹은 점수 카드 */}
            <SeatPlate
              mine
              seat={view.seat}
              rect={layout.myPlate}
              name={seatName(view.seat)}
              handCount={view.hand.length}
              points={plateView.pointPiles?.[view.seat] ?? null}
              pointCount={plateView.pointCounts[view.seat] ?? 0}
              countsTricks={n === 2}
              money={plateView.money[view.seat] ?? 0}
              declarer={view.seat === view.declarer}
              friend={view.friend === view.seat && view.friendRevealed}
              ruling={
                view.seat === view.declarer ||
                (view.friend === view.seat && view.friendRevealed)
              }
              active={false}
              leader={view.phase === "play" && trick?.leader === view.seat}
              dead={view.dead.includes(view.seat)}
              bubble={null}
              compact={layout.orientation === "portrait" && n >= 6}
            />

            {/* 카드 무대: 손패와 바닥을 한 배열로 그려야 같은 카드가 손패에서 바닥으로 날아간다 */}
            {dealing && (
              <DealAnimation
                key={dealing.key}
                center={tableCenter}
                kind={PLAYING_CARD}
                width={layout.trick.card.w}
                targets={dealTargets}
                handSize={dealing.handSize}
                kittyCount={view.kittyCount}
                startDelay={dealing.startDelay}
                shuffleMs={dealing.shuffleMs}
              />
            )}
            {/* 바닥 카드: 공약 동안 덱 자리에 두었다가 당선되면 주공에게 간다(원작 OnDeal 10) */}
            {!dealing &&
              floorPile > 0 &&
              (view.phase === "election" ||
                view.phase === "kill" ||
                view.phase === "exchange") &&
              Array.from({ length: floorPile }, (_, i) => (
                <PlayingCard
                  // biome-ignore lint/suspicious/noArrayIndexKey: 뒷면 카드는 순서가 곧 정체다
                  key={`floor-${view.roundNumber}-${i}`}
                  card={null}
                  width={layout.trick.card.w}
                  height={layout.trick.card.h}
                  at={
                    view.phase === "exchange"
                      ? {
                          ...(view.declarer === view.seat ||
                          view.declarer === null
                            ? myPile
                            : plateCenter(view.declarer)),
                          scale: 0.5,
                          opacity: 0,
                        }
                      : { x: tableCenter.x, y: tableCenter.y - i * 0.35 }
                  }
                  z={10 + i}
                  delay={view.phase === "exchange" ? i * 80 : 0}
                  duration={view.phase === "exchange" ? 650 : 300}
                />
              ))}
            {[
              ...(dealing ? [] : hand).map((card, i) => {
                const slot = layout.hand.slots[i] as Point;
                const lifted = discards.includes(card) || selected === card;
                const canPlay = playable?.has(card) ?? false;
                return (
                  <PlayingCard
                    key={card}
                    card={card}
                    width={layout.hand.card.w}
                    height={layout.hand.card.h}
                    at={{
                      x: slot.x,
                      y:
                        slot.y -
                        (lifted
                          ? layout.hand.card.h *
                            (dragArmed && selected === card ? 0.6 : 0.2)
                          : acting
                            ? 0
                            : -layout.hand.card.h * 0.04),
                    }}
                    // 바닥 카드는 가운데에서, 처음 받은 패는 나눠 받은 더미(손패 가운데)에서 펼쳐진다.
                    from={
                      view.phase === "exchange"
                        ? { ...tableCenter, scale: 0.6, opacity: 0 }
                        : { ...myPile, scale: DEALT_SCALE, opacity: 0.6 }
                    }
                    delay={spreadDelay(i)}
                    z={10 + i}
                    dim={
                      (playable !== null && !canPlay) ||
                      (!acting && view.phase === "play")
                    }
                    highlight={discards.includes(card)}
                    hint={hintCards.has(card)}
                    // 들어 올린 채면 표가 필요 없고, 내려놓았을 때만 바닥에서 온 카드임을 알린다.
                    fresh={
                      (freshCards?.has(card) ?? false) &&
                      !discards.includes(card)
                    }
                    interactive={acting && (exchanging || playable !== null)}
                    onActivate={(pointer) => onCardActivate(card, pointer)}
                    onHover={(on) =>
                      setHovered((h) => (on ? card : h === card ? null : h))
                    }
                  />
                );
              }),
              ...trickPlays.map((play, order) => {
                const offset = offsetOf(play.seat);
                const slot = layout.trick.slots[offset] as Point;
                const target =
                  collecting && shownTrick
                    ? plateCenter(shownTrick.winner)
                    : slot;
                return (
                  <PlayingCard
                    key={play.card}
                    card={play.card}
                    width={layout.trick.card.w}
                    height={layout.trick.card.h}
                    at={collecting ? collectTo(target) : target}
                    // 다른 사람 카드는 그 사람 손패에서 실제로 뽑은 자리에서 날아온다.
                    {...(offset === 0
                      ? {}
                      : {
                          from: (() => {
                            const slot = playedSlots.get(play.card);
                            if (slot === undefined)
                              return { ...plateCenter(play.seat), scale: 0.5 };
                            const count = (view.handCounts[play.seat] ?? 0) + 1;
                            const at = fanSlot(play.seat, slot, count);
                            return {
                              x: at.x,
                              y: at.y,
                              scale: fanCard.w / layout.trick.card.w,
                            };
                          })(),
                        })}
                    rotate={tilt(play.card)}
                    z={100 + order}
                    highlight={
                      shownTrick !== null &&
                      !collecting &&
                      play.seat === shownTrick.winner
                    }
                  />
                );
              }),
            ]}

            {/* 조커 무늬 같은 짧은 표시 */}
            {trick?.jokerSuit && trickPlays.length > 0 && (
              <div
                data-joker-tag
                className="wrap-anywhere absolute break-keep rounded-2xl bg-white px-3 py-1 font-bold text-black text-sm shadow"
                style={jokerTagAt}
              >
                <SuitText
                  text={
                    slangTerms()
                      ? jokerSuitLabel(trick.jokerSuit as Suit)
                      : `조커 → ${jokerSuitLabel(trick.jokerSuit as Suit)}`
                  }
                />
                {trick.jokerCalled ? ` · ${jokerCallLabel()}` : ""}
              </div>
            )}
            {trick?.jokerCalled &&
              !trick.jokerSuit &&
              trickPlays.length > 0 && (
                <div
                  data-joker-tag
                  className="wrap-anywhere absolute break-keep rounded-2xl bg-red-500 px-3 py-1 font-bold text-sm shadow"
                  style={jokerTagAt}
                >
                  {jokerCallLabel()}
                </div>
              )}

            {/* 판 가운데 행동 패널 */}
            {(showPanel || leadChoice) && !shuffling && (
              <div
                className="panel-area absolute z-[200] flex items-end justify-center"
                style={{
                  left: panelArea.left,
                  top: panelBox.top,
                  width: panelArea.width,
                  height: panelBox.height,
                }}
              >
                <div className="flex max-h-full w-full flex-col justify-end">
                  {leadChoice ? (
                    <LeadChoicePanel
                      card={leadChoice.card}
                      kind={leadChoice.kind}
                      kiruda={kiruda ?? "NT"}
                      onCancel={() => setLeadChoice(null)}
                      onChoose={(choice) =>
                        act({
                          type: "play",
                          card: leadChoice.card,
                          slot: hand.indexOf(leadChoice.card),
                          ...choice,
                        })
                      }
                    />
                  ) : decision?.kind === "election" ? (
                    <ElectionPanel
                      view={view}
                      decision={decision}
                      seatName={seatName}
                      onSubmit={act}
                    />
                  ) : decision?.kind === "exchange" ? (
                    <ExchangePanel
                      playerCount={n}
                      decision={decision}
                      discards={discards}
                      onSubmit={act}
                    />
                  ) : decision?.kind === "friend" ? (
                    <FriendPanel
                      rules={rules}
                      kiruda={kiruda ?? "NT"}
                      decision={decision}
                      seatName={seatName}
                      onSubmit={act}
                    />
                  ) : decision?.kind === "kill" ? (
                    <KillPanel
                      decision={decision}
                      hand={view.hand}
                      onSubmit={act}
                    />
                  ) : decision?.kind === "pick" ? (
                    <PickPanel faceUp={decision.faceUp} onSubmit={act} />
                  ) : showResult ? (
                    <RoundResultPanel
                      view={view}
                      startMoney={startMoney}
                      seatName={seatName}
                      onSubmit={act}
                      onHome={onExit}
                      onRestart={network ? undefined : onRestart}
                    />
                  ) : waiting ? (
                    <div className="flex">
                      <span
                        className="flex-1"
                        style={{
                          minWidth: Math.max(0, turnGap.left - panelArea.left),
                        }}
                      />
                      <p className="wrap-anywhere break-keep text-center text-sm opacity-80">
                        {waiting}
                      </p>
                      <span
                        className="flex-1"
                        style={{
                          minWidth: Math.max(
                            0,
                            turnGap.right -
                              (stage.width - panelArea.left - panelArea.width),
                          ),
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            {/* 판 끝 승패 문구 */}
            <ResultBanner
              banner={banner}
              seq={roundResult?.key ?? 0}
              center={tableCenter}
              stageHeight={stage.height}
            />

            {/* 효과 글자: 당선, 마이티, 조커콜, 프렌드 공개 등 */}
            {effect && (
              <div
                key={seq}
                data-effect
                className={cn(
                  "wrap-anywhere pointer-events-none absolute z-[250] w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-1/2 break-keep rounded-2xl px-5 py-2 text-center font-black text-2xl shadow-2xl",
                  bigEffect ? "effect-pop-long" : "effect-pop",
                  effect.lines && "px-7 py-3",
                  effect.tone === "gold" &&
                    "bg-gradient-to-b from-amber-200 to-amber-400 text-amber-950",
                  effect.tone === "red" &&
                    "bg-gradient-to-b from-rose-400 to-rose-600 text-white",
                  effect.tone === "info" && "bg-black/75 text-white",
                )}
                style={{
                  left: effectAt.x,
                  // 큰 발표는 진행 속도 설정에 맞춰 머문다.
                  ...(bigEffect
                    ? { animationDuration: `${2800 / speedSetting}ms` }
                    : {}),
                  top: bigEffect
                    ? effectAt.y
                    : showPanel
                      ? Math.max(
                          layout.hud.y + layout.hud.h + 24,
                          panelArea.top - 24,
                        )
                      : layout.center.y + layout.center.h * 0.3,
                }}
              >
                <SuitText text={effect.text} />
                {effect.lines?.map((line) => (
                  <div key={line} className="mt-1 font-bold text-base">
                    <SuitText text={line} />
                  </div>
                ))}
                {effectCards && (
                  <div className="mt-2 flex justify-center gap-0.5">
                    {sortHand(effectCards, rules, null).map((card) => (
                      <div
                        key={card}
                        className="aspect-[5/7]"
                        style={{
                          width: Math.min(
                            56,
                            (stage.width - 64) / effectCards.length - 2,
                          ),
                        }}
                      >
                        <CardArt card={card} theme={theme} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {network && (
              <TableChat
                mySeat={view.seat}
                top={56}
                tone="bg-felt-dark/95"
                reconnecting={reconnecting}
                hostLeft={hostLeft}
              />
            )}
            {showSettings && (
              <SettingsMenu
                rules={view.rules}
                onClose={() => setShowSettings(false)}
                // 혼자 하기 도중에만 게임 전체를 끝낼 수 있다(온라인은 방장 끝내기·투표, 미션·다시 보기는 없음)
                onQuit={
                  network || mission || openHands || view.phase === "gameOver"
                    ? undefined
                    : () => submit({ type: "retire" })
                }
              />
            )}
            {showScoreboard && (
              <Scoreboard
                view={view}
                seatName={seatName}
                onClose={() => setShowScoreboard(false)}
              />
            )}

            {/* 트릭 중간에 내 차례가 오면 손패 위에 알린다 */}
            {acting && decision?.kind === "play" && !leadChoice && !notice && (
              // 화면 가운데에 두되, 내 이름표가 있는 쪽 빈칸은 이름표보다 좁아지지 않아 좁은 화면에서는 옆으로 비켜난다.
              // 그래도 자리가 모자라면 손패를 가리지 않게 위로 두 줄이 된다
              <div
                className="pointer-events-none absolute inset-x-0 z-[240] flex -translate-y-full"
                style={{ top: layout.hand.top - 6 }}
              >
                <span className="flex-1" style={{ minWidth: turnGap.left }} />
                <span className="wrap-anywhere animate-pulse break-keep rounded-2xl bg-amber-400 px-3 py-1 text-center font-bold text-black text-xs shadow">
                  {decision.leading
                    ? "내가 선이에요 — 낼 카드를 고르세요."
                    : "내 차례 — 낼 카드를 고르세요."}
                </span>
                <span className="flex-1" style={{ minWidth: turnGap.right }} />
              </div>
            )}

            {mission && (
              <MissionOverlay
                mission={mission}
                top={layout.hud.y + layout.hud.h + 8}
              />
            )}

            <FairShuffle
              incident={incident}
              shuffling={dealing ? null : shuffling}
              center={tableCenter}
              card={layout.trick.card}
              deckCount={deckFor(rules).length}
            />
            <TableOnlineAlerts
              top={layout.hud.y + layout.hud.h + 4}
              // 게임이 끝나면 손패 자리까지 온 결과 상자의 단추를 가리지 않게 여기에 둔다
              notice={view.phase === "gameOver" ? notice : null}
              invalid={invalid}
              reconnecting={reconnecting}
              hostLeft={hostLeft}
              onExit={onExit}
            >
              <FairNotices
                incident={incident}
                shuffling={dealing ? null : shuffling}
                fair={fair && !hostLeft}
                offlineNames={
                  view.phase === "gameOver"
                    ? []
                    : offlineSeats.map((s) => seatName(s))
                }
                endGame={endGame}
                endVote={endVote}
                voteEnd={voteEnd}
                mySeat={view.seat}
                whoName={(seat) =>
                  seat === view.seat ? "내 자리" : seatName(seat)
                }
                onExit={view.phase === "gameOver" || hostLeft ? null : onExit}
              />
            </TableOnlineAlerts>

            {/* 카드 툴팁: 같은 무늬에서 아직 안 나온 더 높은 카드 */}
            {tipCard && tipSlot && (
              <div
                className="pointer-events-none absolute z-[290] -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/85 px-2 py-1 font-semibold text-xs shadow"
                style={{
                  left: tipSlot.x,
                  top: tipSlot.y - layout.hand.card.h / 2 - 34,
                }}
              >
                <SuitText
                  text={cardTipText(tipCard, rules, kiruda, playedCards)}
                />
              </div>
            )}

            {/* 알림. 화면 낭독기가 새 글을 읽게 바깥 상자는 늘 둔다 */}
            <div role="status">
              {notice && view.phase !== "gameOver" && (
                <div
                  className="wrap-anywhere pointer-events-none absolute z-[300] w-max max-w-[92%] -translate-x-1/2 break-keep rounded-full bg-black px-4 py-1.5 text-center text-sm shadow"
                  style={{ left: stage.width / 2, top: layout.hand.top - 36 }}
                >
                  <RichText text={notice} />
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </TermProvider>
  );
}
