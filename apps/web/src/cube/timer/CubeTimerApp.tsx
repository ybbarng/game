"use client";

import type { Clock } from "@game/fair-play";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LiveBox } from "@/components/LiveBox";
import { ToggleSwitch } from "@/components/ToggleSwitch";

import { cn } from "@/lib/cn";
import { mainPress } from "@/lib/pressed-here";
import { spaceForFocused } from "@/lib/space-for-focused";
import { SizePicker } from "../components/SizePicker";
import { setCurrentSize, useCurrentSize } from "../current-size";
import {
  addSession,
  addSolve,
  adoptStored,
  currentSession,
  emptyBook,
  exportBook,
  importBook,
  loadBook,
  removeSolve,
  type Solve,
  STORAGE_KEY,
  saveBook,
  selectEvent,
  selectSession,
  sessionsOf,
  setNote,
  setPenalty,
  setSettings,
  solvesOf,
  type TimerBook,
} from "./book";
import {
  EVENT_INFO,
  eventForSize,
  plainEvent,
  TIMER_EVENTS,
  type TimerEvent,
} from "./events";
import { type Scramble, scrambleProvider } from "./fallback-scramble";
import { latestRequest } from "./latest-request";
import {
  INSPECTION_MS,
  inspectionPenalty,
  type MachineView,
  type Penalty,
  type TimerEventOut,
  TimerMachine,
} from "./machine";
import { OnePress } from "./one-press";
import { ScramblePicture } from "./ScramblePicture";
import { playTimerCue, WARN_CUE } from "./sound";
import {
  formatAverage,
  formatSingle,
  formatSolve,
  type SessionStats,
  sessionStats,
} from "./stats";

/** 화면 시계: 시각은 performance.now(밀리초 아래까지, 시계를 맞춰도 흔들리지 않는다) */
const screenClock: Clock = {
  now: () => performance.now(),
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
};

const HOLD_CHOICES = [0, 100, 200, 300, 400, 500, 550, 800] as const;

/** 화면 시험이 정해 둔 씨앗을 몇 번째까지 썼는지 */
let testSeedIndex = 0;

/**
 * 섞기 씨앗. 화면 시험은 `window.__cubeTimerSeeds`(갈고리 `__cubeTestHooks`가 켜졌을 때만)로 씨앗을 차례로 정한다:
 * 3×3 무작위 상태 섞기는 씨앗에 따라 몇 ms에서 1초 넘게 걸려, 무작위 씨앗이면 섞기를 기다리는 시험이 흔들린다
 * (2026-12-14 cube-timer.spec.ts). `Math.random`은 덮지 않는다(docs/standing-rules.md 4절).
 */
