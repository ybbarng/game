// @vitest-environment node
/**
 * 나이롱뽕 암호화방: 「뽕」이 늦게 닿아 정직한 방장이 거절했다. 시간이 끝났거나, 다른 사람이 먼저 두었거나, 끊겼다 이어진
 * 경우다. 게임 끝 검증은 방장을 짚지 않고(net/rejection.ts), 방장도 늦은 「뽕」을 부정으로 보지 않는다
 */
import { describe, expect, it } from "vitest";

import { holdsFromHost, losesUntilBack } from "@/net/unopened-round-fixture";

import { type AnyHost, until } from "./fair-room-fixture";
import { playLatePpong } from "./nyrongppong-late-ppong-fixture";

const isCall = (m: Record<string, unknown>) =>
  (m.action as { type?: unknown } | undefined)?.type === "call";

/** 예전 화면의 방장: 대기실 소식에 약속 번호(`unsaid`)가, 거절에 기록 길이와 까닭이 없다 */
function rejectsAsOldHost(host: AnyHost, unsaid = ["roomPlan"]): void {
  const { transport } = host as unknown as {
    transport: { send(message: unknown, to?: string): void };
  };
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const m = message as { t?: string; lobby?: object };
    if (m.t === "rejected") {
      const { at: _, why: _why, ...old } = m as { at?: number; why?: string };
      return send(old, to);
    }
    if (!m.lobby) return send(message, to);
    const lobby = Object.entries(m.lobby).filter(([k]) => !unsaid.includes(k));
    send({ ...m, lobby: Object.fromEntries(lobby) }, to);
  };
}

/** 「뽕」을 보낸 뒤 기록에 `after` 행동이 들어간 다음에야 「뽕」이 방장에게 닿은 게임의 검증 결과 */
async function lateAfter(
  after: "timeout" | "continue",
  change: (host: AnyHost) => void = () => {},
) {
  let line = { count: () => 0, release: () => {} };
  let sentAt = 0;
  let room: AnyHost | null = null;
  let rejected = 0;
  const { host, guest, audits, incidents } = await playLatePpong(
    (g, h) => {
      room = h;
      change(h);
      g.on("rejected", () => rejected++);
      line = holdsFromHost(g, (m) => {
        if (!isCall(m)) return false;
        sentAt = h.match?.actionLog().length ?? 0;
        return true;
      });
      return line;
    },
    (roundOver) => {
      const since = (room?.match?.actionLog() ?? []).slice(sentAt);
      if (
        line.count() > 0 &&
        since.some((e) => (e.action as { type?: unknown }).type === after)
      )
        line.release();
      return roundOver && rejected > 0;
    },
  );
  expect(rejected).toBe(1);
  // 거절을 남겨 두고도(따져 보고도) 짚지 않는다
  expect(guest.match?.rejections).toHaveLength(1);
  host.abandon();
  await until(() => audits.length > 0, "게임 끝 검증");
  return { audits, incidents };
}

describe("나이롱뽕 암호화방: 정직한 방장이 늦은 「뽕」을 거절하기", () => {
  it("시간이 끝난 뒤에 닿은 「뽕」의 거절은 짚지 않는다", async () => {
    expect(await lateAfter("timeout")).toEqual({
      audits: [{ ok: true }],
      incidents: [],
    });
  });

  it("예전 화면의 방장이 거절했으면 짚지 않고 확인하지 못했다고 한다", async () => {
    expect(await lateAfter("timeout", rejectsAsOldHost)).toEqual({
      audits: [
        {
          ok: true,
          unchecked:
            "방장 화면이 예전 것이라, 방장이 내 행동을 맞게 거절했는지 확인하지 못했어요.",
        },
      ],
      incidents: [],
    });
  });

  it("컴퓨터 수도 확인하지 못했으면 두 까닭을 모두 알린다", async () => {
    const { audits } = await lateAfter("timeout", (host) =>
      rejectsAsOldHost(host, ["roomPlan", "botLevel"]),
    );
    expect(audits).toEqual([
      {
        ok: true,
        unchecked:
          "방장 화면이 예전 것이라, 방장이 내 행동을 맞게 거절했는지 확인하지 못했어요. 방장이 컴퓨터 단계를 알리지 않아 컴퓨터 수는 확인하지 못했어요.",
      },
    ]);
  });

  // 이 「뽕」을 놓치면 판이 끝난다. 다음에 다른 사람이 하는 행동은 「다음 판」이다
  it("다른 사람의 행동이 먼저 들어간 뒤에 닿은 「뽕」의 거절은 짚지 않는다", async () => {
    expect(await lateAfter("continue")).toEqual({
      audits: [{ ok: true }],
      incidents: [],
    });
  });

  it("끊긴 사이 시간이 끝나, 이어진 뒤 다시 보낸 「뽕」의 거절은 짚지 않는다", async () => {
    let line = { count: () => 0, back: () => {} };
    let rejected = 0;
    const { net, host, audits, incidents } = await playLatePpong((g) => {
      g.on("rejected", () => rejected++);
      line = losesUntilBack(g, isCall);
      return line;
    });
    net.disconnect("g0");
    await until(() => host.lobby().seats[1]?.connected === false, "끊김");
    line.back();
    net.reconnect("g0");
    await until(() => rejected > 0, "거절");
    host.abandon();
    await until(() => audits.length > 0, "게임 끝 검증");
    expect(audits).toEqual([{ ok: true }]);
    expect(incidents).toEqual([]);
  });
});
