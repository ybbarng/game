"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { KeepName } from "@/components/KeepName";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { cn } from "@/lib/cn";

import { stickersFromState } from "../bridge";
import { TopPicture } from "../components/AlgPicture";
import { CubePoster } from "../components/CubePoster";
import { maskFor } from "../learn/judge";
import { pictureIsTop, pictureState } from "../practice/drill";
import { cubieStageById } from "../practice/size-stages";
import { type AnyStage, type DrillCase, stageSize } from "../practice/types";
import type { CubeSettings } from "../settings";
import {
  MIXED_TITLE,
  menuStagesFor,
  PICKER_TITLE,
  RANDOM_PLACE_TITLE,
} from "./practice";

/**
 * 「연습할 상황 고르기」(docs/47 16-61): Cubie 미니 창 안을 덮는 겹창. 왼쪽에 해법 → 단계, 오른쪽에 그 단계 상황 카드
 * (상황 그림 + 상황 이름, 맨 앞은 「모든 상황 섞어서」). 카드를 누르거나 화살표로 옮겨 Enter를 치면 그 상황 연습을 시작하고
 * 닫는다. Esc는 닫기. 창이 좁으면(컨테이너 15rem 아래) 단계 목록 대신 고르기 상자를 위에 두고 카드 열 수를 줄인다.
 * 앱(Cubie 맥 앱)의 같은 창은 `apps/cubie/Sources/Cubie/PracticePickerWindow.swift`
 */
