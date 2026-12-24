// 배우기 문제마다 정답을 어디에서 확인하는지 빠짐없이 적는다. 새 문제는 다음 가운데 한 곳에 넣어야 통과한다.
//
// - 표(quiz-answers-*-fixture.ts): 그림을 읽거나 보기대로 쳐 본다. 크기·해법마다 시험 파일이 하나씩 돌린다
// - 다른 시험(ELSEWHERE): 그 강의 시험이 정답을 본다. 큐브로 보는 것과 자료·글과 견줄 뿐인 것을 나눠 적는다
// - 사람이 읽은 목록(READ_BY_HAND): 시험이 정답을 보지 않는다
import { describe, expect, it } from "vitest";

import { TABLE_222 } from "./quiz-answers-222-fixture";
import { TABLE_333 } from "./quiz-answers-333-fixture";
import { TABLE_BEGINNER } from "./quiz-answers-beginner-fixture";
import { TABLE_BIG } from "./quiz-answers-big-fixture";
import { TABLE_CFOP } from "./quiz-answers-cfop-fixture";
import { TABLE_METHODS } from "./quiz-answers-methods-fixture";
import { quizAnswersSuite } from "./quiz-answers-suite";
import { QUIZZES, type Quiz, quizOf } from "./quiz-fixture";
import type { QuizTable, Read } from "./quiz-read-fixture";
import { STAGE_SPECS } from "./stage-map";

/** 해법 지도의 「○○ 다음에 할 단계는?」: 단계 자료의 바로 다음 단계 이름 */
const TABLE_STAGES: QuizTable = {
  read: [],
  data: QUIZZES.filter((q) => q.question.endsWith("다음에 할 단계는?")).map(
    (quiz): Read => [
      quiz.lesson,
      "다음에 할 단계는",
      () => {
        const course = quiz.lesson.replace(/-map$/, "");
        const stages = STAGE_SPECS[course]?.stages ?? [];
        const now = stages.findIndex((s) =>
          quiz.question.includes(`「${s.title}」`),
        );
        return stages[now + 1]?.title as string;
      },
    ],
  ),
  tries: [],
  situation: [],
};
quizAnswersSuite(TABLE_STAGES);

const TABLES = [
  TABLE_STAGES,
  TABLE_222,
  TABLE_333,
  TABLE_BEGINNER,
  TABLE_CFOP,
  TABLE_METHODS,
  TABLE_BIG,
];

/** 다른 시험이 정답을 보는 문제: 강, 물음, 시험 파일, 문제 수. 수가 다르면 새 문제가 저절로 묻어 들어온 것이다 */
type Elsewhere = [lesson: RegExp, question: RegExp, test: string, n: number];
const ELSEWHERE: Record<"큐브" | "자료" | "글", Elsewhere[]> = {
  // 그 시험이 같은 그림에서 수를 치거나 자리를 읽어 정답이 말하는 사실을 확인한다
  큐브: [
    [/^333-piece-moves$/, /어느 쪽/, "pieces", 1],
    [/^333-picture-centers$/, /어느 것/, "picture-lessons", 1],
    [/^333-tf-/, /어떻게 잡아야/, "twist-first-grip", 7],
    [/^cfop-f2l-pair$/, /붙었나요|어느 쪽에서/, "flow-advanced", 3],
    [
      /^cfop-1lll-o/,
      /코너 꼴은 어느 것|^모양대로 쥐었어요/,
      "cfop-1lll-lessons",
      350,
    ],
    [/^zz-coll-/, /^모양대로 쥐었어요/, "zz-coll-lessons", 7],
    [/^zz-zbll-/, /^모양대로 쥐었어요|기준 스티커와/, "zz-zbll-lessons", 41],
    [/^yau-cross3$/, /./, "yau-path", 10],
    [/^yau-side-centers$/, /./, "yau-path", 12],
    [/^yau-edges$/, /./, "yau-path", 10],
    [/^yau-finish$/, /자리가 바뀐 것/, "yau-path", 1],
    [/^444-pieces$/, /무슨 색/, "basics-sizes", 1],
    [/^555-centers$/, /대각선 자리/, "flow-advanced", 1],
    [/^bld-(edges|corners)$/, /글자는/, "flow-advanced", 3],
    [/^bld-corners$/, /돌아갔어요/, "flow-advanced", 1],
  ],
  // 단계·경우·글자 목록에서 읽은 값과 견준다
  자료: [
    [/-finale$/, /맞추는 차례로/, "finale", 13],
    [/^cfop-1lll-o/, /공식만 치면|몇 가지/, "cfop-1lll-lessons", 50],
    [/^bld-edges$/, /준비 수는/, "flow-advanced", 1],
    [/^bld-letters$/, /코너 스티커의 글자는/, "flow-advanced", 1],
  ],
  // 정답 글을 그대로 적어 두고 견준다. 글이 바뀐 것만 잡고, 맞는 답인지는 사람이 읽었다
  글: [
    [/^333-beginner-map$/, /몇째 단계|모두 몇 개/, "stage-map", 2],
    [/^333-start$/, /있어야 할 곳에 두는/, "pieces", 1],
    [/^333-piece-moves$/, /방향으로|맞췄다고/, "pieces", 2],
    [/^cfop-1lll-intro$/, /윗면 돌리기는/, "cfop-1lll-lessons", 1],
  ],
};

