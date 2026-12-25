/*
 * 마이티 고급 2 「조커콜·조커 판단」 단원(docs/60-curriculum-mighty.md 고급 2). 조커가 누구 편에 있는지 → 조커콜 카드를 누가 쥐었는지 →
 * 외치려고 선 잡기와 잡지 않기 → 같은 편이 외치게 선 넘기기 → 당하기 전에 조커 쓰기와 아끼기 → 상대편이 외치지 못하게 하기 → 어느
 * 방법인지 알리지 않는 섞인 문제 → 손이 보이지 않을 때 → 정리 차례다. 조커콜이 하는 일과 외칠지 말지는 초급 6(power-lessons.ts)에서
 * 배웠고, 여기서는 외칠 차례를 만들거나 막는다.
 *
 * 기록 문제의 답은 판 규칙만으로 정해지는 것이고, 시험이 될 수 있는 판을 모두 따져(void-worlds-suite.ts) 확인한다. 나머지 문제는 세 턴이
 * 남고 다섯 손이 보이는 판(joker-play-boards.ts)이다. 손이 보이지 않을 때 어느 쪽이 나은지는 고수끼리 둔 비교(joker-pairs-suite.ts)로
 * 말하고 채점하지 않는다.
 */
import { answerSlots, shuffledOrder } from "./answer-slots";
import { exampleRecord, openQuiz, resultLine } from "./endgame-lessons";
import {
  JOKER_PLAY_EXAMPLES,
  JOKER_PLAY_MIXED,
  JOKER_PLAY_PROBLEMS,
  type JokerPlayPage,
  type JokerPlayProblem,
} from "./joker-play-boards";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import { ME, type RecordGame, SEAT_NAMES, sceneOf } from "./mighty-record";
import { type AsksStandard, asStandard } from "./standard-rules";

/** 정답 화면 자리를 정하는 씨앗이기도 하다(`placer`) */
export const JOKER_PLAY_LESSON_ID = "joker-play";

/* ---------- 기록 문제 ---------- */

export type JokerSide = "foe" | "ours" | "unknown";

export const JOKER_SIDES: Record<JokerSide, string> = {
  foe: "상대편에게 있어요",
  ours: "우리 편에게 있어요",
  unknown: "아직 알 수 없어요",
};

/** 조커가 어느 편에 있나, 내 조커에 조커콜을 외칠 수 있는 사람은 누구인가 */
export type JokerReadProblem = { explain: string; game: RecordGame } & (
  | { asked: "side"; right: JokerSide }
  | { asked: "caller"; right: number }
) &
  AsksStandard;

export const JOKER_READS: Record<
  JokerReadProblem["asked"],
  readonly JokerReadProblem[]
