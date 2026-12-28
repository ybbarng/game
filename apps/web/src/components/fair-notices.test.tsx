// @vitest-environment jsdom
// 암호화방의 섞기·끊김 알림을 화면 읽기 도구가 읽는지. 알림이 뜨기 전부터 있던 상자에 글이 들어오고, 표가 바뀌면 바뀐 조각만
// 새로 들어와야 한다
import { UNDONE_DIFFERS } from "@game/fair-play/key-release";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useChat } from "@/net/chat";
import {
  type EndVoteState,
  reportIncident,
  STOPPED_TEXT,
  useFairBar,
} from "@/net/fair-bar";

import { FairBar } from "./FairBar";
import { FairNotices } from "./FairOverlays";

beforeEach(() => {
  useFairBar.setState({ fair: true, names: ["나", "지호", "민준"] });
});
afterEach(() => {
  cleanup();
  useFairBar.getState().reset();
  useChat.getState().reset();
});

const box = () => document.querySelector("[data-live-box]");

const notices = (props: Partial<Parameters<typeof FairNotices>[0]>) => (
  <FairNotices
    incident={null}
    shuffling={null}
    fair
    offlineNames={[]}
    endGame={null}
    endVote={null}
    voteEnd={null}
    mySeat={0}
    whoName={(seat) => `${seat}번`}
    onExit={() => {}}
    {...props}
  />
);

const bar = (me: number, onExit = () => {}) => (
  <FairBar me={me} over={false} onExit={onExit} />
);

const buttons = () =>
  [...document.querySelectorAll("button")].map((b) => b.textContent);
const noVotes = { votes: [], voters: [0, 2] };

describe("끝내기 투표의 단추", () => {
  // 방장이 끝내기를 고르면 과반을 기다리지 않고 끝난다
  it.each([
    { who: "방장", me: 0, end: "바로 끝내기" },
    { who: "참가자", me: 2, end: "그만하기" },
  ])("$who에게는 끝내는 단추를 「$end」로 보인다", ({ me, end }) => {
    const endGame = me === 0 ? () => {} : null;
    const { unmount } = render(
      notices({
        offlineNames: ["지호"],
        endGame,
        endVote: noVotes,
        voteEnd: () => {},
        mySeat: me,
      }),
    );
    expect(buttons()).toEqual(["더 기다리기", end]);
    unmount();
    useFairBar.setState({
      offline: [1],
      endGame,
      endVote: noVotes,
      voteEnd: () => {},
    });
    render(bar(me));
    expect(buttons()).toEqual(["더 기다리기", end]);
  });

  it.each([
    {
      game: "마이티·하트",
      show: (endVote: EndVoteState, voteEnd: (end: boolean) => void) =>
        notices({ offlineNames: ["지호"], endVote, voteEnd, mySeat: 2 }),
    },
    {
      game: "화투 셋·원카드",
      show: (endVote: EndVoteState, voteEnd: (end: boolean) => void) => {
        useFairBar.setState({ offline: [1], endVote, voteEnd });
        return bar(2);
      },
    },
  ])("$game: 고른 뒤에도 두 단추가 남아 표를 바꿀 수 있다", ({ show }) => {
    const chosen: boolean[] = [];
    const vote = { votes: [{ seat: 2, end: false }], voters: [0, 2] };
    render(show(vote, (end) => chosen.push(end)));
    const pressed = [...document.querySelectorAll("button")].map((b) => [
      b.textContent,
      b.getAttribute("aria-pressed"),
    ]);
    expect(pressed).toEqual([
      ["더 기다리기", "true"],
      ["그만하기", "false"],
    ]);
    fireEvent.click(screen.getByRole("button", { name: "그만하기" }));
    expect(chosen).toEqual([true]);
  });

  it("투표가 뜨기 전 방장의 단추는 「그만하기」다", () => {
    const endGame = () => {};
    const { unmount } = render(notices({ offlineNames: ["지호"], endGame }));
    expect(buttons()).toEqual(["그만하기"]);
    unmount();
    useFairBar.setState({ offline: [1], endGame });
    render(bar(0));
    expect(buttons()).toEqual(["그만하기"]);
  });
});

