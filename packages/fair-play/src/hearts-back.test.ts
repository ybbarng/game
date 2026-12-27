// 하트 참가자 자리: 방장과 다시 이어졌을 때 받은 카드가 전과 다르면 이름 없이 멈춘다
import { createMatch, viewOf, WINDOWS_RULES } from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
import { beforeEach, expect, it } from "vitest";

import { prepareGroup } from "./group";
import { HeartsGuestSeat } from "./hearts-table";
import { UNDONE_DIFFERS } from "./key-release";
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
let incidents: unknown[];
/** 방장이 다시 이어져 지금 화면을 보낸다 */
const back = (view: typeof round1) => seat.snapshot(view, [], true);

beforeEach(() => {
  host = "host";
  incidents = [];
  seat = new HeartsGuestSeat({
    seat: 1,
    guestSeats: [1],
    group: "r255",
    rules: WINDOWS_RULES,
    broadcast: () => {},
    sendTo: () => {},
    onIncident: (incident) => incidents.push(incident),
    onSnapshot: () => {},
    onVerify: () => {},
    hostLink: () => host,
  });
  back(screen(FIRST));
});

it("새 연결의 방장이 다른 카드를 보이면 이름 없이 멈추고 열쇠를 더 내지 않는다", () => {
  host = "host-2";
  back(screen(OTHER));
  expect(incidents).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  expect(seat.device.sealed).toBe(true);
});

it.each([
  { name: "받은 카드가 같으면", link: "host-2", view: screen(FIRST) },
  { name: "같은 연결이면", link: "host", view: screen(OTHER) },
  { name: "다른 판의 카드면", link: "host-2", view: screen(OTHER, 2) },
  {
    name: "이미 열린 카드면",
    link: "host-2",
    view: screen(["C2", "D3", "SQ"] as Card[]),
  },
])("$name 멈추지 않는다", ({ link, view }) => {
  host = link;
  back(view);
  expect(incidents).toEqual([]);
  expect(seat.device.sealed).toBe(false);
});
