/*
 * 마이티 중급 4 「프렌드는 누구일까」 단원(docs/60-curriculum-mighty.md 중급 4). 장면은 컴퓨터끼리 선거부터 둔 판에서 내 차례를 골라
 * 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 정답·보기·풀이 속 수는 friend-quiz.ts의 셈이고, 시험이
 * 될 수 있는 판을 모두 세어(odds-exact-suite.ts) 같은지 본다.
 */
import { isJoker, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";

import {
  candidatesOf,
  type FriendAsked,
  type FriendConcept,
  friendCardOf,
  friendMisses,
  friendShareOptions,
  gifts,
  moreOf,
  myGift,
  peopleText,
  SAME,
  shareOf,
  VERDICT_TEXT,
  verdictOf,
  whoOptions,
} from "./friend-quiz";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  ME,
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { about, voidReason } from "./odds-lessons";
import { layoutOf, shareOptionTexts } from "./odds-quiz";
import { missLines } from "./void-lessons";
import { jokerDenials, mightyIn, missesIn } from "./void-quiz";

/* ---------- 문제 ---------- */

export interface FriendProblem {
  concept: FriendConcept;
  /** 물음이 미리 알려 준 앞 개념 */
  tells?: readonly FriendConcept[];
  asked: FriendAsked;
  /** 확률 보기에서 뺄 틀린 생각의 이름(`SHARE_WRONG`) */
  leave?: readonly string[];
  game: RecordGame;
}

/** 설명 쪽마다 바로 뒤에 두는 문제. 주석의 번호는 고를 때 쓴 판 번호 */
export const FRIEND_PROBLEMS = {
  rule: [
    /** 23번 판 2턴. 나도 주공에게 점수 카드를 냈다 */
    {
      concept: "called",
      asked: { kind: "who" },
      game: {
        hands: [
          "H5 S4 DQ CQ DJ C10 H7 S9 H9 H4",
          "H2 CA HK D8 DA D4 SK S3 SA JK",
          "HQ S10 C5 SQ D9 S7 D7 C9 H6 H8",
          "C4 D6 H3 S8 C8 C7 SJ HA DK D3",
          "S2 D2 S5 C2 HJ S6 C3 H10 C6 CK",
        ],
        kitty: "CJ D5 D10",
        declarer: 1,
        goal: "S13",
        buried: "H2 HK D4",
        friend: "HA",
        tricks: ["CA C5 C4 C2 C10", "JK>S S7 SJ S2"],
      },
    },
    /** 7번 판 3턴 */
    {
      concept: "mine",
      asked: { kind: "who" },
      game: {
        hands: [
          "SJ C3 S6 H4 C5 C6 DA S5 S7 CA",
          "S9 H6 DQ D9 D8 S2 D6 HK H3 DJ",
          "S8 D4 H10 DK C7 D2 D10 SA HJ D3",
          "C9 S4 H2 H8 H5 S10 SK C2 SQ C4",
          "D5 C10 HQ H9 CQ D7 H7 HA CK CJ",
        ],
        kitty: "C8 S3 JK",
        declarer: 2,
        goal: "D13",
        buried: "C7 C8 S3",
        friend: "DA",
        tricks: ["S8 S10 D5 S5 S2", "HA H4 H3 JK H2", "D2 C2 D7"],
      },
    },
  ],
  follow: [
    /** 182번 판 5턴 */
    {
      concept: "follow",
      tells: ["called"],
      asked: { kind: "who" },
      game: {
        hands: [
          "CA D8 H9 S8 DJ C8 CK C10 D2 SJ",
          "S9 D5 D9 S10 H4 SA C6 H2 C5 D4",
          "D3 H3 C3 D7 H5 DQ HK C7 C2 HQ",
          "SQ CQ H8 HA DK HJ S7 D10 C9 S5",
          "JK S2 DA S6 S3 CJ H10 H6 C4 S4",
        ],
        kitty: "SK H7 D6",
        declarer: 4,
        goal: "S13",
        buried: "C4 D6 CJ",
        friend: "SA",
        tricks: [
          "H6 H9 H2 HQ HA",
          "H8 H10 SJ H4 H3",
          "D2 D4 D7 D10 JK",
          "S2 S8 S9 C2 SQ",
          "C9 S3",
        ],
      },
    },
    /** 101번 판 3턴 */
    {
      concept: "suit",
      tells: ["called"],
      asked: { kind: "who" },
      game: {
        hands: [
          "D7 S5 CJ S8 H6 C8 C6 H5 DK S7",
          "S9 H9 D5 S6 DA C3 D6 HQ DJ C4",
          "C2 CK C10 S4 S10 H4 D9 H7 CA SA",
          "H3 C7 C5 D4 H10 SK D2 S2 DQ D3",
          "H8 SQ HJ S3 D8 D10 H2 SJ HK C9",
        ],
        kitty: "HA CQ JK",
        declarer: 2,
        goal: "C13",
        buried: "S4 H4 D9",
        friend: "DA",
        tricks: ["HA H3 H2 H5 HQ", "JK>C C5 C9 C6 C3", "CA C7 S3"],
      },
    },
  ],
  mighty: [
    /** 214번 판 6턴 */
    {
      concept: "mightySuit",
      tells: ["called"],
      asked: { kind: "who" },
      game: {
        hands: [
          "H3 D2 D6 C4 S5 C3 S6 D7 HJ S10",
          "CK S2 DA HA H4 C2 SJ C6 C7 C8",
          "CJ SA S9 HK H8 SQ HQ JK DQ S8",
          "S3 D9 S4 DK CA D3 D8 H2 H6 C9",
          "D5 S7 H10 C5 H9 CQ D10 H7 DJ H5",
        ],
        kitty: "C10 SK D4",
        declarer: 1,
        goal: "C13",
        buried: "S2 SJ SK",
        friend: "SA",
        tricks: [
          "DA DQ D3 D5 D2",
          "HA H8 H2 H5 H3",
          "CK JK C9 C5 C3",
          "S8 S3 S7 S10 C10",
          "C8 CJ CA CQ C4",
          "S4 H7",
        ],
      },
    },
    /** 1237번 판 3턴 */
    {
      concept: "free",
      asked: { kind: "who" },
      game: {
        hands: [
          "C9 CQ CA HJ CK C8 HK C5 D3 H7",
          "S6 H3 C4 H8 S8 D4 C7 DQ D10 S5",
          "H4 S10 D7 D5 CJ JK H5 SA DJ C6",
          "SQ D2 SJ C2 H6 C3 H9 D9 S9 S7",
          "D6 S4 HQ S3 C10 HA DA SK DK D8",
        ],
        kitty: "H10 S2 H2",
        declarer: 0,
        goal: "C14",
        buried: "S2 D3 H2",
        friend: "SA",
        tricks: ["H7 H8 H4 H9 HQ", "S3! C5 S5 JK S7"],
      },
    },
  ],
  joker: [
    /** 20번 판 3턴 */
    {
      concept: "jokerSuit",
      tells: ["called"],
      asked: { kind: "who" },
      game: {
        hands: [
          "D9 H10 S8 HJ C10 H5 C8 CQ D4 D8",
          "H6 JK SK C3 H9 HK DQ C4 D5 CJ",
          "D3 D7 DJ S7 H3 S6 S4 SA HA D10",
          "CA C5 S10 HQ H2 C6 H8 CK D6 H4",
          "C2 SJ SQ S9 S5 DA C9 S3 D2 S2",
        ],
        kitty: "DK H7 C7",
        declarer: 4,
        goal: "S13",
        buried: "C2 D2 H7",
        friend: "JK",
        tricks: ["C7 C8 CJ S4 C5", "D3 D6 DK D4 DQ", "SQ"],
      },
    },
    /** 85번 판 2턴 */
    {
      concept: "answer",
      tells: ["called"],
      asked: { kind: "who" },
      game: {
        hands: [
          "DQ D7 HA CK D10 S2 SJ D8 H5 D2",
          "D9 D6 H6 S8 H8 H10 C10 DJ JK H9",
          "HQ S5 C4 CJ SA C5 C6 CA DK HK",
          "SQ H4 D4 H2 C2 S3 DA CQ S4 D5",
          "H7 HJ C9 H3 S6 S9 C3 S10 D3 C8",
        ],
        kitty: "C7 S7 SK",
        declarer: 2,
        goal: "C13",
        buried: "DK S5 HQ",
        friend: "JK",
        tricks: ["S7 SQ S6 S2 S8", "S3! S9"],
      },
    },
    /** 769번 판 9턴 */
    {
      concept: "ninth",
      asked: { kind: "sure", seat: 4 },
      game: {
        hands: [
          "H7 D6 CJ D3 D2 S4 C2 CA SA DQ",
          "H5 S8 S6 S2 C4 JK S7 CQ C8 D4",
          "C10 SK S10 H8 CK H4 C9 HQ D7 S3",
          "DJ S9 D5 H2 C5 H10 H3 H6 HA DA",
          "D8 DK SJ C7 D10 S5 C6 SQ HJ D9",
        ],
        kitty: "C3 H9 HK",
        declarer: 0,
        goal: "D13",
        buried: "H7 H9 HK",
        friend: "JK",
        tricks: [
          "CA CQ C9 C5 C6",
          "DQ D4 D7 DA D8",
          "S9 SJ S4 S2 SK",
          "S3 DJ S5 SA S6",
          "D6 C4 H4 D5 D9",
          "C7 CJ C8 CK H2",
          "H8 H10 HJ D2 H5",
          "C2 S7 C10 H3 D10",
          "SQ",
        ],
      },
    },
  ],
  certain: [
    /** 189번 판 4턴 */
    {
      concept: "act",
      tells: ["follow"],
      asked: { kind: "sure", seat: 4 },
      game: {
        hands: [
          "D3 C10 CK HA C8 D7 D6 H10 D4 H7",
          "C9 CA S4 D2 D10 H6 CQ D9 C4 S10",
          "S5 H9 SK S6 H8 S3 SA C3 HK C2",
          "D5 H2 DA D8 C5 S7 SQ H4 HQ CJ",
          "C7 DK DJ DQ C6 H3 S2 S8 SJ S9",
        ],
        kitty: "JK HJ H5",
        declarer: 2,
        goal: "S13",
        buried: "C2 C3 H5",
        friend: "DA",
        tricks: [
          "H8 H2 H3 H10 H6",
          "D3 D9 S3 D5 DJ",
          "JK>S S7 S2 D4 S4",
          "SA SQ S8",
        ],
      },
    },
    /** 561번 판 7턴 */
    {
      concept: "left",
      tells: ["follow"],
      asked: { kind: "sure", seat: 2 },
      game: {
        hands: [
          "D10 HK H2 D6 D9 H7 DA S8 SA H3",
          "C7 SQ H9 C2 CQ S7 DK D4 S6 DJ",
          "S2 C8 C6 D8 HA H4 D7 S4 H5 H10",
          "HJ CJ D2 C4 CA CK HQ DQ H8 S9",
          "S5 D3 H6 SK D5 C5 S3 C10 SJ C3",
        ],
        kitty: "JK C9 S10",
        declarer: 0,
        goal: "H13",
        buried: "C9 D6 S8",
        friend: "HA",
        tricks: [
          "DA D4 D7 D2 D3",
          "JK>H H9 H10 H8 H6",
          "H2 C2 H4 HJ S3",
          "S9 SJ S10 SQ S2",
          "S6 S4 HQ S5 SA",
          "H3 C7 H5 C4 C3",
          "C6 CJ C5",
        ],
      },
    },
  ],
  share: [
    /** 161번 판 1턴 */
    {
      concept: "called",
      asked: { kind: "share", seat: 1 },
      game: {
        hands: [
          "C7 H10 DK C9 H4 SQ S4 S9 D8 S6",
          "HJ S2 C10 H3 D9 DJ H2 D4 D5 C3",
          "SA S3 DQ D3 H7 D10 C2 CK D7 HA",
          "H9 S10 S8 H6 CJ HQ H5 DA S7 C4",
          "HK H8 JK D6 SJ C6 D2 CA SK CQ",
        ],
        kitty: "C8 S5 C5",
        declarer: 2,
        goal: "D13",
        buried: "H7 C2 S3",
        friend: "JK",
        tricks: ["HA H5 HK"],
      },
    },
    /** 464번 판 7턴 */
    {
      concept: "size",
      tells: ["called"],
      asked: { kind: "share", seat: 4 },
      // 더해서 100%가 되는 짝이 없고, 정답 순위가 다른 두 확률 문제와 다르게 한다
      leave: [
        "프렌드가 아닐 확률을 답한다",
        "한 장을 못 본 카드 장수로 나눈다",
        "묻은 3장의 칸도 넣는다",
      ],
      game: {
        hands: [
          "C9 H5 C3 C10 S7 H9 S9 H2 C2 CK",
          "SA H8 H3 D2 D9 HJ S8 JK DA SK",
          "D7 DJ D3 CQ S10 H4 SQ D8 C5 S4",
          "CA S6 S5 HA C4 CJ D5 HK HQ H7",
          "H6 D4 SJ D10 DQ D6 S2 C7 C8 DK",
        ],
        kitty: "H10 S3 C6",
        declarer: 1,
        goal: "S13",
        buried: "C6 D2 H3",
        friend: "HA",
        tricks: [
          "H8 H4 H7 H6 H9",
          "C3! JK C5 CJ C7",
          "CA C8 C2 S3 CQ",
          "SA S4 S5 S2 S7",
          "SK S10 S6 SJ S9",
          "D9 DJ D5 DQ H2",
          "D4",
        ],
      },
    },
    /** 48번 판 4턴 */
    {
      concept: "follow",
      asked: { kind: "share", seat: 2 },
      leave: ["프렌드가 아닐 확률을 답한다"],
      game: {
        hands: [
          "SA D9 DQ H5 S4 HQ S7 DK JK D2",
          "S5 HJ D10 S9 C3 S10 H7 S2 C2 HK",
          "DJ H9 D5 H10 DA C9 D6 SJ H8 C10",
          "C7 HA SK C4 D7 S6 D3 C5 S3 H4",
          "H3 S8 CQ H6 C6 C8 D4 D8 H2 CK",
        ],
        kitty: "CA SQ CJ",
        declarer: 0,
        goal: "D13",
        buried: "H5 HQ S4",
        friend: "DA",
        tricks: [
          "CA C2 C10 C4 C6",
          "JK>D D10 DJ D3 D4",
          "D2 S2 D5 D7 D8",
          "S8",
        ],
      },
    },
  ],
  filled: [
    /** 2009번 판 4턴 */
    {
      concept: "filled",
      asked: { kind: "more", seats: [1, 3] },
      game: {
        hands: [
          "C3 D8 CJ HK H8 H9 H10 C6 CA H7",
          "DK SK H5 D6 S8 D3 D10 D5 S5 H6",
          "S10 H4 C9 S6 D4 H2 H3 S4 SQ C7",
          "S7 SA S9 C4 C5 SJ HQ D7 C10 HJ",
          "C8 D9 D2 C2 S2 HA S3 JK CQ CK",
        ],
        kitty: "DA DQ DJ",
        declarer: 4,
        goal: "C13",
        buried: "S2 S3 D2",
        friend: "SA",
        tricks: ["HA H7 H5 H2 HJ", "DA D8 D3 D4 D7", "JK>C C3 D5 C7 C10", "CK"],
      },
    },
    /** 210번 판 3턴 */
    {
      concept: "act",
      asked: { kind: "more", seats: [2, 3] },
      game: {
        hands: [
          "SK D2 C9 HQ D7 DQ CJ S4 H9 D4",
          "S2 S8 S3 D3 H8 C2 C3 CQ D10 S6",
          "DK D6 SJ S9 CA C4 D5 H4 SQ C8",
          "HJ H7 SA DA D9 H5 D8 S7 C10 H3",
          "CK S5 HA C6 S10 C7 H10 H6 C5 JK",
        ],
        kitty: "HK H2 DJ",
        declarer: 4,
        goal: "C13",
        buried: "S5 H2 S10",
        friend: "SA",
        tricks: ["HA H9 H8 H4 HJ", "JK>C C9 C2 C4 C10", "CK"],
      },
    },
  ],
} satisfies Record<string, readonly FriendProblem[]>;

/* ---------- 물음과 풀이 ---------- */

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const friendText = (scene: RecordScene) => cardLabel(friendCardOf(scene));

const RULE = "주공은 자기 손에도 묻은 3장에도 없는 카드만 프렌드로 불러요.";

/** 프렌드 카드를 쥘 수 없는 사람과 그 까닭. 주공은 앞에서 따로 말한다 */
function ruledOutLines(scene: RecordScene): string[] {
  const card = friendCardOf(scene);
  const label = cardLabel(card);
  const others = <T extends { seat: number }>(items: readonly T[]) =>
    items.filter((m) => m.seat !== ME && m.seat !== scene.view.declarer);
  if (isJoker(card))
    return others(jokerDenials(scene)).map(({ why, turn, seat, card: put }) => {
      const name = nameOf(seat);
      const played = `${topic(name)} 조커 대신 ${obj(cardLabel(put))} 냈어요.`;
      return why === "called"
        ? `${turn}턴에 조커콜이 나왔는데 ${played} 표준 규칙에서는 조커가 있으면 내야 하니 ${name}에게는 조커가 없어요.`
        : `9턴에 ${played} 표준 규칙에서는 마지막 턴에 조커를 낼 수 없어서, 조커가 있으면 9턴에 꼭 내야 해요. ${name}에게는 조커가 없어요.`;
    });
  // 사람마다 처음 따라 내지 않은 턴만 말한다
  const first = others(friendMisses(scene)).filter(
    (m, i, all) => all.findIndex((x) => x.seat === m.seat) === i,
  );
  if (first.length === 0) return [];
  const s = SUIT_SYMBOL[suitOf(card) as Suit];
  const who = first.map((m) => nameOf(m.seat)).join("·");
  return [
    ...missLines(scene, first),
    `${subj(s)} 없으니 ${who}에게는 ${label}도 없어요.`,
  ];
}

/** 따라 내지 않았어도 빠지지 않는 까닭 */
function keptLines(scene: RecordScene): string[] {
  const card = friendCardOf(scene);
  const label = cardLabel(card);
  const own = suitOf(card);
  const all = candidatesOf(scene).filter((s) => s !== ME);
  const other = missesIn(scene).find(
    (m) => all.includes(m.seat) && m.suit !== own,
  );
  const lines: string[] = [];
  if (other) {
    const name = nameOf(other.seat);
    const s = SUIT_SYMBOL[other.suit];
    lines.push(
      isJoker(card)
        ? `${topic(name)} ${other.turn}턴에 ${obj(s)} 따라 내지 않았지만, 조커는 어느 무늬도 아니라서 조커가 있을 수도 있어요.`
        : `${topic(name)} ${other.turn}턴에 ${obj(s)} 따라 내지 않았지만, ${topic(label)} ${SUIT_SYMBOL[own as Suit]} 카드라서 있을 수도 있어요.`,
    );
  }
  // 조커콜에 조커를 내지 않아도 되는 사람과 아직 내지 않은 사람
  if (isJoker(card))
    for (const t of scene.record.tricks.filter((x) => x.called)) {
      if (all.includes(t.leader))
        lines.push(
          `${topic(nameOf(t.leader))} 조커콜을 외친 사람이라 조커를 내지 않아도 돼요. 그래서 조커가 있을 수도 있어요.`,
        );
      const waiting = all.filter((s) => !t.plays.some((p) => p.seat === s));
      if (waiting.length > 0)
        lines.push(
          `${topic(peopleText(waiting))} 아직 내지 않아서 조커가 있는지 알 수 없어요.`,
        );
    }
  for (const [i, t] of scene.record.tricks.entries())
    for (const p of t.plays.slice(1))
      if (
        own !== null &&
        t.leadSuit === own &&
        all.includes(p.seat) &&
        (isJoker(p.card) || p.card === mightyIn(scene)) &&
        p.card !== card
      )
        lines.push(
          t.called && isJoker(p.card)
            ? `${i + 1}턴은 조커콜이라 조커가 있던 ${topic(nameOf(p.seat))} 조커만 낼 수 있었어요. ${subj(SUIT_SYMBOL[own])} 있어도 조커를 내야 하니, ${label}도 있을 수 있어요.`
            : `${topic(nameOf(p.seat))} ${i + 1}턴에 ${obj(SUIT_SYMBOL[own])} 따라 내지 않고 ${obj(cardLabel(p.card))} 냈어요. ${topic(cardLabel(p.card))} ${subj(SUIT_SYMBOL[own])} 있어도 낼 수 있으니, ${label}도 있을 수 있어요.`,
        );
  return lines;
}

function explainWho(scene: RecordScene, tells: readonly FriendConcept[]) {
  const all = candidatesOf(scene);
  const label = friendText(scene);
  if (all[0] === ME)
    return `${subj(label)} 내 손에 있어요. 프렌드 카드를 가진 사람이 프렌드이니 내가 프렌드예요. 다른 사람은 모두 아니에요.`;
  const { declarer } = scene.view;
  const rule =
    declarer === ME || tells.includes("called")
      ? []
      : [
          `${RULE} 그래서 주공 ${topic(nameOf(declarer as number))} 프렌드가 아니에요.`,
        ];
  // 「나」가 보기에 있는 문제에서만 짚는다
  const gift = tells.includes("called") ? undefined : myGift(scene);
  const me = gift
    ? [
        `내가 ${gift.turn}턴에 주공에게 ${obj(cardLabel(gift.card))} 냈어도 ${subj(label)} 내 손에 없으니 나도 프렌드가 아니에요.`,
      ]
    : [];
  return [
    ...rule,
    ...me,
    ...ruledOutLines(scene),
    ...keptLines(scene),
    `프렌드일 수 있는 사람은 ${copula(peopleText(all))}.`,
  ].join(" ");
}

function explainSure(scene: RecordScene, seat: number) {
  const name = nameOf(seat);
  const label = friendText(scene);
  const all = candidatesOf(scene);
  const verdict = verdictOf(scene, seat);
  const out = ruledOutLines(scene);
  if (verdict === "not")
    return [...out, `그래서 ${topic(name)} 프렌드가 아니에요.`].join(" ");
  if (verdict === "friend")
    return [
      ...out,
      `내가 주공이니 네 사람 가운데 한 명이 프렌드예요. 세 사람이 아니니 ${topic(label)} ${name}에게 있어요. 아직 나오지 않았어도 ${subj(name)} 프렌드예요.`,
    ].join(" ");
  const gift = gifts(scene).find((g) => g.seat === seat);
  if (!gift) throw new Error("점수 카드를 낸 기록이 없다");
  const lead = scene.record.tricks[gift.turn - 1]?.leadSuit as Suit;
  const s = SUIT_SYMBOL[lead];
  return [
    `${topic(name)} ${gift.turn}턴에 주공이 이기는데도 ${obj(cardLabel(gift.card))} 냈어요. 그래도 ${obj(s)} 따라 내야 했으니, 남은 ${subj(s)} 점수 카드뿐이었을 수도 있어요.`,
    ...out,
    `규칙으로는 ${peopleText(all)} 모두 ${subj(label)} 있을 수 있어서 아직 알 수 없어요.`,
  ].join(" ");
}

function explainShare(
  scene: RecordScene,
  seat: number,
  tells: readonly FriendConcept[],
) {
  const all = candidatesOf(scene);
  const l = layoutOf(scene);
  const sizeOf = (s: number) => l.seats.find((p) => p.seat === s)?.size ?? 0;
  const sum = all.reduce((n, s) => n + sizeOf(s), 0);
  const rule =
    scene.view.declarer === ME || tells.includes("called")
      ? []
      : [`${RULE} 그래서 주공의 칸과 묻은 3칸은 넣지 않아요.`];
  return [
    ...rule,
    ...ruledOutLines(scene),
    `프렌드일 수 있는 사람의 칸은 ${all.map((s) => `${nameOf(s)} ${sizeOf(s)}칸`).join(", ")}, 모두 ${sum}칸이에요. ${topic(friendText(scene))} 이 가운데 하나에 있으니 ${nameOf(seat)}에게 있을 확률은 ${sizeOf(seat)} ÷ ${sum}, ${copula(about(shareOf(scene, seat)))}.`,
  ].join(" ");
}

function explainMore(scene: RecordScene, seats: readonly [number, number]) {
  const l = layoutOf(scene);
  const [a, b] = seats;
  const size = l.seats.find((p) => p.seat === a)?.size;
  const pair = `${wa(nameOf(a))} ${topic(nameOf(b))} 둘 다 ${size}장을 들고 있어요.`;
  if (moreOf(scene, seats) === SAME) {
    const gift = gifts(scene).find((g) => seats.includes(g.seat));
    if (!gift) throw new Error("점수 카드를 낸 기록이 없다");
    return `${pair} 두 사람에게 없는 무늬도 아직 보이지 않아요. ${subj(nameOf(gift.seat))} ${gift.turn}턴에 주공이 이기는데 ${obj(cardLabel(gift.card))} 낸 것은 짐작할 거리일 뿐이라 셈에 넣지 않아요. 그래서 두 사람의 확률은 똑같아요.`;
  }
  const empty = l.voids.find((v) => seats.includes(v.seat));
  if (!empty) throw new Error("없는 무늬를 아는 사람이 없다");
  const other = empty.seat === a ? b : a;
  const s = SUIT_SYMBOL[empty.suit];
  return `${pair} ${voidReason(scene, empty.suit, [empty.seat])} ${nameOf(empty.seat)}의 손은 ${subj(s)} 아닌 카드로만 차 있으니 ${subj(friendText(scene))} 있기 더 쉬워요. 셈하면 ${topic(nameOf(empty.seat))} ${about(shareOf(scene, empty.seat))}, ${topic(nameOf(other))} ${copula(about(shareOf(scene, other)))}.`;
}

function explainOf(scene: RecordScene, { asked, tells = [] }: FriendProblem) {
  switch (asked.kind) {
    case "who":
      return explainWho(scene, tells);
    case "sure":
      return explainSure(scene, asked.seat);
    case "share":
      return explainShare(scene, asked.seat, tells);
    case "more":
      return explainMore(scene, asked.seats);
  }
}

function questionOf(scene: RecordScene, { asked, tells = [] }: FriendProblem) {
  const declarer = nameOf(scene.view.declarer as number);
  switch (asked.kind) {
    case "who":
      return tells.includes("called")
        ? `나와 주공 ${obj(declarer)} 뺀 세 사람 가운데 지금 프렌드일 수 있는 사람은 **모두** 누구일까요?`
        : "지금 프렌드일 수 있는 사람은 **모두** 누구일까요?";
    case "sure": {
      const s = SUIT_SYMBOL[suitOf(friendCardOf(scene)) as Suit];
      return tells.includes("follow")
        ? `${obj(s)} 따라 내지 않은 사람을 빼고 보면 **${topic(nameOf(asked.seat))}** 프렌드일까요?`
        : `**${topic(nameOf(asked.seat))}** 프렌드일까요?`;
    }
    case "share": {
      // 딱 떨어지는 값은 「약」 없이 묻는다
      const exact = !about(shareOf(scene, asked.seat)).startsWith("약");
      const ask = `**${subj(nameOf(asked.seat))}** 프렌드일 확률은 ${exact ? "" : "약 "}몇 %일까요?`;
      return tells.includes("called")
        ? `나와 주공 ${obj(declarer)} 뺀 세 사람 가운데 ${ask}`
        : ask;
    }
    case "more": {
      const [a, b] = asked.seats.map(nameOf) as [string, string];
      return `${wa(a)} ${topic(b)} 둘 다 프렌드일 수 있어요. 누가 프렌드일 확률이 **더 높을까요?**`;
    }
  }
}

export const FRIEND_STEP_DATA = new Map<
  Step,
  FriendProblem & { scene: RecordScene; values: number[] }
>();

function quizStep(problem: FriendProblem): Step {
  const { asked, concept, tells, leave } = problem;
  const scene = sceneOf(problem.game);
  const share =
    asked.kind === "share"
      ? friendShareOptions(scene, asked.seat, concept, tells, leave)
      : null;
  const optionsAndRight = (): [string[], string] => {
    switch (asked.kind) {
      case "who":
        return [whoOptions(scene, tells), peopleText(candidatesOf(scene))];
      case "sure":
        return [
          Object.values(VERDICT_TEXT),
          VERDICT_TEXT[verdictOf(scene, asked.seat)],
        ];
      case "share": {
        const texts = shareOptionTexts(share?.values ?? []);
        return [texts, texts[share?.answer ?? -1] as string];
      }
      case "more":
        return [[...asked.seats.map(nameOf), SAME], moreOf(scene, asked.seats)];
    }
  };
  const [options, right] = optionsAndRight();
  const step: Step = {
    kind: "quiz",
    // 조커를 꼭 내야 하는 때는 방 옵션으로 바뀐다. 프렌드 카드가 조커면 답은 표준 규칙에서만 정해진다
    question: isJoker(friendCardOf(scene))
      ? `표준 규칙으로 두는 판이에요. ${questionOf(scene, problem)}`
      : questionOf(scene, problem),
    record: scene.record,
    options,
    answer: options.indexOf(right),
    ...(share ? { ordered: true } : {}),
    explain: explainOf(scene, problem),
  };
  FRIEND_STEP_DATA.set(step, {
    ...problem,
    scene,
    values: share?.values ?? [],
  });
  return step;
}

/* ---------- 설명 ---------- */

/** 설명이 쓰는 판 */
export const FRIEND_EXAMPLES = {
  /** 351번 판 4턴. 지호에게 ♣가 없다 */
  follow: {
    hands: [
      "SA C2 C6 JK H4 CQ S6 S4 H8 D3",
      "S8 D8 CJ D7 D9 H3 C3 CA H10 S2",
      "H7 H9 D5 S3 C9 S5 C5 D2 HQ C10",
      "S9 HJ D4 D6 HA SQ D10 HK DQ CK",
      "H2 S10 DK S7 H5 C7 C4 SK SJ C8",
    ],
    kitty: "H6 DJ DA",
    declarer: 0,
    goal: "C13",
    buried: "H4 H8 H6",
    friend: "CA",
    tricks: [
      "DA D7 D2 D4 DK",
      "JK>C CJ C5 CK C4",
      "C2 C3 C9 D6 C7",
      "S3 S9 S10",
    ],
  },
  /** 1302번 판 3턴. 민준에게 ♠가 없다 */
  mighty: {
    hands: [
      "SQ C2 HQ C3 C6 H10 CA JK SK C8",
      "H4 H5 C5 DJ H2 CK D3 DQ HK H7",
      "HJ S8 SA DK S6 S2 S9 D5 CJ S5",
      "SJ C7 CQ C10 H6 D8 D4 D7 H9 D6",
      "S7 S3 D9 C9 C4 S4 HA H3 D2 DA",
    ],
    kitty: "H8 S10 D10",
    declarer: 0,
    goal: "C13",
    buried: "D10 H8 H10",
    friend: "SA",
    tricks: ["S10 C5 S2 SJ S3", "H2 HJ H6 HA JK"],
  },
  /** 1753번 판 2턴. 지호와 하린이 조커콜을 당하고 조커를 내지 않았다 */
  joker: {
    hands: [
      "S3 SJ C5 S4 H6 H9 SA HK SK SQ",
      "D10 D2 JK C7 HJ D3 D5 C9 HQ C8",
      "HA CA C2 D8 DQ S10 S2 S5 C3 H8",
      "H5 C6 D6 H3 DJ S6 D7 S9 C4 S8",
      "DK D4 H2 CJ CQ H10 D9 H4 H7 C10",
    ],
    kitty: "DA S7 CK",
    declarer: 0,
    goal: "S13",
    buried: "C5 CK H6",
    friend: "JK",
    tricks: ["H9 HJ HA H3 H2", "C3! C4 C10"],
  },
  /** 196번 판 3턴. 주공은 지호이고 민준에게 ♠가 없다 */
  share: {
    hands: [
      "H10 H8 DK D6 D9 C5 C2 H3 C7 D2",
      "D5 DJ D8 C6 D4 C3 CQ H9 H7 CJ",
      "HQ S2 S3 S4 CA SJ H6 SA S8 H4",
      "DQ S6 C8 S7 S5 H2 DA SK JK D3",
      "HK C4 S10 H5 HJ C9 D7 CK S9 C10",
    ],
    kitty: "SQ HA D10",
    declarer: 3,
    goal: "S14",
    buried: "H2 C8 D3",
    friend: "SA",
    tricks: ["HA H5 H3 H7 HQ", "JK>S S9 C2 C3 SJ", "S5 S10"],
  },
  /** 3004번 판 4턴. 네 사람이 7장씩이고 서연에게 ♥가 없다 */
  filled: {
    hands: [
      "D8 HQ S3 CJ DA SK CA DJ D10 CK",
      "C5 D3 S6 H5 CQ S2 S7 S4 D2 S5",
      "C10 D7 C2 DQ D4 D5 SA S8 D6 C4",
      "H10 C8 S10 C6 H4 H2 C3 H6 H8 D9",
      "SJ H9 JK C7 DK HJ H7 H3 S9 C9",
    ],
    kitty: "SQ HK HA",
    declarer: 0,
    goal: "D13",
    buried: "S3 SK SQ",
    friend: "SA",
    tricks: ["CA C5 C2 C3 C7", "HA H5 C4 H2 JK", "S9 D8 S2 S8 S10"],
  },
} satisfies Record<string, RecordGame>;

function buildSteps(): Step[] {
  const follow = sceneOf(FRIEND_EXAMPLES.follow);
  const mighty = sceneOf(FRIEND_EXAMPLES.mighty);
  const joker = sceneOf(FRIEND_EXAMPLES.joker);
  const share = sceneOf(FRIEND_EXAMPLES.share);
  const filled = sceneOf(FRIEND_EXAMPLES.filled);
  return [
    {
      kind: "explain",
      title: "프렌드 카드가 있을 수 있는 사람",
      body: [
        "카드로 부른 프렌드는 그 카드를 낼 때 드러나요. 드러나기 전에도 기록을 보면 누가 프렌드일 수 있는지 좁힐 수 있어요.",
        "**주공은 자기 손에도 묻은 3장에도 없는 카드만 프렌드로 부를 수 있어요.** 그래서 주공은 프렌드가 아니고, 프렌드 카드는 묻히지 않았어요. 나머지 네 사람 가운데 한 명이 꼭 가지고 있어요.",
        "보는 사람마다 아는 것이 달라요. 내가 주공이면 나머지 네 사람을 따져요. 주공이 아니면 내 손부터 봐요. **프렌드 카드가 내 손에 있으면 내가 프렌드예요.** 없으면 주공과 나를 뺀 세 사람을 따져요.",
        "이 단원은 표준 규칙으로 두고 프렌드를 카드로 부른 판만 다뤄요.",
      ],
    },
    ...FRIEND_PROBLEMS.rule.map(quizStep),
    {
      kind: "explain",
      title: "프렌드 카드의 무늬를 따라 내지 않은 사람",
      body: [
        "선 무늬 카드가 있으면 따라 내야 해요. 그래서 **프렌드 카드와 같은 무늬로 시작한 턴에 다른 무늬를 낸 사람은 프렌드가 아니에요.** 그 무늬가 없으니 프렌드 카드도 없어요.",
        "이 판은 내가 주공이고 프렌드 카드는 ♣A예요. 3턴을 ♣로 시작했는데 지호는 ◆6을 냈어요. 지호가 빠지고 민준·서연·하린이 남아요.",
        "마이티나 조커를 내느라 따라 내지 않은 사람은 빼지 않아요. 그 두 장은 선 무늬가 있어도 낼 수 있어요.",
        "**다른 무늬를 따라 내지 않은 것은 프렌드 카드와 상관없어요.** 프렌드 카드의 무늬를 따라 냈지만 프렌드 카드는 내지 않은 사람도 그대로 남아요. 아껴 두었을 수도 있어요.",
      ],
      record: follow.record,
    },
    ...FRIEND_PROBLEMS.follow.map(quizStep),
    {
      kind: "explain",
      title: "마이티를 프렌드로 불렀을 때",
      body: [
        "마이티는 아무 때나 낼 수 있지만 제 무늬가 있는 카드예요. 기루다가 ♠가 아니면 ♠A라서 ♠이고, 기루다가 ♠면 ◆A라서 ◆예요.",
        "그래서 **마이티의 무늬로 시작한 턴에 다른 무늬를 낸 사람에게는 마이티가 없어요.** 마이티를 가지고 있었다면 그 무늬가 있는 것이니, 마이티나 조커 말고 다른 무늬는 낼 수 없었어요.",
        "이 판의 프렌드 카드는 마이티인 ♠A예요. 1턴의 선 무늬는 ♠인데 민준은 ♣5를 냈어요. 민준이 빠지고 서연·지호·하린이 남아요.",
        "이때도 **조커를 낸 사람은 빼지 않아요.** ♠A를 손에 두고 조커를 냈을 수도 있어요.",
      ],
      record: mighty.record,
    },
    ...FRIEND_PROBLEMS.mighty.map(quizStep),
    {
      kind: "explain",
      title: "조커를 프렌드로 불렀을 때",
      body: [
        "조커는 어느 무늬도 아니에요. 그래서 **무늬를 따라 내지 않은 것은 조커가 있는지와 상관없어요.** 조커가 있으면 꼭 내야 하는 때를 봐요.",
        "하나는 조커콜이에요. 표준 규칙에서는 **조커콜을 당하고 조커를 내지 않은 사람에게는 조커가 없어요.** 조커 대신 마이티를 내도 되는 규칙이라면, 마이티를 낸 사람은 빼지 않아요. 조커콜을 외친 사람과 아직 내지 않은 사람은 그대로 남아요.",
        "이 판은 내가 주공이고 프렌드 카드는 조커예요. 2턴에 서연이 조커콜을 외쳤고 지호와 하린은 조커를 내지 않았어요. 민준과 서연이 남아요.",
        "또 하나는 9턴이에요. 표준 규칙에서는 마지막 턴에 조커를 낼 수 없어서, **9턴에 조커를 내지 않은 사람에게도 조커가 없어요.**",
        "첫 턴에 조커를 내지 않은 것으로는 알 수 없어요. 표준 규칙에서는 조커콜이 없으면 첫 턴에 조커를 낼 수 없어요.",
      ],
      record: joker.record,
    },
    ...FRIEND_PROBLEMS.joker.map(quizStep),
    {
      kind: "explain",
      title: "확실한 것과 짐작",
      body: [
        "프렌드는 주공이 이기는 턴에 점수 카드를 내 주려고 해요. 그래서 점수 카드를 낸 사람이 프렌드 같아 보여요. 하지만 **이것은 짐작이지 증거가 아니에요.** 따라 낼 카드가 점수 카드뿐이었거나, 주공이 이길 줄 모르고 냈을 수도 있어요.",
        "거꾸로 점수 카드를 내지 않은 사람도 프렌드일 수 있어요. 누구인지 숨기려고 일부러 아낄 때도 있어요.",
        "규칙 때문에 그 카드를 가질 수 없는 것만 확실해요. 한 명씩 빼다가 **한 사람만 남으면, 프렌드 카드가 아직 나오지 않았어도 그 사람이 프렌드예요.** 두 사람 이상 남으면 아직 알 수 없어요.",
        "짐작도 쓸모는 있어요. 다만 틀릴 수 있으니, 확실한 것부터 보고 나서 써요.",
      ],
    },
    ...FRIEND_PROBLEMS.certain.map(quizStep),
    {
      kind: "explain",
      title: "남은 사람을 칸으로 셈하기",
      body: [
        "여러 사람이 남으면 확률을 셈해요. 카드가 있을 수 있는 곳 하나하나가 칸이었어요. 프렌드 카드는 프렌드일 수 있는 사람의 칸에만 있으니, **주공의 칸과 묻은 3칸, 이미 뺀 사람의 칸은 넣지 않아요.**",
        "프렌드 카드가 어떤 사람에게 있을 확률은 **그 사람의 칸 ÷ 프렌드일 수 있는 사람들의 칸**이에요. 이번 턴에 이미 낸 사람은 한 칸 적어요.",
        `이 판의 주공은 지호이고 프렌드 카드는 ♠A예요. 2턴에 ♠를 따라 내지 않은 민준을 빼면 서연 8칸과 하린 7칸, 모두 15칸이 남아요. 서연이 프렌드일 확률은 8 ÷ 15, ${copula(about(shareOf(share, 2)))}.`,
        "이 셈은 남은 사람들의 손에 대해 더 아는 것이 없을 때 맞아요. 못 본 카드가 남은 무늬가 그중 누구에게 없는지 보이거나, 조커가 있는지 없는지 드러나면 칸 수대로 나뉘지 않을 수 있어요. 없는 무늬가 보일 때는 다음 설명에서 다뤄요.",
      ],
      record: share.record,
    },
    ...FRIEND_PROBLEMS.share.map(quizStep),
    {
      kind: "explain",
      title: "남은 사람에게 없는 무늬가 보일 때",
      body: [
        "어떤 무늬가 없는 사람의 손은 다른 무늬로 차 있어요. 그래서 **든 장수가 같으면, 프렌드 카드와 다른 무늬 하나가 없는 사람이 없는 무늬가 보이지 않는 사람보다 프렌드일 확률이 높아요.** 그 무늬 카드가 아직 남아 있고, 두 사람의 손에 대해 더 아는 것이 없을 때 그래요.",
        `이 판은 내가 주공이고 프렌드 카드는 ♠A예요. 네 사람이 7장씩 들고 있으니 칸만 세면 25%씩이에요. 그런데 서연은 2턴에 ♥를 따라 내지 않았어요. 못 본 ♥ ${layoutOf(filled).unseen.filter((c) => suitOf(c) === "H").length}장이 서연에게는 없으니, 서연은 ${ro(about(shareOf(filled, 2)))} 올라가고 나머지 세 사람은 ${ro(about(shareOf(filled, 1)))} 내려가요.`,
        "판에서는 이렇게 정확히 셈하지 않아도 돼요. 누가 더 높은지만 알면 충분해요.",
        "점수 카드를 냈는지 같은 짐작은 이 셈에 넣지 않아요.",
      ],
      record: filled.record,
    },
    ...FRIEND_PROBLEMS.filled.map(quizStep),
  ];
}

export const FRIEND_LESSON_ID = "friend-who";

export const friendWhoLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: FRIEND_LESSON_ID,
      title: "프렌드는 누구일까",
      summary: "프렌드 카드가 나오기 전에 누구인지 좁히기",
    },
    buildSteps,
  );
