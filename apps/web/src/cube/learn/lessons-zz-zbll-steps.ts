// ZZ(ZBLL) 해법의 「ZBLL」 단계 강의 쪽(docs/59, docs/47 16-68, 고정 규칙 1절 「모든 경우」). 강 목록(제목·요약·소제목)은
// `lessons-zz-zbll.ts`에 있고, 쪽은 고른 공식 자료(`zbll-picks.json`)가 커서 이 모듈에 따로 두어 강을 열 때만 불러온다.
//
// 묶음 강 하나의 쪽: 첫머리(묶음 열람 표 `ll-zbll-<묶음>`과 문제) → 알아보는 쪽(Tran 꼴, 경우마다 표 한 줄과 문제) → 경우마다
// 시연(알아보는 글·공식 근거·덩어리)과 해 보기 → 묶음 섞기 해 보기. 강 끝은 그 묶음 연습과 다 익혔는지 확인(`drillGroup`).
// 공식·덩어리는 `zbll-picks.ts`, 알아보는 글은 `zbll-recog.ts` `tranRule`, 쥐는 법은 COLL 강과 같다(`coll-picks.ts`).
// 경우마다 공식의 근거: 이어 치기(앞에서 배운 ZZ 강 공식을 이어 친 것), 짝(앞에서 익힌 경우 공식의 거꾸로·거울), 새 공식(덩어리).
//
// 시험 `zz-zbll-lessons.test.ts`가 엔진으로 본다: 시연·해 보기 상황에서 공식이 다 맞추는지, 알아보는 쪽의 답, 묶음 강이
// 그 묶음 경우를 한 번씩 가르치는지, 짝이라고 부른 공식이 앞에서 익힌 공식의 거꾸로·거울인지.
import { copula, ro, topic, wa } from "@/lib/josa";
import { collShape, type End } from "./coll-picks";
import { SHAPE_FOCUS } from "./lessons-zz-coll";
import { PLACE_WORD, ZBLL_INTRO_ID, ZBLL_RECOG_ID } from "./lessons-zz-zbll";
import {
  mirrorAlg,
  type ZbllCase,
  type ZbllGroup,
  zbllCatalog,
} from "./ll-cases";
import { llGroupSetup } from "./ll-groups";
import { invertAlg } from "./notation";
import type { AlgChunk, LessonStep, SheetName } from "./types";
import type { AlgChunk as PickChunk } from "./zbll-chunks";
import { refName } from "./zbll-known";
import { ZBLL_PICKS, type ZbllPick } from "./zbll-picks";
import { FRONT_ENDS, topRowColors, tranRule } from "./zbll-recog";

const MASK = "pll" as const;
const GOAL = "ll" as const;
const { groups, cases } = zbllCatalog();

export function zbllCase(id: string): ZbllCase {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`ZBLL 경우 없음: ${id}`);
  return c;
}
export function zbllPick(id: string): ZbllPick {
  const p = ZBLL_PICKS[id];
  if (!p) throw new Error(`고른 공식 없음: ${id}`);
  return p;
}
const groupOf = (key: string): ZbllGroup => {
  const g = groups.find((x) => x.key === key);
  if (!g) throw new Error(`ZBLL 묶음 없음: ${key}`);
  return g;
};

/**
 * 시연이 치는 공식: 공식 앞 윗면 돌리기 + 덩어리 차례대로(`bodyChunks`) + 공식 뒤 윗면 돌리기. 이어 치기는 두 공식이 맞닿는
 * 곳에서 같은 면 수를 합친 것이 고른 공식이라, 시연은 합치기 전 덩어리 그대로 친다(같은 일을 한다). 짝은 원 공식의 덩어리를
 * 바꾼 것이라 원 공식이 합치기 전 덩어리였으면 시연도 합치기 전 꼴이다
 */
export const zbllDemoAlg = (id: string): string => {
  const p = zbllPick(id);
  const moves = bodyChunks(id)
    .map((c) => c.moves)
    .join(" ");
  return [p.pre, moves, p.post].filter((m) => m !== "").join(" ");
};

/** 열람 표와 같은 모양(흰 면 아래, COLL 강 쥔 모양)을 만드는 공식 */
export const zbllHeldSetup = (id: string): string =>
  `z2 ${invertAlg(zbllDemoAlg(id))}`;

/** 해 보기는 쥔 모양에서 윗면을 U로 한 번 돌려 둔다 */
export const zbllTrySetup = (id: string): string => `${zbllHeldSetup(id)} U`;

/** 해 보기의 U'와 공식 앞 윗면 돌리기를 합친 것 */
const MERGED: Record<ZbllPick["pre"], string> = {
  "": "U'",
  U: "",
  "U'": "U2",
  U2: "U",
};
export const zbllTryAlg = (id: string): string => {
  const p = zbllPick(id);
  return [MERGED[p.pre], p.alg, p.post].filter((m) => m !== "").join(" ");
};

