// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const prepareGroup = vi.fn(async () => ({}));
vi.mock("@game/fair-play/group", () => ({ prepareGroup }));
vi.mock("@/stats/track", () => ({ track: vi.fn() }));
vi.mock("./transport", () => ({ joinBroadcast: vi.fn(() => ({})) }));

const { loadSeatToken, openTransport, saveSeatToken } = await import(
  "./session"
);

const context = { role: "host", game: "omok" } as const;

describe("openTransport: 멘탈 포커 잠그기 군은 쓰는 방에서만 준비한다", () => {
  beforeEach(() => {
    prepareGroup.mockClear();
    window.history.replaceState(null, "", "/omok?net=local");
  });

  it("판 게임 방(멘탈 포커 판 없음)은 군을 준비하지 않는다", async () => {
    await openTransport("ROOM", context, { mentalPoker: false, pressedAt: 0 });
    expect(prepareGroup).not.toHaveBeenCalled();
  });

  it("카드 게임 방은 연결 전에 r255 군을 준비한다", async () => {
    await openTransport(
      "ROOM",
      { ...context, game: "mighty" },
      { mentalPoker: true, pressedAt: 0 },
    );
    expect(prepareGroup.mock.calls).toEqual([["r255"]]);
  });
});

describe("새로고침한 참가자가 탭에 남긴 자리", () => {
  const seat = {
    token: "3f9c1a7be2d04c58a6b1",
    secret: "0123456789abcdef0123456789abcdef",
    startFacts: null,
    host: "ab12cd34",
  };
  beforeEach(() => {
    sessionStorage.clear();
    saveSeatToken("k3m9x2", seat);
  });

  it("같은 방장의 방이면 되찾는다", () => {
    expect(loadSeatToken("k3m9x2", "ab12cd34")).toEqual(seat);
  });

  it("방 코드가 같아도 방장이 다르면 지우고 새 손님으로 들어간다", () => {
    expect(loadSeatToken("k3m9x2", "ef56ab78")).toBeNull();
    expect(loadSeatToken("k3m9x2", "ab12cd34")).toBeNull();
  });
});

/**
 * 판 게임 방 묶음에 멘탈 포커 기기·증명과 libsodium이 실리지 않게(docs/54 4절), 모든 방이 싣는 코드는
 * `@game/fair-play` 묶음(index)에서 형(type)만 부른다. 값(시계 등)은 작은 진입점(`/clock`)에서 부른다
 */
const ROOM_SOURCES = import.meta.glob(
  [
    "./session.ts",
    "./host-room.ts",
    "./guest-room.ts",
    "./p2p-transport.ts",
    "./room-transport.ts",
    "./send-queue.ts",
    "./protocol.ts",
    "./fair-table.ts",
    "./diag.ts",
    "../components/RoomScreen.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

/** `@game/fair-play`(index)에서 값으로 부르는 이름 목록 */
function valueImportsFromIndex(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(
    /import\s+(type\s+)?\{([^}]*)\}\s*from\s*"@game\/fair-play"/g,
  )) {
    if (m[1]) continue;
    for (const part of (m[2] ?? "").split(",")) {
      const name = part.trim();
      if (name && !name.startsWith("type ")) names.push(name);
    }
  }
  return names;
}

describe("모든 방이 싣는 코드는 멘탈 포커 묶음에서 값을 부르지 않는다", () => {
  it("검사할 파일을 모두 읽었다", () => {
    expect(Object.keys(ROOM_SOURCES)).toHaveLength(10);
  });

  for (const [file, source] of Object.entries(ROOM_SOURCES))
    it(file, () => {
      expect(valueImportsFromIndex(source)).toEqual([]);
    });

  it("검사기는 값 import를 찾아낸다", () => {
    expect(
      valueImportsFromIndex(
        'import { type Clock, realClock } from "@game/fair-play";',
      ),
    ).toEqual(["realClock"]);
  });
});
