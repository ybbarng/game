/*
 * 하트 고급 2 「문 슛 노리기」 단원(docs/60-curriculum-hearts.md 고급 2). 노릴 패인지, 하트를 어떤 차례로 내는지, 언제 그만두는지를
 * 컴퓨터끼리 두어 잰 값으로 설명하고, 네 손이 모두 보이는 판에서 틀림없는 문 슛을 찾는다.
 *
 * 노릴지 말지는 증명되지 않으므로 채점하지 않는다. 문제는 모두 「다른 세 사람이 내 점수를 가장 많이 늘리려고 낼 때 내가 받는 점수가
 * 가장 적은 카드」를 묻는다. 문 슛을 하면 0점을 받으므로, 틀림없는 문 슛이 있으면 그것이 답이고 없으면 그만두는 카드가 답이다.
 * 이 단원의 점수는 「먹은 점수」가 아니라 「판이 끝나고 받는 점수」다.
 */
import type { MatchState } from "@game/hearts-engine";

import { lazyLesson } from "@/tutorial/lazy-lesson";
import type { TrickRecord } from "@/tutorial/trick-record";

import {
  answerRecord,
  openQuizStep,
  openRecord,
  playedOut,
  resultLine,
  situationOf,
} from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { type HeartsGame, ME, sceneOf } from "./hearts-record";
import {
  GOOD_HAND,
  SHOOT_EXAMPLES,
  SHOOT_PROBLEMS,
  type ShootProblem,
} from "./moon-shoot-scenes";
import type { HeartsLesson } from "./tutorial";

type Step = HeartsLesson["steps"][number];

/** 퀴즈 쪽이 어느 문제인지. 시험이 읽는다 */
export const SHOOT_STEP_DATA = new Map<Step, ShootProblem>();

const shootQuestion = ({ game }: ShootProblem) =>
  `${situationOf(game)} 다른 세 사람이 내 점수를 가장 많이 늘리려고 낸다면, **무엇을 내야 내가 받는 점수가 가장 적을까요?**`;

/** 까닭 뒤에 붙이는 셈: 내 문 슛이면 모두의 점수, 아니면 내가 받는 점수 */
export const shootResult = (game: HeartsGame, end: MatchState): string =>
  end.round.moonShooter === ME
    ? "문 슛이에요. 나는 0점, 다른 세 사람은 26점씩 받아요."
    : resultLine(game, end);

function shootStep(problem: ShootProblem): Step {
  const step = openQuizStep(problem, shootQuestion, shootResult);
  SHOOT_STEP_DATA.set(step, problem);
  return step;
}

type ExampleKey = keyof typeof SHOOT_EXAMPLES;
const exampleOf = (key: ExampleKey): EndScene => SHOOT_EXAMPLES[key];
const exampleRecord = (key: ExampleKey): TrickRecord =>
  answerRecord(exampleOf(key));
const exampleResult = (key: ExampleKey, card: string) => {
  const { game, lines } = exampleOf(key);
  return shootResult(game, playedOut(game, lines[card] as string));
};

