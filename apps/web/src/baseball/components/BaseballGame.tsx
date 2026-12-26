"use client";

import {
  type BaseballView,
  candidatesFor,
  cluesOf,
  commitmentOf,
  type RoundResult,
  timeControlOf,
} from "@game/baseball-engine";
import { useEffect, useState } from "react";
import { BoardSeat } from "@/components/board-game/BoardTable";
import { ChatBox } from "@/components/ChatBox";
import { GameClock } from "@/components/GameClock";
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
import { cn } from "@/lib/cn";
import { useAutoClear } from "@/lib/use-auto-clear";
import { baseballKit } from "../kit";
import { baseballOnline } from "../online";
import { mySecret, randomSecret, type SecretBook } from "../secret";
import { baseballSession } from "../session";
import { BASEBALL_LEVELS, useBaseballSettings } from "../settings";
import { useBaseball } from "../store";
import { type DigitMemo, GuessLog, NumberBoxes, NumberPad } from "./parts";
import { Infield, PitchCall, Scoreboard, usePitchCalls } from "./scoreboard";
import "@/baseball/components/baseball.css";

/** 아래 단추 줄의 작은 단추 모양 */
const SMALL_BUTTON =
  "rounded-xl border border-white/10 bg-black/35 px-4 py-2 text-sm";

function resultText(
  result: RoundResult,
  me: number,
  view: BaseballView,
): string {
  const puzzle = view.rules.mode === "puzzle";
  const mine = "seat" in result && result.seat === me;
  switch (result.kind) {
    case "hit":
      if (puzzle) return `${cluesOf(view, me).length}번 만에 맞혔어요!`;
      return mine ? "맞혔어요! 이겼어요." : "상대가 먼저 맞혀서 졌어요.";
    case "draw":
      return "둘 다 맞혀 비겼어요.";
    case "resign":
      if (puzzle) return "그만두었어요.";
      return mine ? "상대가 기권했어요." : "기권했어요.";
    case "time":
      return mine ? "상대 시간이 다 돼 이겼어요!" : "시간이 다 돼 졌어요.";
    case "cheat":
      if (result.seat === null)
        return "둘 다 답이 비밀과 맞지 않아 이긴 사람이 없어요.";
      return mine
        ? "상대 답이 비밀과 맞지 않아 이겼어요."
        : "내 답이 비밀과 맞지 않아 졌어요.";
    case "forfeit":
      return mine ? "상대가 답하지 않아 이겼어요." : "답하지 않아 졌어요.";
  }
}

function bannerOf(result: RoundResult, me: number, view: BaseballView): Banner {
  const draw =
    result.kind === "draw" || (result.kind === "cheat" && result.seat === null);
  const won = !draw && "seat" in result && result.seat === me;
  const detail =
    result.kind === "hit"
      ? `${cluesOf(view, result.seat).length}번 만에 맞힘`
      : result.kind === "cheat"
        ? "거짓 답이 드러남"
        : result.kind === "time"
          ? won
            ? "상대 시간 끝"
            : "시간패"
          : result.kind === "resign"
            ? won
              ? "상대 기권"
              : "기권"
            : result.kind === "forfeit"
              ? "답하지 않음"
              : null;
  return { won, draw, detail };
}

