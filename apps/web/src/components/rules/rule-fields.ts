import {
  type DealMissRules,
  type LoseScoring,
  presetRules,
  type ReverseRunCondition,
  type RulePresetId,
  type RuleSet,
  type WinScoring,
} from "@game/mighty-engine";

/** 둘이 할 때와 세 명부터가 뜻이 다른 옵션의 값 */
type SeatValues = Pick<
  RuleSet,
  "minGoal" | "friend" | "discardedPointsToOpposition"
>;

const seatValues = (rules: RuleSet): SeatValues => ({
  minGoal: rules.minGoal,
  friend: rules.friend,
  discardedPointsToOpposition: rules.discardedPointsToOpposition,
});

/**
 * 인원만 바꾼 규칙. 둘이 하는 판의 공약은 점수 카드 장수가 아니라 이길 턴 수이고, 상대가 프렌드면 야당이 없어 늘
 * 이기고 오가는 돈이 없다. 그래서 둘로 바꾸거나 둘에서 바꾸면 이 옵션들을 앞서 그쪽에서 골랐던 값(`kept`)으로 되돌리고,
 * 고른 적이 없으면 그 인원 표준 규칙의 값으로 맞춘다. 세 명부터는 뜻이 같아 고른 값을 그대로 둔다
 */
export function withPlayers(
  rules: RuleSet,
  playerCount: number,
  kept: SeatValues | null,
): { rules: RuleSet; kept: SeatValues | null } {
  const next = { ...rules, playerCount };
  if ((rules.playerCount === 2) === (playerCount === 2))
    return { rules: next, kept };
  const values =
    kept ?? seatValues(presetRules(`standard${playerCount}` as RulePresetId));
  return { rules: { ...next, ...values }, kept: seatValues(rules) };
}

type BoolKey = {
  [K in keyof RuleSet]: RuleSet[K] extends boolean ? K : never;
}[keyof RuleSet];

/** 둘이 하거나 프렌드가 없어서, 켜고 꺼도 아무것도 달라지지 않는 옵션 */
export function isUnusedBySeats(rules: RuleSet, key: keyof RuleSet): boolean {
  switch (key) {
    // 둘이면 섞을 자리가 없고, 가장 높은 공약은 늘 13이다(`maxGoal`)
    case "randomSeat":
    case "highGoal":
      return rules.playerCount === 2;
    // 프렌드가 없으면 프렌드를 정하거나 밝히거나 딜러로 세울 일이 없다
    case "jokerFriend":
    case "revealFriendOnScore":
    case "friendLeadsNextRound":
    case "doubleForNoFriend":
      return !rules.friend;
    default:
      return false;
  }
}

/**
 * 옵션 화면에 보일 옵션인가. 둘이 할 때 뜻이 없는 것은 숨긴다. 묻은 점수 카드는 둘이면 이긴 턴 수에 카드 장수를
 * 더하는 셈이라 뜻이 없다. 다만 켜 둔 채 연(`opened`) 것은 끌 수 있게 보인다
 */
export function isShownInEditor(
  key: BoolKey,
  rules: RuleSet,
  opened: RuleSet,
): boolean {
  if (rules.playerCount !== 2) return true;
  if (key === "friend" || key === "discardedPointsToOpposition")
    return opened.playerCount === 2 && opened[key];
  return !isUnusedBySeats(rules, key);
}

interface FieldText {
  label: string;
  hint?: string;
}

export interface BoolField extends FieldText {
  key: BoolKey;
  /** 2명이 할 때 다르게 적는 글. 점수 카드가 아니라 이긴 턴을 세어, 런이 20장이 아니라 13턴이다(`runScore`) */
  two?: Partial<FieldText>;
}

/** 이 인원에서 옵션 화면과 규칙 목록에 적을 글 */
export function fieldText(
  { label, hint, two }: BoolField,
  playerCount: number,
): FieldText {
  return { label, ...(hint ? { hint } : {}), ...(playerCount === 2 && two) };
}

export interface DealMissField {
  key: keyof DealMissRules;
  label: string;
  hint?: string;
}

export interface RuleGroup {
  title: string;
  fields: BoolField[];
}

/** 옵션 화면과 대기실 규칙 목록이 함께 쓰는 칸 이름 */
export const MIN_GOAL_LABEL = "최소 공약";
export const REVERSE_RUN_LABEL = "백런 조건";
export const WIN_SCORING_TITLE = "여당이 이겼을 때 점수";
export const LOSE_SCORING_TITLE = "야당이 이겼을 때 점수";

