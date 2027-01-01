// @vitest-environment node
/** 방에서 들은 외침 발표의 순서 확인: 견줄 수 있는 외침의 순서는 함께 온 다른 외침과 상관없이 본다 */
import { expect, it } from "vitest";

import { until } from "@/hwatu/fair-room-fixture";
import type { ClaimsResolved } from "@/net/claim";
import type { Transport } from "@/net/transport";

import { gathered, startOnecard, stateOf } from "./brink-fixture";

const WRONG_ORDER = "방장 발표의 순서가 반응 시간 겨루기 순서와 달라요.";

/** 발표에 방장이 아직 나오지 않은 판의 외침을 하나 더한다 */
const withNextBoard = (r: ClaimsResolved): ClaimsResolved => {
  const at = r.entries.findIndex((e) => e.claim.seat === 0);
  const own = r.entries[at];
  if (!own || !r.race) throw new Error("방장의 외침이 없다");
  const claim = {
    ...own.claim,
    claimId: `${own.claim.claimId}-next`,
    seen: r.at + 1,
  };
  return {
    ...r,
    entries: [
      ...r.entries,
      { claim, outcome: { status: "ignored", reason: "future" } },
    ],
    race: { rt: [...r.race.rt, r.race.rt[at] as number] },
  };
};
const reversed = (r: ClaimsResolved): ClaimsResolved => ({
  ...r,
  entries: [...r.entries].reverse(),
  race: { rt: [...(r.race?.rt ?? [])].reverse() },
});

it.each([
  ["암호화방, 순서가 맞으면 아무 말이 없다", false, false],
  ["암호화방, 순서가 다르면 방장의 이름이 나온다", false, true],
  ["일반방, 순서가 맞으면 아무 말이 없다", true, false],
  ["일반방, 순서가 다르면 방장의 이름이 나온다", true, true],
])(
  "아직 나오지 않은 판의 외침이 함께 발표돼도 순서를 본다: %s",
  async (_what, plain, wrong) => {
    const room = await startOnecard({ bankrupt: true, plain });
    const { host, guest, clock, incidents } = room;
    const { transport } = host as unknown as { transport: Transport };
    const send = transport.send.bind(transport);
    let announced = 0;
    transport.send = (message, ...to) => {
      const m = message as ClaimsResolved;
      if (m.kind !== "claims-resolved") return send(message, ...to);
      announced++;
      send(withNextBoard(wrong ? reversed(m) : m), ...to);
    };
    const seen = stateOf(host).turnNo;
    await until(() => guest.claims?.latestSeen() === seen, "같은 판");
    // 참가자가 방장보다 100ms 먼저 누른다
    clock.advance(200);
    guest.claims?.claim({}, { seen, rtMs: 200 });
    clock.advance(100);
    host.claims?.claim({}, { seen, rtMs: 300 });
    await gathered(room);
    expect(announced).toBe(1);
    // 참가자가 낸 이의는 방장 화면에도 뜬다
    const told = new Set(incidents.map((i) => `${i.seat}:${i.reason}`));
    expect([...told]).toEqual(wrong ? [`0:${WRONG_ORDER}`] : []);
  },
);