// ── 공식 근거와 덩어리를 강 글로 ──

const REL: Record<NonNullable<ZbllPick["from"]>[1], string> = {
  inverse: "거꾸로",
  mirror: "거울에 비춰",
  "inverse-mirror": "거울에 비춰 거꾸로",
};

/**
 * 덩어리 하나의 글(시연 덩어리 말풍선). 앞에서 배운 공식의 일부는 짧고 잘 아는 2단계 공식의 앞부분·뒷부분만 이름을 대고,
 * 다른 공식의 가운데 몇 수에 맞춘 것은 떠올릴 수 없어 이름을 대지 않는다(새로 외우는 덩어리로 묶는다)
 */
function chunkSays(c: PickChunk): string | null {
  switch (c.kind) {
    case "known":
      return `앞에서 배운 ${copula(refName(c.ref as string))}.`;
    case "part": {
      const name = refName(c.ref as string);
      if (!name.startsWith("2단계") || c.say.includes("가운데")) return null;
      const where = c.say.includes("앞부분") ? "앞부분" : "뒷부분";
      return `${name}의 ${wa(where)} 같은 수예요.`;
    }
    case "setup":
      return "먼저 이 수로 블럭을 옮겨 둬요. 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.";
    case "undo":
      return "처음에 옮겨 둔 수를 거꾸로 쳐 되돌려요.";
    case "repeat":
      return "같은 덩어리를 한 번 더 쳐요.";
    default:
      return null;
  }
}

const NEW_CHUNK = "새로 외우는 덩어리예요.";

/** 고른 공식의 덩어리(가운데는 펼침). 이름 댈 것이 없는 수(나머지 수·윗면 돌리기·이름 대지 않는 일부)는 이어서 한 덩어리로 묶는다 */
function ownChunks(id: string): AlgChunk[] {
  const out: AlgChunk[] = [];
  for (const c of zbllPick(id).chunks.flatMap((x) => x.inner ?? [x])) {
    const says = chunkSays(c);
    const last = out[out.length - 1];
    if (says === null && last?.says === NEW_CHUNK)
      out[out.length - 1] = {
        moves: `${last.moves} ${c.moves}`,
        says: NEW_CHUNK,
      };
    else out.push({ moves: c.moves, says: says ?? NEW_CHUNK });
  }
  // 길게 묶인 새 덩어리는 손 움직임 단위로 다시 나누고, 한 덩어리로 남은 윗면 돌리기 한 수는 윗면 돌리기로 부른다
  return out
    .flatMap((c) =>
      c.says === NEW_CHUNK
        ? splitNew(c.moves).map((moves, i) => ({
            moves,
            says: i === 0 ? NEW_CHUNK : NEXT_CHUNK,
          }))
        : [c],
    )
    .map((c) =>
      c.says !== NEW_CHUNK && c.says !== NEXT_CHUNK
        ? c
        : ["U", "U'", "U2"].includes(c.moves)
          ? { ...c, says: "윗면을 돌려요." }
          : c,
    );
}

const NEXT_CHUNK = "이어서 외우는 덩어리예요.";
const MAX_NEW = 5;

/** 새 덩어리를 나눈다: 세 수 넘게 모였고 바로 앞이 윗면 돌리기인 옆면 수에서 끊고(「R U R' U2 | R …」), 다섯 수를 넘기지 않는다 */
export function splitNew(moves: string): string[] {
  const t = moves.split(" ");
  const out: string[][] = [[]];
  t.forEach((m, i) => {
    const cur = out[out.length - 1] as string[];
    const prev = t[i - 1] ?? "";
    const cut =
      cur.length >= MAX_NEW ||
      (cur.length >= 3 && !m.startsWith("U") && prev.startsWith("U"));
    if (cut) out.push([m]);
    else cur.push(m);
  });
  return out.map((x) => x.join(" "));
}

/** 짝이 앞에서 익힌 경우의 공식에서 만들어졌나 */
const pairFrom = (id: string): [string, keyof typeof REL] | null => {
  const p = zbllPick(id);
  return p.kind === "pair" && p.from && learnedBefore(p.from[0], id)
    ? p.from
    : null;
};

/** 시연 덩어리의 몸통(공식 앞뒤 윗면 돌리기 빼고). 짝은 원 공식의 덩어리를 하나씩 바꾼 것(거꾸로는 덩어리 차례도 뒤집힌다) */
function bodyChunks(id: string): AlgChunk[] {
  const from = pairFrom(id);
  if (!from) return ownChunks(id);
  const [src, rel] = from;
  const name = zbllCase(src).name;
  const turn = (m: string) =>
    rel === "inverse"
      ? invertAlg(m)
      : rel === "mirror"
        ? mirrorAlg(m)
        : invertAlg(mirrorAlg(m));
  const made = bodyChunks(src).map((c) => ({
    moves: turn(c.moves),
    says: `${name} 공식의 「${c.moves}」 덩어리를 ${REL[rel]} 친 수예요.`,
  }));
  return rel === "mirror" ? made : made.reverse();
}

