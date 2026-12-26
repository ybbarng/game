// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";

import { useChat } from "@/net/chat";
import { useFairBar } from "@/net/fair-bar";

import { TableChat } from "./TableChat";

beforeEach(() => {
  // jsdom에는 없다
  Element.prototype.scrollTo = () => {};
  useChat.setState({ open: true, send: () => {} });
  useFairBar.setState({ names: ["나", "지호", "민준"] });
});
afterEach(() => {
  cleanup();
  useChat.getState().reset();
  useFairBar.getState().reset();
});

const away = () => document.querySelector("[data-chat-away]");

it("채팅 창에 끊긴 사람을 보이고, 다시 이어지면 없앤다. 채팅 기록에는 남기지 않는다", () => {
  render(<TableChat mySeat={0} top={56} tone="bg-black" />);
  expect(away()).toBeNull();
  act(() => useFairBar.setState({ offline: [1, 2] }));
  expect(away()?.textContent).toBe("지호, 민준님 연결이 끊겼어요.");
  act(() => useFairBar.setState({ offline: [2] }));
  expect(away()?.textContent).toBe("민준님 연결이 끊겼어요.");
  act(() => useFairBar.setState({ offline: [] }));
  expect(away()).toBeNull();
  expect(useChat.getState().messages).toEqual([]);
  expect(screen.getByText("아직 아무 말도 없어요.")).toBeTruthy();
});

// 암호화방에서는 끊긴 사람을 기다리는 알림 상자가 같은 글을 읽는다
it("끊긴 사람 줄을 화면 읽기 도구가 저절로 읽지 않는다", () => {
  useFairBar.setState({ offline: [1] });
  render(<TableChat mySeat={0} top={56} tone="bg-black" />);
  expect(
    away()?.closest("[aria-live], [role='status'], [role='alert']"),
  ).toBeNull();
});
