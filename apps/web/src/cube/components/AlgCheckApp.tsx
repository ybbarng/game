"use client";

import { applyMove, type CubeMove, invertMove } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { LiveBox } from "@/components/LiveBox";
import { cn } from "@/lib/cn";
import { loadAlgBook, usedAlg } from "../algs/store";
import type { Command } from "../input";
import {
  type CheckBook,
  type CheckOutcome,
  type CheckResult,
  CheckRun,
  checkDeck,
  checkLimitMs,
  loadCheck,
  mastered,
  recordCheck,
} from "../learn/alg-check";
import { ALG_SETS, type AlgSetInfo, loadAlgSetOf } from "../learn/alg-sets";
import {
  countsAsMove,
  goalMet,
  makeTrainCase,
  type TrainCase,
} from "../learn/judge";
import { isPllSet, llShownById, llShownState } from "../learn/ll-sheets";
import { pllArrows } from "../learn/pll-arrows";
import {
  parseTrainTarget,
  targetLabel,
  trainHref,
} from "../learn/train-target";
import type { AlgCase } from "../learn/types";
import { formatMs } from "../records";
import { useCubeSettings } from "../settings";
import { AlgPicture } from "./AlgPicture";
import { CubePlay, playCubeCue } from "./CubePlay";
import { MoveText } from "./MoveChip";

/**
 * 다 익혔는지 확인(`/cube/train?set=pll&group=pll-adjacent&mode=check`, docs/57 3절 6). 고른 범위의 경우를 한 번씩
 * 무작위 차례·무작위 윗면 돌리기로 내고 공식은 보이지 않는다. 경우마다 첫 면 돌리기부터 맞출 때까지가 기준 시간 안이면
 * 통과, 넘기거나 공식을 펼치면 실패. 판정·차례·기록은 `learn/alg-check.ts`, 이 화면은 그리기만 한다.
 * 전체 OLL·PLL과 COLL, ZBLL, 1LLL, 2단계 OLL·PLL(묶음 열람 표가 잇는 곳), F2L 41(갈래 강)만 연다. 다른 묶음 주소는 PLL
 * 전체로 연다.
 */

const CHECK_SETS = [
  "pll",
  "oll",
  "coll",
  "zbll",
  "1lll",
  "2look-oll",
  "2look-pll",
  // F2L 41(갈래 강 끝, docs/47 16-87)
  "f2l",
] as const;

function randomSeed(): number {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0] as number;
  } catch {
    return Math.floor(Math.random() * 2 ** 32);
  }
}

type Phase = "ready" | "solving" | "done";

interface Scope {
  info: AlgSetInfo;
  ids: string[];
  label: string;
  backHref: string;
  group: string | null;
}

function readScope(search: string): Scope {
  const want = new URLSearchParams(search).get("set");
  const set = CHECK_SETS.find((s) => s === want) ?? "pll";
  const info = ALG_SETS.find((s) => s.set === set) as AlgSetInfo;
  const t = parseTrainTarget(search, info.cases, set);
  const ids = t.cases ?? info.cases.map((c) => c.id);
  const group = t.cases && t.groups.length > 0 ? t.groups.join(",") : null;
  return {
    info,
    ids,
    label: targetLabel(t, info.cases, set) ?? info.title,
    group,
    backHref: trainHref({
      set,
      ...(group ? { group } : t.cases ? { cases: t.cases } : {}),
    }),
  };
}

const OUTCOME_TEXT: Record<CheckOutcome, string> = {
  pass: "통과",
  slow: "느림",
  peeked: "공식을 봤어요",
};