/** 시연 덩어리: 공식 앞 윗면 돌리기 → 몸통 덩어리 → 공식 뒤 윗면 돌리기 */
export function zbllChunks(id: string): AlgChunk[] {
  const p = zbllPick(id);
  return [
    ...(p.pre ? [{ moves: p.pre, says: "공식 앞에 윗면을 돌려요." }] : []),
    ...bodyChunks(id),
    ...(p.post ? [{ moves: p.post, says: "끝으로 윗면을 돌려 맞춰요." }] : []),
  ];
}

/** 배우는 차례(강을 늘어놓은 차례)에서 경우가 나오는 자리 */
const LEARN_ORDER = groups.flatMap((g) => g.caseIds);
const learnedBefore = (a: string, b: string) =>
  LEARN_ORDER.indexOf(a) < LEARN_ORDER.indexOf(b);

/** 공식이 어떻게 이루어졌는지 한두 문장 */
export function zbllPlan(id: string): string {
  const p = zbllPick(id);
  if (p.kind === "combo") {
    const parts = (p.refs as string)
      .split(" + ")
      .map((r) =>
        ["U", "U'", "U2"].includes(r) ? `윗면 돌리기 ${r}` : refName(r),
      );
    const joined = p.chunks.map((c) => c.moves).join(" ");
    const merge =
      joined === p.alg
        ? ""
        : ` 두 공식이 맞닿는 곳에서 같은 면 수를 합치면 이렇게 돼요: ${p.alg}.`;
    return `앞에서 배운 공식으로 이루어져요: ${parts.join(" → ")}.${merge}`;
  }
  const from = pairFrom(id);
  if (from) {
    const src = zbllCase(from[0]);
    const order =
      from[1] === "mirror"
        ? "덩어리 차례는 그대로예요."
        : "거꾸로 치니 덩어리 차례도 뒤집혀요.";
    return `앞에서 익힌 ${src.name}의 공식을 ${REL[from[1]]} 친 공식이에요. 그 공식의 덩어리를 하나씩 바꿔요. ${order}`;
  }
  const slice = /\b(R2 r2|r2 R2|L2 l2|l2 L2)\b/.test(p.alg)
    ? " R2와 r2(L2와 l2)를 이어 치면 가운데 층만 반 바퀴 돌아요."
    : "";
  const setup = p.chunks.find((c) => c.kind === "setup");
  const undo = p.chunks.find((c) => c.kind === "undo");
  if (setup && undo)
    return `${ro(setup.moves)} 블럭을 옮겨 두고 가운데 덩어리를 친 뒤 ${ro(undo.moves)} 되돌리는 공식이에요. 새로 외우는 공식이니 덩어리마다 나눠 익혀요.${slice}`;
  if (p.chunks.some((c) => c.kind === "repeat"))
    return `같은 덩어리 ${topic(p.chunks[0]?.moves ?? "")} 되풀이하는 공식이에요.${slice}`;
  return `새로 외우는 공식이에요. 덩어리로 나눠 익혀요.${slice}`;
}

// ── 쪽 ──