const staticRunHint = (kept: string) =>
  `점수 계산식 대신 20점에서 시작해요. 런 2배는 하지 않고, ${kept} 2배는 켜 두었으면 그대로 곱해요.`;

const NO_KIRUDA_ALWAYS =
  "선거 내내 노기루다 공약을 숫자가 1 큰 기루다 공약과 같게 쳐요.";

/** 둘 다 켜면 선언한 런의 조건만 쓴다(`scoreRound`) */
const INSTEAD_OF_RUN = "켜면 위의 「런 2배」 대신 이 조건을 써요.";

/** 카드를 고르는 옵션 */
export const CARD_FIELDS = [
  { key: "mighty", label: "마이티" },
  {
    key: "alterMighty",
    label: "기루다가 마이티 무늬일 때",
    hint: "기루다가 마이티와 같은 무늬면 이 카드가 마이티가 돼요.",
  },
  { key: "jokerCall", label: "조커콜" },
  {
    key: "alterJokerCall",
    label: "기루다가 조커콜 무늬일 때",
    hint: "기루다가 조커콜 카드와 같은 무늬면 이 카드가 조커콜 카드가 돼요.",
  },
] as const satisfies readonly (FieldText & { key: keyof RuleSet })[];

const KIRUDA_FIRST_LABEL = "첫 턴에 기루다 내기 (선이 아닌 사람)";

