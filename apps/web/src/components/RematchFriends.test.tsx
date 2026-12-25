// @vitest-environment jsdom
/** 방장의 결과 화면: 「한 판 더」가 시작되지 못하면 단추 아래에 까닭과 내보낼 수 있는 친구를 보인다 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useRematch } from "@/net/rematch-store";

import {
  FRIEND_NEEDED,
  SILENT_FRIEND_MS,
  SLOW_DEAL_MS,
} from "./RematchFriends";
import { RoundEndButtons } from "./RoundEndButtons";

const waitsFor = () => [];
const JIHO = { seat: 1, name: "지호", connected: false };
const MISSING = "지호가 돌아오지 않아 게임을 시작하지 못했어요.";

beforeEach(() => {
  vi.useFakeTimers();
  useRematch.setState({ role: "host", start: () => {} });
});
afterEach(() => {
  cleanup();
  useRematch.getState().reset();
  vi.useRealTimers();
});

const show = () => render(<RoundEndButtons onHome={() => {}} />);
const passes = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it("멈췄으면 까닭과 친구를 바로 보이고, 「내보내기」는 그 자리를 내보낸다", () => {
  const kick = vi.fn();
  const friends = [{ seat: 2, name: "서연", connected: true }, JIHO];
  useRematch.setState({
    kick,
    waiting: { why: "stopped", text: MISSING, friends, waitsFor },
  });
  const { getByText, getByRole, getAllByRole } = show();
  // 나중에 나오는 글과 줄을 화면 읽기 도구에 알린다
  for (const part of [getByText(MISSING), getByRole("list")])
    expect(part.closest("[aria-live]")).not.toBeNull();
  expect(getAllByRole("listitem").map((row) => row.textContent)).toEqual([
    "서연들어옴내보내기",
    "지호연결 끊김내보내기",
  ]);
  fireEvent.click(getByRole("button", { name: "지호 내보내기" }));
  expect(kick).toHaveBeenCalledExactlyOnceWith(1);
});

it("친구가 있어야 하는 게임에서 친구를 모두 내보내면 까닭을 알리고, 새 친구가 들어오면 거둔다", () => {
  const alone = { why: "stopped" as const, text: null, waitsFor };
  useRematch.setState({ blocked: true, waiting: { ...alone, friends: [] } });
  const { getByText, queryByText } = show();
  expect(getByText(FRIEND_NEEDED).closest("[aria-live]")).not.toBeNull();
  const friends = [{ ...JIHO, connected: true }];
  act(() =>
    useRematch.setState({ blocked: false, waiting: { ...alone, friends } }),
  );
  expect(queryByText(FRIEND_NEEDED)).toBeNull();
});

it("다시 시작하는 동안에는 앞서 멈춘 까닭을 보이지 않는다", () => {
  useRematch.setState({
    busy: true,
    waiting: { why: "stopped", text: MISSING, friends: [JIHO], waitsFor },
  });
  const { queryByText, queryByRole } = show();
  expect(queryByText(MISSING)).toBeNull();
  expect(queryByRole("list")).toBeNull();
});

it("첫 판을 나누는 동안 이어져 있는 친구는 방장이 30초 넘게 기다릴 때만 보인다", () => {
  const friends = [
    { seat: 1, name: "지호", connected: true },
    { seat: 2, name: "서연", connected: true },
  ];
  useRematch.setState({
    busy: true,
    waiting: { why: "dealing", text: null, friends, waitsFor: () => [2] },
  });
  const { queryByRole } = show();
  passes(SILENT_FRIEND_MS - 1);
  expect(queryByRole("list")).toBeNull();
  passes(1);
  expect(queryByRole("list")?.textContent).toBe("서연들어옴내보내기");
});

it("첫 판을 나누는 동안 끊긴 친구는 오래 걸릴 때만 보인다", () => {
  useRematch.setState({
    busy: true,
    waiting: { why: "dealing", text: null, friends: [JIHO], waitsFor },
  });
  const { queryByRole } = show();
  passes(SLOW_DEAL_MS - 1);
  expect(queryByRole("list")).toBeNull();
  passes(1);
  expect(queryByRole("list")?.textContent).toBe("지호연결 끊김내보내기");
  act(() => useRematch.setState({ waiting: null }));
  expect(queryByRole("list")).toBeNull();
});
