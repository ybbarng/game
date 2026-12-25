// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Quiz } from "./learn/Quiz";

afterEach(cleanup);

const box = () => document.querySelector("[aria-live]");

function open() {
  render(
    <Quiz
      items={[
        {
          q: "카드를 섞는 사람은 누구일까요?",
          options: ["방장 혼자", "모두 함께", "서버"],
          answer: 1,
          why: "모두가 한 번씩 섞어요.",
        },
      ]}
      onPass={() => {}}
    />,
  );
  return (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
}

describe("고른 답의 맞고 틀림 알림", () => {
  it("상자는 고르기 전부터 비어 있고, 고르면 같은 상자에 글이 들어온다", () => {
    const pick = open();
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    pick("모두 함께");
    expect(box()).toBe(before);
    expect(before?.textContent).toContain("모두가 한 번씩 섞어요.");
  });

  it("다른 보기를 골라 또 틀리면, 글이 같아도 새로 넣는다", () => {
    const pick = open();
    pick("방장 혼자");
    const first = box()?.firstChild;
    const text = first?.textContent;
    pick("서버");
    expect(box()?.textContent).toBe(text);
    expect(box()?.firstChild).not.toBe(first);
  });
});
