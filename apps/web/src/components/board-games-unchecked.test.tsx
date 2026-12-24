// @vitest-environment jsdom
/** 온라인 판 게임 일곱이 게임 끝 알림 띠를 제 화면에 그린다. 무엇을 보일지는 `BoardOnlineAlerts` 한 곳이 정한다 */
import { STANDARD_RULES as BADUK } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY } from "@game/galaxy-engine";
import { STANDARD_RULES as JANGGI } from "@game/janggi-engine";
import { STANDARD_RULES as OMOK } from "@game/omok-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";
import { cleanup, render } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { BadukGame } from "@/baduk/components/BadukGame";
import { badukKit } from "@/baduk/kit";
import { useBaduk } from "@/baduk/store";
import { BaseballGame } from "@/baseball/components/BaseballGame";
import { baseballKit } from "@/baseball/kit";
import { useBaseball } from "@/baseball/store";
import { ChessGame } from "@/chess/components/ChessGame";
import { chessKit } from "@/chess/kit";
import { useChess } from "@/chess/store";
import { GalaxyGame } from "@/galaxy/components/GalaxyGame";
import { galaxyKit } from "@/galaxy/kit";
import { useGalaxy } from "@/galaxy/store";
import type { GameKit } from "@/game/kit";
import { JanggiGame } from "@/janggi/components/JanggiGame";
import { janggiKit } from "@/janggi/kit";
import { useJanggi } from "@/janggi/store";
import { useFairBar } from "@/net/fair-bar";
import { OmokGame } from "@/omok/components/OmokGame";
import { omokKit } from "@/omok/kit";
import { useOmok } from "@/omok/store";
import { YutGame } from "@/yut/components/YutGame";
import { yutKit } from "@/yut/kit";
import { useYut } from "@/yut/store";

/** 친구와 온라인으로 하는 새 판을 연다 */
function online<Rules, State, View, Action, Event>(
  kit: GameKit<Rules, State, View, Action, Event>,
  rules: Rules,
  store: { setState: unknown },
) {
  const { state } = kit.createMatch(rules, 1);
  (store as { setState(state: unknown): void }).setState({
    view: kit.viewOf(state, 0),
    host: { seat: 0 },
    local: null,
  });
}

type Screen = ComponentType<{ onExit: () => void }>;
const GAMES: [string, Screen, () => void][] = [
  ["오목", OmokGame, () => online(omokKit, OMOK, useOmok)],
  ["바둑", BadukGame, () => online(badukKit, BADUK, useBaduk)],
  ["체스", ChessGame, () => online(chessKit, CHESS, useChess)],
  ["장기", JanggiGame, () => online(janggiKit, JANGGI, useJanggi)],
  ["숫자야구", BaseballGame, () => online(baseballKit, BASEBALL, useBaseball)],
  ["윷놀이", YutGame, () => online(yutKit, YUT, useYut)],
  ["은하", GalaxyGame, () => online(galaxyKit, GALAXY, useGalaxy)],
];

const UNCHECKED = "지호님 연결이 끊겨 1판을 확인하지 못했어요.";

// jsdom에는 굴리기(채팅·기보 목록)와 화면 조건(동작 줄이기)이 없다
beforeAll(() => {
  Element.prototype.scrollTo = () => {};
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  useFairBar.getState().reset();
});

describe.each(GAMES)("%s 온라인", (_name, Game, open) => {
  it("끝까지 확인하지 못한 게임이면 까닭을 적은 띠를 보인다", () => {
    open();
    useFairBar.setState({ unchecked: UNCHECKED });
    render(<Game onExit={() => {}} />);
    expect(document.querySelector("[data-unchecked-banner]")?.textContent).toBe(
      UNCHECKED,
    );
  });
});
