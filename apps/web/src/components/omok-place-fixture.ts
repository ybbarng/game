import type { Action, OmokView } from "@game/omok-engine";
import { expect } from "vitest";

interface Side {
  current(): OmokView;
  submit(action: Action): unknown;
}

/**
 * 시험 도우미: 참가자가 직접 한 수 둔다. 방장 차례면 방장이 먼저 둔다. 참가자가 끊긴 동안 컴퓨터가 수를 대신 뒀을 수 있고,
 * 컴퓨터만 둔 판은 내 기록에 넣지 않아서(`stats/checked.ts`), 기록을 보는 시험은 돌아온 뒤 한 수를 둔다
 */
export async function guestPlaces(
  host: Side,
  guest: Side,
  until: (condition: () => boolean, what: string) => Promise<void>,
): Promise<void> {
  const empty = () => host.current().board.indexOf(0);
  const turn = (side: Side) => side.current().decision?.kind === "place";
  if (turn(host))
    expect(host.submit({ type: "place", at: empty() })).toMatchObject({
      ok: true,
    });
  await until(() => turn(guest), "참가자 차례");
  const before = host.current().moves.length;
  guest.submit({ type: "place", at: empty() });
  await until(
    () => host.current().moves.length === before + 1,
    "참가자가 둔 수",
  );
}
