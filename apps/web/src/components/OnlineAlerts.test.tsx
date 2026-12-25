// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boardMayAct } from "@/lib/space-for-focused";
import { useFairBar } from "@/net/fair-bar";
import { BoardOnlineAlerts } from "./OnlineAlerts";

afterEach(() => {
  cleanup();
  useFairBar.getState().reset();
});

describe("온라인 판 알림 묶음(BoardOnlineAlerts)", () => {
  // 화면 읽기 도구는 상자와 글이 한꺼번에 생기면 놓칠 수 있다. 같은 상자에 글만 들어와야 한다
  it("알릴 것이 없을 때도 글 없는 상자를 두고, 끊기면 그 상자에 글을 넣는다", () => {
    const alerts = (reconnecting: boolean) => (
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={reconnecting}
        hostLeft={false}
        onExit={() => {}}
      />
    );
    const { container, rerender } = render(alerts(false));
    const box = container.querySelector(
      "[data-connection-notices][aria-live='polite']",
    );
    expect(box?.textContent).toBe("");
    // 감싼 칸이 줄을 차지하지 않게 하는 표시(`ALERT_SLOT`)
    expect(container.querySelector("[data-quiet]")).not.toBeNull();

    rerender(alerts(true));
    expect(
      container.querySelector("[data-connection-notices][aria-live='polite']"),
    ).toBe(box);
    expect(box?.textContent).toBe("방장과 연결이 끊겼어요. 다시 연결하는 중…");
    expect(container.querySelector("[data-quiet]")).toBeNull();
  });

  it("내 기기 검증이 실패하면 사유를 단 무효 띠를 보인다", () => {
    render(
      <BoardOnlineAlerts
        invalid="나: 섞기 증명이 맞지 않아요."
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "⚠ 공정성 검증 실패 — 이 게임은 무효예요 (나: 섞기 증명이 맞지 않아요.)",
    );
  });

  it("끝까지 확인하지 못했으면 무효 띠 대신 까닭만 적은 띠를 보인다", () => {
    const unchecked =
      "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.";
    const { container } = render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    // 화면 읽기 도구가 읽게, 결과가 나오기 전부터 있던 상자에 글이 들어온다
    const box = container.querySelector("[data-live-box]");
    expect(box?.textContent).toBe("");
    act(() => useFairBar.setState({ unchecked }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelector("[data-live-box]")).toBe(box);
    expect(box?.textContent).toBe(unchecked);
  });

  it("검증이 실패한 게임에서도 여러 번 시작하지 못한 것을 따로 알린다", () => {
    const folds = "이 게임 전에 2번 시작하지 못했어요.";
    const { container } = render(
      <BoardOnlineAlerts
        invalid="나: 방장이 공개한 기록이 내가 본 화면과 달라요."
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    act(() => useFairBar.setState({ folds }));
    expect(container.querySelector("[data-live-box]")?.textContent).toBe(folds);
    expect(screen.getByRole("alert").textContent).toContain("무효");
  });

  it("앞 게임을 끝내지 않고 시작한 새 게임에서는 앞 게임이 무효라고 알리고, 닫으면 내린다", () => {
    useFairBar.setState({
      invalidBefore: "나: 방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.",
    });
    useFairBar.getState().clearRound();
    const { container } = render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "⚠ 공정성 검증 실패 — 앞 게임은 무효예요 (나: 방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.)",
    );

    fireEvent.click(screen.getByRole("button", { name: "앞 게임 알림 닫기" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(container.querySelector("[data-quiet]")).not.toBeNull();
  });

  it("앞 게임 알림을 닫으면 초점이 알림 상자에 남는다", () => {
    useFairBar.setState({ invalidBefore: "나: 섞기 증명이 맞지 않아요." });
    render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    const close = screen.getByRole("button", { name: "앞 게임 알림 닫기" });
    close.focus();
    fireEvent.click(close);
    expect(document.activeElement).toBe(
      screen.getByRole("group", { name: "게임 알림" }),
    );
  });

  it("닫기 단추를 누른 키는 판의 단축키로 가지 않고, 닫은 뒤에 누른 키는 간다", () => {
    useFairBar.setState({ invalidBefore: "나: 섞기 증명이 맞지 않아요." });
    render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    // 모든 판이 이 판정을 거쳐 단축키를 받는다(`space-for-focused.test.ts`)
    const taken: boolean[] = [];
    const board = (e: KeyboardEvent) => taken.push(boardMayAct(e));
    window.addEventListener("keydown", board);
    const close = screen.getByRole("button", { name: "앞 게임 알림 닫기" });
    fireEvent.keyDown(close, { key: "Enter" });
    fireEvent.keyDown(close, { key: " " });
    fireEvent.click(close);
    const box = screen.getByRole("group", { name: "게임 알림" });
    // 닫을 때 누른 Enter를 떼지 않았다
    fireEvent.keyDown(box, { key: "Enter", repeat: true });
    fireEvent.keyDown(box, { key: " " });
    window.removeEventListener("keydown", board);
    expect(taken).toEqual([false, false, false, true]);
  });

  it("새 게임도 무효면 두 게임을 따로 알리고, 앞 게임 것만 닫는다", () => {
    useFairBar.setState({
      invalidBefore: "나: 방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.",
    });
    render(
      <BoardOnlineAlerts
        invalid="나: 섞기 증명이 맞지 않아요."
        reconnecting={false}
        hostLeft={false}
        onExit={() => {}}
      />,
    );
    expect(screen.getAllByRole("alert").map((e) => e.textContent)).toEqual([
      "⚠ 공정성 검증 실패 — 이 게임은 무효예요 (나: 섞기 증명이 맞지 않아요.)",
      "⚠ 공정성 검증 실패 — 앞 게임은 무효예요 (나: 방장이 끝나지 않은 게임을 두고 새 게임을 시작했어요.)",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "앞 게임 알림 닫기" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "⚠ 공정성 검증 실패 — 이 게임은 무효예요 (나: 섞기 증명이 맞지 않아요.)",
    );
  });

  it("방장이 나가면 「처음으로」 단추로 나가고, 다시 잇는 중 알림은 내지 않는다", () => {
    const onExit = vi.fn();
    render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={true}
        hostLeft="left"
        onExit={onExit}
      />,
    );
    expect(screen.queryByText(/다시 연결하는 중/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "처음으로" }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("내 연결이 끊긴 것이면 방장이 나갔다고 하지 않는다", () => {
    render(
      <BoardOnlineAlerts
        invalid={null}
        reconnecting={false}
        hostLeft="offline"
        onExit={() => {}}
      />,
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "내 연결이 끊긴 뒤 방장과 다시 이어지지 않았어요.처음으로",
    );
  });
});
