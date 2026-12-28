// 참가자 자리가 판 하나에서 카드 몇 장만 연 화면을 몇 개까지 남기는지
import { WINDOWS_RULES } from "@game/hearts-engine";
import { presetRules } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { prepareGroup } from "./group";
import { FairGuestSeat } from "./guest-seat";
import { HeartsGuestSeat } from "./hearts-table";
import type { KeyReleases } from "./key-release";

await prepareGroup("r255");

const common = {
  seat: 1,
  guestSeats: [1],
  group: "r255" as const,
  broadcast: () => {},
  onIncident: () => {},
  onSnapshot: () => {},
  onVerify: () => {},
};

/** 첫 판에서 서로 다른 화면마다 몇 장씩 내며, 처음 거절된 차례(없으면 -1) */
function firstRefused(releases: KeyReleases, tries: number): number {
  for (let turn = 0; turn < tries; turn++) {
    releases.receive({ roundNumber: 1, phase: "play", turn });
    if (!releases.add(1, false)) return turn;
  }
  return -1;
}

describe("판 하나에서 카드 몇 장만 연 화면", () => {
  it.each([
    ["2마", 40, "standard2"],
    ["3마", 20, "standard3"],
    ["6마", 20, "standard6"],
    ["7마", 20, "standard7"],
  ] as const)("마이티 %s는 %i개까지 남긴다", (_, most, preset) => {
    const seat = new FairGuestSeat({ ...common, rules: presetRules(preset) });
    expect(firstRefused(seat.releases, 60)).toBe(most);
  });

  it("하트는 20개까지 남긴다", () => {
    const seat = new HeartsGuestSeat({
      ...common,
      rules: WINDOWS_RULES,
      sendTo: () => {},
    });
    expect(firstRefused(seat.releases, 60)).toBe(20);
  });
});
