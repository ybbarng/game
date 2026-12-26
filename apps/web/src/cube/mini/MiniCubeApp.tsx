"use client";

import {
  applyMoves,
  type CubeMove,
  formatMove,
  isSolved,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { ScrambleEvent } from "@game/cube-scramble";
import { realClock } from "@game/fair-play/clock";
import type { PuzzleState } from "@game/puzzle-core";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { KeepName } from "@/components/KeepName";
import { closeAudioWhenIdle } from "@/game/sound";
import { NAME_DOT } from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";

import { loadAlgBook } from "../algs/store";
import { stickersFromState } from "../bridge";
import { playCubeCue, playCubeSound } from "../components/CubePlay";
import { CubePosterPair } from "../components/CubePosterPair";
import { KeyboardMap, KeyLegend } from "../components/KeyboardMap";
import { KeyCaps } from "../components/MoveChip";
import { ViewHome } from "../components/ViewHome";
import { soloSound } from "../game-sounds";
import { HeroLoop, heroMoveMs, SOLVED_LABEL } from "../hero/loop";
import { heroRotation, isHeroSize, solveForHero } from "../hero/methods";
import {
  attachKeyboard,
  chordLabel,
  chordsFor,
  KeyInterpreter as Interpreter,
  type KeyInterpreter,
  type Keymap,
  type KeyResult,
  loadKeymap,
  PRESET_LABEL,
  resolveAction,
} from "../input";
import { keysForMove } from "../keys/move-keys";
import { maskFor } from "../learn/judge";
import { pictureMarkFor } from "../picture/current-mark";
import { type CubeKind, KIND_LABELS, kindFor, kindsFor } from "../picture/kind";
import type { PictureMark } from "../picture/mark";
import { DrillSession } from "../practice/drill";
import { PLACE_STAGES, placeCase } from "../practice/place";
import { PRACTICE_N } from "../practice/problem";
import { stageSize } from "../practice/types";
import { formatMs, type SolveInput } from "../records";
import { ReplayPlayer, type ReplayStatus, solveSteps } from "../replay-player";
import {
  resolveScrambleShow,
  ScrambleShow,
  showScramble,
} from "../scramble-show";
import { useCubeSettings } from "../settings";
import { SolveSession } from "../solve-session";
import { EmblemStill } from "../tiers/EmblemStill";
import { NoBreakTimes } from "../tiers/NoBreakTimes";
import {
  BEST5_LABEL,
  bestFiveView,
  nextSolveText,
  RECENT5_LABEL,
  RECENT12_LABEL,
  rangeText,
} from "../tiers/progress-view";
import {
  type MyTier,
  type NextSolve,
  nextSolve,
  tierName,
} from "../tiers/rank";
import { TierBandBar } from "../tiers/TierBandBar";
import { TIER_TONE } from "../tiers/TierTable";
import { useReducedMotion } from "../use-reduced-motion";
import { useRenewable } from "../use-renewable";
import {
  type CubeScene,
  type CubeView,
  type CubeViewOptions,
  loadCssCubeView,
  loadCubeView,
} from "../view";
import { MIRROR_FADE_MS } from "../view/mirror";
import {
  heroSolveInWorker,
  pictureScrambleInWorker,
  releaseCubeWorkers,
  scrambleInWorker,
  warmUpScramble,
} from "../worker";
import {
  type BubbleLine,
  type BubbleSpan,
  type FromApp,
  hasApp,
  MINI_BUILD,
  onAppMessage,
  toApp,
} from "./app-bridge";
import { outlineFilter } from "./backdrop";
import { cubieKeymap, cubieUses } from "./cubie-keys";
import { FocusClock } from "./focus-clock";
import {
  algTokens,
  type FormulaHint,
  HINT_INLINE_MIN,
  HINT_KEY_LABEL,
  HINT_KEYS,
  HINT_RULES,
  HintGate,
  LEARN_PATH,
} from "./hint";
import { IDLE_TIMING, IdleShow, jigglePlan, playMoves } from "./idle";
import { algKeySpans, spansText } from "./key-spans";
import { miniMirrorShown } from "./mirror";
import { PracticePicker } from "./PracticePicker";
import { ProfileToApp } from "./ProfileToApp";
import {
  type MiniPlaced,
  placeBubbleLines,
  placeTitle,
  placeTokens,
} from "./place";
import {
  ALGS_KEY,
  ALGS_TITLE,
  drillBubbleLines,
  drillPassText,
  drillTitle,
  followStates,
  menuStagesFor,
  PICKER_ITEM,
  PICKER_KEY,
  toggleFollow,
} from "./practice";
import {
  hasReplay,
  idleReplaySteps,
  pickIdleReplay,
  replayMoveMs,
  SCRAMBLE_MOVE_MS,
} from "./replay";
import { CHEER_MS, type CheerRect, SolveCheer } from "./SolveCheer";
import {
  addMiniRecord,
  type KeyOrigin,
  keyOriginOf,
  loadDrillRandom,
  loadMiniBestFive,
  loadMiniPrefs,
  loadMiniRecords,
  MINI_SIZES,
  type MiniPrefs,
  type MiniRecord,
  miniTier,
  saveDrillRandom,
  saveMiniPrefs,
  summarize,
} from "./store";
import "@/cube/mini/mini.css";

/**
 * 미니 모드(`/cube/mini`, docs/47 15절): 맥 앱 Cubie의 작은 투명 창(기본 200×200, 48×48까지 줄임)에 맞춘 혼자 맞추기.
 * 앱 안에서는 바탕이 없어 큐브와 거울만 바탕화면 위에 뜬다(바탕 비우기는 앱이 넣는 CSS, 바닥 그림자는 끈다).
 *
 * - 화면에는 큐브와 거울만 둔다. 시간·단추·글은 보이지 않는다(사용자 「시간도 화면에 떠 있으면 어지러우니까」).
 *   섞기·거울·크기·기록은 앱 메뉴(브라우저에서는 구석의 작은 메뉴)에서 고른다.
 * - 거울은 직접 맞추는 동안만 보인다(포커스가 있고 섞인 큐브, `mirror.ts`). 떠 있을 때의 움직임과 맞춘 큐브에는 없다.
 *   기록 창의 다시 보기는 같은 큐브·거울을 그리고, 거울이 늘 보인다(메뉴에서 끄지 않았으면).
 * - 키는 사이트의 키 배치(두 손·표기·사용자) 그대로다. 섞기는 배치의 「다시 섞기」 키(두 배치 모두 Enter), 되돌리기는
 *   ⌫. 배치의 Esc 자리 맞춘 상태로는 쓰지 않는다(앱에서 Esc는 이전 앱으로, 브라우저는 연습 끝내기). 맞춘 상태로는
 *   기본 배치의 Shift+Enter와 메뉴로 한다(맞추던 판은 기록 없이 끝난다, docs/47 16-24, `cubie-keys.ts`).
 * - 상황 놓기(docs/47 16-24): OLL·PLL 상황 하나를 골라 그 모양으로 두고 채점·시간·기록 없이 돌린다(세션은 「마음대로」).
 * - 시간은 포커스가 있는 동안만 잰다(`FocusClock`). 섞은 뒤 첫 면 돌리기부터 맞출 때까지, 살펴보기는 없다.
 * - 포커스가 없으면 이따금 움직인다(`idle.ts`): 맞춘 큐브는 내 판 다시 보기(`replay.ts`, 재료가 없으면 첫 화면
 *   연출 한 판), 섞인 큐브는 조금 섞고 되돌리기. 기록에서 판을 고르면 그 판을 다시 본다(`ReplayBox`).
 *   움직임은 장면에만 넣고 엔진 상태(진행)는 그대로다.
 */

/**
 * 거울을 저절로 접는 문턱: 창의 짧은 변(CSS px)이 큐브 크기 n × 이 값보다 작으면 큐브만 크게 보인다.
 * 거울 칸 한 변은 대략 창의 0.27배 ÷ n이라, 10이면 칸이 약 2.7px보다 작아질 때 접힌다(2026-11-09 이 맥에서 줄여 보며
 * 정함: 48px 창의 3×3 거울도 색을 알아본다). 3×3·4×4는 가장 작은 창(48)에서도 거울이 남고, 7×7은 70px 아래에서 접힌다
 */
export const MINI_MIRROR_PER_N = 10;

/**
 * 앱 안에서 소리 엔진을 닫기까지 소리 없이 기다리는 시간. 가장 긴 소리(다 맞춘 소리·잔향)보다 넉넉하고, 맞추는 동안
 * 수 사이에 쉬는 시간으로는 닫히지 않을 만큼(닫혀도 다음 소리에 다시 열리니 들리는 것은 같다)
 */
const AUDIO_IDLE_MS = 30_000;

/** 앱 안에서 포커스를 잃은 뒤 큐브 워커를 놓기까지(잠깐 다른 앱을 봤다 돌아오면 다시 데우지 않게) */
const WORKER_IDLE_MS = 30_000;

const DEFAULT_VIEW = { yaw: 32, pitch: 26 };
const PEEK = {
  peekBack: { yaw: 212, pitch: 26 },
  peekDown: { yaw: 32, pitch: -55 },
} as const;

function randomSeed(): number {
  try {
    return crypto.getRandomValues(new Uint32Array(1))[0] as number;
  } catch {
    return Math.floor(Math.random() * 2 ** 32);
  }
}

const eventFor = (n: number) => `${n}${n}${n}` as ScrambleEvent;

/** 장면에 그림 큐브 무늬를 건다(three.js 장면만 그린다. CSS 3D 장면은 `setPicture`가 없어 그대로) */
function setScenePicture(view: CubeScene, mark: PictureMark | null): void {
  (view as Partial<{ setPicture(m: PictureMark | null): void }>).setPicture?.(
    mark,
  );
}

/**
 * `?view=records`면 기록만 보인다(앱이 따로 여는 기록 창, 떠 있는 창은 아주 작을 수 있어서). `?view=keys`는 단축키 창,
 * `?view=keys&panel=1`은 큐브 옆 단축키 표. 아니면 큐브.
 * 주소는 붙은 뒤에 읽는다(정적 HTML은 둘 다 아니다)
 */
/**
 * 큐브를 CSS 3D로 그릴지(실험 주소 `?render=css`, docs/52 5-4). 기본은 three.js(WebGL)다. 앱은 `CUBIE_URL`로 이
 * 주소를 열어 메모리를 견준다(`apps/cubie/scripts/measure-memory.sh --query render=css`). 기록 창의 다시 보기는 그대로
 */
export function miniRenderCss(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("render") === "css";
}

export function MiniCubeApp() {
  const [view, setView] = useState<
    "cube" | "records" | "keys" | "keysPanel" | null
  >(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view");
    setView(
      v === "keys" && q.get("panel") === "1"
        ? "keysPanel"
        : v === "records" || v === "keys"
          ? v
          : "cube",
    );
  }, []);
  if (view === "records") return <RecordsPage />;
  if (view === "keys") return <KeysPage />;
  if (view === "keysPanel") return <KeysPanelPage />;
  if (view === "cube") return <MiniCube />;
  return null;
}

/** 기록 창: 이 기기의 미니 모드 기록. 창이 다시 앞에 오거나 다른 창이 기록을 더하면 다시 읽는다 */
function RecordsPage() {
  const [n, setN] = useState(() => loadMiniPrefs().n);
  const [records, setRecords] = useState<MiniRecord[]>(() =>
    loadMiniRecords(n),
  );
  useEffect(() => {
    const reload = () => setRecords(loadMiniRecords(n));
    reload();
    window.addEventListener("focus", reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", reload);
    };
  }, [n]);
  const [kind, setKind] = useState<CubeKind>("normal");
  return (
    <main className="fixed inset-0 flex flex-col bg-neutral-950 text-white">
      <MiniTiers
        version={records}
        n={n}
        onSize={setN}
        picture={kind === "picture"}
      />
      <div className="relative flex-1">
        {/* 앱(Cubie)이 여는 기록 창이라 다시 보기도 마우스 둘러보기 없이 */}
        <RecordsPanel
          n={n}
          records={records}
          onSize={setN}
          onKind={setKind}
          orbit={false}
        />
      </div>
    </main>
  );
}

/**
 * 시간 글(「100:00.00」): 칸에 안 들어가면 먼저 통째로 다음 줄로 가고(`inline-block`), 그래도 칸보다 길 때만 「:」 뒤에서
 * 줄을 바꾼다(`<wbr>`). 앱 `RecordsSheet.wrapLines`도 같은 차례·같은 자리
 */
function TimeWithBreaks({ text }: { text: string }) {
  const pieces = text.split(":");
  return (
    <span className="inline-block">
      {pieces.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 조각 차례가 곧 자리다
        <Fragment key={i}>
          {p}
          {i < pieces.length - 1 ? (
            <>
              :<wbr />
            </>
          ) : null}
        </Fragment>
      ))}
    </span>
  );
}

/**
 * 크기별 최고 Ao5와 티어(Cubie 기록 기준, docs/47 15-6). 티어는 사이트와 같은 규칙(최고 Ao5, `tiers/rank.ts`)이고
 * 기록은 미니 모드 것이다. 재는 규칙·어느 기록인지는 화면 글로 덧붙이지 않는다(고정 규칙 3절, 2026-11-20)
 */
