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
import { copula, obj, ro, topic, wa } from "@/lib/josa";
import { collShape } from "./coll-picks";
import { SHAPE_FOCUS } from "./lessons-zz-coll";
import { PLACE_WORD, ZBLL_INTRO_ID } from "./lessons-zz-zbll";
import { type ZbllCase, type ZbllGroup, zbllCatalog } from "./ll-cases";
import { llGroupSetup } from "./ll-groups";
import { invertAlg } from "./notation";
import type { AlgChunk, LessonStep, SheetName } from "./types";
import type { AlgChunk as PickChunk } from "./zbll-chunks";
import { refName } from "./zbll-known";
import { ZBLL_PICKS, type ZbllPick } from "./zbll-picks";
import { tranRule } from "./zbll-recog";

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
 * 시연이 치는 공식: 공식 앞 윗면 돌리기 + 고른 공식의 덩어리 차례대로 + 공식 뒤 윗면 돌리기. 이어 치기는 두 공식이 맞닿는
 * 곳에서 같은 면 수를 합친 것이 고른 공식이라, 시연은 합치기 전 덩어리 그대로 친다(같은 일을 한다)
 */
export const zbllDemoAlg = (id: string): string => {
  const p = zbllPick(id);
  const moves = p.chunks.map((c) => c.moves).join(" ");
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

/** 덩어리 하나의 글(시연 덩어리 말풍선) */
function chunkSays(c: PickChunk): string {
  switch (c.kind) {
    case "known":
      return `앞에서 배운 ${copula(refName(c.ref as string))}.`;
    case "part": {
      const where = c.say.includes("앞부분")
        ? "앞부분"
        : c.say.includes("뒷부분")
          ? "뒷부분"
          : "가운데 부분";
      return `${refName(c.ref as string)}의 ${wa(where)} 같은 수예요.`;
    }
    case "setup":
      return "먼저 이 수로 블럭을 옮겨 둬요. 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.";
    case "undo":
      return "처음에 옮겨 둔 수를 거꾸로 쳐 되돌려요. 아래 두 층이 돌아와요.";
    case "repeat":
      return "같은 덩어리를 한 번 더 쳐요.";
    case "auf":
      return "윗면을 돌려요.";
    default:
      return "앞에서 배운 공식에 없는, 새로 외우는 수예요.";
  }
}

/** 시연 덩어리: 공식 앞 윗면 돌리기 → 고른 공식의 덩어리(가운데는 펼침) → 공식 뒤 윗면 돌리기 */
export function zbllChunks(id: string): AlgChunk[] {
  const p = zbllPick(id);
  const flat: PickChunk[] = p.chunks.flatMap((c) => c.inner ?? [c]);
  return [
    ...(p.pre ? [{ moves: p.pre, says: "공식 앞에 윗면을 돌려요." }] : []),
    ...flat.map((c) => ({ moves: c.moves, says: chunkSays(c) })),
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
  if (p.kind === "pair" && p.from && learnedBefore(p.from[0], id)) {
    const src = zbllCase(p.from[0]);
    return `앞에서 익힌 ${src.name}의 공식을 ${REL[p.from[1]]} 친 공식이에요. 새로 외울 것 없이 그 공식에서 만들어요.`;
  }
  const setup = p.chunks.find((c) => c.kind === "setup");
  const undo = p.chunks.find((c) => c.kind === "undo");
  if (setup && undo)
    return `${ro(setup.moves)} 블럭을 옮겨 두고 가운데 덩어리를 친 뒤 ${ro(undo.moves)} 되돌리는 공식이에요. 새로 외우는 공식이니 덩어리마다 나눠 익혀요.`;
  if (p.chunks.some((c) => c.kind === "repeat"))
    return `같은 덩어리 ${topic(p.chunks[0]?.moves ?? "")} 되풀이하는 공식이에요.`;
  return "새로 외우는 공식이에요. 앞에서 배운 공식 조각으로 나눠 익혀요.";
}

// ── 쪽 ──

/** 경우 하나의 두 쪽: 시연(알아보는 글 → 공식 근거 → 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function zbllCaseSteps(id: string): LessonStep[] {
  const c = zbllCase(id);
  const p = zbllPick(id);
  const g = groupOf(c.group);
  const focus = SHAPE_FOCUS[g.coll.lesson];
  const turn = p.pre ? ` 공식 앞에 ${ro(p.pre)} 윗면을 돌려요.` : "";
  const end = p.post ? ` 공식 끝의 ${topic(p.post)} 윗면을 맞추는 수예요.` : "";
  const tryEnd = p.post ? ` 공식 끝에 ${ro(p.post)} 윗면을 맞춰요.` : "";
  const start = `섞인 큐브에서는 윗면이 아무 쪽으로나 돌아가 있어요. U'로 윗면을 되돌려 ${c.name}의 표 그림과 같게 놓아 보세요(표 그림에서 윗면만 한 번 돌려 두었어요).`;
  const merged = MERGED[p.pre];
  const join = !p.pre
    ? "그다음 공식을 쳐 보세요."
    : merged
      ? `그다음 ${ro(p.pre)} 한 번 더 돌리고 공식을 쳐요. 두 돌리기는 합쳐 ${merged} 한 번으로 돌려도 돼요.`
      : `그다음 ${ro(p.pre)} 한 번 더 돌리고 공식을 쳐요. U'와 U는 서로 지워지니 윗면을 돌리지 않고 바로 공식을 시작해도 돼요.`;
  return [
    {
      kind: "demo",
      body: `${c.name}: ${tranRule(c.held).say}${turn} ${zbllPlan(id)}${end}`,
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
    body: `COLL 강 「${g.coll.name}」처럼 쥐면 앞면·오른쪽 면 윗줄 끝 가운데 노랗지 않은 첫 스티커가 ${copula(end)}. 이 기준 스티커 ${obj(end)} 봐요. 위 층 엣지 블럭 넷 가운데 옆 스티커가 기준과 같은 색인 것, 맞은편 색인 것이 어느 옆(앞·오른쪽·뒤·왼쪽)에 있는지로 ${n}가지가 갈려요. 아래 큐브를 보고 골라 보세요.`,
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
      body: `${lead} 모두 COLL 강 「${g.coll.name}」처럼 쥐어요. ${collShape(g.coll.lesson).hold} 이름은 COLL 「${g.coll.name}」 공식을 쳐서 코너 블럭을 다 맞춘 뒤 남았을 엣지 꼴이에요. COLL 공식과 엣지 자리 공식 두 번 칠 것을 표의 공식 하나로 끝내요.`,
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
    ...g.caseIds.flatMap(zbllCaseSteps),
    {
      kind: "try",
      body: `${g.coll.name} 묶음 ${n}가지 가운데 하나가 나와요. 모양대로 쥐고 기준 스티커로 어느 것인지 알아본 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.`,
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

/** 강 id(「zz-zbll-intro」·「zz-zbll-t2」)의 쪽. 사이트는 강을 열 때 이 모듈을 불러와 부른다(`lessons-zz-zbll.ts` `load`) */
export function zbllLessonSteps(lessonId: string): LessonStep[] {
  if (lessonId === ZBLL_INTRO_ID) return INTRO_STEPS;
  return groupSteps(lessonId.replace(/^zz-/, ""));
}
