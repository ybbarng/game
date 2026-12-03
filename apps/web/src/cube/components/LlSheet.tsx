"use client";

import { useEffect, useMemo, useState } from "react";

import type { LlGroup, LlSet } from "../learn/ll-groups";
import {
  isLlOverview,
  isPllSet,
  type LlSheetName,
  llCase,
  llCaseName,
  llGroupExtra,
  llSheetGroups,
  llShownState,
  loadZbllShown,
  zbllShownReady,
} from "../learn/ll-sheets";
import { pllArrows } from "../learn/pll-arrows";
import { trainHref } from "../learn/train-target";
import type { MaskName } from "../learn/types";
import { AlgPicture } from "./AlgPicture";
import { MoveText } from "./MoveChip";

/**
 * 전체 OLL·PLL 묶음 열람 표(docs/57 3절 2). 경우마다 윗면 평면도(PLL은 조각이 가는 화살표)와 고른 공식(덩어리마다 한
 * 칸, 내 키캡)·알아보는 법·쥐는 법을 나란히 두고, 누르면 그 경우만 공식 연습으로 간다. 표 끝에 그 묶음 연습과 다
 * 익혔는지 확인. 「-all」 표는 묶음별 평면도만 훑고, 그림을 누르면 그 경우 연습.
 * 덩어리 이름은 사용자가 정하는 중이라 붙이지 않는다(수로만 보인다).
 * 「2단계 OLL·PLL」 걸음 강의 표(docs/47 16-69)도 이 화면이고, 표 끝에 그 걸음을 건너뛰는 모양 한 칸이 더 있다.
 */
export function LlSheet({
  name,
  colors,
}: {
  name: LlSheetName;
  colors: readonly number[];
}) {
  const { set, groups } = llSheetGroups(name);
  const overview = isLlOverview(name);
  // ZBLL 표는 고른 공식 자료가 커서 표를 열 때 불러온다(docs/47 16-68)
  const [ready, setReady] = useState(() => set !== "zbll" || zbllShownReady());
  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadZbllShown().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [ready]);
  if (!ready)
    return (
      <section
        data-sheet={name}
        data-sheet-loading
        className="min-h-24 rounded-xl bg-black/25 p-3"
      />
    );
  return (
    <section
      data-sheet={name}
      className="flex flex-col gap-4 rounded-xl bg-black/25 p-3 text-sm"
    >
      {groups.map((g) =>
        overview ? (
          <OverviewGroup key={g.key} group={g} colors={colors} />
        ) : (
          <CaseList key={g.key} group={g} colors={colors} />
        ),
      )}
      <Actions
        set={set}
        group={overview ? undefined : groups[0]?.key}
        n={groups.reduce((s, g) => s + g.caseIds.length, 0)}
      />
    </section>
  );
}

function Picture({
  id,
  set,
  colors,
  className,
  mask,
}: {
  id: string;
  set: LlSet;
  colors: readonly number[];
  className: string;
  mask?: MaskName | undefined;
}) {
  const c = llCase(id);
  const state = useMemo(() => llShownState(c), [c]);
  const arrows = useMemo(
    () => (isPllSet(set) ? pllArrows(state) : null),
    [set, state],
  );
  return (
    <AlgPicture
      set={set}
      n={3}
      state={state}
      colors={colors}
      arrows={arrows}
      className={className}
      {...(mask ? { mask } : {})}
    />
  );
}

/** 그 걸음을 건너뛰는 모양 한 칸(2단계 걸음 표 끝). 연습할 공식이 없어 그림과 이름만 */
function DoneCase({
  set,
  done,
  mask,
  colors,
}: {
  set: LlSet;
  done: { picture: string; name: string; note: string };
  mask: MaskName | undefined;
  colors: readonly number[];
}) {
  const state = useMemo(
    () => llShownState({ picture: done.picture, auf: "" }),
    [done.picture],
  );
  return (
    <li data-sheet-done className="flex gap-3 rounded-lg bg-white/5 p-2">
      <AlgPicture
        set={set}
        n={3}
        state={state}
        colors={colors}
        className="h-20 w-20 shrink-0 sm:h-24 sm:w-24"
        {...(mask ? { mask } : {})}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="break-keep font-semibold">{done.name}</span>
        <p className="break-keep text-white/75 text-xs wrap-anywhere">
          {done.note}
        </p>
      </div>
    </li>
  );
}