function MiniTiers({
  version,
  n,
  onSize,
  picture = false,
}: {
  version: unknown;
  n: number;
  onSize: (n: number) => void;
  /** 기록 칸이 그림 기록을 보는 중: 고른 크기의 구간 막대·다음 판 목표를 두지 않는다(docs/55 4-1) */
  picture?: boolean;
}) {
  const [tiers, setTiers] = useState<(MyTier | null)[]>([]);
  const [goal, setGoal] = useState<NextSolve | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: version은 기록이 바뀐 때를 알리는 값
  useEffect(() => {
    setTiers(MINI_SIZES.map((s) => miniTier(s)));
    setGoal(nextSolve(n, loadMiniRecords(n), loadMiniBestFive(n)));
  }, [version, n]);
  return (
    <section
      data-mini-tiers
      className="flex flex-col gap-1 border-white/10 border-b p-2 text-xs"
    >
      <div className="flex items-baseline gap-2">
        <h2 className="font-bold text-sm">티어</h2>
        <span className="text-white/60">최고 5판 평균(Ao5)</span>
        <a
          href={`/cube/tiers?n=${n}&records=cubie`}
          className="ml-auto text-white/70 underline-offset-2 hover:underline"
        >
          티어표
        </a>
      </div>
      <ul className="grid grid-cols-3 gap-1 tabular-nums">
        {MINI_SIZES.map((s, i) => {
          const t = tiers[i] ?? null;
          return (
            <li key={s}>
              <button
                type="button"
                data-mini-tier-size={s}
                aria-pressed={s === n}
                onClick={() => onSize(s)}
                className={cn(
                  // 시간이 길면 글이 크기와 시간 사이에서 줄을 바꾼다. 같은 줄의 칸은 같은 높이(h-full, 앱 `TierCell`도 같다)
                  "flex h-full w-full items-center gap-1.5 rounded px-1.5 py-1 text-left",
                  s === n ? "bg-white/15" : "bg-white/5 hover:bg-white/10",
                )}
              >
                {/* 사이트 티어 화면과 같은 엠블럼 정지 그림(3D를 정면에서 찍은 그림) */}
                {t ? (
                  <EmblemStill tier={t.place.tier} n={s} size={28} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0 rounded-full border border-white/15 border-dashed"
                  />
                )}
                <span className="flex min-w-0 flex-col items-start">
                  <span data-mini-tier-top className="text-white/60">
                    {s}×{s} {t ? <TimeWithBreaks text={formatMs(t.ao5)} /> : ""}
                  </span>
                  {t ? (
                    <span
                      data-cube-tier={t.place.tier}
                      className={cn("font-semibold", TIER_TONE[t.place.tier])}
                    >
                      {tierName(t.place)}
                    </span>
                  ) : (
                    <span className="text-white/40">5판 뒤에</span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!picture &&
        (() => {
          // 고른 크기의 구간 안 자리(docs/47 14-9). 5판 평균이 없으면 없다(칸의 「5판 뒤에」)
          const t = tiers[(MINI_SIZES as readonly number[]).indexOf(n)] ?? null;
          return t ? <TierBandBar n={n} ms={t.ao5} className="mt-1" /> : null;
        })()}
      {!picture && goal && (
        <p data-mini-next-solve={goal.kind} className="break-keep">
          <NoBreakTimes text={nextSolveText(goal)} />
        </p>
      )}
    </section>
  );
}

/** 앱 단축키(맥 앱 Cubie가 쓰는 키). 앱 쪽 값은 `apps/cubie/Sources/Cubie/Config.swift` */
const APP_KEYS: { keys: string; what: string }[] = [
  { keys: "⌃⌥⌘C", what: "큐브로 가기(다시 누르면 돌아가기)" },
  {
    keys: "Esc",
    what: "이전 앱으로 돌아가기(큐브는 그대로 떠 있다). 공식 연습 중이면 연습 끝내기",
  },
  { keys: "큐브 클릭", what: "큐브로 가기" },
  {
    keys: "큐브 끌기",
    what: "창 옮기기(⌘ + 끌기나 창 위 손잡이도 된다. 다른 모니터로도 옮길 수 있다)",
  },
  {
    keys: "핀치, ⌘ + 스크롤",
    what: "창 크기 바꾸기(오른쪽 아래 손잡이나 메뉴 「창」도 된다)",
  },
  {
    keys: HINT_KEY_LABEL,
    what: `힌트(맞추는 동안, ${HINT_RULES.showMs / 1000}초 보임 · ${HINT_RULES.cooldownMs / 1000}초에 한 번 · 한 판 ${HINT_RULES.perSolve}번)`,
  },
];

/** 「두 손」 숫자·Shift 규칙(2026-11-12). 바깥 n층은 숫자 n이라는 것을 7×7 예로 */
const DEPTH_RULE =
  "숫자 n 다음 면 키는 그 면의 n번째 층 하나, 숫자 n 다음 Shift + 면 키는 바깥 n층을 같이 돌려요(7×7 바깥 세 층은 3 → Shift+I).";

/**
 * 저장된 키 배치에서 Cubie가 쓰지 않는 키(살펴보기, Esc 자리의 처음으로, `cubie-keys.ts`)를 뺀 것. Esc는 앱의 「이전 앱으로」다.
 * 쓰지 않는 키를 글로 덧붙여 알리지 않고 표에서 뺀다(고정 규칙 3절)
 */
function storedCubieKeymap(): Keymap {
  return cubieKeymap(loadKeymap());
}

/**
 * 단축키 창(앱 0.1.8까지 메뉴 「단축키 보기」가 보통 창으로 연다. 0.1.9부터는 큐브 옆 `KeysPanelPage`): 앱 단축키 짧은
 * 목록과, 지금 키 배치·크기의 큐브 키를 사이트 단축키 표와 같은 키보드 그림으로. 섞기·되돌리기는 배치에서 읽는다
 */
function KeysPage() {
  const [n, setN] = useState(() => loadMiniPrefs().n);
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  useEffect(() => {
    const reload = () => {
      setKeymap(storedCubieKeymap());
      setN(loadMiniPrefs().n);
    };
    reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, []);
  const chord = (action: "scramble" | "undo") =>
    keymap
      ? chordsFor(keymap, action)
          .map((c) => chordLabel(c))
          .join(", ") || "없음"
      : "…";
  return (
    <main
      data-mini-keys={n}
      className="min-h-dvh bg-neutral-950 p-4 text-sm text-white"
    >
      <h1 className="mb-2 font-bold text-base">단축키</h1>
      <table className="mb-4 text-left">
        <tbody>
          {[
            ...APP_KEYS,
            { keys: chord("scramble"), what: "섞기" },
            { keys: chord("undo"), what: "되돌리기" },
          ].map((k) => (
            <tr key={k.what}>
              <th className="pr-4 font-semibold tabular-nums">{k.keys}</th>
              <td className="text-white/70">{k.what}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="font-bold">큐브 돌리기</h2>
        {keymap && (
          <span className="text-white/60 text-xs">
            배치 「{PRESET_LABEL[keymap.preset]}」
          </span>
        )}
        <div className="ml-auto flex gap-0.5">
          {MINI_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === n}
              onClick={() => setN(s)}
              className={cn(
                "rounded px-1.5 text-xs",
                s === n ? "bg-white/20" : "text-white/60 hover:bg-white/10",
              )}
            >
              {s}×{s}
            </button>
          ))}
        </div>
      </div>
      {keymap && (
        <div className="flex flex-col gap-2">
          <KeyboardMap keymap={keymap} n={n} layer="all" shrink />
          <KeyLegend />
          <p className="break-keep text-white/60 text-xs">
            칸마다 맨 위 굵은 글은 그냥 칠 때, 그 아래는 Shift와 함께, 맨 아래는
            Alt와 함께 칠 때예요. 흐린 글은 이 크기에서 쓰지 않아요.
            {keymap.preset === "twoHand" && n >= 3 && <> {DEPTH_RULE}</>}
          </p>
        </div>
      )}
    </main>
  );
}

/** 단축키 표에서 방금 누른 키 칸이 빛나는 시간(ms) */
export const KEYS_PANEL_PRESS_MS = 500;

const isMiniSize = (v: number) => (MINI_SIZES as readonly number[]).includes(v);

/**
 * 큐브 옆 단축키 표(`?view=keys&panel=1`, 앱 0.1.9부터 F1·메뉴 「단축키 보기」, docs/47 15-25). 앱은 키 입력을 받지 않는
 * 패널에 이 화면을 띄워, 표를 보면서 누른 키가 그대로 큐브로 간다. 큐브 창에서 누른 키는 앱이 `pressed`로 넘겨 그 칸을
 * 잠깐 빛낸다. 크기는 주소의 `n`(없으면 저장된 크기), 큐브 크기가 바뀌면 앱이 `size`로 알린다
 */
function KeysPanelPage() {
  const [n, setN] = useState<number>(() => {
    const q = Number(new URLSearchParams(window.location.search).get("n"));
    return isMiniSize(q) ? q : loadMiniPrefs().n;
  });
  const [keymap] = useState<Keymap>(storedCubieKeymap);
  const [pressed, setPressed] = useState<{ code: string; id: number } | null>(
    null,
  );
  useEffect(
    () =>
      onAppMessage((msg) => {
        if (msg.type === "size" && isMiniSize(msg.n)) setN(msg.n);
        else if (msg.type === "pressed")
          setPressed((p) => ({ code: msg.code, id: (p?.id ?? 0) + 1 }));
      }),
    [],
  );
  useEffect(() => {
    if (!pressed) return;
    return realClock.after(KEYS_PANEL_PRESS_MS, () => setPressed(null));
  }, [pressed]);
  const chord = (action: "scramble" | "undo") =>
    chordsFor(keymap, action)
      .map((c) => chordLabel(c))
      .join(", ");
  const rows = [
    { keys: chord("scramble"), what: "섞기" },
    { keys: chord("undo"), what: "되돌리기" },
    { keys: HINT_KEY_LABEL, what: "힌트" },
    { keys: "F1, Esc", what: "닫기" },
  ].filter((r) => r.keys);
  return (
    <main
      data-mini-keys-panel={n}
      data-pressed={pressed?.code}
      className="flex h-dvh flex-col gap-1.5 overflow-hidden bg-neutral-950 px-3 py-2 text-white text-xs"
    >
      <ul className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        {rows.map((r) => (
          <li key={r.what}>
            <span className="font-semibold">{r.keys}</span>{" "}
            <span className="text-white/60">{r.what}</span>
          </li>
        ))}
        <li className="ml-auto text-white/50">
          {n}×{n} · 배치 「{PRESET_LABEL[keymap.preset]}」
        </li>
      </ul>
      <KeyboardMap
        keymap={keymap}
        n={n}
        layer="all"
        pressed={pressed?.code ?? null}
        shrink
      />
      <p className="break-keep text-white/50">
        칸마다 맨 위 굵은 글은 그냥 칠 때, 그 아래는 Shift와 함께, 맨 아래는
        Alt와 함께 칠 때예요.
        {keymap.preset === "twoHand" && n >= 3 && <> {DEPTH_RULE}</>}
      </p>
    </main>
  );
}

function MiniCube() {
  const settings = useCubeSettings();
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const [prefs, setPrefsState] = useState<MiniPrefs | null>(null);
  useEffect(() => setPrefsState(loadMiniPrefs()), []);
  /**
   * 상황 놓기가 잠시 든 크기(3×3, docs/47 16-24). 사용자 크기(`prefs.n`)는 저장하지도 바꾸지도 않고, 놓기가 끝나면
   * (섞기·맞춘 상태로·크기 고르기) 지운다. 껐다 켜면 저장된 크기로 연다
   */
  const [placeN, setPlaceN] = useState<number | null>(null);
  const n = placeN ?? prefs?.n ?? 3;
  /** 큐브 종류(docs/47 16-64): 기억한 종류를 지금 크기로 거른 것(그림은 3×3만, Cubie 큐브 창과 같다) */
  const kind: CubeKind = kindFor(n, prefs?.kind ?? "normal");
  const setPrefs = useCallback((next: MiniPrefs) => {
    setPrefsState(next);
    saveMiniPrefs(next);
  }, []);
  /** 크기 고르기(앱 메뉴·구석 메뉴): 고른 크기가 사용자 크기가 되고 놓은 상황은 끝난다 */
  const pickSize = useCallback(
    (base: MiniPrefs, size: number) => {
      setPlaceN(null);
      setPrefs({ ...base, n: size });
      // 지금 크기를 다시 골라 세션이 그대로면 놓은 상황만 끝낸다(맞춘 큐브, 앱의 크기 고르기처럼 새 판)
      if (placedRef.current && sessionRef.current.n === size)
        resetCubeRef.current();
    },
    [setPrefs],
  );
  /**
   * 종류 고르기(구석 메뉴·앱 메시지 `kind`, Cubie 메뉴 「큐브 종류」와 같다): 기억하고 그 종류의 새 판(맞추던 판은 버린다).
   * 놓은 상황은 끝나고 사용자 크기로 돌아간다
   */
  const pickKind = useCallback(
    (base: MiniPrefs, k: CubeKind) => {
      setPlaceN(null);
      setPrefs({ ...base, kind: k });
    },
    [setPrefs],
  );

  // 앱 안인지는 붙은 뒤에 본다(정적 HTML과 첫 그림이 같아야 한다)
  const [app, setApp] = useState(false);
  useEffect(() => setApp(hasApp()), []);
  // 앱 안이면 한동안 소리가 없을 때 소리 엔진을 닫는다(늘 떠 있는 창이라 열어 두면 메모리를 계속 쥔다, docs/52 2절)
  useEffect(() => {
    if (app) return closeAudioWhenIdle(realClock, AUDIO_IDLE_MS);
  }, [app]);
  // 앱 안이면 앱이 알려 줄 때까지 포커스 없음·보임으로 둔다. 브라우저는 창의 포커스를 본다
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(true);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [recordsN, setRecordsN] = useState(n);
  const [records, setRecords] = useState<MiniRecord[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  /** 「연습할 상황 고르기」 겹창(F3·메뉴, docs/47 16-61). 떠 있는 동안 큐브 키를 받지 않는다 */
  const [pickerOpen, setPickerOpenState] = useState(false);
  const pickerOpenRef = useRef(pickerOpen);
  pickerOpenRef.current = pickerOpen;
  /** 고르기 창 「시작 위치를 무작위로」(docs/47 16-84) */
  const [drillRandom, setDrillRandom] = useState(false);
  /** 고르기 창을 열고 닫는다. 열 때 기억한 「시작 위치를 무작위로」를 같은 그리기에서 읽는다(밀대가 꺼짐에서 미끄러지지 않게) */
  const setPickerOpen = useCallback((open: boolean) => {
    if (open) setDrillRandom(loadDrillRandom());
    setPickerOpenState(open);
  }, []);
  /** 다 맞춘 순간의 짧은 축하(`SolveCheer`, `CHEER_MS` 뒤 지운다) */
  const [cheer, setCheer] = useState<{
    id: number;
    ms: number;
    best: boolean;
    cube: CheerRect | null;
  } | null>(null);
  useEffect(() => {
    if (!cheer) return;
    return realClock.after(CHEER_MS, () => setCheer(null));
  }, [cheer]);
  const [, bumpState] = useState(0);
  const bump = useCallback(() => bumpState((v) => v + 1), []);

  const clock = useMemo(() => new FocusClock(realClock, false), []);
  /**
   * 공식 연습(상황 반복 연습, docs/47 16-52, Cubie 앱과 같다). 연습하는 동안은 큐브가 그 상황을 보이고, 맞추던 판
   * (`SolveSession`)은 그대로 두되 그 시계는 멈춘다(연습 시간이 맞추기 기록에 섞이지 않게). 통과 시간은 따로 포커스 시계로 잰다.
   * 연습은 기록·티어에 넣지 않는다
   */
  const [practice, setPracticeState] = useState<DrillSession | null>(null);
  const practiceRef = useRef<DrillSession | null>(null);
  /** 공식 목록(F2·메뉴 「공식 목록」)이 열렸나 */
  const [algsOpen, setAlgsOpenState] = useState(false);
  const algsOpenRef = useRef(false);
  const setAlgsOpen = useCallback((open: boolean) => {
    algsOpenRef.current = open;
    setAlgsOpenState(open);
  }, []);
  const practiceClock = useMemo(() => new FocusClock(realClock, false), []);
  /** 큐브 장면의 크기: 연습 중이면 그 단계의 크기(메뉴는 지금 크기의 단계만 보인다) */
  const cubeN = practice ? practice.n : n;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /**
   * 이번 판의 입력(혼자 맞추기와 같은 `inputs`, 처음 쓴 차례)과 키 출처(공정함 확인): 앱이 키마다 바로 앞에 알려 준
   * 출처(`key` 메시지)를 모은다. 섞을 때 비우고, 기록에 `inputs`·`keyOrigin`(`keyOriginOf`)으로 남긴다
   */
  const keyOriginRef = useRef<KeyOrigin | null>(null);
  const inputsRef = useRef<SolveInput[]>([]);
  const originsRef = useRef(new Set<KeyOrigin>());
  const appRef = useRef(false);
  appRef.current = app;

  // 공식 보기(docs/47 15-15): 한 판의 횟수·시간 제한(`HintGate`), 보이는 공식, 짧은 알림(남은 초 등)
  const hintGate = useMemo(() => new HintGate(realClock, bump), [bump]);
  // 섞기 연출(docs/47 3-1, 사이트 혼자 맞추기와 같은 모듈)
  const show = useMemo(() => new ScrambleShow(realClock, bump), [bump]);
  useEffect(() => () => show.drop(), [show]);
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(() => () => hintGate.dispose(), [hintGate]);
  const hintGateRef = useRef(hintGate);
  hintGateRef.current = hintGate;
  const [hint, setHint] = useState<FormulaHint | null>(null);
  const [hintMsg, setHintMsg] = useState<string | null>(null);
  /** 앱이 창 옆 말풍선을 그리는가(0.1.3부터 앱이 `caps`로 알린다) */
  const [appBubble, setAppBubble] = useState(false);

  const session = useRenewable(
    () =>
      new SolveSession({
        n,
        mode: "solo",
        inspection: false,
        picture: kind === "picture",
        clock,
        onChange: bump,
        onCue: (cue) => {
          if (cue === "solved")
            playCubeSound(settingsRef.current, soloSound("solved"));
        },
        onRecord: (r) => {
          const origin = keyOriginOf(originsRef.current);
          // 다 맞춘 판이면 짧은 축하(이 판 전의 최고보다 빠르면 금색 숫자)
          if (r.ms !== null) {
            const before = summarize(
              loadMiniRecords(r.n, undefined, r.kind ?? "normal"),
            ).best;
            const ms = r.ms + r.penalty;
            setCheer({
              id: r.at,
              ms,
              best: before !== null && ms < before,
              cube: viewRef.current?.hitRects()[0] ?? null,
            });
          }
          const list = addMiniRecord({
            ...r,
            inspection: false,
            ...(inputsRef.current.length > 0
              ? { inputs: [...inputsRef.current] }
              : {}),
            ...(origin ? { keyOrigin: origin } : {}),
            ...(hintGateRef.current.used > 0
              ? { hints: hintGateRef.current.used }
              : {}),
          });
          hintGateRef.current.hide();
          // 기록 창은 일반 기록만 보인다(그림 기록은 「3-picture」 목록에 따로, Cubie 기록 창과 같다)
          if (r.kind !== "picture") setRecords(list);
        },
      }),
    `${n}-${kind}`,
  );
  session.inspection = false;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  /**
   * 상황 놓기(docs/47 16-24): 놓은 상황과 그 세션. 세션이 바뀌면(크기) 끝난 것으로 본다. 섞기·맞춘 상태로가 지운다
   */
  const [placedState, setPlacedState] = useState<
    (MiniPlaced & { session: SolveSession }) | null
  >(null);
  const placed = placedState?.session === session ? placedState : null;
  const placedRef = useRef(placed);
  placedRef.current = placed;
  /** 3×3으로 바꾸는 중에 고른 상황(새 세션이 생기면 놓는다) */
  const pendingPlace = useRef<MiniPlaced["placed"] | null>(null);

  // 3D 장면
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** CSS 3D로 그릴 때(`?render=css`, docs/52 5-4)의 장면 상자 */
  const cssHostRef = useRef<HTMLDivElement>(null);
  const [cssRender] = useState(miniRenderCss);
  const viewRef = useRef<CubeScene | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  /**
   * 창의 짧은 변(힌트·공식 연습을 창 안에 둘지 말풍선으로 보낼지). 큐브 자리(`size`)는 연습 칸 때문에 줄어들 수 있어
   * 창 크기를 따로 잰다(큐브 자리로 재면 칸을 두는 순간 작아져 말풍선과 오락가락한다)
   */
  const [windowShort, setWindowShort] = useState(0);
  useEffect(() => {
    const measure = () =>
      setWindowShort(
        Math.round(Math.min(window.innerWidth, window.innerHeight)),
      );
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  const mirrorWanted = prefs?.mirror ?? true;
  const mirrorFits =
    size === null || Math.min(size.w, size.h) >= MINI_MIRROR_PER_N * cubeN;
  const mirror = mirrorWanted && mirrorFits;

  const repaint = useCallback(() => {
    // 다른 일이 장면을 다시 칠하면 섞기 연출은 끝낸다
    showRef.current.finish();
    const v = viewRef.current;
    if (!v) return;
    const p = practiceRef.current;
    if (p) {
      // 장면이 아직 연습 크기로 다시 만들어지기 전이면 만든 뒤에 칠한다
      if (v.n !== p.n) return;
      v.setStickers(
        stickersFromState(p.n, p.state, maskFor(p.n, p.stage.mask)),
      );
    } else {
      if (v.n !== n) return;
      v.setStickers(stickersFromState(n, sessionRef.current.state, null));
    }
    // 그림 큐브 무늬(센터 블럭 화살표, 엔진 twist대로 돌림): 맞추는 판만. 공식 연습은 일반 큐브로 그린다.
    // CSS 3D 장면(실험 주소 `?render=css`)은 무늬를 그리지 않는다(`setPicture`가 없다)
    setScenePicture(v, p ? null : pictureMarkFor(kindRef.current));
    v.setMarks(null);
    v.setOptions({ moveMs: settingsRef.current.moveMs });
  }, [n]);
  const kindRef = useRef(kind);
  kindRef.current = kind;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () =>
      setSize((s) => {
        const w = Math.round(wrap.clientWidth);
        const h = Math.round(wrap.clientHeight);
        return s && s.w === w && s.h === h ? s : { w, h };
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  const quality = settings.quality;
  const loaded = prefs !== null;
  useEffect(() => {
    const canvas = cssRender ? cssHostRef.current : canvasRef.current;
    if (!canvas || !loaded) return;
    let disposed = false;
    setReady(false);
    const ro = new ResizeObserver(() =>
      viewRef.current?.resize(canvas.clientWidth, canvas.clientHeight),
    );
    const load = cssRender
      ? loadCssCubeView().then(({ CssCubeView }) => ({
          create: (o: CubeViewOptions): CubeScene =>
            CssCubeView.create(canvas, o),
        }))
      : loadCubeView().then(({ CubeView }) => ({
          create: (o: CubeViewOptions): CubeScene =>
            CubeView.create(canvas as HTMLCanvasElement, o),
        }));
    void load
      .then(({ create }) => {
        if (disposed) return;
        const s = settingsRef.current;
        const view = create({
          n: cubeN,
          onLost: () => setFailed(true),
          quality,
          colors: s.colors,
          stickerless: s.stickerless,
          moveMs: s.moveMs,
          hidden: s.hidden,
          // 앱의 투명 창에서는 바닥 그림자를 끈다(바탕화면 위 얼룩처럼 보인다).
          // 마우스 둘러보기도 끈다: 앱에서는 큐브를 끌면 창이 옮겨지고, 보는 각도는 키보드 x·y·z로 바꾼다
          ...(hasApp() ? { shadow: false, interactive: false } : {}),
          onSwipe: (m) =>
            moveRef.current(m, formatMove(cubeN, m), "swipe", null),
        });
        viewRef.current = view;
        // 맞추던 판, 연습 중이면 연습 문제
        repaintRef.current();
        view.resize(canvas.clientWidth, canvas.clientHeight);
        ro.observe(canvas);
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      ro.disconnect();
      viewRef.current?.dispose();
      viewRef.current = null;
    };
  }, [cubeN, quality, loaded, cssRender]);

  useEffect(() => {
    viewRef.current?.setOptions({
      colors: settings.colors,
      stickerless: settings.stickerless,
      moveMs: settings.moveMs,
      hidden: settings.hidden,
    });
  }, [settings.colors, settings.stickerless, settings.moveMs, settings.hidden]);

  /**
   * 떠 있을 때 다시 보는 판의 그림 상태(3D가 없을 때 SVG 그림이 엔진 상태 대신 보인다). 3D 장면은 수를 직접 넣는다
   */
  const [idleState, setIdleState] = useState<PuzzleState | null>(null);
  /** 떠 있을 때 다시 보는 판 번호(화면 시험용)와 고르기 차례(최고·최근 번갈아) */
  const idleReplayNo = useRef<number | null>(null);
  const idleReplayTurn = useRef(0);

  // 떠 있을 때 움직임
  const idle = useMemo(
    () =>
      new IdleShow(realClock, {
        solved: () => isSolved(sessionRef.current.n, sessionRef.current.state),
        replay: (done) => {
          const size = sessionRef.current.n;
          const r = pickIdleReplay(
            loadMiniRecords(size),
            loadMiniBestFive(size),
            idleReplayTurn.current,
          );
          const steps = r ? idleReplaySteps(size, r) : [];
          if (!r || steps.length === 0) return null;
          idleReplayTurn.current++;
          idleReplayNo.current = r.no ?? null;
          const v = viewRef.current;
          // 맞춘 큐브(흰 위·초록 앞)에서 섞기를 빠르게 보인다
          let shown = solvedCube(size);
          let moveMs = Math.min(SCRAMBLE_MOVE_MS, settingsRef.current.moveMs);
          if (v) {
            v.setStickers(stickersFromState(size, shown, null));
            v.setOptions({ moveMs });
          } else setIdleState(shown);
          const player = new ReplayPlayer(
            realClock,
            steps,
            {
              onStep: (step, i) => {
                if (!v) {
                  shown = applyMoves(size, shown, step.moves);
                  setIdleState(shown);
                  return;
                }
                // 맞춘 과정은 설정의 회전 시간으로, 다음 수가 더 빨리 오면 그 간격에 맞춰 줄인다(차례가 밀리지 않게)
                if (step.part === "solve") {
                  const want = replayMoveMs(
                    steps,
                    i,
                    settingsRef.current.moveMs,
                  );
                  if (want !== moveMs) {
                    moveMs = want;
                    v.setOptions({ moveMs });
                  }
                }
                for (const m of step.moves) v.enqueue(m);
              },
              onEnd: done,
            },
            // 다 맞춘 모습을 잠깐 보인다
            1500,
          );
          player.play();
          return () => player.stop();
        },
        hero: (done) => {
          const v = viewRef.current;
          const size = sessionRef.current.n;
          if (!v || !isHeroSize(size)) return null;
          // 연출은 맞춘 큐브(흰 위·초록 앞)에서 시작한다
          v.setStickers(
            stickersFromState(size, sessionRef.current.state, null),
          );
          let moveMs = settingsRef.current.moveMs;
          let finishing: (() => void) | null = null;
          const loop = new HeroLoop({
            n: size,
            methods: heroRotation(size, settingsRef.current.heroMethod),
            clock: realClock,
            rng: Math.random,
            solve: heroSolveInWorker,
            solveHere: solveForHero,
            onMove: (_m, ms, parsed) => {
              const want = heroMoveMs(ms, parsed);
              if (want !== moveMs) {
                moveMs = want;
                v.setOptions({ moveMs });
              }
              for (const m of parsed) v.enqueue(m);
            },
            onLabel: (label) => {
              // 한 판을 다 맞추면(「… · 맞춤」) 그 멈춤만큼 보이고 끝낸다
              if (!label.endsWith(SOLVED_LABEL) || finishing) return;
              finishing = realClock.after(1500, () => {
                loop.stop();
                done();
              });
            },
            onReset: (state) => v.setStickers(stickersFromState(size, state)),
          });
          loop.start();
          return () => {
            finishing?.();
            loop.stop();
          };
        },
        jiggle: (done) => {
          const s = sessionRef.current;
          const plan = jigglePlan(s.n, Math.random, IDLE_TIMING.jiggleMoves);
          return playMoves(
            realClock,
            plan,
            IDLE_TIMING.jiggleStepMs,
            (m) => viewRef.current?.enqueue(m),
            done,
          );
        },
        restore: () => {
          idleReplayNo.current = null;
          setIdleState(null);
          repaintRef.current();
          bump();
          if (hasApp()) {
            toApp({ type: "idle", showing: null });
            // 연출(첫 화면 풀이 시연)이 쓴 워커를 놓는다(포커스가 없을 때만 연출이 돈다)
            releaseCubeWorkers();
          }
        },
        started: (kind) => {
          bump();
          if (hasApp()) toApp({ type: "idle", showing: kind });
        },
      }),
    [bump],
  );
  const repaintRef = useRef(repaint);
  repaintRef.current = repaint;
  // 종류를 바꾸면 새 판(세션)이 생긴다: 장면을 그 판으로 다시 칠하고 무늬를 건다(크기와 달리 장면은 그대로)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 종류·세션이 바뀔 때만
  useEffect(() => {
    if (ready) repaintRef.current();
  }, [kind, session, ready]);
  /** 진행기가 알린 일: 새 상황·맞춘 모양이면 장면을 통째 다시 칠하고, 통과면 소리. 보일 것이 바뀌었으니 다시 그린다 */
  const drainDrillRef = useRef(() => {
    const p = practiceRef.current;
    if (!p) return;
    for (const e of p.takeEvents()) {
      if (e === "repaint") repaintRef.current();
      else playCubeCue(settingsRef.current, "cubeSolved");
    }
    bumpRef.current();
  });
  const bumpRef = useRef(bump);
  bumpRef.current = bump;
  useEffect(() => () => idle.dispose(), [idle]);
  const practicing = practice !== null;
  useEffect(() => {
    // 연습하는 동안은 맞추던 판의 시계를 멈추고 연습 시계가 흐른다. 떠 있을 때 움직임도 쉰다
    clock.setFocused(focused && !practicing);
    practiceClock.setFocused(focused && practicing);
    idle.setActive(
      !focused && visible && !reduced && prefs !== null && !practicing,
    );
    // 다음 움직임이 걸렸는지 화면에 알린다(`data-mini-idle-armed`, 화면 시험이 시계를 감기 전에 기다린다)
    bump();
  }, [
    clock,
    practiceClock,
    idle,
    focused,
    visible,
    reduced,
    prefs,
    practicing,
    bump,
  ]);
  // 크기가 바뀌면 움직이던 것을 멈추고 간격을 처음부터
  // biome-ignore lint/correctness/useExhaustiveDependencies: 크기가 바뀔 때만
  useEffect(() => idle.reset(), [n, idle]);

  // 거울은 직접 맞추는 동안만(`mirror.ts`). 나타나고 사라질 때 짧게 페이드하고(움직임 줄이기면 바로), 숨으면
  // 카메라가 큐브만 담는 자리로 옮겨 큐브가 창 가운데에 크게 보인다(창 크기는 그대로)
  const solved = isSolved(session.n, session.state);
  // 연습 문제도 직접 맞추는 것이라 포커스가 있으면 거울을 보인다
  const mirrorWant = miniMirrorShown({
    wanted: mirrorWanted,
    fits: mirrorFits,
    focused,
    // 놓은 상황도 직접 맞추는 것이라 같다
    solved: practicing || placed ? false : solved,
    idle: idle.showing !== null,
  });
  // 섞기 연출 동안은 거울(과 그에 따른 카메라 이동)을 연출 전 그대로 둔다. 바뀔 것은 연출이 끝난 뒤에(docs/47 3-1)
  const mirrorHeld = useRef(mirrorWant);
  if (!show.running) mirrorHeld.current = mirrorWant;
  const mirrorShown = mirrorHeld.current;
  useEffect(() => {
    if (ready) viewRef.current?.setMirror(mirrorShown, true);
  }, [mirrorShown, ready]);

  // 앱의 투명 창: 큐브·(보이는) 거울이 차지하는 곳을 알린다(그 밖의 누르기는 아래 앱으로 지나간다).
  // 거울이 숨으면 거울 사각형이 빠져 그 자리의 누르기도 아래 앱으로 간다
  const hitKey = size ? `${mirrorShown}-${size.w}x${size.h}` : "";
  useEffect(() => {
    // 거울이 보이고 숨거나 창 크기가 바뀌면(hitKey) 다시 알린다
    if (!app || !ready || !hitKey) return;
    const send = () => {
      const v = viewRef.current;
      if (!v) return;
      const rects = v.hitRects();
      toApp({
        type: "hit",
        rects: rects.map((r) => [r.x, r.y, r.w, r.h].map((x) => Math.round(x))),
      });
    };
    // 거울이 페이드하는 동안(MIRROR_FADE_MS) 카메라가 옮겨 가므로, 다 옮긴 뒤에도 한 번 더
    // (앱 안에서는 마우스 둘러보기가 꺼져 있어 보는 각도가 끌기로 바뀌지 않는다)
    const timers = [0, MIRROR_FADE_MS + 150].map((ms) =>
      window.setTimeout(send, ms),
    );
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [app, ready, hitKey]);

  // 섞기
  const preparing = useRef(false);
  const scrambleId = useRef(0);
  /** 놓은 상황을 끝내고 사용자 크기로 돌아가는 중에 누른 섞기(새 세션이 생기면 섞는다) */
  const scrambleAfterPlace = useRef(false);
  const placeNRef = useRef(placeN);
  placeNRef.current = placeN;
  const doScramble = useCallback(
    async (fixedSeed?: number) => {
      // 상황을 놓느라 잠시 든 3×3이면 사용자 크기로 돌아가 그 큐브를 섞는다
      if (placeNRef.current !== null) {
        scrambleAfterPlace.current = true;
        setPlaceN(null);
        return;
      }
      if (preparing.current) return;
      preparing.current = true;
      showRef.current.cancel();
      const id = ++scrambleId.current;
      const s = sessionRef.current;
      const seed = fixedSeed ?? randomSeed();
      try {
        // 그림 큐브는 같은 씨앗의 3×3 섞기 앞에 센터 방향 공식을 붙인 섞기(Cubie 코어 `scramble_picture_333`과 같다)
        const made = s.picture
          ? await pictureScrambleInWorker(seed)
          : await scrambleInWorker(eventFor(s.n), seed);
        if (id !== scrambleId.current || s.disposed) return;
        idle.reset();
        const kind = resolveScrambleShow(
          settingsRef.current.scrambleShow,
          s.n,
          reducedRef.current,
        );
        s.start(made.text, seed, undefined, { hold: kind !== "instant" });
        setPlacedState(null);
        hintGateRef.current.reset();
        inputsRef.current = [];
        originsRef.current = new Set();
        repaintRef.current();
        if (!practiceRef.current)
          showScramble(showRef.current, {
            kind,
            n: s.n,
            scramble: made.text,
            scrambled: s.state,
            getView: () => viewRef.current,
            onDone: () => s.release(),
          });
      } catch {
        // 섞기를 못 만들었다: 다음에 다시 누르면 된다
      } finally {
        if (id === scrambleId.current) preparing.current = false;
      }
    },
    [idle],
  );
  useEffect(() => {
    if (prefs) warmUpScramble(eventFor(n));
    return () => {
      scrambleId.current++;
      preparing.current = false;
    };
  }, [n, prefs]);
  // 앱 안: 포커스가 없는 동안(다른 앱을 쓰거나 창을 숨긴 동안, 대부분의 시간)은 큐브 워커를 놓아 메모리를 줄인다
  // (워커마다 자바스크립트 환경과 해법기 표, docs/52 2절). 포커스를 받으면 섞기 워커를 다시 데워, 섞기 키를 누를
  // 때쯤에는 표가 다 만들어져 있다. 떠 있을 때 연출이 워커를 다시 쓰면 연출이 끝날 때 다시 놓는다(`restore`)
  useEffect(() => {
    if (!app || !prefs) return;
    if (focused) {
      warmUpScramble(eventFor(n));
      return;
    }
    return realClock.after(WORKER_IDLE_MS, releaseCubeWorkers);
  }, [app, focused, n, prefs]);

  /**
   * 수 하나: 엔진에 넣고 장면이 따라 돈다(키·밀기). 입력 방식과 키 출처(키일 때)는 이번 판 기록에 남긴다
   */
  const moveRef = useRef(
    (
      move: CubeMove,
      notation: string,
      input: SolveInput,
      origin: KeyOrigin | null,
    ) => {
      idleRef.current.setActive(false);
      hintGateRef.current.hide();
      // 공식 연습: 수는 모두 받는다(틀린 수도 막지 않는다). 통과 모양에 닿으면 진행기가 알린다
      const p = practiceRef.current;
      if (p) {
        p.input(move, practiceClock.now());
        viewRef.current?.enqueue(move);
        playCubeCue(settingsRef.current, "cubeTurn");
        drainDrillRef.current();
        return;
      }
      const s = sessionRef.current;
      // 섞기 연출 중 키: 연출을 바로 끝내 섞인 모양으로 두고 그 수를 넣는다
      showRef.current.finish();
      // 맞춰서 기록이 생기는 수도 그 판에 든다(input 전에 더한다)
      if (!inputsRef.current.includes(input))
        inputsRef.current = [...inputsRef.current, input];
      if (origin) originsRef.current.add(origin);
      if (s.input(move, notation) !== "applied") return;
      viewRef.current?.enqueue(move);
      playCubeCue(settingsRef.current, "cubeTurn");
    },
  );
  const idleRef = useRef(idle);
  idleRef.current = idle;
  const scrambleRef = useRef(doScramble);
  scrambleRef.current = doScramble;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 사용자 크기로 돌아와 세션이 새로 생기면 기다리던 섞기를 한다
  useEffect(() => {
    if (!scrambleAfterPlace.current) return;
    scrambleAfterPlace.current = false;
    void scrambleRef.current();
  }, [session]);

  // 키
  const [keymap] = useState(() =>
    typeof window === "undefined" ? null : loadKeymap(),
  );
  const interpreter = useMemo(
    () => (keymap ? new Interpreter(cubeN, keymap) : null),
    [cubeN, keymap],
  );
  const interpreterRef = useRef<KeyInterpreter | null>(interpreter);
  interpreterRef.current = interpreter;

  /**
   * 공식 연습 시작(메뉴 「공식 연습 ▸ 묶음 ▸ 단계 ▸」). `caseId`가 빈 글이면 그 단계 상황을 섞어서. 같은 것을 다시 고르면
   * 새 모양으로 처음부터
   */
  const startPractice = useCallback((stageId: string, caseId: string) => {
    const p = DrillSession.open(
      stageId,
      caseId,
      randomSeed(),
      loadDrillRandom(),
    );
    if (!p) return;
    idleRef.current.reset();
    hintGateRef.current.hide();
    p.takeEvents();
    practiceRef.current = p;
    setPracticeState(p);
    repaintRef.current();
  }, []);
  /** 연습 끝내기: 맞추던 판으로 돌아간다(Esc, 메뉴 「연습 끝내기」, 큐브 크기 고르기) */
  const stopPractice = useCallback(() => {
    if (!practiceRef.current) return;
    practiceRef.current = null;
    setPracticeState(null);
    setAlgsOpen(false);
    repaintRef.current();
  }, [setAlgsOpen]);
  /** 다음 상황(섞기 키·메뉴 「섞기」): 같은 상황(섞어서면 다른 상황)을 새로 만든다 */
  const nextDrill = useCallback(() => {
    practiceRef.current?.next();
    drainDrillRef.current();
  }, []);
  /** 맞추기 키·메뉴 「맞춘 상태로」: 그 상황을 맞춘 모양으로(통과로 치지 않는다) */
  const showDrillSolved = useCallback(() => {
    practiceRef.current?.showSolved();
    drainDrillRef.current();
  }, []);
  const stopPracticeRef = useRef(stopPractice);
  stopPracticeRef.current = stopPractice;
  const nextDrillRef = useRef(nextDrill);
  nextDrillRef.current = nextDrill;
  const showDrillSolvedRef = useRef(showDrillSolved);
  showDrillSolvedRef.current = showDrillSolved;
  const setAlgsOpenRef = useRef(setAlgsOpen);
  setAlgsOpenRef.current = setAlgsOpen;

  /** 판을 비운다(맞춘 상태로·상황 놓기 앞): 기다리던 섞기·섞기 연출·힌트·입력 방식 */
  const clearRound = useCallback(() => {
    scrambleId.current++;
    preparing.current = false;
    showRef.current.cancel();
    idleRef.current.reset();
    hintGateRef.current.reset();
    setHint(null);
    inputsRef.current = [];
    originsRef.current = new Set();
  }, []);
  /**
   * 맞춘 상태로(메뉴·배치의 Esc 아닌 맞춘 상태로 키, docs/47 16-24): 맞추던 판은 기록 없이 끝난다(묻지 않는다).
   * 공식 연습 중이면 맞추기 키처럼 그 상황을 맞춘 모양으로(Cubie 앱과 같다)
   */
  const resetCube = useCallback(() => {
    if (practiceRef.current) {
      showDrillSolved();
      return;
    }
    clearRound();
    pendingPlace.current = null;
    setPlacedState(null);
    // 상황을 놓느라 잠시 든 3×3이면 사용자 크기의 맞춘 큐브로 돌아간다(새 세션)
    setPlaceN(null);
    sessionRef.current.reset();
    repaintRef.current();
  }, [clearRound, showDrillSolved]);
  /** 놓을 상황이 있고 세션이 3×3이면 놓는다 */
  const applyPlace = useCallback(() => {
    const p = pendingPlace.current;
    const s = sessionRef.current;
    if (!p || s.n !== PRACTICE_N) return;
    pendingPlace.current = null;
    clearRound();
    // 맞추던 판은 기록 없이 끝나고(세션 「마음대로」), 그 상황의 처음 모양에서 마음대로 돌린다
    s.reset();
    s.state = p.start;
    setPlacedState({ placed: p, revealed: false, session: s });
    repaintRef.current();
  }, [clearRound]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 세션이 새로 생기면(3×3으로 바꿈) 기다리던 상황을 놓는다
  useEffect(() => applyPlace(), [session, applyPlace]);
  /**
   * 상황 놓기(메뉴): 공식 연습은 끝내고, 3×3이 아니면 3×3 판을 잠시 든 뒤 놓는다(사용자 크기는 저장하지 않는다).
   * 같은 상황을 다시 고르면 처음부터
   */
  const placeCaseRef = useRef((_set: string, _id: string) => {});
  placeCaseRef.current = (set: string, id: string) => {
    if (!keymap) return;
    const p = placeCase(set, id, keymap, loadAlgBook());
    if (!p) return;
    stopPracticeRef.current();
    pendingPlace.current = p;
    if (sessionRef.current.n !== PRACTICE_N) {
      setPlaceN(PRACTICE_N);
      return;
    }
    applyPlace();
  };
  const resetCubeRef = useRef(resetCube);
  resetCubeRef.current = resetCube;
  const startPracticeRef = useRef(startPractice);
  startPracticeRef.current = startPractice;
  const recordsOpenRef = useRef(recordsOpen);
  recordsOpenRef.current = recordsOpen;

  // 공식 보기
  const hintMsgTimer = useRef<(() => void) | null>(null);
  useEffect(() => () => hintMsgTimer.current?.(), []);
  const flashHint = useCallback((text: string | null) => {
    hintMsgTimer.current?.();
    hintMsgTimer.current = null;
    setHintMsg(text);
    if (text === null) return;
    hintGateRef.current.hide();
    hintMsgTimer.current = realClock.after(HINT_MSG_MS, () => {
      hintMsgTimer.current = null;
      setHintMsg(null);
    });
  }, []);
  const requestHint = useCallback(async () => {
    // 공식 연습 중에는 힌트가 없다. 공식은 공식 목록(F2)에서 고른다(Cubie 앱과 같다)
    if (practiceRef.current) return;
    // 놓은 상황: 힌트 키는 그 상황 공식 펼치기·접기(제한 없음, docs/47 16-24)
    const pl = placedRef.current;
    if (pl) {
      setPlacedState({ ...pl, revealed: !pl.revealed });
      return;
    }
    const s = sessionRef.current;
    const solving = () => s.phase === "ready" || s.phase === "solving";
    if (!solving()) return flashHint("섞은 뒤 맞추는 동안 볼 수 있어요");
    if (s.n !== 2 && s.n !== 3) return flashHint("이 크기는 힌트 없음");
    let pick: typeof import("./hint-pick").pickHint;
    try {
      pick = (await import("./hint-pick")).pickHint;
    } catch {
      return flashHint("공식을 불러오지 못했어요");
    }
    if (sessionRef.current !== s || !solving()) return;
    const a = pick(s.n, s.state);
    if (a.kind !== "hint")
      return flashHint(
        a.kind === "unsupported"
          ? "이 크기는 힌트 없음"
          : "지금은 보일 공식이 없어요",
      );
    const r = hintGateRef.current.request();
    if (!r.ok)
      return flashHint(
        r.reason === "limit"
          ? `이번 판 ${HINT_RULES.perSolve}번 다 봤어요`
          : `${r.seconds}초 뒤에 다시 볼 수 있어요`,
      );
    flashHint(null);
    setHint(a.hint);
  }, [flashHint]);
  const requestHintRef = useRef(requestHint);
  requestHintRef.current = requestHint;
  // 섞기가 시작되면 공식 고르기 모듈을 미리 불러 둔다(처음 누를 때 기다리지 않게)
  const scrambled = session.phase === "ready" || session.phase === "solving";
  useEffect(() => {
    if (scrambled && (n === 2 || n === 3)) void import("./hint-pick");
  }, [scrambled, n]);
  // 크기가 바뀌면 처음으로
  // biome-ignore lint/correctness/useExhaustiveDependencies: 크기가 바뀔 때만
  useEffect(() => hintGate.reset(), [n, hintGate]);
  useEffect(() => {
    let peekKey: string | null = null;
    /**
     * 지금 키의 출처: 앱이 키 바로 앞에 보낸 `key` 메시지를 키마다(동작이 아닌 키도) 한 번 꺼내 쓴다.
     * 브라우저(앱 없음)거나 메시지가 없으면 unknown
     */
    let eventOrigin: KeyOrigin = "unknown";
    const take = (e: KeyboardEvent) => {
      // 수식 키만 누른 keydown(Shift 등)은 앱의 키 알림이 없다(맥에서는 키가 아니라 수식 변화). 다음 키 몫을 남겨 둔다
      if (MODIFIER_KEYS.has(e.key)) return;
      eventOrigin = appRef.current
        ? (keyOriginRef.current ?? "unknown")
        : "unknown";
      keyOriginRef.current = null;
    };
    window.addEventListener("keydown", take, true);
    const handle = (r: KeyResult, e: KeyboardEvent) => {
      if (r.kind === "move") {
        moveRef.current(r.move, r.notation, "keyboard", eventOrigin);
        return;
      }
      if (r.kind !== "command") return;
      const p = practiceRef.current;
      if (p) {
        // 공식 연습: 섞기 키는 다음 상황, 맞추기 키(맞춘 상태로, 기본 Shift+Enter)는 그 상황을 맞춘 모양으로,
        // 되돌리기는 마지막 수를 되돌린다. 살펴보기 키는 그대로
        if (r.command === "scramble") nextDrillRef.current();
        else if (r.command === "reset") {
          // 아무것도 함께 누르지 않은 Esc 자리는 연습 끝내기(`onEsc`)라 쓰지 않는다
          const chord = {
            code: e.code,
            shift: e.shiftKey,
            alt: e.altKey,
            ctrl: e.ctrlKey,
            action: "reset" as const,
          };
          if (cubieUses(chord)) showDrillSolvedRef.current();
        } else if (r.command === "undo") {
          const m = p.undo(practiceClock.now());
          if (m) {
            viewRef.current?.enqueue(m);
            playCubeCue(settingsRef.current, "cubeTurn");
          }
          drainDrillRef.current();
        } else if (r.command === "peekBack" || r.command === "peekDown") {
          const pk = PEEK[r.command];
          viewRef.current?.setView(pk.yaw, pk.pitch);
          peekKey = e.code;
        }
        return;
      }
      if (r.command === "undo") {
        // 되돌리기는 입력 방식에 세지 않지만(혼자 맞추기와 같다) 키 출처에는 넣는다(판을 바꾸는 키다)
        originsRef.current.add(eventOrigin);
        hintGateRef.current.hide();
        const m = sessionRef.current.undo();
        if (m) {
          viewRef.current?.enqueue(m);
          playCubeCue(settingsRef.current, "cubeTurn");
        }
      } else if (r.command === "scramble") void scrambleRef.current();
      else if (r.command === "reset") {
        // 맞춘 상태로(기본 Shift+Enter). 아무것도 함께 누르지 않은 Esc 자리는 쓰지 않는다(`cubie-keys.ts`)
        const chord = {
          code: e.code,
          shift: e.shiftKey,
          alt: e.altKey,
          ctrl: e.ctrlKey,
          action: "reset" as const,
        };
        if (cubieUses(chord)) resetCubeRef.current();
      } else if (r.command === "peekBack" || r.command === "peekDown") {
        const p = PEEK[r.command];
        viewRef.current?.setView(p.yaw, p.pitch);
        peekKey = e.code;
      }
      // inspectionSkip(Space)은 쓰지 않는다
    };
    const detach = attachKeyboard(
      window,
      () => {
        const it = interpreterRef.current;
        return it && !recordsOpenRef.current && !pickerOpenRef.current
          ? it
          : LOCKED;
      },
      handle,
    );
    const onKeyUp = (e: KeyboardEvent) => {
      if (peekKey === null || e.code !== peekKey) return;
      peekKey = null;
      viewRef.current?.setView(DEFAULT_VIEW.yaw, DEFAULT_VIEW.pitch);
    };
    window.addEventListener("keyup", onKeyUp);
    // 연습 중의 Esc·F2(Cubie 앱과 같다): Esc는 공식 목록이 열렸으면 닫고, 아니면 연습 끝내기(맞추기로 돌아가기).
    // F2는 공식 목록 켜고 끄기(연습 밖에서는 가로채지 않는다)
    const onEsc = (e: KeyboardEvent) => {
      // 고르기 겹창이 떠 있으면 Esc는 겹창이 받는다(닫기)
      if (!practiceRef.current || pickerOpenRef.current) return;
      if (e.key !== "Escape" && e.code !== "F2") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === "F2") {
        if (!e.repeat) setAlgsOpenRef.current(!algsOpenRef.current);
      } else if (algsOpenRef.current) setAlgsOpenRef.current(false);
      else stopPracticeRef.current();
    };
    window.addEventListener("keydown", onEsc, true);
    return () => {
      detach();
      window.removeEventListener("keydown", onEsc, true);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("keydown", take, true);
    };
  }, [practiceClock]);

  // 힌트 키(`\`). 사용자 배치가 `\`에 동작을 놓았으면 그 배치를 따른다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(HINT_KEYS as readonly string[]).includes(e.code)) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (keymap && resolveAction(keymap, e)) return;
      e.preventDefault();
      if (recordsOpenRef.current || pickerOpenRef.current) return;
      void requestHintRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keymap]);

  // 「연습할 상황 고르기」 키 F3(앱과 같다): 겹창 켜고 끄기. 기록을 보는 동안은 쓰지 않는다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== PICKER_KEY || e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (recordsOpenRef.current) return;
      setPickerOpen(!pickerOpenRef.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPickerOpen]);

  // 포커스: 앱이면 앱이 알린다. 브라우저면 창의 포커스·보임
  useEffect(() => {
    // 앱 상태(app)는 붙은 뒤에 바뀌므로 여기서 바로 본다(첫 그림에서 브라우저 포커스로 켜지지 않게)
    if (app || hasApp()) return;
    const sync = () => {
      setFocused(document.hasFocus() && !document.hidden);
      setVisible(!document.hidden);
    };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener("blur", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("blur", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [app]);

  const openRecords = useCallback(
    (open: boolean) => {
      setRecordsOpen(open);
      if (open) {
        setRecordsN(n);
        setRecords(loadMiniRecords(n));
      }
    },
    [n],
  );

  // 앱의 단축키 표(F1)가 떠 있는 동안 누른 키를 앱에 알린다. 앱이 표에 넘겨 그 칸을 잠깐 빛낸다
  const keysPanelRef = useRef(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keysPanelRef.current || e.repeat || !e.code) return;
      toApp({ type: "pressed", code: e.code });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // 앱이 보낸 것(앱이 없어도 같은 이벤트를 받는다: 화면 시험이 앱 흉내를 낸다)
  const live = useRef({
    prefs,
    n,
    recordsOpen,
    openRecords,
    pickSize,
    pickKind,
  });
  live.current = { prefs, n, recordsOpen, openRecords, pickSize, pickKind };
  useEffect(
    () =>
      onAppMessage((msg: FromApp) => {
        const c = live.current;
        switch (msg.type) {
          case "focus":
            // 시계는 알림을 받은 그 순간에 멈추고 이어 간다(effect를 기다리면 그 사이 시간이 섞인다)
            clock.setFocused(msg.focused && !practiceRef.current);
            practiceClock.setFocused(msg.focused && !!practiceRef.current);
            setFocused(msg.focused);
            break;
          case "visible":
            setVisible(msg.visible);
            break;
          case "scramble":
            // 메뉴 「섞기」: 공식 연습 중이면 섞기 키처럼 다음 상황(Cubie 앱과 같다)
            if (practiceRef.current) nextDrillRef.current();
            else void scrambleRef.current(msg.seed);
            break;
          case "kind":
            if (c.prefs) {
              stopPracticeRef.current();
              c.pickKind(c.prefs, msg.kind);
            }
            break;
          case "reset":
            resetCubeRef.current();
            break;
          case "place":
            placeCaseRef.current(msg.set, msg.id);
            break;
          case "mirror":
            if (c.prefs)
              setPrefs({ ...c.prefs, mirror: msg.on ?? !c.prefs.mirror });
            break;
          case "size":
            if (c.prefs && (MINI_SIZES as readonly number[]).includes(msg.n)) {
              // 큐브 크기는 맞추기의 것이라 연습을 끝낸다(연습은 3×3만)
              stopPracticeRef.current();
              c.pickSize(c.prefs, msg.n);
            }
            break;
          case "records":
            c.openRecords(msg.open ?? !c.recordsOpen);
            break;
          case "key":
            keyOriginRef.current =
              msg.source === "keyboard" ? "hardware" : "synthetic";
            break;
          case "hint":
            void requestHintRef.current();
            break;
          case "caps":
            setAppBubble(msg.hintBubble);
            break;
          case "practice":
            if (msg.stage === null) stopPracticeRef.current();
            else startPracticeRef.current(msg.stage, msg.case ?? "");
            break;
          case "keysPanel":
            keysPanelRef.current = msg.open;
            break;
        }
      }),
    [setPrefs, clock, practiceClock],
  );
  useEffect(() => {
    if (app) toApp({ type: "ready", build: MINI_BUILD });
  }, [app]);
  useEffect(() => {
    if (app && prefs)
      toApp({
        type: "state",
        // 지금 보이는 크기(상황을 놓는 동안은 잠시 든 3×3)
        n,
        mirror: prefs.mirror,
        records: recordsOpen,
        scrambleKeys: keymap
          ? chordsFor(keymap, "scramble").map(({ code, shift, alt, ctrl }) => ({
              code,
              ...(shift ? { shift } : {}),
              ...(alt ? { alt } : {}),
              ...(ctrl ? { ctrl } : {}),
            }))
          : [],
        practice: practice?.stage.id ?? null,
        practiceCase: practice?.pick ?? "",
        practiceStages: menuStagesFor(n),
        placed: placed
          ? { set: placed.placed.stage.id, id: placed.placed.case.id }
          : null,
      });
  }, [app, prefs, n, recordsOpen, keymap, practice, placed]);
  // 기록을 보다가 포커스를 잃으면 닫는다(떠 있는 창은 큐브만)
  useEffect(() => {
    if (!focused && app) setRecordsOpen(false);
  }, [focused, app]);

  // 보이는 자리: 창이 넉넉하면 창 안, 작으면 앱의 말풍선(0.1.3부터), 말풍선이 없으면 창 안에 작게
  const shownHint = hintGate.showing ? hint : null;
  const shortSide = windowShort;
  const bubble = app && appBubble && shortSide < HINT_INLINE_MIN;
  // 공식 연습도 같은 자리: 작은 앱 창이면 말풍선(포커스가 있는 동안만, 다른 앱을 쓰는 동안 화면에 남지 않게), 넉넉하면 창 안
  const practiceRoomy = !!practice && !bubble && shortSide >= HINT_INLINE_MIN;
  const followProgress = practice?.followProgress() ?? null;
  const practiceStage = practice?.stage ?? null;
  const practiceMask = useMemo(
    () =>
      practiceStage
        ? maskFor(stageSize(practiceStage), practiceStage.mask)
        : null,
    [practiceStage],
  );
  const bubbleLines = practice
    ? bubble && focused
      ? drillBubbleLines(practice)
      : null
    : placed
      ? bubble && focused
        ? placeBubbleLines(placed, keymap)
        : null
      : bubble && (shownHint || hintMsg)
        ? hintBubbleLines(shownHint, hintMsg, keymap, n)
        : null;
  const bubbleKey = JSON.stringify(bubbleLines);
  const sentBubble = useRef("null");
  // biome-ignore lint/correctness/useExhaustiveDependencies: bubbleKey가 bubbleLines의 내용이다
  useEffect(() => {
    if (!app || bubbleKey === sentBubble.current) return;
    sentBubble.current = bubbleKey;
    toApp({ type: "hint", lines: bubbleLines });
  }, [app, bubbleKey]);

  return (
    <main
      data-mini
      data-mini-build={MINI_BUILD}
      data-mini-n={n}
      data-mini-kind={kind}
      data-mini-cube-n={cubeN}
      data-scramble-show={show.running ? "on" : undefined}
      data-mini-practice={practice?.stage.id}
      data-mini-practice-pick={
        practice ? (practice.pick ?? "mixed") : undefined
      }
      data-mini-practice-case={practice?.case.id}
      data-mini-practice-phase={practice?.phase}
      data-mini-practice-passes={practice?.passes}
      data-mini-practice-where={
        practice ? (bubble ? "bubble" : "inline") : undefined
      }
      data-mini-practice-follow={practice?.followIndex ?? undefined}
      data-mini-practice-follow-tokens={
        practice?.followTokens.join(" ") || undefined
      }
      data-mini-practice-progress={
        followProgress
          ? `${followProgress.at}:${followProgress.onTrack ? "on" : "off"}`
          : undefined
      }
      data-mini-practice-algs={practice && algsOpen ? "open" : undefined}
      data-mini-placed={
        placed
          ? `${placed.placed.stage.id}:${placed.placed.case.id}`
          : undefined
      }
      data-mini-place-alg={placed?.revealed ? placed.placed.alg : undefined}
      data-mini-hint={shownHint?.alg ?? ""}
      data-mini-hint-before={shownHint?.before ?? undefined}
      data-mini-hint-msg={hintMsg ?? undefined}
      data-mini-hints-used={hintGate.used}
      data-mini-hint-where={
        shownHint || hintMsg ? (bubble ? "bubble" : "inline") : undefined
      }
      data-mini-phase={session.phase}
      data-mini-solved={solved ? "" : undefined}
      data-mini-scramble={session.scramble}
      data-mini-moves={session.moveCount}
      data-mini-focused={focused ? "" : undefined}
      data-mini-mirror={mirror ? "on" : mirrorWanted ? "folded" : "off"}
      data-mini-mirror-shown={mirrorShown ? "" : undefined}
      data-mini-idle={idle.showing ?? ""}
      data-mini-idle-armed={idle.armed ? "" : undefined}
      data-mini-idle-no={
        idle.showing === "replay" ? (idleReplayNo.current ?? "") : undefined
      }
      data-input-ready={interpreter && prefs ? "" : undefined}
      className={cn(
        "fixed inset-0 select-none overflow-hidden text-white",
        // 앱 안에서는 바탕을 비워 큐브와 거울만 바탕화면 위에 뜬다
        !app && "bg-neutral-950",
      )}
    >
      <div
        ref={wrapRef}
        className={cn(
          "absolute inset-x-0 bottom-0",
          // 넉넉한 창의 공식 연습은 위에 공식 칸을 두고 큐브를 그 아래로(큐브 윗면을 가리지 않게)
          practiceRoomy ? "top-24" : "top-0",
          cheer && !reduced && "mini-cheer-pop",
        )}
        style={
          cheer?.cube
            ? {
                transformOrigin: `${cheer.cube.x + cheer.cube.w / 2}px ${cheer.cube.y + cheer.cube.h / 2}px`,
              }
            : undefined
        }
      >
        {failed ? (
          <div
            data-cube-no3d
            className="relative flex h-full w-full items-center justify-center p-1"
            // 3D가 없을 때의 큐브 그림도 앱 창에서는 같은 윤곽을 받는다
            style={
              app && windowShort > 0
                ? { filter: outlineFilter(windowShort) }
                : undefined
            }
          >
            <CubePosterPair
              n={cubeN}
              state={practice?.state ?? idleState ?? session.state}
              // 공식 연습은 3D 장면처럼 단계 가리기를 건다
              mask={practiceMask}
              settings={settings}
              captions={false}
              frontOnly={!mirrorShown}
              className="h-full w-full"
            />
          </div>
        ) : cssRender ? (
          <div
            key={`${n}-css`}
            ref={cssHostRef}
            data-cube-canvas
            data-cube-ready={ready ? "" : undefined}
            className="relative h-full w-full overflow-hidden"
            // 윤곽은 3D가 아닌 바깥 상자에 건다(3D 층에 걸면 Core Animation이 무시한다, docs/52 5-3)
            style={
              app && windowShort > 0
                ? { filter: outlineFilter(windowShort) }
                : undefined
            }
          />
        ) : (
          <canvas
            key={`${n}-${quality}`}
            ref={canvasRef}
            data-cube-canvas
            data-cube-ready={ready ? "" : undefined}
            className="relative h-full w-full cursor-grab touch-none active:cursor-grabbing"
            // 앱 창: 큐브·거울 판 윤곽을 따라 도는 밝은 테두리와 어두운 그림자로 바탕과 갈린다(`backdrop.ts`)
            style={
              app && windowShort > 0
                ? { filter: outlineFilter(windowShort) }
                : undefined
            }
          />
        )}
        {/* 브라우저 미니 모드만(앱은 마우스 둘러보기를 끈다). 오른쪽 위는 메뉴, 아래는 힌트 자리라 왼쪽 위 */}
        {!app && !failed && (
          <ViewHome
            viewRef={viewRef}
            ready={ready}
            className="top-1 right-auto bottom-auto left-1"
          />
        )}
      </div>
      {app && <ProfileToApp n={n} version={records} />}
      {cheer && (
        <SolveCheer
          key={cheer.id}
          ms={cheer.ms}
          best={cheer.best}
          reduced={reduced}
          cube={cheer.cube}
        />
      )}

      {practice && !bubble && (
        <DrillCard practice={practice} shortSide={shortSide} browser={!app} />
      )}
      {practice && algsOpen && (
        <AlgsList
          practice={practice}
          onPick={(i) => {
            toggleFollow(practice, i);
            bump();
          }}
        />
      )}

      {placed && !practice && !bubble && (
        <PlaceCard
          placed={placed}
          keymap={keymap}
          shortSide={shortSide}
          browser={!app}
        />
      )}

      {!practice && !placed && !bubble && (shownHint || hintMsg) && (
        <HintCard
          hint={shownHint}
          msg={hintMsg}
          n={n}
          keymap={keymap}
          shortSide={shortSide}
        />
      )}

      {!app && (
        <BrowserMenu
          open={menuOpen}
          setOpen={setMenuOpen}
          n={n}
          mirror={mirrorWanted}
          onScramble={() => {
            setMenuOpen(false);
            // 공식 연습 중이면 섞기 키처럼 다음 상황(Cubie 앱과 같다)
            if (practiceRef.current) nextDrill();
            else void doScramble();
          }}
          onReset={() => {
            setMenuOpen(false);
            resetCube();
          }}
          placed={
            placed
              ? { set: placed.placed.stage.id, id: placed.placed.case.id }
              : null
          }
          onPlace={(set, id) => {
            setMenuOpen(false);
            placeCaseRef.current(set, id);
          }}
          onMirror={() =>
            prefs && setPrefs({ ...prefs, mirror: !prefs.mirror })
          }
          onSize={(size) => {
            if (!prefs) return;
            stopPractice();
            pickSize(prefs, size);
          }}
          kind={kind}
          onKind={(k) => {
            if (!prefs) return;
            stopPractice();
            pickKind(prefs, k);
          }}
          onRecords={() => {
            setMenuOpen(false);
            openRecords(true);
          }}
          onHint={() => {
            setMenuOpen(false);
            void requestHint();
          }}
          practice={
            practice
              ? { stage: practice.stage.id, case: practice.pick ?? "" }
              : null
          }
          onPicker={() => {
            setMenuOpen(false);
            setPickerOpen(true);
          }}
          algsOpen={algsOpen}
          onAlgs={() => {
            setMenuOpen(false);
            setAlgsOpen(!algsOpen);
          }}
          onPracticeStop={() => {
            setMenuOpen(false);
            stopPractice();
          }}
        />
      )}

      {pickerOpen && (
        <PracticePicker
          // 크기가 바뀌면 그 크기의 단계로 새로 연다(옛 크기 단계가 남지 않게)
          key={n}
          n={n}
          practice={
            practice
              ? { stage: practice.stage.id, case: practice.pick ?? "" }
              : null
          }
          settings={settings}
          randomPlace={drillRandom}
          onRandomPlace={(on) => {
            saveDrillRandom(on);
            setDrillRandom(on);
            // 연습 중이면 다음 상황부터 따른다
            if (practiceRef.current) practiceRef.current.randomPlace = on;
          }}
          onPick={(id, caseId) => {
            setPickerOpen(false);
            startPractice(id, caseId);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}

      {recordsOpen && (
        <RecordsPanel
          n={recordsN}
          records={recordsN === n ? records : loadMiniRecords(recordsN)}
          onSize={setRecordsN}
          onClose={() => setRecordsOpen(false)}
          orbit={!app}
        />
      )}
    </main>
  );
}

const MODIFIER_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "CapsLock",
  "Fn",
]);

/** 잠겨 있을 때(기록을 보는 동안) 쓰는 해석기: 어떤 키도 먹지 않는다 */
const LOCKED = { handle: () => null } as unknown as KeyInterpreter;

/** 브라우저에서 열었을 때(앱 메뉴가 없을 때)의 구석 메뉴 */
function BrowserMenu({
  open,
  setOpen,
  n,
  mirror,
  onScramble,
  onReset,
  placed,
  onPlace,
  onMirror,
  onSize,
  kind,
  onKind,
  onRecords,
  onHint,
  practice,
  onPicker,
  algsOpen,
  onAlgs,
  onPracticeStop,
}: {
  open: boolean;
  setOpen: (v: boolean) => void;
  n: number;
  mirror: boolean;
  /** 지금 큐브 종류(그림은 3×3에서만, 크기 단추 아래 칩 둘) */
  kind: CubeKind;
  onKind: (kind: CubeKind) => void;
  onScramble: () => void;
  onReset: () => void;
  /** 놓은 상황(묶음 id·상황 id) */
  placed: { set: string; id: string } | null;
  onPlace: (set: string, id: string) => void;
  onMirror: () => void;
  onSize: (n: number) => void;
  onRecords: () => void;
  onHint: () => void;
  /** 지금 하는 연습(단계 id, 상황 id — 섞어서면 빈 글). 안 하면 null */
  practice: { stage: string; case: string } | null;
  /** 「연습할 상황 고르기…」: 고르기 겹창을 연다 */
  onPicker: () => void;
  algsOpen: boolean;
  onAlgs: () => void;
  onPracticeStop: () => void;
}) {
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  return (
    <div className="absolute top-1 right-1 z-10 flex flex-col items-end gap-1">
      <button
        type="button"
        aria-label="메뉴"
        aria-expanded={open}
        data-mini-menu
        onClick={() => setOpen(!open)}
        className="h-7 w-7 rounded-md text-white/40 hover:bg-white/10 hover:text-white"
      >
        ⋯
      </button>
      {open && (
        <div className="flex max-h-[calc(100dvh-2.5rem)] w-36 flex-col gap-0.5 overflow-y-auto rounded-lg border border-white/15 bg-neutral-900/95 p-1 text-sm shadow-xl">
          <MenuItem onClick={onScramble} data="scramble">
            섞기
          </MenuItem>
          <MenuItem onClick={onReset} data="reset">
            맞춘 상태로
          </MenuItem>
          <MenuItem onClick={onMirror} data="mirror">
            {mirror ? "거울 끄기" : "거울 켜기"}
          </MenuItem>
          <MenuItem onClick={onRecords} data="records">
            기록
          </MenuItem>
          <MenuItem onClick={onHint} data="hint">
            힌트
          </MenuItem>
          <MenuItem
            onClick={() => setPracticeOpen(!practiceOpen)}
            data="practice"
          >
            공식 연습 {practiceOpen ? "▾" : "▸"}
          </MenuItem>
          {practiceOpen && (
            <PracticeMenu
              practice={practice}
              onPicker={onPicker}
              algsOpen={algsOpen}
              onAlgs={onAlgs}
              onStop={onPracticeStop}
            />
          )}
          <MenuItem onClick={() => setPlaceOpen(!placeOpen)} data="place">
            상황 놓기 {placeOpen ? "▾" : "▸"}
          </MenuItem>
          {placeOpen && <PlaceMenu placed={placed} onPick={onPlace} />}
          <a
            href={LEARN_PATH}
            target="_blank"
            rel="noopener"
            data-mini-item="learn"
            className="rounded px-2 py-1 text-left hover:bg-white/10"
          >
            배우기
          </a>
          <div className="grid grid-cols-3 gap-0.5 pt-1">
            {MINI_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                data-mini-size={s}
                aria-pressed={s === n}
                onClick={() => onSize(s)}
                className={cn(
                  "rounded px-1 py-0.5 text-xs",
                  s === n ? "bg-white/20" : "hover:bg-white/10",
                )}
              >
                {s}×{s}
              </button>
            ))}
          </div>
          {kindsFor(n).length > 1 && (
            <div className="grid grid-cols-2 gap-0.5" data-mini-kinds>
              {kindsFor(n).map((k) => (
                <button
                  key={k}
                  type="button"
                  data-mini-kind-option={k}
                  aria-pressed={k === kind}
                  onClick={() => onKind(k)}
                  className={cn(
                    "rounded px-1 py-0.5 text-xs",
                    k === kind ? "bg-white/20" : "hover:bg-white/10",
                  )}
                >
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  onClick,
  data,
  children,
}: {
  onClick: () => void;
  data: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-mini-item={data}
      onClick={onClick}
      className="rounded px-2 py-1 text-left hover:bg-white/10"
    >
      {children}
    </button>
  );
}

function shortTime(at: number): string {
  const d = new Date(at);
  const p = (v: number) => String(v).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 기록: 크기마다 지난 기록(날짜·시간·수)과 최고·평균 */
function RecordsPanel({
  n,
  records,
  onSize,
  onClose,
  orbit = true,
  onKind,
}: {
  n: number;
  records: readonly MiniRecord[];
  onSize: (n: number) => void;
  /** 보이는 종류가 바뀌었다(기록 창 위 티어 칸이 구간 막대를 숨긴다) */
  onKind?: (kind: CubeKind) => void;
  /** 없으면 닫기 단추가 없다(앱의 기록 창은 창을 닫는다) */
  onClose?: () => void;
  /** 다시 보기에서 마우스로 끌어 둘러보기(Cubie에서는 끈다) */
  orbit?: boolean;
}) {
  /**
   * 종류(docs/47 16-64): 3×3이면 크기 단추 아래 칩 둘. 그림을 고르면 「3-picture」 기록(최근 판·최고)을 보이고 최고 5판
   * 평균(티어를 정하는 값)은 두지 않는다(docs/55 4-1). 처음에는 큐브 창이 기억한 종류로 연다. Cubie 기록 창과 같다
   */
  const [chosenKind, setKind] = useState<CubeKind>(
    () => loadMiniPrefs().kind ?? "normal",
  );
  const kind = kindFor(n, chosenKind);
  useEffect(() => onKind?.(kind), [kind, onKind]);
  // 그림 기록은 부모가 들고 있지 않아 이 칸이 읽는다(부모가 기록을 다시 읽으면 함께)
  const shown = useMemo(
    () =>
      kind === "picture" ? loadMiniRecords(n, undefined, "picture") : records,
    [kind, n, records],
  );
  const sum = summarize(shown);
  // 티어를 정한 5판(최고 5판 평균): 요약에 값과 번호, 기록 줄에 그 5판과 빠진 두 판. 기록이 바뀌면 남겨 둔 최고 5판도 다시 읽는다
  const best5 = useMemo(
    () =>
      kind === "picture" ? null : bestFiveView(records, loadMiniBestFive(n)),
    [records, n, kind],
  );
  const [watching, setWatching] = useState<MiniRecord | null>(null);
  // 크기·종류를 바꾸면 보던 판을 닫는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 크기·종류가 바뀔 때만
  useEffect(() => setWatching(null), [n, kind]);
  return (
    <section
      data-mini-records={n}
      data-mini-records-kind={kind}
      className="absolute inset-0 z-20 flex flex-col gap-1.5 overflow-hidden bg-neutral-950/95 p-2 text-xs"
    >
      <div className="flex items-center gap-1">
        <h1 className="font-bold text-sm">기록</h1>
        <div className="flex flex-1 flex-wrap gap-0.5">
          {MINI_SIZES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === n}
              data-mini-records-size={s}
              onClick={() => onSize(s)}
              className={cn(
                "rounded px-1",
                s === n ? "bg-white/20" : "text-white/60 hover:bg-white/10",
              )}
            >
              {s}
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            data-mini-records-close
            className="rounded px-1.5 py-0.5 hover:bg-white/10"
          >
            닫기
          </button>
        )}
      </div>
      {kindsFor(n).length > 1 && (
        <div className="flex gap-0.5" data-mini-records-kinds>
          {kindsFor(n).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              data-mini-records-kind-option={k}
              onClick={() => setKind(k)}
              className={cn(
                "rounded px-1.5",
                k === kind ? "bg-white/20" : "text-white/60 hover:bg-white/10",
              )}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
      )}
      <dl
        data-mini-summary
        className="grid grid-cols-2 gap-x-2 rounded bg-white/5 p-1.5 tabular-nums"
      >
        <dt className="text-white/60">최고</dt>
        <dd data-mini-best>{formatMs(sum.best ?? undefined)}</dd>
        <dt className="text-white/60">평균</dt>
        <dd>{formatMs(sum.mean ?? undefined)}</dd>
        <dt className="text-white/60">{RECENT5_LABEL}</dt>
        <dd>{formatMs(sum.ao5)}</dd>
        <dt className="text-white/60">{RECENT12_LABEL}</dt>
        <dd>{formatMs(sum.ao12)}</dd>
        {kind === "normal" && (
          <>
            <dt className="text-amber-200/80">{BEST5_LABEL}</dt>
            <dd data-mini-best5>
              {best5 ? `${formatMs(best5.ms)} · ${rangeText(best5)}` : "-"}
            </dd>
          </>
        )}
      </dl>
      {/* 다시 보는 동안은 큐브·거울이 남은 높이의 3/4, 기록 목록이 1/4(목록은 그 안에서 굴린다) */}
      {watching && (
        <ReplayBox
          key={`${watching.no}-${watching.at}`}
          record={watching}
          onClose={() => setWatching(null)}
          orbit={orbit}
        />
      )}
      {shown.length === 0 ? (
        <p className="text-white/60">아직 기록이 없어요.</p>
      ) : (
        <ol className="min-h-12 flex-1 overflow-y-auto tabular-nums">
          {shown.map((r) => {
            const mark =
              r.no === undefined ? undefined : best5?.marks.get(r.no);
            const out = mark === "fast" || mark === "slow";
            return (
              <li
                key={`${r.no}-${r.at}`}
                data-mini-record
                {...(mark ? { "data-mini-best-five": mark } : {})}
                // 줄 안 글은 갈라 줄을 바꾸지 않는다(「59 / 수」, 「다시 보 / 기」 아님). 줄 폭이 340px보다 좁으면
                // (가장 작은 창 320) 입력 표시 칩 묶음을 시간 칸 아래 둘째 줄로 내린다. 앱 `RecordRowView`가 같은
                // 폭(`RecordsSheet.badgesWrapBelow`)에서 같은 자리(왼쪽 120px)로 내린다(docs/52 5-15)
                className={cn(
                  "@container flex flex-wrap items-start gap-x-2 gap-y-0.5 whitespace-nowrap border-white/10 border-b py-0.5",
                  mark && "bg-amber-300/10",
                )}
              >
                <span className="w-6 shrink-0 text-white/40">{r.no}</span>
                <span className="w-20 shrink-0 text-white/60">
                  {shortTime(r.at)}
                </span>
                {/* 최고 5판 평균에서 빠진 가장 빠른·느린 판은 대회 표기처럼 괄호 */}
                <span
                  className={cn(
                    "flex-1 font-semibold",
                    out ? "text-white/50" : mark && "text-amber-100",
                  )}
                >
                  {out ? `(${formatMs(r.ms)})` : formatMs(r.ms)}
                </span>
                {(r.keyOrigin === "synthetic" ||
                  r.inputs?.includes("swipe") ||
                  (r.hints ?? 0) > 0) && (
                  <span
                    data-mini-badges
                    className="flex gap-2 @max-[340px]:order-last @max-[340px]:basis-full @max-[340px]:gap-1 @max-[340px]:pl-[120px]"
                  >
                    {/* 실제 키보드가 아닌 입력이 섞인 판만 표시(막지는 않는다) */}
                    {r.keyOrigin === "synthetic" && (
                      <span
                        data-mini-source="synthetic"
                        className="rounded bg-amber-500/25 px-1 text-amber-200"
                      >
                        다른 프로그램 입력
                      </span>
                    )}
                    {r.inputs?.includes("swipe") && (
                      <span
                        data-mini-source="swipe"
                        className="rounded bg-white/10 px-1 text-white/70"
                      >
                        마우스·화면
                      </span>
                    )}
                    {(r.hints ?? 0) > 0 && (
                      <span
                        data-mini-record-hints={r.hints}
                        className="rounded bg-sky-500/25 px-1 text-sky-200"
                      >
                        힌트 {r.hints}번
                      </span>
                    )}
                  </span>
                )}
                <span className="text-white/60">{r.moves}수</span>
                {hasReplay(r) && (
                  <button
                    type="button"
                    data-mini-replay-open={r.no}
                    aria-pressed={watching?.at === r.at && watching.no === r.no}
                    onClick={() => setWatching(r)}
                    className="rounded bg-white/10 px-1 hover:bg-white/20"
                  >
                    다시 보기
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/**
 * 기록 창의 다시 보기(docs/47 15-13): 섞인 상태에서 맞춘 수를 그때 시각대로(멈춤은 1초까지, 혼자 맞추기와 같은
 * `solveSteps`). 그림은 큐브 본 화면과 같은 3D 큐브 하나와 거울 셋(`CubeView`의 거울 판, 2026-11-09 사용자 「큐브
 * 2개가 아니라 우리 기존 UI처럼 거울이 보이는 디자인」).
 *
 * - 거울은 다시 보는 동안 늘 보인다. 메뉴 「거울」을 꺼 두었거나 칸이 거울을 담기에 작으면 큐브만. 「맞출 때만 거울」
 *   (`miniMirrorShown`)은 직접 맞출 때의 규칙이라 여기에는 쓰지 않는다.
 * - 장면은 수가 돌 때만 그린다(`CubeView`). 다시 보기를 닫거나 기록 창을 닫으면 장면을 버리고 재생도 멈춘다.
 * - 3D를 못 그리면 본 화면과 같이 SVG 큐브 그림(`CubePosterPair`, 거울을 끄면 앞만)으로 보인다.
 */
function ReplayBox({
  record,
  onClose,
  orbit,
}: {
  record: MiniRecord;
  onClose: () => void;
  /** 마우스로 끌어 둘러보기 */
  orbit: boolean;
}) {
  const settings = useCubeSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const n = record.n;
  const start = useMemo(() => {
    try {
      return applyMoves(n, solvedCube(n), parseMoves(n, record.scramble));
    } catch {
      return solvedCube(n);
    }
  }, [n, record.scramble]);
  const steps = useMemo(() => solveSteps(n, record.replay), [n, record.replay]);
  const [state, setState] = useState<PuzzleState>(start);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [status, setStatus] = useState<ReplayStatus>("playing");
  const [played, setPlayed] = useState(0);
  const playerRef = useRef<ReplayPlayer | null>(null);

  // 메뉴 「거울」(떠 있는 창이 저장한다). 기록 창이 열린 동안 바꾸면 다시 앞에 올 때·저장될 때 다시 읽는다
  const [mirrorWanted, setMirrorWanted] = useState(
    () => loadMiniPrefs().mirror,
  );
  useEffect(() => {
    const reload = () => setMirrorWanted(loadMiniPrefs().mirror);
    window.addEventListener("focus", reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener("focus", reload);
      window.removeEventListener("storage", reload);
    };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<CubeView | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [short, setShort] = useState<number | null>(null);
  const mirrorFits = short === null || short >= MINI_MIRROR_PER_N * n;
  const mirror = mirrorWanted && mirrorFits;

  const quality = settings.quality;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    setReady(false);
    const measure = () => {
      setShort(Math.round(Math.min(canvas.clientWidth, canvas.clientHeight)));
      viewRef.current?.resize(canvas.clientWidth, canvas.clientHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    void loadCubeView()
      .then(({ CubeView }) => {
        if (disposed) return;
        const s = settingsRef.current;
        const view = CubeView.create(canvas, {
          onLost: () => setFailed(true),
          n,
          quality,
          colors: s.colors,
          stickerless: s.stickerless,
          moveMs: s.moveMs,
          hidden: s.hidden,
          // 떠 있는 창처럼 바닥 그림자 없이 큐브와 거울만
          shadow: false,
          interactive: orbit,
        });
        // 장면이 늦게 떴으면 그동안 둔 수까지 반영한 상태에서
        view.setStickers(stickersFromState(n, stateRef.current, null));
        // 그림 큐브 판은 센터 블럭 화살표도(docs/47 16-64)
        view.setPicture(pictureMarkFor(record.kind ?? "normal"));
        viewRef.current = view;
        view.resize(canvas.clientWidth, canvas.clientHeight);
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      ro.disconnect();
      viewRef.current?.dispose();
      viewRef.current = null;
    };
  }, [n, quality, orbit, record.kind]);

  useEffect(() => {
    viewRef.current?.setOptions({
      colors: settings.colors,
      stickerless: settings.stickerless,
      hidden: settings.hidden,
    });
  }, [settings.colors, settings.stickerless, settings.hidden]);

  useEffect(() => {
    if (ready) viewRef.current?.setMirror(mirror, true);
  }, [mirror, ready]);

  useEffect(() => {
    let cur = start;
    setState(start);
    setPlayed(0);
    viewRef.current?.setStickers(stickersFromState(n, start, null));
    let moveMs = -1;
    const p = new ReplayPlayer(realClock, steps, {
      onStep: (s, i) => {
        cur = applyMoves(n, cur, s.moves);
        setState(cur);
        setPlayed(i + 1);
        const v = viewRef.current;
        if (!v) return;
        // 떠 있을 때 다시 보기와 같이: 설정의 회전 시간, 다음 수가 더 빨리 오면 그 간격에 맞춰 줄인다
        const want = replayMoveMs(steps, i, settingsRef.current.moveMs);
        if (want !== moveMs) {
          moveMs = want;
          v.setOptions({ moveMs });
        }
        for (const m of s.moves) v.enqueue(m);
      },
      onReset: () => {
        cur = start;
        setState(start);
        setPlayed(0);
        viewRef.current?.setStickers(stickersFromState(n, start, null));
      },
      onStatus: setStatus,
    });
    playerRef.current = p;
    p.play();
    return () => {
      p.stop();
      playerRef.current = null;
    };
  }, [n, start, steps]);

  return (
    <div
      data-mini-replay={status}
      data-mini-replay-played={played}
      data-mini-replay-total={steps.length}
      data-mini-replay-mirror={mirror ? "on" : mirrorWanted ? "folded" : "off"}
      className="flex min-h-0 flex-[3] flex-col gap-1 rounded bg-white/5 p-1.5"
    >
      <div className="flex shrink-0 items-center gap-1">
        <span className="font-semibold tabular-nums">
          {record.no}번 · {formatMs(record.ms)}
          {(record.hints ?? 0) > 0 && (
            <span data-mini-replay-hints className="ml-1 text-sky-200">
              · 힌트 {record.hints}번
            </span>
          )}
        </span>
        <div className="ml-auto flex gap-0.5">
          <button
            type="button"
            data-mini-replay-toggle
            disabled={status === "done"}
            onClick={() => playerRef.current?.toggle()}
            className="rounded px-1.5 py-0.5 hover:bg-white/10 disabled:opacity-40"
          >
            {status === "paused" ? "이어 보기" : "멈추기"}
          </button>
          <button
            type="button"
            data-mini-replay-restart
            onClick={() => playerRef.current?.restart()}
            className="rounded px-1.5 py-0.5 hover:bg-white/10"
          >
            처음부터
          </button>
          <button
            type="button"
            data-mini-replay-close
            onClick={onClose}
            className="rounded px-1.5 py-0.5 hover:bg-white/10"
          >
            닫기
          </button>
        </div>
      </div>
      {/* 큐브 칸은 남은 높이만 쓴다(앱 `ReplayBoxView`와 같다). 최소 높이를 두면 낮은 창(320×600)에서 상자 밖 기록 목록
          위로 큐브가 넘쳤다 */}
      <div className="relative min-h-0 flex-1">
        {failed ? (
          <div
            data-cube-no3d
            className="absolute inset-0 flex items-center justify-center"
          >
            <CubePosterPair
              n={n}
              state={state}
              settings={settings}
              captions={false}
              frontOnly={!mirror}
              className="h-full w-full"
            />
          </div>
        ) : (
          <canvas
            key={`${n}-${quality}`}
            ref={canvasRef}
            data-cube-canvas
            data-cube-ready={ready ? "" : undefined}
            className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
          />
        )}
        {orbit && !failed && <ViewHome viewRef={viewRef} ready={ready} />}
      </div>
    </div>
  );
}

/** 짧은 알림(남은 초, 횟수 다 씀 등)이 보이는 시간(ms) */
const HINT_MSG_MS = 1500;

/** 앱 말풍선에 보낼 줄들(앱은 줄마다 글꼴만 고른다) */
function hintBubbleLines(
  hint: FormulaHint | null,
  msg: string | null,
  keymap: Keymap | null,
  n: number,
): BubbleLine[] {
  if (!hint) return [{ text: msg ?? "", style: "plain" }];
  const lines: BubbleLine[] = [
    {
      text: hint.name ? `${hint.stage}${NAME_DOT}${hint.name}` : hint.stage,
      style: "title",
    },
  ];
  // 수 표기(고정폭 글자)와 키(키캡 상자)를 갈라 보인다(docs/47 4-4 「수 표기와 키」)
  if (hint.before) {
    const spans: BubbleSpan[] = [
      { text: hint.before, style: "move" },
      { text: " 뒤", style: "plain" },
      ...(keymap
        ? [
            { text: "  ", style: "plain" } as const,
            ...algKeySpans(keymap, n, algTokens(hint.before)),
          ]
        : []),
    ];
    lines.push({ text: spansText(spans), style: "note", spans });
  }
  lines.push({ text: hint.alg, style: "alg" });
  if (keymap) {
    const spans = algKeySpans(keymap, n, algTokens(hint.alg));
    lines.push({ text: spansText(spans), style: "keys", spans });
  }
  return lines;
}

/**
 * 창 안의 공식 보기. 창이 넉넉하면(`HINT_INLINE_MIN` 이상) 단계·공식·키캡을, 작으면 공식만 작게, 아주 작으면
 * 「창을 키우면 보여요」. 누르기는 아래 큐브로 지나간다
 */
function HintCard({
  hint,
  msg,
  n,
  keymap,
  shortSide,
}: {
  hint: FormulaHint | null;
  msg: string | null;
  n: number;
  keymap: Keymap | null;
  shortSide: number;
}) {
  const roomy = shortSide >= HINT_INLINE_MIN;
  const tiny = shortSide < 80;
  return (
    <div
      data-mini-hint-card={roomy ? "full" : tiny ? "tiny" : "small"}
      className={cn(
        "pointer-events-none absolute inset-x-1 bottom-1 z-10 rounded-md bg-black/80 text-white shadow-lg",
        roomy ? "p-2 text-xs" : "px-1 py-0.5 text-[9px] leading-tight",
      )}
    >
      {!hint ? (
        <p className="break-keep">{msg}</p>
      ) : tiny ? (
        <p className="break-keep">창을 키우면 보여요</p>
      ) : !roomy ? (
        <p className="break-words font-mono font-semibold">
          {hint.before && (
            <span className="text-sky-200">{hint.before} · </span>
          )}
          {hint.alg}
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="font-semibold">
            {hint.stage}
            {hint.name && (
              <span className="font-normal text-white/70">
                {NAME_DOT}
                <KeepName text={hint.name} />
              </span>
            )}
          </p>
          {hint.before && (
            <p className="text-sky-200">
              <span className="font-mono">{hint.before}</span> 뒤
            </p>
          )}
          <p className="flex flex-wrap gap-x-1.5 gap-y-1">
            {algTokens(hint.alg).map((m, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 수가 되풀이된다
                key={i}
                className="inline-flex flex-col items-center"
              >
                <span className="font-mono font-semibold">{m}</span>
                {keymap && <KeyCaps keys={keysForMove(keymap, n, m)} />}
              </span>
            ))}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * 구석 메뉴의 「공식 연습」 펼침(Cubie 앱 메뉴 「공식 연습 ▸」와 같은 짜임, docs/47 16-61): 「연습할 상황 고르기…」(F3,
 * 고르기 겹창을 연다) / 공식 목록 · 연습 끝내기
 */
function PracticeMenu({
  practice,
  onPicker,
  algsOpen,
  onAlgs,
  onStop,
}: {
  practice: { stage: string; case: string } | null;
  onPicker: () => void;
  algsOpen: boolean;
  onAlgs: () => void;
  onStop: () => void;
}) {
  return (
    <div data-mini-practice-menu className="flex flex-col pl-2 text-xs">
      <button
        type="button"
        data-mini-practice-picker-item
        onClick={onPicker}
        className="flex break-keep rounded px-2 py-0.5 text-left hover:bg-white/10"
      >
        <span className="w-3 shrink-0" />
        {PICKER_ITEM}
        <span className="ml-auto pl-1 text-white/45">{PICKER_KEY}</span>
      </button>
      <button
        type="button"
        data-mini-practice-algs-item
        aria-expanded={algsOpen}
        disabled={!practice}
        onClick={onAlgs}
        className="mt-1 flex rounded border-white/10 border-t px-2 py-0.5 pt-1 text-left hover:bg-white/10 disabled:opacity-40"
      >
        <span className="w-3 shrink-0" />
        {ALGS_TITLE}
        <span className="ml-auto text-white/45">{ALGS_KEY}</span>
      </button>
      <button
        type="button"
        data-mini-practice-stop
        disabled={!practice}
        onClick={onStop}
        className="flex rounded px-2 py-0.5 text-left hover:bg-white/10 disabled:opacity-40"
      >
        <span className="w-3 shrink-0" />
        연습 끝내기
      </button>
    </div>
  );
}

/**
 * 구석 메뉴의 「상황 놓기」 펼침(앱 메뉴 「상황 놓기 ▸」와 같은 항목, docs/47 16-24): 묶음을 펼치면 상황들,
 * 모양 묶음(OLL의 점·네모 …) 사이에 가는 선
 */
function PlaceMenu({
  placed,
  onPick,
}: {
  placed: { set: string; id: string } | null;
  onPick: (set: string, id: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(placed?.set ?? null);
  return (
    <div data-mini-place-menu className="flex flex-col pl-2 text-xs">
      {PLACE_STAGES.map((s) => (
        <div key={s.id} className="flex flex-col">
          <button
            type="button"
            data-mini-place-set={s.id}
            aria-expanded={open === s.id}
            onClick={() => setOpen(open === s.id ? null : s.id)}
            className="flex rounded px-2 py-0.5 text-left hover:bg-white/10"
          >
            <span className="w-3">{placed?.set === s.id ? "✓" : ""}</span>
            {s.title} {open === s.id ? "▾" : "▸"}
          </button>
          {open === s.id && (
            <div className="flex flex-col pl-2">
              {s.cases.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  data-mini-place-case={c.id}
                  aria-pressed={placed?.set === s.id && placed.id === c.id}
                  onClick={() => onPick(s.id, c.id)}
                  className={cn(
                    "flex break-keep rounded px-2 py-0.5 text-left hover:bg-white/10",
                    i > 0 &&
                      s.cases[i - 1]?.group !== c.group &&
                      "mt-0.5 border-white/10 border-t",
                  )}
                >
                  <span className="w-3 shrink-0">
                    {placed?.set === s.id && placed.id === c.id ? "✓" : ""}
                  </span>
                  {/* 한 겹 감싼다: KeepName은 글 조각과 묶음 span을 나란히 내놓아, flex 단추에 바로 두면 조각마다 따로 flex 칸이 된다 */}
                  <span>
                    <KeepName text={c.name} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 창 안의 놓은 상황(앱 말풍선이 없을 때): 「단계 · 상황 이름」, 힌트 키로 펼치면 공식 낱말과 그 아래 키캡
 * (수 표기는 고정폭 글자, 키는 키캡 상자, docs/47 4-4). 작은 창이면 이름·공식만 작게
 */
function PlaceCard({
  placed,
  keymap,
  shortSide,
  browser,
}: {
  placed: MiniPlaced;
  keymap: Keymap | null;
  shortSide: number;
  browser: boolean;
}) {
  const roomy = shortSide >= HINT_INLINE_MIN;
  const tokens = placeTokens(placed.placed);
  return (
    <div
      data-mini-place-card={roomy ? "full" : "small"}
      className={cn(
        "pointer-events-none absolute top-1 left-1 z-10 flex flex-col items-center break-keep rounded-md bg-black/70 text-white",
        browser ? "right-9" : "right-1",
        roomy ? "gap-1 p-2 text-xs" : "px-1 py-0.5 text-[9px] leading-tight",
      )}
    >
      <span className="font-semibold" data-mini-place-name>
        <KeepName text={placeTitle(placed.placed)} />
      </span>
      {placed.revealed && (
        <ol
          data-mini-place-tokens
          className={cn(
            "flex flex-wrap justify-center",
            roomy ? "gap-1" : "gap-x-1",
          )}
        >
          {tokens.map((t, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 같은 수가 되풀이된다
              key={i}
              className="flex flex-col items-center font-mono font-semibold"
            >
              {t}
              {roomy && keymap && (
                <KeyCaps keys={keysForMove(keymap, PRACTICE_N, t)} />
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * 창 안의 공식 연습(창이 넉넉하거나 앱 말풍선이 없을 때, 앱 말풍선과 같은 줄): 「단계 · 상황」, 공식 목록에서 고른 공식이
 * 있으면 친 데까지 초록·다음 수 밑줄·벗어나면 그 수 빨강, 통과하면 「통과 · 시간 · 수」. 작은 창이면 작게
 */
function DrillCard({
  practice: p,
  shortSide,
  browser,
}: {
  practice: DrillSession;
  browser: boolean;
  shortSide: number;
}) {
  const roomy = shortSide >= HINT_INLINE_MIN;
  const states = followStates(p);
  const pass = drillPassText(p);
  return (
    <div
      data-mini-practice-card={roomy ? "full" : "small"}
      className={cn(
        "pointer-events-none absolute top-1 left-1 z-10 flex flex-col items-center break-keep rounded-md bg-black/70 text-center text-white wrap-anywhere",
        // 브라우저는 오른쪽 위에 구석 메뉴(⋯)가 있다
        browser ? "right-9" : "right-1",
        roomy ? "gap-1 p-2 text-xs" : "px-1 py-0.5 text-[9px] leading-tight",
      )}
    >
      <span className="font-semibold" data-mini-practice-name>
        <KeepName text={drillTitle(p)} />
      </span>
      {states.length > 0 && (
        <ol
          data-mini-practice-tokens
          className={cn(
            "flex flex-wrap justify-center",
            roomy ? "gap-1" : "gap-x-1",
          )}
        >
          {states.map(({ token, state }, i) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: 같은 수가 되풀이된다
              key={i}
              data-token-state={state}
              className={cn(
                "rounded font-mono font-semibold",
                roomy && "min-w-7 px-1 py-0.5 text-center text-sm",
                state === "done" && "text-emerald-300",
                roomy && state === "done" && "bg-emerald-500/25",
                state === "now" &&
                  (roomy
                    ? "bg-white/15 underline ring-1 ring-sky-300"
                    : "text-sky-200 underline"),
                state === "wrong" &&
                  (roomy
                    ? "bg-red-500/40 text-red-100 ring-1 ring-red-400"
                    : "text-red-300"),
                state === "next" && "text-white/60",
              )}
            >
              {token}
            </li>
          ))}
        </ol>
      )}
      {pass && (
        <span
          data-mini-practice-pass
          className="font-semibold text-emerald-300"
        >
          {pass}
        </span>
      )}
    </div>
  );
}

/**
 * 공식 목록(F2·메뉴 「공식 목록」, Cubie 앱 공식 목록 창과 같은 자료, docs/47 16-52): 머리 「단계 · 상황」, 줄마다 공식과
 * 수 개수. 누르면 그 공식을 따라 칠 공식으로 고르고(노란 막대), 고른 줄을 다시 누르면 끈다. 키는 계속 큐브로 간다
 */
function AlgsList({
  practice: p,
  onPick,
}: {
  practice: DrillSession;
  onPick: (index: number) => void;
}) {
  const sel = p.followIndex;
  return (
    <section
      data-mini-algs
      aria-label={ALGS_TITLE}
      className="absolute inset-x-1 bottom-1 z-20 flex max-h-[55%] flex-col overflow-hidden rounded-lg border border-white/15 bg-neutral-950/95 text-white text-xs shadow-xl [@media(max-height:240px)]:max-h-[calc(100%-0.5rem)]"
    >
      {/* 머리(상황 이름)와 목록을 한 스크롤 칸에: 경우를 이름으로 알아보니 머리를 자르지 않고, 낮은 창(96pt)에서는 머리까지
          함께 굴려 본다(docs/47 16-88). min-h-0: 세로 flex 안에서 칸이 줄어들어 넘친 줄을 스크롤로 보이게 */}
      <div data-mini-algs-scroll className="min-h-0 overflow-y-auto pb-1">
        <h2 className="mx-3 my-2 break-keep font-semibold wrap-anywhere [@media(max-height:240px)]:my-1">
          <KeepName text={drillTitle(p)} />
        </h2>
        <ol className="flex flex-col">
          {p.algs().map((a, i) => (
            <li key={a.alg}>
              <button
                type="button"
                data-mini-alg={i}
                aria-pressed={sel === i}
                onClick={(e) => {
                  onPick(i);
                  // Enter·Space가 이 단추를 다시 누르지 않고 큐브(섞기 등)로 가게
                  e.currentTarget.blur();
                }}
                className={cn(
                  "relative flex w-full items-baseline gap-2 py-1 pr-3 pl-4 text-left hover:bg-white/5",
                  sel === i && "bg-amber-400/20",
                )}
              >
                {sel === i && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 bottom-1.5 left-1.5 w-[3px] rounded-full bg-amber-400"
                  />
                )}
                <span className="min-w-0 flex-1 truncate font-mono">
                  {a.alg}
                </span>
                <span className="shrink-0 text-white/55">{a.moves}수</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
