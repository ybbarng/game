"use client";

import {
  type Action,
  type ChessView,
  KIND_NAMES,
  type Kind,
  kingOf,
  type Move,
  PIECE_POINTS,
  type Played,
  PROMOTIONS,
  type Promotion,
  SIDE_NAMES,
  type Side,
  seatToMove,
  sideOfSeat,
  timeControlOf,
} from "@game/chess-engine";
import { useEffect, useRef, useState } from "react";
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
import {
  MissionOverlay,
  type MissionProps,
} from "@/components/tutorial/MissionOverlay";
import { adviseWith } from "@/game/bot-runner";
import { QUIT_STATUS } from "@/game/quit-end";
import type { ResultBanner as Banner } from "@/game/result-banner";
import { useViewAfterHost } from "@/game/view-after-host";
import { subj } from "@/lib/josa";
import { useAutoClear } from "@/lib/use-auto-clear";
import { hangingPieces } from "../danger";
import { chessKit, DRAW_LABEL } from "../kit";
import { chessOnline } from "../online";
import { CHESS_LEVELS, useChessSettings } from "../settings";
import { useChess } from "../store";
import { ChessBoard, PieceIcon } from "./ChessBoard";

const ORDER: readonly Kind[] = ["Q", "R", "B", "N", "P"];

/** `side`가 이번 판에 잡은 상대 기물(큰 것부터). 둔 수의 잡기로 세어 튜토리얼 장면에서도 맞다 */
export function capturedPieces(played: readonly Played[], side: Side): Kind[] {
  return played
    .filter((p) => p.side === side && p.captured)
    .map((p) => (p.captured as string)[1] as Kind)
    .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
}

/** 기보 줄: "1. e4 e5 2. Nf3" */
export function moveListText(played: readonly Played[], firstWhite = true) {
  const parts: string[] = [];
  played.forEach((p, i) => {
    const ply = firstWhite ? i : i + 1;
    if (ply % 2 === 0) parts.push(`${ply / 2 + 1}. ${p.san}`);
    else if (i === 0) parts.push(`1… ${p.san}`);
    else parts.push(p.san);
  });
  return parts.join(" ");
}

/** 자리판: 색, 이름, 이긴 판 수, 잡은 기물과 기물 점수 차이, 대국 시계, 차례 빛 */
function PlayerPlate({
  view,
  seat,
  name,
  who,
}: {
  view: ChessView;
  seat: number;
  name: string;
  who: "me" | "opponent";
}) {
  const side = sideOfSeat(view, seat);
  const turn = view.phase === "play" && seatToMove(view) === seat;
  const control = timeControlOf(view.rules);
  const captured = capturedPieces(view.played, side);
  // 잡은 기물 점수 차이(승급으로 생긴 기물은 셈하지 않는다)
  const points = (s: Side) =>
    capturedPieces(view.played, s).reduce((n, k) => n + PIECE_POINTS[k], 0);
  const lead = points(side) - points(side === "w" ? "b" : "w");
  return (
    <BoardSeat
      who={who}
      turn={turn}
      name={name}
      offline={useChess((s) => s.offlineSeats.includes(seat))}
      score={`${view.wins[seat] ?? 0}승`}
      token={<PieceIcon piece={`${side}K`} className="block size-7" />}
      detail={
        <span className="flex h-4 items-center">
          {captured.map((k, i) => (
            <PieceIcon
              // biome-ignore lint/suspicious/noArrayIndexKey: 같은 기물이 여럿이다
              key={i}
              piece={`${side === "w" ? "b" : "w"}${k}`}
              className="-mr-1 size-4"
            />
          ))}
          {lead > 0 && <span className="ml-1.5">+{lead}</span>}
        </span>
      }
      clock={
        control &&
        view.clocks?.[seat] && (
          <GameClock
            clock={view.clocks[seat]}
            control={control}
            running={turn}
            className="px-2.5 py-1 text-lg"
          />
        )
      }
    />
  );
}

