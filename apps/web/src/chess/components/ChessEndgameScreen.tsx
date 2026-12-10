"use client";

import { kingOf, type Move, squareAt } from "@game/chess-engine";
import { useRef, useState } from "react";

import { BACK_BUTTON } from "@/components/hit-area";
import { PuzzleScreen, usePuzzleRun } from "@/components/study/PuzzleScreen";
import type { ReviewRun } from "@/components/study/review-run";
import { RichText } from "@/components/tutorial/RichText";
import { obj } from "@/lib/josa";

import {
  blackReply,
  DRILL_GOAL,
  type DrillBoard,
  type DrillMiss,
  drillBest,
  drillBoard,
  drillCells,
  drillGuide,
  drillMoves,
  drillPlayed,
  type EndgameDrill,
  type EndgamePiece,
  type EndgameSet,
  endgamePages,
  findDrill,
  judgeDrill,
  lucenaEnding,
  methodSteps,
  PIECE_WORD,
  qpEndingText,
  rpEndingText,
} from "../endgame";
import { useKbnkReady } from "../kbnk-load";
import { useKqkpReady } from "../kqkp-load";
import { useKrkpReady } from "../krkp-load";
import { useChessStudyProgress } from "../progress";
import { useChessSettings } from "../settings";
import { ChessBoard } from "./ChessBoard";

/*
 * 기본 엔드게임(docs/23): 단원(방법 읽기)과 연습(흑 킹이 가장 오래 버티는 판에서 정해진 수 안에 메이트).
 * 단원은 묶음에 한 번: 묶음의 연습을 하나도 손대지 않았으면 단원부터 보이고, 하나라도 손댔으면 바로 연습판을 연다
 * (「방법 보기」로 다시 읽는다). 연습마다 따지면 처음 하는 묶음에서 다음 연습으로 갈 때마다 단원이 다시 뜬다.
 */

/** 기본 엔드게임 연습 하나 */
export function ChessEndgameScreen({
  drillId,
  onExit,
  onOpen,
  review,
}: {
  drillId: string;
  onExit: () => void;
  onOpen: (id: string) => void;
  /** 「오늘 복습」으로 열었으면 복습 줄 */
  review?: ReviewRun | undefined;
}) {
  const found = findDrill(drillId);
  const ids = found?.set.drills.map((d) => d.id) ?? [];
  const tried = useChessStudyProgress((s) =>
    ids.some((id) => Boolean(s.records[id])),
  );
  const [reading, setReading] = useState(!tried);
  // 비숍과 나이트·퀸 대 폰·룩 대 폰 연습은 표가 있어야 흑이 받는다. 단원을 읽는 동안 미리 만든다
  const piece = found?.set.piece;
  const kbnkReady = useKbnkReady(piece === "BN");
  const kqkpReady = useKqkpReady(piece === "QP");
  const krkpReady = useKrkpReady(piece === "RP");
  const tableReady =
    piece === "QP" ? kqkpReady : piece === "RP" ? krkpReady : kbnkReady;
  if (!found) return null;
  if (reading)
    return (
      <EndgameLesson
        set={found.set}
        onStart={() => setReading(false)}
        onExit={onExit}
      />
    );
  if (
    (found.set.piece === "BN" ||
      found.set.piece === "QP" ||
      found.set.piece === "RP") &&
    !tableReady
  )
    return (
      <main
        data-game="chess"
        className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#1c1917] px-4 text-white"
      >
        <p role="status" data-testid="endgame-preparing" className="text-sm">
          연습판을 준비하는 중이에요.
        </p>
      </main>
    );
  return (
    <EndgamePractice
      set={found.set}
      index={found.index}
      drill={found.drill}
      onExit={onExit}
      onOpen={onOpen}
      onLesson={() => setReading(true)}
      review={review}
    />
  );
}