export function AlgCheckApp() {
  const settings = useCubeSettings();
  const [scope, setScope] = useState<Scope | null>(null);
  const [run, setRun] = useState<CheckRun | null>(null);
  const [book, setBook] = useState<CheckBook>({});
  const [cur, setCur] = useState<{ c: AlgCase; t: TrainCase } | null>(null);
  const [state, setState] = useState<PuzzleState | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [startedAt, setStartedAt] = useState(0);
  const [last, setLast] = useState<CheckResult | null>(null);
  const [syncToken, setSyncToken] = useState(0);
  const [, tick] = useState(0);
  const [answer, setAnswer] = useState("");

  useEffect(() => {
    let live = true;
    // 1LLL 공식은 열 때 불러온다(docs/47 16-73)
    void loadAlgSetOf(window.location.search).then(() => {
      if (!live) return;
      const s = readScope(window.location.search);
      setScope(s);
      setBook(loadCheck());
      setRun(new CheckRun(s.info.set, checkDeck(s.ids, randomSeed())));
    });
    return () => {
      live = false;
    };
  }, []);

  const live = useRef({
    run,
    cur,
    state,
    phase,
    startedAt,
    history: [] as CubeMove[],
    settings,
  });
  live.current.run = run;
  live.current.settings = settings;

  /** 지금 경우를 판에 올린다 */
  const show = useCallback(
    (r: CheckRun) => {
      if (!scope) return;
      const id = r.current;
      const c = scope.info.cases.find((x) => x.id === id);
      if (!c) {
        setCur(null);
        return;
      }
      const t = makeTrainCase(scope.info, c, "mask", randomSeed());
      live.current = {
        ...live.current,
        cur: { c, t },
        state: t.state,
        phase: "ready",
        history: [],
      };
      setCur({ c, t });
      setState(t.state);
      setPhase("ready");
      setLast(null);
      setAnswer(`${t.preAuf} ${usedAlg(loadAlgBook(), c)}`.trim());
      setSyncToken((v) => v + 1);
    },
    [scope],
  );

  useEffect(() => {
    if (run) show(run);
  }, [run, show]);

  useEffect(() => {
    if (phase !== "solving") return;
    const id = window.setInterval(() => tick((x) => x + 1), 47);
    return () => window.clearInterval(id);
  }, [phase]);

  const finish = useCallback((r: CheckResult | null) => {
    if (!r) return;
    setBook(recordCheck(r, Date.now()));
    setLast(r);
    live.current.phase = "done";
    setPhase("done");
  }, []);

  const onMove = useCallback(
    (move: CubeMove) => {
      const L = live.current;
      // 판정이 끝난 뒤에도 큐브는 돌릴 수 있다(판정하지 않는다). Enter가 다음 경우로 넘기게 잠그지 않는다
      if (!L.cur || !L.state) return false;
      const n = L.cur.t.n;
      const next = applyMove(n, L.state, move);
      L.state = next;
      setState(next);
      L.history = [...L.history, move];
      if (L.phase === "ready" && countsAsMove(n, move)) {
        L.phase = "solving";
        L.startedAt = performance.now();
        setStartedAt(L.startedAt);
        setPhase("solving");
      }
      if (L.phase === "solving" && goalMet(n, next, L.cur.t.goal)) {
        const ms = Math.round(performance.now() - L.startedAt);
        finish(L.run?.solved(ms, false) ?? null);
        playCubeCue(L.settings, "cubeSolved");
      }
      return true;
    },
    [finish],
  );

  const peek = useCallback(() => {
    const L = live.current;
    if (L.phase === "done") return;
    finish(L.run?.gaveUp() ?? null);
  }, [finish]);

  const next = useCallback(() => {
    const L = live.current;
    if (!L.run || L.phase !== "done") return;
    L.run.next();
    if (L.run.over) {
      setCur(null);
      setPhase("done");
      tick((x) => x + 1);
      return;
    }
    show(L.run);
  }, [show]);

  const onCommand = useCallback(
    (cmd: Command): CubeMove | null => {
      const L = live.current;
      if (cmd === "scramble") next();
      else if (cmd === "undo" && L.phase !== "done" && L.cur && L.state) {
        const lastMove = L.history.at(-1);
        if (!lastMove) return null;
        const back = invertMove(lastMove);
        L.state = applyMove(L.cur.t.n, L.state, back);
        setState(L.state);
        L.history = L.history.slice(0, -1);
        return back;
      }
      return null;
    },
    [next],
  );

  if (!scope || !run)
    return <div data-game="cube" className="min-h-dvh bg-neutral-900" />;
  const limit = checkLimitMs(scope.info.set);
  const elapsed =
    phase === "solving" ? performance.now() - startedAt : (last?.ms ?? 0);

  return (
    <div data-game="cube" className="min-h-dvh bg-neutral-900 text-white">
      <main
        className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-4"
        data-check-set={scope.info.set}
        data-check-scope={scope.ids.length}
        data-check-index={run.over ? undefined : run.index}
        data-check-case={run.over ? undefined : cur?.c.id}
        data-check-answer={run.over ? undefined : answer}
        data-check-phase={run.over ? "over" : phase}
      >
        <header className="flex flex-wrap items-center gap-3">
          <a
            href={scope.backHref}
            className="-ml-1 inline-flex min-h-8 items-center px-1 text-sm text-white/70 hover:text-white"
          >
            ← 공식 연습
          </a>
          <h1 className="font-bold text-lg">다 익혔는지 확인</h1>
        </header>
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="break-keep font-semibold" data-check-label>
            {scope.label}
          </span>
          {!run.over && (
            <span className="font-mono text-white/70 tabular-nums">
              {run.index + 1} / {run.deck.length}
            </span>
          )}
        </div>

        {run.over ? (
          <Summary
            run={run}
            scope={scope}
            book={book}
            colors={settings.colors}
            onRetry={() => {
              const r = run.retry(randomSeed());
              if (r) setRun(r);
            }}
            onRestart={() =>
              setRun(
                new CheckRun(
                  scope.info.set,
                  checkDeck(scope.ids, randomSeed()),
                ),
              )
            }
          />
        ) : (
          cur &&
          state && (
            <section className="flex flex-col items-center gap-2">
              <span className="font-mono font-semibold text-4xl tabular-nums">
                {formatMs(elapsed)}
              </span>
              <div
                className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/10"
                aria-hidden
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    elapsed > limit ? "bg-red-400" : "bg-sky-400",
                  )}
                  style={{
                    width: `${Math.min(100, (elapsed / limit) * 100)}%`,
                  }}
                />
              </div>
              <div className="flex min-h-9 flex-wrap items-center justify-center gap-2 text-sm">
                <LiveBox>
                  {phase === "done" && last && (
                    <p
                      data-check-outcome={last.outcome}
                      className={cn(
                        "rounded-full px-4 py-1 font-bold",
                        last.outcome === "pass"
                          ? "border border-emerald-400/50 bg-emerald-400/15 text-emerald-300"
                          : "bg-red-500/20 text-red-200",
                      )}
                    >
                      {OUTCOME_TEXT[last.outcome]}
                      {last.ms !== null && ` ${formatMs(last.ms)}`}
                    </p>
                  )}
                </LiveBox>
                {phase === "done" && last ? (
                  <button
                    type="button"
                    data-check-next
                    onClick={(e) => {
                      next();
                      e.currentTarget.blur();
                    }}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 font-semibold text-black"
                  >
                    다음(Enter)
                  </button>
                ) : (
                  <button
                    type="button"
                    data-check-peek
                    onClick={(e) => {
                      peek();
                      e.currentTarget.blur();
                    }}
                    className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/15"
                  >
                    공식 보기
                  </button>
                )}
              </div>
              {phase === "done" && last && last.outcome !== "pass" && (
                <p
                  className="flex flex-wrap items-center justify-center gap-1 font-mono text-sm"
                  data-check-shown-alg
                >
                  <span className="mr-1 font-sans text-white/70">
                    <KeepJosa text={cur.c.name} />
                  </span>
                  <MoveText text={answer} n={3} />
                </p>
              )}
              <CubePlay
                n={cur.t.n}
                state={state}
                mask={cur.t.mask}
                syncToken={syncToken}
                settings={settings}
                onMove={onMove}
                onCommand={onCommand}
              />
            </section>
          )
        )}
      </main>
    </div>
  );
}