/** 경우 하나의 두 쪽: 시연(알아보는 글 → 공식 근거 → 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function zbllCaseSteps(id: string, first = true): LessonStep[] {
  const c = zbllCase(id);
  const p = zbllPick(id);
  const g = groupOf(c.group);
  const focus = SHAPE_FOCUS[g.coll.lesson];
  const turn = p.pre ? ` 공식 앞에 ${ro(p.pre)} 윗면을 돌려요.` : "";
  const tryEnd = p.post ? ` 공식 끝에 ${ro(p.post)} 윗면을 맞춰요.` : "";
  // 윗면을 맞추는 규칙은 강의 첫 해 보기에서 한 번 알리고, 다음부터는 줄인다
  const start = first
    ? `섞인 큐브에서는 윗면이 돌아가 있어요. 큐브를 통째로 돌리지 말고, 코너 블럭이 표 그림과 같은 모양이 될 때까지 윗면을 돌려요. 여기서는 표 그림에서 윗면을 한 번 돌려 두었으니 U'로 되돌려 ${c.name}의 표 그림과 같게 놓아요.`
    : `U'로 윗면을 되돌려 ${c.name}의 표 그림과 같게 놓아요.`;
  const merged = MERGED[p.pre];
  const join = !p.pre
    ? "그다음 공식을 쳐 보세요."
    : merged
      ? `그다음 ${ro(p.pre)} 한 번 더 돌리고 공식을 쳐요. 두 돌리기는 합쳐 ${merged} 한 번으로 돌려도 돼요.`
      : `그다음 ${ro(p.pre)} 한 번 더 돌리고 공식을 쳐요. U'와 U는 서로 지워지니 윗면을 돌리지 않고 바로 공식을 시작해도 돼요.`;
  return [
    {
      kind: "demo",
      body: `${c.name}: ${tranRule(c.held).say}${turn} ${zbllPlan(id)}`,
      setup: { alg: zbllHeldSetup(id) },
      alg: zbllDemoAlg(id),
      mask: MASK,
      chunks: zbllChunks(id),
      ...(focus ? { focus } : {}),
    },
    {
      kind: "try",
      body: `${start} ${join}${tryEnd}`,
      setup: { alg: zbllTrySetup(id) },
      alg: zbllTryAlg(id),
      goal: GOAL,
      mask: MASK,
    },
  ];
}

const SIDE = { f: "앞", r: "오른쪽", b: "뒤", l: "왼쪽" } as const;

/**
 * 알아보는 쪽 문제의 보기: 답과 헷갈리기 쉬운 것 셋(같은 색 엣지 블럭 자리가 같은 것 먼저, 그다음 맞은편 색 자리가 같은 것).
 * 보기는 묶음 차례대로 늘어놓는다
 */
export function spotChoices(g: ZbllGroup, quizId: string): string[] {
  const a = tranRule(zbllCase(quizId).held);
  const others = g.caseIds.filter((id) => id !== quizId);
  const rule = (id: string) => tranRule(zbllCase(id).held);
  const near = new Set([
    ...others.filter((id) => rule(id).same === a.same),
    ...others.filter((id) => rule(id).opp === a.opp),
  ]);
  const picked = new Set([quizId, ...[...near].slice(0, 3)]);
  return g.caseIds.filter((id) => picked.has(id));
}

/** 알아보는 쪽 문제의 경우: 넷째 경우부터 차례로 보아 헷갈리기 쉬운 보기 셋이 서는 첫 경우(H 모양 8가지 묶음은 셋이 안 서는 경우가 있다) */
function spotQuizId(g: ZbllGroup): string {
  const n = g.caseIds.length;
  const from = Math.min(3, n - 1);
  const order = [...g.caseIds.slice(from), ...g.caseIds.slice(0, from)];
  return (
    order.find((id) => spotChoices(g, id).length === 4) ?? (order[0] as string)
  );
}

/** 알아보는 쪽: 기준 스티커와 경우마다 같은 색·맞은편 색 엣지 블럭 자리를 표로, 한 경우를 쥔 모양으로 보인 문제(보기 넷) */
function spotStep(g: ZbllGroup, quizId: string): LessonStep {
  const n = g.caseIds.length;
  const ref = tranRule(zbllCase(g.caseIds[0] as string).held).ref;
  const end = {
    앞왼: "앞면 왼쪽 끝",
    앞오: "앞면 오른쪽 끝",
    오앞: "오른쪽 면 앞쪽 끝",
    오뒤: "오른쪽 면 뒤쪽 끝",
    뒤오: "뒷면 오른쪽 끝",
    뒤왼: "뒷면 왼쪽 끝",
    왼뒤: "왼쪽 면 뒤쪽 끝",
    왼앞: "왼쪽 면 앞쪽 끝",
  }[ref];
  const choices = spotChoices(g, quizId).map((id) => zbllCase(id).name);
  const quiz = zbllCase(quizId);
  return {
    kind: "quiz",
    body: `COLL 강 「${g.coll.name}」처럼 쥐면 앞면·오른쪽 면 윗줄 끝 가운데 노랗지 않은 첫 스티커인 ${topic(end)} 기준 스티커예요. 위 층 엣지 블럭 넷 가운데 옆 스티커가 기준과 같은 색인 것, 맞은편 색인 것이 어느 옆(앞·오른쪽·뒤·왼쪽)에 있는지로 ${n}가지가 갈려요. 아래 큐브를 보고 골라 보세요.`,
    table: {
      head: ["경우", "같은 색 엣지 블럭", "맞은편 색 엣지 블럭"],
      rows: g.caseIds.map((id) => {
        const c = zbllCase(id);
        const r = tranRule(c.held);
        return [c.name, SIDE[r.same], SIDE[r.opp]];
      }),
    },
    setup: { alg: zbllHeldSetup(quizId) },
    mask: MASK,
    quiz: {
      question: "모양대로 쥐었어요. 어느 것일까요?",
      choices,
      answer: choices.indexOf(quiz.name),
      why: `${tranRule(quiz.held).say} 그래서 ${copula(quiz.name)}.`,
    },
  };
}

