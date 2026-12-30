"use client";

import {
  type Action,
  areaOwners,
  atariStones,
  type BadukView,
  countArea,
  pointName,
  STONE_NAMES,
  seatToMove,
  stoneOfSeat,
  timeControlOf,
} from "@game/baduk-engine";
import { createRng } from "@game/mighty-engine";
import { useEffect, useState } from "react";
import { BoardSeat, BoardTable } from "@/components/board-game/BoardTable";
import { ChatBox } from "@/components/ChatBox";
import { GameClock } from "@/components/GameClock";
import { GameHeader } from "@/components/GameHeader";
import { BoardSettingsButton } from "@/components/GameSettingsMenu";
import { HintButton, useHint } from "@/components/HintButton";
import { BoardOnlineAlerts } from "@/components/OnlineAlerts";
import { ResignButton } from "@/components/ResignButton";
import { ResultBanner } from "@/components/ResultBanner";
import { RoundEndButtons } from "@/components/RoundEndButtons";
import { type Outcome, RoundOutcome } from "@/components/RoundOutcome";
import { ruleListOf } from "@/components/rules/rule-list";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import {
  MissionOverlay,
  type MissionProps,
} from "@/components/tutorial/MissionOverlay";
import { adviseWith } from "@/game/bot-runner";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { useViewAfterHost } from "@/game/view-after-host";
import { cn } from "@/lib/cn";
import { useAutoClear } from "@/lib/use-auto-clear";
import { badukKit, countText } from "../kit";
import { badukOnline } from "../online";
import { BADUK_LEVELS, useBadukSettings } from "../settings";
import { useBaduk } from "../store";
import { BadukBoard } from "./BadukBoard";

/** 돌 그림(판 위 돌과 같은 빛과 그림자) */
export function StoneDot({
  black,
  className,
}: {
  black: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "size-5 shrink-0 rounded-full shadow-[1px_2px_2px_rgba(0,0,0,0.5)]",
        className,
      )}
      style={{
        background: black
          ? "radial-gradient(circle at 36% 32%, #6b6b6b, #2a2a2a 35%, #050505)"
          : "radial-gradient(circle at 36% 32%, #ffffff, #f1f0ec 55%, #b9b6ae)",
      }}
    />
  );
}

/** 자리판: 돌 색, 이름, 따낸 돌, 이긴 판 수, 대국 시계, 차례 빛 */
function PlayerPlate({
  view,
  seat,
  name,
  who,
}: {
  view: BadukView;
  seat: number;
  name: string;
  who: "me" | "opponent";
}) {
  const stone = stoneOfSeat(view, seat);
  const turn = view.phase === "play" && seatToMove(view) === seat;
  const control = timeControlOf(view.rules);
  return (
    <BoardSeat
      who={who}
      turn={turn}
      name={name}
      offline={useBaduk((s) => s.offlineSeats.includes(seat))}
      token={<StoneDot black={stone === 1} className="block size-6" />}
      // 한 판짜리면 이긴 판 수는 뜻이 없어 감춘다
      score={
        view.rules.winsToFinish > 1 ? `${view.wins[seat] ?? 0}승` : undefined
      }
      detail={`따냄 ${view.prisoners[stone]}`}
      clock={
        control &&
        view.clocks?.[seat] && (
          <GameClock
            clock={view.clocks[seat]}
            control={control}
            running={turn}
            large
          />
        )
      }
    />
  );
}

