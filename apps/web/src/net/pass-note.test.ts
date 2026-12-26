// @vitest-environment node
/** 하트에서 넘긴 카드의 기록을 작은 칸에 적고, 새로고침한 뒤 남긴 판으로 되돌린다 */
import type { PartySnapshot } from "@game/fair-play";
import { expect, it } from "vitest";

import { passNoteOf, withPassNote } from "./pass-note";

const A = [1, 14, 27];
const B = [2, 15, 28];
const C = [3, 16, 29];
const D = [4, 17, 30];

const snap = (more: Partial<PartySnapshot>) => more as PartySnapshot;
const whole = { unsaved: false, noteLost: false };
const partly = { unsaved: true, noteLost: false };
const noNote = { unsaved: true, noteLost: true };

it("마지막 판에서 고른 자리와 건넨 자리, 받은 기기를 적는다", () => {
  const snapshots = {
    1: snap({ picked: [A], given: A, givenTo: 1 }),
    2: snap({ picked: [B, C], given: C, givenTo: 3 }),
  };
  expect(passNoteOf(snapshots)).toEqual({
    deal: 2,
    picked: [B, C],
    given: C,
    to: 3,
  });
});

it("앞 판에서 작은 칸을 잃었어도, 새로 시작한 판은 고르기 전부터 적어 온전히 되돌린다", () => {
  const snapshots = {
    1: snap({ picked: [A], passKept: "lost" }),
    2: snap({ picked: [] }),
  };
  const note = passNoteOf(snapshots);
  expect(note).toEqual({ deal: 2, picked: [] });
  const back = withPassNote(snapshots, note, noNote);
  expect(back[1]?.passKept).toBe("lost");
  expect(back[2]).toEqual({ picked: [], passKept: "whole" });
});

it("고른 것이 셋을 넘으면 마지막 셋과 줄였다는 표시를 적고, 다시 되돌려 적어도 표시가 남는다", () => {
  const note = passNoteOf({ 1: snap({ picked: [A, B, C, D] }) });
  expect(note).toEqual({ deal: 1, picked: [B, C, D], cut: true });
  const back = withPassNote({ 1: snap({ picked: [A] }) }, note, partly);
  expect(back[1]).toEqual({ picked: [B, C, D], passKept: "cut" });
  expect(passNoteOf(back)).toEqual(note);
});

it("작은 칸에 있는 판은 큰 칸에 남은 것이 낡았어도 작은 칸의 것으로 되돌린다", () => {
  const note = passNoteOf({
    1: snap({ picked: [A, B], given: B, givenTo: 2 }),
  });
  expect(withPassNote({ 1: snap({ picked: [A] }) }, note, partly)[1]).toEqual({
    picked: [A, B],
    given: B,
    givenTo: 2,
    passKept: "whole",
  });
});

it.each([
  ["아직 고르지 않은 판", 1, [], undefined, partly, "whole"],
  ["모두 남긴 판", 1, [A], undefined, whole, "whole"],
  ["작은 칸을 잃은 판", 1, [A], undefined, noNote, "lost"],
  ["작은 칸을 잃고 고른 것이 없어 보이는 판", 1, [], undefined, noNote, "lost"],
  ["뒤 판이 칸을 차지한 앞 판", 1, [A], 2, partly, "lost"],
  ["뒤 판이 칸을 차지한, 모두 남긴 앞 판", 1, [A], 2, whole, "whole"],
] as const)(
  "작은 칸에 없는 판: %s",
  (_name, deal, picked, noted, lost, kept) => {
    const saved = snap({ picked: picked.map((p) => [...p]) });
    const note = noted ? { deal: noted, picked: [B] } : undefined;
    expect(withPassNote({ [deal]: saved }, note, lost)[deal]?.passKept).toBe(
      kept,
    );
  },
);

it("작은 칸의 판이 남긴 판에 없으면 판을 새로 만들지 않는다", () => {
  const note = { deal: 2, picked: [B] };
  expect(withPassNote({}, note, partly)).toEqual({});
  expect(
    withPassNote({ 1: snap({ picked: [A], given: A }) }, note, whole),
  ).toEqual({ 1: { picked: [A], given: A, passKept: "whole" } });
});

it("한 번 잃은 판은 다시 적지 않고, 다시 새로고침해도 잃은 것으로 둔다", () => {
  const lost = { 1: snap({ picked: [A], passKept: "lost" }) };
  expect(passNoteOf(lost)).toBeUndefined();
  expect(withPassNote(lost, undefined, whole)[1]?.passKept).toBe("lost");
});

it("고른 칸이 없는 다른 게임의 판은 그대로 둔다", () => {
  const mighty = { 1: snap({ revealed: [3] }) };
  expect(passNoteOf(mighty)).toBeUndefined();
  expect(withPassNote(mighty, undefined, noNote)).toEqual(mighty);
});