export function PracticePicker({
  n,
  practice,
  settings,
  randomPlace,
  onRandomPlace,
  onPick,
  onClose,
}: {
  n: number;
  /** 지금 하는 연습(단계 id, 상황 id — 섞어서면 빈 글). 안 하면 null */
  practice: { stage: string; case: string } | null;
  settings: CubeSettings;
  /** 「시작 위치를 무작위로」(기본 꺼짐) */
  randomPlace: boolean;
  onRandomPlace: (on: boolean) => void;
  onPick: (stageId: string, caseId: string) => void;
  onClose: () => void;
}) {
  const stages = menuStagesFor(n);
  const groups = [...new Set(stages.map((s) => s.group))];
  const startStage =
    practice && stages.some((s) => s.id === practice.stage)
      ? practice.stage
      : (stages[0]?.id ?? "");
  const [stageId, setStageId] = useState(startStage);
  const stage = cubieStageById(stageId);
  const cases = stage?.cases ?? [];
  // 카드 차례: 0 = 「모든 상황 섞어서」, i + 1 = 상황 i
  const pickedIndex =
    practice?.stage === stageId
      ? practice.case === ""
        ? 0
        : cases.findIndex((c) => c.id === practice.case) + 1
      : -1;
  const [focus, setFocus] = useState(Math.max(0, pickedIndex));
  const gridRef = useRef<HTMLUListElement>(null);

  // 열 때·단계를 바꿀 때 카드에 키 입력을 준다. 열 때는 지금 고른 카드가 보이게 굴리고, 단계를 바꿀 때는 굴리지 않는다
  // (좁은 창에서 고르기 상자가 위로 밀려 사라지지 않게)
  const opened = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만
  useEffect(() => {
    const i = Math.max(0, pickedIndex);
    setFocus(i);
    // 맨 앞 카드면 굴리지 않는다(작은 창에서 머리·고르기 상자가 보이게)
    cardAt(gridRef.current, i)?.focus({
      preventScroll: opened.current || i === 0,
    });
    opened.current = true;
  }, [stageId]);

  const move = (to: number) => {
    const i = Math.min(Math.max(0, to), cases.length);
    setFocus(i);
    cardAt(gridRef.current, i)?.focus();
  };
  const onGridKey = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Enter·Space는 여기서 고르고 키를 멈춘다(창 키 감시에 닿으면 Enter가 섞기 키로도 쓰인다)
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat)
        onPick(stageId, focus === 0 ? "" : (cases[focus - 1]?.id ?? ""));
      return;
    }
    const cols = columns(gridRef.current);
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -cols,
      ArrowDown: cols,
    };
    const d = step[e.key];
    if (d === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    move(focus + d);
  };

  return (
    <section
      data-mini-picker
      aria-label={PICKER_TITLE}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      // 크기를 재는 틀(cqh로 첫 화면 높이를 카드 그림에 쓴다). 바탕은 불투명(뒤 큐브가 비치지 않게)
      style={{ containerType: "size" }}
      className="@container absolute inset-0 z-30 bg-neutral-950 text-xs"
    >
      {/* 좁은 창은 머리·고르기 상자·카드가 한꺼번에 세로로 굴러가고, 넓은 창은 머리를 두고 두 칸이 따로 굴러간다 */}
      <div className="flex h-full flex-col overflow-y-auto @min-[15rem]:overflow-hidden">
        {/* 좁은 창: 제목은 작은 글자 한 줄(넘치면 …), 넓은 창: 낱말 단위로 줄 바꿈 */}
        <header className="flex shrink-0 items-center gap-1 px-1.5 pt-0.5 @min-[15rem]:items-start @min-[15rem]:px-2 @min-[15rem]:pt-1.5 @min-[15rem]:pb-1">
          <h1 className="min-w-0 flex-1 truncate font-bold text-[10px] leading-4 @min-[15rem]:overflow-visible @min-[15rem]:whitespace-normal @min-[15rem]:break-keep @min-[15rem]:text-sm @min-[15rem]:leading-5 @min-[15rem]:wrap-anywhere">
            {PICKER_TITLE}
          </h1>
          <button
            type="button"
            aria-label="닫기"
            data-mini-picker-close
            onClick={onClose}
            className="h-4 w-4 shrink-0 rounded-md text-white/50 leading-4 hover:bg-white/10 hover:text-white @min-[15rem]:h-6 @min-[15rem]:w-6 @min-[15rem]:leading-6"
          >
            ×
          </button>
        </header>
        <div className="flex flex-col @min-[15rem]:min-h-0 @min-[15rem]:flex-1 @min-[15rem]:flex-row">
          {/* 좁은 창: 단계 고르기 상자 */}
          <select
            aria-label="단계"
            data-mini-picker-select
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className="mx-1 mb-0.5 h-4.5 shrink-0 rounded border border-white/15 bg-neutral-900 px-0.5 text-[10px] @min-[15rem]:hidden"
          >
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {stages
                  .filter((s) => s.group === g)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {/* 넓은 창: 해법 → 단계 목록 */}
          <nav
            data-mini-picker-stages
            className="hidden w-32 shrink-0 flex-col overflow-y-auto border-white/10 border-r px-1 pb-2 @min-[15rem]:flex"
          >
            {groups.map((g) => (
              <div key={g} className="flex flex-col">
                <h2 className="break-keep px-1.5 pt-1.5 pb-0.5 text-white/50 wrap-anywhere">
                  <KeepName text={g} />
                </h2>
                {stages
                  .filter((s) => s.group === g)
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      data-mini-picker-stage={s.id}
                      aria-current={s.id === stageId ? "true" : undefined}
                      onClick={() => setStageId(s.id)}
                      className={cn(
                        "break-keep rounded px-1.5 py-0.5 text-left wrap-anywhere",
                        s.id === stageId
                          ? "bg-white/15 text-white"
                          : "text-white/80 hover:bg-white/10",
                      )}
                    >
                      <KeepName text={s.title} />
                    </button>
                  ))}
              </div>
            ))}
          </nav>
          {stage && (
            <ul
              ref={gridRef}
              data-mini-picker-grid={stageId}
              aria-label={stage.title}
              onKeyDown={onGridKey}
              className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] content-start gap-1 p-1 @min-[15rem]:overflow-y-auto"
            >
              <PickCard
                index={0}
                caseId=""
                name={MIXED_TITLE}
                picked={pickedIndex === 0}
                focused={focus === 0}
                onPick={() => onPick(stageId, "")}
                onFocus={() => setFocus(0)}
              >
                <MixedPicture stage={stage} settings={settings} />
              </PickCard>
              {cases.map((c, i) => (
                <PickCard
                  key={c.id}
                  index={i + 1}
                  caseId={c.id}
                  name={c.name}
                  picked={pickedIndex === i + 1}
                  focused={focus === i + 1}
                  onPick={() => onPick(stageId, c.id)}
                  onFocus={() => setFocus(i + 1)}
                >
                  <CasePicture stage={stage} c={c} settings={settings} />
                </PickCard>
              ))}
            </ul>
          )}
        </div>
        {/* 시작 위치 무작위(docs/47 16-84): 좁은 창은 카드 뒤에(첫 카드 그림이 처음 화면에 다 보이게), 넓은 창은 아래 띠 */}
        <footer className="flex shrink-0 border-white/10 border-t px-1 py-1 @min-[15rem]:px-2">
          <ToggleSwitch
            on={randomPlace}
            onChange={(on, byPointer) => {
              onRandomPlace(on);
              // 마우스로 누르면 스위치가 초점을 놓아 Esc·화살표·Enter가 이 창에 닿지 않는다. 그때만 카드에 키 입력을
              // 돌려준다(스위치가 초점을 놓는 일은 스위치에 초점이 있을 때만 일해, 먼저 카드로 옮겨 두면 그대로 남는다).
              // 키보드(Tab → Space)로 누르면 초점은 스위치에 남아 다시 누를 수 있다
              if (byPointer)
                cardAt(gridRef.current, focus)?.focus({ preventScroll: true });
            }}
            data-mini-picker-random
            className="self-start px-1 py-0.5 text-[10px] @min-[15rem]:text-xs"
          >
            <span className="break-keep wrap-anywhere">
              {RANDOM_PLACE_TITLE}
            </span>
          </ToggleSwitch>
        </footer>
      </div>
    </section>
  );
}

