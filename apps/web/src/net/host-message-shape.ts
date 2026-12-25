/**
 * 참가자가 받은 메시지의 모양. 틀린 것은 받지 않은 것으로 친다. 화면이 그대로 그리는 글이나 자리 목록이 다른 모양이면
 * 화면이 멈춰 게임의 결과도 남지 않는다. 게임의 끝을 정하는 `seed`·`audit`은 버리지 않고 읽지 못한 것을 실패로 알린다
 * (`GuestRoom.checkSeed`·`finishAudit`)
 */

type Shape = (value: unknown) => boolean;

const isText: Shape = (v) => typeof v === "string";
const isSeat: Shape = (v) => Number.isInteger(v);
const isTrueOrFalse: Shape = (v) => typeof v === "boolean";
const isObject: Shape = (v) => typeof v === "object" && v !== null;
const maybe =
  (shape: Shape): Shape =>
  (v) =>
    v === undefined || shape(v);
const listOf =
  (shape: Shape): Shape =>
  (v) =>
    Array.isArray(v) && v.every(shape);
const object =
  (fields: Record<string, Shape>): Shape =>
  (v) =>
    isObject(v) &&
    Object.entries(fields).every(([name, shape]) =>
      shape((v as Record<string, unknown>)[name]),
    );

/*
 * 탭에 남기는 값의 크기. 탭의 저장 공간은 작아서 정해 둔 크기만 받는다. 규칙 글은 어느 게임이든 100자가 안 되고,
 * 이름은 12자, 약속은 64자, 방의 자리는 많아야 일곱이다
 */
const MAX_KEPT_CHARS = 200;
const MAX_KEPT_SEATS = 20;
const isKeptText: Shape = (v) =>
  typeof v === "string" && v.length <= MAX_KEPT_CHARS;
const isNumber: Shape = (v) => typeof v === "number";
const seatsOf = (shape: Shape): Shape => {
  const isList = listOf(shape);
  return (v) => Array.isArray(v) && v.length <= MAX_KEPT_SEATS && isList(v);
};

const FOLDED = object({ why: isText, seat: maybe(isSeat) });

const LOBBY = object({
  folded: maybe(FOLDED),
  ruleCode: isKeptText,
  ruleName: maybe(isText),
  botLevel: maybe(isNumber),
  botPlan: maybe(isNumber),
  roomPlan: maybe(isNumber),
  fair: maybe(object({ group: isKeptText })),
  seats: seatsOf(object({ seat: isSeat, name: isKeptText, kind: isKeptText })),
  endVote: maybe(object({ votes: listOf(object({ seat: isSeat })) })),
});

const SHAPES: Record<string, Shape> = {
  welcome: object({ seat: isSeat, token: isKeptText }),
  lobby: object({ lobby: LOBBY }),
  started: object({
    commitments: seatsOf(object({ seat: isSeat, hash: isKeptText })),
  }),
  snapshot: object({ view: isObject, events: listOf(isObject) }),
  rejected: object({ error: isText, why: maybe(isKeptText) }),
  chat: object({
    message: object({ id: isText, seat: isSeat, name: isText, text: isText }),
  }),
  fpRelay: object({ items: listOf(isObject) }),
  fpHistory: object({ items: listOf(isObject) }),
  rematch: object({ gameNo: isSeat, folded: maybe(FOLDED) }),
  auditReport: object({
    seat: isSeat,
    name: isText,
    ok: isTrueOrFalse,
    reason: maybe(isText),
    unchecked: maybe(isText),
  }),
  incident: object({ reporter: isSeat, reason: isText }),
};

export function isWellFormed(message: { t: string }): boolean {
  return SHAPES[message.t]?.(message) ?? true;
}
