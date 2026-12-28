/** 새로고침한 기기는 방장에게 들은 걸음과 말을 전에 들은 것과 견준다 */
import { describe, expect, it } from "vitest";

import { HeardSteps } from "./heard-steps";
import { HOST_CHANGED_STEPS, UNDONE_DIFFERS } from "./key-release";
import { type KeptHeard, UndoneWatch } from "./undone-watch";

const past = (...events: string[]) => events.map((e) => ({ events: [e] }));

function watch(host: string | null, heard?: KeptHeard) {
  const steps = new HeardSteps();
  const found: unknown[] = [];
  const device = { sealed: false, seal: () => (device.sealed = true) };
  const made = new UndoneWatch({
    steps,
    device: device as never,
    incident: (incident) => found.push(incident),
    hostLink: () => host,
    heard,
  });
  return { steps, watch: made, found, device };
}

/** 첫 화면과 a·b·c 걸음, 더미 카드 하나의 주인을 듣고 남긴 것 */
function kept(): KeptHeard {
  const { steps, watch: before } = watch("host");
  for (const e of ["first", "a", "b", "c"]) steps.repeats([e]);
  before.differs("deck:1:3", [2, null]);
  return JSON.parse(JSON.stringify(before.kept));
}

/** 새로고침한 뒤 `host` 연결의 방장이 이 걸음들을 알린다 */
function hears(host: string | null, ...events: string[]) {
  const back = watch(host, kept());
  const fresh = back.steps.past(past(...events));
  back.watch.checkSteps();
  return { ...back, fresh };
}

describe("걸음", () => {
  it("전과 같으면 처음부터 다시 처리한다", () => {
    const { fresh, found, steps } = hears(
      "host-2",
      "first",
      "a",
      "b",
      "c",
      "d",
    );
    expect(fresh).toEqual(past("first", "a", "b", "c", "d"));
    expect(found).toEqual([]);
    expect(steps.repeats(["e"])).toBe(false);
  });

  it("앞으로 돌아간 방장이 이어서 알린 걸음도 견준다", () => {
    const { steps, watch: back, found } = hears("host-2", "first", "a");
    steps.repeats(["b"]);
    back.checkSteps();
    expect(found).toEqual([]);
    steps.repeats(["other"]);
    back.checkSteps();
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  });

  it("새 연결의 방장이 다르게 알리면 처리하지 않고 이름 없이 멈춘다", () => {
    const { fresh, found, device, steps } = hears(
      "host-2",
      "first",
      "a",
      "x",
      "c",
    );
    expect(fresh).toEqual([]);
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
    expect(device.sealed).toBe(true);
    expect(steps.standing).toBe(2);
  });

  it("전과 같은 연결의 방장이 다르게 알리면 방장을 짚으며 멈춘다", () => {
    const { found, device } = hears("host", "first", "a", "x", "c");
    expect(found).toEqual([{ seat: 0, reason: HOST_CHANGED_STEPS }]);
    expect(device.sealed).toBe(true);
  });

  it("내가 놓친 걸음이 더 있을 뿐이면 같은 연결이어도 방장을 짚지 않는다", () => {
    const { found } = hears("host", "first", "a", "missed", "b", "c");
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  });

  it("도중에 방장과 다시 이어진 적이 있으면, 그 뒤로 몇 번을 새로고침해도 짚지 않는다", () => {
    const once = watch("host", kept());
    once.steps.relinked();
    const twice = watch("host", once.watch.kept);
    const { steps, watch: back, found } = watch("host", twice.watch.kept);
    steps.past(past("first", "x"));
    back.checkSteps();
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  });

  it("방장 연결을 모르면 짚지 않는다", () => {
    const { found } = hears(null, "first", "x");
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
    const never = watch(null, { ...kept(), host: null });
    never.steps.past(past("first", "x"));
    never.watch.checkSteps();
    expect(never.found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
  });

  it("첫 걸음은 첫 화면에 다른 꼴로 실려 와 견주지 않는다", () => {
    expect(hears("host", "dealt", "a", "b", "c").found).toEqual([]);
    const { steps, watch: back, found } = watch("host", kept());
    steps.repeats(["dealt"]);
    back.checkSteps();
    expect(found).toEqual([]);
  });

  it("다시 듣기 전에 또 새로고침해도 앞서 남긴 것을 잃지 않는다", () => {
    const { steps, watch: back } = hears("host-2", "first", "a");
    expect(steps.at).toBe(1);
    expect(back.kept.steps).toBe(kept().steps);
    expect(watch("host-2", kept()).watch.kept).toMatchObject({
      steps: kept().steps,
      said: kept().said,
    });
  });
});

describe("걸음 밖에서 들은 말", () => {
  it("전과 같거나 처음 듣는 말이면 따른다", () => {
    const { watch: back, found } = watch("host-2", kept());
    expect(back.differs("deck:1:3", [2, null])).toBe(false);
    expect(back.differs("deck:1:4", [0, null])).toBe(false);
    expect(found).toEqual([]);
  });

  it("전과 다르면 이름 없이 멈추고, 처음 들은 말을 남겨 둔다", () => {
    const { watch: back, found } = watch("host-2", kept());
    expect(back.differs("deck:1:3", [0, null])).toBe(true);
    expect(found).toEqual([{ seat: null, reason: UNDONE_DIFFERS }]);
    expect(back.kept.said).toEqual(kept().said);
  });
});
