// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import {
  loadAuditHistory,
  recordAudit,
  takeBackHostLeft,
} from "./audit-history";
import { HOST_LEFT_UNREAD } from "./audit-text";

const ROOM = "k3f9a2";
const LEFT = `나: ${HOST_LEFT_UNREAD}`;
const OTHER = "나: 기록 속 내 행동이 내가 보낸 것과 달라요.";

describe("나간 것으로 봤던 방장이 돌아오면", () => {
  beforeEach(() => localStorage.clear());

  it("그 게임은 아직 결과가 없는 게임으로 되돌린다", () => {
    recordAudit(`${ROOM}:2`, null);
    recordAudit(ROOM, LEFT);
    takeBackHostLeft(ROOM);
    expect(loadAuditHistory().map((r) => r.room)).toEqual([`${ROOM}:2`]);
  });

  it("다른 까닭의 실패는 남긴다", () => {
    recordAudit(ROOM, OTHER);
    recordAudit(ROOM, LEFT);
    takeBackHostLeft(ROOM);
    expect(loadAuditHistory()).toMatchObject([
      { room: ROOM, ok: false, failures: [OTHER] },
    ]);
  });
});
