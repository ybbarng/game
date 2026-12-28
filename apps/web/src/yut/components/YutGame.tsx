"use client";

import {
  type GameResult,
  HOME,
  type MoveOption,
  pendingSeats,
  STEADY_GESTURE,
  sideCount,
  sideOf,
  type ThrowValue,
  throwName,
  type YutView,
} from "@game/yut-engine";
import { useEffect, useState } from "react";
import { ChatBox } from "@/components/ChatBox";
import { GameHeader } from "@/components/GameHeader";
import { BoardSettingsButton } from "@/components/GameSettingsMenu";
import { ALERT_SLOT, BoardOnlineAlerts } from "@/components/OnlineAlerts";
import { ResignButton } from "@/components/ResignButton";
import { ResultBanner } from "@/components/ResultBanner";
import { RoundEndButtons } from "@/components/RoundEndButtons";
import { RoundOutcome } from "@/components/RoundOutcome";
import { ruleListOf } from "@/components/rules/rule-list";
import { SAFE_PY3_PX4 } from "@/components/safe-area";
import {
  MISSION_PAD_TOP,
  MissionOverlay,
  type MissionProps,
} from "@/components/tutorial/MissionOverlay";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { NAME_DOT } from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";
import { subj } from "@/lib/josa";
import { boardMayAct, boardMayTake } from "@/lib/space-for-focused";
import { useAutoClear } from "@/lib/use-auto-clear";
import { useChatBubbles } from "@/net/use-chat-bubbles";
import { outcomeFor, yutKit } from "../kit";
import { yutOnline } from "../online";
import { sceneOf } from "../scene";
import { yutSession } from "../session";
import { useYutSettings, YUT_LEVELS } from "../settings";
import { useYut } from "../store";
import { resultLabel } from "../toss/plan";
import {
  clockRows,
  PendingChips,
  PieceToken,
  SeatClocks,
  SeatRing,
  SideTray,
  seatLabel,
  sideLabel,
  useSplit,
} from "./parts";
import { ThrowPad, TOO_LOW_NOTICE } from "./ThrowPad";
import { TossMat } from "./TossMat";
import { YutBoard } from "./YutBoard";
import "@/yut/components/yut.css";

/** 윷놀이 화면 배경: 저녁 마당 */
export const YUT_BG =
  "bg-[radial-gradient(ellipse_at_top,#7c2d12_0%,#3b170a_45%,#1f0d07_100%)]";

function resultText(
  result: GameResult | null,
  view: YutView,
  name: (seat: number) => string,
): string {
  const mySide = sideOf(view.rules, view.mySeat);
  if (!result) return QUIT_STATUS;
  const won = result.side === mySide;
  const winner =
    result.side === null ? null : sideLabel(view, result.side, name);
  switch (result.kind) {
    case "finish":
      return won
        ? "말을 모두 냈어요! 이겼어요."
        : `${subj(winner ?? "상대")} 먼저 말을 모두 냈어요.`;
    case "resign":
      if (result.seat === view.mySeat) return "기권했어요.";
      return winner === null
        ? `${subj(name(result.seat))} 기권해 끝났어요.`
        : won
          ? `${subj(name(result.seat))} 기권해 이겼어요.`
          : `${subj(name(result.seat))} 기권했어요.`;
    case "forfeit":
      return result.seat === view.mySeat
        ? "던지기 고리를 공개하지 않아 졌어요."
        : `${subj(name(result.seat))} 공개하지 않아 끝났어요.`;
    case "time":
      return result.seat === view.mySeat
        ? "시간을 다 써서 졌어요."
        : `${subj(name(result.seat))} 시간을 다 썼어요.`;
  }
}

function bannerOf(result: GameResult | null, view: YutView): Banner {
  const outcome = outcomeFor(result, sideOf(view.rules, view.mySeat));
  const detail =
    result?.kind === "finish"
      ? `말 ${view.rules.pieces}개 모두 남`
      : result?.kind === "resign"
        ? "기권"
        : result?.kind === "forfeit"
          ? "공개하지 않음"
          : result?.kind === "time"
            ? "시간패"
            : null;
  return { won: outcome === "win", draw: outcome === "draw", detail };
}