/** 대국 화면 */
export function BadukGame({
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
    seatNames,
    reconnecting,
    hostLeft,
    invalid,
    events,
  } = useBaduk();
  const view = useViewAfterHost(badukKit, useBaduk);
  const submit = useBaduk((s) => s.submit);
  const undo = useBaduk((s) => s.undo);
  const canUndo = useBaduk((s) => s.canUndo());
  const clearNotice = useBaduk((s) => s.clearNotice);
  const [aim, setAim] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);
  const atariHint = useBadukSettings((s) => s.atariHint);
  const played = view?.played.length ?? 0;
  // 힌트: 컴퓨터가 고른 자리(쉬기면 "pass"). 수가 오가면 지운다.
  const { hint, showHint, thinking, ask } = useHint<number | "pass">(played);

  useAutoClear(notice, clearNotice);

  // 수가 오가면 겨눈 자리를 푼다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 둔 수가 늘 때만 푼다
  useEffect(() => {
    setAim(null);
  }, [played]);

  if (!view || !host) return null;
  const me = host.seat;
  const size = view.rules.size;
  const myStone = stoneOfSeat(view, me);
  const myTurn = view.decision?.kind === "move";
  const levelName = BADUK_LEVELS.find((l) => l.value === level)?.label ?? "";
  const online = local === null;
  const opponent = online
    ? (seatNames?.[1 - me] ?? "상대")
    : `컴퓨터(${levelName})`;
  const result = view.result;
  const last = view.played.at(-1);
  const lastMove = last && "at" in last ? last.at : null;
  const opponentPassed = view.phase === "play" && view.passes > 0;

  let status: string;
  if (view.phase === "play")
    status = myTurn
      ? aim !== null
        ? `내 차례 · ${pointName(aim, size)}`
        : opponentPassed
          ? "상대가 쉬었어요 — 나도 쉬면 판 위 그대로 세요."
          : "내 차례예요."
      : online
        ? `${opponent}의 차례`
        : "컴퓨터가 생각하는 중…";
  else if (view.retired) status = QUIT_STATUS;
  else if (result?.seat === me)
    status =
      result.kind === "score"
        ? "세어 보니 이겼어요!"
        : result.kind === "resign"
          ? "상대가 기권했어요."
          : "상대 시간이 다 돼 이겼어요!";
  else
    status =
      result?.kind === "score"
        ? "세어 보니 졌어요."
        : result?.kind === "resign"
          ? "기권했어요."
          : "시간이 다 돼 졌어요.";

  // 판이 막 끝난 장면이면 모든 게임처럼 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const ended = events.find((e) => e.type === "roundEnded");
  const detailOf = (r: NonNullable<BadukView["result"]>) =>
    r.kind === "score"
      ? countText(r.count)
      : r.kind === "resign"
        ? r.seat === me
          ? "상대 기권"
          : "기권"
        : r.seat === me
          ? "상대 시간 끝"
          : "시간패";
  const banner: Banner | null =
    ended?.type === "roundEnded" && !mission
      ? { won: ended.result.seat === me, detail: detailOf(ended.result) }
      : null;
  const outcome: Outcome | null =
    result === null || view.retired
      ? null
      : result.seat === me
        ? "win"
        : "loss";

  // 판 끝 세기 결과나 "세어 보기"를 누르면 자리 주인을 판에 보인다.
  // 상대가 쉬어 내가 쉬면 판이 끝나는 때도 미리 세어 보인다(죽은 돌을 남긴 채 쉬어 지는 일을 막는다).
  const passEnds = opponentPassed && myTurn;
  const showOwners =
    (result?.kind === "score" && view.phase !== "play") ||
    ((counting || passEnds) && view.phase === "play");
  const owners = showOwners ? areaOwners(view.board) : null;
  const liveCount =
    counting || passEnds ? countArea(view.board, view.rules.komi) : null;
  const passWins =
    liveCount !== null &&
    (myStone === 1
      ? liveCount.black > liveCount.white
      : liveCount.white > liveCount.black);
  const atari =
    atariHint && view.phase === "play" ? atariStones(view.board) : null;
  const myAtari = myTurn && atari?.some((i) => view.board[i] === myStone);
  if (
    view.phase === "play" &&
    myTurn &&
    typeof hint === "number" &&
    aim === hint
  )
    status = `힌트: 초록 고리 ${pointName(hint, size)}에 두어 보세요.`;
  if (view.phase === "play" && myTurn && aim === null) {
    if (hint === "pass") status = "힌트: 지금은 쉬어도 돼요.";
    else if (passEnds)
      status = passWins
        ? "상대가 쉬었어요 — 나도 쉬면 이대로 세어 이겨요."
        : "상대가 쉬었어요 — 지금 쉬면 져요. 집 안 죽은 돌을 따냈나요?";
    else if (myAtari)
      status = "내 돌이 단수예요(빨간 테두리) — 달아나거나 이어 보세요.";
  }

  const gameOver = view.phase === "gameOver";
  const summaryParts = [
    `나 ${view.wins[me] ?? 0} : ${view.wins[1 - me] ?? 0} ${opponent}`,
  ];
  if (result?.kind === "score") summaryParts.push(countText(result.count));

  return (
    <BoardTable
      game="baduk"
      mission={!!mission}
      overlay={mission && <MissionOverlay mission={mission} top={8} />}
      header={
        <GameHeader
          exitLabel="← 바둑"
          onExit={onExit}
          info={`나는 ${STONE_NAMES[myStone]} · ${size}줄 · 덤 ${view.rules.komi} · ${view.roundNumber}판째`}
          settings={
            <BoardSettingsButton
              useStore={useBadukSettings}
              levels={BADUK_LEVELS}
              solo={!online && !mission}
              rules={online ? ruleListOf(badukOnline, view.rules) : undefined}
              onQuit={
                !gameOver && !online && !mission
                  ? () => submit(badukKit.quitAction ?? badukKit.retireAction)
                  : undefined
              }
            />
          }
        />
      }
      alerts={
        online && (
          <BoardOnlineAlerts
            invalid={invalid}
            reconnecting={reconnecting}
            hostLeft={hostLeft}
            onExit={onExit}
          />
        )
      }
      opponent={
        <PlayerPlate view={view} seat={1 - me} name={opponent} who="opponent" />
      }
      me={<PlayerPlate view={view} seat={me} name="나" who="me" />}
      board={
        <>
          <BadukBoard
            board={view.board}
            size={size}
            myStone={myStone}
            canPlay={myTurn}
            legal={view.legal}
            lastMove={lastMove}
            aim={aim}
            onAim={setAim}
            onPlace={(at) => submit({ type: "place", at })}
            owners={owners}
            atari={atari}
            hint={typeof hint === "number" ? hint : null}
          />
          <ResultBanner banner={banner} seq={view.roundNumber} />
        </>
      }
      status={
        <RoundOutcome
          outcome={outcome}
          status={notice ?? status}
          quiet={!notice && myTurn && aim !== null && aim !== hint}
          summary={summaryParts.join(" · ")}
        />
      }
      actions={
        // 방장이 나가 끝난 판에서는 판 단추를 두지 않는다(알림의 「처음으로」만)
        !hostLeft && (
          <div className="flex w-full flex-wrap justify-center gap-2">
            {liveCount && view.phase === "play" && (
              <p className="w-full text-center text-sm text-white/80">
                지금 세면 {countText(liveCount)}
              </p>
            )}
            {view.phase === "play" && (
              <>
                {/* 자리는 늘 잡아 두고 겨눴을 때만 보인다(단추가 생기며 판이 밀려 두 번째 누르기가 빗나가지 않게) */}
                <button
                  type="button"
                  disabled={aim === null || !myTurn}
                  onClick={() => {
                    if (aim === null) return;
                    const at = aim;
                    setAim(null);
                    submit({ type: "place", at });
                  }}
                  className={cn(
                    "rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black",
                    (aim === null || !myTurn) && "invisible",
                  )}
                >
                  여기 두기
                </button>
                {!online && !mission && (
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => {
                      setAim(null);
                      undo();
                    }}
                    className="rounded-xl bg-white/10 px-4 py-2 disabled:opacity-40"
                  >
                    무르기
                  </button>
                )}
                <HintButton
                  online={online}
                  mission={!!mission}
                  myTurn={myTurn}
                  thinking={thinking}
                  onHint={() =>
                    // 같은 판이면 같은 수(시드는 둔 수 개수). 힌트 고수(baduk/advisor.ts)가 워커에서 센다.
                    ask(
                      () =>
                        adviseWith<Action>(
                          { game: "baduk", name: "advisor" },
                          view,
                          createRng(played + 1).seed,
                        ),
                      (action) => {
                        if (action.type === "place") {
                          showHint(action.at);
                          setAim(action.at);
                        } else showHint("pass");
                      },
                    )
                  }
                />
                {myTurn && (
                  <button
                    type="button"
                    onClick={() => submit({ type: "pass" })}
                    className={cn(
                      "rounded-xl px-4 py-2",
                      passEnds && passWins
                        ? "bg-amber-300 font-semibold text-black"
                        : "bg-white/10",
                    )}
                  >
                    쉬기
                  </button>
                )}
                <ToggleSwitch
                  on={counting}
                  onChange={setCounting}
                  className="rounded-xl bg-white/10 px-4 py-2 hover:bg-white/15"
                >
                  세어 보기
                </ToggleSwitch>
                {/* 온라인 참가자는 내 차례에만 행동을 보낼 수 있다 */}
                {(!online || myTurn) && (
                  <ResignButton
                    resetKey={played}
                    onResign={() => submit({ type: "resign" })}
                  />
                )}
              </>
            )}
            {view.phase === "roundEnd" && !view.continued[me] && (
              <button
                type="button"
                onClick={() => submit({ type: "continue" })}
                className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
              >
                다음 판
              </button>
            )}
            {/* 미션은 결과 창이 다음·다시 하기를 맡는다 */}
            {gameOver && !mission && (
              <RoundEndButtons
                onRestart={online ? undefined : onRestart}
                onHome={onExit}
              />
            )}
          </div>
        )
      }
      chat={online && <ChatBox mySeat={me} />}
    />
  );
}
