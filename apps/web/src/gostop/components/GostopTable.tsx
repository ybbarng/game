"use client";

import {
  BAK_NAMES,
  dealSizes,
  type GameEvent,
  type GostopView,
  goThreshold,
  type Settlement,
  SPECIAL_NAMES,
  settlementLines,
} from "@game/gostop-engine";
import { cardOf, MONTH_NAMES, monthOf } from "@game/hwatu";
import { useEffect, useState } from "react";
import { AWAY_LABEL } from "@/components/away-tag";
import { FairBar } from "@/components/FairBar";
import { BoardSettingsButton } from "@/components/GameSettingsMenu";
import { useHandControls } from "@/components/hand-controls";
import { KeepJosa } from "@/components/KeepJosa";
import { BoardOnlineAlerts } from "@/components/OnlineAlerts";
import { ResultBanner } from "@/components/ResultBanner";
import { RoundEndButtons } from "@/components/RoundEndButtons";
import { type Outcome, RoundOutcome } from "@/components/RoundOutcome";
import { ruleListOf } from "@/components/rules/rule-list";
import { SeatPlateFrame } from "@/components/SeatPlate";
import type { MissionProps } from "@/components/tutorial/MissionOverlay";
import { botName } from "@/game/bot-names";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { useSentLock } from "@/game/sent-lock";
import { useSettings } from "@/game/settings";
import { playUiCue } from "@/game/ui-sound";
import { useViewAfterHost } from "@/game/view-after-host";
import { useBarMission } from "@/hwatu/bar-mission";
import {
  HwatuDeal,
  hwatuDealMs,
  useHwatuDealing,
  useHwatuFlights,
} from "@/hwatu/card-fx";
import { HwatuAct, HwatuActions } from "@/hwatu/components/HwatuActions";
import {
  HwatuCapturedButton,
  HwatuCapturedOpen,
  type OpenedSeat,
  useOpenedSeat,
} from "@/hwatu/components/HwatuCapturedOpen";
import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { HwatuFan } from "@/hwatu/components/HwatuFan";
import {
  HwatuCaptured,
  HwatuFloor,
  HwatuHand,
  HwatuPiles,
} from "@/hwatu/components/HwatuLayout";
import { HwatuPlateHead, hwatuPlateClass } from "@/hwatu/components/HwatuPlate";
import {
  HWATU_PRIMARY,
  HWATU_SECONDARY,
  HwatuBoard,
  HwatuEndBox,
  HwatuHud,
  HwatuOnlineNotes,
  HwatuStage,
  HwatuVerifyLines,
} from "@/hwatu/components/HwatuTable";
import { HwatuTotals } from "@/hwatu/components/HwatuTotals";
import {
  type PlateText,
  plateCardWidth,
  plateInset,
  platePlan,
  REVEALED,
} from "@/hwatu/plate-plan";
import {
  endBoxRect,
  type HwatuLayout,
  handStepFor,
  hwatuLayout,
  PPUK_ROOM,
  pilesBeside,
} from "@/hwatu/table-layout";
import type { Rect } from "@/layout/compute-layout";
import { useStageSize } from "@/layout/stage-size";
import { cn } from "@/lib/cn";
import { minusOnly, signed } from "@/lib/signed";
import { useAutoClear } from "@/lib/use-auto-clear";
import { gostopDealCounts, gostopMoves } from "../card-fx";
import { gostopKit } from "../kit";
import { gostopRoom } from "../online";
import { ppukText } from "../ppuk";
import { GOSTOP_LEVELS, useGostopSettings } from "../settings";
import { useGostop } from "../store";

/** 이름 고르기: 온라인은 방 이름, 혼자 하기는 나·컴퓨터 이름 */
export function useSeatName(me: number): (seat: number) => string {
  const seatNames = useGostop((s) => s.seatNames);
  const botNames = useSettings((s) => s.botNames);
  return (seat) =>
    seat === me ? "나" : (seatNames?.[seat] ?? botName(botNames, seat));
}

/**
 * 자리 판(둘러앉은 판의 SeatPlateFrame): 이름, 손패 뒷면, 고·흔들기·뻑, 지금 점수·게임 점수, 먹은 패.
 * 내 자리는 손패가 보이므로 뒷면을 빼고 손패 옆(좁으면 손패 위)에 둔다
 */