/** 시험이 정답을 보지 않아 사람이 물음·보기·설명을 함께 읽고 맞는지 본 문제: 갈래 → [강, 물음의 일부] */
const READ_BY_HAND: Record<string, [string, string][]> = {
  "해법의 차례와 단계 이름: 큐브가 아니라 가르치는 차례가 정한다": [
    ["222-from333-corners", "2×2에는 없는 단계"],
    ["222-from333-map", "어느 단계와 같을까요"],
    ["222-ortega", "첫 단계에서 할 일"],
    ["333-2look-intro", "아래 두 층은 어떻게 맞출까요"],
    ["333-2look-intro", "모두 위를 보게 하는 단계"],
    ["333-2look-map", "방향은 언제 맞출까요"],
    ["333-corners-first-map", "어떤 모습일까요"],
    ["333-twist-first-map", "무엇부터 맞출까요"],
    ["444-pieces", "무엇부터 맞출까요"],
    ["444-pieces", "축소법의 차례"],
    ["555-pieces", "축소법의 차례"],
    ["cfop-full", "공식을 몇 번"],
    ["cfop-map", "먼저 맞추는 것은"],
    ["cfop-overview", "한꺼번에 맞추는 단계"],
    ["cfop-overview", "흰 십자는 어디에"],
    ["cfop-overview", "마지막 층은 어떻게"],
    ["bld-op-map", "큐브를 보는 때"],
    ["roux-fb", "가장 먼저 넣는 조각"],
    ["big67-edges", "먼저 모으는 것은"],
    ["444-edges", "어디에서 묶을까요"],
    ["555-last-two-edges", "어디서 묶을까요"],
    ["555-centers", "초록 센터를 만들 면은"],
  ],
  "무엇을 보고 고르나: 그림이 아니라 보는 법을 묻는다": [
    ["222-first-layer-up", "다 됐는지 어떻게"],
    ["222-from333-first-layer-up", "다 됐는지 어떻게"],
    ["222-from333-corners", "제자리를 무엇으로"],
    ["222-pieces", "제자리는 무엇으로"],
    ["333-2look-cross", "보는 것은"],
    ["333-2look-intro", "보고 고르는 것은"],
    ["333-ll-cross", "보는 것은"],
    ["333-one-alg-eo", "보는 것은"],
    ["333-tf-eo", "보는 것은"],
    ["333-cf-intro", "무엇을 지켜야"],
    ["333-cf-intro", "제자리는 무엇으로"],
    ["333-piece-moves", "무엇을 옮길까요"],
    ["333-cross-eight", "먼저 할 일은"],
  ],
  "모든 섞기에서 늘 그런가: 몇 가지를 쳐 보는 것으로는 답이 되지 않는다": [
    ["222-beginner-map", "쓰는 공식은"],
    ["222-from333-corners", "그대로 쓸 수 있는 것"],
    ["333-picture-centers", "하나만 90° 돌아"],
    ["333-cross-eight", "몇 수 안에"],
    ["444-as-333", "패리티는 무엇일까요"],
    ["444-reduction-map", "4×4에서만 생길 수"],
    ["555-as-333", "1개나 3개일 수"],
    ["555-reduction-map", "움직이지 않는 칸"],
    ["big67-centers", "움직이지 않는 것은"],
    ["big67-edges", "나오지 않는 것은"],
    ["big67-parity-666", "무엇이 다를까요"],
  ],
  "까닭이나 방법을 말로 묻는다": [
    ["333-white-cross", "그대로인 까닭"],
    ["cfop-f2l-pair", "기본 넣기가 아닌 모양"],
  ],
};

