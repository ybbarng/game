// 루·ZZ·페트루스·블라인드 문제의 정답과 상황을 큐브에서 읽는 표(quiz-answers-methods.test.ts)
import { isSolved, solvedCube } from "@game/cube-engine";

import { COLL_CASES, COLL_GROUPS } from "./algs-coll";
import { BLD_ALGS, BLD_CORNER_TARGETS, BLD_EDGE_TARGETS } from "./bld";
import { COLL_PICKS } from "./coll-picks";
import { T_PERM, Y_PERM } from "./lessons-222";
import { BUFFER_FLIPPED, sendCorners, sendEdges } from "./lessons-bld";
import { zbllHeldSetup } from "./lessons-zz-zbll-steps";
import { zbllCatalog } from "./ll-cases";
import { blockBasics, PETRUS_BASIC } from "./petrus-path";
import { FACE, type Look, look, QUIZZES, turn } from "./quiz-fixture";
import {
  B,
  COUNT,
  centerOf,
  facing,
  G,
  goodEdges,
  headlights,
  inTop,
  keeping,
  O,
  pieces,
  place,
  placeName,
  type QuizTable,
  R,
  type Read,
  sameAt,
  sameShape,
  solved,
  solvedAnyTop,
  topCornersAnyTop,
  W,
  when,
  Y,
  yellowCorners,
  yellowCross,
} from "./quiz-read-fixture";
import { namedSticker } from "./quiz-sticker-fixture";
import { badEdges, pieceAt, pieceSolved } from "./zz-path";

const collShape = (p: Look) =>
  COLL_GROUPS[sameShape(p, COLL_CASES, true).group as string] as string;
const blBasics = blockBasics("BL");
const zbllT2 = () =>
  zbllCatalog().groups.find((g) => g.key === "zbll-t2")?.caseIds ?? [];

function goodOrBad(p: Look, slot: string): string {
  const bad = badEdges(p.state).map((faces) =>
    faces
      .map((f) => FACE[f])
      .sort()
      .join(""),
  );
  return bad.includes(slot) ? "나쁜 엣지예요" : "좋은 엣지예요";
}
/** 스티커 자리(첫 글자가 그 스티커가 있는 면) → 블라인드 글자 */
function letterOf(sticker: string): string {
  const key = (s: string) => s[0] + [...s.slice(1)].sort().join("");
  return [...BLD_EDGE_TARGETS, ...BLD_CORNER_TARGETS].find(
    (t) =>
      t.sticker.length === sticker.length && key(t.sticker) === key(sticker),
  )?.letter as string;
}
const bldAlg = (id: string) =>
  BLD_ALGS.find((a) => a.id === id)?.algs[0] as string;
/** 그 공식이 버퍼 자리 조각을 보내는 칸의 글자(보기 「D(왼쪽 …)」의 첫머리) */
function bufferGoes(id: string, piece: number[]): string {
  const { slot, ref } = pieceAt(turn(3, solvedCube(3), bldAlg(id)), piece);
  return `${letterOf(ref + slot.replace(ref, ""))}(`;
}

/** EO라인: 엣지 방향이 모두 좋고 흰-초록·흰-파랑이 제자리 */
const eoLine = (p: Look) =>
  goodEdges(p) &&
  pieces(p, [
    [W, G],
    [W, B],
  ]);
/** 페트루스 2×2×3 블록과 좋은 엣지 */
const block223 = (p: Look) =>
  eoLine(p) &&
  pieces(p, [
    [W, R],
    [G, R],
    [R, B],
    [W, G, R],
    [W, R, B],
  ]);

