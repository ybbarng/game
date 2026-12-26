// @vitest-environment jsdom
/**
 * 게임 끝 검증이 실패한 온라인 게임의 복기: 저장과 거의 같은 때 무효로 정해져도 무효 표시가 남는다(첫 판에서 부정을 찾자마자
 * 방장이 나갈 때). IndexedDB는 jsdom에 없어, 요청을 받은 차례대로 하나씩 늦게 답하는 가짜를 쓴다
 */
import { beforeEach, describe, expect, it } from "vitest";

import { HOST_LEFT_UNREAD } from "@/net/audit-text";
import {
  noteRefusedAudit,
  settleOwnAudit,
  takeBackOwnAudit,
} from "@/net/own-audit";

import { type GameArchive, loadArchive, saveArchive } from "./archive";

const KEY = "online:room1#1";
const REASON = "보낸 열쇠가 약속과 달라요.";
const UNCHECKED =
  "손님1님 기기가 카드를 열어 주지 않아 1판을 확인하지 못했어요.";

const archive: GameArchive = {
  id: KEY,
  game: "hearts",
  mode: "online",
  startedAt: 1,
  updatedAt: 1,
  rules: {},
  seed: 7,
  log: [],
  seat: 1,
  seatNames: null,
  rounds: 1,
  over: false,
};

/** 저장소 하나짜리 가짜 IndexedDB */
function fakeIndexedDb() {
  const rows = new Map<string, unknown>();
  let turn = Promise.resolve();
  const answer = (work: () => unknown, after?: () => void) => {
    const request: { result?: unknown; onsuccess?: () => void } = {};
    turn = turn.then(() => {
      request.result = work();
      request.onsuccess?.();
      after?.();
    });
    return request;
  };
  const transaction = () => {
    const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
      objectStore: () => ({
        get: (id: string) => ask(() => rows.get(id)),
        getAll: () => ask(() => [...rows.values()]),
        put: (row: { id: string }) => ask(() => void rows.set(row.id, row)),
        delete: (id: string) => ask(() => void rows.delete(id)),
      }),
    };
    const ask = (work: () => unknown) => answer(work, () => tx.oncomplete?.());
    return tx;
  };
  return { open: () => answer(() => ({ transaction, close: () => {} })) };
}

beforeEach(() => {
  Object.assign(globalThis, { indexedDB: fakeIndexedDb() });
});

it("복기를 저장하는 사이 검증이 실패하면 저장이 끝난 뒤 무효 표시를 단다", async () => {
  const saved = saveArchive(archive);
  await settleOwnAudit(KEY, REASON);
  await saved;
  expect((await loadArchive(KEY))?.invalid).toBe(REASON);
});

it("무효로 정해지는 사이 다음 판을 저장해도 무효 표시가 지워지지 않는다", async () => {
  await saveArchive(archive);
  const settled = settleOwnAudit(KEY, REASON);
  await saveArchive({ ...archive, updatedAt: 2, rounds: 2 });
  await settled;
  expect(await loadArchive(KEY)).toMatchObject({ rounds: 2, invalid: REASON });
});

describe("나간 것으로 봤던 방장이 돌아오면", () => {
  const LEFT = `나: ${HOST_LEFT_UNREAD}`;

  it("그 까닭으로 단 무효 표시를 지운다", async () => {
    await saveArchive(archive);
    await settleOwnAudit(KEY, LEFT);
    expect((await loadArchive(KEY))?.invalid).toBe(LEFT);
    await takeBackOwnAudit(KEY);
    expect(await loadArchive(KEY)).toEqual(archive);
  });

  it("다시 확인한 결과가 실패면 그 까닭으로 바꾼다", async () => {
    await saveArchive(archive);
    await settleOwnAudit(KEY, LEFT);
    await settleOwnAudit(KEY, REASON);
    expect((await loadArchive(KEY))?.invalid).toBe(REASON);
  });

  it("다른 까닭의 무효 표시는 남는다", async () => {
    await saveArchive(archive);
    await settleOwnAudit(KEY, REASON);
    await settleOwnAudit(KEY, LEFT);
    await takeBackOwnAudit(KEY);
    expect((await loadArchive(KEY))?.invalid).toBe(REASON);
  });
});

it("끝까지 확인하지 못한 게임은 무효가 아니라 확인하지 못했다고 표시한다", async () => {
  await saveArchive(archive);
  const settled = settleOwnAudit(KEY, null, UNCHECKED);
  await saveArchive({ ...archive, updatedAt: 2, rounds: 2 });
  await settled;
  expect(await loadArchive(KEY)).toEqual({
    ...archive,
    updatedAt: 2,
    rounds: 2,
    unchecked: UNCHECKED,
  });
});

describe("방에 들어가지 못해 알린 결과는", () => {
  const LEFT = `나: ${HOST_LEFT_UNREAD}`;

  it("방장이 나간 것으로 봐서 단 무효 표시를 거두지 않는다", async () => {
    await saveArchive(archive);
    await settleOwnAudit(KEY, LEFT);
    await noteRefusedAudit(KEY, null, UNCHECKED);
    expect((await loadArchive(KEY))?.invalid).toBe(LEFT);
  });

  it("다시 앉아 게임을 끝까지 확인하면 그 결과로 바뀐다", async () => {
    await saveArchive(archive);
    await noteRefusedAudit(KEY, null, UNCHECKED);
    expect((await loadArchive(KEY))?.unchecked).toBe(UNCHECKED);
    await settleOwnAudit(KEY, null);
    expect(await loadArchive(KEY)).toEqual(archive);
  });
});
