// 해법 지도(SolveMapViews)의 자리 계산: 지점 자리, 걸음마다 꺾은선, 걸음 꼬리표 자리. 화면 없이 시험할 수 있게 따로 둔다.
import type { TrainBook } from "../learn/progress";
import {
  type MapEdge,
  type MapMethod,
  type MapNodeId,
  nodeById,
} from "../learn/solve-map";
import { type EdgeSolo, edgeTrain } from "../learn/solve-map-me";

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

export interface Layout {
  width: number;
  height: number;
  pos: Map<MapNodeId, { x: number; y: number }>;
  nodeH: number;
  /** 칸 사이 빈 길 폭 */
  G: number;
  /** 칸마다 왼쪽 끝과 폭(빈 칸은 폭 0) */
  colLeft: number[];
  colW: number[];
  /** 지점이 있는 줄 번호(오름차순)와 그 줄 지점 상자의 위 끝 */
  rows: number[];
  rowTop: Map<number, number>;
}

/** 지점 상자 폭 */
export const BOX_W = 100;
/** 지점 상자 높이 */
export const NODE_H = 92;
/** 줄 높이(줄 번호 1 차이): 상자 아래 빈 줄은 RH − NODE_H */
const RH = 158;
const PAD = 24;
// 칸 사이 빈 길(거터): 칸을 넘는 선과 꼬리표는 여기로만 지난다
const G = 56;

/**
 * 지점 자리: 줄 번호 차이 × 줄 높이에, 줄 사이(`extra[i]`는 i번째 줄과 그다음 줄 사이)마다 더 벌린 만큼을 더한다.
 * `left`는 왼쪽 여백에 더할 폭(꼬리표가 왼쪽 끝을 넘을 때)
 */
function baseLayout(
  nodes: Set<MapNodeId>,
  extra: number[],
  left: number,
): Layout {
  const rows = [...new Set([...nodes].map((id) => nodeById(id).row))].sort(
    (p, q) => p - q,
  );
  const min = rows[0] ?? 0;
  // 지도는 「다 섞임」에서 시작한다
  const TOP = PAD + 16;
  const rowTop = new Map<number, number>();
  let add = 0;
  for (const [i, r] of rows.entries()) {
    rowTop.set(r, TOP + (r - min) * RH + add);
    add += extra[i] ?? 0;
  }
  // 칸 폭: 지점이 있는 칸은 상자 폭
  const maxCol = Math.max(...[...nodes].map((id) => nodeById(id).col));
  const colW = Array.from({ length: maxCol + 1 }, (_, c) =>
    [...nodes].some((id) => nodeById(id).col === c) ? BOX_W : 0,
  );
  const colLeft: number[] = [];
  let x = PAD + left + G / 2;
  for (const w of colW) {
    colLeft.push(x);
    x += w ? w + G : 0;
  }
  const pos = new Map<MapNodeId, { x: number; y: number }>();
  for (const id of nodes) {
    const n = nodeById(id);
    pos.set(id, {
      x: (colLeft[n.col] as number) + BOX_W / 2,
      y: rowTop.get(n.row) as number,
    });
  }
  const last = rowTop.get(rows[rows.length - 1] ?? 0) ?? TOP;
  return {
    width: x - G / 2 + PAD,
    height: last + NODE_H + 30 + PAD,
    pos,
    nodeH: NODE_H,
    G,
    colLeft,
    colW,
    rows,
    rowTop,
  };
}

/** 지도 한 벌의 자리: 지점 자리, 걸음마다 꺾은선과 꼬리표 자리 */
export interface Geometry {
  layout: Layout;
  geo: { e: MapEdge; ps: Pt[]; label: Pt }[];
}

/**
 * 지점과 꼬리표 자리를 함께 정한다(2026-11-26, 모든 걸음 꼬리표가 단계 이름·공식 수·평균 수를 늘 보이며 커짐).
 * 꼬리표 자리를 고른 뒤에도 지점 상자나 다른 꼬리표와 겹치는 꼬리표가 남으면, 그 꼬리표가 놓인 줄 사이를 조금
 * 넓혀 다시 고른다(겹침이 없어질 때까지, 상한 있음). 꼬리표 크기는 고른 해법과 상관없이 어림해(`labelSize`) 해법을
 * 고르거나 끌 때 지점이 움직이지 않는다
 */
