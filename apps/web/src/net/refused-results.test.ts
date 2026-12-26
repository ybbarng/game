// @vitest-environment node
// 게임을 하다 새로고침한 참가자가 듣는 결과의 표: 그때까지 알린 결과마다, 자리를 잃는 길마다
import { describe, expect, it } from "vitest";

import { HOST_LEFT_UNREAD } from "./audit-text";
import {
  type AuditAbout,
  type GuestRoom,
  LEFT_MIDWAY,
  OTHER_GAME_ROOM,
  START_UNHEARD,
  UNSEEN,
} from "./guest-room";
import type { HostMessage } from "./protocol";
import type { StartFacts } from "./start-facts";
import { inside, openRoom, type StartRoom, until } from "./start-room-fixture";

interface Tab {
  guest: GuestRoom;
  /** 들은 결과(까닭의 글)와 그 게임의 번호. 문제없음은 null */
  told: [string | null, AuditAbout["gameNo"]][];
  /** 자리를 잃은 까닭 */
  ends: string[];
  /** 탭에 남긴 시작 */
  facts: StartFacts | null | undefined;
}

function open(guest: GuestRoom, facts: Tab["facts"] = null): Tab {
  const tab: Tab = { guest, told: [], ends: [], facts };
  guest.on("seat", () => {
    tab.facts = structuredClone(guest.keptStart);
  });
  guest.on("audit", (result, _, { gameNo }) =>
    tab.told.push([
      result.ok
        ? result.midway
          ? "도중 끝"
          : (result.unchecked ?? null)
        : result.reason,
      gameNo,
    ]),
  );
  guest.on("full", () => tab.ends.push("자리 없음"));
  guest.on("kicked", () => tab.ends.push("내보냄"));
  guest.on("rejected", (why) => tab.ends.push(why));
  guest.on("hostLeft", () => tab.ends.push("방장 나감"));
  return tab;
}

let tabs = 0;
function reload(room: StartRoom, { guest, facts }: Tab): Tab {
  const { token, secret } = guest;
  guest.transport.leave();
  const kept = facts === undefined ? {} : { startFacts: facts };
  return open(room.sit(`tab-${++tabs}`, { token, secret, ...kept }), facts);
}

const loseSeats = (room: StartRoom) => inside(room.host).guests.clear();

async function refused(room: StartRoom, from: Tab): Promise<Tab> {
  loseSeats(room);
  const tab = reload(room, from);
  await until(() => tab.ends.length > 0);
  return tab;
}

async function loseHost(room: StartRoom, tab: Tab) {
  room.net.disconnect("host");
  await until(() => {
    room.clock.advance(1_000);
    return tab.ends.includes("방장 나감");
  });
  room.net.reconnect("host");
}

const HIDDEN_KICK = "방장이 판 끝 기록을 공개하지 않고 나를 내보냈어요.";

/** 첫 게임의 결과로 이것까지 알렸다 */
const TOLD = {
  없음: async (_: StartRoom, tab: Tab) => tab,
  중립: refused,
  "도중 끝": async (room, tab) => {
    await room.host.finish();
    await until(() => tab.told.length > 0);
    return tab;
  },
  실패: async (room, tab) => {
    room.host.transport.send({ t: "kicked" } as HostMessage, "a");
    await until(() => tab.told.length > 0);
    return tab;
  },
  "방장 나감": async (room, tab) => {
    await loseHost(room, tab);
    return tab;
  },
  문제없음: async (room, tab) => {
    await room.end();
    await until(() => tab.facts?.over === true);
    return tab;
  },
} satisfies Record<string, (room: StartRoom, tab: Tab) => Promise<Tab>>;
type Told = keyof typeof TOLD;

/** 다시 이어졌고 아직 화면은 받지 않았다 */
async function greeted(
  room: StartRoom,
  from: Tab,
  before: Partial<{ startUnheard: boolean }> = {},
): Promise<Tab> {
  const { transport } = room.host;
  const send = transport.send.bind(transport);
  transport.send = (message, to) => {
    const { t } = message as HostMessage;
    if (["welcome", "lobby", "full", "rematch"].includes(t)) send(message, to);
  };
  const tab = reload(room, from);
  Object.assign(tab.guest, before);
  await until(() => tab.guest.lobby !== null);
  return tab;
}

