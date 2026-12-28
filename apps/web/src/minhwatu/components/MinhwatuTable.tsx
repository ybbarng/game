"use client";

import { cardOf, sortCards } from "@game/hwatu";
import {
  DEAL_SIZES,
  floorMatches,
  type MinhwatuView,
  type PlayerCount,
  type RoundResult,
  sumPoints,
  type TurnRecord,
  YAK_NAMES,
  yaksOf,
} from "@game/minhwatu-engine";
import { useEffect, useState } from "react";
import { AWAY_LABEL } from "@/components/away-tag";
import { FairBar } from "@/components/FairBar";
import { BoardSettingsButton } from "@/components/GameSettingsMenu";
import { useHandControls } from "@/components/hand-controls";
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
import { NO_TURN } from "@/game/stopped-view";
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
  HAND_DRAG,
  HwatuCaptured,
  HwatuFloor,
  HwatuPiles,
  liftedStyle,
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
} from "@/hwatu/plate-plan";
import {
  endBoxRect,
  type HwatuLayout,
  handStepFor,
  hwatuLayout,
  pilesBeside,
} from "@/hwatu/table-layout";
import type { Rect } from "@/layout/compute-layout";
import { useStageSize } from "@/layout/stage-size";
import { cn } from "@/lib/cn";
import { subj } from "@/lib/josa";
import { signed } from "@/lib/signed";
import { useAutoClear } from "@/lib/use-auto-clear";
import { minhwatuDealCounts, minhwatuMoves } from "../card-fx";
import { minhwatuKit } from "../kit";
import { minhwatuRoom } from "../online";
import { MINHWATU_LEVELS, useMinhwatuSettings } from "../settings";
import { PICK_FOR_FLIPPED, PICK_FOR_HAND } from "../status-text";
import { useMinhwatu } from "../store";

/** 민화투 화면 바탕 */
export const MINHWATU_BG =
  "bg-[radial-gradient(ellipse_at_top,#166534_0%,#052e16_75%)]";

/** 이 자리의 이름 */
export function useSeatName(view: MinhwatuView | null) {
  const seatNames = useMinhwatu((s) => s.seatNames);
  const botNames = useSettings((s) => s.botNames);
  return (seat: number) =>
    view && seat === view.seat
      ? "나"
      : (seatNames?.[seat] ?? botName(botNames, seat));
}

/** 방금 한 차례를 한 줄로 */
function turnText(turn: TurnRecord, name: (seat: number) => string): string {
  const parts = [`${name(turn.seat)}: ${cardOf(turn.played).name}`];
  parts.push(
    turn.playTook.length > 0
      ? `→ ${turn.playTook.length}장 먹음`
      : "→ 바닥에 놓음",
  );
  if (turn.flipped) {
    parts.push(`· 뒤집어 ${cardOf(turn.flipped).name}`);
    if (turn.flipTook.length > 0)
      parts.push(`→ ${turn.flipTook.length}장 먹음`);
  }
  return parts.join(" ");
}

