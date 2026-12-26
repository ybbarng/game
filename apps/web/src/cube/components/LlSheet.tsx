"use client";

import { useEffect, useMemo, useState } from "react";

import { KeepJosa } from "@/components/KeepJosa";
import { KeepName } from "@/components/KeepName";
import { NAME_DOT } from "@/lib/bracket-josa";
import { ll1OllInfo, ll1Parse } from "../learn/algs-1lll";
import { LL_LESSONS } from "../learn/full-ll-picks";
import type { LlGroup, LlSet } from "../learn/ll-groups";
import {
  isLlOverview,
  isPllSet,
  type Ll1FormBlock,
  type LlRow,
  type LlSheetName,
  ll1ShownReady,
  llCase,
  llCaseName,
  llGroupExtra,
  llSheetBlock,
  llSheetGroups,
  llShownState,
  loadLl1Shown,
  loadZbllShown,
  zbllShownReady,
} from "../learn/ll-sheets";

/** 1LLL 묶음 일곱(docs/59 4-1 차례, ll1-cases.ts `LL1_BUNDLES`와 같다) */
const LL1_BUNDLE_KEYS = [
  "oll-dot",
  "oll-tscw",
  "oll-ccp",
  "oll-ifish",
  "oll-knight",
  "oll-l",
  "oll-bolt",
] as const;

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
  // 1LLL OLL 표는 그 묶음 고른 공식까지, 「-all」 표는 1LLL 공식만 불러온다(docs/47 16-73)
  const bundle =
    set === "1lll" && !overview
      ? ll1OllInfo(ll1Parse(groups[0]?.caseIds[0] as string).oll).bundle
      : null;
  // ZBLL·1LLL 표는 고른 공식 자료가 커서 표를 열 때 불러온다(docs/47 16-68)
  const [ready, setReady] = useState(() =>
    set === "zbll"
      ? zbllShownReady()
      : set === "1lll"
        ? ll1ShownReady(bundle)
        : true,
  );
  useEffect(() => {
    if (ready) return;
    let live = true;
    void (set === "1lll" ? loadLl1Shown(bundle) : loadZbllShown()).then(
      () => live && setReady(true),
    );
    return () => {
      live = false;
    };
  }, [ready, set, bundle]);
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
      {overview && set === "1lll" ? (
        <Ll1Overview groups={groups} colors={colors} />
      ) : set === "1lll" ? (
        groups.map((g) => <Ll1FormList key={g.key} group={g} colors={colors} />)
      ) : (
        groups.map((g) =>
          overview ? (
            <OverviewGroup key={g.key} group={g} colors={colors} />
          ) : (
            <CaseList key={g.key} group={g} colors={colors} />
          ),
        )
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
          <KeepJosa text={done.note} />
        </p>
      </div>
    </li>
  );
}

/**
 * 1LLL 「-all」 표: 3,422가지를 한 번에 그리지 않는다. OLL 강 묶음 일곱으로 나누고 OLL마다 접고 펴며, 편 OLL만 그린다
 * (docs/59 4-1, docs/47 16-73)
 */
function Ll1Overview({
  groups,
  colors,
}: {
  groups: LlGroup[];
  colors: readonly number[];
}) {
  const bundles = LL1_BUNDLE_KEYS.map((key) => ({
    key,
    title: (LL_LESSONS.find((l) => l.key === key)?.title ?? key).replace(
      /^OLL: /,
      "",
    ),
    groups: groups.filter(
      (g) => ll1OllInfo(ll1Parse(g.caseIds[0] as string).oll).bundle === key,
    ),
  }));
  return (
    <>
      {bundles.map((b) => (
        <div
          key={b.key}
          data-sheet-bundle={b.key}
          className="flex flex-col gap-1.5"
        >
          <h3 className="break-keep font-semibold">
            <KeepName text={b.title} />
          </h3>
          {b.groups.map((g) => (
            <Ll1OverviewGroup key={g.key} group={g} colors={colors} />
          ))}
        </div>
      ))}
    </>
  );
}