export function mapGeometry(
  nodes: Set<MapNodeId>,
  edges: MapEdge[],
  size: (e: MapEdge) => { w: number; h: number },
): Geometry {
  const sizes = edges.map(size);
  const extra: number[] = [];
  let left = 0;
  const STEP = 12;
  let out: Geometry | null = null;
  for (let round = 0; round < 60; round++) {
    const layout = baseLayout(nodes, extra, left);
    const { pos } = layout;
    const geo0 = edges.flatMap((e) => {
      const a = pos.get(e.from);
      const b = pos.get(e.to);
      if (!a || !b) return [];
      const dx = parallelOffset(e, edges) * 0.4;
      const ps = routeEdge(
        e,
        layout,
        { x: a.x, y: a.y + NODE_H },
        { x: b.x, y: b.y },
        dx,
      );
      return [{ e, ps, label: halfway(ps) }];
    });
    const boxes = geo0.map((g) => ({
      ...g.label,
      ...(sizes[edges.indexOf(g.e)] as { w: number; h: number }),
      ps: g.ps,
    }));
    const nodeBoxes = [...pos.values()].map((p) => ({
      x: p.x,
      y: p.y + NODE_H / 2,
      w: BOX_W,
      h: NODE_H,
    }));
    const placed = placeLabels(
      boxes,
      nodeBoxes.map((b) => ({ ...b, w: b.w + 8, h: b.h + 8 })),
    );
    const geo = geo0.map((g, i) => ({ ...g, label: placed[i] as Pt }));
    out = { layout, geo };
    // 남은 겹침: 지점 상자와, 다른 꼬리표와(2px 여유)
    const hit = (a: Box, b: Box, m: number) =>
      Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m &&
      Math.abs(a.y - b.y) < (a.h + b.h) / 2 + m;
    const at = boxes.map((b, i) => ({ ...b, ...(placed[i] as Pt) }));
    const bad = at.filter(
      (a, i) =>
        nodeBoxes.some((n) => hit(a, n, 0)) ||
        at.some((b, j) => j !== i && hit(a, b, 2)),
    );
    const minLeft = Math.min(...at.map((b) => b.x - b.w / 2));
    if (!bad.length && minLeft >= 4) {
      // 꼬리표가 오른쪽·아래 끝을 넘으면 지도를 그만큼 키운다
      const right = Math.max(...at.map((b) => b.x + b.w / 2));
      const bottom = Math.max(...at.map((b) => b.y + b.h / 2));
      layout.width = Math.max(layout.width, right + PAD / 2);
      layout.height = Math.max(layout.height, bottom + PAD / 2);
      return out;
    }
    if (minLeft < 4) left += Math.ceil(4 - minLeft);
    // 겹친 꼬리표가 놓인 줄 사이를 넓힌다(지점 줄 가운데보다 아래면 그 줄 아래, 위면 그 줄 위)
    const widen = new Set<number>();
    for (const b of bad) {
      let i = 0;
      for (const [k, r] of layout.rows.entries())
        if ((layout.rowTop.get(r) as number) + NODE_H / 2 <= b.y) i = k;
        else break;
      const top = layout.rowTop.get(layout.rows[0] as number) as number;
      if (b.y < top + NODE_H / 2) i = 0;
      if (i < layout.rows.length - 1) widen.add(i);
      else if (i > 0) widen.add(i - 1);
    }
    for (const i of widen) extra[i] = (extra[i] ?? 0) + STEP;
  }
  return out as Geometry;
}

/**
 * 길의 경로(꺾은선): 같은 칸 바로 아래면 곧게, 아니면 줄 사이 빈 길과 칸 사이 빈 길로만 지나 지점 그림·이름 위를
 * 가로지르지 않는다. `a`·`b`는 나가는 점·들어오는 점(상자 아래·위 가운데). 마디는 모두 가로·세로로만 잇는다
 */