describe("다시 이어진 방장의 진행이 달라 멈춘 판", () => {
  const stops = (reporter: number, own: boolean) =>
    act(() =>
      reportIncident(
        { reporter, seat: null, reason: UNDONE_DIFFERS, own, halted: own },
        ["나", "지호"],
      ),
    );
  const alarm = () => document.querySelector("[role=alert]")?.textContent;

  const chat = () =>
    useChat.getState().messages.map(({ name, text }) => ({ name, text }));

  it("멈춘 참가자는 부정이라는 말 없이 까닭을 보고 「그만하기」로 나갈 수 있다", () => {
    let left = 0;
    const leave = () => {
      left++;
    };
    stops(1, true);
    const { incident } = useFairBar.getState();
    for (const table of [
      bar(1, leave),
      notices({ incident, mySeat: 1, onExit: leave }),
    ]) {
      const { unmount } = render(table);
      expect(alarm()).toBe(`⚠ 판을 멈췄어요.${UNDONE_DIFFERS}그만하기`);
      fireEvent.click(screen.getByRole("button", { name: "그만하기" }));
      unmount();
    }
    expect(left).toBe(2);
    expect(chat()).toEqual([{ name: "검증", text: STOPPED_TEXT }]);
  });

  it("멈춘 뒤에 외침 이의가 나와도 멈춘 까닭과 「그만하기」가 그대로다", () => {
    stops(1, true);
    act(() =>
      reportIncident(
        {
          reporter: 1,
          seat: 0,
          reason: "방장이 1번 자리의 청구(3번 판)를 발표하지 않았어요.",
          own: true,
          halted: false,
        },
        ["나", "지호"],
      ),
    );
    render(bar(1, () => {}));
    expect(alarm()).toBe(`⚠ 판을 멈췄어요.${UNDONE_DIFFERS}그만하기`);
  });

  it("방장은 이름 없이 까닭을 보고 게임을 끝낼 수 있다", () => {
    let ended = 0;
    useFairBar.setState({
      endGame: () => {
        ended++;
      },
    });
    stops(1, false);
    for (const table of [bar(0), notices({})]) {
      const { unmount } = render(table);
      expect(box()?.querySelector("span")?.textContent).toBe(STOPPED_TEXT);
      fireEvent.click(screen.getByRole("button", { name: "그만하기" }));
      unmount();
    }
    expect(ended).toBe(2);
    expect(chat()).toEqual([
      { name: "검증", text: `지호의 알림 — ${STOPPED_TEXT}` },
    ]);
  });

  it("방장 기기가 스스로 멈췄으면 「그만하기」로 방을 떠나지 않고 게임을 끝낸다", () => {
    const pressed: string[] = [];
    const leave = () => {
      pressed.push("나감");
    };
    useFairBar.setState({
      endGame: () => {
        pressed.push("끝냄");
      },
    });
    stops(0, true);
    const { incident } = useFairBar.getState();
    for (const table of [bar(0, leave), notices({ incident, onExit: leave })]) {
      const { unmount } = render(table);
      expect(alarm()).toBe(`⚠ 판을 멈췄어요.${UNDONE_DIFFERS}그만하기`);
      fireEvent.click(screen.getByRole("button", { name: "그만하기" }));
      unmount();
    }
    expect(pressed).toEqual(["끝냄", "끝냄"]);
  });
});