function Ll1OverviewGroup({
  group,
  colors,
}: {
  group: LlGroup;
  colors: readonly number[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      data-sheet-group={group.key}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-lg bg-white/5 px-2 py-1"
    >
      <summary className="cursor-pointer break-keep py-1">
        <KeepName text={group.label} /> · {group.caseIds.length}가지
      </summary>
      {open && <OverviewGroup group={group} colors={colors} bare />}
    </details>
  );
}

function OverviewGroup({
  group,
  colors,
  bare = false,
}: {
  group: LlGroup;
  colors: readonly number[];
  /** 제목 없이 그림만(접고 펴는 칸 안) */
  bare?: boolean;
}) {
  return (
    <div
      {...(bare ? {} : { "data-sheet-group": group.key })}
      className="flex flex-col gap-1.5"
    >
      {!bare && (
        <h3 className="break-keep font-semibold">
          <KeepName text={group.label} />
        </h3>
      )}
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

/**
 * 1LLL OLL 표: 72줄을 한 번에 펼치면 휴대폰에서 아주 길어, 코너 꼴(여섯)마다 접고 펴며 편 꼴의 줄만 그린다(docs/47 16-74).
 * 그 OLL 연습·다 익혔는지 확인은 표 끝 그대로다
 */
/**
 * 묶음 머리 글(쥐는 법·기준 스티커처럼 모든 줄에 같은 것, docs/47 16-82). 줄 글에서 뺐으니 표를 내려 한 줄만 보는 사람도
 * 함께 보도록 머리 칸을 화면 위에 붙여 둔다(sticky)
 */
function HeadNote({ text }: { text: string }) {
  if (text === "") return null;
  // 접는 칸 제목(summary) 안에도 들어가 문단 대신 block span
  return (
    <span
      data-sheet-head
      className="block break-keep text-white/80 text-xs wrap-anywhere"
    >
      <KeepJosa text={text} />
    </span>
  );
}

/** 표를 내려도 화면 위에 붙어 있는 머리 칸(배경은 강 화면 아래 쪽 넘기는 줄과 같다) */
const STICKY_HEAD =
  "sticky top-0 z-10 -mx-2 bg-neutral-900/95 px-2 py-1 backdrop-blur";

function Ll1FormList({
  group,
  colors,
}: {
  group: LlGroup;
  colors: readonly number[];
}) {
  const block = useMemo(() => llSheetBlock(group), [group]);
  return (
    <div data-sheet-group={group.key} className="flex flex-col gap-1.5">
      <h3 className="break-keep font-semibold">
        <KeepName text={group.label} />
      </h3>
      <HeadNote text={block.head} />
      {(block.forms ?? []).map((f) => (
        <Ll1Form key={f.name} form={f} group={group} colors={colors} />
      ))}
    </div>
  );
}

function Ll1Form({
  form,
  group,
  colors,
}: {
  form: Ll1FormBlock;
  group: LlGroup;
  colors: readonly number[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      data-sheet-form={form.name}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-lg bg-white/5 px-2 py-1"
    >
      {/* 편 칸은 꼴 이름과 꼴 머리(코너 블럭 스티커 글)를 위에 붙여 둔다 */}
      <summary
        className={`cursor-pointer break-keep py-1 ${open ? `${STICKY_HEAD} rounded-t-lg` : ""}`}
      >
        {form.name}
        {NAME_DOT}
        {form.rows.length}가지
        {open && <HeadNote text={form.head} />}
      </summary>
      {open && (
        <div className="pb-1">
          <CaseRows group={group} rows={form.rows} colors={colors} />
        </div>
      )}
    </details>
  );
}

function CaseList({
  group,
  colors,
}: {
  group: LlGroup;
  colors: readonly number[];
}) {
  const block = useMemo(() => llSheetBlock(group), [group]);
  return (
    <div data-sheet-group={group.key} className="flex flex-col gap-2">
      <div
        className={`flex flex-col gap-1 ${block.head === "" ? "" : STICKY_HEAD}`}
      >
        <h3 className="break-keep font-semibold">
          <KeepName text={group.label} />
        </h3>
        <HeadNote text={block.head} />
      </div>
      <CaseRows group={group} rows={block.rows} colors={colors} />
    </div>
  );
}

function CaseRows({
  group,
  rows,
  colors,
}: {
  group: LlGroup;
  rows: LlRow[];
  colors: readonly number[];
}) {
  const { mask, done } = llGroupExtra(group.key);
  return (
    <ol className="grid gap-2 lg:grid-cols-2">
      {rows.map(({ id, look, grip }) => {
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
              {look !== "" && (
                <p className="break-keep text-white/75 text-xs wrap-anywhere">
                  <KeepJosa text={look} />
                </p>
              )}
              {grip !== "" && (
                <p className="break-keep text-white/75 text-xs wrap-anywhere">
                  <KeepJosa text={grip} />
                </p>
              )}
              <a
                href={trainHref({ set: group.set, cases: [id] })}
                data-sheet-train={id}
                className="mt-auto inline-flex items-center self-start rounded-lg bg-sky-500 px-3 py-1 font-semibold text-black text-xs hover:bg-sky-400 max-sm:min-h-11"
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
        className="inline-flex items-center rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/15 max-sm:min-h-11"
      >
        {n.toLocaleString("ko-KR")}개 모두 연습
      </a>
      <a
        href={trainHref({ ...base, check: true })}
        data-sheet-check
        className="inline-flex items-center rounded-lg bg-emerald-400 px-3 py-1.5 font-semibold text-black hover:bg-emerald-300 max-sm:min-h-11"
      >
        다 익혔는지 확인
      </a>
    </div>
  );
}