/** 묶음 강의 차례(배우는 차례) */
const ZBLL_GROUP_ORDER = groups.map((g) => g.key);

/** 묶음 강 하나의 쪽 */
function groupSteps(key: string): LessonStep[] {
  const g = groupOf(key);
  const i = ZBLL_GROUP_ORDER.indexOf(key);
  const prev = i > 0 ? groupOf(ZBLL_GROUP_ORDER[i - 1] as string) : null;
  const n = g.caseIds.length;
  const first = g.caseIds[0] as string;
  const shape = collShape(g.coll.lesson).name;
  const lead = !prev
    ? `「ZBLL 소개」에서 묶음 짜임을 봤어요. 이제 첫 묶음 ${g.coll.name}의 ${n}가지를 익혀요. 번호는 COLL 강 번호 그대로이고, ${topic(g.coll.name)} ${PLACE_WORD[g.place]} 묶음이라 먼저 익혀요.`
    : prev.coll.lesson !== g.coll.lesson
      ? `${collShape(prev.coll.lesson).name} 묶음을 모두 익혔어요. 이제 ${shape}의 첫 묶음 ${g.coll.name}의 ${n}가지를 익혀요. ${topic(g.coll.name)} ${PLACE_WORD[g.place]} 묶음이라 ${shape} 가운데 먼저 익혀요.`
      : `${prev.coll.name} 묶음을 익혔어요. 이제 ${g.coll.name} 묶음 ${n}가지를 익혀요.`;
  // H 모양 1·2: 반 바퀴 돌려 쥐어도 같은 모양이라 12가지 가운데 넷이 다른 엣지 꼴과 같은 경우다(zbll-recog.test 다른 방향 쥐기)
  const eight =
    n === 8
      ? ` ${topic(g.coll.name)} 큐브를 반 바퀴 돌려 쥐어도 같은 모양이라, 엣지 꼴 넷이 다른 엣지 꼴과 같은 경우가 되어 8가지예요. 앞뒤 어느 쪽으로 쥐어도 기준 스티커로 읽으면 같은 경우가 나와요.`
      : "";
  const none = g.caseIds.find((id) => zbllCase(id).edge.kind === "none");
  // 답 자리는 묶음마다 돌린다(늘 첫 보기면 읽지 않고도 맞힌다)
  const others = g.caseIds.filter((id) => id !== none).slice(0, 2);
  const at = groups.indexOf(g) % 3;
  const quizIds = [
    ...others.slice(0, at),
    none,
    ...others.slice(at),
  ] as string[];
  return [
    {
      kind: "quiz",
      body: `${lead}${eight} 모두 COLL 강 「${g.coll.name}」처럼 쥐어요. ${collShape(g.coll.lesson).hold} 이름은 COLL 「${g.coll.name}」 공식을 쳐서 코너 블럭을 다 맞춘 뒤 남았을 엣지 꼴이에요. COLL 공식과 엣지 자리 공식 두 번 칠 것을 표의 공식 하나로 끝내요.`,
      setup: { alg: zbllHeldSetup(first) },
      mask: MASK,
      sheet: `ll-${key}` as SheetName,
      quiz: {
        question: `COLL 「${g.coll.name}」 공식만 치면 엣지 블럭까지 다 맞는 경우는 어느 것일까요?`,
        choices: quizIds.map((id) => zbllCase(id).name),
        answer: at,
        why: `「엣지 맞음」은 COLL 공식을 쳤을 때 엣지 블럭이 다 맞는 경우예요. 그래서 ${copula(zbllCase(none as string).name)}.`,
      },
    },
    spotStep(g, spotQuizId(g)),
    ...g.caseIds.flatMap((id, i) => zbllCaseSteps(id, i === 0)),
    {
      kind: "try",
      body: `${g.coll.name} 묶음 ${n}가지 가운데 하나가 나와요. 윗면이 어느 쪽으로든 돌아가 있으니, 코너 블럭이 표 그림과 같은 모양이 될 때까지 윗면을 돌려(U·U'·U2 가운데 하나) 놓아요. 그다음 기준 스티커로 어느 것인지 알아본 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.`,
      cases: llGroupSetup(key as `zbll-${string}`),
      goal: GOAL,
      mask: MASK,
    },
  ];
}

const T2_COMBO = "zbll-t2-ua-f";