/** 물음이 말한 상황과 그림을 quiz-pictures.test.ts가 견주는 문제 */
const PICTURE_TEST: [string, string][] = [
  ["222-intro", "앞-오른쪽 위에 올"],
  ["333-ll-edges", "둘이 마주 보면"],
  ["zz-eo", "둘 다 앞면에"],
  ["zz-eoline", "아래-오른쪽에 있으면"],
  ["zz-f2l", "흰-빨강 엣지 블럭이 위-앞에"],
  ["zz-f2l", "짝 엣지 블럭이 아래-오른쪽"],
  ["bld-letters", "버퍼 자리 윗면"],
  ["bld-parity", "엣지 블럭을 다 보낸 뒤"],
  ["444-centers", "앞면 왼쪽 위에 있어요"],
  ["444-centers", "빨간 센터 블럭이 아랫면에"],
  ["444-centers", "오른쪽에는 무슨 색"],
  ["444-edges", "뒤-오른쪽 줄의 위에"],
  ["444-edges", "그럴 때는"],
  ["444-as-333", "제자리 코너가 꼭 둘"],
  ["555-centers", "아랫면 뒤 십자 칸"],
  ["big67-centers", "윗면 3L 층은 이미"],
  ["big67-centers", "바로 뒤쪽 칸에"],
  ["big67-edges", "안쪽 겹 날개 둘만"],
  ["big67-parity-666", "바깥 겹 날개 둘만"],
  ["big67-parity-666", "위를 보는 노란 엣지가 셋"],
];

/** 상황을 말하는 꼴이지만 그림과 견줄 것이 없는 물음: 까닭 → [강, 물음] */
const SAID_OK: Record<string, [RegExp, RegExp][]> = {
  "쥔 모양은 그 강의 시험이 열람 표 그림과 견준다": [
    [/^(zz-coll|zz-zbll|cfop-1lll)-/, /^모양대로 쥐었어요/],
  ],
  "「치면·돌리면·마치면」: 지금 상황이 아니라 앞으로 할 일을 묻는다": [
    [/^(cfop-1lll-o|zz-zbll-)/, /공식만 치면/],
    [/^yau-/, /(치|오|리|기|이)면/],
    [/^333-cross-last$/, /아랫면을 돌렸다면/],
    [/^petrus-f2l-finish$/, /마무리가 끝나면/],
    [/^333-white-cross$/, /이대로 F2를 치면/],
    [/^333-first-corners-up$/, /끝까지 치면/],
    [/^333-one-alg-intro$/, /트위스트를 (몇 번 )?치면/],
    [/^333-cf-intro$/, /끝까지 치면/],
    [/^333-corners-first-map$/, /마치면/],
    [/^444-pieces$/, /센터를 모으면/],
  ],
  "해법이나 공식의 일반 사실이라 특정한 상황이 없다": [
    [/^222-from333-corners$/, /2×2에서 써도/],
    [/^333-beginner-map$/, /몇째 단계/],
    [/^333-2look-map$/, /언제 맞출까요/],
    [/^cfop-map$/, /먼저 맞추는 것/],
    [/^cfop-full$/, /다 외우면/],
    [/^333-cross-eight$/, /가장 짧게 만들면/],
    [/^333-cf-intro$/, /먼저 다 맞추면/],
    [/^zz-intro$/, /어느 면만/],
    [/^big67-centers$/, /쓰지 않는 것은/],
    [/^bld-op-map$/, /큐브를 보는 때/],
  ],
};

