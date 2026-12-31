import { UNDONE_DIFFERS } from "@game/fair-play";
import { beforeEach, describe, expect, it } from "vitest";

import { useChat } from "./chat";
import { SHOUT_TIME_UNSURE } from "./claim";
import { lateKeysText, reportIncident, useFairBar } from "./fair-bar";

it("다른 참가자가 알린 부정의 까닭은 그 사람의 말로 읽히게 낫표로 묶는다", () => {
  reportIncident(
    {
      reporter: 1,
      seat: 0,
      reason: "방장이 내가 하지 않은 행동으로 판이 끝난다고 했어요.",
      own: false,
      halted: false,
    },
    ["민준", "지호"],
  );
  expect(useChat.getState().messages.at(-1)?.text).toBe(
    "지호의 알림 — 민준: 「방장이 내가 하지 않은 행동으로 판이 끝난다고 했어요.」 (내 기기 확인과 따로 봐요)",
  );
});

it("외침의 반응 시간을 확인하지 못한 것은 창을 띄우지 않고 채팅에만 남긴다", () => {
  useFairBar.getState().reset();
  reportIncident(
    {
      reporter: 1,
      seat: null,
      reason: SHOUT_TIME_UNSURE,
      own: true,
      halted: false,
    },
    ["민준", "지호"],
  );
  expect(useChat.getState().messages.at(-1)).toMatchObject({
    name: "검증",
    text: "외침의 반응 시간을 확인하지 못했어요.",
  });
  expect(useFairBar.getState().incident).toBeNull();
});

it.each([
  ["이 게임을 멈춘", false, true],
  ["앞 게임을 멈춘", true, false],
])("%s 참가자가 있다고 화면에 알리는가", (_name, past, shown) => {
  useFairBar.getState().reset();
  reportIncident(
    {
      reporter: 1,
      seat: null,
      reason: UNDONE_DIFFERS,
      own: false,
      halted: false,
      past,
    },
    ["민준", "지호"],
  );
  expect(useFairBar.getState().stoppedElsewhere).toBe(shown);
});

describe("판을 멈췄는지", () => {
  const MINE =
    "방장이 내 행동은 받으면서 확인 요청에는 두 번 이어 답하지 않았어요. 외침을 빼거나 늦췄는지 확인할 수 없어요.";
  const HOSTS = "섞기 증명이 맞지 않아요.";
  const mine = (halted: boolean) =>
    reportIncident(
      { reporter: 1, seat: null, reason: MINE, own: true, halted },
      [],
    );
  const hosts = () =>
    reportIncident(
      { reporter: 0, seat: 2, reason: HOSTS, own: false, halted: true },
      [],
    );
  const shown = () => {
    const { incident } = useFairBar.getState();
    return [incident?.reason, incident?.halted];
  };
  beforeEach(() => useFairBar.getState().reset());

  it("판을 멈추지 않은 알림은 까닭만 남긴다", () => {
    mine(false);
    expect(shown()).toEqual([MINE, false]);
  });

  it("판을 멈추지 않은 까닭을 보이던 중 방장이 멈추면, 멈춘 까닭으로 바꾼다", () => {
    mine(false);
    hosts();
    expect(shown()).toEqual([HOSTS, true]);
  });

  it("멈춘 뒤에 멈추지 않은 알림이 와도 멈춘 까닭을 그대로 둔다", () => {
    hosts();
    mine(false);
    expect(shown()).toEqual([HOSTS, true]);
  });

  it("방장이 멈춘 뒤 내 기기도 찾아 멈추면, 내 기기가 확인한 까닭으로 바꾼다", () => {
    hosts();
    mine(true);
    expect(shown()).toEqual([MINE, true]);
  });
});

describe("한 판 더를 준비할 때 앞 게임의 문제", () => {
  const problem = "나: 방장이 공개한 기록이 내가 본 화면과 달라요.";
  const { startNext } = useFairBar.getState();
  const before = () => useFairBar.getState().invalidBefore;
  beforeEach(() => useFairBar.getState().reset());

  it("앞 게임의 검증 실패를 새 게임으로 넘긴다", () => {
    startNext(problem);
    expect(before()).toBe(problem);
  });

  it("새 게임을 하지 않은 채 한 판 더가 또 와도 남는다", () => {
    startNext(problem);
    startNext(null);
    expect(before()).toBe(problem);
  });

  it("앞 게임으로 되돌리면 넘긴 것을 거두고 지운 표시를 되살린다", () => {
    const shown = {
      unchecked: "게임이 도중에 끝났어요.",
      folds: "이 게임 전에 2번 시작하지 못했어요.",
    };
    useFairBar.setState(shown);
    const back = startNext(problem);
    expect(useFairBar.getState()).toMatchObject({
      unchecked: null,
      folds: null,
    });
    back();
    expect(useFairBar.getState()).toMatchObject({
      ...shown,
      invalidBefore: null,
    });
  });

  it("앞 게임으로 되돌려도 새 게임에서 본 알림은 남는다", () => {
    const incident = {
      seat: 1,
      reason: "섞기 증명이 맞지 않아요.",
      own: true,
      halted: true,
    };
    const back = startNext(null);
    useFairBar.setState({ incident });
    back();
    expect(useFairBar.getState().incident).toEqual(incident);
  });

  it("참가자가 닫은 뒤에는 앞 게임으로 되돌려도 다시 띄우지 않는다", () => {
    startNext(problem);
    const back = startNext(null);
    useFairBar.setState({ invalidBefore: null });
    back();
    expect(before()).toBeNull();
  });
});

const NAMES = ["민준", "지호", "하은"];
const nameOf = (seat: number) => NAMES[seat] ?? "";

describe("카드가 오래 열리지 않을 때의 알림", () => {
  it("기다리는 사람을 모두 부른다", () => {
    expect(lateKeysText([1, 2], [], nameOf)).toBe(
      "지호님, 하은님 기기가 카드를 열어 주기를 기다리고 있어요.",
    );
  });

  it("연결이 끊긴 사람은 따로 알리므로 부르지 않는다", () => {
    expect(lateKeysText([1, 2], [2], nameOf)).toBe(
      "지호님 기기가 카드를 열어 주기를 기다리고 있어요.",
    );
    expect(lateKeysText([2], [2], nameOf)).toBeNull();
  });
});