/** 결과 칸의 평면도: 열람 표와 같은 그림(PLL은 화살표) */
function ResultPicture({
  info,
  c,
  colors,
}: {
  info: AlgSetInfo;
  c: AlgCase;
  colors: readonly number[];
}) {
  const shown = useMemo(() => {
    const ll = llShownById(c.id);
    const state = ll
      ? llShownState(ll)
      : makeTrainCase(info, c, "mask", 1).state;
    return { state, arrows: isPllSet(info.set) ? pllArrows(state) : null };
  }, [info, c]);
  return (
    <AlgPicture
      set={info.set}
      n={3}
      state={shown.state}
      arrows={shown.arrows}
      colors={colors}
      className="h-14 w-14 shrink-0"
    />
  );
}

function Summary({
  run,
  scope,
  book,
  colors,
  onRetry,
  onRestart,
}: {
  run: CheckRun;
  scope: Scope;
  book: CheckBook;
  colors: readonly number[];
  onRetry: () => void;
  onRestart: () => void;
}) {
  const done = mastered(book, scope.ids);
  const failed = run.failed;
  const passedNow = run.results.length - failed.length;
  const cases = useMemo(
    () =>
      run.results.map((r) => ({
        r,
        c: scope.info.cases.find((x) => x.id === r.caseId) as AlgCase,
      })),
    [run, scope],
  );
  return (
    <section
      className="mx-auto flex w-full flex-col gap-4 rounded-2xl bg-white/5 p-5"
      data-check-summary
      data-check-mastered={done ? "" : undefined}
    >
      <h2 className="font-bold text-lg">
        {done
          ? "다 익혔어요."
          : `${run.results.length}개 가운데 ${passedNow}개 통과했어요.`}
      </h2>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cases.map(({ r, c }) => (
          <li
            key={r.caseId}
            data-check-result={r.caseId}
            data-check-result-outcome={r.outcome}
            className={cn(
              "flex items-center gap-2 rounded-lg p-1.5",
              r.outcome === "pass" ? "bg-emerald-400/10" : "bg-red-500/15",
            )}
          >
            <ResultPicture info={scope.info} c={c} colors={colors} />
            <span className="flex min-w-0 flex-col text-xs">
              <span className="break-keep font-semibold">
                <KeepJosa text={c.name} />
              </span>
              <span className="text-white/70">
                {OUTCOME_TEXT[r.outcome]}
                {r.ms !== null && ` ${formatMs(r.ms)}`}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {failed.length > 0 && (
          <button
            type="button"
            data-check-retry
            onClick={onRetry}
            className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-black"
          >
            틀린 {failed.length}개 다시
          </button>
        )}
        <button
          type="button"
          data-check-restart
          onClick={onRestart}
          className={cn(
            "rounded-lg px-4 py-2",
            failed.length > 0
              ? "bg-white/10"
              : "bg-sky-500 font-semibold text-black",
          )}
        >
          처음부터 다시
        </button>
        <a href={scope.backHref} className="rounded-lg bg-white/10 px-4 py-2">
          공식 연습
        </a>
      </div>
    </section>
  );
}