function routeEdge(e: MapEdge, layout: Layout, a: Pt, b: Pt, dx: number): Pt[] {
  const na = nodeById(e.from);
  const nb = nodeById(e.to);
  const { G, nodeH, colLeft, colW, pos, rows, rowTop } = layout;
  // 나가는 지점 아래 빈 줄과 들어오는 지점 위 빈 줄(줄 사이를 넓혔으면 넓힌 만큼)
  const next = rows[rows.indexOf(na.row) + 1];
  const prev = rows[rows.indexOf(nb.row) - 1];
  const gapA =
    next === undefined
      ? RH - nodeH
      : (rowTop.get(next) as number) - (rowTop.get(na.row) as number) - nodeH;
  const gapB =
    prev === undefined
      ? RH - nodeH
      : (rowTop.get(nb.row) as number) - (rowTop.get(prev) as number) - nodeH;
  // 같은 칸에서 사이에 다른 지점이 있는가(있으면 곧게 가면 그 위를 지난다)
  const between = [...pos.keys()].some((id) => {
    const n = nodeById(id);
    return n.col === na.col && n.row > na.row && n.row < nb.row;
  });
  // 곧게 이어지는 길도 같은 두 지점을 잇는 길이 여럿이면 옆으로 비켜 나란히 그린다(신광사와 「공식 하나로 맞추기」처럼
  // 같은 지점을 지나는 노선이 서로 덮지 않게, docs/56 3-1)
  if (na.col === nb.col && !between)
    return [
      { x: a.x + dx, y: a.y },
      { x: b.x + dx, y: b.y },
    ];
  const ya = a.y + Math.min(gapA / 2, (b.y - a.y) / 2);
  const yb = b.y - Math.min(gapB / 2, (b.y - a.y) / 2);
  const oneRow = nb.row - na.row <= 1;
  if (oneRow && na.col !== nb.col)
    return [
      a,
      { x: a.x, y: ya },
      { x: b.x + dx, y: ya },
      { x: b.x + dx, y: b.y },
      b,
    ];
  // 여러 줄: 칸 사이 빈 길을 따라 내려간다(오른쪽으로 가면 b 칸 왼쪽, 왼쪽·같은 칸이면 b 칸 오른쪽 빈 길)
  const left = colLeft[nb.col] as number;
  const gx =
    nb.col > na.col
      ? left - G / 2 + dx
      : left + (colW[nb.col] as number) + G / 2 + dx;
  return [
    a,
    { x: a.x, y: ya },
    { x: gx, y: ya },
    { x: gx, y: yb },
    { x: b.x, y: yb },
    b,
  ];
}

/** 꺾은선에서 길이 절반 지점(꼬리표 처음 자리) */
function halfway(ps: Pt[]): Pt {
  const lens = ps.slice(1).map((p, i) => {
    const q = ps[i] as Pt;
    return Math.hypot(p.x - q.x, p.y - q.y);
  });
  let left = lens.reduce((s, l) => s + l, 0) / 2;
  for (const [i, l] of lens.entries()) {
    const p = ps[i] as Pt;
    const q = ps[i + 1] as Pt;
    if (left <= l && l > 0)
      return {
        x: p.x + ((q.x - p.x) * left) / l,
        y: p.y + ((q.y - p.y) * left) / l,
      };
    left -= l;
  }
  return ps[0] as Pt;
}

/** 글 폭 어림(10px 글씨: 한글 10px, 그 밖 6px) */
const textW = (s: string) =>
  [...s].reduce((w, c) => w + (/[가-힣]/.test(c) ? 10 : 6), 0);

/** 꼬리표에 들 기록(공식 연습·혼자 맞추기)과 보이는 해법 */
export interface LabelRecords {
  methods: readonly MapMethod[];
  train: TrainBook;
  /** 해법 id → 길마다 내 혼자 맞추기 구간 */
  solo: Map<string, Map<string, EdgeSolo>>;
}

/**
 * 꼬리표 크기 어림(가운데 기준 상자의 폭·높이). 고른 해법과 상관없이 가장 큰 모습으로 어림한다: 공식 글은
 * 「공식 00개」(「배운 공식」보다 넓다), 수는 두 자리, 혼자 맞추기 줄은 이 길을 지나는 어느 해법에 기록이 있으면 둔다.
 * 그래서 해법을 고르거나 꺼도 지도 자리가 그대로다
 */
export function labelSize(e: MapEdge, ctx: LabelRecords) {
  const f = e.formulas?.length ? "공식 00개" : "";
  const lines = [
    // 앞의 「✓ 」는 여유 폭(어림이 작으면 밀어도 겹친다)
    `✓ ${f} · 00수${e.lessons.length ? "" : " · 강 없음"}`,
    // 단계 이름은 고르지 않은 길에도 늘 있다
    e.title,
  ];
  if (edgeTrain(e, ctx.train)) lines.push("익숙 00/00 · 0.0초");
  if (
    ctx.methods.some(
      (m) => m.edges.includes(e.id) && ctx.solo.get(m.id)?.has(e.id),
    )
  )
    lines.push("내 00.0초");
  // 어림이 실제보다 작으면 밀어도 겹친다(겹침 화면 시험이 본다). 넉넉히
  return {
    w: Math.max(...lines.map(textW)) + 24,
    h: lines.length * 14 + 10,
  };
}

