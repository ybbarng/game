// @vitest-environment jsdom
import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { buildEmblemScene, cellLayout } from "./scene";

// jsdom에는 2D 그리기가 없다. 장면은 그리기 판이 없으면 그라데이션 그림을 비워 둔다(조각 수와 상관없음)
HTMLCanvasElement.prototype.getContext = () => null;

const meshes = (g: THREE.Object3D) =>
  g.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh[];

describe("엠블럼 장면의 큐브 조각 수(docs/52 5-26 메뉴 막대 아이콘)", () => {
  it("옵션을 주지 않으면 제품 그대로: 금속은 조각 27개와 틈을 메우는 속 하나, 보석은 조각 27개", () => {
    const gold = buildEmblemScene(THREE, "gold", {
      backdrop: false,
      pageColor: "#0b0d12",
    });
    expect(meshes(gold.core)).toHaveLength(28);
    const positions = meshes(gold.core)
      .slice(0, 27)
      .map((m) => m.position.toArray().join(","));
    expect(new Set(positions).size).toBe(27);
    const diamond = buildEmblemScene(THREE, "diamond", {
      backdrop: false,
      pageColor: "#0b0d12",
    });
    expect(meshes(diamond.core)).toHaveLength(27);
    gold.dispose();
    diamond.dispose();
  });

  it("cubeCells 1이면 3×3 큐브 바깥 크기의 한 덩이 하나만 둔다(방향은 같은 등각)", () => {
    for (const tier of ["gold", "diamond"] as const) {
      const base = buildEmblemScene(THREE, tier, {
        backdrop: false,
        pageColor: "#0b0d12",
      });
      const one = buildEmblemScene(THREE, tier, {
        backdrop: false,
        pageColor: "#0b0d12",
        cubeCells: 1,
      });
      const [block] = meshes(one.core);
      expect(meshes(one.core)).toHaveLength(1);
      if (!block) throw new Error("한 덩이가 없다");
      expect(block.position.toArray()).toEqual([0, 0, 0]);
      expect(one.core.rotation.toArray()).toEqual(base.core.rotation.toArray());
      // 한 덩이 한 변 = 조각 27개를 모은 3×3 큐브 바깥 한 변
      const edge = (g: THREE.Object3D) =>
        new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).x;
      const whole = new THREE.Group();
      for (const m of meshes(base.core).slice(0, 27)) whole.add(m.clone());
      const lone = new THREE.Group().add(block.clone());
      expect(edge(lone)).toBeCloseTo(edge(whole), 2);
      base.dispose();
      one.dispose();
    }
  });
});

describe("크기별 큐브(docs/47 16-63)", () => {
  const opt = { backdrop: false, pageColor: "#0b0d12" } as const;
  const pieces = (s: ReturnType<typeof buildEmblemScene>, n: number) =>
    meshes(s.core).slice(0, n ** 3);
  const span = (ms: THREE.Mesh[]) => {
    const g = new THREE.Group();
    for (const m of ms) g.add(m.clone());
    return new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).x;
  };
  /** 한 줄에서 이웃한 두 조각 사이 틈(조각 상자 사이 거리) */
  const gapOf = (ms: THREE.Mesh[]) => {
    const [a, b] = [...ms]
      .filter((m) => m.position.y === ms[0]?.position.y)
      .filter((m) => m.position.z === ms[0]?.position.z)
      .sort((p, q) => p.position.x - q.position.x);
    if (!a || !b) throw new Error("이웃 조각이 없다");
    // 큐브 묶음의 등각 돌림을 빼고 조각 자기 자리로 잰다(떼어 낸 사본)
    const ba = new THREE.Box3().setFromObject(a.clone());
    const bb = new THREE.Box3().setFromObject(b.clone());
    return bb.min.x - ba.max.x;
  };

  it("cubeCells 3을 주면 주지 않은 것과 조각 자리·크기·모양이 같다(제품 그림 그대로)", () => {
    for (const tier of ["gold", "grandmaster"] as const) {
      const base = buildEmblemScene(THREE, tier, opt);
      const three = buildEmblemScene(THREE, tier, { ...opt, cubeCells: 3 });
      const sig = (s: typeof base) =>
        meshes(s.core).map(
          (m) =>
            `${m.position.toArray()}|${m.scale.toArray()}|${m.geometry.getAttribute("position").count}`,
        );
      expect(sig(three)).toEqual(sig(base));
      base.dispose();
      three.dispose();
    }
  });

  it("2×2~7×7 보석은 조각 n³개를 3×3과 같은 바깥 크기 안에 둔다(비쳐 보여 속 조각까지)", () => {
    const base = buildEmblemScene(THREE, "diamond", opt);
    const outer = span(pieces(base, 3));
    for (const n of [2, 4, 5, 6, 7] as const) {
      const diamond = buildEmblemScene(THREE, "diamond", {
        ...opt,
        cubeCells: n,
      });
      expect(meshes(diamond.core)).toHaveLength(n ** 3);
      expect(span(pieces(diamond, n))).toBeCloseTo(outer, 3);
      diamond.dispose();
    }
    base.dispose();
  });

  it("2×2~7×7 금속은 겉 조각만 두고(속은 속 상자에 가린다) 틈을 메우는 속 하나를 더한다", () => {
    const base = buildEmblemScene(THREE, "gold", opt);
    const outer = span(pieces(base, 3));
    for (const n of [2, 4, 5, 6, 7] as const) {
      const gold = buildEmblemScene(THREE, "gold", { ...opt, cubeCells: n });
      const shell = n ** 3 - Math.max(0, n - 2) ** 3;
      expect(meshes(gold.core)).toHaveLength(shell + 1);
      expect(span(meshes(gold.core).slice(0, shell))).toBeCloseTo(outer, 3);
      gold.dispose();
    }
    base.dispose();
  });

  it("틈은 3×3을 통째로 줄인 만큼 가늘어진다(7×7 틈 = 0.08 × 2.92 / 6.92)", () => {
    const base = buildEmblemScene(THREE, "diamond", opt);
    expect(gapOf(pieces(base, 3))).toBeCloseTo(0.08, 3);
    const seven = buildEmblemScene(THREE, "diamond", { ...opt, cubeCells: 7 });
    expect(gapOf(pieces(seven, 7))).toBeCloseTo((0.08 * 2.92) / 6.92, 3);
    base.dispose();
    seven.dispose();
  });

  it("조각 놓기 값: 3이면 간격 1·배율 1, 그 밖은 바깥 한 변 2.92를 n − 1 + 0.92로 나눈 값", () => {
    expect(cellLayout(3)).toEqual({ pitch: 1, scale: 1 });
    for (const n of [2, 4, 5, 6, 7]) {
      const s = cellLayout(n);
      expect(s.scale).toBeCloseTo(2.92 / (n - 1 + 0.92), 6);
      expect(s.pitch).toBe(s.scale);
    }
  });
});