const fits = ([lesson, text]: readonly [RegExp, RegExp, ...unknown[]]) =>
  QUIZZES.filter((q) => lesson.test(q.lesson) && text.test(q.question));
const said = (quizzes: readonly Quiz[]) =>
  quizzes.map((q) => `${q.where}: ${q.question}`);

describe("정답을 본 곳", () => {
  const inTables = TABLES.flatMap((t) => [
    ...[...t.read, ...t.data].map((r) => quizOf(r[0], r[1])),
    ...t.tries.map((x) => quizOf(x.lesson, x.text)),
  ]);
  const byHand = Object.values(READ_BY_HAND)
    .flat()
    .map((r) => quizOf(...r));
  const rows = Object.values(ELSEWHERE).flat();
  const all = [...inTables, ...byHand, ...rows.flatMap((r) => fits(r))];

  it("모든 문제는 표, 다른 시험, 사람이 읽은 목록 가운데 한 곳에 있다", () => {
    const seen = new Set(all);
    expect(said(QUIZZES.filter((q) => !seen.has(q)))).toEqual([]);
  });

  it("같은 문제를 두 곳에 적지 않는다", () => {
    expect(said(all.filter((q, i) => all.indexOf(q) !== i))).toEqual([]);
  });

  it("다른 시험에 맡긴 문제의 수가 적어 둔 수와 같고, 그 시험 파일이 있다", () => {
    const files = Object.keys(import.meta.glob("./*.test.ts"));
    expect(rows.map((r) => `${r[0]} ${r[1]}: ${fits(r).length}`)).toEqual(
      rows.map((r) => `${r[0]} ${r[1]}: ${r[3]}`),
    );
    for (const [, , test] of rows) expect(files).toContain(`./${test}.test.ts`);
  });
});

describe("물음이 말한 상황", () => {
  /** 「~요.」로 끝나는 문장이나 「~면」·「~때」로 상황을 먼저 말하는 물음 */
  const saysSituation = (question: string) =>
    /요\. |때는/.test(question) ||
    [...question.matchAll(/([가-힣]+)면(?=[ ,?])/g)].some(
      // 큐브의 면(윗면·앞면 등)과 하려는 일(「넣으려면」)은 상황이 아니다
      ([, stem]) => !/^(윗|아랫|앞|뒷|옆)$|려$/.test(stem as string),
    );

  it("그림과 견주거나(says, situation, quiz-pictures.test.ts) 까닭을 적은 목록에 있다", () => {
    const compared = new Set([
      ...TABLES.flatMap((t) => [
        ...[...t.read, ...t.data].filter((r) => r[3]),
        ...t.situation,
      ]).map((r) => quizOf(r[0], r[1])),
      ...TABLES.flatMap((t) => t.tries.filter((x) => x.says)).map((x) =>
        quizOf(x.lesson, x.text),
      ),
      ...PICTURE_TEST.map((r) => quizOf(...r)),
      ...Object.values(SAID_OK)
        .flat()
        .flatMap((r) => fits(r)),
    ]);
    expect(
      said(
        QUIZZES.filter((q) => saysSituation(q.question) && !compared.has(q)),
      ),
    ).toEqual([]);
  });

  it("견줄 것이 없다고 적은 물음이 실제로 있다", () => {
    for (const r of Object.values(SAID_OK).flat())
      expect(fits(r).length, `${r[0]} ${r[1]}`).toBeGreaterThan(0);
  });
});
