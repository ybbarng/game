import { describe, expect, it } from "vitest";

import { R255 } from "./fast-path-fixture";
import { type KeyStatement, proveKeys, verifyKeys } from "./proof";
import {
  combine,
  encodeIndex,
  GROUP_1024,
  GROUP_2048,
  newKey,
  newPassKey,
  type SraGroup,
} from "./sra";

declare const performance: { now(): number };
declare const console: { log(...args: unknown[]): void };

/**
 * 열쇠 n개를 한 증명으로 묶어 만들고 확인하는 시간(ms). r255가 게임이 쓰는 군이다. 원카드에서 카드를 먹은 사람은 남이
 * 증명을 만들고 자기가 확인한 만큼 판을 늦게 본다(docs/42 17-3)
 */
describe("열쇠 증명 계산 시간 (pnpm --filter @game/fair-play bench)", () => {
  it.each<[string, SraGroup]>([
    ["r255", R255],
    ["1024", GROUP_1024],
    ["2048", GROUP_2048],
  ])(
    "%s",
    async (name, g) => {
      for (const n of [1, 5, 10, 53]) {
        const u = newKey(g);
        const items = Array.from({ length: n }, (_, slot) => {
          const input = g.pow(encodeIndex(g, slot), newKey(g));
          const key = newPassKey(g);
          const output = g.pow(input, combine(g, [u, key]));
          return { slot, input, output, key };
        });
        const st: KeyStatement = {
          device: 1,
          v: g.pow(g.generator, u),
          items,
        };
        const t0 = performance.now();
        const proof = await proveKeys(g, st, u);
        const t1 = performance.now();
        expect(await verifyKeys(g, st, proof)).toBe(true);
        const t2 = performance.now();
        console.log(
          `${name} 열쇠 ${n}개: 증명 ${Math.round(t1 - t0)}ms, 확인 ${Math.round(t2 - t1)}ms`,
        );
      }
    },
    600_000,
  );
});
