// @vitest-environment jsdom
// 배우기 단원 중간 진도(2026-12-13 HQ 정함): 안 마친 단원은 마지막으로 본 쪽부터 잇고, 마치면 지운다.
import { afterEach, describe, expect, it } from "vitest";

import { createTutorialProgress, resumeStep } from "./progress";

let made = 0;
/** 시험마다 다른 저장 이름의 진행 기록(시험끼리 저장값을 나누지 않게) */
function freshName(): string {
  made += 1;
  return `resume-test-${made}-tutorial`;
}

/** 같은 저장 이름으로 새로 만들어 이 기기 저장소에서 읽은 진행 기록(페이지를 다시 연 것과 같다) */
async function reopen(name: string) {
  const store = createTutorialProgress(name);
  await store.persist.rehydrate();
  return store;
}

afterEach(() => localStorage.clear());

describe("배우기 단원 중간 진도", () => {
  it("단원 도중에 남긴 쪽은 다시 열어도 그 쪽부터 잇는다", async () => {
    const name = freshName();
    const before = await reopen(name);
    before.getState().saveStep("long", 7);

    const after = await reopen(name);
    expect(resumeStep(after.getState(), "long", 41)).toBe(7);
    expect(resumeStep(after.getState(), "other", 10)).toBe(0);
  });

  it("단원을 마치면 중간 진도를 지우고, 마친 단원은 다시 열면 처음부터 한다", async () => {
    const name = freshName();
    const store = await reopen(name);
    store.getState().saveStep("long", 40);
    store.getState().complete("long");
    expect(store.getState().resume).toEqual({});

    // 마친 단원을 다시 보다가 나가도 쪽을 남기지 않는다
    store.getState().saveStep("long", 5);
    const after = await reopen(name);
    expect(after.getState().completed).toEqual(["long"]);
    expect(resumeStep(after.getState(), "long", 41)).toBe(0);
  });

  it("마친 단원에 쪽 번호가 남아 있어도(기록이 어긋남) 처음부터 연다", async () => {
    const name = freshName();
    localStorage.setItem(
      name,
      JSON.stringify({
        state: { completed: ["long"], resume: { long: 9 } },
        version: 0,
      }),
    );
    const store = await reopen(name);
    expect(resumeStep(store.getState(), "long", 41)).toBe(0);
  });

  it("첫 쪽으로 돌아오면 남긴 쪽 번호를 지운다", async () => {
    const store = await reopen(freshName());
    store.getState().saveStep("a", 3);
    store.getState().saveStep("a", 0);
    expect(store.getState().resume).toEqual({});
  });

  it("남긴 쪽이 단원보다 길면(단원이 짧아짐) 처음부터 연다", async () => {
    const store = await reopen(freshName());
    store.getState().saveStep("a", 12);
    expect(resumeStep(store.getState(), "a", 12)).toBe(0);
    expect(resumeStep(store.getState(), "a", 13)).toBe(12);
  });

  it("옛 기록(마친 단원만 있음)도 그대로 읽히고, 그 위에 쪽을 남길 수 있다", async () => {
    const name = freshName();
    localStorage.setItem(
      name,
      JSON.stringify({ state: { completed: ["intro"] }, version: 0 }),
    );
    const store = await reopen(name);
    expect(store.getState().completed).toEqual(["intro"]);
    expect(store.getState().resume).toEqual({});
    expect(resumeStep(store.getState(), "intro", 5)).toBe(0);

    store.getState().saveStep("next", 2);
    const after = await reopen(name);
    expect(after.getState().completed).toEqual(["intro"]);
    expect(resumeStep(after.getState(), "next", 5)).toBe(2);
  });

  it("모양이 틀린 쪽 번호는 읽을 때 버린다", async () => {
    const name = freshName();
    localStorage.setItem(
      name,
      JSON.stringify({
        state: {
          completed: [],
          resume: { a: 3, b: -1, c: 1.5, d: "4", e: 0 },
        },
        version: 0,
      }),
    );
    const store = await reopen(name);
    expect(store.getState().resume).toEqual({ a: 3 });

    localStorage.setItem(
      name,
      JSON.stringify({ state: { completed: [], resume: null }, version: 0 }),
    );
    const broken = await reopen(name);
    expect(broken.getState().resume).toEqual({});
    broken.getState().saveStep("a", 1);
    expect(broken.getState().resume).toEqual({ a: 1 });
  });
});