> = {
  side: [
    {
      asked: "side",
      right: "foe",
      game: {
        hands: [
          "D6 CK SQ C3 HJ H10 H8 D4 DQ H4",
          "C9 S9 S10 DJ DK S7 HQ H5 D3 H7",
          "S3 H6 SK CQ D2 D5 C4 C2 JK C7",
          "H2 SA HK S5 D7 HA CJ CA C6 DA",
          "C10 C8 C5 D10 S4 S6 H9 H3 SJ D9",
        ],
        kitty: "D8 S8 S2",
        declarer: 3,
        goal: "H13",
        buried: "S2 S5 C6",
        friend: "JK",
        tricks: ["CA C5 CK C9 CQ", "DA D9 D4 D3 D2", "HA H3 H4 H5 H6"],
      },
      explain:
        "프렌드 카드가 조커예요. 내 손에는 조커가 없으니 나는 야당이고, 조커를 쥔 프렌드는 상대편이에요. 민준·서연·하린 가운데 누구인지는 아직 몰라요.",
    },
    {
      asked: "side",
      right: "unknown",
      game: {
        hands: [
          "H4 S3 C9 HJ SJ D7 C6 C3 HK S6",
          "H7 S4 S9 D6 CQ S8 H6 C8 D3 C4",
          "DK D10 DQ SA CK S2 D5 C5 CJ H2",
          "C2 SK H3 D4 HQ D2 H10 D9 D8 DA",
          "CA JK SQ H9 C7 C10 S10 H5 S5 S7",
        ],
        kitty: "DJ H8 HA",
        declarer: 4,
        goal: "S13",
        buried: "H5 DJ C7",
        friend: "DA",
        tricks: ["CA C6 C4 C5 C2", "HA H4 H6 H2 H10", "S5 S6 S8 SA DA"],
      },
      explain:
        "지호가 마이티 ◆A를 내서 프렌드로 드러났지만, 조커는 아직 나오지 않았어요. 상대편인 하린과 지호에게도, 같은 야당인 민준과 서연에게도 있을 수 있어요. 하린이 묻었을 수도 있어요.",
    },
  ],
  caller: [
    {
      asked: "caller",
      right: 4,
      game: {
        hands: [
          "H9 SK C8 SJ C7 H10 HQ C5 CJ JK",
          "DQ D5 H7 S8 DK S7 HJ S3 HK D9",
          "HA D10 H5 S2 SQ H2 C4 C6 H6 D2",
          "D3 H4 S6 SA CA DA H3 H8 DJ C2",
          "CK S9 CQ D7 S10 S5 C10 C3 C9 D8",
        ],
        kitty: "S4 D6 D4",
        declarer: 3,
        goal: "D14",
        buried: "H4 H3 H8",
        friend: "JK",
        tricks: [
          "CA C9 CJ D5 C4",
          "S3 SQ S4 S10 SK",
          "C5 D9 C6 C2 C10",
          "S7 S2 S6 S9 SJ",
          "C7 DQ H2 DA CQ",
        ],
      },
      explain:
        "5턴의 선 무늬는 ♣인데 민준은 ◆Q를, 서연은 ♥2를, 지호는 ◆A를 냈어요. 세 사람에게는 ♣가 없으니 ♣3도 없어요. 나는 프렌드이고, 남은 하린은 상대편이라 선이 되면 외칠 수도 있어요.",
    },
    {
      asked: "caller",
      right: 2,
      game: {
        hands: [
          "H2 S3 C8 D3 CQ SJ S10 C6 JK CK",
          "SQ H7 H4 S4 D9 S9 S8 S5 HK H6",
          "C3 DA DQ C5 C10 C2 SK CA D5 HJ",
          "D6 C4 C7 H5 C9 D7 H10 H9 HA SA",
          "DJ D2 CJ HQ D10 S6 D4 S2 H3 D8",
        ],
        kitty: "DK S7 H8",
        declarer: 3,
        goal: "H13",
        buried: "C4 C7 C9",
        friend: "JK",
        tricks: [
          "D6 D8 D3 D9 DQ",
          "C2 H5 CJ C6 H6",
          "S4 SK S7 S2 S3",
          "C5 H8 HQ C8 HK",
        ],
      },
      explain:
        "2턴의 선 무늬는 ♣인데 지호는 ♥5를, 민준은 ♥6을 냈어요. 4턴의 선 무늬도 ♣인데 하린은 ♥Q를 냈어요. 세 사람에게는 ♣가 없으니 ♣3을 쥐고 있을 수 있는 사람은 서연뿐이에요. 나는 프렌드이고 서연은 상대편이라, 서연이 선이 되면 외칠 수도 있어요.",
    },
  ],
};

/* ---------- 쪽 ---------- */

export const JOKER_READ_DATA = new Map<Step, JokerReadProblem>();
export const JOKER_PLAY_DATA = new Map<
  Step,
  { problem: JokerPlayProblem; page: JokerPlayPage | "mixed" }
>();

const OTHER_SEATS = SEAT_NAMES.map((_, seat) => seat).filter((s) => s !== ME);

