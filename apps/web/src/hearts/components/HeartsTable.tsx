"use client";

import {
  type Decision,
  type PlayerView,
  passTarget,
  QUEEN_OF_SPADES,
  quitMidway,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { useEffect, useState } from "react";
import {
  collectTo,
  DEALT_SCALE,
  DealAnimation,
  PLAYING_CARD,
  spreadDelay,
} from "@/components/card-fx";
import {
  FairNotices,
  FairShuffle,
  FairStatus,
} from "@/components/FairOverlays";
import { BAR_BUTTON, GameSettingsMenu } from "@/components/GameSettingsMenu";
import { useHandControls } from "@/components/hand-controls";
import { TableOnlineAlerts } from "@/components/OnlineAlerts";
import { OPEN_CHIP, OpenHand } from "@/components/OpenHand";
import { PlayingCard } from "@/components/PlayingCard";
import { ActionButton, Panel, PanelButtons } from "@/components/panels/common";
import { ResultBanner } from "@/components/ResultBanner";
import { PANEL_BUTTONS, RoundEndButtons } from "@/components/RoundEndButtons";
import { useRelayoutFade } from "@/components/relayout";
import { ruleListOf } from "@/components/rules/rule-list";
import { SeatPlate } from "@/components/SeatPlate";
import { SuitText } from "@/components/SuitText";
import { SAFE_STAGE } from "@/components/safe-area";
import { TableBar } from "@/components/TableBar";
import { TableChat } from "@/components/TableChat";
import {
  MissionOverlay,
  type MissionProps,
} from "@/components/tutorial/MissionOverlay";
import { RichText } from "@/components/tutorial/RichText";
import { botName } from "@/game/bot-names";
import { QUIT_TITLE } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { useSettings } from "@/game/settings";
import { NO_TURN } from "@/game/stopped-view";
import { playUiCue } from "@/game/ui-sound";
import { useViewAfterHost } from "@/game/view-after-host";
import {
  computeLayout,
  fanCardSize,
  fanSlot as fanSlotOf,
  type Point,
} from "@/layout/compute-layout";
import { endPanelPlace, HEARTS_END } from "@/layout/end-panel";
import { openHandsLayout } from "@/layout/open-hands";
import { useStageSize } from "@/layout/stage-size";
import { playedCardRects, statusTags } from "@/layout/status-tags";
import { cn } from "@/lib/cn";
import { minusOnly, signed } from "@/lib/signed";
import { useAutoClear } from "@/lib/use-auto-clear";
import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";

import { HEARTS_LEVELS } from "../bots";
import { heartsKit } from "../kit";
import { HEARTS_RULE_TEXTS } from "../rule-diffs";
import { useHeartsSettings } from "../settings";
import { canActHearts, HEARTS_DEAL_PATTERN, useHearts } from "../store";
import { directionLabel, sortHearts } from "../terms";
import { ScoreSheet } from "./ScoreSheet";

function tilt(card: Card): number {
  let h = 0;
  for (const ch of card) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return (h % 9) - 4;
}

type PlayDecision = Extract<Decision, { kind: "play" }>;

/** 하트 게임 화면 */
/** 미션 띠의 높이(두 줄일 때) */
const MISSION_BAND_H = 64;
/** 맞은편 자리 옆으로 좁힐 때 이보다 좁으면 읽기 어렵다 */
const MISSION_BAND_MIN_W = 220;

export function HeartsTable({
  onExit,
  onRestart,
  mission,
  openHands = null,
  topInset = 0,
}: {
  onExit: () => void;
  /** 혼자 하기: 같은 설정으로 새 판(게임이 끝났을 때 「다시 하기」) */
  onRestart?: () => void;
  /** 튜토리얼 미션 목표와 결과 안내 */
  mission?: MissionProps;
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
  const hostLeft = useHearts((s) => s.hostLeft);
  const view = useViewAfterHost(heartsKit, useHearts);
  const events = useHearts((s) => s.events);
  const seq = useHearts((s) => s.seq);
  const queue = useHearts((s) => s.queue);
  const shownTrick = useHearts((s) => s.shownTrick);
  const beforeTrick = useHearts((s) => s.beforeTrick);
  const roundResult = useHearts((s) => s.roundResult);
  const collecting = useHearts((s) => s.collecting);
  const dealing = useHearts((s) => s.dealing);
  const busy = useHearts((s) => s.busy);
  const notice = useHearts((s) => s.notice);
  const seatNames = useHearts((s) => s.seatNames);
  const network = useHearts((s) => s.network);
  const reconnecting = useHearts((s) => s.reconnecting);
  const offlineSeats = useHearts((s) => s.offlineSeats);
  const invalid = useHearts((s) => s.invalid);
  const incident = useFairBar((s) => s.incident);
  const shuffling = useFairBar((s) => (hostLeft ? null : s.shuffling));
  const fair = useFairBar((s) => s.fair);
  const endGame = useFairBar((s) => s.endGame);
  const endVote = useFairBar((s) => s.endVote);
  const voteEnd = useFairBar((s) => s.voteEnd);
  const submit = useHearts((s) => s.submit);
  const clearNotice = useHearts((s) => s.clearNotice);
  const botNames = useSettings((s) => s.botNames);
  const level = useHeartsSettings((s) => s.level);
  const setLevel = useHeartsSettings((s) => s.setLevel);
  const chatOpen = useChat((s) => s.open);
  const setChatOpen = useChat((s) => s.setOpen);
  const chatUnread = useChat((s) => s.unread);

  const [passPick, setPassPick] = useState<Card[]>([]);
  // 아직 기록에 들지 않은 내 행동(온라인). 새로고침해도 남아, 넘긴 사람에게 다시 고르라고 하지 않는다.
  const sending = useHearts((s) => s.host)?.sending?.() ?? null;
  // 넘긴 뒤 그 화면이 줄에서 나올 때까지 보일 카드
  const [sentPass, setSentPass] = useState<Card[] | null>(null);
  const [selected, setSelected] = useState<Card | null>(null);
  const [showScores, setShowScores] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const controls = useHandControls();

  const phaseKey = `${view?.roundNumber}-${view?.phase}-${view?.trickIndex}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만 비운다
  useEffect(() => {
    setPassPick([]);
    setSentPass(null);
    setSelected(null);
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

  const me = view.seat;
  const offsetOf = (seat: number) => (seat - me + 4) % 4;
  const seatName = (seat: number) =>
    seat === me
      ? "나"
      : (seatNames?.[seat] ?? botName(botNames, offsetOf(seat)));
  // 넘긴 카드는 모두 고를 때까지 엔진 손패에 남아 있다. 화면에서는 손패에서 빼 따로 보인다.
  const outgoing =
    view.phase === "passing"
      ? (view.myPass ??
        (sending?.type === "pass" ? sending.cards : null) ??
        (queue.length > 0 ? sentPass : null))
      : null;
  const othersPassed = view.passReady.every((ready, s) => ready || s === me);
  const hand = sortHearts(view.hand).filter((c) => !outgoing?.includes(c));
  const layoutInput = {
    width: stage.width,
    height: stage.height,
    playerCount: 4,
    handCount: Math.max(hand.length, 1),
  };
  // 다시 보기에서 모든 패를 펼치면 서로 가리지 않는 자리로 옮긴다. 판이 끝나면 평소 자리다. 도중에 그만둔 게임은 패가
  // 남아 있지만 결과 상자가 뜨니 펼치지 않는다
  const ended = view.phase === "roundEnd" || view.phase === "gameOver";
  const open =
    !ended && openHands?.some((cards) => cards.length > 0) && stage.width > 0
      ? openHandsLayout({
          ...layoutInput,
          fullHand: 13,
          counts: [13, 13, 13, 13],
          chip: OPEN_CHIP,
          played: true,
        })
      : null;
  const layout =
    open?.layout ?? (stage.width > 0 ? computeLayout(layoutInput) : null);

  const acting = canActHearts({ queue, view, shownTrick, dealing });
  const decision = acting ? view.decision : null;
  const playable =
    decision?.kind === "play"
      ? new Set((decision as PlayDecision).cards)
      : null;
  const passing = decision?.kind === "pass" && outgoing === null;
  const halted = view.turn === NO_TURN;
  // 트릭 도중에 그만둔 게임은 엔진에 낸 카드가 남아 있다. 결과 패널 자리이니 판에서 치운다
  const trick = shownTrick ?? (view.phase === "gameOver" ? null : view.trick);
  const trickPlays = trick?.plays ?? [];
  const received = new Set(
    view.phase === "play" && view.trickIndex === 0 ? view.received : [],
  );
  // 받은 카드에는 첫 턴 동안만 "받음" 표를 단다.

  const plateCenter = (seat: number): Point => {
    if (!layout) return { x: 0, y: 0 };
    const s = layout.seats[offsetOf(seat)];
    if (!s) return { x: 0, y: 0 };
    return offsetOf(seat) === 0
      ? s.anchor
      : { x: s.plate.x + s.plate.w / 2, y: s.plate.y + s.plate.h / 2 };
  };
  const fanCard = layout ? fanCardSize(layout) : { w: 0, h: 0 };
  const tags = layout
    ? statusTags(layout, playedCardRects(layout))
    : { full: true, places: [] };
  const fanSlot = (seat: number, index: number, count: number) =>
    layout
      ? fanSlotOf(layout, offsetOf(seat), index, count, fanCard)
      : { x: 0, y: 0, rotate: 0 };
  const playedSlots = new Map<Card, number>();
  for (const e of events)
    if (e.type === "played" && e.slot !== null) playedSlots.set(e.card, e.slot);

  const tableCenter: Point = layout
    ? {
        x: layout.center.x + layout.center.w / 2,
        y: layout.center.y + layout.center.h / 2,
      }
    : { x: 0, y: 0 };
  const effectAt = open?.effectAt ?? tableCenter;
  // 미션 띠는 막대 바로 아래 가운데에 둔다. 맞은편 자리(낸 카드 포함)를 가리면
  // 가로 화면은 그 왼쪽 빈 곳으로 좁히고, 세로 화면은 그 아래로 내린다.
  const missionPlace = (() => {
    if (!layout) return { top: 0 };
    const below = layout.hud.y + layout.hud.h + 8;
    const plate = layout.seats[2]?.plate;
    const slot = layout.trick.slots[2];
    if (!plate || !slot) return { top: below };
    const { w, h } = layout.trick.card;
    const acrossTop = Math.min(plate.y, slot.y - h / 2);
    if (below + MISSION_BAND_H <= acrossTop) return { top: below };
    const width = Math.min(plate.x, slot.x - w / 2) - 2 * layout.gutter;
    if (stage.width > stage.height && width >= MISSION_BAND_MIN_W)
      return { top: below, span: { left: layout.gutter, width } };
    return { top: Math.max(plate.y + plate.h, slot.y + h / 2) + 8 };
  })();
  const myPile: Point = layout
    ? { x: stage.width / 2, y: layout.hand.slots[0]?.y ?? layout.hand.top }
    : { x: 0, y: 0 };
  // 내 왼쪽 사람부터 차례로 받는다.
  const dealTargets = [1, 2, 3, 0].map((offset) => {
    const seat = (me + offset) % 4;
    if (seat === me) return myPile;
    const { x, y } = fanSlot(seat, 0, 1);
    return { x, y };
  });

  const act = (action: Parameters<typeof submit>[0]) => {
    const result = submit(action);
    if (result.ok) {
      setSelected(null);
      setPassPick([]);
      if (action.type === "pass") setSentPass(action.cards);
    }
  };

  const playCard = (card: Card) =>
    act({ type: "play", card, slot: hand.indexOf(card) });
  controls.update({
    stage: stage.ref.current,
    hand,
    playable,
    selected,
    setSelected,
    canPlay: playable !== null && layout !== null,
    handTop: layout?.hand.top ?? 0,
    cardHeight: layout?.hand.card.h ?? 0,
    play: playCard,
    cancel: () => setSelected(null),
  });

  const onCard = (card: Card, pointer: string) => {
    // 훑거나 끈 것은 손을 뗄 때 따로 처리한다(useHandControls).
    if (controls.gestureMoved()) return;
    if (passing && decision?.kind === "pass") {
      playUiCue("pickCard");
      setPassPick((p) =>
        p.includes(card)
          ? p.filter((c) => c !== card)
          : p.length < decision.count
            ? [...p, card]
            : p,
      );
      return;
    }
    if (!playable) return;
    if (!playable.has(card)) {
      const leading = (decision as PlayDecision).leading;
      useHearts.setState({
        notice: leading
          ? view.trickIndex === 0
            ? "첫 턴은 ♣2로 시작해요."
            : "하트가 깨지기 전에는 선일 때 하트를 낼 수 없어요."
          : view.trickIndex === 0
            ? "첫 턴에는 하트와 ♠Q를 낼 수 없어요."
            : "선 무늬를 따라 내야 해요.",
      });
      playUiCue("invalid");
      return;
    }
    if (pointer === "touch" && selected !== card) {
      setSelected(card);
      return;
    }
    playCard(card);
  };

  // 게임 끝 승패 문구. 하트는 판마다 승패가 없어 게임이 끝날 때만 띄운다(누가 그만둬 끝나면 띄우지 않는다).
  // 마지막 트릭을 다 모은 뒤 store가 정한 판 결과로 띄운다.
  const over = roundResult?.events.find((e) => e.type === "gameOver");
  const banner: Banner | null =
    roundResult && over && over.type === "gameOver" && !over.retired
      ? {
          won: over.winners.includes(me),
          detail: `${minusOnly(roundResult.view.scores[me] ?? 0, 0)}점`,
        }
      : null;
  // 이긴 카드를 모으는 동안 점수는 그 트릭 전 값을 보인다.
  const plateView = beforeTrick ?? view;

  // 효과 글자
  const effect = (() => {
    for (const e of events) {
      if (e.type === "played" && e.card === QUEEN_OF_SPADES)
        return { text: `♠Q — ${seatName(e.seat)}`, tone: "red" as const };
      if (e.type === "heartsBroken")
        return { text: "하트가 깨졌어요 ♥", tone: "red" as const };
      if (e.type === "passed")
        return {
          text:
            view.direction === "none"
              ? "이번 판은 넘기지 않아요."
              : `${seatName(
                  view.players.find(
                    (s) => passTarget(s, view.direction) === me,
                  ) ?? me,
                )}에게서 ${view.received.length}장을 받았어요.`,
          tone: "info" as const,
        };
      if (e.type === "roundScored" && e.moonShooter !== null)
        return {
          text: `🌙 문 슛! ${seatName(e.moonShooter)}`,
          tone: "gold" as const,
        };
    }
    return null;
  })();

  const passTo =
    view.direction === "none" ? null : passTarget(me, view.direction);
  const showPanel =
    layout !== null &&
    dealing === null &&
    shownTrick === null &&
    trickPlays.length === 0;
  /** 판 끝 결과 패널의 자리. 결과를 보일 때가 아니면 null */
  const endPanel =
    showPanel &&
    !shuffling &&
    !busy &&
    (view.phase === "roundEnd" || view.phase === "gameOver")
      ? endPanelPlace(layout, {
          top: layout.center.y,
          stageHeight: stage.height,
          handEmpty: hand.length === 0,
          need: HEARTS_END,
        })
      : null;

  return (
    <div
      ref={stage.ref}
      className={cn(
        "relative h-dvh w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,#7f1d1d_0%,#3b0a0a_80%)]",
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
            stacked={layout.orientation === "portrait"}
            title={<span className="font-bold text-red-300">♥ 하트</span>}
            info={
              shuffling && !dealing && !incident?.halted ? (
                <FairStatus shuffling={shuffling} />
              ) : (
                <>
                  {view.roundNumber}판 ·{" "}
                  {view.phase === "passing"
                    ? `넘기기: ${directionLabel(view.direction)}`
                    : view.phase === "play"
                      ? `${view.trickIndex + 1}/13턴${view.heartsBroken ? " · 하트 깨짐" : ""}`
                      : "판 끝"}
                </>
              )
            }
            count={
              <span className="opacity-90">
                나{" "}
                <span
                  className={cn(
                    (plateView.takenPoints[me] ?? 0) > 0 && "text-red-300",
                  )}
                >
                  {minusOnly(plateView.takenPoints[me] ?? 0, 0)}
                </span>
                /{minusOnly(plateView.scores[me] ?? 0, 0)}
              </span>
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
              onClick={() => setShowScores(true)}
              className={BAR_BUTTON}
            >
              점수판
            </button>
            <button type="button" onClick={onExit} className={BAR_BUTTON}>
              나가기
            </button>
          </TableBar>

          {/* 다른 사람 손패(뒷면). 다시 보기에서 펼치면 `openHandsLayout`이 정한 자리에 칩으로 보인다 */}
          {openHands &&
            [1, 2, 3].map((offset) => {
              const seat = (me + offset) % 4;
              const box = open?.boxes[offset];
              return box ? (
                <OpenHand
                  key={`open-${seat}`}
                  owner={seatName(seat)}
                  cards={openHands[seat] ?? []}
                  rect={box}
                />
              ) : null;
            })}
          {!dealing &&
            !openHands &&
            view.phase !== "roundEnd" &&
            view.phase !== "gameOver" &&
            [1, 2, 3].flatMap((offset) => {
              const seat = (me + offset) % 4;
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

          {/* 자리 판 */}
          {[1, 2, 3].map((offset) => {
            const seat = (me + offset) % 4;
            const p = layout.seats[offset]?.plate;
            if (!p) return null;
            const active = view.turn === seat && view.phase === "play";
            const ready = view.phase === "passing" && view.passReady[seat];
            return (
              <SeatPlate
                key={seat}
                seat={seat}
                rect={p}
                name={seatName(seat)}
                handCount={view.handCounts[seat] ?? 0}
                active={active}
                offline={offlineSeats.includes(seat)}
                tagPlace={tags.places[offset] ?? "above"}
                shortTag={!tags.full}
                waiting={fair}
                ended={view.phase === "gameOver"}
                accused={incident?.seat === seat}
                badges={
                  ready && (
                    <span className="shrink-0 rounded bg-emerald-400 px-1 text-[10px] text-black">
                      ✓
                    </span>
                  )
                }
                total={`합 ${minusOnly(plateView.scores[seat] ?? 0, 0)}`}
                extra={
                  <span
                    className={cn(
                      (plateView.takenPoints[seat] ?? 0) > 0
                        ? "text-red-300"
                        : "opacity-50",
                    )}
                  >
                    이번 판 {minusOnly(plateView.takenPoints[seat] ?? 0, 0)}
                  </span>
                }
              />
            );
          })}

          {dealing && (
            <DealAnimation
              key={dealing.key}
              center={tableCenter}
              kind={PLAYING_CARD}
              width={layout.trick.card.w}
              targets={dealTargets}
              handSize={dealing.handSize}
              kittyCount={0}
              startDelay={dealing.startDelay}
              pattern={HEARTS_DEAL_PATTERN}
              shuffleMs={dealing.shuffleMs}
            />
          )}

          {mission && <MissionOverlay mission={mission} {...missionPlace} />}

          <FairShuffle
            incident={incident}
            shuffling={dealing ? null : shuffling}
            center={tableCenter}
            card={layout.trick.card}
            deckCount={52}
          />

          {[
            ...(dealing || endPanel?.onHand ? [] : hand).map((card, i) => {
              const slot = layout.hand.slots[i] as Point;
              const lifted = passPick.includes(card) || selected === card;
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
                          (controls.dragArmed && selected === card ? 0.6 : 0.2)
                        : acting
                          ? 0
                          : -layout.hand.card.h * 0.04),
                  }}
                  from={{ ...myPile, scale: DEALT_SCALE, opacity: 0.6 }}
                  delay={spreadDelay(i)}
                  z={10 + i}
                  dim={
                    (playable !== null && !canPlay) ||
                    (!acting && view.phase === "play")
                  }
                  highlight={passPick.includes(card)}
                  {...(passing ? { pressed: passPick.includes(card) } : {})}
                  fresh={received.has(card) && !lifted}
                  freshLabel="받음"
                  interactive={acting && (passing || playable !== null)}
                  onActivate={(pointer) => onCard(card, pointer)}
                />
              );
            }),
            // 넘긴 카드: 받을 사람 쪽으로 조금 옮겨 모아 둔다. 모든 패를 펼쳤으면 패에 가리지 않게 내가 낸 카드 자리에 둔다
            ...(outgoing && passTo !== null
              ? outgoing.map((card, i) => {
                  const toward = plateCenter(passTo);
                  const { w, h } = layout.trick.card;
                  const mine = open && layout.trick.slots[0];
                  const base = mine
                    ? { x: mine.x + (open.gathered ? w * 0.5 : 0), y: mine.y }
                    : {
                        x: myPile.x + (toward.x - myPile.x) * 0.55,
                        y: myPile.y + (toward.y - myPile.y) * 0.55,
                      };
                  return (
                    <PlayingCard
                      key={card}
                      card={card}
                      width={w}
                      height={h}
                      at={{
                        x: base.x + (i - (outgoing.length - 1) / 2) * w * 0.5,
                        y: base.y,
                      }}
                      z={60 + i}
                      fresh
                      freshLabel="넘김"
                    />
                  );
                })
              : []),
            ...trickPlays.map((play, order) => {
              const offset = offsetOf(play.seat);
              const slot = layout.trick.slots[offset] as Point;
              const target =
                collecting && shownTrick
                  ? plateCenter(shownTrick.winner)
                  : slot;
              const from =
                offset === 0
                  ? undefined
                  : (() => {
                      const s = playedSlots.get(play.card);
                      if (s === undefined)
                        return { ...plateCenter(play.seat), scale: 0.5 };
                      const count = (view.handCounts[play.seat] ?? 0) + 1;
                      const at = fanSlot(play.seat, s, count);
                      return {
                        x: at.x,
                        y: at.y,
                        scale: fanCard.w / layout.trick.card.w,
                      };
                    })();
              return (
                <PlayingCard
                  key={play.card}
                  card={play.card}
                  width={layout.trick.card.w}
                  height={layout.trick.card.h}
                  at={collecting ? collectTo(target) : target}
                  {...(from ? { from } : {})}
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

          {/* 가운데 패널: 넘기기, 판 결과(섞는 동안은 지난 화면이라 숨긴다) */}
          {showPanel && !shuffling && (
            <div
              className="panel-area absolute z-[200] flex items-end justify-center"
              style={{
                left:
                  layout.center.x +
                  layout.center.w / 2 -
                  Math.min(170, stage.width / 2 - layout.gutter),
                width: Math.min(340, stage.width - 2 * layout.gutter),
                top: endPanel?.top ?? layout.center.y,
                height:
                  endPanel?.height ??
                  layout.hand.top - layout.gutter - layout.center.y,
              }}
            >
              <div className="flex max-h-full w-full flex-col justify-end">
                {passing && decision?.kind === "pass" && passTo !== null ? (
                  <Panel
                    title={`${directionLabel(view.direction)}(${seatName(passTo)})에게 넘길 카드 ${decision.count}장`}
                  >
                    <p className="text-center text-xs opacity-70">
                      <RichText
                        text={`높은 카드, ♠Q·♠A·♠K, 높은 하트를 넘기면 좋아요. (${passPick.length}/${decision.count})`}
                      />
                    </p>
                    <ActionButton
                      disabled={passPick.length !== decision.count}
                      onClick={() => act({ type: "pass", cards: passPick })}
                    >
                      넘기기
                    </ActionButton>
                  </Panel>
                ) : outgoing && !othersPassed && !open?.gathered && !halted ? (
                  <p className="text-center text-sm opacity-80">
                    다른 사람이 카드를 고르는 중…
                  </p>
                ) : (view.phase === "roundEnd" || view.phase === "gameOver") &&
                  !busy ? (
                  <RoundPanel
                    view={view}
                    waiting={!hostLeft && !halted}
                    seatName={seatName}
                    onContinue={() => act({ type: "continue" })}
                    onExit={onExit}
                    onRestart={network ? undefined : onRestart}
                  />
                ) : null}
              </div>
            </div>
          )}

          <ResultBanner
            banner={banner}
            seq={roundResult?.key ?? 0}
            center={tableCenter}
            stageHeight={stage.height}
          />

          {effect && (
            <div
              key={seq}
              data-effect
              className={cn(
                "effect-pop wrap-anywhere pointer-events-none absolute z-[250] w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-1/2 break-keep rounded-2xl px-5 py-2 text-center font-black text-xl shadow-2xl",
                effect.tone === "gold" &&
                  "bg-gradient-to-b from-amber-200 to-amber-400 text-amber-950",
                effect.tone === "red" &&
                  "bg-gradient-to-b from-rose-400 to-rose-600 text-white",
                effect.tone === "info" && "bg-black/75 text-white",
              )}
              style={{
                left: effectAt.x,
                top: layout.center.y + layout.center.h * 0.25,
              }}
            >
              <SuitText text={effect.text} />
            </div>
          )}

          {acting && decision?.kind === "play" && !notice && (
            <div
              className="wrap-anywhere pointer-events-none absolute z-[240] w-max max-w-[92%] -translate-x-1/2 animate-pulse break-keep rounded-full bg-amber-400 px-3 py-1 text-center font-bold text-black text-xs shadow"
              style={{ left: stage.width / 2, top: layout.hand.top - 30 }}
            >
              {(decision as PlayDecision).leading
                ? "내가 선이에요 — 낼 카드를 고르세요."
                : "내 차례 — 낼 카드를 고르세요."}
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

          {network && (
            <TableChat
              mySeat={me}
              top={56}
              tone="bg-felt-dark/95"
              reconnecting={reconnecting}
              hostLeft={hostLeft}
            />
          )}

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
              mySeat={me}
              whoName={(seat) => (seat === me ? "내 자리" : seatName(seat))}
              onExit={view.phase === "gameOver" || hostLeft ? null : onExit}
            />
          </TableOnlineAlerts>

          {showSettings && (
            <GameSettingsMenu
              onClose={() => setShowSettings(false)}
              speed
              cards
              rules={ruleListOf(HEARTS_RULE_TEXTS, view.rules)}
              levels={{
                options: HEARTS_LEVELS,
                value: level,
                onChange: setLevel,
              }}
              onQuit={
                network || mission || openHands || view.phase === "gameOver"
                  ? undefined
                  : () => submit({ type: "retire" })
              }
            />
          )}
          {showScores && (
            <ScoreSheet
              names={[0, 1, 2, 3].map(seatName)}
              history={view.history}
              scores={view.scores}
              endScore={view.rules.endScore}
              mySeat={me}
              onClose={() => setShowScores(false)}
            />
          )}
        </>
      )}
    </div>
  );
}

/** 판이 끝났을 때: 이번 판 점수와 합계, 다음 판 */
function RoundPanel({
  view,
  waiting,
  seatName,
  onContinue,
  onExit,
  onRestart,
}: {
  view: PlayerView;
  /** 내가 「다음 판」을 누른 뒤 다른 사람을 기다리는 글을 보일까(방장이 나갔으면 기다릴 것이 없다) */
  waiting: boolean;
  seatName: (seat: number) => string;
  onContinue: () => void;
  onExit: () => void;
  onRestart: (() => void) | undefined;
}) {
  const over = view.phase === "gameOver";
  const retired = quitMidway(view);
  const low = Math.min(...view.scores);
  const winners = view.players.filter((s) => view.scores[s] === low);
  const points = view.roundPoints ?? view.history.at(-1) ?? [];
  return (
    <Panel
      title={
        retired
          ? QUIT_TITLE
          : over
            ? winners.includes(view.seat)
              ? "🏆 이겼어요!"
              : `${winners.map(seatName).join(", ")} 승리`
            : `${view.roundNumber}판 결과`
      }
    >
      {view.moonShooter !== null && (
        <p className="text-center font-bold text-amber-300 text-sm">
          🌙 {seatName(view.moonShooter)}의 문 슛!
        </p>
      )}
      <table className="wrap-normal w-full text-center text-sm tabular-nums">
        <thead>
          <tr className="text-xs opacity-60">
            <th />
            {!retired && <th>이번 판</th>}
            <th>합계</th>
          </tr>
        </thead>
        <tbody>
          {view.players.map((seat) => (
            <tr
              key={seat}
              className={cn(seat === view.seat && "font-bold text-amber-200")}
            >
              <td className="wrap-anywhere text-left">{seatName(seat)}</td>
              {!retired && (
                <td className={cn((points[seat] ?? 0) > 0 && "text-red-300")}>
                  {signed(points[seat] ?? 0, 0)}
                </td>
              )}
              <td>{minusOnly(view.scores[seat] ?? 0, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {over ? (
        <PanelButtons>
          <RoundEndButtons
            onRestart={onRestart}
            onHome={onExit}
            {...PANEL_BUTTONS}
          />
        </PanelButtons>
      ) : view.decision?.kind === "continue" ? (
        <PanelButtons>
          <ActionButton className="w-full" onClick={onContinue}>
            다음 판
          </ActionButton>
        </PanelButtons>
      ) : (
        waiting && (
          <p className="text-center text-xs opacity-70">
            다른 사람을 기다리는 중…
          </p>
        )
      )}
    </Panel>
  );
}
