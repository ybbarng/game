import { type Clock, realClock } from "@game/fair-play/clock";
import { useEffect, useRef, useState } from "react";

import type { RuleList } from "./rule-list";

/** 바뀐 줄을 밝혀 두는 시간 */
export const CHANGE_SHOWN_MS = 3_000;

/** 앞 목록에서 바뀐 것 */
export interface RuleChange {
  /** 규칙 이름 줄을 밝힌다. 이름이 바뀌었거나, 목록에서 사라진 줄이 있다(사라진 줄은 밝힐 자리가 없다) */
  title: boolean;
  /** 새로 생겼거나 값이 바뀐 줄의 이름 */
  labels: ReadonlySet<string>;
  /** 화면 낭독기가 읽을 글 */
  spoken: string;
}

/** 두 규칙 목록을 견준다. 같으면 null */
export function ruleChange(before: RuleList, now: RuleList): RuleChange | null {
  const old = new Map(before.diffs.map((d) => [d.label, d.value]));
  const changed = now.diffs.filter((d) => old.get(d.label) !== d.value);
  const kept = new Set(now.diffs.map((d) => d.label));
  const gone = before.diffs.filter((d) => !kept.has(d.label));
  const renamed = before.title !== now.title;
  if (!renamed && changed.length === 0 && gone.length === 0) return null;
  return {
    title: renamed || gone.length > 0,
    labels: new Set(changed.map((d) => d.label)),
    spoken: [
      "방장이 규칙을 바꿨어요.",
      ...(renamed ? [`${now.title}.`] : []),
      ...changed.map((d) => `${d.label}: ${d.value}.`),
      ...(gone.length > 0
        ? [`기본으로 되돌린 규칙: ${gone.map((d) => d.label).join(", ")}.`]
        : []),
    ].join(" "),
  };
}

/** 방 종류(암호화방이면 true)를 견준다. 같으면 null */
export const fairChange = (
  before: boolean,
  now: boolean,
): { spoken: string } | null =>
  before === now
    ? null
    : {
        spoken: now
          ? "방장이 암호화방으로 바꿨어요."
          : "방장이 일반방으로 바꿨어요. 방장 기기에 모든 패가 있어요.",
      };

/**
 * 대기실에서 보고 있는 값이 바뀌면 바뀐 것을 돌려준다. `shown`은 `CHANGE_SHOWN_MS` 뒤에 꺼지고,
 * 읽을 글은 낭독기가 도중에 끊지 않게 다음에 바뀔 때까지 둔다. 처음 받은 값은 바뀐 것이 아니다
 */
export function useLobbyChange<T, Change extends { spoken: string }>(
  value: T,
  /** 앞 값과 견주는 함수. 그릴 때마다 새로 만들지 않는다 */
  compare: (before: T, now: T) => Change | null,
  clock: Clock = realClock,
): { shown: Change | null; spoken: string } {
  const before = useRef(value);
  const [change, setChange] = useState<Change | null>(null);
  const [shown, setShown] = useState(false);
  // 대기실 소식(누가 들어옴 등)마다 값을 새로 만들므로 매번 내용으로 견준다
  useEffect(() => {
    const next = compare(before.current, value);
    before.current = value;
    if (next) setChange(next);
  }, [value, compare]);
  useEffect(() => {
    if (!change) return;
    setShown(true);
    return clock.after(CHANGE_SHOWN_MS, () => setShown(false));
  }, [change, clock]);
  return { shown: shown ? change : null, spoken: change?.spoken ?? "" };
}