/** 승급할 기물 고르기(판 위에 띄운다) */
function PromotionChooser({
  side,
  onChoose,
  onCancel,
}: {
  side: Side;
  onChoose: (p: Promotion) => void;
  onCancel: () => void;
}) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-black/55">
      <fieldset className="flex flex-col items-center gap-2 rounded-2xl bg-stone-800 p-3 shadow-2xl">
        <legend className="sr-only">승급할 기물</legend>
        <p className="font-semibold text-sm">폰을 무엇으로 바꿀까요?</p>
        <div className="flex gap-2">
          {PROMOTIONS.map((p) => (
            <button
              key={p}
              type="button"
              aria-label={KIND_NAMES[p]}
              onClick={() => onChoose(p)}
              className="flex flex-col items-center rounded-xl bg-[#f0d9b5] px-1.5 pt-1 pb-0.5 text-black hover:bg-amber-200"
            >
              <PieceIcon piece={`${side}${p}`} className="size-11" />
              <span className="text-[11px]">{KIND_NAMES[p]}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg bg-white/10 px-3 py-1 text-sm"
        >
          취소
        </button>
      </fieldset>
    </div>
  );
}

/** 판이 끝난 까닭(띠·결과 상자 아래 줄) */
export function resultDetail(
  result: NonNullable<ChessView["result"]>,
  me: number,
): string {
  if (result.kind === "draw") return DRAW_LABEL[result.reason];
  if (result.kind === "checkmate") return "체크메이트!";
  if (result.kind === "resign")
    return result.seat === me ? "상대 기권" : "기권";
  return result.seat === me ? "상대 시간 끝" : "시간패";
}

/** 대국 화면 */
export function ChessGame({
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
  } = useChess();
  const view = useViewAfterHost(chessKit, useChess);
  const submit = useChess((s) => s.submit);
  const undo = useChess((s) => s.undo);
  const canUndo = useChess((s) => s.canUndo());
  const clearNotice = useChess((s) => s.clearNotice);
  const coordinates = useChessSettings((s) => s.coordinates);
  const dangerHint = useChessSettings((s) => s.dangerHint);
  const [selected, setSelected] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<Move | null>(null);
  const played = view?.played.length ?? 0;
  /** 힌트: 고수가 이 판에서 고르는 수(장기와 같은 초록 고리) */
  const { hint, showHint, thinking, ask } = useHint<Move>(played);
  const list = useRef<HTMLParagraphElement>(null);

  useAutoClear(notice, clearNotice);

  // 수가 오가면 고른 기물을 놓고, 기보 줄을 끝으로 민다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 둔 수가 늘 때만 한다
  useEffect(() => {
    setSelected(null);
    setPromotion(null);
    list.current?.scrollTo({ left: list.current.scrollWidth });
  }, [played]);

  if (!view || !host) return null;
  const me = host.seat;
  const mySide = sideOfSeat(view, me);
  const myMove = view.decision?.kind === "move";
  const levelName = CHESS_LEVELS.find((l) => l.value === level)?.label ?? "";
  const online = local === null;
  const opponent = online
    ? (seatNames?.[1 - me] ?? "상대")
    : `컴퓨터(${levelName})`;
  const result = view.result;
  const last = view.played.at(-1) ?? null;
  const checkedKing = view.check
    ? kingOf(view.position.board, view.check)
    : null;

  // 내 차례에만 잡힐 기물을 보인다(상대 차례에는 상대가 두는 중이라 뜻이 없다).
  const danger =
    dangerHint && view.phase === "play" && myMove
      ? hangingPieces(view.position, mySide)
      : [];

  let status: string;
  if (view.phase === "play")
    status = myMove
      ? view.check === mySide
        ? "체크! 킹을 지키세요."
        : selected !== null
          ? hint && selected === hint.from
            ? "힌트: 초록 고리 칸으로 옮기면 고수가 고른 수예요."
            : "갈 칸을 누르세요."
          : danger.length > 0
            ? "내 차례 — 잡힐 수 있는 기물이 있어요(주황 점선)."
            : "내 차례 — 옮길 기물을 누르세요."
      : online
        ? `${opponent}의 차례`
        : "컴퓨터가 생각하는 중…";
  else if (view.retired) status = QUIT_STATUS;
  else if (result?.kind === "draw")
    status = result.reason === "agreed" ? "합의해 비겼어요." : "비겼어요.";
  else if (result?.seat === me)
    status =
      result.kind === "checkmate"
        ? "체크메이트로 이겼어요!"
        : result.kind === "resign"
          ? "상대가 기권했어요."
          : "상대 시간이 다 돼 이겼어요!";
  else
    status =
      result?.kind === "checkmate"
        ? "체크메이트당해 졌어요."
        : result?.kind === "resign"
          ? "기권했어요."
          : "시간이 다 돼 졌어요.";

  // 판이 막 끝난 장면이면 모든 게임처럼 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const ended = events.find((e) => e.type === "roundEnded");
  const banner: Banner | null =
    ended?.type === "roundEnded" && !mission
      ? {
          won: ended.result.kind !== "draw" && ended.result.seat === me,
          draw: ended.result.kind === "draw",
          detail: resultDetail(ended.result, me),
        }
      : null;
  const outcome: Outcome | null =
    result === null || view.retired
      ? null
      : result.kind === "draw"
        ? "draw"
        : result.seat === me
          ? "win"
          : "loss";
  const gameOver = view.phase === "gameOver";
  // 무승부 제안: 내가 낸 제안은 상대 답을 기다리고, 상대가 낸 제안은 내 차례에 받거나 거절한다.
  const myOffer = view.phase === "play" && view.drawOffer === me;
  const theirOffer = view.phase === "play" && view.drawOffer === 1 - me;
  if (myOffer && !notice)
    status = `무승부를 제안했어요 — ${opponent}의 답을 기다려요.`;

  /** 판에서 고른 수: 승급이면 고르는 창을 띄운다 */
  const onMove = (m: Move) => {
    if (
      view.legal.some((l) => l.from === m.from && l.to === m.to && l.promotion)
    ) {
      setPromotion(m);
      return;
    }
    submit({ type: "move", from: m.from, to: m.to });
  };

  return (
    <BoardTable
      game="chess"
      reserve="18rem"
      mission={!!mission}
      overlay={mission && <MissionOverlay mission={mission} top={8} />}
      header={
        <GameHeader
          exitLabel="← 체스"
          onExit={onExit}
          info={`나는 ${SIDE_NAMES[mySide]} · ${view.roundNumber}판째${view.draws > 0 ? ` · 비김 ${view.draws}` : ""}`}
          settings={
            <BoardSettingsButton
              useStore={useChessSettings}
              levels={CHESS_LEVELS}
              solo={!online && !mission}
              rules={online ? ruleListOf(chessOnline, view.rules) : undefined}
              onQuit={
                !gameOver && !online && !mission
                  ? () => submit(chessKit.quitAction ?? chessKit.retireAction)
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
          <ChessBoard
            board={view.position.board}
            flipped={mySide === "b"}
            legal={promotion ? [] : view.legal}
            selected={myMove ? selected : null}
            onSelect={setSelected}
            onMove={onMove}
            lastMove={last}
            checkedKing={checkedKing}
            coordinates={coordinates}
            hint={hint}
            danger={danger}
          />
          {promotion && myMove && (
            <PromotionChooser
              side={mySide}
              onChoose={(p) => {
                setPromotion(null);
                submit({ type: "move", ...promotion, promotion: p });
              }}
              onCancel={() => setPromotion(null)}
            />
          )}
          <ResultBanner banner={banner} seq={view.roundNumber} />
        </>
      }
      status={
        <div className="flex w-full flex-col gap-2">
          <RoundOutcome
            outcome={outcome}
            status={notice ?? status}
            summary={`나 ${view.wins[me] ?? 0} : ${view.wins[1 - me] ?? 0} ${opponent}${result ? ` · ${resultDetail(result, me)}` : ""}`}
          />
          {theirOffer && myMove && (
            <div
              role="alert"
              className="wrap-anywhere flex w-full flex-wrap items-center justify-center gap-2 break-keep rounded-xl bg-sky-900/70 px-3 py-2 text-sm"
            >
              <span>{subj(opponent)} 무승부를 제안했어요.</span>
              <button
                type="button"
                onClick={() => submit({ type: "acceptDraw" })}
                className="rounded-lg bg-amber-300 px-3 py-1 font-semibold text-black"
              >
                받기
              </button>
              <button
                type="button"
                onClick={() => submit({ type: "declineDraw" })}
                className="rounded-lg bg-white/15 px-3 py-1"
              >
                거절
              </button>
            </div>
          )}
          <p
            ref={list}
            data-move-list
            className="w-full overflow-x-auto whitespace-nowrap rounded-lg bg-white/5 px-2 py-1 font-mono text-white/70 text-xs"
          >
            {view.played.length === 0
              ? "기보: 아직 둔 수가 없어요."
              : moveListText(view.played, view.played[0]?.side === "w")}
          </p>
        </div>
      }
      actions={
        // 방장이 나가 끝난 판에서는 판 단추를 두지 않는다(알림의 「처음으로」만)
        !hostLeft && (
          <div className="flex w-full flex-wrap justify-center gap-2">
            {view.phase === "play" && (
              <>
                {!online && !mission && (
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => {
                      setSelected(null);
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
                  myTurn={myMove}
                  thinking={thinking}
                  onHint={() =>
                    // 고수가 이 판에서 고르는 수를 보여 준다(그 기물을 골라 갈 곳도 함께). 워커에서 센다.
                    ask(
                      () =>
                        adviseWith<Action>(
                          { game: "chess", name: "advisor" },
                          view,
                          played + 1,
                        ),
                      (action) => {
                        if (action.type !== "move") return;
                        showHint({ from: action.from, to: action.to });
                        setSelected(action.from);
                      },
                    )
                  }
                />
                {view.canOfferDraw && !mission && (
                  <button
                    type="button"
                    onClick={() => submit({ type: "offerDraw" })}
                    className="rounded-xl bg-white/10 px-4 py-2"
                  >
                    무승부 제안
                  </button>
                )}
                {/* 온라인 참가자는 내 차례에만 기권을 보낼 수 있다 */}
                {(!online || myMove) && (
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
