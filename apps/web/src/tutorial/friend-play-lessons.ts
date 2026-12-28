/*
 * 마이티 고급 4 「프렌드의 운영」 단원(docs/60-curriculum-mighty.md 고급 4). 정체가 드러나는 때 → 다른 카드로 이기기 → 주공이 이기는
 * 턴에 싣기 → 프렌드 카드를 지금 쓰기와 아끼기 → 주공에게 선 넘기기 → 더 이기고 넘기기 → 손이 보이지 않는 판에서 선 넘기기 →
 * 어느 방법인지 알리지 않는 섞인 문제 → 정체를 알린 판과 숨긴 판의 비교 → 정리 차례다.
 *
 * 문제는 세 턴이 남고 다섯 손이 보이는 판(friend-play-boards.ts)이고, 정답이 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import { answerSlots, shuffledOrder } from "./answer-slots";
import { exampleRecord, openQuiz, resultLine } from "./endgame-lessons";
import {
  FRIEND_PLAY_EXAMPLES,
  FRIEND_PLAY_MIXED,
  FRIEND_PLAY_PROBLEMS,
  type FriendConcept,
  type FriendPlayProblem,
} from "./friend-play-boards";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";

/** 정답 화면 자리를 정하는 씨앗이기도 하다(`placer`) */
export const FRIEND_PLAY_LESSON_ID = "friend-play";

export const FRIEND_PLAY_DATA = new Map<
  Step,
  { problem: FriendPlayProblem; page: FriendConcept | "mixed" }
>();

/** 보기를 화면 차례로 놓는다. 단원의 문제를 쪽 차례대로 하나씩 넘긴다 */
type Place = (options: readonly string[], answer: string) => string[];

/** 보기 차례를 단원이 정한다. 까닭은 고급 2(joker-play-lessons.ts `placer`)와 같다 */
function placer(): Place {
  const plays = [
    ...Object.values(FRIEND_PLAY_PROBLEMS).flat(),
    ...FRIEND_PLAY_MIXED,
  ];
  const slots = answerSlots(
    FRIEND_PLAY_LESSON_ID,
    plays.map((p) => Object.keys(p.lines).length),
  );
  let next = 0;
  return (options, answer) => {
    const i = next++;
    return shuffledOrder(
      `${FRIEND_PLAY_LESSON_ID}#${i}`,
      options.length,
      options.indexOf(answer),
      slots[i] as number,
    ).map((k) => options[k] as string);
  };
}

function openStep(
  problem: FriendPlayProblem,
  page: FriendConcept | "mixed",
  place: Place,
): Step {
  // 보기와 고른 뒤의 판이 모두 `lines` 차례를 따른다
  const lines = Object.fromEntries(
    place(Object.keys(problem.lines), problem.answer).map((move) => [
      move,
      problem.lines[move] as string,
    ]),
  );
  const step = Object.assign(openQuiz({ ...problem, lines }, true), {
    placed: "프렌드의 운영",
  });
  FRIEND_PLAY_DATA.set(step, { problem, page });
  return step;
}

const shown = (page: FriendConcept) =>
  exampleRecord(FRIEND_PLAY_EXAMPLES[page], true);

/** 그 카드를 냈을 때 여당이 모두 몇 장이고 공약을 지키는지 */
const endOf = (page: FriendConcept, move: string) => {
  const { game, lines } = FRIEND_PLAY_EXAMPLES[page];
  return resultLine(game, lines[move] as string);
};

/**
 * 프렌드로 부른 카드마다, 둘째 턴을 시작할 때 프렌드의 정체를 알린 판과 숨긴 판에서 여당이 얻은 점수 카드의 평균(두 묶음을 합친
 * 600판씩). 기록은 reveal-pairs-a·b.json이고 시험이 견준다. 묶음마다의 값은 docs/60-curriculum-mighty.md 고급 4에 있다
 */
export const FRIEND_PLAY_MEASURED = {
  mighty: { shown: 15.2, hidden: 15.3 },
  joker: { shown: 14.4, hidden: 14.4 },
};

const revealRow = (
  name: string,
  { shown, hidden }: { shown: number; hidden: number },
) => [name, `${shown.toFixed(1)}장`, `${hidden.toFixed(1)}장`];