function buildSteps(): Step[] {
  const [topLead, topFollow, bare, lose, ...mixed] = SHOOT_PROBLEMS.shoot.map(
    shootStep,
  ) as [Step, Step, Step, Step, ...Step[]];
  return [
    {
      kind: "explain",
      title: "문 슛을 노릴 패",
      body: [
        "점수 카드를 모두 먹으려면 거의 모든 턴을 이겨야 해요. 그래서 문 슛은 A, K, Q가 많은 패로 노려요.",
        "**처음 받은 열세 장에 A·K·Q가 다섯 장 이상 있고 그 가운데 ♥A가 있으면, 가장 낮은 카드 세 장을 넘겨요.** 평소에는 높은 카드를 넘기지만, 문 슛을 노릴 때는 높은 카드를 남겨요.",
        "**새 카드를 받은 뒤 A·K·Q가 일곱 장 이상이고 ♥A가 있으면 노려요.** 평소처럼 높은 카드를 넘겼거나 카드를 넘기지 않는 판이어도, 시작할 때 이 조건이 맞으면 노려요. ♥A가 없는 패는 뒤의 「♥A의 무게」에서 따로 볼게요. 그 밖에는 평소처럼 둬요.",
        "이 패는 ♠A, ♥A, ♥K, ◆K, ◆Q, ♣A, ♣K로 일곱 장이에요. 처음에는 여섯 장이었는데, ♠3, ♥2, ◆2를 넘기고 ♣A를 받아 일곱 장이 됐어요.",
        "이것은 틀림없는 규칙이 아니에요. 컴퓨터끼리 많은 판을 두어 보고, 평소처럼 두는 것보다 평균 점수가 분명히 나았던 패를 고른 거예요.",
      ],
      record: sceneOf(GOOD_HAND).record,
    },
    {
      kind: "explain",
      title: "실패해도 노리는 까닭",
      body: [
        "문 슛은 먹은 점수가 아니라 **판이 끝나고 받는 점수**로 셈해요. 문 슛을 하면 26점어치를 먹고도 0점을 받고, 다른 세 사람이 26점씩 받아요. 다른 세 사람보다 26점 앞서는 셈이에요.",
        "실패하면 먹은 점수를 그대로 받아요. 컴퓨터끼리 두어 보니, 실패한 판에서는 다른 세 사람의 평균보다 18점쯤 뒤졌어요.",
        "낮은 카드 세 장을 넘기고 ♥A까지 일곱 장 이상이 되었을 때는 **세 판에 두 판쯤** 성공했어요. 26점씩 두 번 앞서고 18점을 한 번 뒤지는 셈이니, 한 판에 11점쯤 앞서요. 같은 패로 평소처럼 두면 4점쯤 뒤졌어요.",
        "카드를 넘기지 않는 판에서는 같은 조건이어도 열 판에 네 판쯤만 성공했어요. 그래도 노리면 다른 세 사람의 평균보다 조금 앞섰고, 같은 패로 평소처럼 두면 5점쯤 뒤졌어요.",
        "성공하는 비율은 상대가 어떻게 두는지에 따라 크게 달라져요.",
      ],
    },
    {
      kind: "explain",
      title: "♥A의 무게",
      body: [
        "**남이 하트를 한 장만 먹어도 문 슛은 막혀요.** ♥A가 남에게 있으면, 하트로 시작한 턴을 그 사람이 ♥A로 이길 수 있어요. ♥A를 내가 들고 있으면 그럴 수 없어요.",
        "낮은 카드를 넘긴 뒤 노릴 조건이 맞은 패에서, A·K·Q의 장수는 그대로 두고 ♥A만 남의 하트와 바꾸어 두어 보았어요. 열 판에 일곱 판쯤이던 성공이 다섯 판쯤으로 줄었어요.",
        "**♥A가 없으면 처음 받은 A·K·Q가 한 장 더 필요해요. 여섯 장 이상이면 가장 낮은 카드 세 장을 넘기고, 새 카드를 받은 뒤 일곱 장 이상이면 노려요.** 일곱 장이 안 되면 평소처럼 둬요.",
        "♥A 없이 처음에 다섯 장 이하면 평소처럼 넘겨요. 평소처럼 넘겼거나 카드를 넘기지 않는 판에서는, 시작할 때 ♥A가 없으면 노리지 말고 평소처럼 둬요. 다섯 장일 때와 이런 판에서는 어느 쪽이 나은지 뚜렷하지 않아서 단순하게 정했어요.",
      ],
      record: sceneOf(GOOD_HAND).record,
    },
    {
      kind: "explain",
      title: "아무도 막지 못하는 문 슛",
      body: [
        "판이 끝나 갈 때는 남은 카드가 적어서, 문 슛이 틀림없는지 끝까지 따질 수 있어요. 여기서는 따지는 연습을 하도록 네 사람의 손을 모두 보여 줄게요.",
        "이 판은 네 턴이 남았고, 지금까지 나온 점수 카드를 모두 내가 먹어서 21점이에요. 남은 점수 카드 다섯 장까지 모두 먹으면 문 슛이에요.",
        "**다른 세 사람이 문 슛을 막으려고 가장 좋은 카드를 내도 남은 점수 카드를 모두 먹을 수 있으면, 틀림없는 문 슛이에요.** 남이 실수해야 되는 문 슛은 틀림없는 문 슛이 아니에요.",
        "실제 판에서는 남의 손이 보이지 않아요. 대신 나온 하트를 세면 남에게 어떤 하트가 남았는지는 알 수 있어요.",
      ],
      record: openRecord(SHOOT_EXAMPLES.top.game),
    },
    {
      kind: "explain",
      title: "하트로 시작할 때는 높은 것부터",
      body: [
        "**내 하트가 남은 하트 가운데 가장 높으면, 하트로 시작할 때 가장 높은 하트부터 내요.** 하트로 시작하면 하트를 가진 사람은 하트를 내야 해요. 남의 하트를 먼저 다 거두면, 남은 낮은 하트로도 이길 수 있어요.",
        `앞에서 본 판이에요. 남에게 있는 하트는 민준의 ♥6과 서연의 ♥3이에요. ♥7로 시작하면 둘 다 먹고, 그 뒤에는 ♥5와 ♥4를 이길 사람이 없어요. ${exampleResult("top", "H7")}`,
        `♥4나 ♥5부터 내면 민준이 ♥6으로 이겨요. ♥4를 냈을 때는 이렇게 끝나요. ${exampleResult("top", "H4")}`,
        "하트가 깨지기 전에는 하트로 시작할 수 없어요. 그동안은 다른 무늬에서 그 무늬의 남은 카드 가운데 가장 높은 카드로 시작해요. 그런 카드가 없으면 하트가 아닌 카드 가운데 가장 높은 카드로 시작해요.",
        "하트가 깨진 뒤에 남에게 더 높은 하트가 있을 때는 뒤의 「그만둘 때」에서 볼게요.",
      ],
      record: exampleRecord("top"),
    },
    topLead,
    {
      kind: "explain",
      title: "따라 낼 때는 이길 만큼만",
      body: [
        "남이 하트로 시작한 턴은 하트를 한 장만 써서 이기면 돼요. **틀림없이 이기는 하트가 여럿이면, 그 가운데 가장 낮은 것을 내요.** 더 높은 하트는 뒤 턴에 쓰도록 남겨요.",
        "이기는지 보려면 지금까지 나온 하트와, 아직 내지 않은 사람의 하트를 모두 봐요.",
        `이 판은 ♥2와 ♥9가 나왔고, 뒤에 낼 민준에게는 ♥3과 ♥7뿐이에요. ♥10이면 틀림없이 이겨요. 남은 ♥A, ♥K, ♥Q로 다음 세 턴도 이겨요. ${exampleResult("follow", "H10")}`,
        `♥A로 이기면 ♥10이 남아요. 서연에게 ♥J가 있어서, ♥10으로 시작한 턴은 서연이 이길 수 있어요. ${exampleResult("follow", "HA")}`,
      ],
      record: exampleRecord("follow"),
    },
    topFollow,
    {
      kind: "explain",
      title: "낮은 카드로도 이길 때",
      body: [
        "**남에게 그 무늬가 한 장도 없으면, 그 무늬의 가장 낮은 카드로 시작해도 내가 이겨요.** 따라 낼 사람이 없기 때문이에요. 평소에는 점수를 떠안는 위험한 카드지만, 문 슛을 노릴 때는 이기는 카드예요.",
        `이 판은 25점을 먹었고, 남은 점수 카드는 내 ♥2 한 장뿐이에요. 남에게는 하트가 없어서 ♥2로 시작하면 내가 이겨요. ${exampleResult("bare", "H2")}`,
        `♠9부터 내면 서연이 ♠J로 이겨요. 그 뒤로 내가 선이 되지 못하면 ♥2를 남이 먹는 턴에 내게 돼요. ${exampleResult("bare", "S9")}`,
      ],
      record: exampleRecord("bare"),
    },
    bare,
    {
      kind: "explain",
      title: "져도 되는 턴",
      body: [
        "문 슛은 점수 카드를 모두 먹으면 돼요. 모든 턴을 이길 필요는 없어요. **점수 카드가 나올 수 없는 턴은 져도 되니, 이길 수 없는 카드를 그 턴에 내요.**",
        "두 가지를 봐요. **첫째, 점수 카드를 가진 사람에게 그 턴을 시작한 무늬도 있어야 해요.** 그래야 그 사람이 점수 카드를 버리지 못하고 따라 내요. **둘째, 진 뒤에도 남은 점수 카드를 모두 먹을 수 있어야 해요.**",
        "이길 카드부터 내면 그 사람이 그 무늬를 버릴 수 있어요. 그러면 나중에 그 무늬로 시작한 턴에 점수 카드를 버려요. 그래서 **두 가지가 모두 맞으면, 이길 카드보다 먼저 내요.**",
        `이 판에서 ◆5는 이길 수 없는 카드예요. 하트를 가진 민준에게 ◆9가 있어서, 지금 ◆5로 시작하면 민준은 ◆9를 내야 하고 하트가 나오지 않아요. 민준에게는 하트만 남으니 하트로 시작하고, 나는 ♥7과 ♥5로 이겨요. ${exampleResult("lose", "D5")}`,
        `♣7로 먼저 이기면 민준이 ◆9를 버려요. 그러면 ◆5를 내는 턴에 민준이 하트를 버릴 수 있어요. ${exampleResult("lose", "C7")}`,
      ],
      record: exampleRecord("lose"),
    },
    lose,
    ...mixed,
    {
      kind: "explain",
      title: "그만둘 때",
      body: [
        "**남이 점수 카드를 한 장이라도 먹었으면 바로 그만둬요.** 문 슛은 이미 막혔으니, 그때부터는 점수를 피해요.",
        "아직 나만 먹었으면, 내 가장 높은 하트를 남에게 남은 하트와 견줘요. **내 하트가 더 높거나 남에게 하트가 없으면 계속 노려요.** ♥A를 들고 있는 동안은 늘 내 하트가 더 높아요.",
        "남에게 더 높은 하트가 있거나 남에게만 하트가 있으면, 다른 무늬를 봐요. **그 무늬의 남은 카드 가운데 가장 높은 카드가 내게 있으면, 계속 노리고 그 카드로 시작해요.** 그 턴에 남이 버린 높은 하트를 내가 먹을 수 있어요.",
        "그런 카드도 없으면 그만둬요. 경우를 다 나누면 복잡해서, 정하기 쉽게 둔 기준이에요. 계속 노려도 열 판에 한두 판만 성공했어요.",
        "카드를 넘기지 않는 판에서는, 내 하트가 가장 높지 않고 먹은 점수도 12점 이하면 어느 쪽이 나은지 뚜렷하지 않았어요.",
      ],
    },
    {
      kind: "explain",
      title: "틀림없지 않으면 가장 적게",
      body: [
        "여기서는 다시 네 사람의 손을 모두 보고, 다른 세 사람이 힘을 합쳐 내 점수를 늘린다고 봐요. 그래서 「그만둘 때」의 기준 대신 판 끝까지 따져서 정해요.",
        "끝까지 따졌는데 틀림없는 문 슛이 없으면, **문 슛을 그만두고 내가 받는 점수가 가장 적은 카드**를 내요.",
        `이 판은 18점을 먹었고 세 턴이 남았어요. ♠3으로 시작하면 하나 남은 ♠6을 가진 서연이 이겨요. 문 슛은 막히지만, 나는 하트가 없어서 뒤 턴에 남은 카드를 버릴 수 있어요. ${exampleResult("stop", "S3")}`,
        `◆4로 시작하면 이번 턴은 이겨요. 하지만 ♠3이 남아서, 서연이 ♠6을 들고 있으면 문 슛은 결국 막혀요. 그사이 하트만 더 먹어요. ${exampleResult("stop", "D4")}`,
        "먼저 틀림없는 문 슛이 있는지 보고, 없을 때만 적게 받는 카드를 찾아요. 틀림없는 문 슛이 있는데 그만두면 먹은 점수를 그대로 받아요.",
      ],
      record: exampleRecord("stop"),
    },
    ...SHOOT_PROBLEMS.stop.map(shootStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**처음 받은 A·K·Q가 다섯 장 이상이고 ♥A가 있으면 가장 낮은 카드 세 장을 넘겨요. ♥A가 없으면 여섯 장 이상일 때 넘겨요.** 받은 뒤 일곱 장 이상이면 노려요. 평소처럼 넘겼거나 넘기지 않는 판에서는 일곱 장 이상에 ♥A까지 있을 때만 노려요. 그 밖에는 평소처럼 둬요.",
        "**남이 점수 카드를 먹었으면 그만둬요.** 아직 나만 먹었으면, 내 하트가 남의 하트보다 높거나, 남에게 하트가 없거나, 다른 무늬의 남은 카드 가운데 가장 높은 카드가 내게 있을 때 계속 노려요.",
        "**내 하트가 남은 하트 가운데 가장 높으면, 하트로 시작할 때 가장 높은 것부터 내요.** 남이 하트로 시작한 턴에는 틀림없이 이기는 하트 가운데 가장 낮은 것을 내요.",
        "**남에게 없는 무늬는 낮은 카드로 시작해도 이겨요.** 점수 카드가 나올 수 없는 턴은, 진 뒤에도 남은 점수 카드를 모두 먹을 수 있으면 져도 돼요. 그 턴에 낼 카드는 이길 카드보다 먼저 내요.",
        "**네 사람의 손이 모두 보이면 판 끝까지 따져요.** 틀림없는 문 슛이 되는 카드가 있으면 그것을 내고, 없으면 내가 받는 점수가 가장 적은 카드를 내요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsMoonShootLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-moon-shoot",
      title: "문 슛 노리기",
      summary:
        "문 슛을 노릴 패 알아보기, 하트를 내는 차례, 틀림없는 문 슛 찾기, 그만둘 때",
    },
    buildSteps,
  );