/** 판 끝: 두 사람 비밀과 엔진이 다시 계산한 결과 */
function RevealPanel({
  view,
  me,
  opponent,
  book,
}: {
  view: BaseballView;
  me: number;
  opponent: string;
  book: SecretBook;
}) {
  const digits = view.rules.digits;
  const rows = [me, 1 - me]
    .filter((seat) => view.commits[seat] !== null)
    .map((seat) => {
      const r = view.reveals[seat];
      const known =
        r?.secret ?? (seat === me ? mySecret(view, book)?.secret : undefined);
      const problem = !r
        ? "아직 공개하지 않았어요."
        : !r.matches
          ? "처음 약속과 다른 수를 공개했어요."
          : r.wrongAt !== null
            ? `${view.guesses.filter((g, i) => i <= (r.wrongAt as number) && g.seat !== seat).length}번째 답이 이 수와 맞지 않아요.`
            : null;
      return { seat, known, problem, ok: r !== null && problem === null };
    });
  if (rows.length === 0) return null;
  return (
    <div className="flex w-full max-w-xl flex-col gap-1.5 rounded-xl border border-white/10 bg-black/40 p-3 split:col-start-2">
      {rows.map((row) => (
        <div
          key={row.seat}
          data-reveal={row.seat}
          className="flex items-center gap-2 text-sm"
        >
          <span className="w-16 shrink-0 truncate text-white/70">
            {row.seat === me
              ? "내 수"
              : view.rules.mode === "puzzle"
                ? "정답"
                : `${opponent}`}
          </span>
          <NumberBoxes
            value={row.known ?? ""}
            digits={digits}
            size="sm"
            tone={row.problem && view.reveals[row.seat] ? "bad" : "lit"}
          />
          <span
            className={cn(
              "text-xs",
              row.ok ? "text-emerald-300" : "text-rose-300",
            )}
          >
            {row.ok ? "약속·답 모두 맞음\u00a0✓" : row.problem}
          </span>
        </div>
      ))}
    </div>
  );
}

