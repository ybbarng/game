// @vitest-environment jsdom
// 고스톱·민화투 판이 펼친 먹은 패에 「내가 답을 정할 때」를 맞게 알리는지. 그때 상자가 무엇을 하는지는 상자의 시험이 본다
import {
  createGostopScenario,
  type GostopView,
  viewOf as gostopView,
  MATGO_RULES,
} from "@game/gostop-engine";
import {
  createMinhwatuScenario,
  type MinhwatuView,
  viewOf as minhwatuView,
  STANDARD_RULES,
} from "@game/minhwatu-engine";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { GostopTable } from "@/gostop/components/GostopTable";
import { useGostop } from "@/gostop/store";
import { MinhwatuTable } from "@/minhwatu/components/MinhwatuTable";
import { useMinhwatu } from "@/minhwatu/store";

let asked: boolean | null = null;
vi.mock("@/hwatu/components/HwatuCapturedOpen", async (original) => ({
  ...(await original<object>()),
  HwatuCapturedOpen: ({ asking }: { asking: boolean }) => {
    asked = asking;
    return null;
  },
}));

afterEach(() => {
  cleanup();
  asked = null;
});

const START = {
  host: { seat: 0, submit: () => ({ ok: true }) },
  local: {},
  practice: true,
  queue: [],
  events: [],
  seq: 1,
  notice: null,
};

/** 손에 1월 석 장, 바닥에 2월 두 장 */
const GOSTOP = gostopView(
  createGostopScenario({
    rules: MATGO_RULES,
    hands: [
      ["01g", "01r", "01p", "02p", "03g"],
      ["04a", "05a", "06a", "07a", "08a"],
    ],
    floor: ["02a", "02r", "09a"],
    deck: ["11a", "12a", "10r", "04r"],
  }),
  0,
);
/** 바닥에 2월 두 장 */
const MINHWATU = minhwatuView(
  createMinhwatuScenario({
    rules: { ...STANDARD_RULES, players: 2 },
    hands: [
      ["01g", "02p"],
      ["04a", "05a"],
    ],
    floor: ["02a", "02r", "09a"],
    deck: ["11a", "12a", "10r", "04r"],
  }),
  0,
);

function gostop(decision: GostopView["decision"] = GOSTOP.decision) {
  useGostop.setState({
    ...START,
    view: { ...GOSTOP, decision },
  } as never);
  render(<GostopTable onExit={() => {}} />);
}
function minhwatu(decision: MinhwatuView["decision"] = MINHWATU.decision) {
  useMinhwatu.setState({
    ...START,
    view: { ...MINHWATU, decision },
  } as never);
  render(<MinhwatuTable onExit={() => {}} />);
}

/** 손패를 골랐다가 다시 눌러 낸다 */
function playTwice(id: string) {
  const card = () =>
    document.querySelector(
      `section[aria-label="내 손패"] [data-card="${id}"]`,
    ) as Element;
  fireEvent.click(card());
  if (asked === false) fireEvent.click(card());
}

it("고스톱: 낼 카드를 고를 때는 아니고, 흔들지 물을 때는 답을 정할 때다", () => {
  gostop();
  expect(asked).toBe(false);
  playTwice("01g");
  expect(asked).toBe(true);
});

it("고스톱: 고·스톱과 먹을 카드 고르기는 답을 정할 때다", () => {
  gostop({ kind: "goStop", score: 7, goCount: 0 });
  expect(asked).toBe(true);
  cleanup();
  asked = null;
  gostop({ kind: "choose", options: ["02a", "02r"], source: "hand" });
  expect(asked).toBe(true);
});

it("민화투: 낼 카드를 고를 때는 아니고, 같은 달 둘 가운데 먹을 카드를 고를 때는 답을 정할 때다", () => {
  minhwatu();
  expect(asked).toBe(false);
  playTwice("02p");
  expect(asked).toBe(true);
  cleanup();
  asked = null;
  minhwatu({ kind: "pick", options: ["02a", "02r"] });
  expect(asked).toBe(true);
});
