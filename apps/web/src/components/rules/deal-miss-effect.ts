import {
  type Card,
  type DealMissRules,
  deckFor,
  handSizeFor,
  isDealMiss,
  isJoker,
  isPointCard,
  type Kiruda,
  mightyOf,
  type RuleSet,
  rankOf,
  suitOf,
} from "@game/mighty-engine";

const KIRUDAS: readonly Kiruda[] = ["NT", "S", "H", "D", "C"];

const isTen = (card: Card) => rankOf(card) === "10";
const isOneEyedJack = (card: Card) =>
  rankOf(card) === "J" && (suitOf(card) === "H" || suitOf(card) === "S");

/**
 * 딜미스를 가르는 것은 점수 카드 장수, 한 장이나 두 장일 때 그것이 10·애꾸눈 J인지, 조커와 마이티가 있는지뿐이다.
 * 그 갈래마다 손패를 하나씩 만든다
 */
function sampleHands(rules: RuleSet, kiruda: Kiruda): Card[][] {
  const deck = deckFor(rules);
  const mighty = mightyOf(rules, kiruda);
  const free = deck.filter((c) => !isJoker(c) && c !== mighty);
  const points = free.filter(isPointCard);
  const blanks = free.filter((c) => !isPointCard(c));
  const plain = points.filter((c) => !isTen(c) && !isOneEyedJack(c));
  const size = handSizeFor(rules.playerCount);
  // 앞에 오는 점수 카드의 종류마다. 뒤는 아무 점수 카드로 채운다
  const orders = [points.filter(isTen), points.filter(isOneEyedJack), plain]
    .filter((firsts) => firsts.length > 0)
    .map((firsts) => [...firsts, ...points.filter((c) => !firsts.includes(c))]);
  const hands: Card[][] = [];
  for (const special of [
    [],
    ["JK"],
    [mighty],
    ["JK", mighty],
  ] as readonly Card[][]) {
    const room = size - special.length;
    for (const order of orders)
      for (const count of [0, 1, 2, 3, room])
        hands.push([
          ...special,
          ...order.slice(0, count),
          ...blanks.slice(0, room - count),
        ]);
  }
  return hands;
}

/**
 * 기본 규칙(`base`)과 다른 딜미스 옵션 가운데, 기본값으로 되돌리면 딜미스인지가 달라지는 것.
 * 조건을 따로 적지 않고 엔진 `isDealMiss`에 물어본다. 돌려주지 않은 옵션은 기본값으로 읽어도 결과가 같다
 */
export function effectiveDealMissKeys(
  rules: RuleSet,
  base: DealMissRules,
  keys: readonly (keyof DealMissRules)[],
): (keyof DealMissRules)[] {
  const changed = keys.filter((key) => rules.dealMiss[key] !== base[key]);
  if (changed.length === 0) return [];
  const cases = KIRUDAS.flatMap((kiruda) =>
    sampleHands(rules, kiruda).map((hand) => ({ kiruda, hand })),
  );
  const resultOf = (dealMiss: DealMissRules) =>
    cases
      .map(
        ({ kiruda, hand }) => +isDealMiss({ ...rules, dealMiss }, hand, kiruda),
      )
      .join("");
  const actual = resultOf(rules.dealMiss);
  let read = rules.dealMiss;
  return changed.filter((key) => {
    const without = { ...read, [key]: base[key] };
    if (resultOf(without) !== actual) return true;
    read = without;
    return false;
  });
}