/** 판 점수표: 자리마다 광·열끗·띠, 약 주고받기, 본, 판 점수, 합계 */
export function ScoreTable({
  result,
  totals,
  name,
}: {
  result: RoundResult;
  totals: readonly number[];
  name: (seat: number) => string;
}) {
  return (
    <table className="wrap-normal mt-2 w-full text-xs tabular-nums [&_td]:px-1 [&_td]:text-right [&_th]:px-1 [&_th]:text-right">
      <thead className="text-white/60">
        <tr>
          <th className="!text-left font-normal">이름</th>
          <th className="font-normal">광</th>
          <th className="font-normal">열끗</th>
          <th className="font-normal">띠</th>
          <th className="font-normal">약</th>
          <th className="font-normal">본</th>
          <th className="font-normal">판</th>
          <th className="font-normal">합계</th>
        </tr>
      </thead>
      <tbody>
        {result.scores.map((s, seat) => (
          <tr
            // biome-ignore lint/suspicious/noArrayIndexKey: 자리 번호가 곧 정체다
            key={seat}
            data-seat-score={seat}
            className={cn(result.winners.includes(seat) && "text-amber-200")}
          >
            <td className="!text-left wrap-anywhere">
              {name(seat)}
              {s.yaks.length > 0 && (
                <span className="wrap-normal ml-1 inline-block text-[10px] text-amber-300">
                  {s.yaks.map((y) => YAK_NAMES[y.id]).join("·")}
                </span>
              )}
            </td>
            <td>{s.gwang}</td>
            <td>{s.animal}</td>
            <td>{s.ribbon}</td>
            <td>{signed(s.yakNet, 0)}</td>
            <td>−{s.base}</td>
            <td className="font-bold">{signed(s.total, 0)}</td>
            <td>{signed(totals[seat] ?? 0, 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * 자리 판(둘러앉은 판의 `SeatPlateFrame`): 이름, 선, 카드 점수·약, 남은 손패 장수, 먹은 패.
 * 내 자리는 손패가 보이므로 장수를 빼고 손패 옆(좁으면 손패 위)에 둔다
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
  view: MinhwatuView;
  seat: number;
  name: string;
  rect: Rect;
  layout: HwatuLayout;
  opened: OpenedSeat;
  mine?: boolean;
}) {
  const offline = useMinhwatu((s) => s.offlineSeats.includes(seat));
  const turn =
    (view.phase === "play" || view.phase === "pick") && view.turn === seat;
  const ids = view.captured[seat] ?? [];
  const points = sumPoints(ids);
  const text: PlateText = {
    name,
    dealer: view.dealer === seat,
    marks: [
      ...(offline && !mine ? [AWAY_LABEL] : []),
      ...yaksOf(ids, view.rules).map((y) => YAK_NAMES[y.id]),
    ],
    count: mine ? undefined : (view.handCounts[seat] ?? 0),
    score: `${points}점`,
  };
  const plan = platePlan(rect.w, text);
  return (
    <SeatPlateFrame
      rect={rect}
      active={turn}
      label={mine ? "내 먹은 패" : `${name} 자리`}
      className={hwatuPlateClass(plan)}
    >
      <HwatuPlateHead
        plan={plan}
        text={text}
        seat={seat}
        turn={turn}
        markClass="bg-amber-300 font-bold text-black"
        score={<span data-points={points}>{text.score}</span>}
      />
      <HwatuCaptured
        piCount="cards"
        ids={ids}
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

/** 내 손패. 마우스는 올리면 짝이 보이고 누르면 낸다. 터치는 한 번 눌러 겨누고 다시 눌러 낸다 */
function MyHand({
  ids,
  width,
  step,
  enabled,
  selected,
  lifted,
  onPreview,
  onAct,
}: {
  ids: readonly string[];
  /** 위로 끌어 낼 준비가 된 카드(더 높이 들어 올린다) */
  lifted: boolean;
  width: number;
  /** 카드 사이 간격(왼쪽 끝에서 다음 카드 왼쪽 끝까지) */
  step: number;
  enabled: boolean;
  selected: string | null;
  onPreview: (id: string | null) => void;
  onAct: (id: string, touch: boolean) => void;
}) {
  const [touch, setTouch] = useState(false);
  return (
    <section
      aria-label="내 손패"
      data-flip-zone="hand"
      className={cn("flex justify-center", enabled && HAND_DRAG)}
    >
      {sortCards(ids).map((id, i) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: 누르기는 안쪽 카드 단추가 받고, 여기서는 마우스 올림(미리 보기)과 누른 도구(터치·마우스)만 본다
        <span
          key={id}
          className="inline-flex"
          style={i > 0 ? { marginLeft: step - width } : undefined}
          onPointerDown={(e) => setTouch(e.pointerType !== "mouse")}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse" && enabled) onPreview(id);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") onPreview(null);
          }}
          onFocus={() => enabled && onPreview(id)}
        >
          <HwatuCardView
            id={id}
            flip={id}
            width={width}
            selected={selected === id}
            dim={!enabled}
            {...(lifted && selected === id
              ? { style: liftedStyle(width) }
              : {})}
            {...(enabled ? { onClick: () => onAct(id, touch) } : {})}
          />
        </span>
      ))}
    </section>
  );
}

/**
 * 대국 화면. 둘러앉은 판(docs/05 4.11, `hwatuLayout`): 다른 사람은 판 위 끝(넷이면 양옆과 맞은편) 자리 판에
 * 앉아 손패 뒷면을 판 쪽으로 펼치고, 가운데 넓은 판에 바닥과 더미, 아래에 내 손패, 그 양옆에 내 자리 판과 단추.
 * 판이 끝나면 결과 띠가 먼저 뜨고, 사라진 뒤 점수표 상자를 판 위에 띄운다
 */
export function MinhwatuTable({
  onExit,
  onRestart,
  mission,
  hints = false,
}: {
  onExit: () => void;
  /** 혼자 하기: 같은 설정으로 새 판(게임이 끝났을 때 「다시 하기」) */
  onRestart?: () => void;
  /** 튜토리얼 미션이면 목표 띠를 얹는다 */
  mission?: MissionProps;
  /** 추천 카드를 보인다(튜토리얼 실전) */
  hints?: boolean;
}) {
  const {
    view: received,
    host,
    local,
    notice,
    level,
    reconnecting,
    hostLeft,
    invalid,
    events,
  } = useMinhwatu();
  const view = useViewAfterHost(minhwatuKit, useMinhwatu);
  const submit = useMinhwatu((s) => s.submit);
  const undo = useMinhwatu((s) => s.undo);
  const canUndo = useMinhwatu((s) => s.canUndo());
  const clearNotice = useMinhwatu((s) => s.clearNotice);
  const name = useSeatName(view);
  const stage = useStageSize();
  const barMission = useBarMission(mission);
  /** 먹은 패를 펼쳐 보는 자리 */
  const started = events.some((e) => e.type === "roundStarted");
  const opened = useOpenedSeat(received, started);
  /** 터치로 겨눈 카드, 또는 같은 달 둘 중 고르기를 기다리는 카드 */
  const [selected, setSelected] = useState<string | null>(null);
  const [needTarget, setNeedTarget] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  /** 보낸 행동의 결과(다음 장면이나 거절)를 기다리는 동안은 결정을 다시 보이지 않는다 */
  const sent = useSentLock(host, received, notice, clearNotice);
  /** 판 끝 결과 띠가 떠 있는 동안은 점수표 상자를 띄우지 않는다(띠가 사라진 뒤 차례로) */
  const [bannerUp, setBannerUp] = useState(false);
  const controls = useHandControls<string>();
  // 카드 연출(docs/05 4.12): 판 시작에 섞어 나눠 주고, 장면마다 낸·뒤집은 패와 먹은 패를 차례로 옮긴다
  const players = view?.handCounts.length ?? 3;
  const mySeat = view?.seat ?? 0;
  const dealing = useHwatuDealing(
    received,
    started,
    hwatuDealMs(minhwatuDealCounts(players)),
  );
  const fx = useHwatuFlights({
    stage: stage.ref,
    scene: received,
    skip: dealing,
    moves: (prev) =>
      minhwatuMoves(
        prev,
        events,
        (seat) => (seat - mySeat + players) % players,
      ),
  });

  useAutoClear(notice, clearNotice);

  // 차례가 바뀌면 고른 카드를 놓는다.
  const turnKey = `${view?.roundNumber}-${view?.hand.length}-${view?.phase}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 차례가 바뀔 때만 푼다
  useEffect(() => {
    setSelected(null);
    setNeedTarget(false);
    setPreview(null);
  }, [turnKey]);

  const shell = (children: React.ReactNode) => (
    <HwatuStage
      game="minhwatu"
      background={MINHWATU_BG}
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
  const me = view.seat;
  const n = view.handCounts.length;
  const online = local === null;
  const layout = hwatuLayout(
    stage.width,
    stage.height,
    n,
    Math.max(DEAL_SIZES[n as PlayerCount]?.hand ?? 7, view.hand.length),
    { missionBar: barMission.bar !== undefined },
  );
  // 행동을 보낸 뒤 다음 장면이 오기 전에는 손패·바닥 고르기를 닫는다(두 번 내기 방지)
  const decision = sent.waiting ? null : view.decision;
  const myPlay = decision?.kind === "play";
  const myPick = decision?.kind === "pick";
  const levelName = MINHWATU_LEVELS.find((l) => l.value === level)?.label ?? "";
  const others = Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);

  // 바닥 강조: 고를 때는 고를 수 있는 패, 아니면 미리 보는 손패와 같은 달
  const focus = selected ?? preview;
  const targets = myPick
    ? (view.pending?.options ?? [])
    : focus && myPlay
      ? floorMatches(view.floor, focus)
      : [];

  const play = (card: string, target?: string) => {
    const result = submit({
      type: "play",
      card,
      ...(target ? { target } : {}),
    });
    if (result.ok) {
      sent.mark();
      setSelected(null);
      setNeedTarget(false);
    }
  };

  const onAct = (id: string, touch: boolean) => {
    // 훑거나 끈 것은 손을 뗄 때 손패 조작이 처리한다
    if (!myPlay || controls.gestureMoved()) return;
    // 터치: 처음 누르면 겨누기만 한다
    if (touch && selected !== id) {
      playUiCue("pickCard");
      setSelected(id);
      setNeedTarget(false);
      return;
    }
    const matches = floorMatches(view.floor, id);
    if (matches.length === 2) {
      setSelected(id);
      setNeedTarget(true);
      return;
    }
    play(id);
  };

  const onFloorPick = (target: string) => {
    if (myPick) {
      if (submit({ type: "pick", target }).ok) sent.mark();
      return;
    }
    if (myPlay && selected && targets.includes(target)) play(selected, target);
  };

  // 손패 훑기·위로 끌어 내기·←→ Enter(마이티·하트·고스톱과 같은 손패 조작)
  const sortedHand = sortCards(view.hand);
  controls.update({
    stage: stage.ref.current,
    hand: sortedHand,
    playable: myPlay && !needTarget ? new Set(sortedHand) : null,
    selected,
    setSelected: (card) => {
      setSelected(card);
      setNeedTarget(false);
    },
    canPlay: myPlay && !needTarget,
    handTop: layout.hand.top,
    cardHeight: layout.hand.card.h,
    play: (card) => {
      const matches = floorMatches(view.floor, card);
      if (matches.length === 2) {
        setSelected(card);
        setNeedTarget(true);
      } else play(card);
    },
    cancel: () => {
      setSelected(null);
      setNeedTarget(false);
    },
  });

  const result = view.result;
  const gameOver = view.phase === "gameOver";
  const over = view.phase === "roundEnd" || gameOver;

  /** 판이 끝난 화면에서 다음 판으로 갈 수 있다 */
  const goesOn =
    view.phase === "roundEnd" && !hostLeft && view.turn !== NO_TURN;

  let status: string;
  if (view.turn === NO_TURN && !over) status = "";
  else if (sent.waiting && (view.phase === "pick" || view.phase === "play"))
    status = "보내는 중…";
  else if (view.phase === "pick")
    status = myPick
      ? PICK_FOR_FLIPPED
      : `${subj(name(view.turn))} 먹을 패를 고르는 중`;
  else if (view.phase === "play")
    status = myPlay
      ? needTarget
        ? PICK_FOR_HAND
        : selected
          ? `내 차례 · ${cardOf(selected).name}`
          : "내 차례 — 낼 패를 누르세요."
      : online
        ? `${name(view.turn)}의 차례`
        : `${subj(`${name(view.turn)}(컴퓨터)`)} 생각하는 중…`;
  else if (view.retired) status = QUIT_STATUS;
  else if (gameOver) {
    const best = Math.max(...view.totals);
    const winners = view.totals.flatMap((t, s) => (t === best ? [s] : []));
    status = winners.includes(me)
      ? winners.length > 1
        ? "공동 1등!"
        : "게임 1등!"
      : `${winners.map(name).join("·")} 1등`;
  } else {
    const mine = result?.scores[me]?.total ?? 0;
    status = result?.winners.includes(me)
      ? `판 1등! ${signed(mine, 0)}점`
      : `이번 판 ${signed(mine, 0)}점`;
  }

  // 판이 막 끝난 장면이면 모든 게임처럼 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const roundEnded = events.find((e) => e.type === "roundEnded");
  const gameEnded = events.find((e) => e.type === "gameEnded");
  let banner: Banner | null = null;
  if (!mission && gameEnded?.type === "gameEnded" && !gameEnded.retired) {
    const top = gameEnded.winners;
    banner = {
      won: top.includes(me),
      ...(top.includes(me) && top.length > 1 ? { draw: true } : {}),
      detail: `합계 ${signed(view.totals[me] ?? 0, 0)}점`,
    };
  } else if (!mission && roundEnded?.type === "roundEnded") {
    const top = roundEnded.result.winners;
    const mine = roundEnded.result.scores[me]?.total ?? 0;
    banner = {
      won: top.includes(me),
      ...(top.includes(me) && top.length > 1 ? { draw: true } : {}),
      detail: `${signed(mine, 0)}점`,
    };
  }
  let outcome: Outcome | null = null;
  if (over && !view.retired) {
    const winners = gameOver
      ? view.totals.flatMap((t, s) =>
          t === Math.max(...view.totals) ? [s] : [],
        )
      : (result?.winners ?? []);
    outcome = winners.includes(me)
      ? winners.length > 1
        ? "draw"
        : "win"
      : "loss";
  }

  const lastTurn = view.current ?? view.last;
  const hint =
    hints && myPlay
      ? view.hand.find((id) => floorMatches(view.floor, id).length > 0)
      : undefined;
  const { center, hud } = layout;
  // 결과 상자가 떠 있으면 온라인 알림은 상자 안에 둔다
  const boxed = over && !bannerUp;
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
      {...(over ? { className: "max-w-md px-4 py-2" } : {})}
    />
  );
  const endButtons = (
    <div className="flex flex-wrap justify-center gap-2">
      {goesOn && !view.continued[me] && (
        <button
          type="button"
          onClick={() => submit({ type: "continue" })}
          className={HWATU_PRIMARY}
        >
          다음 판
        </button>
      )}
      {goesOn && view.continued[me] && (
        <span className="py-2 text-sm text-white/70">
          다른 사람을 기다리는 중…
        </span>
      )}
      {gameOver && !mission && (
        <RoundEndButtons
          onRestart={online ? undefined : onRestart}
          onHome={onExit}
          primaryClass={HWATU_PRIMARY}
          secondaryClass={HWATU_SECONDARY}
        />
      )}
    </div>
  );

  return shell(
    <>
      <HwatuHud
        rect={hud}
        stacked={layout.orientation === "portrait"}
        title="← 민화투"
        onExit={onExit}
        mission={barMission.bar}
        online={online}
        mySeat={me}
        reconnecting={reconnecting}
        hostLeft={hostLeft}
        settings={
          <BoardSettingsButton
            useStore={useMinhwatuSettings}
            levels={MINHWATU_LEVELS}
            solo={!online && !mission}
            rules={online ? ruleListOf(minhwatuRoom, view.rules) : undefined}
            tone="bg-[#0a3622]/95"
            onQuit={
              !gameOver && !online && !mission
                ? () => submit({ type: "retire" })
                : undefined
            }
          />
        }
        info={
          <>
            {online ? "친구와" : `컴퓨터(${levelName})`} · {view.roundNumber}/
            {view.rules.rounds}판
          </>
        }
      />

      {/* 다른 사람 손패 뒷면(자리 판 뒤에서 판 쪽으로)과 자리 판 */}
      {dealing && (
        <HwatuDeal
          layout={layout}
          seats={n}
          dealerOffset={(view.dealer - me + n) % n}
          hand={DEAL_SIZES[n as PlayerCount]?.hand ?? 7}
          floor={DEAL_SIZES[n as PlayerCount]?.floor ?? 6}
          deckLeft={view.deckCount}
          dealKey={String(view.roundNumber)}
        />
      )}
      {!dealing &&
        others.map((seat, i) => (
          <HwatuFan
            key={`fan-${seat}`}
            layout={layout}
            offset={i + 1}
            count={view.handCounts[seat] ?? 0}
          />
        ))}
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
        piCount="cards"
        asking={myPick || (myPlay && needTarget)}
      />

      <HwatuBoard
        rect={center}
        notes={layout.notes}
        dim={over}
        footer={
          !over && (
            <>
              <p
                aria-live="polite"
                className="max-w-full truncate text-[11px] text-white/65"
              >
                {lastTurn ? turnText(lastTurn, name) : ""}
              </p>
              {outcomeView}
            </>
          )
        }
        overlay={
          <ResultBanner
            banner={banner}
            seq={view.roundNumber * 2 + (gameOver ? 1 : 0)}
            onShowChange={setBannerUp}
          />
        }
      >
        <HwatuPiles
          layout={layout}
          beside={pilesBeside(layout)}
          count={view.deckCount}
          pending={
            view.pending && {
              id: view.pending.flipped,
              label: "뒤집은 패",
              flip: view.pending.flipped,
            }
          }
          hidden={dealing}
        />
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center justify-center",
            dealing && "invisible",
          )}
        >
          <HwatuFloor
            ids={view.floor}
            width={layout.floor}
            gap={layout.floorGap}
            highlight={(id) => targets.includes(id)}
            {...(myPick || needTarget ? { onPick: onFloorPick } : {})}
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
                <HwatuTotals totals={view.totals} name={name} me={me} />
              ) : (
                <div className="rounded-2xl border border-white/15 bg-black/60 px-3 py-1">
                  <ScoreTable
                    result={result}
                    totals={view.totals}
                    name={name}
                  />
                </div>
              )}
              {online && <HwatuVerifyLines />}
            </>
          }
        />
      )}

      {online && (
        <HwatuOnlineNotes hud={hud}>
          <FairBar me={me} over={gameOver || !!hostLeft} onExit={onExit} />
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
          {hint && (
            <p className="w-full break-keep text-center text-amber-200 text-xs">
              추천: {cardOf(hint).name}
              <span className="@max-[170px]/act:hidden">
                (바닥에 짝이 있어요)
              </span>
            </p>
          )}
          {/* 겨눈 패를 내는 확정 단추(오목 「여기 두기」와 같은 꼴) */}
          {myPlay && selected && !needTarget && (
            <HwatuAct
              cell="confirm"
              primary
              onClick={() => onAct(selected, false)}
            >
              내기
            </HwatuAct>
          )}
          {/* 그만하기는 다른 게임처럼 위쪽 막대 「설정」 메뉴 맨 아래에 둔다 */}
          {!over && !online && !mission && (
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

      {/* 내 손패 */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 flex items-end justify-center [&>*]:pointer-events-auto",
          dealing && "invisible",
        )}
        style={{ top: layout.hand.top, bottom: layout.gutter, zIndex: 30 }}
      >
        <MyHand
          ids={view.hand}
          width={layout.hand.card.w}
          step={handStepFor(layout, view.hand.length)}
          enabled={myPlay}
          selected={selected}
          lifted={controls.dragArmed}
          onPreview={setPreview}
          onAct={onAct}
        />
      </div>
    </>,
  );
}
