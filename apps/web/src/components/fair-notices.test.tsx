// @vitest-environment jsdom
// 암호화방의 섞기·끊김 알림을 화면 읽기 도구가 읽는지. 알림이 뜨기 전부터 있던 상자에 글이 들어오고, 표가 바뀌면 바뀐 조각만
// 새로 들어와야 한다
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useFairBar } from "@/net/fair-bar";

import { FairBar } from "./FairBar";
import { FairOverlays } from "./FairOverlays";

beforeEach(() => {
  useFairBar.setState({ fair: true, names: ["나", "지호", "민준"] });
});
afterEach(() => {
  cleanup();
  useFairBar.getState().reset();
});

const box = () => document.querySelector("[data-live-box]");

const overlays = (props: Partial<Parameters<typeof FairOverlays>[0]>) => (
  <FairOverlays
    incident={null}
    shuffling={null}
    fair
    offlineNames={[]}
    endGame={null}
    endVote={null}
    voteEnd={null}
    mySeat={0}
    whoName={(seat) => `${seat}번`}
    center={{ x: 0, y: 0 }}
    card={{ w: 60, h: 84 }}
    deckCount={53}
    {...props}
  />
);

describe("화투 셋·원카드(FairBar)", () => {
  it("섞기 시작하면 앞서 있던 빈 상자에 글이 들어온다", () => {
    render(<FairBar me={0} over={false} />);
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    act(() => useFairBar.setState({ shuffling: "deal" }));
    expect(box()).toBe(before);
    expect(before?.textContent).toBe("🔐 모두 함께 섞고 나누는 중…");
  });

  it("카드를 여는 짧은 기다림은 알리지 않는다", () => {
    render(<FairBar me={0} over={false} />);
    act(() => useFairBar.setState({ shuffling: "wait" }));
    expect(box()?.textContent).toBe("");
  });

  it("기다리는 동안 표가 바뀌면 끊김 글은 그대로 두고 표 수만 바꾼다", () => {
    const vote = (ends: number[]) => ({
      votes: [0, ...ends].map((seat) => ({ seat, end: seat !== 0 })),
      voters: [0, 2],
    });
    useFairBar.setState({
      offline: [1],
      endVote: vote([]),
      voteEnd: () => {},
    });
    render(<FairBar me={0} over={false} />);
    // 상자를 통째로 다시 읽지 않는다
    expect(box()?.getAttribute("aria-atomic")).toBe("false");
    const notice = box()?.querySelector("[data-fair-notice='offline']");
    const said = notice?.firstChild;
    expect(notice?.textContent).toMatch(
      /^지호님 연결이 끊겼어요\..*투표 0\/2$/,
    );
    act(() => useFairBar.setState({ endVote: vote([2]) }));
    expect(notice?.firstChild).toBe(said);
    expect(notice?.lastChild?.childNodes[0]?.childNodes).toHaveLength(1);
    expect(notice?.textContent).toMatch(/투표 1\/2$/);
  });
});

describe("마이티·하트(FairOverlays)", () => {
  it("섞기와 끊김을 앞서 있던 상자 하나로 알린다", () => {
    const { rerender } = render(overlays({}));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(overlays({ shuffling: "deal" }));
    expect(before?.textContent).toBe("모두 함께 섞고 나누는 중…");
    rerender(overlays({ shuffling: "wait" }));
    expect(before?.textContent).toBe("");
    rerender(overlays({ offlineNames: ["지호", "민준"] }));
    expect(box()).toBe(before);
    expect(before?.textContent).toContain("지호, 민준님 연결이 끊겼어요.");
  });

  it("넘길 카드를 건네지 못하면 까닭을 한 번 알리고, 다시 그려도 그대로 둔다", () => {
    const { rerender } = render(overlays({}));
    const before = box();
    act(() => useFairBar.setState({ passUnkept: true }));
    const said = before?.firstChild;
    expect(before?.textContent).toBe(
      "이 탭에 저장하지 못해서 카드를 넘길 수 없어요.",
    );
    rerender(overlays({ shuffling: "wait" }));
    act(() => useFairBar.setState({ passUnkept: true, lateKeys: [1] }));
    expect(before?.childNodes).toHaveLength(1);
    expect(before?.firstChild).toBe(said);
    act(() => useFairBar.getState().clearRound());
    expect(before?.textContent).toBe("");
  });
});
