"use client";

import { cardOf } from "@game/hwatu";
import {
  type GameEvent,
  HAND_SIZE,
  handValue,
  type NyrongppongView,
  type RoundResult,
  ranksOf,
  roundWinners,
  YAK_NAMES,
} from "@game/nyrongppong-engine";
import { useEffect, useRef, useState } from "react";
import { AWAY_LABEL } from "@/components/away-tag";
import { cardHeight, cardWidth, HWATU_SHAPE } from "@/components/card-fx";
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
import { useViewAfterHost } from "@/game/view-after-host";
import { useBarMission } from "@/hwatu/bar-mission";
import { HwatuDeal, useHwatuDealing, useHwatuFlights } from "@/hwatu/card-fx";
import { HwatuAct, HwatuActions } from "@/hwatu/components/HwatuActions";
import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { HwatuFan } from "@/hwatu/components/HwatuFan";
import {
  CountOnCard,
  HAND_DRAG,
  HwatuDeck,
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
  plateHeadH,
  plateInset,
  platePlan,
} from "@/hwatu/plate-plan";
import {
  endBoxRect,
  handStepFor,
  hwatuLayout,
  pileSize,
  rowStep,
} from "@/hwatu/table-layout";
import type { Rect } from "@/layout/compute-layout";
import { useStageSize } from "@/layout/stage-size";
import { cn } from "@/lib/cn";
import { minusOnly } from "@/lib/signed";
import { useAutoClear } from "@/lib/use-auto-clear";
import { useBrief } from "@/lib/use-brief";
import {
  NYRONGPPONG_DEAL_PATTERN,
  NYRONGPPONG_STEP_MS,
  nyrongppongDealMs,
  nyrongppongMoves,
} from "../card-fx";
import { nyrongppongKit } from "../kit";
import { nyrongppongRoom } from "../online";
import { drawStatus, penaltyLabel, yakStatus } from "../penalty-text";
import { NYRONGPPONG_LEVELS, useNyrongppongSettings } from "../settings";
import { useNyrongppong } from "../store";

/** 나이롱뽕 화면 배경(화투 확인 화면과 같은 짙은 녹색 담요) */
export const NYRONGPPONG_BG =
  "bg-[radial-gradient(ellipse_at_top,#14532d_0%,#052e16_75%)]";

/** 뽕 응답 창에 남은 시간(ms). 화면을 받은 순간의 남은 시간에서 그 뒤 지난 시간을 뺀다 */
function useCallLeft(view: NyrongppongView | null, viewAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  const open = view?.call !== null && view?.call !== undefined;
  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [open]);
  if (!view?.call) return 0;
  return Math.max(0, view.call.left - (now - viewAt));
}

/** 판이 어떻게 끝났나(한 줄) */
export function endText(
  result: RoundResult,
  name: (seat: number) => string,
  bagaji: number,
): string {
  const end = result.end;
  switch (end.kind) {
    case "yak":
      return `${name(end.seat)} ${YAK_NAMES[end.yak.kind]}(${minusOnly(end.yak.value, 0)}점)`;
    case "out":
      return `${name(end.seat)} 박! ${name(end.from)} 바가지 +${bagaji}`;
    case "stop":
      return end.success
        ? `${name(end.seat)} 스톱 성공`
        : `${name(end.seat)} 스톱 실패(벌점 +30)`;
    case "deckOut":
      return "더미가 떨어졌어요.";
  }
}

