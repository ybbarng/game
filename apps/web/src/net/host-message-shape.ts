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

const FOLDED = object({ why: isText, seat: maybe(isSeat) });

const LOBBY = object({
  folded: maybe(FOLDED),
  ruleCode: isText,
  ruleName: maybe(isText),
  seats: listOf(object({ seat: isSeat, name: isText, kind: isText })),
  endVote: maybe(object({ votes: listOf(object({ seat: isSeat })) })),
});

const SHAPES: Record<string, Shape> = {
  lobby: object({ lobby: LOBBY }),
  started: object({
    commitments: listOf(object({ seat: isSeat, hash: isText })),
  }),
  snapshot: object({ view: isObject, events: listOf(isObject) }),
  rejected: object({ error: isText }),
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