/** 켜고 끄는 옵션. 원작 옵션 창(PRule*.cpp)의 묶음을 따른다 */
export const BOOL_GROUPS: RuleGroup[] = [
  {
    title: "진행",
    fields: [
      {
        key: "friend",
        label: "프렌드 제도",
        hint: "끄면 주공 혼자 나머지 모두와 겨뤄요.",
      },
      {
        key: "jokerFriend",
        label: "조커 프렌드 허용",
        hint: "주공이 조커를 가진 사람을 프렌드로 정할 수 있어요.",
      },
      {
        key: "revealFriendOnScore",
        label: "프렌드가 득점하면 바로 공개",
        hint: "카드 한 장으로 정한 프렌드가 점수 카드가 든 턴을 이기면, 그 자리에서 누구인지 밝혀요.",
      },
      {
        key: "hideScoredCards",
        label: "딴 점수 카드 숨기기",
        hint: "각자 딴 점수 카드를 장수로만 보여 줘요.",
        two: {
          label: "턴을 이긴 카드 숨기기",
          hint: "각자 턴을 이긴 카드를 턴 수로만 보여 줘요.",
        },
      },
      {
        key: "discardedPointsToOpposition",
        label: "묻은 점수 카드는 야당 몫",
        hint: "끄면 주공이 바닥에 묻은 점수 카드를 여당이 딴 것으로 쳐요.",
        // 둘이면 꺼도 여당에 더하지 않고, 켜면 야당이 이긴 턴 수에 더해 백런만 달라진다(`scoreRound`)
        two: {
          hint: "켜면 백런인지 따질 때, 주공이 바닥에 묻은 점수 카드의 장수를 야당이 이긴 턴 수에 더해요.",
        },
      },
      {
        key: "friendLeadsNextRound",
        label: "다음 판 딜러는 프렌드",
        hint: "카드를 나눠 주고 공약을 가장 먼저 부르는 딜러를 이번 판 프렌드가 맡아요. 끄면 주공이 맡아요.",
      },
      { key: "randomSeat", label: "판마다 자리 섞기" },
    ],
  },
  {
    title: "공약",
    fields: [
      {
        key: "highGoal",
        label: "25까지 부르기",
        hint: "끄면 20이 가장 높은 공약이에요.",
      },
      {
        key: "firstBidderMayPass",
        label: "딜러도 포기할 수 있어요",
        hint: "공약을 가장 먼저 부르는 딜러가 부르지 않고 포기할 수 있어요.",
      },
      {
        key: "passAgain",
        label: "포기한 사람도 다시 부를 수 있어요",
        hint: "누가 공약을 새로 부르면 앞에서 포기한 사람에게도 다시 차례가 와요.",
      },
      {
        key: "raise2ForKirudaChange",
        label: "당선 뒤 기루다를 바꾸면 공약 +2",
        hint: "당선된 뒤 기루다를 바꾸려면 공약 장수를 2 올려야 해요. 끄면 1만 올려요. 가장 높은 공약으로 바꿀 때는 덜 올려도 돼요.",
        two: {
          hint: "당선된 뒤 기루다를 바꾸려면 공약한 턴 수를 2 올려야 해요. 끄면 1만 올려요. 가장 높은 공약으로 바꿀 때는 덜 올려도 돼요.",
        },
      },
      {
        key: "noKirudaAdvantage",
        label: "노기루다는 1 적게 부를 수 있어요",
        hint: "최소 공약을 부를 때와 당선 뒤 기루다를 바꿀 때만 1 적게 불러도 돼요.",
      },
      {
        key: "noKirudaAlways",
        label: "노기루다는 늘 1 적게 쳐요",
        hint: `${NO_KIRUDA_ALWAYS} 그래서 ♠15 다음에 노기루다 15를 부를 수 있어요.`,
        // 둘이면 가장 높은 공약이 13이다
        two: {
          hint: `${NO_KIRUDA_ALWAYS} 그래서 ♠\u00a08 다음에 노기루다 8을 부를 수 있어요.`,
        },
      },
    ],
  },
  {
    title: "카드를 낼 수 있는 때와 힘",
    fields: [
      { key: "mightyInFirstTrick", label: "첫 턴에 마이티 내기" },
      {
        key: "mightyEffectInFirstTrick",
        label: "첫 턴 마이티의 힘",
        hint: "끄면 첫 턴에 마이티를 내도 가장 센 카드로 치지 않아요.",
      },
      {
        key: "mightyInLastTrick",
        label: "마지막 턴에 마이티 내기",
        hint: "끄면 마이티를 든 사람은 마지막 턴 바로 앞 턴까지 마이티를 내야 해요.",
      },
      {
        key: "mightyEffectInLastTrick",
        label: "마지막 턴 마이티의 힘",
        hint: "끄면 마지막 턴에 마이티를 내도 가장 센 카드로 치지 않아요.",
      },
      { key: "jokerInFirstTrick", label: "첫 턴에 조커 내기" },
      {
        key: "jokerEffectInFirstTrick",
        label: "첫 턴 조커의 힘",
        hint: "끄면 첫 턴에 조커를 내도 센 카드로 치지 않아요.",
      },
      {
        key: "jokerInLastTrick",
        label: "마지막 턴에 조커 내기",
        hint: "끄면 조커를 든 사람은 마지막 턴 바로 앞 턴까지 조커를 내야 해요.",
      },
      {
        key: "jokerEffectInLastTrick",
        label: "마지막 턴 조커의 힘",
        hint: "끄면 마지막 턴에 조커를 내도 센 카드로 치지 않아요.",
      },
      {
        key: "mightyOverridesJokerCall",
        label: "조커콜을 당하면 마이티로 대신 내기",
        hint: "조커콜에 조커를 내야 할 때 조커 대신 마이티를 내도 돼요.",
      },
      {
        key: "jokerCallEffectInFirstTrick",
        label: "첫 턴 조커콜의 힘",
        hint: "끄면 첫 턴에 조커콜 카드를 내도 조커를 불러내지 않아요.",
      },
      {
        key: "calledJokerKeepsEffect",
        label: "조커콜로 끌려 나온 조커도 힘이 있어요",
        hint: "끄면 조커콜에 끌려 나온 조커는 센 카드로 치지 않아요.",
      },
      {
        key: "kirudaInFirstTrick",
        label: KIRUDA_FIRST_LABEL,
        hint: "끄면 첫 턴에는 선이 낸 무늬가 손에 없어도 기루다를 낼 수 없어요. 손에 기루다뿐이면 낼 수 있어요.",
      },
      {
        key: "leaderKirudaInFirstTrick",
        label: "첫 턴 선(주공)도 기루다 내기",
        // 선은 두 옵션이 모두 켜져야 기루다를 낼 수 있다(`playableCards`)
        hint: `주공이 첫 턴을 기루다로 시작할 수 있어요. 「${KIRUDA_FIRST_LABEL}」도 켜야 해요.`,
      },
    ],
  },
  {
    title: "점수 배수",
    fields: [
      {
        key: "doubleForRun",
        label: "런(20장) 2배",
        hint: "여당이 점수 카드 20장을 다 가져오면 점수를 2배로 해요.",
        two: {
          label: "런(13턴) 2배",
          hint: "주공이 13턴을 모두 이기면 점수를 2배로 해요.",
        },
      },
      {
        key: "doubleForDeclaredRunOnly",
        label: "20을 선언한 런만 2배",
        hint: `공약으로 20 이상을 부르고 20장을 다 가져왔을 때만 2배예요. ${INSTEAD_OF_RUN}`,
        two: {
          label: "13을 선언한 런만 2배",
          hint: `공약으로 13을 부르고 13턴을 모두 이겼을 때만 2배예요. ${INSTEAD_OF_RUN}`,
        },
      },
      {
        key: "staticRun",
        label: "런이면 기본 점수는 20",
        hint: `여당이 점수 카드 20장을 다 가져오면, ${staticRunHint("노기루다와 노프렌드")}`,
        two: {
          hint: `주공이 13턴을 모두 이기면, ${staticRunHint("노기루다")}`,
        },
      },
      {
        key: "doubleForReverseRun",
        label: "백런 2배",
        hint: `여당이 지고 야당이 점수 카드를 많이 가져오면 점수를 2배로 해요. 몇 장부터인지는 켜면 나오는 「${REVERSE_RUN_LABEL}」에서 골라요.`,
        two: {
          hint: `주공이 지고 야당이 턴을 많이 이기면 점수를 2배로 해요. 몇 턴부터인지는 켜면 나오는 「${REVERSE_RUN_LABEL}」에서 골라요.`,
        },
      },
      { key: "doubleForNoKiruda", label: "노기루다 승리 2배" },
      { key: "doubleForNoFriend", label: "노프렌드 승리 2배" },
    ],
  },
];

