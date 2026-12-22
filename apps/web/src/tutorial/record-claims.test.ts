// 마이티 중급 2(없는 무늬 알아내기)의 설명·풀이가 표를 두고 「없다」·「알 수 없다」고 한 말을 글에서 모두 뽑아,
// 손 장수와 묻은 3장까지 맞춰 될 수 있는 판을 빠짐없이 따진 결과와 견준다. 단원의 셈은 손 장수를 보지 않아 이것으로만 잡힌다.
// 중급 1(남은 카드 세기)은 몇 장 남았는지만 말하고 누구에게 있는지는 말하지 않는지 본다.
import { type Card, fullDeck, SUITS, type Suit } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { SUIT_SYMBOL } from "@/game/terms";

import { falseClaims, readClaims, type Says } from "./claims-suite";
import { LESSONS } from "./lessons";
import { RECORD_GAMES, SEAT_NAMES } from "./mighty-record";
import { isSuit, isTheJoker, type Wanted, Worlds } from "./void-worlds-suite";

type What = "조커" | "마이티" | Suit;
interface Said {
  seat: number;
  what: What;
  says: Says;
}

const OTHERS = [1, 2, 3, 4];
const NAME = `(?:${SEAT_NAMES.slice(1).join("|")})`;
const PEOPLE = `(${NAME}(?:·${NAME})*)`;
const SUIT = `([${SUITS.map((s) => SUIT_SYMBOL[s]).join("")}])`;
const seatsOf = (text: string) =>
  [...text.matchAll(new RegExp(NAME, "g"))].map((m) =>
    SEAT_NAMES.indexOf(m[0]),
  );
const suitOfSymbol = (symbol: string) =>
  SUITS.find((s) => SUIT_SYMBOL[s] === symbol) as Suit;

/**
 * 하트와 함께 쓰는 `readClaims`가 모르는 마이티 말투. 이름이 없는 말은 앞에서 없다고 한 사람을 뺀 나머지를 가리킨다.
 * `what`이 null이면 글에 적힌 무늬다
 */
const PHRASES: readonly [pattern: string, what: What | null, says: Says][] = [
  [`${PEOPLE}에게는 조커가 없어요`, "조커", "none"],
  [`${PEOPLE}에게는 마이티가 없어요`, "마이티", "none"],
  ["네 사람 모두에게 마이티가 없어요", "마이티", "none"],
  [
    `외친 ${PEOPLE}[은는] 조커를 내지 않아도 되니 알 수 없어요`,
    "조커",
    "unsure",
  ],
  [`${PEOPLE}[은는] 아직 내지 않아서 알 수 없어요`, "조커", "unsure"],
  [`${PEOPLE}에게 조커가 있을 수도 있어요`, "조커", "unsure"],
  [`${PEOPLE}[은는] [^.]*조커가 없다는 뜻이 아니에요`, "조커", "unsure"],
  ["다른 사람은 조커를 아껴 두었을 수 있어서 알 수 없어요", "조커", "unsure"],
  ["내지 않은 것으로는 누구에게 없는지 알 수 없어요", "조커", "unsure"],
  [
    "나머지 사람은 마이티를 아껴 두었을 수 있어서 알 수 없어요",
    "마이티",
    "unsure",
  ],
  [
    "마이티는 아껴 둘 수 있어서, 내지 않은 것으로는 알 수 없어요",
    "마이티",
    "unsure",
  ],
  [
    `${PEOPLE}[은는] [^.]*조커를 냈어요\\. [^.]*마이티를 가지고 있을 수도 있어요`,
    "마이티",
    "unsure",
  ],
  [`${PEOPLE}[이가] [^.]*마이티와 상관없어요`, "마이티", "unsure"],
  // 마이티가 없는 것은 맞지만 다른 까닭 때문이라는 말
  [`${PEOPLE}[이가] [^.]*마이티가 없는 까닭이 아니에요`, "마이티", "none"],
  [
    `${PEOPLE}[이가은는] [^.]*${SUIT}가 (?:없는지|있는지) 알 수 없어요`,
    null,
    "unsure",
  ],
  [
    `${PEOPLE}[은는] 아직 ${SUIT}를 낸 적은 없지만[^.]*\\. 그래서 알 수 없어요`,
    null,
    "unsure",
  ],
  [`다른 사람에게는 ${SUIT}가 없어요`, null, "none"],
  [
    `아직 ${SUIT}가 선 무늬인 턴이 없어서, [^.]*도 알 수 없어요`,
    null,
    "unsure",
  ],
];