function SeatPlate({
  view,
  seat,
  name,
  rect,
  layout,
  opened,
  mine = false,
}: {
  view: GostopView;
  seat: number;
  name: string;
  rect: Rect;
  layout: HwatuLayout;
  opened: OpenedSeat;
  mine?: boolean;
}) {
  const offline = useGostop((s) => s.offlineSeats.includes(seat));
  const turn = view.phase === "play" && view.turn === seat;
  const go = view.goCount[seat] ?? 0;
  const revealed = mine ? [] : (view.revealed[seat] ?? []);
  const lead = `${view.liveScores[seat] ?? 0}점`;
  const text: PlateText = {
    name,
    dealer: view.dealer === seat,
    marks: [
      offline && !mine ? AWAY_LABEL : null,
      go > 0 ? `${go}고` : null,
      view.shakes[seat] ? `흔들 ${view.shakes[seat]}` : null,
      view.ppeok[seat] ? `뻑 ${view.ppeok[seat]}` : null,
    ].filter((t) => t !== null),
    count: mine ? undefined : (view.handCounts[seat] ?? 0),
    lead,
    score: `합 ${minusOnly(view.scores[seat] ?? 0, 0)}`,
    revealed: revealed.length,
  };
  const plan = platePlan(rect.w, text);
  return (
    <SeatPlateFrame
      rect={rect}
      active={turn}
      label={`${name} 자리`}
      className={hwatuPlateClass(plan)}
    >
      <HwatuPlateHead
        plan={plan}
        text={text}
        seat={seat}
        turn={turn}
        revealed={
          revealed.length > 0 && (
            <span className="flex shrink-0" data-revealed={seat}>
              {revealed.map((id, i) => (
                <HwatuCardView
                  key={id}
                  id={id}
                  width={REVEALED.width}
                  {...(i > 0
                    ? { style: { marginLeft: REVEALED.step - REVEALED.width } }
                    : {})}
                />
              ))}
            </span>
          )
        }
        lead={
          <b data-live-score={seat} className="text-amber-200">
            {lead}
          </b>
        }
        score={text.score}
      />
      <HwatuCaptured
        ids={view.captured[seat] ?? []}
        width={Math.min(layout.captured, plateCardWidth(rect.h, plan))}
        label={name}
        fitWidth={rect.w - plateInset(plan.rows)}
        pressable
      />
      <HwatuCapturedButton
        seat={seat}
        name={name}
        opened={opened}
        mine={mine}
      />
    </SeatPlateFrame>
  );
}