/** 새로고침한 뒤 자리를 잃는 길 */
const LOST = {
  "자리 없음": refused,
  내보냄: async (room, from) => {
    const [seat] = [...inside(room.host).guests.values()] as unknown as {
      token: string;
    }[];
    const { kickedTokens } = room.host as unknown as {
      kickedTokens: Set<string>;
    };
    kickedTokens.add(seat?.token ?? (from.guest.token as string));
    const tab = await refused(room, from);
    kickedTokens.clear();
    return tab;
  },
  "다른 게임": async (room, from) => {
    const lobby = room.host.lobby.bind(room.host);
    Object.assign(room.host, { lobby: () => ({ ...lobby(), game: "hearts" }) });
    const tab = reload(room, from);
    await until(() => tab.ends.includes(OTHER_GAME_ROOM));
    return tab;
  },
  "방장이 나감": async (room, from) => {
    const tab = await greeted(room, from);
    await loseHost(room, tab);
    return tab;
  },
  "새 자리": async (room, from) => {
    const host = inside(room.host);
    const welcome = host.welcome.bind(room.host);
    host.gameNo = 2;
    host.welcome = (peerId, seat, _, nonce) =>
      welcome(peerId, seat, "0123456789abcdef01234567", nonce);
    return greeted(room, from);
  },
  "한 판 더": async (room, from) => {
    const tab = await greeted(room, from);
    let moved = false;
    tab.guest.on("rematch", () => {
      moved = true;
    });
    room.host.transport.send({ t: "rematch", gameNo: 2 } as HostMessage);
    await until(() => moved);
    return tab;
  },
} satisfies Record<string, (room: StartRoom, from: Tab) => Promise<Tab>>;
type Lost = keyof typeof LOST;

const NO_END = "방장이 판 끝 기록을 공개하지 않고 새 게임을 시작했어요.";
const KICKED_MIDWAY = "방장이 끝나지 않은 게임을 두고 나를 내보냈어요.";
const OTHER_MIDWAY = "방장이 끝나지 않은 게임을 두고 다른 게임을 시작했어요.";

/** 자리를 잃는 길마다: 그때 듣는 결과, 그 뒤 또 새로고침해 자리가 없을 때 보이는 결과. null이면 없다 */
const TABLE: Record<Told, Record<Lost, [string | null, string | null]>> = {
  없음: {
    "자리 없음": [UNSEEN, UNSEEN],
    내보냄: [UNSEEN, UNSEEN],
    "다른 게임": [UNSEEN, UNSEEN],
    "방장이 나감": [null, UNSEEN],
    "새 자리": [null, UNSEEN],
    "한 판 더": [NO_END, NO_END],
  },
  중립: {
    "자리 없음": [UNSEEN, UNSEEN],
    내보냄: [UNSEEN, UNSEEN],
    "다른 게임": [UNSEEN, UNSEEN],
    "방장이 나감": [null, UNSEEN],
    "새 자리": [null, UNSEEN],
    "한 판 더": [NO_END, NO_END],
  },
  "도중 끝": {
    "자리 없음": [LEFT_MIDWAY, LEFT_MIDWAY],
    내보냄: [KICKED_MIDWAY, KICKED_MIDWAY],
    "다른 게임": [OTHER_MIDWAY, OTHER_MIDWAY],
    "방장이 나감": [null, LEFT_MIDWAY],
    "새 자리": [LEFT_MIDWAY, LEFT_MIDWAY],
    "한 판 더": [LEFT_MIDWAY, LEFT_MIDWAY],
  },
  실패: {
    "자리 없음": [HIDDEN_KICK, HIDDEN_KICK],
    내보냄: [HIDDEN_KICK, HIDDEN_KICK],
    "다른 게임": [HIDDEN_KICK, HIDDEN_KICK],
    "방장이 나감": [null, HIDDEN_KICK],
    "새 자리": [null, HIDDEN_KICK],
    "한 판 더": [HIDDEN_KICK, HIDDEN_KICK],
  },
  "방장 나감": {
    "자리 없음": [HOST_LEFT_UNREAD, HOST_LEFT_UNREAD],
    내보냄: [HOST_LEFT_UNREAD, HOST_LEFT_UNREAD],
    "다른 게임": [HOST_LEFT_UNREAD, HOST_LEFT_UNREAD],
    "방장이 나감": [null, HOST_LEFT_UNREAD],
    "새 자리": [null, HOST_LEFT_UNREAD],
    "한 판 더": [NO_END, NO_END],
  },
  문제없음: {
    "자리 없음": [null, null],
    내보냄: [null, null],
    "다른 게임": [null, null],
    "방장이 나감": [null, null],
    "새 자리": [null, null],
    "한 판 더": [null, null],
  },
};

