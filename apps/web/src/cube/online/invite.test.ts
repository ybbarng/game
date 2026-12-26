// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { cubeInviteUrl, invitedHost, roomKey } from "./invite";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

const hostOf = (url: string) => invitedHost(new URL(url).search);

describe("큐브 대결 초대 링크", () => {
  it("방 열쇠를 탭에 남긴 방장은 연결마다 증명한다고 싣고, 새로 고쳐도 같은 지문이다", async () => {
    const first = await roomKey("room");
    const again = await roomKey("room");
    expect(again.hostKey?.fingerprint).toBe(first.hostKey?.fingerprint);
    for (const key of [first, again]) {
      const url = cubeInviteUrl("room", {
        device: "h",
        hostKeyFingerprint: key.hostKey?.fingerprint,
        hostKeyKept: key.hostKeyKept === true,
      });
      expect(hostOf(url)).toEqual({
        hostId: "h",
        hostFingerprint: first.hostKey?.fingerprint,
        hostProves: true,
      });
    }
  });

  it("방 열쇠를 남기지 못한 방장은 그 표시를 싣지 않는다", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("가득 참", "QuotaExceededError");
    });
    const key = await roomKey("room");
    expect(key.hostKey).toBeDefined();
    const url = cubeInviteUrl("room", {
      device: "h",
      hostKeyFingerprint: key.hostKey?.fingerprint,
      hostKeyKept: key.hostKeyKept === true,
    });
    expect(hostOf(url)).toEqual({
      hostId: "h",
      hostFingerprint: key.hostKey?.fingerprint,
    });
  });

  it("방 코드만 든 주소에는 방장이 없다", () => {
    expect(invitedHost("?room=abcd")).toEqual({});
  });
});
