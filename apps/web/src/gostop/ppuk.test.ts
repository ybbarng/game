// @vitest-environment node
import type { GostopView } from "@game/gostop-engine";
import { describe, expect, it } from "vitest";

import { hwatuLayout } from "@/hwatu/table-layout";

import { ppukText } from "./ppuk";

const name = (seat: number) => ["나", "하늘빛", "하늘빛"][seat] as string;
const stack = (month: number, owner: number | null) =>
  ({ month, owner }) as GostopView["stacks"][number];

describe("뻑 글 자리", () => {
  it.each([
    [390, 844],
    [1280, 720],
  ])("%i×%i: 넉 자 달과 석 자 이름도 더미 아래에 임자까지 적는다", (w, h) => {
    expect(ppukText([stack(4, 1)], name, hwatuLayout(w, h, 3, 7))).toEqual({
      underDeck: ["뻑: 흑싸리(하늘빛)"],
      underBoard: "",
    });
  });

  it("낮은 판은 판 아래 글에 달만 적는다", () => {
    const layout = hwatuLayout(667, 375, 2, 10);
    expect(ppukText([stack(4, 1), stack(2, 0)], name, layout)).toEqual({
      underDeck: [],
      underBoard: "뻑: 흑싸리, 매조",
    });
  });

  it("셋이면 넓은 판도 판 아래 글에 적는다", () => {
    const layout = hwatuLayout(1280, 720, 3, 7);
    expect(
      ppukText([stack(4, 1), stack(2, 0), stack(9, null)], name, layout),
    ).toEqual({ underDeck: [], underBoard: "뻑: 흑싸리, 매조, 국화" });
  });
});
