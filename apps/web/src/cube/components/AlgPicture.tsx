import type { StickerMask } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

import {
  faceGrid,
  marksAtSlots,
  type StickerMarks,
  stickersFromState,
} from "../bridge";
import { ALG_SETS } from "../learn/alg-sets";
import { maskFor } from "../learn/judge";
import {
  arrowControl,
  arrowLines,
  gridOf,
  type PllArrow,
} from "../learn/pll-arrows";
import type { AlgSet, MaskName } from "../learn/types";
import { hexColor } from "../settings";
import { MARK_COLOR, type MarkTone } from "../view/types";
import { CubePoster } from "./CubePoster";

/** 위에서 본 그림을 쓰는 묶음(마지막 층·2×2) */
const TOP_SETS: ReadonlySet<AlgSet> = new Set([
  "oll",
  "pll",
  "2look-oll",
  "2look-pll",
  "ortega-oll",
  "ortega-pbl",
  "coll",
  "zbll",
  "1lll",
]);

/** 그 묶음 그림이 윗면 평면도인지 */
export function isTopSet(set: AlgSet): boolean {
  return TOP_SETS.has(set);
}

const U = 0;
const R = 1;
const F = 2;
const L = 4;
const B = 5;

/**
 * 상황 그림. 마지막 층 묶음은 위에서 본 윗면 + 둘레 옆면 윗줄, 나머지(F2L)는 비스듬히 본 큐브(위·앞·오른쪽,
 * 넣을 칸이 앞-오른쪽이라 보통 공식 그림과 같다). 펼친 그림(전개도)은 쓰지 않는다(2026-11-05 사용자).
 * 칸 차례는 엔진과 같다: 윗면은 뒤→앞 줄, 왼→오른 칸. 옆면 윗줄은 윗면에 닿은 줄이다.
 */
export function AlgPicture({
  set,
  n,
  state,
  colors,
  className,
  mask,
  mirror = false,
  marks = null,
  arrows = null,
}: {
  /** PLL 화살표(윗면 칸 번호, `learn/pll-arrows.ts`). 윗면 평면도에만 그린다 */
  arrows?: readonly PllArrow[] | null;
  /** 칸 표시(스티커 정체마다, 경우 표의 쥐는 기준 조각 고리) */
  marks?: StickerMarks | null;
  /** 비스듬한 큐브에 거울 판(배우기 경우 표, docs/47 16-37). 윗면 평면도에는 쓰지 않는다 */
  mirror?: boolean;
  set: AlgSet;
  n: number;
  state: PuzzleState;
  colors: readonly number[];
  className: string;
  /** 묶음 마스크 대신 쓸 가리기(예: 노란 십자 걸음은 엣지 블럭의 노랑만 「ll-cross」) */
  mask?: MaskName;
}) {
  // OLL 묶음은 노란 칸만 색으로(훈련 「가리기」와 같은 마스크), 나머지는 회색
  const setMask = ALG_SETS.find((s) => s.set === set)?.mask;
  if (!TOP_SETS.has(set))
    return (
      <CubePoster
        n={n}
        stickers={stickersFromState(
          n,
          state,
          mask ? maskFor(n, mask) : null,
          marks,
        )}
        colors={colors}
        width={200}
        height={200}
        shadow={false}
        mirror={mirror}
        className={className}
      />
    );
  return (
    <TopPicture
      n={n}
      state={state}
      colors={colors}
      className={className}
      mask={
        mask ? maskFor(n, mask) : setMask === "oll" ? maskFor(n, setMask) : null
      }
      marks={marks}
      arrows={arrows}
    />
  );
}

/**
 * 윗면 평면도: 위에서 본 윗면 + 둘레 옆면 윗줄(가린 칸은 회색). 공식 모음·경우 표(`AlgPicture`)와 Cubie 미니의
 * 「연습할 상황 고르기」 카드가 쓴다
 */