/** 단원: 쪽마다 글과 판 그림. 마지막 쪽에서 연습을 시작한다 */
function EndgameLesson({
  set,
  onStart,
  onExit,
}: {
  set: EndgameSet;
  onStart: () => void;
  onExit: () => void;
}) {
  const coordinates = useChessSettings((s) => s.coordinates);
  const pages = endgamePages(set.piece);
  const [at, setAt] = useState(0);
  const page = pages[at] ?? pages[0];
  if (!page) return null;
  const last = at === pages.length - 1;
  const board = page.fen ? drillBoard(set.piece, page.fen) : null;
  const shown = page.shows
    ? { from: squareAt(page.shows.from), to: squareAt(page.shows.to) }
    : null;
  return (
    <main
      data-game="chess"
      className="flex min-h-dvh flex-col items-center gap-3 break-keep bg-[#1c1917] px-4 py-3 text-white wrap-anywhere"
    >
      <header className="flex w-full max-w-xl items-center gap-2 text-sm">
        <button type="button" onClick={onExit} className={BACK_BUTTON}>
          ← 목록
        </button>
        <span className="ml-auto font-semibold">
          {set.title} 방법 {at + 1}/{pages.length}
        </span>
      </header>
      <section
        aria-label="방법"
        className="flex w-full max-w-xl flex-col gap-3 rounded-2xl bg-white/5 p-4"
      >
        <h2 className="font-bold text-lg">{page.title}</h2>
        {board && (
          <div className="mx-auto aspect-square w-full max-w-[16rem]">
            <ChessBoard
              board={drillCells(set.piece, board)}
              flipped={false}
              legal={[]}
              selected={null}
              onSelect={() => {}}
              onMove={() => {}}
              lastMove={null}
              checkedKing={null}
              coordinates={coordinates}
              hint={shown}
            />
          </div>
        )}
        {page.body.map((line) => (
          <p key={line} className="text-sm text-white/85 leading-relaxed">
            <RichText text={line} />
          </p>
        ))}
      </section>
      <div className="flex gap-2">
        {at > 0 && (
          <button
            type="button"
            onClick={() => setAt(at - 1)}
            className="rounded-xl bg-white/10 px-4 py-2"
          >
            이전
          </button>
        )}
        <button
          type="button"
          onClick={() => (last ? onStart() : setAt(at + 1))}
          className="rounded-xl bg-amber-300 px-4 py-2 font-semibold text-black"
        >
          {last ? "연습 시작" : "다음"}
        </button>
      </div>
    </main>
  );
}

/** 실패한 까닭마다 상태 글과 도움말 */
function missText(
  miss: DrillMiss | null,
  word: string,
  limit: number,
  goal: (typeof DRILL_GOAL)[keyof typeof DRILL_GOAL],
  piece: EndgamePiece,
): { status: string; hint: string } {
  if (piece === "QP" && miss !== "limit" && miss !== "stalemate")
    return {
      status:
        miss === "lost"
          ? "흑이 퀸을 잡을 수 있어요."
          : miss === "promoted"
            ? "승급한 기물을 바로 잡지도 메이트하지도 못했어요."
            : "흑이 바르게 받으면 폰이 승급해 살아남거나 비기는 판이 됐어요.",
      hint:
        miss === "promoted"
          ? "흑 폰이 승급하면 다음 수에 그 기물을 잡거나 메이트해야 해요."
          : "체크하거나 승급 칸을 노려 흑 킹을 폰 앞에 세우고, 그 한 수 동안 내 킹을 데려와요. 흑 킹 바로 옆에는 내 킹이 지킬 때만 퀸을 둬요.",
    };
  if (piece === "RP" && miss !== "limit" && miss !== "stalemate")
    return {
      status:
        miss === "lost"
          ? "흑이 룩을 잡을 수 있어요."
          : miss === "promoted"
            ? "승급한 기물을 바로 잡지도 메이트하지도 못했어요."
            : "흑이 바르게 받으면 폰이 승급해 살아남거나 비기는 판이 됐어요.",
      hint:
        miss === "promoted"
          ? "흑 폰이 승급하면 다음 수에 그 기물을 잡거나 메이트해야 해요."
          : "룩으로 흑 킹을 폰에서 자르거나, 내 킹을 승급 칸 쪽으로 데려와 폰 앞을 막아요. 흑 킹 바로 옆에는 내 킹이 지킬 때만 룩을 둬요.",
    };
  if (miss === "beaten")
    return {
      status: "흑이 이기는 수가 생겼어요.",
      hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요. 흑이 노리는 칸에는 룩을 두지 않아요.",
    };
  if (miss === "stalemate")
    return {
      status: "스테일메이트예요. 비겼어요.",
      hint: "흑 킹이 체크가 아닌데 갈 칸이 없으면 비겨요. 두기 전에 흑 킹이 갈 칸이 하나라도 남는지 세요.",
    };
  if (miss === "lost" && piece === "BN")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: "흑 킹 바로 옆에는 내 킹이나 다른 기물이 지킬 때만 비숍이나 나이트를 둬요. 하나를 잃으면 남은 기물로는 메이트할 수 없어 비겨요.",
    };
  if (miss === "lost")
    return {
      status: `흑 킹이 ${obj(word)} 잡을 수 있어요.`,
      hint: `흑 킹 바로 옆에는 내 킹이 지킬 때만 ${obj(word)} 둬요. 킹 둘만 남으면 비겨요.`,
    };
  if (miss === "limit" && piece === "BN")
    return {
      status: `흑이 가장 오래 버티면 ${limit}수 안에 메이트할 수 없게 됐어요.`,
      hint: "W 기동 수순을 단계마다 차례대로 둬요.",
    };
  if (miss === "draw" && piece === "BN")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: "흑이 바르게 받으면 비숍이나 나이트를 잃거나 메이트할 수 없게 돼요. W 기동 수순을 단계마다 차례대로 둬요.",
    };
  if (miss === "rook")
    return {
      status: "흑이 내 룩을 잡을 수 있어요.",
      hint: "내 수를 둔 뒤 흑 킹이나 흑 룩이 노리는 내 룩을 아무도 지키지 않으면 흑이 잡아요. 룩을 그런 칸으로 옮겼을 때, 킹이 떠나 룩을 지키지 않게 됐을 때, 노림받던 룩을 그대로 두었을 때 모두 그래요. 방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
    };
  if (miss === "draw")
    return {
      status: "흑이 바르게 받으면 비기는 판이 됐어요.",
      hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
    };
  return {
    status:
      goal === "queen"
        ? `${limit}수 안에 퀸을 만들지 못했어요.`
        : goal === "win"
          ? `${limit}수 안에 이기는 판을 만들지 못했어요.`
          : goal === "stop"
            ? `${limit}수 안에 폰을 잡거나 메이트하지 못했어요.`
            : `${limit}수 안에 메이트하지 못했어요.`,
    hint: "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.",
  };
}

