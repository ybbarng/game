import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { stickersFromState } from "../bridge";
import { CubePoster } from "../components/CubePoster";
import { posterShapes } from "../components/cube-poster-art";
import { mirrorCells, mirrorPictureAxes } from "../view/mirror";
import { DEFAULT_COLORS, type Sticker } from "../view/types";
import { arrowMark } from "./arrow";
import { PICTURE_MARK, pictureMarkFor } from "./current-mark";
import { pictureUp, twistOf } from "./geometry";
import { markArtOf, type PictureMark } from "./mark";

/** 시험용 다른 무늬: 모든 스티커에 점 하나(무늬 모듈을 바꿔 끼웠을 때를 흉내) */
const dotMark: PictureMark = {
  id: "dot",
  artFor: () => ({
    key: "dot",
    paths: [{ d: "M0.4 0.4 L0.6 0.4 L0.6 0.6 L0.4 0.6 Z", fill: "#000" }],
  }),
};

const scrambled = (alg: string) =>
  applyMoves(3, solvedCube(3), parseMoves(3, alg));

function poster(
  stickers: readonly Sticker[],
  picture: PictureMark | null,
  mirror = true,
) {
  return renderToStaticMarkup(
    <CubePoster
      n={3}
      stickers={stickers}
      colors={DEFAULT_COLORS}
      width={240}
      height={240}
      mirror={mirror}
      picture={picture}
    />,
  );
}

/** 무늬 그림(`data-picture-art` 묶음)과 무늬 이름 표시를 지운 그림 */
const withoutArt = (svg: string) =>
  svg
    .replace(/<g[^>]*data-picture-art="[^"]*"[^>]*>.*?<\/g>/g, "")
    .replace(/ data-picture-mark="[^"]*"/, "");

describe("무늬의 방향(엔진 twist와 같은 뜻)", () => {
  it("맞춘 큐브의 무늬 위는 옆면이 위, 윗면이 뒤, 아랫면이 앞이다", () => {
    expect(pictureUp("+z")).toEqual([0, 1, 0]);
    expect(pictureUp("+x")).toEqual([0, 1, 0]);
    expect(pictureUp("+y")).toEqual([0, 0, -1]);
    expect(pictureUp("-y")).toEqual([0, 0, 1]);
  });

  it("U 한 번(위에서 볼 때 시계 방향) 뒤 윗면 센터 화살표는 오른쪽을 가리킨다", () => {
    const s = stickersFromState(3, scrambled("U"));
    const center = s.find(
      (x) =>
        x.normal === "+y" &&
        x.center[0] === 0 &&
        x.center[2] === 0 &&
        x.center[1] === 1,
    ) as Sticker;
    expect(center.twist).toBe(3);
    expect(pictureUp(center.normal, center.twist)).toEqual([1, 0, 0]);
  });

  it("세계 방향을 자리 기준 돌아간 횟수로 되읽는다", () => {
    for (let t = 0; t < 4; t++)
      expect(twistOf("-x", pictureUp("-x", t))).toBe(t);
  });

  it("거울 판 무늬 축은 판 위에서 서로 수직인 단위 벡터다", () => {
    for (const panel of ["-x", "-y", "-z"] as const)
      for (let t = 0; t < 4; t++) {
        const { right, up } = mirrorPictureAxes(panel, t);
        expect(Math.hypot(...right)).toBe(1);
        expect(Math.hypot(...up)).toBe(1);
        expect(Math.abs(right[0] * up[0] + right[1] * up[1])).toBe(0);
      }
  });
});

describe("화살표 무늬", () => {
  it("3×3은 센터 칸 여섯에만 화살표가 있다", () => {
    const arts = Array.from({ length: 54 }, (_, id) =>
      markArtOf(arrowMark, 3, id),
    );
    expect(arts.filter((a) => a !== null).length).toBe(6);
    expect(
      [4, 13, 22, 31, 40, 49].every((id) => arts[id]?.key === "arrow"),
    ).toBe(true);
  });

  it("그림 종류만 무늬를 쓰고 일반 종류는 쓰지 않는다", () => {
    expect(pictureMarkFor("picture")).toBe(PICTURE_MARK);
    expect(pictureMarkFor("normal")).toBeNull();
  });
});

describe("큐브 그림(SVG)에 그리기", () => {
  it("일반 큐브는 스티커가 돌아간 정도가 있어도 그림이 그대로다", () => {
    const state = scrambled("R U F' L2 D B x y' M");
    const withTwist = stickersFromState(3, state);
    expect(withTwist.some((s) => s.twist)).toBe(true);
    const plain = withTwist.map(({ twist: _, ...rest }) => rest);
    expect(poster(withTwist, null)).toBe(poster(plain, null));
    expect(poster(withTwist, null)).not.toContain("data-picture-art");
  });

  it("그림 큐브는 앞에서 보이는 센터 셋과 거울 판 센터 셋에 화살표를 얹는다", () => {
    const svg = poster(stickersFromState(3, solvedCube(3)), PICTURE_MARK);
    expect(svg.match(/data-picture-art="arrow"/g)?.length).toBe(6);
    expect(svg).toContain('data-picture-mark="arrow"');
  });

  it("가린 칸에는 무늬를 그리지 않는다", () => {
    const hidden = stickersFromState(3, solvedCube(3)).map((s) => ({
      ...s,
      color: null,
    }));
    expect(poster(hidden, PICTURE_MARK)).not.toContain("data-picture-art");
  });

  it("센터가 돌면 그 센터의 무늬 자리만 돈다", () => {
    const solved = posterShapes(
      3,
      stickersFromState(3, solvedCube(3)),
      240,
      240,
    );
    const twisted = posterShapes(
      3,
      stickersFromState(3, scrambled("R L U2 R' L' U R L U2 R' L' U")),
      240,
      240,
    );
    const changed = solved.stickers
      .map((s, i) => s.artFrame !== twisted.stickers[i]?.artFrame)
      .filter(Boolean).length;
    expect(changed).toBe(1);
  });

  it("거울 판 칸도 비추는 스티커의 돌아간 정도를 넘겨받는다", () => {
    const cells = mirrorCells(
      stickersFromState(3, scrambled("R L' F2 B2 R L' U R L' F2 B2 R L' D'")),
    );
    const down = cells.find((c) => c.panel === "-y" && c.u === 0 && c.v === 0);
    expect(down?.twist).toBe(1);
  });

  it("무늬 모듈을 바꿔 끼우면 무늬 그림만 바뀌고 나머지 그림은 같다", () => {
    const stickers = stickersFromState(3, scrambled("R U R' F2 D L'"));
    const arrow = poster(stickers, arrowMark);
    const dot = poster(stickers, dotMark);
    expect(arrow).not.toBe(dot);
    expect(withoutArt(arrow)).toBe(withoutArt(dot));
    expect(withoutArt(arrow)).toBe(poster(stickers, null));
  });
});