/** 보기를 화면 차례로 놓는다. 단원의 문제를 쪽 차례대로 하나씩 넘긴다 */
type Place = <T>(options: readonly T[], answer: T) => T[];

/**
 * 보기 차례를 단원 글이 정한다(`placed`). 목록 전체 섞기(`lessonQuizOrders`)에 맡기면 이 단원을 더하는 것만으로 다른 단원의 정답
 * 자리가 모두 다시 정해져, 문제를 고치지 않은 단원이 지름길 기준을 넘을 수 있다
 */
function placer(): Place {
  const plays = [
    ...Object.values(JOKER_PLAY_PROBLEMS).flat(),
    ...JOKER_PLAY_MIXED,
  ];
  const slots = answerSlots(JOKER_PLAY_LESSON_ID, [
    ...JOKER_READS.side.map(() => Object.keys(JOKER_SIDES).length),
    ...JOKER_READS.caller.map(() => OTHER_SEATS.length),
    ...plays.map((p) => Object.keys(p.lines).length),
  ]);
  let next = 0;
  return (options, answer) => {
    const i = next++;
    return shuffledOrder(
      `${JOKER_PLAY_LESSON_ID}#${i}`,
      options.length,
      options.indexOf(answer),
      slots[i] as number,
    ).map((k) => options[k] as (typeof options)[number]);
  };
}
const PLACED = "조커 판단";

function readStep(problem: JokerReadProblem, place: Place): Step {
  const side = problem.asked === "side";
  const [options, right] = side
    ? [Object.values(JOKER_SIDES), JOKER_SIDES[problem.right as JokerSide]]
    : [
        OTHER_SEATS.map((s) => SEAT_NAMES[s] as string),
        SEAT_NAMES[problem.right as number] as string,
      ];
  const placed = place(options, right);
  const step: Step = {
    kind: "quiz",
    question: asStandard(
      problem,
      side
        ? "내 손에 조커콜 카드 ♣3이 있어요. **조커는 어느 편에 있을까요?**"
        : "내가 조커를 쥐고 있어요. **조커콜 카드 ♣3을 쥐고 있을 수 있는 사람은 누구일까요?**",
    ),
    record: sceneOf(problem.game).record,
    options: placed,
    answer: placed.indexOf(right),
    placed: PLACED,
    explain: problem.explain,
  };
  JOKER_READ_DATA.set(step, problem);
  return step;
}

function openStep(
  problem: JokerPlayProblem,
  page: JokerPlayPage | "mixed",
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
    placed: PLACED,
  });
  JOKER_PLAY_DATA.set(step, { problem, page });
  return step;
}

const shown = (page: JokerPlayPage) =>
  exampleRecord(JOKER_PLAY_EXAMPLES[page], true);

/** 그 카드를 냈을 때 여당이 모두 몇 장이고 공약을 지키는지 */
const endOf = (page: JokerPlayPage, move: string) => {
  const { game, lines } = JOKER_PLAY_EXAMPLES[page];
  return resultLine(game, lines[move] as string);
};