export const TABLE_METHODS: QuizTable = {
  read: [
    [
      "roux-map",
      "LSE에서 돌리는 것은",
      // 두 블록과 코너(왼쪽·오른쪽 세로 층의 아래 두 줄)가 그대로인 보기
      keeping({ "가운데 세로 층": "M U M' U'", 오른쪽: "R F" }, (p, start) =>
        sameAt(p, start, ([x, y]) => x !== 0 && Number(y) < 1),
      ),
    ],
    ["roux-cmll", "몇 개일까요", (p) => `${yellowCorners(p).length}개`],
    [
      "roux-lse",
      "나쁜 엣지는 몇 개",
      (p) => {
        // 흰색·노란색이 위나 아래를 보지 않으면 나쁜 엣지
        const six: [string, number, number, number][] = [
          ["U", 0, 1, 1],
          ["U", 0, 1, -1],
          ["U", 1, 1, 0],
          ["U", -1, 1, 0],
          ["D", 0, -1, 1],
          ["D", 0, -1, -1],
        ];
        return `${six.filter((s) => ![W, Y].includes(p.at(...s))).length}개`;
      },
    ],
    [
      "zz-intro",
      "어느 면만",
      keeping({ R·U·L: "R U L", F·B·U: "F B U", M·U: "M U" }, eoLine),
    ],
    [
      "zz-map",
      "돌리는 면은",
      keeping({ R·U·L만: "R U L", F·B도: "F B" }, eoLine),
    ],
    ["zz-eo", "나쁜 엣지는 몇 개", (p) => `${badEdges(p.state).length}개`],
    ["zz-eo", "위-왼쪽 엣지 블럭은", (p) => goodOrBad(p, "LU")],
    ["zz-eo", "앞-오른쪽 엣지 블럭은", (p) => goodOrBad(p, "FR")],
    [
      "zz-f2l",
      "쓰지 않는 것은",
      // EO라인을 끝에 되돌리더라도 도중에 도는 면(F·R·L)이 EO라인을 흩는지 본다
      keeping({ "U' F'": "F", "U R U'": "R U", "U' L'": "L U" }, eoLine, false),
    ],
    [
      "zz-ll",
      "위를 보는 코너 블럭은 몇 개",
      (p) => `${yellowCorners(p).length}개`,
    ],
    [
      "zz-ll",
      "헤드라이트가 있는 옆면은 몇 개",
      (p) => `${headlights(p).length}개`,
    ],
    [
      "petrus-f2l-finish",
      "돌리는 면은",
      keeping({ "R과 U만": "R U", F도: "F", "L과 D도": "L D" }, block223),
    ],
    [
      "petrus-f2l-finish",
      "윗면 십자 모양은",
      (p) => (yellowCross(p) ? "저절로 있어요" : "공식으로 만들어야 해요"),
    ],
    [
      "zz-coll-intro",
      "헤드라이트가 있는 옆면은 어디",
      (p) =>
        headlights(p).map(
          (f) => ({ F: "앞면", R: "오른쪽 면", B: "뒷면", L: "왼쪽 면" })[f],
        ),
    ],
    ...["s", "as", "l", "u"].map(
      (k): Read => [
        `zz-coll-${k}`,
        "과 같은 색인 스티커는",
        (p, q) =>
          q.choices.filter(
            (c) => namedSticker(p, c) === namedSticker(p, q.question),
          ),
      ],
    ),
    ...["t", "h"].map(
      (k): Read => [
        `zz-coll-${k}`,
        "옆면은 몇 개",
        (p) => ["없음", "하나", "둘"][headlights(p).length] as string,
      ],
    ),
    [
      "zz-coll-pi",
      "오른쪽 면이 헤드라이트",
      (p) => (headlights(p).includes("R") ? "네" : "아니요"),
    ],
    [
      "zz-coll-recognize",
      "몇 개인가요",
      (p) =>
        ["없음", "하나", "둘", "", "넷"][yellowCorners(p).length] as string,
    ],
    ...[2, 3, 4].map(
      (page): Read => [`zz-coll-recognize ${page}쪽`, "이 큐브는", collShape],
    ),
    [
      "zz-zbll-recognize",
      "가운데 스티커와 같은 색",
      (p, q) => {
        const same = q.choices.filter(
          (c) =>
            c.endsWith("끝") &&
            namedSticker(p, c) === namedSticker(p, q.question),
        );
        return same.length ? same : "같은 색이 없어요";
      },
    ],
    // ZBLL 묶음 강의 첫 문제: 보기의 경우마다 그 묶음의 COLL 공식을 쳐 다 맞는 것
    ...COLL_PICKS.flatMap((coll) => {
      const quiz = QUIZZES.find((q) =>
        q.question.startsWith(`COLL 「${coll.name}」 공식만`),
      );
      if (!quiz) return [];
      const read: Read = [
        quiz.lesson,
        "공식만 치면",
        () =>
          quiz.choices.filter((name) => {
            const c = zbllCatalog().cases.find((x) => x.name === name);
            const start = turn(
              3,
              solvedCube(3),
              zbllHeldSetup(c?.id as string),
            );
            return solvedAnyTop(
              look(3, turn(3, start, `${coll.pre} ${coll.alg}`)),
            );
          }),
      ];
      return [read];
    }),
    [
      "bld-letters",
      "첫 글자는",
      (p) =>
        letterOf(
          [p.at("U", 1, 0, 0), p.at("R", 0, 1, 0)].map((c) => FACE[c]).join(""),
        ),
    ],
    ["bld-edges", "T퍼뮤는", () => bufferGoes("bld-op-edge", [W, R])],
    [
      "bld-corners",
      "변형 Y퍼뮤가",
      () => bufferGoes("bld-op-corner", [W, O, B]),
    ],
  ],
  data: [
    ["bld-letters", "앞면 위쪽 엣지", () => letterOf("FU")],
    [
      "zz-coll-intro",
      "H 모양은 경우가",
      () =>
        COUNT[
          COLL_CASES.filter((c) => COLL_GROUPS[c.group as string] === "H 모양")
            .length
        ] as string,
    ],
    ["zz-zbll-intro", "T 모양 2 묶음은", () => `${zbllT2().length}`],
    [
      "zz-zbll-intro",
      "가운데 Ua퍼뮤는",
      () =>
        COUNT[
          zbllT2().filter((id) => id.startsWith("zbll-t2-ua-")).length
        ] as string,
    ],
  ],
  tries: [
    {
      lesson: "roux-sb",
      text: "블록이 깨지는 것은",
      // 블록: 왼쪽 세로 층의 아래 두 줄
      goal: (p, start) =>
        !sameAt(p, start, ([x, y]) => x === -1 && Number(y) < 1),
      says: (p) =>
        when(
          pieces(p, [
            [W, R],
            [G, R],
            [R, B],
            [W, G, R],
            [W, R, B],
          ]) && centerOf(p, "L") === R,
          "왼쪽 블록이 다 됐어요",
        ),
    },
    {
      lesson: "zz-eo",
      text: "둘 다 앞면에",
      // 하나를 앞면 밖으로 빼고 F를 치면 나쁜 엣지가 넷이 되어 다음 F로 고칠 수 있다. 그대로 F면 둘이 남는다
      moves: {
        "앞면 자리 차례로 처음 나오는 나쁜 엣지를 그 자리의 층 한 번(R·L·U·D)으로 앞면 밖으로 빼고 F":
          ["R", "R2", "R'"],
        "그대로 F": "",
      },
      rest: "F",
      goal: (p) => badEdges(p.state).length === 4,
    },
    { lesson: "zz-eoline", text: "아래-오른쪽에 있으면", goal: eoLine },
    {
      lesson: "zz-f2l",
      text: "흰-빨강 엣지 블럭이 위-앞에",
      goal: (p) => eoLine(p) && pieceSolved(p.state, [W, R]),
    },
    {
      lesson: "zz-f2l",
      text: "엣지 블럭이 위-오른쪽에 있어요. 공식은",
      goal: solved,
      says: (p) => [
        `코너 블럭이 ${place(p, [W, G, O])}에서 흰색이 ${facing(p, [W, G, O])}을 보고, 엣지 블럭이 ${place(p, [G, O])}에`,
      ],
    },
    {
      lesson: "zz-f2l",
      text: "왼쪽 블록 앞-왼쪽 자리",
      goal: solved,
      says: (p) => [
        `코너 블럭이 ${place(p, [W, G, R])}에서 흰색이 ${facing(p, [W, G, R])}을 보고, 엣지 블럭이 ${place(p, [G, R])}에`,
      ],
    },
    {
      lesson: "zz-f2l",
      text: "오른쪽 블록을 만들 때예요",
      moves: { "그대로 표의 공식": "" },
      goal: inTop([W, G, O], [G, O]),
      says: (p) => [
        `짝 엣지 블럭은 ${place(p, [G, O])}에`,
        place(p, [W, G, O]) === "앞-오른쪽 아래" &&
        !pieceSolved(p.state, [W, G, O])
          ? "돌아간 채"
          : "?",
      ],
    },
    {
      lesson: "zz-f2l",
      text: "왼쪽 블록을 만드는 중",
      goal: inTop([W, G, R], [G, R]),
    },
    {
      lesson: "zz-coll-intro",
      text: "어느 공식을",
      names: { Y퍼뮤: Y_PERM, T퍼뮤: T_PERM },
      goal: topCornersAnyTop,
      says: (p) => when(headlights(p).length === 0, "헤드라이트가 없어요"),
    },
    {
      lesson: "zz-coll-recognize",
      text: "헤드라이트가 오른쪽 면 하나뿐",
      names: Object.fromEntries(
        COLL_PICKS.map((x) => [x.name, `${x.pre} ${x.alg}`]),
      ),
      goal: (p) => yellowCorners(p).length === 4 && topCornersAnyTop(p),
      says: (p) =>
        when(
          headlights(p).join() === "R",
          "H 모양이에요. 헤드라이트가 오른쪽 면 하나뿐",
        ),
    },
    {
      lesson: "petrus-intro",
      text: "흰-빨강 엣지 블럭이",
      goal: (p) => pieceSolved(p.state, [W, R]),
      says: (p) => [
        `${place(p, [W, R])}에 있고 흰색이 ${facing(p, [W, R])}를 봐요`,
      ],
    },
    {
      lesson: "petrus-intro",
      text: "파랑이 위예요",
      names: { "①": blBasics.one, "②": blBasics.two },
      goal: solved,
      says: (p) => [
        `흰색이 ${facing(p, [W, B, R])}를 보고 엣지 블럭이 ${place(p, [B, R])}에서 파랑이 ${facing(p, [B, R])}예요`,
      ],
    },
    {
      lesson: "petrus-intro",
      text: "돌아간 채 박혀",
      names: { "①": blBasics.one },
      // 짝 엣지 블럭까지 위 층에 있어야 한다(①은 코너 블럭을 꺼내지만 엣지 블럭을 내린다)
      goal: inTop([W, B, R], [B, R]),
      says: (p) =>
        when(
          place(p, [W, B, R]) === "뒤-왼쪽 아래" &&
            !pieceSolved(p.state, [W, B, R]),
          "뒤-왼쪽 자리에 짝 코너 블럭이 돌아간 채",
        ),
    },
    {
      lesson: "petrus-intro",
      text: "흰-초록 엣지 블럭이 앞-오른쪽에",
      goal: inTop([W, G]),
      says: (p) => [`${place(p, [W, G])}에 있어요`],
    },
    {
      lesson: "petrus-intro",
      text: "무엇으로 넣을까요",
      goal: solved,
      says: (p) => [
        `코너 블럭이 ${place(p, [W, G, R])}에서 흰색이 ${facing(p, [W, G, R])}을 보고, 엣지 블럭이 ${place(p, [R, G])}에서 빨강이 ${facing(p, [R, G])}예요`,
      ],
    },
    {
      lesson: "petrus-intro",
      text: "짝 코너 블럭이 뒤-오른쪽 아래",
      goal: inTop([W, G, R], [G, R]),
      says: (p) => [
        `짝 코너 블럭이 ${place(p, [W, G, R])}, 짝 엣지 블럭이 ${place(p, [G, R])}에`,
      ],
    },
    {
      lesson: "petrus-intro",
      text: "나쁜 엣지가 앞-오른쪽과 위-뒤",
      goal: goodEdges,
      says: (p) => [
        badEdges(p.state)
          .map((faces) => placeName(faces.map((f) => FACE[f]).join("")))
          .sort()
          .join("과 "),
      ],
    },
    {
      lesson: "petrus-f2l-finish",
      text: "바닥 엣지 블럭이",
      goal: solved,
      says: (p) => [`${place(p, [W, O])}에 있어요`],
    },
    {
      lesson: "petrus-f2l-finish",
      text: "흰색이 위를 보고",
      names: { "①": PETRUS_BASIC.one, "②": PETRUS_BASIC.two },
      goal: solved,
      says: (p) => [
        `흰색이 ${facing(p, [W, G, O])}를 보고 엣지 블럭이 ${place(p, [G, O])}에`,
      ],
    },
    {
      lesson: "petrus-f2l-finish",
      text: "돌린 채 박혀",
      names: { "①": PETRUS_BASIC.one },
      goal: inTop([W, G, O], [G, O]),
      says: (p) => [
        `흰색을 ${facing(p, [W, G, O])}으로 돌린 채`,
        `짝 엣지 블럭은 ${place(p, [G, O])}에`,
      ],
    },
    {
      lesson: "petrus-f2l-finish",
      text: "무엇으로 넣을까요",
      goal: solved,
      says: (p) => [
        `코너 블럭이 ${place(p, [W, B, O])}에서 흰색이 ${facing(p, [W, B, O])}를 보고, 엣지 블럭이 ${place(p, [B, O])}에`,
      ],
    },
    {
      lesson: "bld-letters",
      text: "글자가 끊겼는데",
      moves: {
        "거기서 외우기를 끝내요": sendEdges("C U"),
        "남은 조각 가운데 글자 차례가 가장 앞인 조각의 윗면(아랫면) 스티커 자리 글자부터 이어 가요(고리 깨기)":
          sendEdges(BUFFER_FLIPPED),
      },
      goal: solved,
      says: (p) => {
        const after = turn(3, p.state, sendEdges("C U"));
        const buffer = pieceAt(after, [W, R]);
        return when(
          buffer.slot === "RU" && buffer.ref === "R" && !isSolved(3, after),
          "버퍼 조각이 뒤집힌 채 나와",
        );
      },
    },
    {
      lesson: "bld-letters",
      text: "제자리에서 뒤집혔어요",
      moves: {
        "C I": sendEdges("C I"),
        C: sendEdges("C"),
        "외울 것이 없어요": "",
      },
      goal: solved,
      says: (p) =>
        when(
          p.at("R", 0, 1, 0) === W && p.at("F", 0, 1, 0) === W,
          "버퍼와 위-앞 엣지 블럭이 제자리에서 뒤집혔어요",
        ),
    },
    {
      lesson: "bld-parity",
      text: "엣지 블럭을 다 보낸 뒤",
      moves: {
        "바로 코너 블럭을 보내요": "",
        "패리티 공식을 한 번 한 뒤 코너 블럭을 보내요": bldAlg("bld-op-parity"),
      },
      // 남은 코너 글자는 V 하나(quiz-pictures.test.ts)
      rest: sendCorners("V"),
      goal: solved,
    },
  ],
  situation: [
    [
      "bld-corners",
      "돌아갔어요",
      (p) =>
        when(
          [
            [W, G, R],
            [W, O, B],
          ].every((c) => !pieceSolved(p.state, c)) &&
            pieceAt(p.state, [W, G, R]).slot === "FRU" &&
            pieceAt(p.state, [W, O, B]).slot === "BLU",
          "버퍼와 위-앞-오른쪽 코너 블럭이 제자리에서 돌아갔어요",
        ),
    ],
  ],
};