function buildSteps(): Step[] {
  const place = placer();
  const practice = (page: FriendConcept) =>
    FRIEND_PLAY_PROBLEMS[page].map((p) => openStep(p, page, place));
  return [
    {
      kind: "explain",
      title: "프렌드가 드러나는 때",
      body: [
        "주공이 부른 카드가 내 손에 있으면 내가 프렌드예요. 처음에는 나만 알아요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "표준 규칙에서는 **프렌드 카드를 낼 때 정체가 드러나요.** 다른 카드를 낼 때는 턴을 이겨도 프렌드라고 알려지지 않아요.",
        "그래서 드러나기 전에도 주공을 도울 수 있어요. 다른 카드로 턴을 이기거나, 주공이 이기는 턴에 점수 카드를 실어요.",
        "드러난 뒤에는 주공도 누가 같은 편인지 알아요. 이때부터는 선을 주공에게 넘길지, 내가 더 이길지가 중요해요.",
      ],
    },
    {
      kind: "explain",
      title: "다른 카드로 이기기",
      body: [
        "여기부터는 세 턴이 남고 다섯 사람의 손이 모두 보이는 판을 끝까지 따져 봐요. 모두가 자기 편에 가장 좋은 카드를 낸다고 봐요. 프렌드 카드는 마이티예요.",
        "야당이 이기고 있으면 마이티로 가져오고 싶어져요. **그 전에 다른 카드로도 이길 수 있는지 봐요.** 그러면 마이티로 한 턴을 더 이길 수 있어요. 내 뒤에 낼 사람이 있으면, 그 사람이 더 높은 카드로 이기지 않는지도 봐요.",
        `이 판의 기루다는 ♣이고, 야당인 민준이 ◆A로 이기고 있어요. 나는 ◆가 없으니 ♣Q로 간을 쳐서 이겨요. 다음 턴은 마이티로 이겨요. 마지막 턴은 주공인 지호가 ♣9로 간을 쳐서 이겨요. ${endOf("other", "CQ")}`,
        `마이티로 이 턴을 이기면 다음 턴도 ♣Q로 이겨요. 하지만 그때 주공인 지호의 마지막 기루다 ♣9까지 나와서, 마지막 턴은 서연이 ♥K로 이겨요. ${endOf("other", "SA")}`,
      ],
      record: shown("other"),
    },
    ...practice("other"),
    {
      kind: "explain",
      title: "주공이 이기는 턴에는 싣기",
      body: [
        "주공이 이기고 있고 내 뒤에 이길 야당이 없으면, 대개는 마이티를 쓸 까닭이 없어요. **마이티는 남기고, 남겨도 뒤의 턴을 이기지 못할 점수 카드를 실어요.**",
        `이 판의 기루다는 ♥이고, 주공인 지호가 ♣9로 이기고 있어요. ◆Q를 실으면 점수 카드 한 장을 얻어요. 다음 턴은 마이티로 이겨요. 그때 지호의 ♠J와 하린의 ♠Q까지 나와서, 마지막 턴은 ♠9로 이겨요. ${endOf("load", "DQ")}`,
        `♠9를 버려도 다음 턴은 마이티로 이겨요. 하지만 마지막 턴에 ◆Q를 내면 하린이 ◆K로 이겨요. ${endOf("load", "S9")}`,
        `마이티를 내면 주공이 이길 턴에 마이티를 쓴 거예요. 뒤의 두 턴은 하린이 ♠Q와 ◆K로 이겨요. ${endOf("load", "SA")}`,
      ],
      record: shown("load"),
    },
    ...practice("load"),
    {
      kind: "explain",
      title: "마이티를 지금 쓰는 턴",
      body: [
        "「마이티·조커·조커콜 쓰는 때」 단원에서는 손이 보이지 않는 판을 고수 컴퓨터끼리 두어 비교했어요. 평균을 보면, 야당이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 마이티를 쓰는 쪽이 나았어요. 여기서는 다섯 손을 모두 보며 왜 그런지 세어 봐요.",
        "**마이티로만 이길 수 있는 턴이면, 이 턴에 빼앗길 점수 카드부터 세어 봐요.** 내가 낼 카드와 내 뒤의 사람이 낼 카드도 함께 세요.",
        `이 판의 기루다는 ♠라서 마이티는 ◆A예요. 서연이 ♣A로 이기고 있어요. 마이티로 이기면 네 장을 얻어요. 다음 턴은 ♥A로 이겨요. 마지막 턴에 ♥10을 내면 주공인 하린이 ♠8로 간을 쳐서 이겨요. ${endOf("spend", "DA")}`,
        `♥10을 내면 서연이 이겨서 다섯 장을 빼앗겨요. 뒤의 두 턴을 모두 이겨도 한 장이 모자라요. ${endOf("spend", "H10")}`,
        "이렇게 마이티를 아껴도 뒤에 그만큼 더 얻지 못하면 지금 써요.",
      ],
      record: shown("spend"),
    },
    {
      kind: "explain",
      title: "마이티를 아끼는 턴",
      body: [
        "마이티로 이길 수 있어도 아끼는 편이 나을 때가 있어요. **이 턴에 빼앗길 장수보다 뒤에 더 얻을 장수가 많으면 아껴요.**",
        "먼저 뒤의 턴에서 얻을 장수를, 마이티를 아낄 때와 지금 쓸 때로 나눠 세어 봐요. 아낄 때 더 얻는 만큼을 이 턴에 빼앗길 장수와 견줘요. 내가 버릴 점수 카드는 뒤에 이길 수 있는지도 봐요.",
        `이 판의 기루다는 ♣이고, 하린이 ♥K로 이기고 있어요. ♠9를 버리면 한 장만 빼앗겨요. 다음 턴은 마이티로, 마지막 턴은 ◆K로 이겨요. ${endOf("save", "S9")}`,
        `마이티로 이 턴을 이기면 다음 턴은 ◆K로 이겨요. 하지만 마지막 턴에 ♠9를 내면 서연이 ♠K로 이겨요. ${endOf("save", "SA")}`,
        "마이티는 언제 쓰든 우리 편 점수니 빼고 견줘요. 뒤의 두 턴에서 아끼면 여덟 장, 지금 쓰면 네 장을 얻어요. 아끼면 뒤에 네 장을 더 얻고, 이 턴에 빼앗기는 것은 ♥K 한 장이에요. 그래서 아껴요. ♠9는 서연의 ♠K 때문에 남겨도 이기기 어려우니, 점수 카드가 적은 이 턴에 버려요.",
      ],
      record: shown("save"),
    },
    ...practice("save"),
    ...practice("spend"),
    {
      kind: "explain",
      title: "주공에게 선 넘기기",
      body: [
        "프렌드 카드로 턴을 이기면 다음 턴은 내가 선이에요. 이때 **주공이 이길 무늬를 내서 선을 넘겨요.** 주공이 높은 카드를 쥔 무늬이거나, 주공에게 없어서 간을 칠 수 있는 무늬예요. 내 손에 이길 카드가 있어도, 남겨 두어도 괜찮으면 먼저 넘겨요. 괜찮지 않을 때는 「더 이기고 넘기기」에서 봐요.",
        `이 판의 기루다는 ♣이고, 마이티와 조커는 이미 나왔어요. ♥6을 내면 주공인 지호가 ♥K로 이겨요. 뒤의 두 턴도 지호가 ♥10과 ♥J로 이겨요. ${endOf("pass", "H6")}`,
        `◆J를 내면 하린이 ◆K로 이겨요. 뒤의 두 턴도 하린이 이겨서, 지호가 쥔 ♥는 쓸모가 없어져요. ${endOf("pass", "DJ")}`,
      ],
      record: shown("pass"),
    },
    ...practice("pass"),
    {
      kind: "explain",
      title: "더 이기고 넘기기",
      body: [
        "선을 넘길 수 있어도 늘 바로 넘기는 것은 아니에요. **지금 이길 수 있는 카드가 있으면, 남겨 두어도 괜찮은지 봐요.** 먼저 쓰고 넘기는 까닭은 두 가지예요.",
        "첫째, 남겨 두면 뒤에는 이기지 못할 수 있어요. 아래 판의 ♣A가 그래요.",
        `이 판의 기루다는 ♥예요. 주공인 서연은 ♣K를 쥐고 있어요. ♣A를 내면 이 턴을 이기고, ♣K까지 나와서 다음 턴은 ♣J로 이겨요. 마지막 턴에 ♣Q를 내면 서연이 ♥8로 간을 쳐서 이겨요. ${endOf("keep", "CA")}`,
        `♣Q를 내면 서연이 ♣K로 이겨요. 다음 턴도 서연이 ♥8로 이겨요. 하지만 마지막 턴에 서연이 ◆10을 내면 ♣A로는 이기지 못하고, 민준이 ◆K로 이겨요. ${endOf("keep", "CQ")}`,
        "둘째, 남겨 둔 카드가 주공이 이길 턴을 대신 이길 수 있어요. 마이티도 제 무늬가 나오면 따라 내야 해요. 내 ♠가 마이티뿐이면 주공이 ♠로 이길 턴에도 마이티가 나가요. 그래서 드물게는 주공이 이기고 있는 턴에 마이티를 내기도 해요. 뒤에 주공이 ♠로 이길 턴을 가로채지 않으려는 거예요.",
      ],
      record: shown("keep"),
    },
    ...practice("keep"),
    {
      kind: "explain",
      title: "손이 보이지 않는 판에서 선 넘기기",
      body: [
        "실제 판에서는 다른 사람의 손이 보이지 않아요. **앞 턴의 기록에서 주공이 이길 무늬를 짐작해요.** 주공이 먼저 냈거나 높은 카드로 이겼던 무늬가 넘길 후보예요. 그 무늬의 높은 카드가 얼마나 남았는지도 세어 봐요.",
        "주공이 따라 내지 못했던 무늬도 후보예요. 주공에게 기루다가 남았으면 간을 칠 수 있어요. 야당이 더 높은 기루다로 간을 칠 수 있는지도 봐요.",
      ],
    },
    {
      kind: "explain",
      title: "어느 방법을 쓸지 고르기",
      body: [
        "지금까지는 문제를 풀기 전에 쓸 방법을 알려 줬어요. 이어지는 여섯 문제는 다시 다섯 손이 모두 보이는 판이에요. **어느 방법을 쓸 판인지부터** 골라요.",
        "표에서 누가 이기고 있는지, 내가 선인지, 프렌드 카드가 아직 내 손에 있는지를 먼저 봐요.",
      ],
    },
    ...FRIEND_PLAY_MIXED.map((p) => openStep(p, "mixed", place)),
    {
      kind: "explain",
      title: "프렌드가 누구인지 알린 판과 숨긴 판",
      body: [
        "**정체를 숨기는 것이 이로운지는 뚜렷하지 않아요.** 그래서 이 단원에서는 숨기려고 프렌드 카드를 아끼라고 하지 않아요. 앞의 문제처럼, 이 턴에 빼앗길 장수와 뒤에 더 얻을 장수를 견줘서 언제 쓸지 정해요.",
        "프렌드가 누구인지 알려지는 것만으로 손해인지 비교해 봤어요. 고수 컴퓨터끼리 같은 판을 두 번씩 두고, 한 번은 둘째 턴을 시작할 때 프렌드가 누구인지 모두에게 알렸어요. 알릴 때 프렌드 카드는 아직 프렌드의 손에 있었고, 그 뒤에는 두 번 모두 컴퓨터가 고른 대로 냈어요.",
        "**여당이 얻은 점수 카드 수에는 뚜렷한 차이가 없었어요.** 다만 컴퓨터가 알려진 프렌드를 막는 데 서툴렀을 수도 있어서, 사람끼리 둘 때 숨기는 것이 이로운지는 알 수 없어요.",
      ],
      table: {
        caption:
          "고수 컴퓨터끼리 표준 규칙의 공약 13으로 600판씩 둔 결과예요. 수는 여당이 한 판에 얻은 점수 카드의 평균이에요. 프렌드 카드가 첫 턴에 나온 판은 이미 프렌드가 드러나서 뺐어요.",
        columns: ["프렌드 카드", "알린 판", "숨긴 판"],
        rows: [
          revealRow("마이티", FRIEND_PLAY_MEASURED.mighty),
          revealRow("조커", FRIEND_PLAY_MEASURED.joker),
        ],
        note: "평균이라 판마다 다를 수 있어요.",
      },
    },
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**야당이 이기고 있으면** 다른 카드로도 이길 수 있는지 먼저 봐요. 마이티로만 이길 수 있으면, 이 턴에 빼앗길 장수와 마이티를 아끼면 뒤에 더 얻을 장수를 견줘요. 아낄 때는 남겨도 이기기 어려운 카드를 버려요. 마이티가 아니라 조커를 쥔 프렌드라면, 표준 규칙에서는 마지막 턴에 낼 수 없으니 그 전에 써요.",
        "**주공이 이기고 있고 내 뒤에 이길 야당이 없으면** 대개 마이티는 남기고, 남겨도 뒤의 턴을 이기지 못할 점수 카드를 실어요.",
        "**내가 선이면** 지금 이길 수 있는 카드부터 봐요. 그 가운데 남겨 두면 뒤에는 이기지 못하거나, 주공이 이길 턴을 대신 이기게 될 카드가 있으면 먼저 써요. 없으면 주공이 이길 무늬를 내서 선을 넘겨요.",
        "**손이 보이지 않으면** 남은 기루다와 높은 카드를 세고, 누구에게 어느 무늬가 없는지 봐요. 정체를 숨기는 것이 이로운지는 뚜렷하지 않으니, 이때도 장수를 견줘 정해요.",
        "그래도 뒤에 얻을 장수를 어림하기 어려우면 「마이티·조커·조커콜 쓰는 때」의 기준을 써요. 손이 보이지 않는 판을 고수 컴퓨터끼리 비교한 평균이에요. 야당이 이기고 있는 턴에 점수 카드가 두 장 이상 나왔으면 마이티를 쓰는 쪽이 나았고, 한 장 이하면 어느 쪽이 나은지 뚜렷하지 않았어요. 일곱째 턴까지만 비교했으니, 마지막 세 턴에서는 되도록 세어 정해요.",
      ],
    },
  ];
}

export const friendPlayLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: FRIEND_PLAY_LESSON_ID,
      title: "프렌드의 운영",
      summary: "프렌드 카드를 아끼거나 쓰기, 주공에게 싣기, 선 넘기기",
    },
    buildSteps,
  );