/** 지난 걸음 한 줄 요약: 누가 무엇을 내고 무엇을 뒤집었나, 뻑·쪽… */
function lastStepText(
  events: readonly GameEvent[],
  name: (seat: number) => string,
): string | null {
  const parts: string[] = [];
  for (const e of events) {
    if (e.type === "played")
      parts.push(
        `${name(e.seat)}: ${cardOf(e.card).name}${e.shake ? " 흔들기" : ""}`,
      );
    else if (e.type === "bombed")
      parts.push(
        `${name(e.seat)}: ${MONTH_NAMES[monthOf(e.cards[0] as string)]} 폭탄`,
      );
    else if (e.type === "flipOnly") parts.push(`${name(e.seat)}: 뒤집기만`);
    else if (e.type === "flipped") parts.push(`뒤집기 ${cardOf(e.card).name}`);
    else if (e.type === "special") parts.push(`${SPECIAL_NAMES[e.kind]}!`);
    else if (e.type === "stolen")
      parts.push(`${name(e.from)} → ${name(e.to)} 피 한 장`);
    else if (e.type === "go") parts.push(`${name(e.seat)} ${e.count}고!`);
    else if (e.type === "stopped") parts.push(`${name(e.seat)} 스톱!`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** 판 끝 정산 상자: 점수 내역, 박, 자리마다 점수 변화 */
function SettlementBox({
  s,
  name,
  players,
  className,
}: {
  s: Settlement;
  name: (seat: number) => string;
  players: number;
  className?: string;
}) {
  return (
    <section
      aria-label="판 정산"
      className={cn(
        "w-full max-w-xl rounded-2xl border border-white/15 bg-black/40 px-4 py-2 text-sm",
        className,
      )}
    >
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {settlementLines(s).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <ul className="mt-1.5 flex flex-col gap-0.5">
        {Array.from({ length: players }, (_, seat) => {
          const baks = s.baks[seat] ?? [];
          const delta = s.deltas[seat] ?? 0;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: 자리 번호가 곧 정체다
            <li key={seat} className="flex justify-between gap-2">
              <span>
                {name(seat)}
                {baks.length > 0 && (
                  <span className="ml-1 text-rose-300">
                    {baks.map((b) => BAK_NAMES[b]).join("·")}
                  </span>
                )}
                {s.payer === seat && (
                  <span className="ml-1 text-rose-300">(독박)</span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 whitespace-nowrap tabular-nums",
                  delta > 0 && "text-amber-300",
                  delta < 0 && "text-white/70",
                )}
              >
                {signed(delta, 0)}점
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * 물음 창(고·스톱, 고르기, 흔들기·폭탄). 가운데 판부터 아래(`top`부터 `height`)만 덮는다: 답을 정하는 동안에도 상대 자리 판을
 * 눌러 먹은 패를 펼쳐 볼 수 있고(`HwatuCapturedOpen`은 이 위에 뜬다), 그 자리를 누르다가 답 단추를 누를 일이 없다
 */
function Prompt({
  label,
  top,
  height,
  children,
}: {
  label: string;
  top: number;
  height: number;
  children: React.ReactNode;
}) {
  // 눕힌 휴대폰은 자리가 낮아 창을 넓고 낮게 둔다
  const low = height < 240;
  return (
    <div
      className={cn(
        "absolute inset-x-0 z-[240] flex justify-center overflow-y-auto bg-[linear-gradient(transparent,rgb(0_0_0/0.5)_24px)]",
        low ? "p-1.5" : "p-4",
      )}
      style={{ top, height }}
    >
      <div
        role="dialog"
        aria-label={label}
        data-low={low || undefined}
        className={cn(
          "group pop-in wrap-anywhere m-auto flex w-full flex-col items-center break-keep rounded-2xl border border-amber-300/50 bg-[#0a3622] text-center shadow-2xl",
          low ? "max-w-lg gap-1.5 p-2.5" : "max-w-xs gap-3 p-4",
        )}
      >
        {children}
      </div>
    </div>
  );
}

const PRIMARY = HWATU_PRIMARY;
const SECONDARY = HWATU_SECONDARY;

/**
 * 대국 화면. 둘러앉은 판(docs/05 4절, `gostopLayout`): 상대는 맞은편(2인)·위 양옆(3인) 자리 판에 손패 뒷면과
 * 먹은 패를 보이고, 가운데 넓은 판에 더미와 바닥 패를 펼치고, 아래에 내 손패, 그 양옆에 내 자리 판과 단추.
 * 판이 끝나면 결과와 정산을 가운데 판 위에 띄운다
 */
export function GostopTable({
  onExit,
  onRestart,
  mission,
}: {
  onExit: () => void;
  /** 혼자 하기: 같은 설정으로 새 판(게임이 끝났을 때 「다시 하기」) */
  onRestart?: () => void;
  /** 튜토리얼 미션이면 목표 띠를 얹는다 */
  mission?: MissionProps;
}) {
  const {
    host,
    local,
    notice,
    level,
    reconnecting,
    hostLeft,
    invalid,
    events,
    seq,
  } = useGostop();
  const view = useViewAfterHost(gostopKit, useGostop);
  const submit = useGostop((s) => s.submit);
  const undo = useGostop((s) => s.undo);
  const canUndo = useGostop((s) => s.canUndo());
  const clearNotice = useGostop((s) => s.clearNotice);
  const stage = useStageSize();
  const barMission = useBarMission(mission);
  /** 먹은 패를 펼쳐 보는 자리 */
  const started = events.some((e) => e.type === "roundStarted");
  const opened = useOpenedSeat(seq, started);
  const controls = useHandControls<string>();
  const [selected, setSelected] = useState<string | null>(null);
  /** 흔들기·폭탄을 물을 카드 */
  const [asking, setAsking] = useState<string | null>(null);
  /** 보낸 행동의 결과(다음 장면이나 거절)를 기다리는 동안은 결정을 다시 보이지 않는다 */
  const sent = useSentLock(host, seq, notice, clearNotice);
  /** 판 끝 결과 띠가 떠 있는 동안은 결과·정산 상자를 띄우지 않는다(띠가 사라진 뒤 차례로) */
  const [bannerUp, setBannerUp] = useState(false);

  useAutoClear(notice, clearNotice);

  // 새 장면이 오면 고른 카드를 놓는다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 장면 번호가 바뀔 때만 푼다
  useEffect(() => {
    setSelected(null);
    setAsking(null);
  }, [seq]);

  const name = useSeatName(view?.mySeat ?? 0);
  // 카드 연출(docs/05 4.12): 판 시작에 섞어 나눠 주고, 장면마다 낸·뒤집은 카드와 먹은 패를 차례로 옮긴다
  const players = view?.rules.players ?? 2;
  const mySeat = host?.seat ?? 0;
  const dealing = useHwatuDealing(
    seq,
    started,
    view ? hwatuDealMs(gostopDealCounts(view.rules)) : 0,
  );
  const fx = useHwatuFlights({
    stage: stage.ref,
    scene: seq,
    skip: dealing,
    moves: (prev) =>
      gostopMoves(prev, events, (seat) => (seat - mySeat + players) % players),
  });
  const shell = (children: React.ReactNode) => (
    <HwatuStage
      game="gostop"
      background="bg-[radial-gradient(ellipse_at_center,#166534_0%,#0a3622_75%)]"
      mission={barMission.above}
      stageRef={stage.ref}
      fx={fx}
      handlers={controls.handlers}
    >
      {children}
    </HwatuStage>
  );
  if (!view || !host) return null;
  if (stage.width === 0) return shell(null);

  const me = host.seat;
  const n = view.rules.players;
  const others = Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  const online = local === null;
  const layout = hwatuLayout(
    stage.width,
    stage.height,
    n,
    Math.max(dealSizes(view.rules).hand, view.hand.length),
    { missionBar: barMission.bar !== undefined },
  );
  // 행동을 보낸 뒤 다음 장면이 오기 전에는 손패·물음 창·단추를 닫는다(두 번 내기 방지)
  const d = sent.waiting ? null : view.decision;
  const myPlay = d?.kind === "play" ? d : null;
  const levelName = GOSTOP_LEVELS.find((l) => l.value === level)?.label ?? "";
  const result = view.result;
  const ended = view.phase !== "play";

  /** 행동을 보낸다. 받아들여지면 다음 장면이 올 때까지 화면을 잠그고, 고른 카드와 물음 창을 닫는다 */
  const send = (action: Parameters<typeof submit>[0]) => {
    const result = submit(action);
    if (result.ok) {
      sent.mark();
      setSelected(null);
      setAsking(null);
    }
  };
  const play = (card: string, extra?: { shake?: true; bomb?: boolean }) => {
    if (extra?.bomb) send({ type: "bomb", month: monthOf(card) });
    else send({ type: "play", card, ...(extra?.shake ? { shake: true } : {}) });
  };
  /** 고른 카드를 낸다. 흔들기·폭탄이 되면 먼저 묻는다 */
  const commit = (card: string) => {
    if (!myPlay) return;
    const canShake = myPlay.shakeable.includes(card);
    const canBomb = myPlay.bombs.includes(monthOf(card));
    if (canShake || canBomb) setAsking(card);
    else play(card);
  };
  /** 손패를 누른다: 처음엔 고르고(짝 맞는 바닥 강조), 다시 누르면 낸다 */
  const pick = (card: string) => {
    if (!myPlay || controls.gestureMoved()) return;
    if (selected !== card) {
      playUiCue("click");
      setSelected(card);
      return;
    }
    commit(card);
  };
  // 손패 훑기·위로 끌어 내기·←→ Enter(마이티·하트와 같은 손패 조작)
  controls.update({
    stage: stage.ref.current,
    hand: view.hand,
    playable: myPlay && !asking ? new Set(view.hand) : null,
    selected,
    setSelected,
    canPlay: myPlay !== null && asking === null,
    handTop: layout.hand.top,
    cardHeight: layout.hand.card.h,
    play: commit,
    cancel: () => setSelected(null),
  });

  let status: string;
  if (view.phase === "play") {
    if (sent.waiting) status = "보내는 중…";
    else if (d?.kind === "play")
      status = selected
        ? `내 차례 · ${cardOf(selected).name}`
        : d.cards.length === 0
          ? "뒤집기만 하세요."
          : "내 차례 — 낼 카드를 고르세요.";
    else if (d?.kind === "choose") status = "먹을 바닥 카드를 고르세요.";
    else if (d?.kind === "goStop") status = `${d.score}점! 고 또는 스톱`;
    else status = `${name(view.turn)} 차례…`;
  } else if (view.retired || !result) status = QUIT_STATUS;
  else if (result.winner === me)
    status = result.kind === "chongtong" ? "총통으로 이겼어요!" : "이겼어요!";
  else if (result.winner === null) status = "나가리";
  else status = `${name(result.winner)} 승리`;

  // 판이 막 끝난 장면이면 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const endedNow = events.find((e) => e.type === "roundEnded");
  const banner: Banner | null =
    endedNow?.type === "roundEnded" && !mission
      ? {
          won: endedNow.settlement.winner === me,
          ...(endedNow.settlement.winner === null ? { draw: true } : {}),
          detail:
            endedNow.settlement.winner === null
              ? "다음 판 두 배"
              : `${signed(endedNow.settlement.deltas[me] ?? 0, 0)}점`,
        }
      : null;
  const outcome: Outcome | null =
    !ended || !result || view.retired
      ? null
      : result.winner === null
        ? "draw"
        : result.winner === me
          ? "win"
          : "loss";

  const highlightMonth =
    d?.kind === "play" && selected ? monthOf(selected) : null;
  const chooseOptions = d?.kind === "choose" ? d.options : [];
  const pendingCard = view.pending?.card ?? null;
  const pendingFlip =
    view.pending && d?.kind === "choose" && view.pending.flipped;
  const last = lastStepText(events, name);
  const ppuk = ppukText(view.stacks, name, layout);
  const threshold = goThreshold(view.rules);
  const { center, hud } = layout;
  /** 물음 창의 자리 */
  const asked = { top: center.y, height: stage.height - center.y };

  // 결과 상자가 떠 있으면 온라인 알림은 상자 안에 둔다
  const boxed = ended && !bannerUp;
  const alerts = online && (
    <BoardOnlineAlerts
      invalid={invalid}
      reconnecting={reconnecting}
      hostLeft={hostLeft}
      onExit={onExit}
    />
  );
  const outcomeView = (
    <RoundOutcome
      outcome={outcome}
      status={notice ?? status}
      summary={
        result && !view.retired
          ? [me, ...others]
              .map((s) => `${name(s)} ${minusOnly(view.scores[s] ?? 0, 0)}점`)
              .join(" · ")
          : undefined
      }
      {...(ended ? { className: "max-w-md px-4 py-2" } : {})}
    />
  );
  const endButtons = (
    <div className="flex flex-wrap justify-center gap-2">
      {view.phase === "roundEnd" && !view.continued[me] && !hostLeft && (
        <button
          type="button"
          onClick={() => send({ type: "continue" })}
          className={PRIMARY}
        >
          다음 판
        </button>
      )}
      {view.phase === "gameOver" && !mission && (
        <RoundEndButtons
          onRestart={online ? undefined : onRestart}
          onHome={onExit}
          primaryClass={PRIMARY}
          secondaryClass={SECONDARY}
        />
      )}
    </div>
  );

  return shell(
    <>
      <HwatuHud
        rect={hud}
        stacked={layout.orientation === "portrait"}
        title="← 고스톱"
        onExit={onExit}
        mission={barMission.bar}
        online={online}
        mySeat={me}
        reconnecting={reconnecting}
        hostLeft={hostLeft}
        settings={
          <BoardSettingsButton
            useStore={useGostopSettings}
            levels={GOSTOP_LEVELS}
            solo={!online && !mission}
            rules={online ? ruleListOf(gostopRoom, view.rules) : undefined}
            tone="bg-[#0a3622]/95"
            onQuit={
              !online && !mission && view.phase !== "gameOver"
                ? () => submit({ type: "retire" })
                : undefined
            }
          />
        }
        info={
          <>
            {n === 2 ? "맞고" : "3명"} · {view.roundNumber}/{view.rules.rounds}
            판 · {threshold}점부터 고
            {view.nagari > 0 ? ` · 나가리 ×${2 ** view.nagari}` : ""}
            {online ? "" : ` · ${levelName}`}
          </>
        }
      />

      {/* 상대 손패 뒷면(자리 판 뒤에서 판 쪽으로) */}
      {!dealing &&
        others.map((seat, i) => (
          <HwatuFan
            key={`fan-${seat}`}
            layout={layout}
            offset={i + 1}
            count={view.handCounts[seat] ?? 0}
          />
        ))}
      {dealing && (
        <HwatuDeal
          layout={layout}
          seats={n}
          dealerOffset={(view.dealer - me + n) % n}
          hand={dealSizes(view.rules).hand}
          floor={dealSizes(view.rules).floor}
          deckLeft={view.deckCount}
          dealKey={String(seq)}
        />
      )}

      {/* 상대 자리 */}
      {others.map((seat, i) => {
        const rect = layout.seats[i + 1]?.plate;
        return rect ? (
          <SeatPlate
            key={seat}
            view={view}
            seat={seat}
            name={name(seat)}
            rect={rect}
            layout={layout}
            opened={opened}
          />
        ) : null;
      })}
      <HwatuCapturedOpen
        opened={opened}
        seats={[...others, me]}
        captured={view.captured}
        name={name}
        layout={layout}
        piCount="value"
        asking={
          d?.kind === "goStop" ||
          d?.kind === "choose" ||
          (asking !== null && myPlay !== null)
        }
      />

      {/* 가운데 판: 더미와 바닥. 판 끝 결과·정산도 여기에 띄운다 */}
      <HwatuBoard
        rect={center}
        notes={layout.notes}
        dim={ended}
        footer={
          !ended && (
            <>
              <p
                aria-live="off"
                data-last-step
                className="flex min-w-0 max-w-full whitespace-nowrap text-[11px] text-white/65"
              >
                {ppuk.underBoard && (
                  <span data-ppuk-line className="shrink-0 whitespace-pre">
                    {ppuk.underBoard}
                    {last ? " · " : ""}
                  </span>
                )}
                <span className="truncate">{last}</span>
              </p>
              {outcomeView}
            </>
          )
        }
        overlay={
          <ResultBanner banner={banner} seq={seq} onShowChange={setBannerUp} />
        }
      >
        <HwatuPiles
          layout={layout}
          beside={pilesBeside(layout, PPUK_ROOM)}
          count={view.deckCount}
          pending={
            pendingCard && d?.kind === "choose"
              ? {
                  id: pendingFlip || pendingCard,
                  label: pendingFlip ? "뒤집은 카드" : "낸 카드",
                }
              : null
          }
          note={
            ppuk.underDeck.length > 0 && (
              <p
                data-ppuk
                className="whitespace-nowrap text-center text-[10px] text-white/60 leading-[15px]"
              >
                {ppuk.underDeck.map((text) => (
                  <span key={text} className="block">
                    {text}
                  </span>
                ))}
              </p>
            )
          }
          hidden={dealing}
        />
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center justify-center gap-1",
            dealing && "invisible",
          )}
        >
          <HwatuFloor
            ids={view.floor}
            width={layout.floor}
            gap={layout.floorGap}
            highlight={(id) =>
              chooseOptions.length > 0
                ? chooseOptions.includes(id)
                : highlightMonth !== null && monthOf(id) === highlightMonth
            }
            {...(chooseOptions.length > 0
              ? {
                  onPick: (id: string) => send({ type: "choose", card: id }),
                }
              : {})}
          />
        </div>
      </HwatuBoard>

      {/* 판 끝 결과 상자(판이 낮으면 비는 손패 줄까지 넓힌다) */}
      {boxed && (
        <HwatuEndBox
          rect={endBoxRect(layout, stage.height, view.retired, !!hostLeft)}
          alerts={alerts}
          main={
            <>
              {outcomeView}
              {endButtons}
            </>
          }
          side={
            <>
              {view.retired || !result ? (
                <HwatuTotals totals={view.scores} name={name} me={me} />
              ) : (
                <SettlementBox
                  s={result}
                  name={name}
                  players={n}
                  className="bg-black/60"
                />
              )}
              {online && <HwatuVerifyLines />}
            </>
          }
        />
      )}

      {online && (
        <HwatuOnlineNotes hud={hud}>
          <FairBar me={me} over={view.phase === "gameOver" || !!hostLeft} />
          {!boxed && alerts}
        </HwatuOnlineNotes>
      )}

      {/* 내 자리 */}
      <SeatPlate
        view={view}
        seat={me}
        name="나"
        rect={layout.myPlate}
        layout={layout}
        opened={opened}
        mine
      />

      {/* 내 단추(방장이 나가 끝난 판에서는 두지 않는다) */}
      {layout.actions && !hostLeft && (
        <HwatuActions rect={layout.actions} packed={layout.packedActions}>
          {myPlay && selected && (
            <HwatuAct cell="confirm" primary onClick={() => commit(selected)}>
              내기
            </HwatuAct>
          )}
          {myPlay?.flip && (
            <HwatuAct cell="wide" onClick={() => send({ type: "flip" })}>
              뒤집기만
            </HwatuAct>
          )}
          {view.phase === "play" && !online && !mission && (
            <HwatuAct
              cell="undo"
              disabled={!canUndo}
              onClick={() => {
                setSelected(null);
                undo();
              }}
            >
              무르기
            </HwatuAct>
          )}
        </HwatuActions>
      )}

      {/* 내 손패(나눠 주는 동안은 숨긴다) */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 flex items-end justify-center [&>*]:pointer-events-auto",
          dealing && "invisible",
        )}
        style={{
          top: layout.hand.top,
          bottom: layout.gutter,
          zIndex: 30,
        }}
      >
        <HwatuHand
          label="내 손패"
          ids={view.hand}
          width={layout.hand.card.w}
          step={handStepFor(layout, view.hand.length)}
          selected={selected}
          playable={() => myPlay !== null}
          onSelect={pick}
        />
      </div>

      {d?.kind === "goStop" && (
        <Prompt label="고 또는 스톱" {...asked}>
          <p className="font-black text-3xl text-amber-300 group-data-low:text-xl">
            {d.score}점
          </p>
          <p className="text-sm text-white/80">
            {d.goCount > 0 ? `지금 ${d.goCount}고를 불렀어요. ` : ""}
            <KeepJosa text="고를 부르면 더 하고(점수 덤·두 배), 지면 고박이에요. 스톱하면 지금 점수로 이겨요." />
          </p>
          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() => send({ type: "go" })}
              className="flex-1 rounded-xl bg-rose-600 py-3 font-black text-xl"
            >
              고
            </button>
            <button
              type="button"
              onClick={() => send({ type: "stop" })}
              className="flex-1 rounded-xl bg-amber-300 py-3 font-black text-black text-xl"
            >
              스톱
            </button>
          </div>
        </Prompt>
      )}

      {d?.kind === "choose" && (
        <Prompt label="먹을 카드 고르기" {...asked}>
          <p className="text-sm">
            같은 달이 바닥에 둘 있어요. 어느 카드를 먹을까요?
          </p>
          <div className="flex gap-3">
            {d.options.map((id) => (
              <HwatuCardView
                key={id}
                id={id}
                width={64}
                highlight
                onClick={() => send({ type: "choose", card: id })}
              />
            ))}
          </div>
        </Prompt>
      )}

      {asking && myPlay && (
        <Prompt label="흔들기·폭탄" {...asked}>
          <p className="text-sm">
            {myPlay.bombs.includes(monthOf(asking))
              ? `${MONTH_NAMES[monthOf(asking)]} 석 장을 들고 바닥에 한 장이 있어요. 폭탄으로 넉 장을 다 먹고 점수를 두 배로 할까요?`
              : `${MONTH_NAMES[monthOf(asking)]} 석 장을 들고 있어요. 흔들어 보이고 점수를 두 배로 할까요?`}
          </p>
          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={() =>
                myPlay.bombs.includes(monthOf(asking))
                  ? play(asking, { bomb: true })
                  : play(asking, { shake: true })
              }
              className="flex-1 rounded-xl bg-rose-600 py-2 font-bold"
            >
              {myPlay.bombs.includes(monthOf(asking)) ? "폭탄" : "흔들기"}
            </button>
            <button
              type="button"
              onClick={() => play(asking)}
              className="flex-1 rounded-xl bg-white/15 py-2"
            >
              한 장만 내기
            </button>
          </div>
        </Prompt>
      )}
    </>,
  );
}