/** 대국 화면: 위(가로는 왼쪽)에 윷판, 아래(가로는 오른쪽)에 윷가락·결과·던지기·편별 말 */
export function YutGame({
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
    view,
    host,
    local,
    notice,
    level,
    seatNames,
    reconnecting,
    hostLeft,
    invalid,
    events,
    offlineSeats,
  } = useYut();
  const submit = useYut((s) => s.submit);
  const throwGesture = useYut((s) => s.throwGesture);
  const setNotice = useYut((s) => s.setNotice);
  const undo = useYut((s) => s.undo);
  const canUndo = useYut((s) => s.canUndo());
  const clearNotice = useYut((s) => s.clearNotice);
  const tossing = useYut((s) => s.tossing);
  const landed = useYut((s) => s.landed);
  const split = useSplit();
  const recentChat = useChatBubbles();
  const [selected, setSelected] = useState<ThrowValue | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [armed, setArmed] = useState<number | null>(null);

  useAutoClear(notice, clearNotice);

  // 방장이 나갔으면 던질 것도 옮길 것도 없다(받은 화면은 하던 차례 그대로다)
  const decision = hostLeft ? null : (view?.decision ?? null);
  const scene = view ? sceneOf(view.phase, tossing) : "throw";
  const moving = scene === "move";
  // 던진 윷이 구르는 동안(던지는 장면)에는 말을 고르지 않는다
  const options: MoveOption[] =
    decision?.kind === "move" && moving ? decision.options : [];
  const usable = new Set(options.map((o) => o.value));
  const value =
    selected !== null && usable.has(selected)
      ? selected
      : (view?.pending.find((v) => usable.has(v)) ?? null);
  const movable = new Map(
    options.filter((o) => o.value === value).map((o) => [o.from, o] as const),
  );
  const previewFrom = hover ?? armed;
  const preview =
    previewFrom !== null ? (movable.get(previewFrom) ?? null) : null;

  const move = (from: number) => {
    const option = movable.get(from);
    if (!option) return;
    setArmed(null);
    setHover(null);
    submit({ type: "move", value: option.value, from });
  };
  const pick = (from: number, pointerType: string) => {
    // 마우스·키보드는 누르면 바로, 터치는 겨누고(갈 곳을 보이고) 다시 누르면 움직인다.
    if (pointerType === "touch" || pointerType === "pen") {
      if (armed === from) move(from);
      else setArmed(from);
      return;
    }
    move(from);
  };

  // 차례가 바뀌거나 모아 둔 결과가 바뀌면 겨눈 말과 고른 결과를 푼다(다음은 처음 쓸 수 있는 결과부터).
  const pendingKey = view ? `${view.turn}:${view.pending.join(",")}` : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: 결과·차례가 바뀔 때만 푼다
  useEffect(() => {
    setArmed(null);
    setHover(null);
    setSelected(null);
  }, [pendingKey]);

  // 키보드: 숫자로 결과 고르기(1 도 ~ 5 모, 0·b 빽도), Enter·Space로 던지기·겨눈 말 움직이기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!boardMayTake(e)) return;
      const map: Record<string, ThrowValue> = {
        "1": 1,
        "2": 2,
        "3": 3,
        "4": 4,
        "5": 5,
        "0": -1,
        b: -1,
      };
      const chosen = map[e.key];
      if (chosen !== undefined && usable.has(chosen)) {
        setSelected(chosen);
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && boardMayAct(e)) {
        if (decision?.kind === "throw") {
          e.preventDefault();
          if (!tossing) throwGesture(STEADY_GESTURE);
        } else if (armed !== null) {
          e.preventDefault();
          move(armed);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!view || !host) return null;
  const me = host.seat;
  const mySide = sideOf(view.rules, me);
  const online = local === null;
  const players = view.rules.players;
  const name = (seat: number) => seatLabel(seat, me, seatNames, players - 1);
  /** 4초 안에 그 자리에서 한 말(온라인만) */
  const chatBubble = (seat: number): string | null =>
    online ? recentChat(seat) : null;
  const levelName = YUT_LEVELS.find((l) => l.value === level)?.label ?? "";
  const result = view.result;
  const gameOver = view.phase === "gameOver";
  /** 더 던지거나 옮길 일이 없다 */
  const allDone = gameOver || hostLeft !== false;
  const myTurn = view.turn === me;
  const turnName = name(view.turn);

  let status: string;
  if (gameOver) status = resultText(result, view, name);
  // 방장이 나가 끝난 것은 위 알림이 말한다. 차례 안내를 남기지 않는다
  else if (allDone) status = "";
  // 던진 윷이 구르거나 결과를 보이는 동안은 다음 단계(윷·모 뒤 다시 던지기, 차례 넘김 등)보다 먼저 그 윷을 알린다
  else if (tossing)
    status =
      landed && view.lastThrow
        ? `${view.lastThrow.seat === me ? "내" : `${name(view.lastThrow.seat)}의`} 윷: ${resultLabel(view.lastThrow)}`
        : "윷이 구르는 중…";
  else if (view.phase === "commit")
    status = "모두의 기기가 던지기 사슬을 약속하는 중…";
  else if (view.phase === "throw")
    status = myTurn ? "내 차례 — 윷을 던지세요." : `${turnName}의 차례`;
  else if (view.phase === "reveal" || view.phase === "open")
    status = "모두의 기기가 함께 던지는 중…";
  else if (decision?.kind === "move")
    status =
      options.length > 0
        ? `움직일 말을 고르세요. 남은 결과: ${view.pending.map((v) => throwName(v)).join(", ")}`
        : "쓸 수 있는 결과가 없어요.";
  else status = `${subj(turnName)} 말을 고르는 중…`;

  const ended = events.find((e) => e.type === "gameEnded");
  // 결과 없이 그만둔 게임은 승패·비김을 보이지 않는다.
  const banner: Banner | null =
    ended?.type === "gameEnded" && !mission && result !== null
      ? bannerOf(result, view)
      : null;
  const outcome =
    gameOver && result !== null ? outcomeFor(result, mySide) : null;
  const waitingOn = pendingSeats({ ...view, keys: [] });
  const waitingOffline =
    online &&
    !allDone &&
    (view.phase === "commit" || view.phase === "reveal") &&
    waitingOn.some((s) => offlineSeats.includes(s));
  const hostRoom = yutSession.host;
  const homeOption = movable.get(HOME) ?? null;
  const sides = sideCount(view.rules);
  const summary = Array.from({ length: sides }, (_, side) => {
    const done = view.pieces.filter(
      (p) => p.side === side && p.point === -2,
    ).length;
    // 좁은 상자에서 「컴퓨터 3 0/4」가 갈리지 않고, 「·」가 줄 첫머리에 오지 않게 한다
    return `${sideLabel(view, side, name)} ${done}/${view.rules.pieces}`.replaceAll(
      " ",
      "\u00a0",
    );
  }).join(NAME_DOT);

  return (
    <main
      data-game="yut"
      className={cn(
        "relative isolate flex min-h-dvh flex-col items-center gap-3 overflow-x-clip px-4 py-3 text-white split:grid split:grid-cols-[minmax(0,min(38rem,calc(100dvh-4.5rem)))_minmax(0,22rem)] split:content-start split:items-start split:justify-center split:gap-x-6 lg:py-5",
        SAFE_PY3_PX4,
        YUT_BG,
        mission && MISSION_PAD_TOP,
      )}
    >
      {mission && <MissionOverlay mission={mission} top={8} />}
      {/* 머리줄과 알림을 한 칸에 모은다. 따로 두면 두 칸 배치에서 알림이 판 아래 줄에 놓이고 오른쪽 칸도 따라 내려간다 */}
      <div className="flex w-full flex-col items-center gap-3 split:col-span-2">
        <GameHeader
          className="max-w-xl split:max-w-none"
          exitLabel="← 윷놀이"
          onExit={onExit}
          info={`${view.rules.mode === "team" ? "2:2 편" : players === 2 ? "1:1" : `${players}인`} · 말 ${view.rules.pieces}개${online ? "" : ` · 컴퓨터 ${levelName}`}`}
          settings={
            <BoardSettingsButton
              useStore={useYutSettings}
              levels={YUT_LEVELS}
              solo={!online && !mission}
              rules={online ? ruleListOf(yutOnline, view.rules) : undefined}
              onQuit={
                !gameOver && !online && !mission
                  ? () => submit(yutKit.quitAction ?? yutKit.retireAction)
                  : undefined
              }
            />
          }
        />

        {online && (
          <div className={cn(ALERT_SLOT, "w-full max-w-xl split:max-w-none")}>
            <BoardOnlineAlerts
              invalid={invalid}
              reconnecting={reconnecting}
              hostLeft={hostLeft}
              onExit={onExit}
            />
          </div>
        )}
        {waitingOffline && (
          <div
            role="alert"
            className="wrap-anywhere flex w-full max-w-xl flex-wrap items-center justify-center gap-2 break-keep rounded-xl bg-rose-800/80 px-3 py-2 text-center text-sm split:max-w-none"
          >
            <span>
              연결이 끊긴 사람이 있어요. 던지기 고리는 그 기기에만 있어 컴퓨터가
              대신 공개할 수 없어요.
            </span>
            {hostRoom && (
              <button
                type="button"
                onClick={() => hostRoom.abandon()}
                className="min-h-11 rounded-lg bg-white px-3 py-1 font-semibold text-black"
              >
                기다리지 않고 끝내기
              </button>
            )}
          </div>
        )}
      </div>

      {/*
        두 장면(docs/37 15절). 휴대폰 세로: 같은 자리에서 멍석(던지는 장면)과 윷판(말 옮기는 장면)이 바뀐다.
        PC·눕힌 휴대폰: 왼쪽 윷판, 오른쪽 위 멍석으로 나란히(yut.css)
      */}
      <div
        className="yut-stage w-full max-w-[min(32rem,calc(100dvh-16rem))] min-w-64"
        data-scene={scene}
        data-done={allDone || undefined}
        // 멍석 아래에 올 사람 줄과 시간 줄 수(yut.css)
        style={
          {
            "--yut-rows": sides + clockRows(view.clocks),
          } as React.CSSProperties
        }
      >
        <div className="yut-layer yut-mat-layer" data-mat>
          <TossMat view={view} visible={!moving || split} over={allDone} />
          <SeatRing
            view={view}
            name={name}
            bubble={chatBubble}
            done={allDone}
          />
          {/* 모아 둔 결과(윷·모 뒤). 윷이 구르는 동안에는 결과를 미리 알리지 않게 숨긴다 */}
          {!moving && !tossing && view.pending.length > 0 && (
            <div className="pointer-events-none absolute top-2 left-2 z-[6]">
              <PendingChips
                values={view.pending}
                selected={null}
                usable={usable}
              />
            </div>
          )}
        </div>
        <div className="yut-layer yut-board-layer">
          <YutBoard
            view={view}
            events={events}
            movable={movable}
            preview={preview}
            onHover={setHover}
            onPick={pick}
          />
        </div>
      </div>

      {/*
        아래(세로)·오른쪽(가로): 던지는 장면은 내 손의 윷, 말 옮기는 장면은 모은 결과와 새 말.
        끝나면 던질 것도 옮길 것도 없으니 이 자리를 비우고, 결과와 단추가 여기에 온다(사람 줄과 채팅은 그 아래로)
      */}
      <div
        className={cn(
          "yut-hand flex h-36 w-full max-w-xl flex-col items-center justify-center gap-2 split:col-start-2 short-landscape:h-28",
          allDone && "hidden",
        )}
      >
        {moving && (
          <PendingChips
            values={view.pending}
            selected={value}
            usable={usable}
            {...(decision?.kind === "move" ? { onSelect: setSelected } : {})}
          />
        )}
        {decision?.kind === "move" && homeOption && (
          <button
            type="button"
            data-new-piece
            aria-pressed={armed === HOME}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(HOME)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
            onFocus={() => setHover(HOME)}
            onBlur={() => setHover(null)}
            onClick={(e) =>
              pick(
                HOME,
                (e.nativeEvent as PointerEvent).pointerType || "keyboard",
              )
            }
            className={cn(
              "flex items-center gap-2 rounded-xl border border-amber-200/40 bg-black/35 px-3 py-1.5 text-sm",
              armed === HOME && "ring-2 ring-yellow-300",
            )}
          >
            <PieceToken side={mySide} size={18} />새 말 내기
            {value !== null ? ` (${throwName(value)})` : ""}
          </button>
        )}
        {/* 앞 윷이 구르거나 결과를 보이는 동안(윷·모 뒤)에는 손의 윷을 내밀지 않는다 */}
        {decision?.kind === "throw" && !moving && !tossing && (
          <ThrowPad
            onThrow={throwGesture}
            onTooLow={() => setNotice(TOO_LOW_NOTICE)}
          />
        )}
      </div>

      <div
        className={cn(
          "flex w-full max-w-xl flex-col gap-2 split:col-start-2",
          allDone && "order-1",
        )}
      >
        <SideTray
          view={view}
          name={name}
          offline={offlineSeats.filter((seat) => seat !== me)}
          // 끝난 게임에는 차례가 없다(차례 표시를 남기지 않는다).
          turnSide={allDone ? -1 : sideOf(view.rules, view.turn)}
        />
        <SeatClocks view={view} name={name} done={allDone} />
      </div>

      <div className="relative w-full max-w-xl split:col-start-2">
        <RoundOutcome
          outcome={outcome}
          status={notice ?? status}
          summary={`난 말 ${summary}`}
        />
        <ResultBanner banner={banner} seq={view.roundNumber} />
      </div>

      {/* 방장이 나가 끝난 판에서는 판 단추를 두지 않는다(알림의 「처음으로」만) */}
      {!hostLeft && (
        <div className="flex w-full max-w-xl flex-wrap justify-center gap-2 split:col-start-2">
          {!gameOver && (
            <>
              {!online && !mission && (
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={() => undo()}
                  className="rounded-xl border border-white/10 bg-black/35 px-4 py-2 text-sm disabled:opacity-40"
                >
                  무르기
                </button>
              )}
              <ResignButton
                resetKey={pendingKey}
                onResign={() => submit({ type: "resign" })}
                className="rounded-xl border border-white/10 bg-black/35 px-4 py-2 text-sm"
              />
            </>
          )}
          {gameOver && !mission && (
            <RoundEndButtons
              onRestart={online ? undefined : onRestart}
              onHome={onExit}
            />
          )}
        </div>
      )}

      {online && (
        <div
          className={cn(
            "w-full max-w-xl split:col-start-2",
            allDone && "order-1",
          )}
        >
          <ChatBox mySeat={me} />
        </div>
      )}
    </main>
  );
}