function readMighty(text: string): Said[] {
  const said: Said[] = [];
  for (const [pattern, special, says] of PHRASES)
    for (const m of text.matchAll(new RegExp(pattern, "g"))) {
      const what =
        special ??
        suitOfSymbol(m.slice(1).find((g) => g?.length === 1) as string);
      const named = pattern.startsWith(PEOPLE) || pattern.startsWith("외친");
      const denied = said.filter((c) => c.what === what && c.says === "none");
      const seats = named
        ? seatsOf(m[1] ?? "")
        : OTHERS.filter((s) => !denied.some((c) => c.seat === s));
      said.push(...seats.map((seat) => ({ seat, what, says })));
    }
  return said;
}

const PAGES = LESSONS.filter((l) =>
  ["count", "void-read"].includes(l.id),
).flatMap((l) =>
  l.steps.flatMap((s, i) => {
    if (s.kind === "mission" || !s.record) return [];
    const texts = (s.kind === "explain" ? s.body : [s.question, s.explain]).map(
      (t) => t.replaceAll("**", ""),
    );
    const game = RECORD_GAMES.get(s.record);
    if (!game) throw new Error(`판을 모르는 표: ${l.id} ${i + 1}쪽`);
    const read = texts.map((t) => readClaims(t, SEAT_NAMES, fullDeck()));
    // 두 문장에 걸친 말투가 있어, 글에서 읽어 낸 자리에 든 문장은 읽은 것으로 본다
    const spans = texts.flatMap((t) =>
      PHRASES.flatMap(([p]) =>
        [...t.matchAll(new RegExp(p, "g"))].map((m) => `${m[0]}.`),
      ),
    );
    return [
      {
        name: `${l.id} ${i + 1}쪽`,
        lesson: l.id,
        game,
        suits: read.flatMap((r) => r.claims),
        mighty: texts.flatMap(readMighty),
        unread: read
          .flatMap((r) => r.unread)
          .filter((u) => !spans.some((s) => s.includes(u) || u.includes(s))),
      },
    ];
  }),
);

describe("표를 두고 하는 말", () => {
  it.each(PAGES.map((p) => [p.name, p] as const))(
    "%s: 없다·알 수 없다고 한 것이 될 수 있는 모든 판과 맞는다",
    (_n, { game, suits, mighty, unread }) => {
      expect(unread).toEqual([]);
      if (suits.length + mighty.length === 0) return;
      const worlds = new Worlds(game);
      const real = (seat: number, wanted: Wanted): Says => {
        const { has, none } = worlds.either(seat, wanted);
        return has && none ? "unsure" : has ? "has" : "none";
      };
      const wantedOf = (what: What): Wanted =>
        what === "조커"
          ? isTheJoker
          : what === "마이티"
            ? (c) => c === worlds.mighty
            : isSuit(what);
      expect([
        ...falseClaims(suits, {
          suit: (seat, suit) => real(seat, isSuit(suit)),
          holders: (card: Card) =>
            OTHERS.filter((s) => real(s, (c) => c === card) !== "none"),
        }),
        ...mighty.flatMap(({ seat, what, says }) => {
          const found = real(seat, wantedOf(what));
          return found === says
            ? []
            : [`${SEAT_NAMES[seat]} ${what}: 글은 ${says}, 실제는 ${found}`];
        }),
      ]).toEqual([]);
    },
  );

  it("없는 무늬 단원은 모든 쪽에 누구에게 있는지 하는 말이 있고, 남은 카드 세기에는 없다", () => {
    const talks = (lesson: string) =>
      PAGES.filter((p) => p.lesson === lesson).map(
        (p) => p.suits.length + p.mighty.length > 0,
      );
    expect(new Set(talks("void-read"))).toEqual(new Set([true]));
    expect(new Set(talks("count"))).toEqual(new Set([false]));
  });
});
