// @vitest-environment jsdom
/** 바둑판·오목판: 바깥 줄이 돌로 차도 좌표 글자가 가려지지 않는다 */
import {
  type Cell as BadukCell,
  pointName as badukName,
} from "@game/baduk-engine";
import {
  type Cell as OmokCell,
  pointName as omokName,
} from "@game/omok-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BadukBoard } from "@/baduk/components/BadukBoard";
import { OmokBoard } from "@/omok/components/OmokBoard";

afterEach(cleanup);

const nothing = () => {};
/** 글자 하나의 너비와 높이(글자 크기의 몇 배). 넓은 글꼴에 맞춰 넉넉히 잡는다 */
const WIDE = 0.6;
const TALL = 0.74;

const num = (el: Element, name: string) => Number(el.getAttribute(name));

const baduk = (size: number, board: BadukCell[], onPlace = nothing) => (
  <BadukBoard
    board={board}
    size={size}
    myStone={1}
    canPlay
    legal={board.map((_, i) => i)}
    lastMove={null}
    aim={null}
    onAim={nothing}
    onPlace={onPlace}
  />
);

const omok = (
  board: OmokCell[],
  coords: boolean,
  onPlace: (at: number) => void = nothing,
) => (
  <OmokBoard
    board={board}
    myStone={1}
    canPlay
    lastMove={null}
    winLine={null}
    forbidden={[]}
    aim={null}
    onAim={nothing}
    onPlace={onPlace}
    coords={coords}
  />
);

/** 그림의 보이는 범위: 왼쪽 위 끝과 한 변 */
const viewOf = () =>
  (screen.getByRole("img").getAttribute("viewBox") as string)
    .split(" ")
    .map(Number) as [number, number, number, number];

/** 돌(그림자까지)에 닿거나 판 밖으로 나간 좌표 글자 */
function hiddenLabels() {
  const svg = screen.getByRole("img");
  const [left, top, width, height] = viewOf();
  const circles = [...svg.querySelectorAll("[data-stone] circle")];
  const texts = [...svg.querySelectorAll("text")];
  expect(circles.length).toBeGreaterThan(0);
  expect(texts.length).toBeGreaterThan(0);
  return texts.flatMap((text) => {
    const font = Number(text.closest("[font-size]")?.getAttribute("font-size"));
    const label = text.textContent as string;
    const w = (label.length * WIDE * font) / 2;
    const h = (TALL * font) / 2;
    const [x, y] = [num(text, "x"), num(text, "y")];
    const cut =
      x - w < left ||
      y - h < top ||
      x + w > left + width ||
      y + h > top + height;
    const covered = circles.some((c) => {
      const dx = Math.max(Math.abs(num(c, "cx") - x) - w, 0);
      const dy = Math.max(Math.abs(num(c, "cy") - y) - h, 0);
      const r = num(c, "r") + (num(c, "stroke-width") || 0) / 2;
      return Math.hypot(dx, dy) < r;
    });
    return cut || covered ? [label] : [];
  });
}

describe("바깥 줄이 돌로 찬 판의 좌표", () => {
  it.each([9, 13, 19])("바둑 %i줄: 네 변의 줄 이름이 모두 보인다", (size) => {
    const edge = (i: number) =>
      [0, size - 1].includes(i % size) ||
      [0, size - 1].includes(Math.floor(i / size));
    render(
      baduk(
        size,
        Array.from({ length: size * size }, (_, i) => (edge(i) ? 1 : 0)),
      ),
    );
    expect(hiddenLabels()).toEqual([]);
  });

  it("오목: 위와 왼쪽의 좌표가 모두 보인다", () => {
    render(
      omok(
        Array.from({ length: 225 }, (_, i) => (i < 15 || i % 15 === 0 ? 1 : 0)),
        true,
      ),
    );
    expect(hiddenLabels()).toEqual([]);
  });

  it("오목: 좌표를 붙여도 돌이 1% 넘게 작아지지 않는다", () => {
    const empty = Array<OmokCell>(225).fill(0);
    render(omok(empty, false));
    const plain = viewOf()[2];
    cleanup();
    render(omok(empty, true));
    expect(plain / viewOf()[2]).toBeGreaterThan(0.99);
  });

  it("오목: 좌표가 있든 없든 돌이 그려지는 자리를 누르면 그 자리에 둔다", () => {
    for (const coords of [false, true])
      for (const at of [0, 14, 112, 210, 224]) {
        const stone = Array<OmokCell>(225).fill(0);
        stone[at] = 1;
        render(omok(stone, coords));
        const drawn = document.querySelectorAll("[data-stone] circle")[1];
        const [x, y] = [
          num(drawn as Element, "cx"),
          num(drawn as Element, "cy"),
        ];
        cleanup();
        const placed: string[] = [];
        render(
          omok(Array<OmokCell>(225).fill(0), coords, (p) =>
            placed.push(omokName(p)),
          ),
        );
        const svg = screen.getByRole("img");
        const [left, top, width] = viewOf();
        svg.getBoundingClientRect = () => new DOMRect(0, 0, 300, 300);
        // 한 칸의 0.45만큼 비켜 눌러도 그 자리다(여백 셈이 어긋나면 옆 자리가 된다)
        for (const off of [-0.45, 0.45]) {
          const spot = {
            clientX: ((x + off - left) / width) * 300,
            clientY: ((y + off - top) / width) * 300,
            pointerType: "mouse",
            pointerId: 1,
            button: 0,
          };
          fireEvent.pointerDown(svg, spot);
          fireEvent.pointerUp(svg, spot);
        }
        expect(placed).toEqual([omokName(at), omokName(at)]);
        cleanup();
      }
  });

  it("바둑 좌표는 그 줄의 돌과 나란하다", () => {
    const board = Array<BadukCell>(81).fill(0);
    board[0] = 1;
    render(baduk(9, board));
    const stone = document.querySelector("[data-stone]") as Element;
    expect(stone.getAttribute("data-point")).toBe(badukName(0, 9));
    const c = stone.querySelectorAll("circle")[1] as Element;
    const at = (x: string, label: string) =>
      screen
        .getAllByText(label)
        .every((t) => t.getAttribute(x) === c.getAttribute(`c${x}`));
    expect([at("x", "A"), at("y", "9")]).toEqual([true, true]);
  });
});