/** 손이 보이지 않는 판에서 잰 결과. 방향과 숫자는 시험이 기록(joker-pairs-a.json·joker-pairs-b.json)과 견준다 */
export const JOKER_MEASURED = {
  places:
    "고수 컴퓨터 다섯이 공약부터 둔 판에서 주공이 마이티를 부른 2,000판을 셌어요. 조커는 **971판에서 주공에게**, 172판에서 프렌드에게, 857판에서 야당 세 사람 가운데 한 사람에게 있었어요.",
  /** 같은 기록을 「조커를 쥐지 않은 야당」의 자리에서 센 비율 */
  foeView:
    "내가 야당이고 조커가 내 손에 없다면, 조커가 다른 야당에게 있을 자리는 둘로 줄어요. 그런 자리에서만 세면 **주공에게 약 57%, 프렌드에게 약 10%**, 다른 야당 두 사람에게 약 33%예요. 상대편에게 있을 때가 더 많으니, 상대편의 조커부터 생각해 봐요.",
  leadCall:
    "**프렌드 카드가 조커인 판에서, 조커콜 카드를 쥐고 선이 된 야당은 외치는 쪽이 나았어요.** 기루다가 아닌 다른 카드 가운데 가장 낮은 카드를 냈을 때보다 여당의 점수 카드가 평균 1.4장 적었어요.",
  callFriend:
    "프렌드 카드가 마이티인 판에서, 마이티를 내서 드러난 프렌드가 선이 되어 조커콜 카드를 낼 때도 비교했어요. 조커콜을 외친 것과 외치지 않은 것은 차이가 작았어요.",
  jokerTrump:
    "주공이 선일 때, 조커를 내며 기루다를 부른 것과 가장 높은 기루다를 낸 것은 차이가 작았어요.",
  jokerRich:
    "조커로만 이길 수 있는 턴에 점수 카드가 두 장 이상 나왔을 때는, 가장 낮은 카드를 냈을 때보다 조커를 썼을 때 여당의 점수 카드가 조금 많았어요. 하지만 조커를 쓰는 쪽이 낫다고 할 만큼 뚜렷하지는 않았어요.",
  jokerPoor:
    "나온 점수 카드가 한 장 이하일 때는, 조커를 쓴 것과 아낀 것의 차이가 작았어요.",
  /** 비교한 턴. 자리마다 넷째 턴까지가 열에 아홉이 넘는다 */
  early:
    "다르게 둔 턴은 둘째 턴부터 일곱째 턴 사이인데, 열에 아홉은 넷째 턴까지였어요. 판의 앞쪽에서만 확인한 결과예요.",
};

