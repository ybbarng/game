// @vitest-environment node
/** 새로고침한 방장에게 아직 다시 들어오지 않은 참가자는 대기실에 연결이 없다. 그 사람이 보낸 것은 마지막 연결로 알아본다 */
import { expect, it } from "vitest";

import type { AuditReport, LobbyState } from "./protocol";
import { openRoom, until } from "./start-room-fixture";

/** 철수와 영희가 앉은 방. 철수가 들은 검증 결과를 모으고, 방장이 영희의 연결을 바꿔 알리게 한다 */
async function openAway() {
  let tell = (lobby: LobbyState) => lobby;
  const room = await openRoom({ before: (lobby) => tell(lobby) });
  const { net, a } = room;
  const younghee = await room.join("b", "영희");
  const seat = younghee.seat as number;
  const heard: string[] = [];
  a.on("report", (r) => heard.push(r.name));
  return {
    net,
    younghee,
    heard,
    /** 방장이 영희 자리의 연결을 이렇게 알린다. `null`이면 아직 돌아오지 않았다 */
    async say(peerId: string | null) {
      tell = (lobby) => ({
        ...lobby,
        seats: lobby.seats.map((s) => {
          if (s.seat !== seat) return s;
          const { peerId: _, print: __, ...rest } = s;
          return peerId === null
            ? { ...rest, connected: false }
            : { ...rest, connected: true, peerId };
        }),
      });
      room.tellAgain();
      await until(
        () =>
          (a.lobby?.seats.find((s) => s.seat === seat)?.peerId ?? null) ===
          peerId,
      );
    },
    /** 이 연결이 영희 자리의 검증 결과를 철수에게 보낸다 */
    report(from: { send(message: unknown, to?: string): void }, name: string) {
      const report: AuditReport = { t: "auditReport", seat, name, ok: true };
      from.send(report, a.transport.selfId);
    },
  };
}

it("새로고침한 방장에게 아직 돌아오지 않은 참가자의 검증 결과도 받는다", async () => {
  const { younghee, heard, say, report } = await openAway();
  await say(null);
  report(younghee.transport, "영희");
  await until(() => heard.length > 0);
  expect(heard).toEqual(["영희"]);
});

it("돌아오지 않은 자리의 것이라고 해도 처음 보는 연결이 보낸 것은 버린다", async () => {
  const { net, younghee, heard, say, report } = await openAway();
  await say(null);
  report(net.join("stranger"), "모르는 사람");
  // 보낸 차례대로 닿으니, 영희의 것이 왔으면 앞의 것은 이미 버렸다
  report(younghee.transport, "영희");
  await until(() => heard.length > 0);
  expect(heard).toEqual(["영희"]);
});

it("그 자리에 새 연결이 들어오면 새 연결이 보낸 것만 받는다", async () => {
  const { net, younghee, heard, say, report } = await openAway();
  await say(null);
  const back = net.join("b-again");
  await say("b-again");
  report(younghee.transport, "옛 연결");
  report(back, "새 연결");
  await until(() => heard.length > 0);
  expect(heard).toEqual(["새 연결"]);
});
