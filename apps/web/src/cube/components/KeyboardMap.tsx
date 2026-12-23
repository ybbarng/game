"use client";

import { type RefObject, useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import type { KeyChord, Keymap } from "../input/keymaps";
import { capRepeats } from "../keys/key-colors";
import { fitWordSize, KEY_GRID } from "../keys/label-fit";
import {
  type ActionKind,
  ARROWS,
  allLayerLines,
  capOf,
  type FaceLetter,
  isKeyMode,
  type KeyAction,
  type KeyCell,
  keyboardCells,
  keyLayers,
  type Layer,
} from "../keys/layout";
import { KeyOverlay, useHeldShift } from "./KeyGuide";
import {
  type KeyLook,
  KeyMark,
  labelTone,
  paintAttr,
  useKeyLook,
} from "./KeyPaint";
import { PRESS_CLASS, useVirtualKeys, type VirtualKeys } from "./VirtualKeys";

/**
 * 키보드 그림(단축키 표·키 익히기·조작 훈련). 실제 키보드 비례로 그리고, 키마다 지금 배치의 동작을 층별로 적는다.
 * 테두리 색은 그냥 칠 때 동작의 묶음(면은 큐브 표준 색). 폭은 감싼 칸에 맞추되 720px 아래로는 줄이지
 * 않고 그림만 가로로 굴린다(휴대폰 390px에 맞춰 줄이면 칸이 23px이라 글자가 5~6px이고 잘렸다, 2026-12-23).
 */

/**
 * 칸에 보일 층. `live`(키 익히기·조작 훈련, 기본): 그냥 칠 때만, Shift·Alt를 누르는 동안 그 층으로 바뀐다.
 * `all`(단축키 표의 「모두」): 모든 층을 줄마다 적는다(찾아보는 표라서)
 */
export type LayerView = Layer | "all" | "live";

const FACE_DOT: Record<FaceLetter, string> = {
  R: "bg-red-500",
  L: "bg-orange-400",
  U: "bg-neutral-100 ring-1 ring-neutral-400",
  D: "bg-yellow-300",
  F: "bg-green-500",
  B: "bg-blue-500",
};
const KIND_DOT: Record<Exclude<ActionKind, "face">, string> = {
  layer: "bg-violet-400",
  rotate: "bg-fuchsia-400",
  command: "bg-neutral-500",
};

/** 칸 테두리: 무채색 하나(2026-11-05 「어지러움」, 예전에는 동작 묶음마다 색 테두리) */
function borderOf(a: KeyAction | undefined): string {
  return a?.usable
    ? "border-white/10 print:border-neutral-400"
    : "border-white/[0.05] print:border-neutral-200";
}

/** 수가 아니라 낱말로 적는 동작(명령·층 수·깊이 「3번째 층」) */
function isWordy(a: KeyAction): boolean {
  return a.kind === "command" || isKeyMode(a);
}

export function dotOf(a: { kind: ActionKind; face?: FaceLetter }): string {
  return a.kind === "face" && a.face
    ? FACE_DOT[a.face]
    : KIND_DOT[a.kind as Exclude<ActionKind, "face">];
}

/** 빛낼 키: 조합 키가 붙으면 Shift·Alt·Ctrl 키도 함께 */
function litCodes(chords: readonly KeyChord[]): Set<string> {
  const out = new Set<string>();
  for (const c of chords) {
    out.add(c.code);
    if (c.shift) out.add("ShiftLeft").add("ShiftRight");
    if (c.alt) out.add("AltLeft").add("AltRight");
    if (c.ctrl) out.add("ControlLeft");
  }
  return out;
}

export interface KeyboardMapProps {
  keymap: Keymap;
  n: number;
  layer?: LayerView;
  /** 칠 키(빛난다) */
  lit?: readonly KeyChord[];
  /** 문제 차례. 바뀌면 칠 키가 앞 문제와 같아도 굴림 상자 안으로 다시 데려온다 */
  turn?: unknown;
  /** 굴림 상자의 이름. 주면 키보드로 상자를 골라 방향키로 굴릴 수 있다(칠 키를 받는 훈련 화면에는 주지 않는다) */
  label?: string;
  /** 방금 누른 키 */
  pressed?: string | null;
  /** 방금 틀린 키 */
  wrong?: string | null;
  /** 동작 글을 숨긴다(키 보고 맞히기) */
  hideActions?: boolean;
  /** 칸을 눌러 칠 수 있다(화면 키보드, `VirtualKeys`). Shift·Alt 칸은 토글 */
  pressable?: boolean;
  /** 굴리지 않고 감싼 칸에 맞춰 줄인다(Cubie 미니 화면: 앱이 창 크기를 그림에 맞춘다) */
  shrink?: boolean;
  className?: string;
}

export function KeyboardMap({
  keymap,
  n,
  layer: view = "live",
  lit = [],
  turn,
  label,
  pressed = null,
  wrong = null,
  hideActions = false,
  pressable = false,
  shrink = false,
  className,
}: KeyboardMapProps) {
  const rows = keyboardCells(keymap, n);
  const glow = litCodes(lit);
  const look = useKeyLook(n);
  const vk = useVirtualKeys();
  const press = pressable ? vk : null;
  const held = useHeldShift();
  // `live`: 지금 누른(또는 화면에서 켠) Shift·Alt의 층
  const shiftOn = held || vk.mods.shift;
  const layer: Exclude<LayerView, "live"> =
    view !== "live"
      ? view
      : vk.mods.alt
        ? shiftOn
          ? "altShift"
          : "alt"
        : shiftOn
          ? "shift"
          : "plain";

  const state = (code: string) =>
    wrong === code
      ? "wrong"
      : glow.has(code)
        ? "lit"
        : pressed === code
          ? "pressed"
          : null;

  const box = useRef<HTMLDivElement>(null);
  useShowKey(box, lit[0]?.code, turn);

  const grid = (
    <div className={cn("@container", !shrink && "min-w-[720px] print:min-w-0")}>
      <div
        // `--text-min`은 바탕 글자, `--key-min`은 칸 안 작은 글(키 글자·화살표 동작)의 하한. 종이는 굴릴 수 없어 그림을 종이
        // 폭에 맞춰 줄이므로 글자도 함께 줄인다
        className={cn(
          "relative grid",
          shrink
            ? "[--key-min:0px] [--text-min:6px]"
            : "[--key-min:8px] [--text-min:9px] print:[--key-min:0px] print:[--text-min:6px]",
        )}
        style={{
          gap: `${KEY_GRID.gap}cqw`,
          gridTemplateColumns: `repeat(${KEY_GRID.tracks}, minmax(0, 1fr))`,
          // 네 층을 모두 적는 칸(「표기」·사용자 배치)이 있는 줄은 글이 잘리지 않게 그만큼 높인다. Cubie 미니 화면은 앱이 그리는
          // 표와 칸 높이가 같아야 해서 그대로 둔다
          gridAutoRows: shrink
            ? "calc(100cqw / 15.6)"
            : "minmax(calc(100cqw / 15.6), auto)",
          fontSize: "clamp(var(--text-min), 1.15cqw, 12px)",
        }}
      >
        {rows.map((row) =>
          row.map((cell, i) =>
            cell.code === ARROWS ? (
              <Arrows
                key={cell.code}
                keymap={keymap}
                n={n}
                state={state}
                hideActions={hideActions}
                press={press}
              />
            ) : (
              <Key
                key={cell.code}
                cell={cell}
                first={i === 0}
                layer={layer}
                state={state(cell.code)}
                hideActions={hideActions}
                look={look}
                press={press}
                fitWords={!shrink}
              />
            ),
          ),
        )}
        {/* 손가락 자리: 이 그림을 쓰는 곳(단축키 표·키 익히기·조작 훈련)은 키를 익히는 화면이라 늘 보인다. 맞추는
            화면의 키 그림(`KeyGuide`)은 설정 「손가락 자리를 모든 화면에서도 보이기」를 켜야 보인다(2026-11-05) */}
        <KeyOverlay />
      </div>
    </div>
  );
  return (
    <div
      ref={box}
      className={cn(
        "select-none",
        // 빛나는 칸의 테두리와 손가락 막대가 굴림 상자에 잘리지 않게 둘레를 4px 넓힌다
        shrink ? "w-full" : "-m-1 overflow-x-auto p-1 print:overflow-visible",
        className,
      )}
      {...(label && { role: "region", "aria-label": label, tabIndex: 0 })}
      data-keyboard-map
      data-layer={layer}
    >
      {grid}
    </div>
  );
}

/**
 * 좁은 화면에서 칠 키가 굴림 상자 밖에 있으면 가운데로 옮긴다. 문제가 넘어가거나 상자 폭이 바뀌어도 다시 본다. 부드럽게
 * 굴리면 도는 동안 다음 키의 자리를 잘못 재서 놓치므로 바로 옮긴다
 */
function useShowKey(
  box: RefObject<HTMLDivElement | null>,
  code: string | undefined,
  turn: unknown,
) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn`은 같은 키가 이어지는 다음 문제에서 다시 돌리려고 둔다
  useEffect(() => {
    const el = box.current;
    const key = code && el?.querySelector(`[data-key="${code}"]`);
    if (!el || !key) return;
    const show = () => {
      const b = el.getBoundingClientRect();
      const k = key.getBoundingClientRect();
      if (k.left >= b.left && k.right <= b.right) return;
      el.scrollLeft += k.left + k.width / 2 - (b.left + b.width / 2);
    };
    show();
    let width = el.clientWidth;
    const resized = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      show();
    });
    resized.observe(el);
    return () => resized.disconnect();
  }, [box, code, turn]);
}

type KeyState = "lit" | "pressed" | "wrong" | null;

const STATE_CLASS: Record<Exclude<KeyState, null>, string> = {
  lit: "bg-amber-300/40 ring-2 ring-amber-300 print:bg-amber-100",
  pressed: "bg-sky-400/30",
  wrong: "bg-red-500/40 ring-2 ring-red-400",
};

function Key({
  cell,
  first,
  layer,
  hideActions,
  look,
  press,
  fitWords,
  state: given,
}: {
  cell: KeyCell;
  /** 줄의 첫 키(새 줄에서 시작) */
  first: boolean;
  layer: Exclude<LayerView, "live">;
  state: KeyState;
  hideActions: boolean;
  look: (action: string | undefined) => KeyLook | null;
  press: VirtualKeys | null;
  /** 낱말이 칸보다 길면 글자를 줄인다 */
  fitWords: boolean;
}) {
  const w = Math.round(cell.width * 4);
  const span = {
    gridColumn: first ? `1 / span ${w}` : `span ${w}`,
    paddingInline: `${KEY_GRID.padX}cqw`,
  };
  if (cell.code === "Gap") return <div style={span} aria-hidden />;
  const mod = /^Shift/.test(cell.code)
    ? "shift"
    : /^Alt/.test(cell.code)
      ? "alt"
      : null;
  const modOn = !!(press && mod && press.mods[mod]);
  // 켠 화면 Shift·Alt는 빛난다
  const state: KeyState = given ?? (modOn ? "lit" : null);
  const pressProps = !press
    ? {}
    : mod
      ? {
          role: "button",
          "aria-pressed": modOn,
          "data-key-mod": mod,
          onPointerDown: (e: { preventDefault: () => void }) => {
            e.preventDefault();
            press.toggle(mod);
          },
        }
      : cell.modifier
        ? {}
        : {
            role: "button",
            "aria-label": cell.cap,
            "data-key-press": "",
            ...press.keyProps(cell.code),
          };
  const l = cell.layers;
  const main = layer === "all" ? l.plain : l[layer];
  const usable = !!main?.usable;
  const paint =
    cell.modifier || hideActions
      ? null
      : look(usable ? main?.action : undefined);
  // 동작 없는 키는 아주 흐리게(키보드 모양만 남긴다)
  const idle = !cell.modifier && !usable;
  const lines: { key: string; a: KeyAction | undefined; strong?: boolean }[] =
    layer === "all"
      ? allLayerLines(l)
      : [{ key: layer, a: main, strong: true }];
  const label = !hideActions && usable ? main?.label : undefined;
  const showCap = cell.modifier || !capRepeats(cell.cap, label);
  return (
    <div
      data-key={cell.code}
      data-key-state={state ?? undefined}
      data-key-idle={idle ? "" : undefined}
      {...pressProps}
      data-key-paint={paintAttr(paint)}
      data-key-stripe={paint?.striped ? "" : undefined}
      style={state ? span : { ...span, ...paint?.cell }}
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-[0.6cqw] border pt-[0.25cqw] leading-[1.15] transition-colors print:bg-white",
        // 네 줄 칸은 아래 여백을 줄여 줄이 덜 높아지게 한다
        lines.length > 3 && fitWords ? "pb-[0.25cqw]" : "pb-[0.8cqw]",
        cell.modifier
          ? "border-white/[0.06] bg-transparent text-white/30 print:border-neutral-300 print:text-neutral-500"
          : idle
            ? "border-white/[0.05] bg-transparent print:border-neutral-200"
            : "border-white/10 bg-white/[0.04] print:border-neutral-400",
        // 면 색은 어두운 화면용이라, 배경까지 인쇄하면 검은 글자가 묻힌다. 직접 적은 바탕(`paint.cell`)을 이기게 `!`를 붙인다
        state ? STATE_CLASS[state] : "print:bg-white! print:bg-none!",
        press && (mod || !cell.modifier) && PRESS_CLASS,
      )}
    >
      {showCap && (
        <span
          data-key-cap
          className={cn(
            "text-[max(var(--key-min),0.8em)]",
            idle ? "text-white/15" : "text-white/35",
            "print:text-neutral-500",
          )}
        >
          {cell.cap}
        </span>
      )}
      {!cell.modifier && !hideActions && (
        <span className="flex min-w-0 flex-1 flex-col justify-end">
          {lines.map(({ key, a, strong }) =>
            a && (a.usable || (layer === "all" && !isKeyMode(a))) ? (
              <span
                key={key}
                data-layer-line={key}
                style={
                  fitWords && isWordy(a)
                    ? { fontSize: fitWordSize(a.label, w, strong ? 1.1 : 1) }
                    : undefined
                }
                className={cn(
                  // 낱말(되돌리기·왼손 층 +1)은 칸에서 잘리지 않게 줄을 접고, 수는 한 줄
                  isWordy(a) ? "break-keep" : "truncate",
                  strong
                    ? cn(
                        "font-semibold print:text-black",
                        // 수는 크게, 낱말(처음으로·되돌리기)은 칸에 들어가게
                        isWordy(a) ? "text-[1.1em]" : "text-[1.35em]",
                        labelTone(paint),
                      )
                    : "text-white/40 print:text-neutral-600",
                  !a.usable && "opacity-30",
                )}
              >
                {a.label}
              </span>
            ) : null,
          )}
        </span>
      )}
      {!state && <KeyMark look={paint} />}
    </div>
  );
}

function Arrows({
  keymap,
  n,
  state,
  hideActions,
  press,
}: {
  keymap: Keymap;
  n: number;
  state: (code: string) => KeyState;
  hideActions: boolean;
  press: VirtualKeys | null;
}) {
  const one = (code: string, pos: string) => {
    const a = keyLayers(keymap, n, code).plain;
    const s = state(code);
    return (
      <div
        key={code}
        data-key={code}
        data-key-state={s ?? undefined}
        {...(press
          ? {
              role: "button",
              "aria-label": capOf(code),
              "data-key-press": "",
              ...press.keyProps(code),
            }
          : {})}
        className={cn(
          "flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-[0.5cqw] border bg-white/[0.04] leading-none print:bg-white",
          borderOf(a),
          pos,
          s && STATE_CLASS[s],
          press && PRESS_CLASS,
        )}
      >
        <span className="text-white/45 print:text-neutral-500">
          {capOf(code)}
        </span>
        {a && !hideActions && (
          <span className="truncate text-[max(var(--key-min),0.85em)] text-white/80 print:text-black">
            {a.label}
          </span>
        )}
      </div>
    );
  };
  return (
    <div
      style={{ gridColumn: "span 12" }}
      className="grid grid-cols-3 grid-rows-2 gap-[0.2cqw]"
    >
      {one("ArrowUp", "col-start-2")}
      {one("ArrowLeft", "col-start-1 row-start-2")}
      {one("ArrowDown", "col-start-2 row-start-2")}
      {one("ArrowRight", "col-start-3 row-start-2")}
    </div>
  );
}

/** 색 설명 */
export function KeyLegend() {
  const items: { label: string; dot: string }[] = [
    { label: "R", dot: FACE_DOT.R },
    { label: "L", dot: FACE_DOT.L },
    { label: "U", dot: FACE_DOT.U },
    { label: "D", dot: FACE_DOT.D },
    { label: "F", dot: FACE_DOT.F },
    { label: "B", dot: FACE_DOT.B },
  ];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-white/70 text-xs print:text-neutral-700">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1">
          <span className={cn("inline-block h-2.5 w-2.5 rounded-sm", i.dot)} />
          {i.label}
        </li>
      ))}
      <li>면 색 표시는 그 면을 돌리는 키, 흐린 글과 표시는 반대 방향(')</li>
      <li>큐브 돌리기·가운데 층은 색 없음</li>
    </ul>
  );
}
