// @vitest-environment jsdom
/** 7의 무늬 고르기를 키보드로: 초점이 어디로 가고 돌아오는가 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { OnecardCardView } from "./OnecardCard";
import { SuitPicker } from "./SuitPicker";

afterEach(cleanup);

function Table({ picking }: { picking: boolean }) {
  return (
    <>
      <button type="button">하트 7</button>
      {picking && <SuitPicker onPick={() => {}} onCancel={() => {}} />}
    </>
  );
}

describe("7의 무늬 고르기", () => {
  it("뜨면 첫 무늬로 초점을 옮기고, 닫으면 내려던 카드로 돌려준다", () => {
    const { rerender } = render(<Table picking={false} />);
    const card = screen.getByRole("button", { name: "하트 7" });
    card.focus();
    rerender(<Table picking />);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "스페이드" }),
    );
    rerender(<Table picking={false} />);
    expect(document.activeElement).toBe(card);
  });

  it("7을 낸 Enter를 누른 채 있어도 무늬를 고르지 않고, 새로 누르면 고른다", () => {
    render(<Table picking />);
    const suit = screen.getByRole("button", { name: "스페이드" });
    // 막지 않으면 브라우저가 그 단추를 누른다
    expect(fireEvent.keyDown(suit, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(suit, { key: "Enter" })).toBe(true);
  });

  it("상자를 닫은 Enter를 누른 채 있어도 초점이 돌아온 7을 또 내지 않고, 새로 누르면 낸다", () => {
    render(
      <OnecardCardView card="H7" width={60} playable onClick={() => {}} />,
    );
    const card = screen.getByRole("button");
    expect(fireEvent.keyDown(card, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(card, { key: "Enter" })).toBe(true);
  });
});
