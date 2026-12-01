// 해법 지도 자리 계산(solve-map-geometry.ts): 걸음 꼬리표는 제 길 선 위에 붙고, 지점·다른 꼬리표와 겹치지 않는다.
import { describe, expect, it } from "vitest";

import {
  type CubeSize,
  MAP_METHODS,
  type MapEdge,
  type MapMethod,
  methodSize,
} from "../learn/solve-map";
import {
  BOX_W,
  type Box,
  type Geometry,
  LINE_INSET,
  labelSize,
  mapGeometry,
  NODE_H,
  type Pt,
} from "./solve-map-geometry";
import { isMapExtra, visibleEdges, visibleNodes } from "./solve-map-model";

/**
 * 지도마다 볼 해법 묶음: 기본(접은 해법 없이), 접은 해법을 하나씩 더 펼친 것(「다른 해법」에서 그 해법만 고름),
 * 모두 펼친 것(「다른 해법」 펼침). 지도 자리는 보이는 해법으로만 정해진다
 */
function mapsOf(n: CubeSize): { name: string; methods: MapMethod[] }[] {
  const all = MAP_METHODS.filter((m) => methodSize(m) === n);
  const base = all.filter((m) => !isMapExtra(m));
  const extras = all.filter(isMapExtra);
  return [
    { name: `${n}×${n} 기본`, methods: base },
    ...extras.map((x) => ({
      name: `${n}×${n} 기본 + ${x.id}`,
      methods: [...base, x],
    })),
    ...(extras.length ? [{ name: `${n}×${n} 모두`, methods: all }] : []),
  ];
}

/** 꼬리표 크기: 기록이 없을 때와, 모든 길에 공식 연습·혼자 맞추기 기록 줄이 붙어 가장 클 때 */
const SIZES = {
  "기록 없음": (methods: MapMethod[]) => (e: MapEdge) =>
    labelSize(e, { methods, train: {}, solo: new Map() }),
  "기록 있음": (methods: MapMethod[]) => (e: MapEdge) => {
    const solo = new Map(
      methods.map((m) => [m.id, new Map(m.edges.map((id) => [id, {}]))]),
    ) as Parameters<typeof labelSize>[1]["solo"];
    const s = labelSize(e, { methods, train: {}, solo });
    return { w: s.w, h: s.h + (e.formulas?.length ? 14 : 0) };
  },
};

const CASES = ([2, 3, 4, 5] as const).flatMap((n) =>
  mapsOf(n).flatMap((map) =>
    Object.entries(SIZES).map(([rec, size]) => ({
      name: `${map.name} · ${rec}`,
      methods: map.methods,
      size: size(map.methods),
    })),
  ),
);

/** 꺾은선 마디(가로·세로) 하나가 상자 안으로 들어와 지나는가: 상자를 가장자리에서 `inset`만큼 줄여 마디와 겹치는지 */
function crosses(a: Pt, b: Pt, box: Box, inset: number): boolean {
  const l = box.x - box.w / 2 + inset;
  const r = box.x + box.w / 2 - inset;
  const t = box.y - box.h / 2 + inset;
  const btm = box.y + box.h / 2 - inset;
  return (
    Math.max(a.x, b.x) >= l - 0.5 &&
    Math.min(a.x, b.x) <= r + 0.5 &&
    Math.max(a.y, b.y) >= t - 0.5 &&
    Math.min(a.y, b.y) <= btm + 0.5
  );
}

function labelBoxes(
  g: Geometry,
  size: (e: MapEdge) => { w: number; h: number },
) {
  return g.geo.map((x) => ({ e: x.e, ps: x.ps, ...x.label, ...size(x.e) }));
}

const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.w / 2, b.x + b.w / 2) -
    Math.max(a.x - a.w / 2, b.x - b.w / 2) >
    1 &&
  Math.min(a.y + a.h / 2, b.y + b.h / 2) -
    Math.max(a.y - a.h / 2, b.y - b.h / 2) >
    1;

describe("해법 지도 꼬리표 자리", () => {
  it("볼 지도 묶음에 3×3 「다른 해법」의 신광사·공식 하나로 맞추기가 함께 든다", () => {
    const ids = CASES.filter((c) => c.name.startsWith("3×3 모두")).map((c) =>
      c.methods.map((m) => m.id),
    )[0];
    expect(ids).toEqual(
      expect.arrayContaining(["beginner-twist-first", "one-alg"]),
    );
  });

  it.each(CASES)(
    "$name: 모든 꼬리표 상자 안으로 제 길 선이 지난다(가장자리에서 LINE_INSET 넘게 안쪽)",
    ({ methods, size }) => {
      const g = mapGeometry(visibleNodes(methods), visibleEdges(methods), size);
      const off = labelBoxes(g, size)
        .filter(
          (b) =>
            !b.ps
              .slice(1)
              .some((p, i) => crosses(b.ps[i] as Pt, p, b, LINE_INSET)),
        )
        .map((b) => b.e.id);
      expect(off).toEqual([]);
    },
  );

  it.each(CASES)(
    "$name: 꼬리표끼리, 꼬리표와 지점 상자가 겹치지 않는다",
    ({ methods, size }) => {
      const g = mapGeometry(visibleNodes(methods), visibleEdges(methods), size);
      const labels = labelBoxes(g, size);
      const nodes = [...g.layout.pos].map(([id, p]) => ({
        id,
        x: p.x,
        y: p.y + NODE_H / 2,
        w: BOX_W,
        h: NODE_H,
      }));
      const hits: string[] = [];
      for (const [i, a] of labels.entries()) {
        for (const b of labels.slice(i + 1))
          if (overlap(a, b)) hits.push(`${a.e.id} × ${b.e.id}`);
        for (const n of nodes)
          if (overlap(a, n)) hits.push(`${a.e.id} × ${n.id}`);
      }
      expect(hits).toEqual([]);
    },
  );
});
