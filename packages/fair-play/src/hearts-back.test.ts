// 하트 참가자 자리: 방장과 다시 이어졌을 때 받은 카드가 전과 다르면, 처음 받은 화면부터 방장이 다르게 이어 간 것으로 센다
import { createMatch, viewOf, WINDOWS_RULES } from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { beforeEach, expect, it } from "vitest";

import { prepareGroup } from "./group";
import { HeartsGuestSeat } from "./hearts-table";
import { tokenOf } from "./slot-token";

await prepareGroup("r255");

const round1 = viewOf(createMatch({ rules: WINDOWS_RULES, seed: 1 }).state, 1);
const slots = (...cards: number[]) => cards.map(tokenOf) as Card[];
const screen = (received: Card[], roundNumber = 1) => ({
  ...round1,
  roundNumber,
  received,
});
const FIRST = slots(3, 4, 5);
const OTHER = slots(3, 4, 6);

let host: string;
let seat: HeartsGuestSeat;
/** 방장이 지금까지 `steps`걸음을 두고 다시 이어져 지금 화면을 보낸다 */
const back = (steps: number, view: typeof round1) => {
  seat.history(
    Array.from({ length: steps }, () => ({
      events: [],
      pub: { direction: "left", myPasses: [] },
    })) as never,
  );
  seat.snapshot(view, [], true);
};

beforeEach(() => {
  host = "host";
  seat = new HeartsGuestSeat({
    seat: 1,
    guestSeats: [1],
    group: "r255",
    rules: WINDOWS_RULES,
    broadcast: () => {},
    sendTo: () => {},
    onIncident: () => {},
    onSnapshot: () => {},
    onVerify: () => {},
    hostLink: () => host,
  });
  // 5번 걸음의 화면에서 카드를 받았다
  back(6, screen(FIRST));
});

it.each([
  { when: "같은 걸음에서", steps: 6 },
  { when: "그 뒤로 더 두고", steps: 9 },
])(
  "새 연결의 방장이 $when 다른 카드를 보이면 처음 받은 화면부터 센다",
  ({ steps }) => {
    host = "host-2";
    back(steps, screen(OTHER));
    expect([seat.hostSteps.kept, seat.hostSteps.standing]).toEqual([5, 5]);
  },
);

it.each([
  { name: "받은 카드가 같으면", link: "host-2", view: screen(FIRST) },
  { name: "같은 연결이면", link: "host", view: screen(OTHER) },
  { name: "다른 판의 카드면", link: "host-2", view: screen(OTHER, 2) },
  {
    name: "이미 열린 카드면",
    link: "host-2",
    view: screen(["C2", "D3", "SQ"] as Card[]),
  },
])("$name 돌아간 것으로 세지 않는다", ({ link, view }) => {
  host = link;
  back(9, view);
  expect(seat.hostSteps.kept).toBeNull();
});

it("받은 카드가 그대로인 채 다시 이어진 연결도 같은 연결로 본다", () => {
  host = "host-2";
  back(7, screen(FIRST));
  back(8, screen(OTHER));
  expect(seat.hostSteps.kept).toBeNull();
});
