"use client";

import { Fragment, useCallback, useEffect, useState } from "react";

import { type GlueItem, glueGroups } from "@/components/KeepJosa";
import {
  GLUE_MAX_CHARS,
  glueAt,
  glueParts,
  glueRanges,
  mergeRanges,
} from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";
import { type KeyChord, type Keymap, loadKeymap } from "../input";
import { useHandLayers } from "../keys/hand-layers";
import { keycapLabel, keysForMove, splitMoveText } from "../keys/move-keys";
import { useNoKeyboard } from "./PracticeCube";

/**
 * 배우기·튜토리얼의 수 표기 옆에 그 사람의 키를 키캡으로 함께 보인다(docs/47 4-4·8절, 2026-11-04).
 * 해 보기에서 치는 키와 같은 배치(설정의 「두 손」·「표기」·「사용자」)라 R을 보고 I를 머릿속에서 따로 바꾸지 않는다.
 * 키보드가 없을 기기(휴대폰)는 키캡을 숨기고 표기만 보인다.
 */

/** 수 → 그 배치의 키 차례. 키캡을 보이지 않을 때(휴대폰, 배치를 아직 못 읽음)는 null */
export type MoveKeysOf = (notation: string) => KeyChord[] | null;

export function useMoveKeys(n: number): {
  keymap: Keymap | null;
  keysOf: MoveKeysOf | null;
} {
  const [keymap, setKeymap] = useState<Keymap | null>(null);
  useEffect(() => setKeymap(loadKeymap()), []);
  const noKeyboard = useNoKeyboard();
  // 큰 큐브 「두 손」은 지금 손이 잡은 층 수에서 시작하는 키 차례(3Rw = 7 → U 뒤의 R은 8 → I)
  const layers = useHandLayers(n);
  const keysOf = useCallback(
    (notation: string) =>
      keymap ? keysForMove(keymap, n, notation, layers) : null,
    [keymap, n, layers],
  );
  return { keymap, keysOf: keymap && !noKeyboard ? keysOf : null };
}

/** 키캡 줄. `keys`가 null이면 「키 없음」(설정에서 놓을 수 있다) */
export function KeyCaps({
  keys,
  link = false,
  className,
}: {
  keys: KeyChord[] | null;
  /** 「키 없음」을 설정 링크로(버튼 안이 아닐 때만) */
  link?: boolean | undefined;
  className?: string;
}) {
  if (keys === null) {
    const cls = cn(
      "rounded border border-current/30 border-dashed px-1 font-sans text-[10px] leading-4 opacity-70",
      className,
    );
    return link ? (
      <a
        href="/cube/settings"
        data-move-keys=""
        className={cn(cls, "underline-offset-2 hover:underline")}
      >
        키 없음
      </a>
    ) : (
      <span data-move-keys="" className={cls}>
        키 없음
      </span>
    );
  }
  return (
    <span
      data-move-keys={keys.map(keycapLabel).join(" ")}
      className={cn("inline-flex items-center gap-0.5", className)}
    >
      {keys.map((k, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 같은 키가 되풀이된다(R2 = I I)
        <Fragment key={i}>
          {/* 다른 키로 이어지면 차례 화살(층 수 7 → U, 깊이 2 → R). 같은 키 두 번(I I)은 나란히 */}
          {i > 0 && keycapLabel(keys[i - 1] as KeyChord) !== keycapLabel(k) && (
            <span aria-hidden className="text-[9px] opacity-60">
              →
            </span>
          )}
          <kbd className="min-w-4 rounded border border-current/40 px-1 text-center font-sans font-semibold text-[11px] leading-4 opacity-90">
            {keycapLabel(k)}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}

/** 표기 + 키캡(`R` `I`). `keysOf`가 null이면 표기만 */
export function MoveChip({
  notation,
  keysOf,
  link,
  className,
}: {
  notation: string;
  keysOf: MoveKeysOf | null;
  link?: boolean | undefined;
  className?: string;
}) {
  return (
    <span
      data-move-chip={notation}
      className={cn("inline-flex items-center gap-1", className)}
    >
      <span className="font-mono">{notation}</span>
      {keysOf && <KeyCaps keys={keysOf(notation)} link={link} />}
    </span>
  );
}

/**
 * 레슨 본문. 글 속 수(「L을 쳐 보세요」의 L)를 칩으로 바꿔 그린다. 자료는 그대로 두고 그리는 쪽에서만 바꾼다.
 * `letters`: 스티커를 글자로 부르는 단원(블라인드)은 확실한 공식만 바꾼다(`splitMoveText`).
 */
export function MoveText({
  text,
  n,
  letters = false,
  keys = true,
}: {
  text: string;
  n: number;
  letters?: boolean;
  /** 수 옆에 내 키캡을 붙인다(시연 「보기」 상태에서는 끈다) */
  keys?: boolean;
}) {
  const { keysOf: mine } = useMoveKeys(n);
  const keysOf = keys ? mine : null;
  return <>{glueGroups(moveTextItems(text, letters, keysOf))}</>;
}

/**
 * 칩 바로 뒤에 붙은 조사를 칩과 묶을 자리(「R을」·「U′를」). 칩(`inline-flex`)은 한 덩이라 `break-keep`도 칩과 뒤 한글
 * 사이를 끊는다(Chrome으로 잼, 「[R] / 을」). 묶음은 낱말 첫머리부터 빈칸 앞까지, 보이는 글자 `GLUE_MAX_CHARS`까지
 */
export function chipJosaRanges(
  text: string,
  parts: readonly { kind: string; text: string }[],
): [number, number][] {
  const out: [number, number][] = [];
  let at = 0;
  for (const p of parts) {
    const after = at + p.text.length;
    if (p.kind !== "text" && /[가-힣]/.test(text[after] ?? "")) {
      let start = at;
      while (start > 0 && !/\s/.test(text[start - 1] ?? "")) start--;
      let end = after;
      while (end < text.length && !/\s/.test(text[end] ?? "")) end++;
      if (end - start <= GLUE_MAX_CHARS) out.push([start, end]);
    }
    at = after;
  }
  return out;
}

/**
 * 본문을 글 조각·수 칩으로 나누고, 함께 줄을 바꿔야 할 자리는 같은 묶음 번호를 단다(고정 규칙 3절, `lib/bracket-josa.ts`):
 * 닫는 괄호·낫표와 뒤 조사(「(오른쪽 면)을」·「「위험한 회전」이」), 숫자·단위와 뒤 조사(「2번은」), 가운뎃점과 앞 조각
 * (「R·」), 낱말 뒤 여는 괄호(「R(오른쪽」), 칩과 뒤 조사(「R을」·「R2를」).
 * 묶음은 글 전체로 찾아 칩이 끼어도(「(R)을」) 한 묶음이다. 글자는 그대로다.
 */
export function moveTextItems(
  text: string,
  letters: boolean,
  keysOf: MoveKeysOf | null,
): GlueItem[] {
  const parts = splitMoveText(text, { letters });
  const ranges = mergeRanges([
    ...glueRanges(text),
    ...chipJosaRanges(text, parts),
  ]);
  const items: GlueItem[] = [];
  let at = 0;
  for (const p of parts) {
    if (p.kind === "text")
      for (const g of glueParts(text, ranges, at, at + p.text.length))
        items.push({ glue: g.glue, node: g.text });
    else
      items.push({
        glue: glueAt(ranges, at),
        node: (
          <MoveChip
            notation={p.text}
            keysOf={keysOf}
            className="mx-0.5 rounded bg-white/10 px-1 align-baseline font-semibold"
          />
        ),
      });
    at += p.text.length;
  }
  return items;
}