export function TopPicture({
  n,
  state,
  colors,
  className,
  mask,
  marks = null,
  arrows = null,
  hiddenFill = "#555",
}: {
  n: number;
  state: PuzzleState;
  colors: readonly number[];
  className: string;
  mask: StickerMask | null;
  /** 가린 칸 색 */
  hiddenFill?: string;
  marks?: StickerMarks | null;
  /** PLL 화살표(윗면 칸 번호, `learn/pll-arrows.ts`) */
  arrows?: readonly PllArrow[] | null;
}) {
  const faces = faceGrid(n, state, mask);
  const cell = 10;
  const strip = 3;
  const gap = 1.5;
  const o = strip + gap;
  const size = n * cell;
  const fill = (f: number, k: number) => {
    const c = faces[f]?.[k];
    return c === null || c === undefined
      ? hiddenFill
      : hexColor(colors[c] ?? 0);
  };
  const marked = marksAtSlots(state, marks);
  const nn = n * n;
  const rects: {
    x: number;
    y: number;
    w: number;
    h: number;
    c: string;
    mark: MarkTone | null;
  }[] = [];
  const push = (
    x: number,
    y: number,
    w: number,
    h: number,
    f: number,
    k: number,
  ) =>
    rects.push({
      x,
      y,
      w,
      h,
      c: fill(f, k),
      mark: marked?.[f * nn + k] ?? null,
    });
  for (let k = 0; k < nn; k++)
    push(o + (k % n) * cell, o + Math.floor(k / n) * cell, cell, cell, U, k);
  for (let i = 0; i < n; i++) {
    // 옆면 윗줄(row 0): 앞 F는 왼→오른, 오른 R은 앞→뒤, 뒤 B는 오른→왼, 왼 L은 뒤→앞
    push(o + i * cell, o + size + gap, cell, strip, F, i);
    push(o + size + gap, o + i * cell, strip, cell, R, n - 1 - i);
    push(o + i * cell, 0, cell, strip, B, n - 1 - i);
    push(0, o + i * cell, strip, cell, L, i);
  }
  const total = 2 * o + size;
  return (
    <svg
      viewBox={`-0.5 -0.5 ${total + 1} ${total + 1}`}
      className={className}
      role="img"
      aria-label="위에서 본 윗층"
      data-alg-picture
    >
      {rects.map((r, i) => (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: 칸 차례가 곧 자리
          key={i}
          x={r.x + 0.4}
          y={r.y + 0.4}
          width={r.w - 0.8}
          height={r.h - 0.8}
          rx={1.2}
          fill={r.c}
          stroke="#000"
          strokeWidth={0.5}
        />
      ))}
      {rects.map((r, i) =>
        r.mark ? (
          // 칸 표시(쥐는 기준 조각의 고리). 노란 칸 위에서도 보이게 검은 테 위에 표시 색을 겹친다
          <g
            // biome-ignore lint/suspicious/noArrayIndexKey: 칸 차례가 곧 자리
            key={`m${i}`}
            data-sticker-mark={r.mark}
            fill="none"
          >
            <rect
              x={r.x + 0.9}
              y={r.y + 0.9}
              width={r.w - 1.8}
              height={r.h - 1.8}
              rx={1}
              stroke="#000"
              strokeWidth={1.8}
            />
            <rect
              x={r.x + 0.9}
              y={r.y + 0.9}
              width={r.w - 1.8}
              height={r.h - 1.8}
              rx={1}
              stroke={hexColor(MARK_COLOR[r.mark])}
              strokeWidth={0.9}
            />
          </g>
        ) : null,
      )}
      {arrows && arrows.length > 0 && (
        <ArrowLayer arrows={arrows} at={(k) => cellCenter(k, n, o, cell)} />
      )}
    </svg>
  );
}

function cellCenter(k: number, n: number, o: number, cell: number) {
  return {
    x: o + (k % n) * cell + cell / 2,
    y: o + Math.floor(k / n) * cell + cell / 2,
  };
}