function OverviewGroup({
  group,
  colors,
}: {
  group: LlGroup;
  colors: readonly number[];
}) {
  return (
    <div data-sheet-group={group.key} className="flex flex-col gap-1.5">
      <h3 className="break-keep font-semibold">{group.label}</h3>
      <ul className="flex flex-wrap gap-2">
        {group.caseIds.map((id) => (
          <li key={id}>
            <a
              href={trainHref({ set: group.set, cases: [id] })}
              data-sheet-case={id}
              aria-label={llCaseName(group.set, id)}
              className="block rounded-lg bg-white/5 p-1 hover:bg-white/15"
            >
              <Picture
                id={id}
                set={group.set}
                colors={colors}
                className="h-16 w-16"
              />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CaseList({
  group,
  colors,
}: {
  group: LlGroup;
  colors: readonly number[];
}) {
  const { mask, done } = llGroupExtra(group.key);
  return (
    <div data-sheet-group={group.key} className="flex flex-col gap-2">
      <h3 className="break-keep font-semibold">{group.label}</h3>
      <ol className="grid gap-2 lg:grid-cols-2">
        {group.caseIds.map((id) => {
          const c = llCase(id);
          return (
            <li
              key={id}
              data-sheet-case={id}
              className="flex gap-3 rounded-lg bg-white/5 p-2"
            >
              <Picture
                id={id}
                set={group.set}
                colors={colors}
                mask={mask}
                className="h-20 w-20 shrink-0 sm:h-24 sm:w-24"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="break-keep font-semibold">
                  {llCaseName(group.set, id)}
                </span>
                <span
                  className="flex flex-wrap gap-x-1.5 gap-y-1 font-mono"
                  data-sheet-alg={c.alg}
                >
                  {c.chunks.map((ch, i) => (
                    <span
                      // biome-ignore lint/suspicious/noArrayIndexKey: 같은 덩어리가 되풀이될 수 있다
                      key={i}
                      data-sheet-chunk={ch.moves}
                      className="rounded-md border border-white/15 px-0.5 py-0.5"
                    >
                      <MoveText text={ch.moves} n={3} />
                    </span>
                  ))}
                </span>
                <p className="break-keep text-white/75 text-xs wrap-anywhere">
                  {c.look}
                </p>
                <p className="break-keep text-white/75 text-xs wrap-anywhere">
                  {c.grip}
                </p>
                <a
                  href={trainHref({ set: group.set, cases: [id] })}
                  data-sheet-train={id}
                  className="mt-auto self-start rounded-lg bg-sky-500 px-3 py-1 font-semibold text-black text-xs hover:bg-sky-400"
                >
                  연습
                </a>
              </div>
            </li>
          );
        })}
        {done && (
          <DoneCase set={group.set} done={done} mask={mask} colors={colors} />
        )}
      </ol>
    </div>
  );
}

function Actions({
  set,
  group,
  n,
}: {
  set: LlSet;
  group: string | undefined;
  n: number;
}) {
  const base = { set, ...(group ? { group } : {}) };
  return (
    <div className="flex flex-wrap gap-2" data-sheet-actions>
      <a
        href={trainHref(base)}
        data-sheet-train-all
        className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/15"
      >
        {n}개 모두 연습
      </a>
      <a
        href={trainHref({ ...base, check: true })}
        data-sheet-check
        className="rounded-lg bg-emerald-400 px-3 py-1.5 font-semibold text-black hover:bg-emerald-300"
      >
        다 익혔는지 확인
      </a>
    </div>
  );
}
