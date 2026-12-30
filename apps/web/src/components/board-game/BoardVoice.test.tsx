// @vitest-environment jsdom
/** 판 넷: 화면을 보지 않아도 겨눈 자리와 상대가 둔 수를 알 수 있다 */
import {
  type Cell as BadukCell,
  pointAt as badukPoint,
} from "@game/baduk-engine";
import {
  type Cell as ChessCell,
  type Move as ChessMove,
  squareAt,
} from "@game/chess-engine";
import {
  type Cell as JanggiCell,
  type Move as JanggiMove,
  pointAt as janggiPoint,
} from "@game/janggi-engine";
import { type Cell as OmokCell, pointAt as omokPoint } from "@game/omok-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { BadukBoard } from "@/baduk/components/BadukBoard";
import { ChessBoard } from "@/chess/components/ChessBoard";
import { JanggiBoard } from "@/janggi/components/JanggiBoard";
import { OmokBoard } from "@/omok/components/OmokBoard";

afterEach(cleanup);

const nothing = () => {};

/** 화면 읽기 도구에 알리는 글 */
const heard = (which: "moved" | "cursor") =>
  document.querySelector(`[data-live-box] [data-voice="${which}"]`)
    ?.textContent;

/** 판에 초점을 두고 누른 키 */
const keys = (...pressed: string[]) => {
  for (const key of pressed)
    fireEvent.keyDown(screen.getByRole("img"), { key });
};

/** 자리마다 놓인 것만 적은 판 */
const boardOf = <T,>(
  size: number,
  empty: T,
  placed: readonly (readonly [at: number, cell: T])[],
): T[] => {
  const board = new Array<T>(size).fill(empty);
  for (const [at, cell] of placed) board[at] = cell;
  return board;
};

function Omok({ myTurn, last = "G8" }: { myTurn: boolean; last?: string }) {
  const [aim, setAim] = useState<number | null>(null);
  return (
    <OmokBoard
      board={boardOf<OmokCell>(225, 0, [
        [omokPoint("H8"), 1],
        [omokPoint("G8"), 2],
      ])}
      myStone={1}
      canPlay={myTurn}
      lastMove={omokPoint(last)}
      winLine={null}
      forbidden={[{ at: omokPoint("H9"), reason: "3·3" }]}
      aim={aim}
      onAim={setAim}
      onPlace={nothing}
    />
  );
}

function Baduk({ myTurn, last = "D5" }: { myTurn: boolean; last?: string }) {
  const [aim, setAim] = useState<number | null>(null);
  return (
    <BadukBoard
      board={boardOf<BadukCell>(81, 0, [
        [badukPoint("E5", 9), 1],
        [badukPoint("D5", 9), 2],
      ])}
      size={9}
      myStone={1}
      canPlay={myTurn}
      legal={[badukPoint("E6", 9)]}
      lastMove={badukPoint(last, 9)}
      aim={aim}
      onAim={setAim}
      onPlace={nothing}
    />
  );
}

function Chess({
  legal,
  last = ["d7", "d5"],
}: {
  legal: readonly ChessMove[];
  last?: [from: string, to: string];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <ChessBoard
      board={boardOf<ChessCell>(64, "", [
        [squareAt("e4"), "wP"],
        [squareAt("d5"), "bP"],
      ])}
      flipped={false}
      legal={legal}
      selected={selected}
      onSelect={setSelected}
      onMove={nothing}
      lastMove={{ from: squareAt(last[0]), to: squareAt(last[1]) }}
      checkedKing={null}
      coordinates={false}
    />
  );
}

function Janggi({
  legal,
  last = ["45", "55"],
}: {
  legal: readonly JanggiMove[];
  last?: [from: string, to: string];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <JanggiBoard
      board={boardOf<JanggiCell>(90, "", [
        [janggiPoint("75"), "cP"],
        [janggiPoint("55"), "hP"],
      ])}
      flipped={false}
      legal={legal}
      selected={selected}
      onSelect={setSelected}
      onMove={nothing}
      lastMove={{ from: janggiPoint(last[0]), to: janggiPoint(last[1]) }}
      checkedKing={null}
      labels="hanja"
    />
  );
}

