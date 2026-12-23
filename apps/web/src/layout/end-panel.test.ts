// @vitest-environment node
import { describe, expect, it } from "vitest";

import { computeLayout } from "./compute-layout";
import {
  endPanelBox,
  endPanelPlace,
  HEARTS_END,
  LOW_PANEL,
  mightyEndFull,
  onecardEnd,
} from "./end-panel";

/** 하트 판 끝. 손패 열세 장이 남은 채 그만뒀거나(`left`), 다 낸 뒤 */
const hearts = (width: number, height: number, left: boolean) => {
  const layout = computeLayout({
    width,
    height,
    playerCount: 4,
    handCount: 13,
  });
  return endPanelPlace(layout, {
    top: layout.center.y,
    stageHeight: height,
    handEmpty: !left,
    need: HEARTS_END,
  });
};

/** 원카드 판 끝. 손패가 남은 채 졌거나(`left`), 다 낸 뒤 */
const onecard = (
  width: number,
  height: number,
  players: number,
  left: boolean,
  handCount = 7,
) => {
  const layout = computeLayout({
    width,
    height,
    playerCount: players,
    handCount,
  });
  return endPanelPlace(layout, {
    top: layout.hud.y + layout.hud.h + layout.gutter,
    stageHeight: height,
    handEmpty: !left,
    need: onecardEnd(players),
  });
};

describe("하트 판 끝 패널", () => {
  it.each([
    // 눕힌 휴대폰: 손패 위로는 촘촘한 점수표도 다 들지 않는다
    [667, 375, true],
    [740, 360, true],
    [844, 390, true],
    [932, 430, true],
    // 낮은 PC 창과 태블릿: 손패 위에 다 든다
    [1024, 600, false],
    [1366, 650, false],
    [1280, 720, false],
    // 세로 휴대폰
    [320, 568, false],
    [390, 844, false],
  ])("%i×%i: 남은 손패를 덮는가 %s", (width, height, onHand) => {
    expect(hearts(width, height, true).onHand).toBe(onHand);
  });

  it.each([
    [1024, 600],
    [1366, 650],
    [932, 430],
  ])(
    "%i×%i: 손패를 다 냈으면 아래 끝까지 써서 보통 모양으로 보인다",
    (width, height) => {
      const { onHand, height: h } = hearts(width, height, false);
      expect(onHand).toBe(true);
      expect(h).toBeGreaterThan(LOW_PANEL);
    },
  );
});

describe("원카드 판 끝 패널", () => {
  it.each([
    [667, 375, 2, true],
    [740, 360, 2, true],
    [844, 390, 2, true],
    [932, 430, 2, false],
    [932, 430, 3, true],
    [932, 430, 5, true],
    [1024, 600, 5, false],
    [1280, 600, 5, false],
    [390, 844, 5, false],
  ])("%i×%i %i명: 남은 손패를 덮는가 %s", (width, height, players, onHand) => {
    expect(onecard(width, height, players, true).onHand).toBe(onHand);
  });

  it.each([7, 14, 20])(
    "가장 작은 세로 휴대폰에서 다섯 명이 %i장을 남기고 끝나도 손패 위에 순위표가 다 든다",
    (hand) => {
      const box = onecard(320, 568, 5, true, hand);
      expect(box.onHand).toBe(false);
      expect(box.height).toBeGreaterThanOrEqual(onecardEnd(5).low);
    },
  );

  it("보통 모양이 다 들지 않으면 손패 위에 촘촘한 모양으로 놓는다", () => {
    // 1024×600의 손패 위 자리는 339px. 보통 모양이 세 명은 들고 다섯 명은 들지 않는다
    expect(onecard(1024, 600, 3, true).height).toBeGreaterThan(LOW_PANEL);
    expect(onecard(1024, 600, 5, true).height).toBeLessThan(LOW_PANEL);
  });
});

describe("endPanelBox", () => {
  it.each([
    // [인원, 돈이 0이 된 사람, 자리 높이, 보통 모양인가]
    [5, false, 364, true],
    [5, false, 363, false],
    [5, true, 395, false],
    [7, false, 440, true],
    [7, false, 343, false],
    // 보통 모양이 들어도 이 높이부터는 CSS가 촘촘한 모양으로 그린다
    [2, false, 300, false],
    [2, false, 301, true],
  ])(
    "마이티 %i명, 파산 %s, 자리 %ipx: 보통 모양 %s",
    (players, bankrupt, space, normal) => {
      const box = endPanelBox(10, 10 + space, mightyEndFull(players, bankrupt));
      expect(box.height > LOW_PANEL).toBe(normal);
      // 어느 모양이든 자리 아래 끝에 붙는다
      expect(box.top + box.height).toBe(10 + space);
    },
  );

  it("촘촘한 모양의 높이는 CSS 경계보다 낮아 배율에 따라 반올림돼도 넘지 않는다", () => {
    expect(endPanelBox(0, 339, 368).height).toBeLessThanOrEqual(LOW_PANEL - 2);
  });

  it("원카드 다섯 명의 촘촘한 모양까지 그 높이에 든다", () => {
    expect(onecardEnd(5).low).toBeLessThanOrEqual(
      endPanelBox(0, 339, 368).height,
    );
  });
});
