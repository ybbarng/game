"use client";

import { TEST_VECTORS, type TestVector } from "@game/stardraw-core";
import { useCallback, useEffect, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KeepName } from "@/components/KeepName";
import { LiveBox } from "@/components/LiveBox";
import { NAME_DOT } from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";

import { GAME_NS, getServices } from "../services";
import {
  type CheckOptions,
  type CheckStatus,
  checkPracticeLedger,
  checkServerLedger,
  type LedgerCheckResult,
  SERVER_API,
} from "./check";
import { WARN_BOX } from "./warn-box";

/** 서버 주소가 있으면 서버 장부, 없으면 이 기기의 연습 장부를 검사한다 */
async function runCheck(
  options: Pick<
    CheckOptions,
    "powSample" | "onProgress" | "onRound" | "onItem"
  > = {},
) {
  if (SERVER_API) return checkServerLedger(options);
  const practice = getServices(GAME_NS).practice;
  if (!practice) throw new Error("연습 장부가 없습니다");
  return checkPracticeLedger(practice);
}

type VectorState = { value?: string; error?: string; running?: boolean };

async function computeVector(v: TestVector): Promise<VectorState> {
  try {
    return { value: await v.compute() };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/** 공개 시험 값을 이 브라우저에서 규칙 코드로 다시 계산해 기대값과 나란히 보인다 */
const vectorKey = (g: number, i: number) => `${g}:${i}`;

export function VectorTable() {
  const [states, setStates] = useState<Record<string, VectorState>>({});
  const key = vectorKey;

  const run = useCallback(async (g: number, i: number) => {
    const v = TEST_VECTORS[g]?.vectors[i];
    if (!v) return;
    setStates((s) => ({ ...s, [vectorKey(g, i)]: { running: true } }));
    const next = await computeVector(v);
    setStates((s) => ({ ...s, [vectorKey(g, i)]: next }));
  }, []);

  useEffect(() => {
    TEST_VECTORS.forEach((group, g) => {
      group.vectors.forEach((v, i) => {
        if (!v.heavy) void run(g, i);
      });
    });
  }, [run]);

  return (
    <div className="flex flex-col gap-6">
      {TEST_VECTORS.map((group, g) => (
        <div
          key={group.id}
          id={`vectors-${group.id}`}
          className="flex flex-col gap-2"
        >
          <h3 className="font-semibold text-white/90">{group.title}</h3>
          <ul className="flex flex-col gap-3">
            {group.vectors.map((v, i) => {
              const s = states[key(g, i)] ?? {};
              const done = s.value !== undefined || s.error !== undefined;
              const ok = s.value === v.expected;
              return (
                <li
                  // 시험 값 목록은 고정이라 순서가 바뀌지 않는다
                  key={`${v.title}|${v.input}`}
                  data-vector={`${group.id}-${i}`}
                  data-status={done ? (ok ? "pass" : "fail") : "wait"}
                  className="flex min-w-0 flex-col gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm"
                >
                  <span className="font-medium text-white/90">{v.title}</span>
                  <span className="text-white/60">입력: {v.input}</span>
                  <code className="break-all font-mono text-[12px] text-amber-100/90">
                    {v.expected}
                  </code>
                  {done ? (
                    <span
                      className={cn(
                        "text-xs",
                        ok ? "text-emerald-300" : "text-rose-300",
                      )}
                    >
                      {ok
                        ? "이 브라우저에서 다시 계산한 값과 같습니다"
                        : `다시 계산한 값: ${s.error ?? s.value}`}
                    </span>
                  ) : v.heavy && !s.running ? (
                    <button
                      type="button"
                      onClick={() => void run(g, i)}
                      className="self-start rounded-md border border-white/20 px-2 py-1 text-white/80 text-xs hover:bg-white/10"
                    >
                      계산하기(16MB, 몇 초)
                    </button>
                  ) : (
                    <span className="text-white/50 text-xs">계산 중…</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

const STATUS_TEXT: Record<CheckStatus, string> = {
  pass: "통과",
  fail: "실패",
  skip: "건너뜀",
  warn: "주의",
};

/** 「1,234 / 4,135」 */
const countOf = (done: number, total: number) =>
  `${done.toLocaleString("ko-KR")} / ${total.toLocaleString("ko-KR")}`;

/** 「장부 전체 검사」와 콘솔 함수 `stardraw.verify()`·`stardraw.vectors()` */
export function LedgerCheck() {
  const [result, setResult] = useState<LedgerCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    const api = {
      verify: (options?: { powSample?: number }) => runCheck(options),
      vectors: async () =>
        Promise.all(
          TEST_VECTORS.flatMap((group) =>
            group.vectors.map(async (v) => {
              const s = await computeVector(v);
              return {
                group: group.title,
                title: v.title,
                ok: s.value === v.expected,
                expected: v.expected,
                actual: s.error ?? s.value,
              };
            }),
          ),
        ),
    };
    (window as unknown as { stardraw?: typeof api }).stardraw = api;
    return () => {
      delete (window as unknown as { stardraw?: typeof api }).stardraw;
    };
  }, []);

  const start = async () => {
    setRunning(true);
    setError(null);
    // 앞 결과를 남겨 두면 도중에 실패했을 때 이번 결과처럼 보인다
    setResult(null);
    try {
      setResult(
        await runCheck({
          onProgress: (done, total) =>
            setProgress(`받는 중 ${countOf(done, total)}`),
          onRound: (done, total) => setProgress(`${countOf(done, total)}회차`),
          onItem: (name, done, total) =>
            setProgress(
              done === undefined || total === undefined
                ? name
                : `${name} ${countOf(done, total)}`,
            ),
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setProgress(null);
      setRunning(false);
    }
  };

  const count = (status: CheckStatus) =>
    result?.items.filter((i) => i.status === status).length ?? 0;
  const failed = count("fail") > 0;
  const warned = count("warn");
  const skipped = count("skip");
  const headline = failed ? (
    "규칙에 어긋나는 곳이 있습니다"
  ) : warned + skipped > 0 ? (
    <>
      {warned > 0
        ? "실패한 항목은 없습니다"
        : "확인한 항목은 모두 통과했습니다"}
      {warned > 0 && (
        <>
          {NAME_DOT}
          <span className="whitespace-nowrap">주의 {warned}</span>
        </>
      )}
      {skipped > 0 && (
        <>
          {NAME_DOT}
          <span className="whitespace-nowrap">건너뜀 {skipped}</span>
        </>
      )}
    </>
  ) : (
    "모든 확인을 통과했습니다"
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={() => void start()}
          disabled={running}
          className="rounded-xl bg-amber-200 px-4 py-2 font-semibold text-slate-900 disabled:opacity-60"
        >
          {running ? "검사하는 중…" : "장부 전체 검사"}
        </button>
        {/* 숫자가 바뀔 때마다 읽히지 않게 알리는 상자(LiveBox) 밖에 둔다 */}
        {progress && (
          <span
            data-check-progress
            className="whitespace-nowrap text-sm text-white/80 tabular-nums"
          >
            {progress}
          </span>
        )}
      </div>
      {/* 결과 상자는 길어, 끝났을 때는 큰 글만 귀로 알린다 */}
      <LiveBox className={error ? "text-rose-300 text-sm" : "sr-only"}>
        {error ?? (result && headline)}
      </LiveBox>
      {result && (
        <div
          data-check-result={failed ? "fail" : "pass"}
          className="flex flex-col gap-3 rounded-xl border border-white/15 bg-white/[0.03] p-4 text-sm"
        >
          <p
            data-check-headline
            className={
              failed
                ? "text-rose-300"
                : warned > 0
                  ? "text-amber-300"
                  : "text-emerald-300"
            }
          >
            {headline}
          </p>
          {result.items
            .filter((i) => i.status === "warn")
            .map((w) => (
              <p key={w.id} data-check-warn={w.id} className={WARN_BOX}>
                <span data-check-text>
                  주의: <KeepName text={w.label} />
                </span>
                {w.detail && (
                  <span data-check-text>
                    {" — "}
                    <KeepJosa text={w.detail} />
                  </span>
                )}
              </p>
            ))}
          <p className="text-white/65">
            {result.source === "server"
              ? `서버 ${result.stopped ? "" : result.mode === "trial" ? "시험 " : "정식 "}장부`
              : "이 기기의 연습 장부"}{" "}
            · 닫힌 회차 {result.rounds}개 · 예측서 {result.tickets}장 · 열쇠
            등록 {result.registrations}개
            {result.latestDrand !== null && (
              <span data-latest-drand>
                {" "}
                · 마지막 drand 순번 {result.latestDrand.toLocaleString("ko-KR")}
              </span>
            )}
            {result.chi2 !== null && (
              <span data-ledger-chi2>
                {" "}
                · 카이제곱 {result.chi2.toFixed(1)}(자유도 44, 평균 44 안팎)
              </span>
            )}
          </p>
          <ul className="flex flex-col gap-1.5">
            {result.items.map((item) => (
              <li
                key={item.id}
                data-check-item={item.id}
                data-status={item.status}
                className="flex min-w-0 gap-2"
              >
                <span
                  className={cn(
                    "min-w-12 shrink-0 font-semibold",
                    item.status === "pass" && "text-emerald-300",
                    item.status === "fail" && "text-rose-300",
                    item.status === "skip" && "text-white/50",
                    item.status === "warn" && "text-amber-300",
                  )}
                >
                  {STATUS_TEXT[item.status]}
                </span>
                <span className="wrap-anywhere flex flex-1 flex-col">
                  <span data-check-text>
                    <KeepName text={item.label} />
                  </span>
                  {/* 주의의 덧말은 위 상자에 이미 있다 */}
                  {item.detail && item.status !== "warn" && (
                    <span className="text-white/55 text-xs" data-check-text>
                      <KeepJosa text={item.detail} />
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {/* 장부를 따라가지 않았으면 내력도 끝 해시도 구하지 못한 것이라 보이지 않는다 */}
          {!result.stopped && (
            <>
              <div className="flex flex-col gap-1" data-director-history>
                <p className="font-semibold text-sm text-white/80">
                  국장 패스키 내력
                </p>
                {result.directors.length === 0 ? (
                  <p className="text-white/55 text-xs">
                    국장 패스키 지정 기록이 없습니다(운영 기록을 낼 수 있는
                    국장이 없음)
                  </p>
                ) : (
                  <ul className="flex flex-col gap-0.5 text-white/65 text-xs">
                    {result.directors.map((d) => (
                      <li key={`${d.round}-${d.fingerprint}-${d.action}`}>
                        사슬 {d.round} 기록 · {d.action}{" "}
                        <code className="text-amber-100/90">
                          {d.fingerprint}
                        </code>{" "}
                        · 서명 {d.signedBy} · {d.effectiveRound}회차부터 ·{" "}
                        {d.status === "pending"
                          ? "예고 중"
                          : d.status === "applied"
                            ? "효력"
                            : `취소됨(사슬 ${d.cancelledIn})`}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-1" data-seal-history>
                <p className="font-semibold text-sm text-white/80">관인 내력</p>
                {result.operations.seals.length === 0 ? (
                  <p className="text-white/55 text-xs">
                    관인 기록이 아직 없습니다
                  </p>
                ) : (
                  <ul className="flex flex-col gap-0.5 text-white/65 text-xs">
                    {result.operations.seals.map((s) => (
                      <li key={`${s.pub}-${s.round}`}>
                        {s.round === null
                          ? "처음 관인 "
                          : `사슬 ${s.round} 기록 · 관인 교체 `}
                        <code className="text-amber-100/90">
                          {s.fingerprint}
                        </code>{" "}
                        · {s.signedBy ? `서명 ${s.signedBy} · ` : ""}
                        {s.from}회차부터
                        {s.round === null
                          ? ""
                          : s.status === "pending"
                            ? " · 예고 중"
                            : s.status === "applied"
                              ? " · 효력"
                              : ` · 취소됨(사슬 ${s.cancelledIn})`}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {result.qualification.length > 0 && (
                <div className="flex flex-col gap-1" data-qualification-summary>
                  <p className="font-semibold text-sm text-white/80">소속</p>
                  <ul className="flex flex-col gap-0.5 text-white/65 text-xs">
                    {result.qualification.map((p) => (
                      <li key={p.id}>
                        {p.affiliationName} {p.number}기 · {p.from}회차부터 ·
                        도장 열쇠{" "}
                        <code className="text-amber-100/90">
                          {p.fingerprint}
                        </code>{" "}
                        · 발급 {p.issued}
                        {p.reissued ? ` · 다시 발급 ${p.reissued}` : ""} · 쓰인
                        증서 {p.used}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="break-all font-mono text-[11px] text-white/45">
                장부 끝 해시 {result.head}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