describe("겨눈 자리", () => {
  it("오목: 돌, 둘 수 없는 자리, 빈자리", () => {
    render(<Omok myTurn />);
    expect(heard("cursor")).toBe("");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("H8, 흑");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("H9, 둘 수 없는 자리");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("H10, 빈자리");
  });

  it("바둑: 돌, 빈자리, 둘 수 없는 자리", () => {
    render(<Baduk myTurn />);
    keys("ArrowUp");
    expect(heard("cursor")).toBe("E5, 흑");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("E6, 빈자리");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("E7, 둘 수 없는 자리");
  });

  it("체스: 고른 기물과 갈 수 있는 곳까지", () => {
    const from = squareAt("e4");
    render(
      <Chess legal={["e5", "d5"].map((to) => ({ from, to: squareAt(to) }))} />,
    );
    keys("ArrowUp");
    expect(heard("cursor")).toBe("e4, 백 폰");
    keys("Enter");
    expect(heard("cursor")).toBe("e4, 백 폰, 고름");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("e5, 빈칸, 갈 수 있는 곳");
    keys("ArrowLeft");
    expect(heard("cursor")).toBe("d5, 흑 폰, 갈 수 있는 곳");
    keys("ArrowLeft");
    expect(heard("cursor")).toBe("c5, 빈칸");
  });

  it("장기: 고른 기물과 갈 수 있는 곳까지", () => {
    render(
      <Janggi legal={[{ from: janggiPoint("75"), to: janggiPoint("65") }]} />,
    );
    keys("ArrowUp", "Enter");
    expect(heard("cursor")).toBe("75, 초 졸, 고름");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("65, 빈자리, 갈 수 있는 곳");
    keys("ArrowUp");
    expect(heard("cursor")).toBe("55, 한 병");
  });
});

describe("상대가 둔 수", () => {
  const chess = [{ from: squareAt("e4"), to: squareAt("d5") }];
  const janggi = [{ from: janggiPoint("75"), to: janggiPoint("65") }];
  /** 게임마다: 판(내 차례인지, 마지막 수를 내가 뒀는지)과 상대 수를 알리는 글 */
  const games: [
    string,
    (myTurn: boolean, iMoved: boolean) => ReactElement,
    string,
  ][] = [
    ["오목", (t, m) => <Omok myTurn={t} last={m ? "H8" : "G8"} />, "백 G8"],
    ["바둑", (t, m) => <Baduk myTurn={t} last={m ? "E5" : "D5"} />, "백 D5"],
    [
      "체스",
      (t, m) => (
        <Chess legal={t ? chess : []} last={m ? ["e2", "e4"] : ["d7", "d5"]} />
      ),
      "흑 폰 d5, d7에서",
    ],
    [
      "장기",
      (t, m) => (
        <Janggi
          legal={t ? janggi : []}
          last={m ? ["85", "75"] : ["45", "55"]}
        />
      ),
      "한 병 55, 45에서",
    ],
  ];

  it.each(games)("%s: 내 차례가 되면 알린다", (_, board, said) => {
    render(board(true, false));
    expect(heard("moved")).toBe(said);
  });

  it.each(games)(
    "%s: 판을 끝내 내 차례가 오지 않아도 알린다",
    (_, board, said) => {
      const { rerender } = render(board(true, true));
      rerender(board(false, true));
      expect(heard("moved")).toBe("");
      rerender(board(false, false));
      expect(heard("moved")).toBe(said);
    },
  );

  it.each(games)(
    "%s: 내가 이어 두는 판에서 내 수는 알리지 않는다",
    (_, board) => {
      render(board(true, true));
      expect(heard("moved")).toBe("");
    },
  );

  it.each(games)("%s: 수순을 넘겨 보는 판은 말하지 않는다", (_, board) => {
    render(board(false, false));
    expect(heard("moved")).toBe("");
  });
});