/** 「ZBLL 소개」의 쪽: ZBLL이 무엇인지, 묶음 짜임, 엣지 꼴, 알아보는 법(Tran 꼴), 공식 근거 셋, 배우는 차례 */
const INTRO_STEPS: LessonStep[] = [
  {
    kind: "look",
    body: "두 블록으로 아래 두 층을 채웠어요. EO라인에서 엣지 방향을 다 맞춰 두었으니 위 층은 노란 십자가 늘 있어요. COLL 강에서는 여기서 COLL 공식으로 코너 블럭을 맞추고 엣지 자리 공식(EPLL) 하나를 더 쳤어요. ZBLL은 이 두 공식을 공식 하나로 줄여 마지막 층을 한 번에 끝내요(ZB는 이 방법을 만든 두 사람 이름의 첫 글자, LL은 마지막 층이라는 영어 Last Layer예요). 대신 경우가 472가지로 많아요. 그래서 경우를 묶음으로 나눠 하나씩 익혀요.",
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
  },
  {
    kind: "quiz",
    body: "묶음은 COLL 경우 하나예요. 코너 블럭이 어떻게 놓였는지는 COLL 강의 42가지에서 윗면이 다 노란 둘을 뺀 40가지 가운데 하나이고, 같은 COLL 경우 안에서 엣지 블럭이 놓인 방식이 12가지라 묶음 하나에 12가지예요. 윗면이 다 노란 경우는 ZBLL이 아니라 COLL 강처럼 코너 자리·엣지 자리 공식으로 끝내요. H 모양 1·2 묶음만은 윗면을 U2로 돌리면 같은 그림이 되는 경우가 있어 8가지예요. H 모양을 뺀 여섯 모양(T 모양·U 모양·나비넥타이 모양·파이 모양·수네 모양·안티수네 모양) × 묶음 여섯 × 12 + H 모양(8 + 8 + 12 + 12) = 472예요. 표는 묶음마다 그 경우들을 모은 것이에요. 그림을 누르면 그 경우를 연습해요.",
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
    sheet: "ll-zbll-all",
    quiz: {
      question: "T 모양 2 묶음은 몇 가지인가요?",
      choices: ["8", "12", "40"],
      answer: 1,
      why: "COLL 경우 하나에 엣지 블럭이 놓인 방식이 12가지예요. H 모양 1·2 묶음만 8가지예요.",
    },
  },
  {
    kind: "quiz",
    body: "엣지 블럭의 노랗지 않은 스티커를 「옆 스티커」라고 불러요. 「옆」은 위 층 엣지 블럭이 놓인 쪽, 곧 앞·오른쪽·뒤·왼쪽이에요. 묶음 안 12가지의 이름은 「엣지 꼴」로 붙여요. 엣지 꼴은 COLL 강처럼 쥐고 그 묶음의 COLL 공식(공식 앞 윗면 돌리기까지)을 쳐서 코너 블럭을 다 맞춘 뒤 남았을 엣지 블럭 자리의 꼴이에요. 엣지 블럭이 다 맞은 「엣지 맞음」 하나, H퍼뮤 하나, Z퍼뮤 둘, Ua퍼뮤 넷, Ub퍼뮤 넷이에요. 괄호 안은 어느 옆인지예요. Ua퍼뮤·Ub퍼뮤는 제자리에 남는 엣지 블럭이 있는 옆(「Ua퍼뮤(뒤)」면 뒤)이에요. Z퍼뮤는 앞 엣지 블럭과 맞바뀌는 짝이 오른쪽인지 왼쪽인지로 둘이에요(「Z퍼뮤(앞·오른쪽)」). 이름은 표를 보고 익히는 꼬리표이고, 알아보기는 다음 쪽의 기준 스티커로 해요.",
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
    quiz: {
      question: "묶음 하나의 엣지 꼴 가운데 Ua퍼뮤는 몇 가지인가요?",
      choices: ["하나", "둘", "넷"],
      answer: 2,
      why: "제자리에 남는 엣지 블럭이 앞·오른쪽·뒤·왼쪽 어디인지로 넷이에요. Ub퍼뮤도 넷, Z퍼뮤는 둘, H퍼뮤와 엣지 맞음은 하나씩이에요.",
    },
  },
  {
    kind: "quiz",
    body: `알아보는 법은 두 걸음이에요. ① COLL 강처럼 코너 블럭으로 묶음을 알아보고 그 모양대로 쥐어요. ② 기준 스티커를 정해 위 층 엣지 블럭 넷의 옆 스티커를 봐요. 기준 스티커는 앞면·오른쪽 면 윗줄 끝(앞면 왼쪽 끝 → 앞면 오른쪽 끝 → 오른쪽 면 앞쪽 끝 → 오른쪽 면 뒤쪽 끝 차례) 가운데 노랗지 않은 첫 스티커예요. 그 스티커와 같은 색인 엣지 블럭이 어느 옆에 있는지, 맞은편 색인 엣지 블럭이 어느 옆에 있는지를 보면 12가지가 모두 갈려요. 뒤·왼쪽 면은 화면 큐브 곁에서 그 면을 비춰 보이는 판으로 봐요. 손에 든 큐브에서는 쥔 방향을 바꾸지 말고 큐브를 살짝 기울여 봐요. 이 그림은 T 모양이라 앞면 왼쪽 끝이 노랗고, 기준 스티커는 앞면 오른쪽 끝이에요.`,
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
    quiz: {
      question: "기준 스티커와 맞은편 색인 엣지 블럭은 어느 옆에 있나요?",
      choices: ["앞", "오른쪽", "뒤", "왼쪽"],
      answer: ["f", "r", "b", "l"].indexOf(
        tranRule(zbllCase(T2_COMBO).held).opp,
      ),
      why: tranRule(zbllCase(T2_COMBO).held).say,
    },
  },
  {
    kind: "look",
    body: "공식은 세 가지 가운데 하나예요. ① 앞에서 배운 공식으로 이루어진 공식: 앞에서 배운 공식(2단계 노란 면·엣지 자리 공식, COLL 공식)이나 그 거꾸로·거울 하나, 또는 둘을 이어 친 것이에요(필요하면 사이에 윗면 돌리기 하나). 「거꾸로」는 공식을 끝 수부터 거슬러 올라가며 수마다 도는 방향을 반대로 친 것이고(R U R'의 거꾸로는 R U' R'), 「거울에 비춘」 것은 왼쪽과 오른쪽을 맞바꾼 것이에요(R은 L', U는 U'). ② 짝: 앞에서 익힌 경우의 공식을 거꾸로 치거나 거울에 비춰 친 것이에요. ③ 새 공식: 덩어리로 나눠 익혀요. 많은 공식이 처음 몇 수로 블럭을 옮겨 두고, 가운데 덩어리를 친 뒤, 처음 수의 거꾸로로 되돌리는 꼴이에요. 경우마다 시연이 덩어리를 하나씩 보여 줘요. 공식에 나오는 소문자 r·l은 그 쪽 두 층을 함께 돌리는 수예요(l은 r의 거울).",
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
  },
  ...zbllCaseSteps(T2_COMBO),
  {
    kind: "look",
    body: "배우는 차례는 T 모양 → U 모양 → 나비넥타이 모양 → H 모양 → 파이 모양 → 수네 모양 → 안티수네 모양이에요. 모양 안에서는 코너 블럭이 이미 서로 제자리인 묶음 → 대각선으로 놓인 코너 블럭 둘이 바뀐 묶음 → 이웃한 코너 블럭 둘이 바뀐 묶음 차례예요. 묶음 하나(12가지)를 며칠에 걸쳐 익힌 뒤 다음 묶음으로 가요. 강은 어느 것부터 골라도 돼요.",
    setup: { alg: zbllHeldSetup(T2_COMBO) },
    mask: MASK,
    sheet: "ll-zbll-all",
  },
];