function newSeed(): number {
  if (typeof window !== "undefined") {
    const w = window as {
      __cubeTestHooks?: boolean;
      __cubeTimerSeeds?: unknown;
    };
    const seeds = w.__cubeTimerSeeds;
    if (w.__cubeTestHooks && Array.isArray(seeds) && seeds.length > 0) {
      const seed = seeds[testSeedIndex++ % seeds.length];
      if (typeof seed === "number") return seed >>> 0;
    }
  }
  return Math.floor(Math.random() * 2 ** 32);
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.floor(Math.random() * 2 ** 32).toString(36)}`;
}

/** 글을 쓰지 않는 입력(체크박스 등). 여기에 포커스가 남아도 스페이스바는 타이머가 받는다 */
const NON_TEXT_INPUTS = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "range",
  "color",
  "image",
]);

/** 입력 칸에 글을 쓰는 중인지(그때는 스페이스바를 타이머가 가로채지 않는다) */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === "INPUT")
    return !NON_TEXT_INPUTS.has((el as HTMLInputElement).type);
  return (
    el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable
  );
}

/**
 * 두 손으로 함께 누른 키로 보는 사이. 맥은 ⌘와 함께 누른 글자 키의 떼기를 알리지 않는 때가 있어, 이보다 오래 눌려 있는
 * 것으로 보이는 키는 다음 누름을 막지 않는다
 */
const KEY_HELD_MS = 500;

/** 이보다 오래된 입력 시각은 믿지 않는다 */
const MAX_INPUT_LAG_MS = 1000;

/**
 * 입력이 일어난 시각. 이벤트의 timeStamp는 performance.now와 같은 기준이라, 처리기가 늦게 불려도
 * 누른 순간으로 잰다. 기준이 다른 값(옛 브라우저의 1970년 기준, 시험의 가짜 시계)이면 지금 시각을 쓴다.
 */
function inputTime(timeStamp: number): number {
  const now = performance.now();
  const lag = now - timeStamp;
  return timeStamp > 0 && lag >= 0 && lag < MAX_INPUT_LAG_MS ? timeStamp : now;
}

export function CubeTimerApp() {
  const [book, setBook] = useState<TimerBook>(emptyBook);
  const [loaded, setLoaded] = useState(false);
  const [scramble, setScramble] = useState<Scramble | null>(null);
  const [scrambleFailed, setScrambleFailed] = useState(false);
  const [view, setView] = useState<MachineView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const event = book.event;
  const info = EVENT_INFO[event];
  const session = currentSession(book);
  const solves = useMemo(() => solvesOf(book, session), [book, session]);
  const stats = useMemo(() => sessionStats(solves), [solves]);

  // 이벤트 처리기가 가장 최근 값을 보게 한다
  const latest = useRef({ book, scramble });
  latest.current = { book, scramble };

  // 고친 기록장은 바로 저장한다. 처리기가 한 그림 안에서 여러 번 불러도 앞의 결과 위에 쌓는다
  const update = useCallback((fn: (b: TimerBook) => TimerBook) => {
    const next = fn(latest.current.book);
    latest.current.book = next;
    setBook(next);
    setSaveFailed(!saveBook(next));
  }, []);

  // 섞기는 한 번에 하나만 만든다. 그 사이 다시 요청하면(다음 섞기를 거듭 누르거나 종목을 바꾸면) 마지막 요청만 남기고,
  // 밀려난 섞기의 결과는 버린다(latest-request.ts)
  const [askScramble] = useState(() =>
    latestRequest((ev: TimerEvent) => scrambleProvider(ev, newSeed())),
  );
  const nextScramble = useCallback(
    (ev: TimerEvent) => {
      setScramble(null);
      setScrambleFailed(false);
      askScramble(ev, setScramble, () => setScrambleFailed(true));
    },
    [askScramble],
  );

  /** 지금 도는 풀이의 섞기(시작할 때 붙잡아 둔다) */
  const runScramble = useRef<Scramble | null>(null);

  const onMachine = useCallback(
    (e: TimerEventOut) => {
      const { book: b, scramble: s } = latest.current;
      const sound = b.settings.sound;
      switch (e.type) {
        case "inspection-warning":
          if (sound) playTimerCue(WARN_CUE[e.at]);
          break;
        case "start":
          runScramble.current = s;
          if (sound) playTimerCue("start");
          break;
        case "stop": {
          if (sound) playTimerCue("stop");
          const used = runScramble.current;
          runScramble.current = null;
          // 섞기 없이 잰 기록은 남기지 않는다(섞기가 없으면 시작하지 못하게 막지만 한 번 더 지킨다)
          if (used) {
            // 기록은 1/100초로 버리므로(9f1) 밀리초도 반올림하지 않고 버린다
            const solve: Solve = {
              id: newId(),
              at: Date.now(),
              event: b.event,
              session: currentSession(b),
              ms: Math.floor(e.result.ms),
              penalty: e.result.penalty,
              scramble: used.text,
              official: used.official,
              ...(e.result.inspectionMs !== undefined
                ? { inspectionMs: Math.floor(e.result.inspectionMs) }
                : {}),
              ...(e.result.memoMs !== undefined
                ? { memoMs: Math.floor(e.result.memoMs) }
                : {}),
            };
            update((x) => addSolve(x, solve));
          }
          nextScramble(b.event);
          break;
        }
        default:
          break;
      }
    },
    [update, nextScramble],
  );

  // 상태 기계는 화면이 사는 동안 하나. 알림은 매번 그린 가장 최근 처리기로 넘긴다
  const onMachineRef = useRef(onMachine);
  onMachineRef.current = onMachine;
  const [machine] = useState(
    () =>
      new TimerMachine(
        screenClock,
        { inspection: true, holdMs: 300, blind: false },
        (e) => {
          onMachineRef.current(e);
          if (e.type === "change") setView(machine.view());
        },
      ),
  );

  // 저장해 둔 기록은 첫 그리기 뒤에 읽는다(미리 그린 HTML과 어긋나지 않게)
  useEffect(() => {
    const b = loadBook();
    setBook(b);
    setLoaded(true);
    nextScramble(b.event);
    setView(machine.view());
    return () => machine.dispose();
  }, [machine, nextScramble]);

  // 다른 탭에서 기록장을 고치면 다시 읽는다(이 탭의 옛 기록장으로 덮어쓰지 않게)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return;
      const next = adoptStored(latest.current.book, loadBook());
      latest.current.book = next;
      setBook(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // 설정·종목을 상태 기계에 알린다(대기 중에 바뀐 것은 다음 누름부터 적용)
  useEffect(() => {
    machine.setOptions({
      inspection: book.settings.inspection,
      holdMs: book.settings.holdMs,
      blind: info.blind,
    });
  }, [machine, book.settings.inspection, book.settings.holdMs, info.blind]);

  const phase = view?.phase ?? "idle";
  const active = phase !== "idle";

  const pickEvent = useCallback(
    (ev: TimerEvent) => {
      update((b) => selectEvent(b, ev));
      nextScramble(ev);
      setSelected(null);
    },
    [update, nextScramble],
  );
  // 지금 크기로 연다(docs/47 16-28). 다른 화면·탭에서 바꾸면 대기 중일 때 따라간다
  const currentSize = useCurrentSize();
  useEffect(() => {
    if (!loaded || active) return;
    const want = eventForSize(book.event, currentSize);
    if (want !== book.event) pickEvent(want);
  }, [loaded, active, currentSize, book.event, pickEvent]);

  /** 대기에서 새 풀이를 시작할 수 있는지(섞기가 나와 있어야 한다) */
  const canBegin = useCallback(
    () => machine.view().phase !== "idle" || latest.current.scramble !== null,
    [machine],
  );

  // 키보드: 스페이스바로 살펴보기·준비·시작, 도는 중에는 아무 키나 멈춤, Esc는 살펴보기 그만두기
  useEffect(() => {
    if (!loaded) return;
    // 이 화면이 받은 Space 누름(떼기도 이 화면이 받는다). 키보드 초점이 스위치·단추에 있을 때 그 컨트롤이 Space를 받으면
    // 누름은 창에 오지 않아(스위치는 Space를 창으로 넘기지 않는다) 떼기도 양보한다
    let spaceHeld = false;
    const keys = new OnePress<string>(KEY_HELD_MS);
    const keyOf = (e: KeyboardEvent) => e.code || e.key;
    const press = (e: KeyboardEvent) => {
      const at = inputTime(e.timeStamp);
      if (keys.take(keyOf(e), at)) machine.press(at);
    };
    const down = (e: KeyboardEvent) => {
      if (machine.view().phase === "running") {
        if (e.repeat) return;
        e.preventDefault();
        if (e.key === " ") spaceHeld = true;
        press(e);
        return;
      }
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        // 키보드로 초점을 옮긴 스위치·단추는 Space로 누른다
        if (spaceForFocused(e.target)) return;
        // 마우스로 누른 뒤 초점이 남은 단추·체크박스가 다시 눌리지 않게 막는다
        e.preventDefault();
        spaceHeld = true;
        if (e.repeat || !canBegin()) return;
        press(e);
      } else if (e.key === "Escape") {
        machine.cancel();
      }
    };
    const up = (e: KeyboardEvent) => {
      const counted = keys.lift(keyOf(e));
      if (e.key !== " ") return;
      if (!spaceHeld && spaceForFocused(e.target)) return;
      spaceHeld = false;
      if (typing(e.target) && machine.view().phase === "idle") return;
      e.preventDefault();
      if (counted) machine.release(inputTime(e.timeStamp));
    };
    // 누르고 있는 채 창이 뒤로 가면 언제 떼는지 알 수 없다. 준비를 그만둔다
    const blur = () => {
      spaceHeld = false;
      const { phase } = machine.view();
      if (keys.clear() && (phase === "holding" || phase === "ready"))
        machine.cancel();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [loaded, machine, canBegin]);

  // 누름(휴대폰은 길게 누르기)
  const [fingers] = useState(() => new OnePress<number>());
  const pointerDown = (e: React.PointerEvent) => {
    if (!mainPress(e)) return;
    e.preventDefault();
    if (!canBegin()) return;
    // 첫 손가락(`isPrimary`)이면 닿아 있는 다른 손가락이 없다. 떼는 것을 놓쳤어도 여기서 풀린다
    if (e.isPrimary) fingers.clear();
    const at = inputTime(e.timeStamp);
    if (fingers.take(e.pointerId, at)) machine.press(at);
  };
  // 떼기는 창에서 받는다. 멈추면 누른 덮개가 바로 사라져, 덮개에 달면 멈춘 손가락이 떨어진 것을 모른다
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (fingers.lift(e.pointerId)) machine.release(inputTime(e.timeStamp));
    };
    // 브라우저가 누르기를 가로채면(스크롤·알림 등) 떼기가 아니므로 시작하지 않고 대기로 돌아간다
    const cancel = (e: PointerEvent) => {
      if (fingers.lift(e.pointerId)) machine.cancel();
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
  }, [fingers, machine]);

  return (
    <div
      className="min-h-dvh bg-neutral-950 text-white"
      data-cube-timer
      data-phase={phase}
      data-loaded={loaded ? "" : undefined}
    >
      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 lg:py-6">
        <header className="flex flex-wrap items-center gap-3">
          <a
            href="/cube"
            className="inline-flex min-h-8 items-center px-1 text-sm text-white/70 hover:text-white"
          >
            ← 큐브
          </a>
          <h1 className="font-bold text-xl">큐브 타이머</h1>
          <LiveBox>
            {saveFailed && (
              <p className="text-amber-300 text-sm" data-cube-save-failed>
                저장하지 못했어요.
              </p>
            )}
          </LiveBox>
        </header>

        <EventPicker
          event={event}
          onPick={(ev) => {
            setCurrentSize(EVENT_INFO[ev].size);
            pickEvent(ev);
          }}
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="flex min-w-0 flex-col gap-4">
            <ScrambleBox
              n={info.size}
              scramble={scramble}
              failed={scrambleFailed}
              onNext={() => nextScramble(event)}
            />
            <TimerFace
              waiting={!scramble && phase === "idle"}
              view={view}
              blind={info.blind}
              hideRunning={book.settings.hideRunning}
              onPointerDown={pointerDown}
            />
          </section>

          <aside className="flex min-w-0 flex-col gap-4">
            <SessionBar
              book={book}
              onSelect={(id) => update((b) => selectSession(b, id))}
              onAdd={() => update(addSession)}
            />
            <StatsPanel stats={stats} blind={info.blind} />
            <SolveList
              solves={solves}
              selected={selected}
              onSelect={setSelected}
              onPenalty={(id, p) => update((b) => setPenalty(b, id, p))}
              onNote={(id, note) => update((b) => setNote(b, id, note))}
              onRemove={(id) => {
                update((b) => removeSolve(b, id));
                setSelected(null);
              }}
            />
            <SettingsPanel
              book={book}
              onChange={(patch) => update((b) => setSettings(b, patch))}
              onImport={(text) => {
                try {
                  const next = importBook(latest.current.book, text);
                  update(() => next);
                  setMessage("가져왔어요.");
                } catch (err) {
                  setMessage(
                    err instanceof Error ? err.message : "가져오지 못했어요.",
                  );
                }
              }}
              message={message}
            />
          </aside>
        </div>
      </main>

      {active && view && (
        <ActiveOverlay
          view={view}
          blind={info.blind}
          hideRunning={book.settings.hideRunning}
          onPointerDown={pointerDown}
        />
      )}
    </div>
  );
}

// ---------- 조각 ----------

function EventPicker({
  event,
  onPick,
}: {
  event: TimerEvent;
  onPick: (ev: TimerEvent) => void;
}) {
  const info = EVENT_INFO[event];
  // 크기는 공통 크기 단추, 블라인드는 3×3에서 켜고 끄는 단추 하나(켜면 크기도 3×3)
  const sizes = [
    ...new Set(
      TIMER_EVENTS.filter((ev) => !EVENT_INFO[ev].blind).map(
        (ev) => EVENT_INFO[ev].size,
      ),
    ),
  ];
  return (
    <nav
      className="flex flex-wrap items-center gap-2"
      aria-label="종목"
      data-cube-event={event}
    >
      <SizePicker
        attr="data-cube-timer-size"
        sizes={sizes}
        value={info.size}
        onPick={(n) => onPick(plainEvent(n))}
      />
      <ToggleSwitch
        on={info.blind}
        data-cube-event-blind
        onChange={(v) => onPick(v ? "333bf" : "333")}
        className="text-sm"
      >
        블라인드
      </ToggleSwitch>
    </nav>
  );
}

function ScrambleBox({
  n,
  scramble,
  failed,
  onNext,
}: {
  n: number;
  scramble: Scramble | null;
  failed: boolean;
  onNext: () => void;
}) {
  const size =
    n <= 3
      ? "text-xl sm:text-2xl"
      : n <= 5
        ? "text-base sm:text-lg"
        : "text-sm sm:text-base";
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-white/5 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm text-white/60">
          섞는 공식
          {scramble && !scramble.official && (
            <span className="ml-2 text-amber-300/80 text-xs">
              (임시: 무작위 수)
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={onNext}
          className="rounded-md border border-white/20 px-3 py-1 text-sm hover:border-white/50"
          data-cube-next-scramble
        >
          다음 섞기
        </button>
      </div>
      <p className={cn("font-mono leading-relaxed", size)} data-cube-scramble>
        {scramble
          ? scramble.text.split(" ").map((m, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 수가 여러 번 나온다
                key={i}
                className="mr-[0.6ch] inline-block whitespace-nowrap"
              >
                {m}
              </span>
            ))
          : failed
            ? "섞기를 만들지 못했어요. 「다음 섞기」를 눌러 보세요."
            : "섞는 중…"}
      </p>
      {/* 섞기가 나오기 전에도 그림 자리를 잡아 둔다(나온 뒤 아래 누름 자리가 밀리지 않게) */}
      <ScramblePicture n={n} scramble={scramble?.text ?? null} />
    </div>
  );
}

/** 지금 보일 큰 글자와 색 */
function faceText(
  view: MachineView | null,
  hideRunning: boolean,
  now: number,
): { text: string; tone: string; sub?: string } {
  if (!view) return { text: "0.00", tone: "text-white" };
  const insp =
    view.inspectionStart !== null ? now - view.inspectionStart : null;
  const inspText = () => {
    if (insp === null) return null;
    const p = inspectionPenalty(insp);
    if (p !== "none") return p;
    return String(Math.ceil((INSPECTION_MS - insp) / 1000));
  };
  switch (view.phase) {
    case "inspecting":
      return { text: inspText() ?? "", tone: "text-amber-200" };
    case "holding":
      return {
        text: inspText() ?? "0.00",
        tone: "text-red-400",
      };
    case "ready":
      return { text: inspText() ?? "0.00", tone: "text-emerald-400" };
    case "running": {
      const ms = view.startAt !== null ? now - view.startAt : 0;
      return {
        text: hideRunning ? "풀이 중" : formatSingle(ms),
        tone: "text-white",
        ...(view.memoAt !== null && view.startAt !== null
          ? { sub: `외우기 ${formatSingle(view.memoAt - view.startAt)}` }
          : {}),
      };
    }
    default: {
      const last = view.last;
      if (!last) return { text: "0.00", tone: "text-white" };
      return {
        text: formatSolve(last),
        tone: last.penalty === "DNF" ? "text-red-300" : "text-white",
        ...(last.memoMs !== undefined
          ? {
              sub: `외우기 ${formatSingle(last.memoMs)} · 맞추기 ${formatSingle(last.ms - last.memoMs)}`,
            }
          : {}),
      };
    }
  }
}

/** 도는 동안 매 그림마다 다시 그린다 */
function useNow(active: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const tick = () => {
      setNow(performance.now());
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [active]);
  return now;
}

interface FaceProps {
  view: MachineView | null;
  blind: boolean;
  hideRunning: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
}

function TimerFace({
  waiting = false,
  view,
  hideRunning,
  onPointerDown,
}: FaceProps & {
  /** 섞기를 만드는 중이라 누름을 받지 않는다 */
  waiting?: boolean;
}) {
  const { text, tone, sub } = faceText(view, hideRunning, 0);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 휴대폰 길게 누르기 자리다. 키보드(스페이스바)는 창 전체에서 받는다
    <div
      className="flex min-h-56 cursor-pointer touch-none select-none flex-col items-center justify-center gap-2 rounded-xl bg-white/5 p-6"
      onPointerDown={onPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      data-cube-face
      data-cube-face-waiting={waiting ? "" : undefined}
      aria-disabled={waiting || undefined}
    >
      <div
        className={cn(
          "font-mono font-bold text-6xl tabular-nums sm:text-8xl",
          tone,
          waiting && "opacity-30",
        )}
        data-cube-time
      >
        {text}
      </div>
      {waiting ? (
        <div className="text-sky-200/80 text-sm" data-cube-face-hint>
          섞는 중이에요. 섞기가 나오면 시작할 수 있어요.
        </div>
      ) : (
        sub && <div className="text-white/60">{sub}</div>
      )}
    </div>
  );
}

/** 덮개 아래에 보이는 상태 이름 */
function phaseName(view: MachineView, blind: boolean): string {
  switch (view.phase) {
    case "inspecting":
      return "살펴보는 중";
    case "ready":
      return "준비";
    case "running":
      if (!blind) return "";
      return view.memoAt === null ? "외우는 중" : "맞추는 중";
    default:
      return "";
  }
}

function ActiveOverlay({
  view,
  blind,
  hideRunning,
  onPointerDown,
}: FaceProps & { view: MachineView }) {
  const now = useNow(true);
  const { text, tone, sub } = faceText(view, hideRunning, now);
  const hint = phaseName(view, blind);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 도는 중 화면 어디를 눌러도 멈추게 하는 덮개다. 키보드는 창 전체에서 받는다
    <div
      className="fixed inset-0 z-50 flex touch-none select-none flex-col items-center justify-center gap-4 bg-neutral-950"
      onPointerDown={onPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      data-cube-overlay
    >
      <div
        className={cn(
          "font-mono font-bold text-7xl tabular-nums sm:text-9xl",
          tone,
        )}
        data-cube-time
      >
        {text}
      </div>
      {sub && <div className="text-lg text-white/60">{sub}</div>}
      <p className="px-4 text-center text-sm text-white/40">{hint}</p>
    </div>
  );
}

function SessionBar({
  book,
  onSelect,
  onAdd,
}: {
  book: TimerBook;
  onSelect: (id: string) => void;
  onAdd: () => void;
}) {
  const list = sessionsOf(book, book.event);
  return (
    <div className="flex items-center gap-2">
      <label className="flex flex-1 items-center gap-2 text-sm">
        <span className="text-white/60">세션</span>
        <select
          className="flex-1 rounded-md border border-white/20 bg-neutral-900 px-2 py-1"
          value={currentSession(book)}
          onChange={(e) => {
            onSelect(e.target.value);
            e.currentTarget.blur();
          }}
        >
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={onAdd}
        className="rounded-md border border-white/20 px-3 py-1 text-sm hover:border-white/50"
      >
        새 세션
      </button>
    </div>
  );
}

function StatsPanel({ stats, blind }: { stats: SessionStats; blind: boolean }) {
  // 블라인드 종목은 지금 3×3뿐이다: 5번 중 최고로 순위(9b3a), 5번 평균은 따로 인정(9b3b).
  // 4×4·5×5 블라인드를 넣으면 3번 중 최고(bo3)·세 번 평균(mo3)을 보인다(9b6).
  const rows: [string, string][] = blind
    ? [
        ["최고", formatSingle(stats.best)],
        ["5번 중 최고", formatSingle(stats.bo5)],
        ["5번 평균", formatAverage(stats.ao5)],
        ["최고 5번 평균", formatAverage(stats.bestAo5)],
        ["기록 수", String(stats.count)],
      ]
    : [
        ["최고", formatSingle(stats.best)],
        ["5번 평균", formatAverage(stats.ao5)],
        ["12번 평균", formatAverage(stats.ao12)],
        ["100번 평균", formatAverage(stats.ao100)],
        ["최고 5번 평균", formatAverage(stats.bestAo5)],
        ["최고 12번 평균", formatAverage(stats.bestAo12)],
      ];
  return (
    <dl className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-3 sm:grid-cols-3 lg:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col">
          <dt className="text-white/50 text-xs">{k}</dt>
          <dd className="font-mono tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function SolveList({
  solves,
  selected,
  onSelect,
  onPenalty,
  onNote,
  onRemove,
}: {
  solves: readonly Solve[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onPenalty: (id: string, p: Penalty) => void;
  onNote: (id: string, note: string) => void;
  onRemove: (id: string) => void;
}) {
  if (solves.length === 0)
    return (
      <p className="rounded-xl bg-white/5 p-3 text-sm text-white/50">
        아직 기록이 없어요.
      </p>
    );
  const list = solves.map((s, i) => ({ s, no: i + 1 })).reverse();
  return (
    <ol className="flex max-h-[28rem] flex-col overflow-y-auto rounded-xl bg-white/5">
      {list.map(({ s, no }) => {
        const open = selected === s.id;
        return (
          <li
            key={s.id}
            className="border-white/5 border-b last:border-b-0"
            data-cube-solve
          >
            <button
              type="button"
              className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-white/5"
              onClick={() => onSelect(open ? null : s.id)}
              aria-expanded={open}
            >
              <span className="w-8 text-right text-white/40 text-xs">{no}</span>
              <span
                className={cn(
                  "flex-1 font-mono tabular-nums",
                  s.penalty === "DNF" && "text-red-300",
                  s.penalty === "+2" && "text-amber-200",
                )}
              >
                {formatSolve(s)}
              </span>
              {s.memoMs !== undefined && (
                <span className="text-white/40 text-xs">
                  외우기 {formatSingle(s.memoMs)}
                </span>
              )}
              {s.note && <span className="text-white/40 text-xs">메모</span>}
            </button>
            {open && (
              <SolveDetail
                solve={s}
                onPenalty={(p) => onPenalty(s.id, p)}
                onNote={(n) => onNote(s.id, n)}
                onRemove={() => onRemove(s.id)}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function SolveDetail({
  solve,
  onPenalty,
  onNote,
  onRemove,
}: {
  solve: Solve;
  onPenalty: (p: Penalty) => void;
  onNote: (note: string) => void;
  onRemove: () => void;
}) {
  const [note, setNoteText] = useState(solve.note ?? "");
  const choices: [Penalty, string][] = [
    ["none", "정상"],
    ["+2", "+2"],
    ["DNF", "DNF"],
  ];
  return (
    <div className="flex flex-col gap-2 px-3 pb-3 text-sm">
      <p className="break-words font-mono text-white/70 text-xs">
        {solve.scramble}
      </p>
      <p className="text-white/50 text-xs">
        {new Date(solve.at).toLocaleString("ko-KR")}
        {solve.inspectionMs !== undefined &&
          ` · 살펴보기 ${(solve.inspectionMs / 1000).toFixed(1)}초`}
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map(([p, label]) => (
          <button
            key={p}
            type="button"
            aria-pressed={solve.penalty === p}
            onClick={() => onPenalty(p)}
            className={cn(
              "rounded-md border px-3 py-1",
              solve.penalty === p
                ? "border-emerald-400 bg-emerald-500/20"
                : "border-white/20 hover:border-white/50",
            )}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto">
          <ConfirmButton
            question="정말 지울까요?"
            confirmLabel="지우기"
            onConfirm={onRemove}
            className="rounded-md border border-red-400/40 px-3 py-1 text-red-300 hover:border-red-300"
          >
            지우기
          </ConfirmButton>
        </span>
      </div>
      <input
        className="rounded-md border border-white/20 bg-neutral-900 px-2 py-1 max-sm:text-base"
        placeholder="메모"
        aria-label="메모"
        value={note}
        onChange={(e) => setNoteText(e.target.value)}
        onBlur={() => onNote(note)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}

function SettingsPanel({
  book,
  onChange,
  onImport,
  message,
}: {
  book: TimerBook;
  onChange: (patch: Partial<TimerBook["settings"]>) => void;
  onImport: (text: string) => void;
  message: string | null;
}) {
  const s = book.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const download = () => {
    const blob = new Blob([exportBook(book)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cube-timer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const check = (
    label: string,
    key: "inspection" | "hideRunning" | "sound",
  ) => (
    <ToggleSwitch
      on={s[key]}
      onChange={(v) => onChange({ [key]: v })}
      className="-mx-2 self-start"
    >
      {label}
    </ToggleSwitch>
  );
  return (
    <>
      {/* 시간 규칙은 처음 안내에서 이곳으로 옮겼다(2026-11-04): 맞출 줄 알게 된 뒤에 필요한 것 */}
      <details className="rounded-xl bg-white/5 p-3 text-sm" data-timer-rules>
        <summary className="cursor-pointer text-white/70">시간 규칙</summary>
        <ul className="mt-2 list-disc space-y-1.5 break-keep pl-5 text-white/85">
          <li>
            섞은 큐브를 받으면 15초 살펴보기가 있어요. 이때는 큐브를 들고 보기만
            하고 면은 돌리지 않아요. 준비되면 스페이스바(휴대폰은 화면)를 누르고
            있다가 초록이 되면 떼요. 떼는 순간 시간이 시작돼요(대회 타이머에서
            두 손을 떼는 것과 같아요). 8초·12초에 알림 소리가 나요.
          </li>
          <li>
            15초를 넘겨 시작하면 +2초, 17초를 넘기면 DNF(기록 없음)예요. 아래
            설정에서 살펴보기를 끌 수 있어요.
          </li>
          <li>
            5번 평균은 가장 좋은 것과 나쁜 것을 빼고 셋의 평균이에요(대회 방식).
          </li>
        </ul>
      </details>
      <details className="rounded-xl bg-white/5 p-3 text-sm">
        <summary className="cursor-pointer text-white/70">
          설정·내보내기
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          {check("15초 살펴보기", "inspection")}
          {check("도는 동안 숫자 숨기기", "hideRunning")}
          {check("소리", "sound")}
          <label className="flex items-center gap-2">
            준비까지 누르고 있기
            <select
              className="rounded-md border border-white/20 bg-neutral-900 px-2 py-1 max-sm:text-base"
              value={s.holdMs}
              onChange={(e) => {
                onChange({ holdMs: Number(e.target.value) });
                // 고른 뒤 포커스를 풀어 스페이스바가 다시 타이머로 가게 한다
                e.currentTarget.blur();
              }}
            >
              {HOLD_CHOICES.map((ms) => (
                <option key={ms} value={ms}>
                  {(ms / 1000).toFixed(ms % 100 === 0 ? 1 : 2)}초
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={download}
              className="rounded-md border border-white/20 px-3 py-1 hover:border-white/50"
            >
              내보내기(JSON)
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-md border border-white/20 px-3 py-1 hover:border-white/50"
            >
              가져오기
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void file.text().then(onImport);
                e.target.value = "";
              }}
            />
          </div>
          {message && <p className="text-white/60">{message}</p>}
        </div>
      </details>
    </>
  );
}