/** 연습: 흑 킹(컴퓨터)이 가장 오래 버틴다. 정해진 수 안에 메이트하면 성공 */
function EndgamePractice({
  set,
  index,
  drill,
  onExit,
  onOpen,
  onLesson,
  review,
}: {
  set: EndgameSet;
  index: number;
  drill: EndgameDrill;
  onExit: () => void;
  onOpen: (id: string) => void;
  onLesson: () => void;
  review?: ReviewRun | undefined;
}) {
  const piece = drill.piece;
  /** 목표: 메이트, 폰을 무사히 퀸으로(킹과 폰), 버티기(룩 끝내기 필리도르 자리) */
  const goal = DRILL_GOAL[piece];
  const word = PIECE_WORD[piece];
  const limit = drill.limit;
  const coordinates = useChessSettings((s) => s.coordinates);
  const solve = useChessStudyProgress((s) => s.solve);
  const miss = useChessStudyProgress((s) => s.miss);
  const [selected, setSelected] = useState<number | null>(null);
  // 「수 보기」로 본 방법의 수. 한 번이라도 보면 푼 것으로 치지 않는다
  const [shown, setShown] = useState<ReturnType<typeof drillGuide>>(null);
  const helped = useRef(false);
  const lastMiss = useRef<DrillMiss | null>(null);
  // 지금까지 둔 내 수(판정할 때 센다, 해설에 쓴다)
  const played = useRef(0);
  // 루세나 연습을 끝낸 수가 무엇을 했나(해설은 실제로 일어난 일만 말한다)
  const ending = useRef<ReturnType<typeof lucenaEnding>>("other");
  // 퀸 대 폰 연습을 끝낸 수가 무엇을 했나(체크메이트, 폰 잡기, 승급한 기물 잡기)
  const stopped = useRef<string>("");
  const start = drillBoard(piece, drill.fen);
  const run = usePuzzleRun<DrillBoard, Move>({
    initial: () => start,
    judge: (state, move, step) => {
      const verdict = judgeDrill(piece, state, move, step, limit);
      played.current = step + 1;
      ending.current = lucenaEnding(state, move);
      stopped.current = qpEndingText(state, move) || rpEndingText(state, move);
      lastMiss.current = verdict.verdict === "wrong" ? verdict.miss : null;
      return verdict.verdict;
    },
    apply: (state, move) => ({
      state: drillPlayed(piece, state, move),
      capture: false,
    }),
    reply: (state) => {
      const reply = blackReply(piece, state);
      if (!reply) return null;
      return {
        state: reply.board,
        move: { from: reply.from, to: reply.to },
        capture: false,
      };
    },
    explain: (): string[] => {
      const best = drillBest(piece, start);
      return [
        goal === "queen"
          ? `${played.current}수 만에 퀸을 만들었어요.`
          : goal === "win"
            ? {
                queen: `${played.current}수 만에 폰을 퀸으로 만들었고, 흑이 그 퀸을 되잡히지 않고 잡을 수 없어요.`,
                rook: `${played.current}수 만에 흑 룩을 잡아 이기는 판이 됐어요.`,
                mate: `${played.current}수 만에 체크메이트했어요.`,
                other: `${played.current}수 만에 이기는 판이 됐어요.`,
              }[ending.current]
            : goal === "hold"
              ? played.current < limit
                ? `${played.current}수째에 흑 폰을 잡거나 룩을 바꿔, 흑이 이길 수 없는 판이 됐어요.`
                : `${played.current}수를 버티는 동안 흑이 이기는 수를 만들지 못했어요.`
              : goal === "stop"
                ? `${played.current}수 만에 ${stopped.current}.`
                : `${played.current}수 만에 메이트했어요.`,
        ...(best ? [`이 시작 판은 가장 빠르면 ${best}수예요.`] : []),
      ];
    },
    solve: () => {
      if (!helped.current) solve(drill.id);
    },
    miss: () => miss(drill.id),
  });
  const { state, status } = run;
  const legal: Move[] = status === "play" ? drillMoves(piece, state) : [];
  const guide = status === "play" ? drillGuide(piece, state) : null;
  const step = shown
    ? methodSteps(piece).findIndex((s) => s.rule === shown.rule)
    : -1;
  const failed = missText(lastMiss.current, word, limit, goal, piece);
  const nextId = set.drills[index + 1]?.id ?? null;

  const play = (move: Move) => {
    setSelected(null);
    setShown(null);
    run.play(move);
  };

  return (
    <PuzzleScreen
      game="chess"
      setTitle={set.title}
      index={index}
      total={set.drills.length}
      boardClassName="aspect-square w-[min(100%,calc(100dvh-18rem))] split:w-[min(calc(100dvh-1.5rem),36rem)]"
      board={
        <ChessBoard
          board={drillCells(piece, state)}
          flipped={false}
          legal={
            shown
              ? legal.filter((m) => m.from === shown.from && m.to === shown.to)
              : legal
          }
          selected={selected}
          onSelect={setSelected}
          onMove={play}
          lastMove={run.lastMove}
          checkedKing={
            status === "solved" && goal === "mate"
              ? kingOf(drillCells(piece, state), "b")
              : null
          }
          coordinates={coordinates}
          hint={shown ? { from: shown.from, to: shown.to } : null}
        />
      }
      status={status}
      prompt={
        goal === "queen"
          ? `폰을 ${limit}수 안에 퀸으로 만드세요. 지금 ${run.step + 1}수째예요.`
          : goal === "win"
            ? `${limit}수 안에 폰을 퀸으로 만들거나 흑 룩을 잡아 이기는 판을 만드세요. 지금 ${run.step + 1}수째예요.`
            : goal === "hold"
              ? `흑이 폰을 퀸으로 만들지 못하게 ${limit}수를 버티세요. 지금 ${run.step + 1}수째예요.`
              : goal === "stop"
                ? `흑 폰을 ${limit}수 안에 잡거나 메이트하세요. 지금 ${run.step + 1}수째예요.`
                : `흑 킹을 ${limit}수 안에 메이트하세요. 지금 ${run.step + 1}수째예요.`
      }
      waitingText={
        goal === "hold" || goal === "win" || goal === "stop"
          ? "흑이 두는 중…"
          : "흑 킹이 받는 중…"
      }
      solvedText={
        goal === "queen"
          ? "퀸이 됐어요!"
          : goal === "win"
            ? "이기는 판이 됐어요!"
            : goal === "hold"
              ? "버텼어요!"
              : goal === "stop"
                ? "폰을 막았어요!"
                : "체크메이트!"
      }
      wrongText={failed.status}
      wrongHint={failed.hint}
      shown={helped.current}
      explain={run.explain}
      canHint={guide !== null}
      onHint={() => setSelected(guide?.from ?? null)}
      revealLabel="수 보기"
      onReveal={() => {
        if (status !== "play") {
          // 틀린 뒤에는 처음 판으로 돌려 첫 수를 보인다
          run.restart();
          lastMiss.current = null;
          helped.current = true;
          setShown(drillGuide(piece, start));
          setSelected(null);
          return;
        }
        helped.current = true;
        setShown(guide);
        setSelected(guide?.from ?? null);
      }}
      onRestart={() => {
        run.restart();
        lastMiss.current = null;
        setShown(null);
        setSelected(null);
      }}
      onNext={nextId ? () => onOpen(nextId) : null}
      onExit={onExit}
      review={review}
      extraButtons={
        <>
          {shown && step >= 0 && (
            <p
              data-testid="endgame-step"
              className="w-full rounded-xl bg-white/5 p-3 text-left text-sm text-white/85"
            >
              {`${step + 1}. ${methodSteps(piece)[step]?.name}: ${shown?.note ?? methodSteps(piece)[step]?.text}`}
            </p>
          )}
          <button
            type="button"
            onClick={onLesson}
            className="rounded-xl bg-white/10 px-4 py-2"
          >
            방법 보기
          </button>
        </>
      }
    />
  );
}