function buildSteps(): Step[] {
  const place = placer();
  const practice = (page: JokerPlayPage) =>
    JOKER_PLAY_PROBLEMS[page].map((p) => openStep(p, page, place));
  return [
    {
      kind: "explain",
      title: "조커가 어느 편에 있는지부터",
      body: [
        "선이 조커콜 카드를 내며 「조커콜!」을 외치면 조커가 힘을 잃어요. 조커콜 카드는 ♣3이고, 기루다가 ♣이면 ♠3이에요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "상대편의 조커에는 외치고 싶고, 우리 편의 조커는 지키고 싶어요. 그래서 **조커가 어느 편에 있는지**부터 봐요.",
        "먼저 볼 것은 주공이 부른 프렌드 카드예요. 주공은 자기 손에도 묻은 카드에도 없는 카드만 프렌드로 부를 수 있어요. **프렌드 카드가 조커라면, 조커는 아직 드러나지 않은 프렌드가 쥐고 있어요.**",
        "프렌드 카드가 다른 카드라면 조커를 쥔 사람은 따로 찾아야 해요.",
      ],
    },
    ...JOKER_READS.side.map((p) => readStep(p, place)),
    {
      kind: "explain",
      title: "주공이 마이티를 불렀을 때의 조커",
      body: [
        "프렌드 카드가 마이티면 조커가 어디 있는지는 확실하지 않아요. 대신 어디에 자주 있는지는 세어 볼 수 있어요.",
        JOKER_MEASURED.places,
        JOKER_MEASURED.foeView,
        "이것은 많은 판을 센 비율이에요. 지금 이 판의 조커가 거기 있다는 뜻은 아니에요. 조커가 이미 나왔으면 누가 냈는지부터 봐요.",
      ],
    },
    {
      kind: "explain",
      title: "조커콜 카드를 쥘 수 있는 사람 찾기",
      body: [
        "내가 조커를 쥐었다면 반대로 **조커콜 카드가 누구에게 있는지** 봐요. 조커콜 카드가 이미 나왔거나 내 손에 있으면 조커콜을 당할 일이 없어요.",
        "아직 나오지 않았다면 그 무늬로 시작한 턴을 봐요. 선 무늬가 있으면 따라 내야 하니, **♣로 시작한 턴에 다른 무늬를 낸 사람에게는 ♣3이 없어요.** 기루다가 ♣인 판에서는 ♠로 시작한 턴과 ♠3을 봐요.",
        "마이티나 조커는 선 무늬가 있어도 낼 수 있어요. 그 두 장을 낸 사람은 빼지 않아요.",
        "이렇게 빼고 남은 사람이 모두 같은 편이면 조커콜 걱정 없이 조커를 아낄 수 있어요. 주공이 조커콜 카드를 묻었을 수도 있어요.",
      ],
    },
    ...JOKER_READS.caller.map((p) => readStep(p, place)),
    {
      kind: "explain",
      title: "조커콜을 외치려고 선 잡기",
      body: [
        "조커콜은 선만 외칠 수 있어요. 조커콜 카드가 내 손에 있어도 선이 아니면 소용없어요. **이 턴을 이기면 다음 턴의 선이 되어 외칠 수 있어요.**",
        "여기부터는 세 턴이 남고 다섯 사람의 손이 모두 보이는 판을 끝까지 따져 봐요. 모두가 자기 편에 가장 좋은 카드를 낸다고 봐요.",
        `이 판의 기루다는 ♣이고, 나는 ♠3을 쥔 야당이에요. 같은 야당인 서연이 ♥Q로 이기고 있어요. 보통은 그대로 두지만, 외칠 수 있는 사람은 ♠3을 쥔 나뿐이에요. 그래서 ♣9로 간을 쳐서 내가 선이 돼요. 다음 턴에 ♠3을 내며 외치면 하린의 조커가 힘없이 나와요. ${endOf("take", "C9")}`,
        `◆Q를 내면 이 턴은 서연이 이겨요. 다음 턴은 하린이 조커로 이겨요. ${endOf("take", "DQ")}`,
      ],
      record: shown("take"),
    },
    ...practice("take"),
    {
      kind: "explain",
      title: "선을 잡지 않는 편이 나은 판",
      body: [
        "선을 잡으면 외칠 수 있어도 참는 편이 나을 때가 있어요. 선을 잡느라 쓴 카드가 뒤에 더 큰 일을 할 카드라면 손해예요. **이 턴을 이기는 데 드는 카드와 외쳐서 얻는 것을 견줘 봐요.**",
        `이 판의 기루다는 ♥이고, 나는 ♥A와 ♣3을 쥔 주공이에요. ♥A로 간을 치면 선이 되어, 다음 턴에 ♣3을 내며 외칠 수 있어요. 그러면 하린의 조커는 힘을 잃어요. 하지만 ♥A를 이미 써서, 마지막 턴은 하린이 ♥K로 간을 쳐서 내 ♣A를 가져가요. ${endOf("yield", "HA")}`,
        `♣A를 내고 참으면, 뒤에 내는 프렌드 서연이 ♥10으로 간을 쳐서 ♣A까지 가져와요. 다음 턴은 하린이 조커로 이겨요. 마지막 턴에는 남긴 ♥A로 하린의 ♥K를 이겨서 세 장을 얻어요. ${endOf("yield", "CA")}`,
      ],
      record: shown("yield"),
    },
    ...practice("yield"),
    {
      kind: "explain",
      title: "같은 편이 외치게 선 넘기기",
      body: [
        "조커콜 카드가 같은 편에게 있으면 그 사람이 선이 되어야 해요. **같은 편이 이길 수 있는 카드를 내서 선을 넘겨요.**",
        `이 판의 기루다는 ♥이고, 나는 주공이에요. 프렌드인 지호가 마이티와 ♣3을 쥐고 있어요. ◆9를 내면 지호가 마이티로 이겨서 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서 하린의 조커가 힘없이 나오고, 내 ♥6이 이겨요. ${endOf("pass", "D9")}`,
        `♥7을 내면 지호가 외치기 전에 하린이 조커로 이겨요. 조커가 이미 나왔으니 지호의 ♣3은 보통 카드예요. ${endOf("pass", "H7")}`,
        "같은 편이 이 턴에 조커콜 카드를 써 버리지 않는지도 봐요. 외치지 않고 나온 조커콜 카드는 보통 카드예요.",
      ],
      record: shown("pass"),
    },
    ...practice("pass"),
    {
      kind: "explain",
      title: "조커콜을 당하기 전에 조커 쓰기",
      body: [
        "이번에는 내가 조커를 쥐었고, 조커콜 카드는 상대편에게 있어요. **그 상대편이 선이 되면 조커콜을 당할 수 있어요.** 그러면 조커로 한 턴도 이기지 못해요.",
        `이 판의 기루다는 ◆이고, 나는 프렌드예요. ♣3을 쥔 하린이 ◆J로 간을 쳐서 이기고 있어요. 조커로 이 턴을 이기면 하린은 선이 되지 못해요. 다음 턴은 내 ♠Q가 이겨서 네 장을 얻어요. ${endOf("escape", "JK")}`,
        `♠Q를 내고 조커를 아끼면 이 턴은 하린이 이겨요. 다음 턴에 하린이 ♣3을 내며 외쳐서 내 조커가 힘을 잃어요. ${endOf("escape", "SQ")}`,
      ],
      record: shown("escape"),
    },
    ...practice("escape"),
    {
      kind: "explain",
      title: "조커를 아껴도 되는 판",
      body: [
        "상대편에게 조커콜 카드가 있어도 늘 서두를 필요는 없어요. 조커콜은 선만 외칠 수 있으니, **다음 턴의 선이 나나 같은 편이면 다음 턴에는 당하지 않아요.**",
        `이 판의 기루다는 ♠이고, 나는 주공이에요. ♣3을 쥔 지호가 ♣K로 이기고 있어요. 조커 대신 ♠9로 간을 쳐도 이 턴을 이길 수 있어요. 그러면 다음 턴의 선이 나라서, 조커를 먼저 내서 또 이겨요. 마지막 턴은 프렌드인 서연이 마이티로 이겨요. ${endOf("wait", "S9")}`,
        `조커로 이 턴을 이기고 다음 턴에 ♠9를 내면, 민준이 ♠A를 내서 서연이 마이티로 이겨야 해요. 마이티가 먼저 나온 뒤라, 마지막 턴에는 하린이 ♣9로 이겨서 ◆J와 ♥K를 가져가요. ${endOf("wait", "JK")}`,
        "조커는 마지막 턴에 낼 수 없어요. 아낄 때는 그 전에 조커로 이길 턴이 남았는지 함께 봐요.",
      ],
      record: shown("wait"),
    },
    ...practice("wait"),
    {
      kind: "explain",
      title: "상대편이 외치지 못하게 하기",
      body: [
        "조커가 같은 편에게 있고 조커콜 카드가 상대편에게 있으면, **그 상대편이 선이 되지 못하게 해요.** 내가 이기는 방법도 있고, 같은 편이 이기게 하는 방법도 있어요.",
        `이 판의 기루다는 ◆이고, 나는 주공이에요. 프렌드인 지호가 조커를, 하린이 ♣3을 쥐고 있어요. 하린이 ♣K로 이기고 있는 이 턴에 ◆7로 간을 치면 내가 선이 돼요. 다음 턴에 ♥10을 내면 지호가 조커로 이겨요. ${endOf("deny", "D7")}`,
        `♥Q를 내면 이 턴은 하린이 이겨요. 다음 턴에 하린이 ♣3을 내며 외쳐서 지호의 조커가 힘을 잃고, 서연이 ♣Q로 이겨요. ${endOf("deny", "HQ")}`,
      ],
      record: shown("deny"),
    },
    ...practice("deny"),
    {
      kind: "explain",
      title: "어느 방법을 쓸지 고르기",
      body: [
        "지금까지는 문제를 풀기 전에 쓸 방법을 알려 줬어요. 이어지는 여섯 문제는 **어느 방법을 쓸 판인지부터** 골라요.",
        "표에서 조커를 쥔 사람과 조커콜 카드를 쥔 사람을 먼저 찾아요. 그다음에는 이 턴을 누가 이겨서 다음 턴의 선이 될지 따져요.",
      ],
    },
    ...JOKER_PLAY_MIXED.map((p) => openStep(p, "mixed", place)),
    {
      kind: "explain",
      title: "손이 보이지 않을 때",
      body: [
        "실제 판에서는 다른 사람의 손이 보이지 않아요. 그래서 표준 규칙으로 판을 많이 두어 비교해 봤어요. 같은 판에서 한 번만 다르게 두고, 나머지는 모두 고수 컴퓨터 다섯이 뒀어요. 공약은 모두 13이에요.",
        JOKER_MEASURED.early,
        JOKER_MEASURED.leadCall,
        "**그래서 이런 야당이라면 판의 앞쪽에서 선이 되었을 때 조커콜부터 생각해요.** 「마이티·조커·조커콜 쓰는 때」에서는 ♣3을 외치며 낸 것과 외치지 않고 낸 것을 비교했고, 여기서는 ♣3 대신 다른 카드를 낸 것과 비교했어요.",
        JOKER_MEASURED.callFriend,
      ],
    },
    {
      kind: "explain",
      title: "손이 보이지 않을 때의 주공의 조커",
      body: [
        "조커를 쥔 주공이 마이티를 프렌드로 부른 판도 같은 방법으로 비교했어요. 모두 프렌드가 아직 드러나지 않았을 때예요. 「마이티·조커·조커콜 쓰는 때」에서 비교한 것은 야당의 조커였어요.",
        `조커를 먼저 내면 무늬 하나를 부르고, 다른 사람은 그 무늬를 따라 내야 해요. ${JOKER_MEASURED.jokerTrump}`,
        `${JOKER_MEASURED.jokerRich} 지금 이기는 사람이 숨은 프렌드인 판도 섞여 있어요.`,
        JOKER_MEASURED.jokerPoor,
        "**그래서 주공의 조커는 평균만 보고 정하지 않아요.** 상대편이 조커콜을 외칠 수 있는지, 조커로 이길 턴이 뒤에 남았는지를 보고 정해요.",
      ],
    },
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**조커와 조커콜 카드가 각각 어느 편에 있는지** 먼저 봐요. 프렌드 카드와 따라 내지 않은 무늬가 실마리예요.",
        "**상대편에게 조커가 있으면** 조커콜 카드를 쥔 우리 편이 선이 되게 해요. 다만 선을 잡느라 더 쓸모 있는 카드를 쓰지는 않는지 견줘 봐요.",
        "**우리 편에게 조커가 있으면** 조커콜 카드를 쥔 상대편이 선이 되지 못하게 해요. 막을 수 없으면 당하기 전에 조커를 써요.",
        "다음 턴의 선이 우리 편이면 조커를 아껴도 돼요. 마지막 턴에는 조커를 낼 수 없다는 것만 잊지 않아요.",
        "**손이 보이지 않을 때는** 프렌드 카드가 조커인 판에서 선이 된 야당이면 조커콜부터 생각해요. 나머지는 차이가 작거나 뚜렷하지 않았으니, 그 판에서 보이는 것으로 정해요.",
      ],
    },
  ];
}

export const jokerPlayLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: JOKER_PLAY_LESSON_ID,
      title: "조커콜·조커 판단",
      summary: "조커콜을 외칠 차례 만들기, 상대편의 조커콜 막기",
    },
    buildSteps,
  );
