import {
  type Bot,
  beginnerBot,
  intermediateBot,
  searchBot,
} from "@game/mighty-ai";

/**
 * 컴퓨터 계획 판 번호(`GameKit.botPlan`). 같은 화면·같은 난수에서 고르는 수가 바뀌면 올린다(온라인 방에서 번호가 다른
 * 기기끼리 컴퓨터 수를 「조종」으로 잘못 보지 않게). 올리면 `bot-plan-fixture.ts` `PRINTS`에 새 지문을 더한다.
 * 1: 번호를 싣기 전(2026-11-17까지) · 2: 조커콜 가리기(PR #321) ·
 * 3: 둘이 하는 판의 공약과 요령(docs/10 11절) · 4: 야당은 첫 턴에 조커를 버리지 않고, 3마·4마의 덱을
 * 세고, 둘이 하는 판에서 부를 만한 패를 못 찾으면 가장 가까운 패로 추측(docs/10 12절) ·
 * 5: 프렌드가 점수를 따면 드러나는 규칙에서, 먼저 드러난 프렌드가 아직 쥔 프렌드 카드를 남의 손에 두지 않고, 점수를 땄는데
 * 드러나지 않은 사람에게도 두지 않음(docs/10 13절) ·
 * 6: 드러나지 않은 프렌드의 카드를 묻은 카드로 추측하지 않고, 낸 카드로 알아내는 것을 엔진의 규칙에 맞춤(docs/10 14절)
 */
export const MIGHTY_BOT_PLAN = 6;

/** 0 입문, 1 중수, 2 고수. 저장해 둔 값(1 중수, 2 고수)이 그대로 이어지도록 입문을 0에 둔다 */
export type BotLevel = 0 | 1 | 2;

export const BOT_LEVELS: readonly {
  value: BotLevel;
  label: string;
  description: string;
}[] = [
  {
    value: 0,
    label: "입문",
    description:
      "흔히 쓰는 요령을 모르고, 처음 하는 사람이 자주 하는 실수를 해요.",
  },
  {
    value: 1,
    label: "중수",
    description:
      "흔히 쓰는 요령대로 하고, 가끔 실수해요. 이를테면 주공 편이 아닐 때 마이티 무늬의 낮은 카드를 내 마이티를 끌어내요.",
  },
  {
    value: 2,
    label: "고수",
    description:
      "많이 해 본 사람처럼 공약으로 남의 카드를 짐작하고, 나온 기루다·큰 카드를 세며 수를 읽어요. 컴퓨터마다 성향이 달라요.",
  },
];

/**
 * 입문은 실수가 잦은 규칙 봇, 중수는 정석 규칙 봇(가끔 실수), 고수는 남의 패를 추측해 끝까지 둬 보는 봇.
 * 고수는 자리마다 성향(보통·공격형·신중형)이 달라 공약 기준·기억력·버릇이 다르다
 */
export function botFor(level: BotLevel): Bot {
  return level === 2 ? searchBot : level === 0 ? beginnerBot : intermediateBot;
}