/** 대국 화면: 마주 앉은 경기처럼 위(맞은편)에 상대 자리, 가운데 전광판, 아래(내 쪽)에 내 자리와 숫자 패드. 가로 화면은 패드를 오른쪽에 */
export function BaseballGame({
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
    secrets,
  } = useBaseball();
  const submit = useBaseball((s) => s.submit);
  const undo = useBaseball((s) => s.undo);
  const canUndo = useBaseball((s) => s.canUndo());
  const clearNotice = useBaseball((s) => s.clearNotice);
  const showHints = useBaseballSettings((s) => s.showHints);
  /** 무르기로 넣던 수를 비울 때 올린다(패드 `key`) */
  const [padReset, setPadReset] = useState(0);
  const [memo, setMemo] = useState<DigitMemo>({});
  const calls = usePitchCalls(view, host?.seat ?? 0);

  useAutoClear(notice, clearNotice);

  // 판이 바뀌거나 비밀 정하기가 끝나면 넣던 수(패드 key)와 메모를 비운다.
  // 상대 차례에도 다음에 물을 수를 미리 넣어 둘 수 있게, 묻기 차례가 바뀌어도 비우지 않는다.
  const round = view?.roundNumber;
  const setup = view?.phase === "setup";
  // biome-ignore lint/correctness/useExhaustiveDependencies: 판이 바뀔 때만 비운다
  useEffect(() => setMemo({}), [round]);

  if (!view || !host) return null;
  const me = host.seat;
  const opp = 1 - me;
  const digits = view.rules.digits;
  const puzzle = view.rules.mode === "puzzle";
  const levelName = BASEBALL_LEVELS.find((l) => l.value === level)?.label ?? "";
  const online = local === null;
  const opponent = online
    ? (seatNames?.[opp] ?? "상대")
    : `컴퓨터(${levelName})`;
  // 방장이 나갔으면 정할 것도 물을 것도 없다(받은 화면은 하던 차례 그대로다)
  const decision = hostLeft ? null : view.decision;
  const secret = mySecret(view, secrets);
  const keptOwn =
    secret !== null &&
    secrets[view.roundNumber] !== undefined &&
    commitmentOf(
      secrets[view.roundNumber]?.secret ?? "",
      secrets[view.roundNumber]?.salt ?? "",
    ) === view.commits[me];
  const myGuesses = view.guesses
    .map((g, i) => [i, g] as [number, typeof g])
    .filter(([, g]) => g.seat === me);
  const theirGuesses = view.guesses
    .map((g, i) => [i, g] as [number, typeof g])
    .filter(([, g]) => g.seat === opp);
  const candidates =
    showHints && (view.phase === "play" || view.phase === "answer")
      ? candidatesFor(view.rules, cluesOf(view, me)).length
      : null;
  const result = view.result;
  const playing = view.phase === "play" || view.phase === "answer";

  // 그만둔 게임: 끝내기로 정해진 결과(기다리던 사람의 기권패)가 아니면 마지막 판 결과로 승패를 보이지 않는다.
  const quit = view.retired && result?.kind !== "forfeit";
  let status: string;
  if (quit) status = QUIT_STATUS;
  else if (result) status = resultText(result, me, view);
  // 방장이 나가 끝난 것은 위 알림이 말한다. 차례 안내를 남기지 않는다
  else if (hostLeft) status = "";
  else if (view.phase === "setup")
    status =
      decision?.kind === "commit"
        ? "내 비밀 수를 정하세요. 상대가 이 수를 맞혀야 해요."
        : `${opponent} 쪽에서 비밀 수를 정하는 중…`;
  else if (view.phase === "play")
    status =
      decision?.kind === "guess"
        ? view.solved[opp] && !puzzle
          ? // 상대가 맞힌 것은 위 상대 기록(홈런)에 보인다. 길면 휴대폰 가로에서 두 줄이 되어 기권이 화면 밖으로 밀린다
            "마지막 기회! 맞히면 비겨요."
          : puzzle
            ? "내 차례 — 컴퓨터 수를 맞혀 보세요."
            : "내 차례 — 상대 수를 맞혀 보세요."
        : online
          ? `${opponent}의 차례`
          : "컴퓨터가 생각하는 중…";
  else if (view.phase === "answer")
    status =
      decision?.kind === "answer"
        ? secret
          ? "답하는 중…"
          : "내 비밀 수를 이 기기에서 찾을 수 없어 답하지 못해요."
        : `${opponent}의 답을 기다리는 중…`;
  else status = "비밀 수를 공개하고 답을 확인하는 중…";

  // 판이 막 끝난 장면이면 가운데에 크게 띄운다(미션은 결과 창이 따로 있다).
  const ended = events.find((e) => e.type === "roundEnded");
  const banner: Banner | null =
    ended?.type === "roundEnded" && !mission
      ? bannerOf(ended.result, me, view)
      : null;
  const outcome =
    result === null || quit
      ? null
      : result.kind === "draw" ||
          (result.kind === "cheat" && result.seat === null)
        ? "draw"
        : result.seat === me
          ? "win"
          : "loss";
  const gameOver = view.phase === "gameOver";
  const roundOver = view.phase === "roundEnd" || gameOver;
  // 온라인: 상대 연결이 끊겼는데 상대 답·공개·비밀 정하기를 기다리면 끝낼 수 있게 한다.
  const waitingOffline =
    online &&
    !hostLeft &&
    offlineSeats.includes(opp) &&
    decision === null &&
    (view.phase === "setup" ||
      view.phase === "answer" ||
      view.phase === "reveal");
  const hostRoom = baseballSession.host;
  const wrongMine = view.reveals[me]?.wrongAt ?? null;
  const wrongTheirs = view.reveals[opp]?.wrongAt ?? null;
  const batting = playing && !hostLeft ? view.turn : null;
  const myTurn = decision?.kind === "guess";

  const names = [] as string[];
  names[me] = "나";
  names[opp] = puzzle ? "컴퓨터" : opponent;
  // 선이 원정(초 공격), 후공이 홈(말 공격)
  const badgeOf = (seat: number) =>
    puzzle ? undefined : seat === view.starter ? "원정·초" : "홈·말";

  const control = timeControlOf(view.rules);
  /** 자리판 끝의 대국 시계 */
  const clockOf = (seat: number) =>
    control && view.clocks?.[seat] ? (
      <GameClock
        clock={view.clocks[seat]}
        control={control}
        running={view.phase === "play" && batting === seat}
        className="px-2.5 py-1 text-lg"
      />
    ) : null;
  /** 자리판 앞의 원정·홈 표 */
  const badgeTokenOf = (seat: number) => {
    const badge = badgeOf(seat);
    return badge ? (
      <span className="block rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">
        {badge}
      </span>
    ) : null;
  };
  /** 기록 상자: 휴대폰은 마지막 한 줄만 보이고(지난 줄은 상자 안에서 올려 본다), 넓은 PC는 자리판의 남은 높이를 채운다 */
  const logClass =
    "mt-1 mb-0.5 max-h-[4.25rem] lg:max-h-none lg:min-h-0 lg:flex-1";
  /** 넓은 PC에서 두 자리판이 왼쪽 기둥의 남은 높이를 나눠 쓴다 */
  const seatClass = "flex flex-col lg:min-h-0 lg:flex-1";

  const mySeat = (
    <BoardSeat
      who="me"
      turn={batting === me}
      name="나"
      offline={false}
      score={puzzle ? undefined : `${view.wins[me] ?? 0}승`}
      token={badgeTokenOf(me)}
      detail={
        (!puzzle || candidates !== null) && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 py-0.5">
            {!puzzle && (
              <span className="flex items-center gap-1.5">
                <span>내 비밀 수</span>
                {secret ? (
                  <NumberBoxes
                    value={secret.secret}
                    digits={digits}
                    size="sm"
                  />
                ) : (
                  <span className="text-white/40">
                    {view.commits[me] ? "이 기기에 없음" : "아직 정하지 않음"}
                  </span>
                )}
              </span>
            )}
            {candidates !== null && (
              <span data-candidates={candidates}>
                남은 후보{" "}
                <b className="font-mono text-amber-200">{candidates}</b>개
              </span>
            )}
            {secret && !keptOwn && (
              <span className="basis-full text-amber-200">
                연결이 끊긴 사이 컴퓨터가 정한 수예요(방장 기기도 알 수 있어요).
              </span>
            )}
          </span>
        )
      }
      clock={clockOf(me)}
      className={seatClass}
      below={
        !setup && (
          <GuessLog
            title={puzzle ? "내 물음" : "내 공격 · 내 물음"}
            entries={myGuesses}
            digits={digits}
            wrongAt={wrongTheirs}
            empty="아직 묻지 않았어요."
            seat={me}
            side="mine"
            batting={batting === me}
            className={logClass}
          />
        )
      }
    />
  );
  const theirSeat = puzzle ? null : (
    <BoardSeat
      who="opponent"
      turn={batting === opp}
      name={opponent}
      offline={offlineSeats.includes(opp)}
      score={`${view.wins[opp] ?? 0}승`}
      token={badgeTokenOf(opp)}
      // 이름 줄 끝에 둬 자리판 머리가 한 줄로 끝난다
      extra={
        view.commits[opp] &&
        !roundOver && (
          <span className="min-w-0 truncate text-white/75 text-xs">
            상대 수는 잠겨 있어요 🔒
          </span>
        )
      }
      clock={clockOf(opp)}
      className={seatClass}
      below={
        !setup && (
          <GuessLog
            title={`${opponent} 공격`}
            entries={theirGuesses}
            digits={digits}
            wrongAt={wrongMine}
            empty="아직 묻지 않았어요."
            seat={opp}
            side="theirs"
            batting={batting === opp}
            className={logClass}
          />
        )
      }
    />
  );

  const showPad = decision?.kind === "commit" || playing;

  return (
    <main
      data-game="baseball"
      className={cn(
        "ballpark relative isolate flex min-h-dvh flex-col items-center gap-2 overflow-x-clip px-4 py-3 sm:gap-3 short-landscape:gap-y-1.5 short-landscape:py-2 text-white split:grid split:grid-cols-[minmax(0,40rem)_minmax(0,21rem)] split:content-start split:items-start split:justify-center split:gap-x-5 lg:gap-x-8 lg:py-5",
        SAFE_PY3_PX4,
        mission && MISSION_PAD_TOP,
      )}
    >
      <Infield className="absolute bottom-0 left-1/2 -z-10 w-[min(46rem,150vw)] max-w-none -translate-x-1/2 opacity-30 split:w-[min(60rem,100vw)] split:opacity-25" />
      {mission && <MissionOverlay mission={mission} top={8} />}
      {/* 머리줄과 알림을 한 칸에 모은다. 따로 두면 두 칸 배치에서 알림이 판 아래 줄에 놓여 창 밖으로 밀린다 */}
      <div className="flex w-full flex-col items-center gap-2 sm:gap-3 split:col-span-2 short-landscape:gap-y-1.5">
        <GameHeader
          className="max-w-xl split:max-w-none"
          exitLabel="← 숫자야구"
          onExit={onExit}
          info={`${digits}자리${view.rules.zero ? "·0 씀" : ""}${puzzle ? " · 퍼즐" : ` · ${view.roundNumber}판째`}${!puzzle && view.rules.winsToFinish > 1 ? ` · ${view.rules.winsToFinish}승 먼저` : ""}`}
          settings={
            <BoardSettingsButton
              useStore={useBaseballSettings}
              levels={BASEBALL_LEVELS}
              solo={!online && !mission && !puzzle}
              rules={
                online ? ruleListOf(baseballOnline, view.rules) : undefined
              }
              onQuit={
                !gameOver && !online && !mission
                  ? () =>
                      submit(baseballKit.quitAction ?? baseballKit.retireAction)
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
              {opponent}님 연결이 끊겼어요. 비밀 수는 그 기기에만 있어 컴퓨터가
              대신 답할 수 없어요.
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

      {/* 마주 앉은 경기: 위(맞은편)에 상대 자리, 가운데 전광판, 아래(내 쪽)에 내 자리.
          가로 화면은 이 기둥이 왼쪽 높이를 채우고 타석과 숫자 패드는 오른쪽에 */}
      <div className="flex w-full max-w-xl flex-col gap-2 split:col-start-1 split:row-start-2 lg:h-[max(26rem,calc(100dvh-4.5rem))] split:max-w-none">
        {theirSeat}
        <div className="shrink-0">
          <Scoreboard
            view={view}
            me={me}
            names={names}
            secret={null}
            candidates={null}
            clocks={false}
          />
        </div>
        {mySeat}
      </div>

      {/* 아래(세로)·오른쪽(가로): 타석과 숫자 패드, 상태, 단추. 가로 화면은 한 칸에 모아
          왼쪽 기둥 높이에 밀려 줄 사이가 벌어지지 않게 한다 */}
      <div className="contents split:col-start-2 split:row-start-2 split:flex split:min-w-0 split:flex-col split:items-center split:gap-3 short-landscape:gap-1.5">
        {showPad && !hostLeft && (
          <div className="flex w-full max-w-xl flex-col items-center gap-2 split:col-start-2 split:row-start-2">
            <PadArea
              key={`${view.roundNumber}:${setup}:${padReset}`}
              commit={decision?.kind === "commit"}
              myTurn={myTurn}
              rules={view.rules}
              memo={memo}
              onMemo={setMemo}
            />
          </div>
        )}

        {/* 혼자 하기에서 그만두면 아무도 공개하지 않았으니 공개 확인 상자를 두지 않는다(부정 알림처럼 읽힌다) */}
        {roundOver && !(quit && !online) && (
          <RevealPanel view={view} me={me} opponent={opponent} book={secrets} />
        )}

        <div className="relative w-full max-w-xl split:col-start-2">
          <RoundOutcome
            outcome={outcome}
            status={notice ?? status}
            summary={
              puzzle
                ? `${cluesOf(view, me).length}번 물음`
                : `나 ${view.wins[me] ?? 0} : ${view.wins[opp] ?? 0} ${opponent}${view.rules.winsToFinish > 1 ? ` · ${view.rules.winsToFinish}승 먼저` : ""}`
            }
          />
          <ResultBanner banner={banner} seq={view.roundNumber} />
        </div>

        {/* 방장이 나가 끝난 판에서는 판 단추를 두지 않는다(알림의 「처음으로」만) */}
        {!hostLeft && (
          <div className="flex w-full max-w-xl flex-wrap justify-center gap-2 split:col-start-2">
            {(playing || view.phase === "setup") && (
              <>
                {!online && !mission && (
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => {
                      setPadReset((n) => n + 1);
                      undo();
                    }}
                    className="rounded-xl border border-white/10 bg-black/35 px-4 py-2 text-sm disabled:opacity-40"
                  >
                    무르기
                  </button>
                )}
                {/* 혼자 푸는 문제는 잃을 판이 없으니 묻지 않고 바로 답을 보인다 */}
                {puzzle ? (
                  <button
                    type="button"
                    onClick={() => submit({ type: "resign" })}
                    className={SMALL_BUTTON}
                  >
                    그만두고 답 보기
                  </button>
                ) : (
                  <ResignButton
                    resetKey={view.guesses.length}
                    onResign={() => submit({ type: "resign" })}
                    className={SMALL_BUTTON}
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
            {gameOver && !mission && (
              <RoundEndButtons
                onRestart={online ? undefined : onRestart}
                onHome={onExit}
              />
            )}
          </div>
        )}

        {online && (
          <div className="w-full max-w-xl split:col-start-2">
            <ChatBox mySeat={me} />
          </div>
        )}
      </div>

      {calls.current && (
        <PitchCall
          key={calls.current.id}
          call={calls.current}
          busy={calls.busy}
          onDone={calls.next}
        />
      )}
    </main>
  );
}

/**
 * 타석과 숫자 패드. 넣던 수는 여기에만 두어 키를 눌러도 전광판·기록을 다시 그리지 않는다
 * (긴 판에서 누를 때마다 수백 칸을 다시 그리면 느려진다).
 * 넣던 수를 비울 때는 부모가 `key`를 바꾼다(판이 바뀜, 비밀 정하기 끝, 무르기)
 */
function PadArea({
  commit,
  myTurn,
  rules,
  memo,
  onMemo,
}: {
  /** 비밀 정하기인가 묻기인가 */
  commit: boolean;
  myTurn: boolean;
  rules: BaseballView["rules"];
  memo: DigitMemo;
  onMemo: (memo: DigitMemo) => void;
}) {
  const submit = useBaseball((s) => s.submit);
  const chooseSecret = useBaseball((s) => s.chooseSecret);
  const [entry, setEntry] = useState("");
  if (commit)
    return (
      <>
        <NumberPad
          value={entry}
          onChange={setEntry}
          onSubmit={() => chooseSecret(entry)}
          digits={rules.digits}
          zero={rules.zero}
          submitLabel="이 수로 정하기"
          disabled={false}
          extra={
            <button
              type="button"
              onClick={() => setEntry(randomSecret(rules))}
              className="flex-1 rounded-xl border border-white/10 bg-black/35 py-2 text-sm"
            >
              무작위
            </button>
          }
        />
        <p className="text-center text-white/75 text-xs">
          비밀 수는 이 기기에만 남고, 상대에게는 잠긴 약속만 가요.
        </p>
      </>
    );
  return (
    <NumberPad
      value={entry}
      onChange={setEntry}
      onSubmit={() => {
        if (!myTurn) return;
        const result = submit({ type: "guess", guess: entry });
        if (result.ok) setEntry("");
      }}
      digits={rules.digits}
      zero={rules.zero}
      submitLabel={myTurn ? "물어보기" : "상대 차례…"}
      disabled={false}
      submitDisabled={!myTurn}
      memo={memo}
      onMemo={onMemo}
    />
  );
}
