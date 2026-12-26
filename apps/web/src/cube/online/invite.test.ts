// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { cubeInviteUrl, invitedHost, roomKey } from "./invite";

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

const hostOf = (url: string) => invitedHost(new URL(url).search);

describe("큐브 대결 초대 링크", () => {
  it("방장은 연결마다 증명한다고 싣고, 새로 고쳐도 같은 지문이다", async () => {
    const first = await roomKey("room");
    const again = await roomKey("room");
    expect(again.hostKey?.fingerprint).toBe(first.hostKey?.fingerprint);
    for (const key of [first, again]) {
      const url = cubeInviteUrl("room", {
        device: "h",
        hostKeyFingerprint: key.hostKey?.fingerprint,
      });
      expect(hostOf(url)).toEqual({
        hostId: "h",
        hostFingerprint: first.hostKey?.fingerprint,
        hostProves: true,
      });
    }
  });

  it("저장소가 막힌 탭의 방장도 방 열쇠를 만들어 연다", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("가득 참", "QuotaExceededError");
    });
    const { hostKey, kept } = await roomKey("room");
    expect(hostKey?.fingerprint).toMatch(/^[\w-]{20,}$/);
    expect(kept).toBe(false);
  });

  it.each(["2", "3"])("p=%s 링크의 방장은 연결마다 증명한다", (p) => {
    expect(invitedHost(`?room=abcd&k=h&f=test-print&p=${p}`)).toEqual({
      hostId: "h",
      hostFingerprint: "test-print",
      hostProves: true,
    });
  });

  it("방 코드만 든 주소에는 방장이 없다", () => {
    expect(invitedHost("?room=abcd")).toEqual({});
  });
});