/** 화살 머리(끝 점 tip, 오는 방향 단위 벡터 ux·uy) */
function head(tip: { x: number; y: number }, ux: number, uy: number) {
  const len = 2.6;
  const half = 1.5;
  const bx = tip.x - ux * len;
  const by = tip.y - uy * len;
  return `${tip.x},${tip.y} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`;
}

/**
 * PLL 화살표: 칸 가운데끼리 줄. 맞바꾸는 두 칸은 양쪽 머리 한 줄. 노란 칸 위에서 보이게 흰 테 위에 검은 줄을 겹친다.
 * 머리는 svg marker 대신 다각형으로 그린다(한 쪽에 그림이 여럿이라 marker id가 겹치지 않게)
 */
function ArrowLayer({
  arrows,
  at,
}: {
  arrows: readonly PllArrow[];
  at: (k: number) => { x: number; y: number };
}) {
  const inset = 2.2;
  const unit = (x: number, y: number) => {
    const d = Math.hypot(x, y);
    return { x: x / d, y: y / d };
  };
  return (
    <g data-pll-arrows={arrows.length} pointerEvents="none">
      {arrowLines(arrows).map((l) => {
        const a = at(l.a);
        const b = at(l.b);
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        // 셋 넘게 도는 고리는 고리 바깥으로 휜다(`bend`, 진행 방향 왼쪽은 (uy, −ux)). 한 칸에서 들어오는 머리와 나가는
        // 꼬리가 다른 방향이 되고, G퍼뮤의 코너 셋·엣지 셋 줄이 가운데에서 덜 겹친다
        const ga = gridOf(l.a);
        const gb = gridOf(l.b);
        const scale = d / Math.hypot(gb.x - ga.x, gb.y - ga.y);
        const gc = arrowControl(l);
        const ctrl = {
          x: a.x + (gc.x - ga.x) * scale,
          y: a.y + (gc.y - ga.y) * scale,
        };
        const t0 = unit(ctrl.x - a.x, ctrl.y - a.y);
        const t1 = unit(b.x - ctrl.x, b.y - ctrl.y);
        const s = { x: a.x + t0.x * inset, y: a.y + t0.y * inset };
        const e = { x: b.x - t1.x * inset, y: b.y - t1.y * inset };
        // 줄은 머리 밑동까지만(끝이 뾰족하게 보이게)
        const lineEnd = { x: e.x - t1.x * 2, y: e.y - t1.y * 2 };
        const lineStart = l.both ? { x: s.x + t0.x * 2, y: s.y + t0.y * 2 } : s;
        const heads = [head(e, t1.x, t1.y)];
        if (l.both) heads.push(head(s, -t0.x, -t0.y));
        const path = `M${lineStart.x},${lineStart.y} Q${ctrl.x},${ctrl.y} ${lineEnd.x},${lineEnd.y}`;
        // 코너는 흰 테에 검은 줄, 엣지는 검은 테에 흰 줄(조각 종류가 한눈에 갈리게). 줄을 테보다 굵게 해 줄 색이 먼저 보인다
        const [halo, ink] =
          l.piece === "corner" ? ["#fff", "#111"] : ["#111", "#fff"];
        return (
          <g
            key={`${l.a}-${l.b}`}
            data-pll-arrow={`${l.a}-${l.b}`}
            data-pll-arrow-piece={l.piece}
          >
            <path
              d={path}
              fill="none"
              stroke={halo}
              strokeWidth={2.1}
              strokeLinecap="round"
            />
            {heads.map((p) => (
              <polygon
                key={p}
                points={p}
                fill={halo}
                stroke={halo}
                strokeWidth={0.9}
                strokeLinejoin="round"
              />
            ))}
            <path
              d={path}
              fill="none"
              stroke={ink}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            {heads.map((p) => (
              <polygon key={`b${p}`} points={p} fill={ink} />
            ))}
          </g>
        );
      })}
    </g>
  );
}