const CELLS = Object.entries(TABLE).flatMap(([told, paths]) =>
  Object.entries(paths).map(([lost, results]) => ({
    told: told as Told,
    lost: lost as Lost,
    results,
  })),
);

it.each(CELLS)(
  "앞서 알린 결과 $told → $lost: 그 게임의 결과를 새로고침해도 같게 알린다",
  async ({ told, lost, results }) => {
    const room = await openRoom();
    const first = open(room.a);
    await room.start();
    // 자리를 잊게 해도 자리를 되찾는 길에서는 다시 안다
    const seats = [...inside(room.host).guests];
    const before = await TOLD[told](room, first);
    for (const [seat, guest] of seats)
      inside(room.host).guests.set(seat, guest);
    const after = await LOST[lost](room, before);
    // 다른 게임의 방이었으면 되돌린다
    Reflect.deleteProperty(room.host, "lobby");
    const again = await refused(room, after);
    expect([after.told, again.told]).toEqual(
      results.map((text) => (text === null ? [] : [[text, 1]])),
    );
  },
);

describe("시작만 듣고 빠진 게임은", () => {
  /** 시작을 듣고 첫 화면을 받기 전에 끊겨, 새 자리에서 다음 게임을 기다린다. `clean`이면 그 앞 게임은 끝까지 봤다 */
  async function waiting(clean: boolean, before = {}) {
    const room = await openRoom();
    let tab = open(room.a);
    await room.start();
    await room.end();
    await until(() => tab.facts?.over === true);
    const facts = tab.facts as StartFacts;
    const { over: _, begun: _b, shown: _s, ...heard } = facts;
    if (!clean) {
      // 첫 게임에서 빠진 탭: 결과를 들은 적이 없다
      tab = open(
        room.sit("first", { token: tab.guest.token, secret: tab.guest.secret }),
        heard,
      );
      (
        tab.guest as unknown as { fairStore: { clear(): void } }
      ).fairStore.clear();
    } else tab.facts = { ...heard, gameNo: 2 };
    const host = inside(room.host);
    const welcome = host.welcome.bind(room.host);
    host.gameNo = clean ? 3 : 2;
    host.welcome = (peerId, seat, _, nonce) =>
      welcome(peerId, seat, "0123456789abcdef01234567", nonce);
    return { room, tab: await greeted(room, tab, before) };
  }

  it("그 앞에 확인하지 못한 게임이 있었으면, 거절될 때 그 게임을 알린다", async () => {
    const { room, tab } = await waiting(false, { startUnheard: true });
    const again = await refused(room, tab);
    expect([tab.told, again.told]).toEqual([[], [[START_UNHEARD, null]]]);
  });

  it("앞 게임에서 알린 실패가 있으면, 거절될 때 그 게임의 결과로 다시 보인다", async () => {
    const room = await openRoom();
    const tab = open(room.a);
    await room.start();
    const { begun: _, shown: _s, ...heard } = tab.facts as StartFacts;
    await TOLD.실패(room, tab);
    tab.facts = { ...heard, gameNo: 2 };
    const again = await refused(room, tab);
    expect(again.told).toEqual([[HIDDEN_KICK, 1]]);
  });

  it.each([
    ["첫 게임이면", false],
    ["앞 게임을 문제없이 마쳤으면", true],
  ])("%s, 새 자리에서 기다리다 거절돼도 결과가 없다", async (_, clean) => {
    const { room, tab } = await waiting(clean);
    const again = await refused(room, tab);
    const last = await refused(room, again);
    expect([tab.told, again.told, last.told]).toEqual([[], [], []]);
  });
});

it("새로고침한 뒤의 복기와 결과를 시작할 때 들은 게임의 번호로 알린다", async () => {
  const room = await openRoom();
  const tab = open(room.a);
  await room.start();
  await room.end();
  await room.host.rematch();
  await until(() => room.a.match !== null && tab.facts?.gameNo === 2);
  inside(room.host).gameNo = 1;
  const again = reload(room, tab);
  const archived: number[] = [];
  again.guest.on("archive", (_, gameNo) => archived.push(gameNo));
  await until(() => again.guest.match !== null);
  expect(again.guest.gameNo).toBe(1);
  room.host.abandon();
  await until(() => again.told.length > 0);
  expect([again.told, archived]).toEqual([[[null, 2]], [2]]);
});

it("시작할 때 들은 값이 사라졌으면, 어느 게임인지 모르는 채로 알린다", async () => {
  const room = await openRoom();
  const tab = open(room.a);
  await room.start();
  tab.facts = undefined;
  const again = await refused(room, tab);
  expect(again.told).toEqual([[START_UNHEARD, null]]);
});