/** 판 끝 점수표: 자리마다 이번 판 점수·합계·남은 손패 */
function RoundTable({
  view,
  name,
}: {
  view: NyrongppongView;
  name: (seat: number) => string;
}) {
  const result = view.result;
  if (!result) return null;
  const ranks = ranksOf(view.totals);
  return (
    <table
      aria-label="점수표"
      className="wrap-normal w-full max-w-xl text-sm tabular-nums"
    >
      <thead className="text-white/60 text-xs">
        <tr>
          <th className="text-left font-normal">자리</th>
          <th className="text-right font-normal">이번 판</th>
          <th className="text-right font-normal">합계</th>
        </tr>
      </thead>
      <tbody>
        {result.scores.map((score, seat) => (
          <tr
            // biome-ignore lint/suspicious/noArrayIndexKey: 자리 번호가 곧 정체다
            key={seat}
            className={cn(seat === view.mySeat && "font-bold text-amber-200")}
          >
            <td className="wrap-anywhere py-0.5">
              {ranks[seat]}등 {name(seat)}
            </td>
            <td className="text-right">{minusOnly(score, 0)}</td>
            <td className="text-right">
              {minusOnly(result.totals[seat] ?? 0, 0)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 뽕한 묶음(석 장씩 겹쳐 놓는다) */
function Melds({
  melds,
  seat,
  width,
  step,
}: {
  melds: readonly (readonly string[])[];
  seat: number;
  width: number;
  /** 겹친 카드 사이 간격(`rowStep`) */
  step: number;
}) {
  return (
    <>
      {melds.map((meld) => (
        <div key={meld[0]} className="flex" data-meld={seat}>
          {meld.map((id, i) => (
            <HwatuCardView
              key={id}
              id={id}
              flip={id}
              width={width}
              {...(i > 0 ? { style: { marginLeft: step - width } } : {})}
            />
          ))}
        </div>
      ))}
    </>
  );
}

/**
 * 자리 판(둘러앉은 판의 `SeatPlateFrame`): 이름, 선, 합계, 남은 손패 장수, 뽕한 묶음. 판이 끝나면 손패를 펴 보인다.
 * 손패 뒷면은 자리 판 뒤에서 판 쪽으로 펼친다(`HwatuFan`). 내 자리는 장수 대신 내 뽕을 보인다
 */
function SeatPlate({
  view,
  seat,
  name,
  rect,
  shout,
  mine = false,
}: {
  view: NyrongppongView;
  seat: number;
  name: string;
  rect: Rect;
  /** 방금 뽕을 외쳤다 */
  shout: boolean;
  mine?: boolean;
}) {
  const offline = useNyrongppong((s) => s.offlineSeats.includes(seat));
  const turn =
    (view.phase === "draw" || view.phase === "discard") && view.turn === seat;
  const revealed = mine ? undefined : view.result?.hands[seat];
  const text: PlateText = {
    name,
    dealer: view.dealer === seat,
    marks: offline && !mine ? [AWAY_LABEL] : [],
    count: mine ? undefined : (view.handCounts[seat] ?? 0),
    score: `${minusOnly(view.totals[seat] ?? 0, 0)}점`,
  };
  const plan = platePlan(rect.w, text);
  // 뽕 묶음 카드: 이름·장수 글과 위아래 여백을 뺀 높이에 맞춘다
  const card = Math.floor(
    Math.max(
      13,
      Math.min(30, cardWidth(HWATU_SHAPE, rect.h - plateHeadH(plan))),
    ),
  );
  const melds = view.melds[seat] ?? [];
  const gap = plan.rows === 1 ? 6 : 4;
  const step = rowStep(rect.w - plateInset(plan.rows), card, gap, [
    revealed?.length ?? 0,
    ...melds.map((m) => m.length),
  ]);
  return (
    <SeatPlateFrame
      rect={rect}
      active={turn}
      label={mine ? "내 자리" : `${name} 자리`}
      className={hwatuPlateClass(plan)}
    >
      <HwatuPlateHead
        plan={plan}
        text={text}
        seat={seat}
        dataSeat={!mine}
        turn={turn}
        dealerClass="bg-rose-600"
        score={text.score}
      />
      <div className="flex min-h-0 items-end" style={{ gap }}>
        {revealed && revealed.length > 0 && (
          <div className="flex" data-revealed={seat}>
            {revealed.map((id, i) => (
              <HwatuCardView
                key={id}
                id={id}
                width={card}
                {...(i > 0 ? { style: { marginLeft: step - card } } : {})}
              />
            ))}
          </div>
        )}
        <Melds melds={melds} seat={seat} width={card} step={step} />
      </div>
      {shout && (
        <span className="pop-in absolute -top-3 right-1 rounded-full bg-rose-600 px-2 py-0.5 font-black text-sm shadow-lg">
          뽕!
        </span>
      )}
    </SeatPlateFrame>
  );
}

/**
 * 대국 화면. 둘러앉은 판(docs/05 4.11, `hwatuLayout`): 다른 사람은 판 둘레 자리 판에 앉아 손패 뒷면을 판 쪽으로
 * 펼치고, 가운데 넓은 판에 더미와 버린 패, 아래에 내 손패, 그 양옆에 내 자리 판(내 뽕)과 단추(뽕·스톱·가져오기·
 * 약 내기·버리기·무르기). 판이 끝나면 결과 띠가 먼저 뜨고, 사라진 뒤 점수표 상자를 판 위에 띄운다
 */
export function NyrongppongGame({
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
    view: received,
    host,
    local,
    notice,
    level,
    seatNames,
    reconnecting,
    hostLeft,
    invalid,
    events,
    viewAt,
  } = useNyrongppong();
  const view = useViewAfterHost(nyrongppongKit, useNyrongppong);
  const submit = useNyrongppong((s) => s.submit);
  const undo = useNyrongppong((s) => s.undo);
  const canUndo = useNyrongppong((s) => s.canUndo());
  const clearNotice = useNyrongppong((s) => s.clearNotice);
  const botNames = useSettings((s) => s.botNames);
  const stage = useStageSize();
  const barMission = useBarMission(mission);
  const [selected, setSelected] = useState<string | null>(null);
  const pointer = useRef<string>("mouse");
  const callLeft = useCallLeft(view, viewAt);
  // 방금 뽕한 자리(잠깐 "뽕!"을 띄운다)
  const shouts = useBrief(
    new Map(
      events.flatMap((e) => (e.type === "ppong" ? [[e.seat, true]] : [])),
    ),
    events,
    1600,
  );
  /** 보낸 행동의 결과(다음 장면이나 거절)를 기다리는 동안은 결정을 다시 보이지 않는다 */
  const sent = useSentLock(host, received, notice, clearNotice);
  /** 판 끝 결과 띠가 떠 있는 동안은 점수표 상자를 띄우지 않는다(띠가 사라진 뒤 차례로) */
  const [bannerUp, setBannerUp] = useState(false);
  const controls = useHandControls<string>();
  // 카드 연출(docs/05 4.12): 판 시작에 섞어 나눠 주고, 장면마다 가져오기·버리기·뽕을 차례로 옮긴다
  const players = view?.rules.players ?? 4;
  const mySeat = host?.seat ?? 0;
  const dealing = useHwatuDealing(
    received,
    events.some((e) => e.type === "roundStarted"),
    nyrongppongDealMs(players),
  );
  const fx = useHwatuFlights({
    stage: stage.ref,
    scene: received,
    skip: dealing,
    stepMs: NYRONGPPONG_STEP_MS,
    moves: (prev, next) =>
      view
        ? nyrongppongMoves(
            prev,
            next,
            events,
            view,
            (seat) => (seat - mySeat + players) % players,
          )
        : [],
  });

  useAutoClear(notice, clearNotice);

  // 손패가 바뀌면 고른 카드를 놓는다.
  const handKey = view?.hand.join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: 손패가 바뀔 때만 푼다
  useEffect(() => setSelected(null), [handKey]);

  const shell = (children: React.ReactNode) => (
    <HwatuStage
      game="nyrongppong"
      background={NYRONGPPONG_BG}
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
  const online = local === null;
  const n = view.rules.players;
  const levelName =
    NYRONGPPONG_LEVELS.find((l) => l.value === level)?.label ?? "";
  const name = (seat: number) =>
    seat === me
      ? "나"
      : online
        ? (seatNames?.[seat] ?? `자리 ${seat + 1}`)
        : botName(botNames, (seat - me + n) % n);
  const others = Array.from({ length: n - 1 }, (_, i) => (me + 1 + i) % n);
  // 손패는 다섯 장에 가져온 한 장까지
  const layout = hwatuLayout(
    stage.width,
    stage.height,
    n,
    Math.max(HAND_SIZE + 1, view.hand.length),
    { compact: true, missionBar: barMission.bar !== undefined },
  );
  // 행동을 보낸 뒤 다음 장면이 오기 전에는 손패·단추를 닫는다(두 번 내기 방지)
  const d = sent.waiting ? null : view.decision;
  const myDiscard = d?.kind === "discard";
  /** 행동을 보낸다. 받아들여지면 다음 장면이 올 때까지 화면을 잠근다 */
  const send = (action: Parameters<typeof submit>[0]) => {
    if (submit(action).ok) sent.mark();
  };
  const top = view.pile.at(-1) ?? null;
  const result = view.result;
  const roundOver = view.phase === "roundEnd" || view.phase === "gameOver";

  const discard = (card: string) => {
    setSelected(null);
    send({ type: "discard", card });
  };
  /** 마우스는 누르면 바로 버리고, 터치는 한 번 겨누고 다시 눌러 버린다 */
  const onCard = (card: string) => {
    const touch = pointer.current === "touch" || pointer.current === "pen";
    pointer.current = "mouse";
    // 훑거나 끈 것은 손을 뗄 때 손패 조작이 처리한다
    if (!myDiscard || controls.gestureMoved()) return;
    if (!touch || selected === card) discard(card);
    else setSelected(card);
  };

  // 손패 훑기·위로 끌어 버리기·←→ Enter(마이티·하트·화투와 같은 손패 조작)
  controls.update({
    stage: stage.ref.current,
    hand: view.hand,
    playable: myDiscard ? new Set(view.hand) : null,
    selected,
    setSelected,
    canPlay: myDiscard,
    handTop: layout.hand.top,
    cardHeight: layout.hand.card.h,
    play: discard,
    cancel: () => setSelected(null),
  });

  let status: string;
  if (view.turn === NO_TURN && !result) status = "";
  else if (view.retired) status = QUIT_STATUS;
  else if (result) {
    const scores = result.scores;
    const mine = minusOnly(scores[me] ?? 0, 0);
    status =
      view.phase === "gameOver"
        ? `게임 끝 — ${ranksOf(view.totals)[me]}등 (합계 ${minusOnly(view.totals[me] ?? 0, 0)}점)`
        : roundWinners(scores).includes(me)
          ? `이번 판 1등! (${mine}점)`
          : `이번 판 ${mine}점`;
  } else if (sent.waiting) status = "보내는 중…";
  else if (d?.kind === "call")
    status = `뽕할 수 있어요! ${Math.ceil(callLeft / 1000)}초`;
  else if (d?.kind === "draw")
    // 암호화방은 뽕한 적이 있으면 늘 묻는다(방장이 손패 벌점을 모른다). 스톱할 수 없으면 가져오기만.
    status = drawStatus(d.canStop, handValue(view.hand));
  else if (myDiscard)
    status = d.yak
      ? yakStatus(d.yak.kind)
      : view.hand.length % 3 === 0 &&
          view.drawn === null &&
          view.melds[me]?.length
        ? "뽕! 한 장 더 버리세요."
        : "버릴 카드를 누르세요.";
  else if (view.phase === "call") status = "뽕 응답을 기다리는 중…";
  else status = online ? `${name(view.turn)} 차례` : `${name(view.turn)} 차례…`;

  // 판이 막 끝난 장면이면 모든 게임처럼 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const ended = events.find(
    (e): e is Extract<GameEvent, { type: "roundEnded" }> =>
      e.type === "roundEnded",
  );
  const winners = ended ? roundWinners(ended.result.scores) : [];
  const banner: Banner | null =
    ended && !mission
      ? {
          won: winners.includes(me),
          draw: winners.includes(me) && winners.length > 1,
          detail: endText(ended.result, name, view.rules.bagaji),
        }
      : null;
  const roundWinnersNow = result ? roundWinners(result.scores) : [];
  const outcome: Outcome | null =
    !result || view.retired
      ? null
      : roundWinnersNow.includes(me)
        ? roundWinnersNow.length > 1
          ? "draw"
          : "win"
        : "loss";

  const callOpen = view.call !== null;
  const { center, hud } = layout;
  const { width: pileW, countOnCard } = pileSize(layout);
  const myHand = roundOver && result ? (result.hands[me] ?? []) : view.hand;
  // 결과 상자가 떠 있으면 온라인 알림은 상자 안에 둔다
  const boxed = roundOver && !bannerUp;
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
      {...(result && !view.retired
        ? { summary: endText(result, name, view.rules.bagaji) }
        : {})}
      {...(roundOver ? { className: "max-w-md px-4 py-2" } : {})}
    />
  );

  return shell(
    <>
      <HwatuHud
        rect={hud}
        stacked={layout.orientation === "portrait"}
        title="← 나이롱뽕"
        onExit={onExit}
        mission={barMission.bar}
        online={online}
        mySeat={me}
        reconnecting={reconnecting}
        hostLeft={hostLeft}
        settings={
          <BoardSettingsButton
            useStore={useNyrongppongSettings}
            levels={NYRONGPPONG_LEVELS}
            solo={!online && !mission}
            rules={online ? ruleListOf(nyrongppongRoom, view.rules) : undefined}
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
            {view.roundNumber}/{view.rules.rounds}판
            {online ? "" : ` · 컴퓨터(${levelName})`} · 뽕{" "}
            {view.rules.callSeconds}초
          </>
        }
      />

      {/* 다른 사람 손패 뒷면(자리 판 뒤에서 판 쪽으로)과 자리 판 */}
      {dealing && (
        <HwatuDeal
          layout={layout}
          seats={n}
          dealerOffset={(view.dealer - me + n) % n}
          hand={HAND_SIZE}
          floor={0}
          deckLeft={view.deckCount}
          dealKey={String(view.roundNumber)}
          pattern={NYRONGPPONG_DEAL_PATTERN}
        />
      )}
      {!roundOver &&
        !dealing &&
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
            shout={shouts.has(seat)}
          />
        ) : null;
      })}

      <HwatuBoard
        rect={center}
        notes={layout.notes}
        label="가운데"
        dim={roundOver}
        footer={
          !roundOver && (
            <>
              {outcomeView}
              <p
                className={cn(
                  "max-w-full text-white/60 text-xs",
                  layout.notes === "beside"
                    ? "break-keep text-center"
                    : "truncate",
                )}
              >
                {penaltyLabel(handValue(view.hand))}
                {view.drawn ? ` · 가져온 카드: ${cardOf(view.drawn).name}` : ""}
              </p>
            </>
          )
        }
        overlay={
          <ResultBanner
            banner={banner}
            seq={view.roundNumber}
            onShowChange={setBannerUp}
          />
        }
      >
        <div
          className={cn(
            "flex items-center justify-center",
            layout.notes === "beside" && !roundOver
              ? "shrink-0 gap-3 pl-2"
              : "w-full gap-8",
            dealing && "invisible",
          )}
        >
          <HwatuDeck
            count={view.deckCount}
            width={pileW * 0.85}
            countOnCard={countOnCard}
          />
          <div className="flex flex-col items-center gap-1">
            <div
              data-discard
              className={cn(
                "relative rounded-lg",
                callOpen &&
                  "ring-4 ring-rose-500 ring-offset-2 ring-offset-transparent",
              )}
            >
              {top ? (
                <HwatuCardView
                  id={top}
                  flip={top}
                  width={pileW}
                  className="pile-top"
                />
              ) : (
                <div
                  className="rounded-md border border-white/20 border-dashed"
                  style={{
                    width: pileW,
                    height: cardHeight(HWATU_SHAPE, pileW),
                  }}
                />
              )}
              {countOnCard && (
                <CountOnCard
                  label="버린 패 "
                  count={view.pile.length}
                  width={pileW}
                />
              )}
            </div>
            {!countOnCard && (
              <span data-pile-count className="text-white/70 text-xs">
                버린 패 {view.pile.length}장
              </span>
            )}
          </div>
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
              <div className="flex flex-wrap justify-center gap-2">
                {view.phase === "roundEnd" &&
                  !view.continued[me] &&
                  !hostLeft &&
                  view.turn !== NO_TURN && (
                    <button
                      type="button"
                      onClick={() => send({ type: "continue" })}
                      className={HWATU_PRIMARY}
                    >
                      다음 판
                    </button>
                  )}
                {view.phase === "gameOver" && !mission && (
                  <RoundEndButtons
                    onRestart={online ? undefined : onRestart}
                    onHome={onExit}
                    primaryClass={HWATU_PRIMARY}
                    secondaryClass={HWATU_SECONDARY}
                  />
                )}
              </div>
            </>
          }
          side={
            <>
              {view.retired || !result ? (
                <HwatuTotals totals={view.totals} name={name} me={me} />
              ) : (
                <div className="rounded-2xl border border-white/15 bg-black/60 px-3 py-1">
                  <RoundTable view={view} name={name} />
                </div>
              )}
              {online && <HwatuVerifyLines />}
            </>
          }
        />
      )}

      {online && (
        <HwatuOnlineNotes hud={hud}>
          <FairBar
            me={me}
            over={view.phase === "gameOver" || !!hostLeft}
            onExit={onExit}
          />
          {!boxed && alerts}
        </HwatuOnlineNotes>
      )}

      {/* 내 자리: 내 뽕 */}
      <SeatPlate
        view={view}
        seat={me}
        name="나"
        rect={layout.myPlate}
        shout={false}
        mine
      />

      {/* 내 단추(방장이 나가 끝난 판에서는 두지 않는다) */}
      {layout.actions && !hostLeft && (
        <HwatuActions rect={layout.actions} packed={layout.packedActions}>
          {d?.kind === "call" && view.call && (
            <div className="flex w-full items-center gap-2 group-data-narrow/act:gap-1">
              <button
                type="button"
                onClick={() => send({ type: "call" })}
                className="ppong-button relative flex-1 overflow-hidden rounded-2xl bg-rose-600 py-2 font-black text-2xl shadow-[0_0_24px_rgba(244,63,94,0.7)] hover:bg-rose-500 group-data-narrow/act:h-10 group-data-narrow/act:py-0 group-data-narrow/act:text-xl"
              >
                뽕!
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1.5 bg-amber-300"
                  style={{
                    width: `${(callLeft / (view.rules.callSeconds * 1000)) * 100}%`,
                  }}
                />
              </button>
              <button
                type="button"
                onClick={() => send({ type: "pass" })}
                className="whitespace-nowrap rounded-2xl bg-white/10 px-3 py-3 text-sm group-data-narrow/act:h-10 group-data-narrow/act:px-1 group-data-narrow/act:py-0 group-data-narrow/act:text-[13px]"
              >
                넘기기
              </button>
            </div>
          )}
          {d?.kind === "draw" && (
            <>
              {d.canStop && (
                <HwatuAct
                  cell="confirm"
                  primary
                  onClick={() => send({ type: "stop" })}
                >
                  스톱
                </HwatuAct>
              )}
              <HwatuAct
                cell="wide"
                onClick={() => send({ type: "draw" })}
                className="bg-white/15"
              >
                한 장 가져오기
              </HwatuAct>
            </>
          )}
          {myDiscard && d.yak && (
            <HwatuAct
              cell="wide"
              primary
              onClick={() => send({ type: "declare" })}
            >
              약 내기: {YAK_NAMES[d.yak.kind]}({minusOnly(d.yak.value, 0)}점)
            </HwatuAct>
          )}
          {myDiscard && selected && (
            <HwatuAct
              cell="confirm"
              onClick={() => discard(selected)}
              className="bg-white/15"
            >
              {/* 고른 카드는 손패에서 떠 있어, 좁으면 이름은 화면 읽기에만 남긴다 */}
              <span className="group-data-narrow/act:@max-[280px]/act:sr-only">
                {cardOf(selected).name}{" "}
              </span>
              버리기
            </HwatuAct>
          )}
          {!online && !mission && !roundOver && (
            <HwatuAct cell="undo" disabled={!canUndo} onClick={() => undo()}>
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
        <section
          aria-label="내 손패"
          data-flip-zone="hand"
          onPointerDownCapture={(e) => {
            pointer.current = e.pointerType;
          }}
          className={cn("flex justify-center", myDiscard && HAND_DRAG)}
        >
          {myHand.map((id, i) => (
            <HwatuCardView
              key={id}
              id={id}
              flip={id}
              width={layout.hand.card.w}
              selected={selected === id}
              highlight={
                view.drawn === id ||
                (d?.kind === "call" &&
                  view.call !== null &&
                  cardOf(id).month === cardOf(view.call.card).month)
              }
              style={{
                ...(i > 0
                  ? {
                      marginLeft:
                        handStepFor(layout, myHand.length) - layout.hand.card.w,
                    }
                  : {}),
                ...(controls.dragArmed && selected === id
                  ? liftedStyle(layout.hand.card.w)
                  : {}),
              }}
              {...(myDiscard ? { onClick: () => onCard(id) } : {})}
            />
          ))}
        </section>
      </div>
    </>,
  );
}