// ── 「ZBLL 472 한 번에 알아보기」 ──

const END_WORD: Record<string, string> = {
  앞왼: "앞면 왼쪽 끝",
  앞오: "앞면 오른쪽 끝",
  오앞: "오른쪽 면 앞쪽 끝",
  오뒤: "오른쪽 면 뒤쪽 끝",
};
const OPP_FACE: Record<string, string> = {
  F: "B",
  B: "F",
  R: "L",
  L: "R",
};

/** BH 꼴로 본 가운데 스티커 하나: 앞면·오른쪽 면 윗줄의 노랗지 않은 끝 스티커 가운데 같은 색인 것과 맞은편 색인 것 */
export function bhRelation(
  held: ZbllCase["held"],
  side: "f" | "r",
): { same: string[]; opp: string[] } {
  const { edge, end } = topRowColors(held);
  const refs = FRONT_ENDS.filter((e) => end[e] !== "U");
  const c = edge[side];
  return {
    same: refs.filter((e) => end[e] === c),
    opp: refs.filter((e) => OPP_FACE[end[e]] === c),
  };
}

/** BH 꼴로 본 가운데 스티커 하나를 글로 */
function bhSay(held: ZbllCase["held"], side: "f" | "r"): string {
  const { same, opp } = bhRelation(held, side);
  const words = (xs: string[]) => xs.map((e) => END_WORD[e]).join("·");
  const parts = [
    same.length > 0 ? `${wa(words(same))} 같은 색` : "",
    opp.length > 0 ? `${wa(words(opp))} 맞은편 색` : "",
  ].filter((x) => x !== "");
  return parts.length > 0
    ? copula(parts.join("이고 "))
    : "보이는 끝 스티커와 같은 색도 맞은편 색도 아니에요";
}

/** BH 꼴 예: 첫 묶음 T 모양 2의 H퍼뮤 */
const BH_EXAMPLE = "zbll-t2-h";