function PickCard({
  index,
  caseId,
  name,
  picked,
  focused,
  onPick,
  onFocus,
  children,
}: {
  index: number;
  caseId: string;
  name: string;
  picked: boolean;
  focused: boolean;
  onPick: () => void;
  onFocus: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        data-mini-picker-card={caseId}
        data-index={index}
        aria-current={picked ? "true" : undefined}
        tabIndex={focused ? 0 : -1}
        onClick={onPick}
        onFocus={onFocus}
        className={cn(
          "flex h-full w-full flex-col items-center gap-0.5 rounded-lg p-1 outline-none",
          picked ? "bg-sky-500/25 ring-1 ring-sky-400" : "bg-white/5",
          "hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-amber-300",
        )}
      >
        {/* 좁은 창은 그림 한 변을 창 높이에서 머리·고르기 상자 몫(3rem)을 뺀 만큼까지: 열자마자 첫 카드 그림이 다 보인다 */}
        <span className="flex aspect-square w-full max-w-[calc(100cqh-3rem)] items-center justify-center @min-[15rem]:max-w-none">
          {children}
        </span>
        <span className="w-full break-keep text-center leading-tight wrap-anywhere">
          <KeepName text={name} />
        </span>
      </button>
    </li>
  );
}

/** 상황 그림의 가린 칸 색: 입체 그림의 회색 가림(`CubePoster` hidden "gray", 앱 `PracticePicker.hiddenColor`)과 같은 회색 */
const PICTURE_HIDDEN = "#6b6b6b";

/** 상황 그림: 위 층만 보는 단계는 윗면 평면도, 나머지는 비스듬한 입체 그림(전개도는 쓰지 않는다) */
function CasePicture({
  stage,
  c,
  settings,
}: {
  stage: AnyStage;
  c: DrillCase;
  settings: CubeSettings;
}) {
  const n = stageSize(stage);
  const top = useMemo(() => pictureIsTop(stage), [stage]);
  const state = useMemo(() => pictureState(stage, c), [stage, c]);
  const mask = maskFor(n, stage.mask);
  if (top)
    return (
      <span data-mini-picker-picture="top" className="block h-full w-full">
        <TopPicture
          n={n}
          state={state}
          colors={settings.colors}
          mask={mask}
          hiddenFill={PICTURE_HIDDEN}
          className="h-full w-full"
        />
      </span>
    );
  return (
    <span data-mini-picker-picture="cube" className="block h-full w-full">
      <CubePoster
        n={n}
        stickers={stickersFromState(n, state, mask)}
        colors={settings.colors}
        // 가린 칸은 설정과 상관없이 회색(몸통 검정과 갈려 큐브 모양이 읽힌다, docs/47 16-61)
        hidden="gray"
        width={200}
        height={200}
        shadow={false}
        className="h-full w-full"
      />
    </span>
  );
}

/** 「모든 상황 섞어서」 그림: 그 단계 앞 상황 넷을 작게 모아 둔다 */
function MixedPicture({
  stage,
  settings,
}: {
  stage: AnyStage;
  settings: CubeSettings;
}) {
  return (
    <span className="grid h-full w-full grid-cols-2 gap-0.5">
      {stage.cases.slice(0, 4).map((c) => (
        <span key={c.id} className="min-h-0 min-w-0">
          <CasePicture stage={stage} c={c} settings={settings} />
        </span>
      ))}
    </span>
  );
}

const cardAt = (grid: HTMLElement | null, i: number) =>
  grid?.querySelector<HTMLButtonElement>(`[data-index="${i}"]`) ?? null;

/** 격자의 열 수(첫 줄에 놓인 카드 수) */
function columns(grid: HTMLElement | null): number {
  const items = grid ? [...grid.children] : [];
  const first = (items[0] as HTMLElement | undefined)?.offsetTop;
  return Math.max(
    1,
    items.filter((el) => (el as HTMLElement).offsetTop === first).length,
  );
}