export const DEAL_MISS_FIELDS: DealMissField[] = [
  { key: "noPoint", label: "점수 카드 0장" },
  {
    key: "oneOrLess",
    label: "점수 카드 1장 이하",
    hint: "위 조건을 0장에서 1장 이하로 넓혀요.",
  },
  { key: "only10", label: "점수 카드가 10 한 장뿐" },
  { key: "oneEyedJack", label: "점수 카드가 애꾸눈 J(♥J·♠J) 한 장뿐" },
  { key: "allPoint", label: "모두 점수 카드" },
  {
    key: "jokerCountsMinusOne",
    label: "조커는 점수 카드 −1장으로 세요",
    hint: "조커가 있으면 점수 카드 장수에서 1장을 빼요.",
  },
  { key: "mightyCountsZero", label: "마이티는 점수 카드로 세지 않음" },
  {
    key: "duplicate",
    label: "줄인 장수로도 10·J 조건 보기",
    hint: "위의 두 옵션으로 조커나 마이티를 빼고 센 장수로 10·J 조건을 한 번 더 봐요. 예를 들어 점수 카드가 10과 K이고 조커가 있으면, 10 한 장뿐인 것으로 쳐요.",
  },
];

export const WIN_SCORING: { value: WinScoring; label: string }[] = [
  {
    value: "risk20",
    label: "높게 걸수록 크게(위험보상 2.0) — (공약−최소)×2 + (득점−공약)",
  },
  {
    value: "risk40",
    label: "높게 걸수록 크게(위험보상 4.0) — (공약−최소)×1.5 + (득점−공약)",
  },
  { value: "call", label: "부르는 게 값 — (공약−최소+1)×2" },
  { value: "eyeForEye", label: "눈에는 눈 — 득점−공약" },
  { value: "modifiedEyeForEye", label: "수정 눈에는 눈 — 득점−공약+1" },
  { value: "base10", label: "득점−10" },
  { value: "base13", label: "득점−13" },
  { value: "baseMin", label: "득점−최소 공약" },
];

export const LOSE_SCORING: { value: LoseScoring; label: string }[] = [
  { value: "eyeForEye", label: "공약−득점" },
  {
    value: "toothForTooth",
    label: "최소 공약에 못 미치면 2배로 — (공약−최소)+(최소−득점)×2",
  },
];

/** 백런 조건 보기. 둘이 하면 점수 카드가 아니라 이긴 턴을 센다 */
export const reverseRunOptions = (
  playerCount: number,
): { value: ReverseRunCondition; label: string }[] =>
  playerCount === 2
    ? [
        { value: "goal", label: "야당이 공약 턴 수 이상" },
        { value: "eleven", label: "야당이 11턴 이상" },
        { value: "minGoal", label: "야당이 최소 공약 턴 수 이상" },
      ]
    : [
        { value: "goal", label: "야당이 공약 장수 이상" },
        { value: "eleven", label: "야당이 11장 이상" },
        { value: "minGoal", label: "야당이 최소 공약 장수 이상" },
      ];

/** 점수 계산식에 나오는 말 풀이 */
export const scoringTerms = (playerCount: number): string =>
  playerCount === 2
    ? "식으로 나온 값에 따라 돈이 오가요. 식에서 공약은 주공이 이기겠다고 건 턴 수, 최소는 선거에서 부를 수 있는 가장 적은 턴 수(최소 공약), 득점은 주공이 이긴 턴 수예요."
    : "식으로 나온 값에 따라 돈이 오가요. 식에서 공약은 주공이 건 장수, 최소는 선거에서 부를 수 있는 가장 낮은 장수(최소 공약), 득점은 여당이 딴 점수 카드 장수예요.";