describe("부정 감지와 함께 보이는 것", () => {
  /** 두 게임 틀의 알림. 지호의 연결이 끊겼거나(`offline`) 지호의 카드가 오지 않는다 */
  const TABLES = [
    {
      game: "마이티·하트",
      show: (offline: boolean) =>
        notices({
          incident: useFairBar.getState().incident,
          offlineNames: offline ? ["지호"] : [],
          mySeat: 2,
          whoName: () => "지호",
        }),
    },
    { game: "화투 셋·원카드", show: () => bar(2) },
  ];
  /** `own`이면 내 기기가, 아니면 방장이 찾았다 */
  const finds = (own: boolean, halted: boolean) =>
    reportIncident(
      {
        reporter: own ? 2 : 0,
        seat: null,
        reason: "섞기 증명이 맞지 않아요.",
        own,
        halted,
      },
      ["나", "지호", "민준"],
    );
  const notice = (kind: string) =>
    document.querySelector(`[data-fair-notice='${kind}']`);
  const alarm = () => document.querySelector("[role=alert]")?.textContent;

  describe.each(TABLES)("$game", ({ show }) => {
    it.each([
      { kind: "offline", offline: true },
      { kind: "late", offline: false },
    ])(
      "$kind: 판이 멈췄을 때만 기다린다는 알림을 내린다",
      ({ kind, offline }) => {
        useFairBar.setState(offline ? { offline: [1] } : { lateKeys: [1] });
        finds(true, false);
        const { rerender } = render(show(offline));
        expect(notice(kind)?.textContent).toContain("지호님");

        act(() => finds(true, true));
        rerender(show(offline));
        expect(notice(kind)).toBeNull();
      },
    );

    it.each([
      { who: "내 기기", own: true },
      { who: "방장", own: false },
    ])("$who의 알림은 판을 멈췄을 때만 멈췄다고 말한다", ({ own }) => {
      finds(own, false);
      const { rerender } = render(show(false));
      expect(alarm()).toContain("섞기 증명이 맞지 않아요.");
      expect(alarm()).not.toContain("멈췄어요");

      act(() => finds(own, true));
      rerender(show(false));
      expect(alarm()).toContain("판을 멈췄어요");
    });
  });
});

describe("화투 셋·원카드(FairBar)", () => {
  it("섞기 시작하면 앞서 있던 빈 상자에 글이 들어온다", () => {
    render(bar(0));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    act(() => useFairBar.setState({ shuffling: "deal" }));
    expect(box()).toBe(before);
    expect(before?.textContent).toBe("🔐 모두 함께 섞고 나누는 중…");
  });

  it("카드를 여는 짧은 기다림은 알리지 않는다", () => {
    render(bar(0));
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
    render(bar(0));
    // 상자를 통째로 다시 읽지 않는다
    expect(box()?.getAttribute("aria-atomic")).toBe("false");
    const notice = box()?.querySelector("[data-fair-notice='offline']");
    const said = notice?.firstChild;
    expect(notice?.textContent).toMatch(
      /^지호님 연결이 끊겼어요\..*끝내기 0\/2표/,
    );
    act(() => useFairBar.setState({ endVote: vote([2]) }));
    expect(notice?.firstChild).toBe(said);
    const count = screen.getByTestId("end-vote-count");
    expect(count.childNodes).toHaveLength(1);
    expect(count.textContent).toBe("끝내기 1/2표");
  });
});

describe("마이티·하트(FairNotices)", () => {
  it("섞기와 끊김을 앞서 있던 상자 하나로 알린다", () => {
    const { rerender } = render(notices({}));
    const before = box();
    expect(before?.childNodes).toHaveLength(0);
    rerender(notices({ shuffling: "deal" }));
    expect(before?.textContent).toBe("모두 함께 섞고 나누는 중…");
    rerender(notices({ shuffling: "wait" }));
    expect(before?.textContent).toBe("");
    rerender(notices({ offlineNames: ["지호", "민준"] }));
    expect(box()).toBe(before);
    expect(before?.textContent).toContain("지호, 민준님 연결이 끊겼어요.");
  });

  it("넘길 카드를 건네지 못하면 까닭을 한 번 알리고, 다시 그려도 그대로 둔다", () => {
    const { rerender } = render(notices({}));
    const before = box();
    act(() => useFairBar.setState({ passUnkept: true }));
    const said = before?.firstChild;
    expect(before?.textContent).toBe(
      "이 탭에 저장하지 못해서 카드를 넘길 수 없어요.",
    );
    rerender(notices({ shuffling: "wait" }));
    act(() => useFairBar.setState({ passUnkept: true, lateKeys: [1] }));
    expect(before?.childNodes).toHaveLength(1);
    expect(before?.firstChild).toBe(said);
    act(() => useFairBar.getState().clearRound());
    expect(before?.textContent).toBe("");
  });
});
