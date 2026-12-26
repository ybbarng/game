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

beforeEach(() => localStorage.clear());

describe("한 게임의 기록은 하나다", () => {
  const UNSEEN = { unchecked: "게임의 끝을 확인하지 못했어요." };

  it("방에 들어가지 못할 때마다 같은 결과를 알려도 하나만 남는다", () => {
    recordAudit(ROOM, OTHER, {}, true);
    recordAudit(`${ROOM}:2`, null);
    recordAudit(ROOM, OTHER, {}, true);
    expect(loadAuditHistory()).toMatchObject([
      { room: `${ROOM}:2` },
      { room: ROOM, ok: false, failures: [OTHER] },
    ]);
  });

  it("들어가지 못해 알린 결과는 앞서 확인한 결과를 바꾸지 않는다", () => {
    recordAudit(ROOM, null);
    recordAudit(ROOM, null, UNSEEN, true);
    expect(loadAuditHistory()[0]).not.toHaveProperty("unchecked");
  });

  it("확인하지 못했던 게임을 끝까지 확인하면 그 결과로 바꾼다", () => {
    recordAudit(ROOM, null, UNSEEN, true);
    recordAudit(ROOM, null);
    expect(loadAuditHistory()).toHaveLength(1);
    expect(loadAuditHistory()[0]).not.toHaveProperty("unchecked");
  });
});

describe("나간 것으로 봤던 방장이 돌아오면", () => {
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