/**
 * 꼬리표가 제 길에 붙어 있다고 보는 깊이: 꼬리표 상자 가장자리에서 이만큼 넘게 안쪽으로 제 길 선이 지나야 한다
 * (2026-12-01, 겹침을 피하던 꼬리표가 다른 해법의 가로 길 위로 밀려나 제 선에서 떨어져 보였다)
 */
export const LINE_INSET = 8;

/**
 * 꼬리표 가운데 `p`가 놓일 수 있는 자리 가운데 가장 가까운 곳: 상자(가장자리에서 `LINE_INSET` 안쪽)가 제 꺾은선의
 * 어느 마디에 닿는 자리. 마디는 가로·세로라 마디 하나마다 그 자리는 마디를 상자 반 폭·반 높이만큼 넓힌 사각형이다
 */
export function nearestOnLine(l: Box & { ps: Pt[] }, p: Pt): Pt {
  const hw = Math.max(0, l.w / 2 - LINE_INSET);
  const hh = Math.max(0, l.h / 2 - LINE_INSET);
  let best = p;
  let bestD = Number.POSITIVE_INFINITY;
  for (let i = 1; i < l.ps.length; i++) {
    const a = l.ps[i - 1] as Pt;
    const b = l.ps[i] as Pt;
    const q = {
      x: Math.min(
        Math.max(p.x, Math.min(a.x, b.x) - hw),
        Math.max(a.x, b.x) + hw,
      ),
      y: Math.min(
        Math.max(p.y, Math.min(a.y, b.y) - hh),
        Math.max(a.y, b.y) + hh,
      ),
    };
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/**
 * 꼬리표 자리 고르기: 지점 상자와 다른 꼬리표에 겹치면 덜 겹친 쪽(가로·세로)으로 밀고, 민 뒤에는 제 길에 붙은 자리
 * (`nearestOnLine`) 안으로 되돌린다. 그래서 꼬리표는 제 길을 따라 미끄러지며 비킨다. 지점 상자는 움직이지 않는다.
 * 비킬 곳이 없어 남은 겹침은 `mapGeometry`가 줄 사이를 넓혀 푼다
 */
export function placeLabels(items: (Box & { ps: Pt[] })[], fixed: Box[]): Pt[] {
  const ps = items.map((b) => ({ ...b }));
  const stick = (a: (typeof ps)[number]) => {
    const q = nearestOnLine(a, a);
    a.x = q.x;
    a.y = q.y;
  };
  // 같은 자리에서 시작한 둘은 같은 쪽으로 함께 밀려 영영 겹치니, 자리가 같으면 순서(tie)로 방향을 가른다
  const dir = (p: number, q: number, tie: number) =>
    p > q ? 1 : p < q ? -1 : tie;
  const push = (a: Box, b: Box, share: number, tie: number) => {
    const ox = (a.w + b.w) / 2 + 8 - Math.abs(a.x - b.x);
    const oy = (a.h + b.h) / 2 + 6 - Math.abs(a.y - b.y);
    if (ox <= 0 || oy <= 0) return;
    if (ox < oy) a.x += dir(a.x, b.x, tie) * ox * share;
    else a.y += dir(a.y, b.y, tie) * oy * share;
  };
  for (let round = 0; round < 80; round++) {
    for (const [i, a] of ps.entries()) {
      for (const f of fixed) push(a, f, 1, 1);
      for (const [j, b] of ps.entries())
        if (i !== j) push(a, b, 0.5, i < j ? -1 : 1);
      stick(a);
    }
  }
  // 마무리: 위아래 지점 상자 사이 좁은 틈에 몰려 아직 겹친 꼬리표끼리는 뒤의 것을 옆으로 뗀다(위아래로는 상자에
  // 막혀 갈라지지 않는다, 2026-11-26 확대한 지도에서 1px 겹침이 드러남). 떼어도 제 길에 붙은 자리 안에서만
  for (let round = 0; round < 8; round++)
    for (const [i, a] of ps.entries())
      for (const b of ps.slice(i + 1)) {
        const ox = (a.w + b.w) / 2 + 8 - Math.abs(a.x - b.x);
        const oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        if (ox > 0 && oy > 0) {
          b.x += dir(b.x, a.x, 1) * ox;
          stick(b);
        }
      }
  return ps.map(({ x, y }) => ({ x, y }));
}

/** 같은 두 지점을 잇는 길이 여럿이면 옆으로 벌린다 */
function parallelOffset(e: MapEdge, edges: MapEdge[]): number {
  const same = edges.filter((x) => x.from === e.from && x.to === e.to);
  const i = same.indexOf(e);
  return (i - (same.length - 1) / 2) * 34;
}
