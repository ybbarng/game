// @vitest-environment jsdom
/** 손패 조작의 키보드: Enter가 무엇을 누르는가. 카드 내기는 되돌릴 수 없다 */
import type { Card } from "@game/mighty-engine";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useHandControls } from "./hand-controls";
import { PlayingCard } from "./PlayingCard";

const HAND: readonly Card[] = ["H3", "H10", "HQ"];
const play = vi.fn();
const close = vi.fn();
const confirm = vi.fn();
const choose = vi.fn();
const up = vi.fn();

function Table({ panel = false }: { panel?: boolean }) {
  const stage = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<Card | null>(null);
  const controls = useHandControls();
  controls.update({
    stage: stage.current,
    hand: HAND,
    playable: panel ? null : new Set(HAND),
    selected,
    setSelected,
    canPlay: !panel,
    handTop: 0,
    cardHeight: 100,
    play,
    cancel: () => setSelected(null),
  });
  return (
    <div ref={stage}>
      <output>{selected}</output>
      <button type="button" onClick={close}>
        닫기
      </button>
      <button type="button" data-pile>
        더미
      </button>
      <a href="/rules">규칙</a>
      {panel && (
        <div className="panel-area">
          <button type="button" data-choice onClick={choose}>
            스페이드
          </button>
          <button type="button" data-step="up" onClick={up}>
            올리기
          </button>
          <button type="button" data-primary onClick={confirm}>
            확정
          </button>
        </div>
      )}
      {HAND.map((card) => (
        <PlayingCard
          key={card}
          card={card}
          at={{ x: 0, y: 0 }}
          width={60}
          height={100}
          rotate={0}
          z={1}
          interactive={!panel}
          onActivate={() => play(card)}
        />
      ))}
    </div>
  );
}

const selected = () => screen.getByRole("status").textContent;
/** 초점이 있는 곳에서 키를 누른다. 판이 막지 않은 Enter는 브라우저가 초점의 단추를 누른다 */
function press(key: string, init: KeyboardEventInit = {}) {
  const target = document.activeElement ?? document.body;
  const allowed = fireEvent.keyDown(target, { key, ...init });
  if (allowed && key === "Enter" && target instanceof HTMLButtonElement)
    fireEvent.click(target);
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("손패 조작의 Enter", () => {
  it("화살표로 고른 카드를 낸다", () => {
    render(<Table />);
    press("ArrowRight");
    press("ArrowRight");
    expect(selected()).toBe("H10");
    press("Enter");
    expect(play.mock.calls).toEqual([["H10"]]);
  });

  it("카드를 고른 뒤 다른 단추로 가면 카드를 내지 않고 그 단추를 누른다", () => {
    render(<Table />);
    press("ArrowRight");
    screen.getByRole("button", { name: "닫기" }).focus();
    press("Enter");
    expect(close).toHaveBeenCalledTimes(1);
    expect(play).not.toHaveBeenCalled();
  });

  it("카드를 고른 뒤 링크로 가도 카드를 내지 않는다", () => {
    render(<Table />);
    press("ArrowRight");
    screen.getByRole("link", { name: "규칙" }).focus();
    press("Enter");
    expect(play).not.toHaveBeenCalled();
  });

  it("단추에 초점이 있어도 화살표로 카드를 새로 고르면 Enter는 그 카드를 낸다", () => {
    render(<Table />);
    screen.getByRole("button", { name: "닫기" }).focus();
    press("ArrowRight");
    press("Enter");
    expect(play.mock.calls).toEqual([["H3"]]);
    expect(close).not.toHaveBeenCalled();
  });

  it("초점이 있는 손패 카드는 Enter로 한 번 낸다", () => {
    render(<Table />);
    screen.getByRole("button", { name: /Q$/ }).focus();
    press("Enter");
    expect(play.mock.calls).toEqual([["HQ"]]);
  });

  it("다른 카드에 초점이 있어도 화살표로 고른 카드를 낸다", () => {
    render(<Table />);
    screen.getByRole("button", { name: /Q$/ }).focus();
    press("ArrowRight");
    press("Enter");
    expect(play.mock.calls).toEqual([["H3"]]);
  });

  it("누른 채 있는 Enter는 카드를 내지도, 패널의 주 단추를 누르지도 않는다", () => {
    const { rerender } = render(<Table />);
    press("ArrowRight");
    press("Enter", { repeat: true });
    screen.getByRole("button", { name: /Q$/ }).focus();
    press("Enter", { repeat: true });
    expect(play).not.toHaveBeenCalled();

    (document.activeElement as HTMLElement).blur();
    press("Escape");
    rerender(<Table panel />);
    press("Enter", { repeat: true });
    expect(confirm).not.toHaveBeenCalled();
    press("Enter");
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it("원카드 더미를 쳐서 초점이 더미에 남아 있어도 고른 카드를 낸다", () => {
    render(<Table />);
    press("ArrowRight");
    screen.getByRole("button", { name: "더미" }).focus();
    press("Enter", { repeat: true });
    expect(play).not.toHaveBeenCalled();
    press("Enter");
    expect(play.mock.calls).toEqual([["H3"]]);
  });

  it("누른 채 있는 화살표는 공약을 이어서 올리고, 누른 채 있는 숫자는 고르지 않는다", () => {
    const { rerender } = render(<Table />);
    rerender(<Table panel />);
    press("ArrowUp");
    press("ArrowUp", { repeat: true });
    expect(up).toHaveBeenCalledTimes(2);
    press("1", { repeat: true });
    expect(choose).not.toHaveBeenCalled();
    press("1");
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it("숫자는 다른 단추에 초점이 있어도 선택지를 고른다", () => {
    const { rerender } = render(<Table />);
    rerender(<Table panel />);
    screen.getByRole("button", { name: "확정" }).focus();
    press("1");
    expect(choose).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
    press("1", { repeat: true });
    press("1", { metaKey: true });
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it("⌘·Ctrl과 함께 누른 키는 받지 않는다", () => {
    render(<Table />);
    press("ArrowRight", { metaKey: true });
    expect(selected()).toBe("");
  });
});