function recogSteps(): LessonStep[] {
  const ex = zbllCase(BH_EXAMPLE);
  const r = bhRelation(ex.held, "r");
  const choices = [...FRONT_ENDS.slice(1).map((e) => END_WORD[e] as string)];
  choices.push("같은 색이 없어요");
  const answer =
    r.same.length === 1 ? FRONT_ENDS.slice(1).indexOf(r.same[0] as End) : 3;
  return [
    {
      kind: "look",
      body: "40묶음 472가지를 모두 익혔어요. 실제로 풀 때는 어느 묶음인지 모른 채 마지막 층을 만나요. 알아보기는 두 걸음이에요. ① 윗면과 옆면의 노란 스티커로 COLL 모양과 묶음을 알아보고, 코너 블럭이 그 묶음의 표 그림과 같은 모양이 될 때까지 윗면을 돌려 놓아요. COLL 강에서 코너 블럭을 알아보던 그대로예요. ② 기준 스티커로 엣지 꼴을 알아보고, 정한 윗면 돌리기와 공식을 쳐요. 표는 40묶음을 모두 모은 것이에요. 헷갈리면 표에서 묶음을 찾아보세요.",
      setup: { alg: zbllHeldSetup(BH_EXAMPLE) },
      mask: MASK,
      sheet: "ll-zbll-all",
    },
    {
      kind: "look",
      body: "기준 스티커로 알아보는 법(Tran 꼴)은 찾는 엣지 블럭이 뒤나 왼쪽에 있으면 큐브를 기울여 봐야 해요. 익숙해지면 BH 꼴로 더 빠르게 알아볼 수 있어요. BH는 이 방법을 만든 두 사람(Baum·Harris) 이름의 첫 글자예요. BH 꼴은 늘 앞면·오른쪽 면 윗줄만 봐요. 앞면 가운데 스티커(위-앞 엣지 블럭의 옆 스티커)와 오른쪽 면 가운데 스티커(위-오른쪽 엣지 블럭의 옆 스티커)가 같은 줄의 노랗지 않은 끝 스티커와 같은 색인지, 맞은편 색인지, 둘 다 아닌지를 봐요. 같은 색·맞은편 색·둘 다 아님만으로 12가지가 모두 갈리는 묶음은 40묶음 가운데 25묶음이고, 나머지 15묶음은 두 스티커가 어느 옆면의 색인지까지 따져야 해요. 이렇게 갈래를 묶음마다 따로 익혀야 해서, 이 강의는 기준 스티커로 가르치고 BH 꼴은 빠르게 하는 법으로만 소개해요.",
      setup: { alg: zbllHeldSetup(BH_EXAMPLE) },
      mask: MASK,
    },
    {
      kind: "quiz",
      body: `이 그림은 ${copula(ex.name)}. BH 꼴로 보면 앞면 가운데 스티커는 ${bhSay(ex.held, "f")}. 오른쪽 면 가운데 스티커도 같은 줄 끝 스티커와 견줘 보세요.`,
      setup: { alg: zbllHeldSetup(BH_EXAMPLE) },
      mask: MASK,
      quiz: {
        question:
          "오른쪽 면 가운데 스티커와 같은 색인 끝 스티커는 어느 것인가요?",
        choices,
        answer,
        why: `오른쪽 면 가운데 스티커는 ${bhSay(ex.held, "r")}. 두 가운데 스티커가 이렇게 놓이는 것은 ${g12(ex)} 가운데 ${ex.name}뿐이에요.`,
      },
    },
    {
      kind: "try",
      body: "40묶음 472가지 가운데 하나가 나와요. 윗면이 어느 쪽으로든 돌아가 있어요. ① 코너 블럭으로 묶음을 알아보고, 코너 블럭이 그 묶음의 표 그림과 같은 모양이 될 때까지 윗면을 돌려(U·U'·U2 가운데 하나) 놓아요. ② 기준 스티커나 BH 꼴로 엣지 꼴을 알아본 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.",
      cases: { set: "zbll", ids: cases.map((c) => c.id) },
      goal: GOAL,
      mask: MASK,
    },
  ];
}

/** 「T 모양 2 묶음 12가지」 */
const g12 = (c: ZbllCase): string =>
  `${groupOf(c.group).coll.name} 묶음 ${groupOf(c.group).caseIds.length}가지`;

/** 강 id(「zz-zbll-intro」·「zz-zbll-t2」)의 쪽. 사이트는 강을 열 때 이 모듈을 불러와 부른다(`lessons-zz-zbll.ts` `load`) */
export function zbllLessonSteps(lessonId: string): LessonStep[] {
  if (lessonId === ZBLL_INTRO_ID) return INTRO_STEPS;
  if (lessonId === ZBLL_RECOG_ID) return recogSteps();
  return groupSteps(lessonId.replace(/^zz-/, ""));
}
