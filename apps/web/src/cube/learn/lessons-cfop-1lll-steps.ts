// CFOP(1LLL) 해법의 「1LLL」 단계 강의 쪽(docs/59 4절, docs/47 16-73, 고정 규칙 1절 「모든 경우」). 강 목록(제목·요약·소제목)은
// `lessons-cfop-1lll.ts`에 있고, 쪽은 1LLL 공식(`ll1-algs.json`)·고른 공식 묶음(`ll1-picks/<묶음>.json`)이 커서 이 모듈에 따로
// 두어 강을 열 때만 불러온다(`loadLl1LessonSteps`).
//
// OLL 강 하나의 쪽(72가지를 한 강에 늘어놓지 않고 배우는 차례대로 나눈다):
// 1. 첫머리: 쥐는 법, 갈래 셈, 미리 읽기로 모두 풀 수 있다는 것, OLL 열람 표 `ll-1lll-o<n>`, 「PLL 없음」 문제.
// 2. 알아보기 ①: 기준 스티커와 코너 꼴 여섯(코너 블럭 스티커 둘) 표와 문제.
// 3. 알아보기 ②: 코너 꼴마다 열두 줄(같은 색·맞은편 색 엣지 블럭의 옆, 그 쪽의 공식 앞 윗면 돌리기) 표와 문제(여섯 쪽).
// 4. 이어 치기: 앞에서 배운 공식 둘로 이루어진 경우를 표로 묶어 근거와 함께 보이고, 하나를 시연, 섞어 해 보기.
// 5. 외우는 공식과 그 짝: 경우마다 시연(알아보는 글 → 공식 근거 → 덩어리)과 해 보기. 짝은 앞에서 익힌 공식의 덩어리를
//    거꾸로·거울로 바꿔 보인다.
// 6. OLL 섞기 해 보기. 강 끝은 그 OLL 연습과 다 익혔는지 확인(`drillGroup`).
//
// 시험 `cfop-1lll-lessons.test.ts`가 엔진으로 본다: 시연·해 보기가 모두 맞추는지, 시연 그림 = 표 그림, 강을 합치면 3,422가 한
// 번씩, 알아보는 쪽 답, 짝이라고 부른 공식이 앞에서 익힌 공식의 거꾸로·거울인지.
import { applyMoves, parseMoves, solvedCube } from "@game/cube-engine";
import { copula, obj, ro, topic } from "@/lib/josa";
import {
  LL1_IDS,
  LL1_OLLS,
  type Ll1OllInfo,
  type Ll1Turn,
  ll1Alg,
  ll1Name,
  ll1OllInfo,
  ll1Parse,
  ll1Role,
  loadLl1Algs,
} from "./algs-1lll";
import {
  chunkSays,
  demoStart,
  endTurnSays,
  teachChunks,
  turnedSays,
} from "./chunk-words";
import { LL_HOLDS } from "./full-ll-picks";
import { goalMet } from "./judge";
import {
  LL1_INTRO_ID,
  LL1_RECOG_ID,
  ll1BundleTitle,
  ll1Counts,
} from "./lessons-cfop-1lll";
import { gripFocus } from "./lessons-cfop-oll";
import { mirrorAlg } from "./ll-cases";
import { llGroupSetup } from "./ll-groups";
import { ll1Pick, ll1PickChunks, ll1Preview, loadLl1Picks } from "./ll1-picks";
import {
  formText,
  type Ll1OllLook,
  type Ll1Unit,
  ll1OllLook,
  mainUnit,
  SIDE_WORD,
  STICKER_NAME,
  unitText,
} from "./ll1-recog";
import { invertAlg } from "./notation";
import type { AlgChunk, LessonStep, SheetName } from "./types";
import { chunkAlg } from "./zbll-chunks";
import { htm, refAlg, refName } from "./zbll-known";
import { END_STICKER_WORDS } from "./zz-words";

const MASK = "pll" as const;
const GOAL = "ll" as const;
const TURNS: Ll1Turn[] = ["", "U", "U2", "U'"];

const bundleOf = (id: string) => ll1OllInfo(ll1Parse(id).oll).bundle;
const pickOf = (id: string) => ll1Pick(bundleOf(id), id);
const ollNum = (oll: string) => oll.replace("oll-", "");
/** 글 속 묶음 이름(홀로 선 「L」은 수 표기로 읽혀 키캡으로 그려져 「L 모양」으로) */
const bundleWord = (bundle: string) => {
  const t = ll1BundleTitle(bundle);
  return t === "L" ? "L 모양" : t;
};

// ── 그림·시연·해 보기 공식 ──

/** 표 그림과 같은 모양(흰 면 아래, OLL 강 쥔 모양)을 만드는 공식. 대칭인 OLL의 다른 쪽은 그 윗면 돌리기를 더한다 */
export const ll1HeldSetup = (id: string, view: Ll1Turn = ""): string => {
  const { pre, alg } = ll1Alg(id);
  return `z2 ${invertAlg(`${pre} ${alg}`.trim())} ${view}`.trim();
};

/** 해 보기는 쥔 모양에서 윗면을 U로 한 번 돌려 둔다 */
export const ll1TrySetup = (id: string): string => `${ll1HeldSetup(id)} U`;

/** 해 보기의 U'와 공식 앞 윗면 돌리기를 합친 것 */
const MERGED: Record<Ll1Turn, Ll1Turn> = {
  "": "U'",
  U: "",
  "U'": "U2",
  U2: "U",
};
export const ll1TryAlg = (id: string): string => {
  const { pre, alg } = ll1Alg(id);
  return `${MERGED[pre]} ${alg}`.trim();
};

/** 시작 공식 + 공식 다음 다 맞추는 끝 윗면 돌리기(없으면 빈 글) */
function endTurn(setup: string, alg: string): Ll1Turn {
  for (const t of TURNS) {
    const s = applyMoves(
      3,
      solvedCube(3),
      parseMoves(3, `${setup} ${alg} ${t}`.trim()),
    );
    if (goalMet(3, s, "solved")) return t;
  }
  throw new Error(`윗면 돌리기로 끝나지 않음: ${setup} / ${alg}`);
}

// ── 공식 근거와 덩어리 ──

const REL = {
  inverse: "거꾸로",
  mirror: "거울에 비춰",
  "inverse-mirror": "거울에 비춰 거꾸로",
} as const;

/** 근거 이름들. `moves`면 아직 안 봤을 수 있는 COLL·ZBLL 공식에 수를 함께 적는다(이어 치기 표, 독자 검토) */
const refWords = (refs: string, moves = false): string[] =>
  refs.split(" + ").map((r) => {
    if (["U", "U'", "U2"].includes(r)) return `윗면 돌리기 ${r}`;
    const far = /^(coll|zbll)-/.test(r);
    return moves && far ? `${refName(r)}: ${refAlg(r)}` : refName(r);
  });

const bodies = new Map<string, readonly AlgChunk[]>();
/** 시연 덩어리의 몸통(공식 앞 윗면 돌리기 빼고). 쪽의 공식·덩어리와 짝 공식이 되풀이해 물어 경우마다 한 번만 만든다 */
function bodyChunks(id: string): readonly AlgChunk[] {
  let body = bodies.get(id);
  if (!body) {
    body = makeBodyChunks(id);
    bodies.set(id, body);
  }
  return body;
}

function makeBodyChunks(id: string): AlgChunk[] {
  const r = ll1Role(id);
  if (r.role === "combo")
    return ll1PickChunks(pickOf(id)).map((c, i, all) => ({
      moves: c.moves,
      // 같은 공식을 두 번 이어 치면 둘째는 「한 번 더」로(같은 말풍선이 잇따르지 않게, docs/47 16-81)
      says:
        c.kind === "auf"
          ? "윗면을 돌려요."
          : all[i - 1]?.moves === c.moves && all[i - 1]?.say === c.say
            ? "같은 공식을 한 번 더 쳐요."
            : c.say,
    }));
  if (r.role === "new") {
    const { pre, alg } = ll1Alg(id);
    return teachChunks(
      chunkAlg(alg, "ll1"),
      demoStart(`${pre} ${alg}`.trim(), pre),
    );
  }
  const turn = (m: string) =>
    r.rel === "inverse"
      ? invertAlg(m)
      : r.rel === "mirror"
        ? mirrorAlg(m)
        : invertAlg(mirrorAlg(m));
  const name = ll1Name(r.src);
  const srcChunks = bodyChunks(r.src);
  const says = turnedSays(`「${name}」`, srcChunks, REL[r.rel]);
  const made = srcChunks.map((c, i) => ({
    moves: turn(c.moves),
    says: says[i] as string,
  }));
  return r.rel === "mirror" ? made : made.reverse();
}

/** 시연 덩어리: 공식 앞 윗면 돌리기 → 몸통 덩어리 */
export function ll1Chunks(id: string): AlgChunk[] {
  const { pre } = ll1Alg(id);
  return [
    ...(pre ? [{ moves: pre, says: "공식 앞에 윗면을 돌려요." }] : []),
    ...bodyChunks(id),
  ];
}

/** 시연이 치는 공식: 덩어리 차례대로(이어 치기는 맞닿는 곳을 합치기 전 꼴이라 같은 일을 한다) */
export const ll1DemoAlg = (id: string): string =>
  ll1Chunks(id)
    .map((c) => c.moves)
    .join(" ");

/** 공식이 어떻게 이루어졌는지 한두 문장 */
export function ll1Plan(id: string): string {
  const r = ll1Role(id);
  const { alg } = ll1Alg(id);
  if (r.role === "combo") {
    const p = pickOf(id);
    const joined = ll1PickChunks(p)
      .map((c) => c.moves)
      .join(" ");
    const merge =
      joined === alg
        ? ""
        : ` 두 공식이 맞닿는 곳에서 같은 면 수를 합치면 이렇게 돼요: ${alg}.`;
    return `앞에서 배운 공식으로 이루어져요: ${refWords(p.refs as string).join(" → ")}.${merge}`;
  }
  if (r.role === "pair") {
    const order =
      r.rel === "mirror"
        ? "덩어리 차례는 그대로예요."
        : "거꾸로 치니 덩어리 차례도 뒤집혀요.";
    const srcOll = ll1Parse(r.src).oll;
    // 다른 OLL 강의 공식이면 그 강 이름과 원 공식을 함께 적는다(강은 아무 데서나 시작한다, 독자 검토)
    const where =
      srcOll === ll1Parse(id).oll
        ? "앞에서 익힌"
        : `「1LLL: OLL ${ollNum(srcOll)}」 강에서 익히는`;
    return `${where} 「${ll1Name(r.src)}」 공식을 ${REL[r.rel]} 친 공식이에요(원 공식 ${ll1Alg(r.src).alg}). 그 공식의 덩어리를 하나씩 바꿔요. ${order}`;
  }
  const slice = /\b(R2 r2|r2 R2|L2 l2|l2 L2)\b/.test(alg)
    ? " R2와 r2(L2와 l2)를 이어 치면 가운데 층만 반 바퀴 돌아요."
    : "";
  const chunks = chunkAlg(alg, "ll1");
  const setup = chunks.find((c) => c.kind === "setup");
  const undo = chunks.find((c) => c.kind === "undo");
  if (setup && undo)
    return `${ro(setup.moves)} 블럭을 옮겨 두고 가운데 덩어리를 친 뒤 ${ro(undo.moves)} 되돌리는 공식이에요. 새로 외우는 공식이니 덩어리마다 나눠 익혀요.${slice}`;
  if (chunks.some((c) => c.kind === "repeat"))
    return `같은 덩어리 ${topic(chunks[0]?.moves ?? "")} 되풀이하는 공식이에요.${slice}`;
  // 덩어리가 모두 앞에서 배운 공식(의 일부)이면 그렇게 부른다(독자 검토: 「새로 외우는」과 어긋났다)
  if (
    chunks.every(
      (c) => chunkSays(c) !== null || ["U", "U'", "U2"].includes(c.moves),
    )
  )
    return `앞에서 배운 공식(의 일부)을 이어 친 공식이에요. 덩어리마다 어느 공식인지 봐요.${slice}`;
  return `새로 외우는 공식이에요. 덩어리로 나눠 익혀요.${slice}`;
}

// ── 알아보기 ──

const lookOf = (id: string): Ll1OllLook => ll1OllLook(ll1Parse(id).oll);

// 강마다 처음 쓰는 쪽에서 푸는 낱말(검색으로 강 주소에 바로 온 사람은 「1LLL 소개」를 보지 않았다, docs/47 16-81).
// 소개·OLL 강·알아보기 강이 같은 문장을 쓴다

/** 경우 이름 「OLL 33 + U2 + Jb퍼뮤」를 미리 읽기 차례로 읽은 문장 */
export function nameAsSteps(id: string): string {
  const [oll, turn, pll] = ll1Name(id).split(" + ") as [string, string, string];
  return `${topic(`「${ll1Name(id)}」`)} ${oll} 공식을 치고, 윗면을 ${ro(turn)} 돌린 뒤, ${pll} 공식을 치면 끝나는 경우예요.`;
}

/** 1LLL과 미리 읽기(`example`은 이름 가운데 윗면 돌리기가 있는 경우) */
const ll1Words = (example: string) =>
  `1LLL은 마지막 층을 공식 한 번으로 끝내요. 경우 이름은 미리 읽기 차례예요. 미리 읽기는 OLL 공식을 치기 전에 그 뒤에 남을 PLL을 알아보는 것이에요. ${nameAsSteps(example)}`;

/**
 * 이름 가운데 돌리기와 공식 하나로 칠 때의 돌리기가 다른 까닭(독자 검토: 표 줄의 「U'로 윗면을 돌리고」가 이름의 U2와 어긋나
 * 보였다)
 */
const TWO_TURNS =
  "이름 가운데 돌리기는 미리 읽기로 풀 때 PLL 공식 앞에 쳐요. 공식 하나로 칠 때는 그 공식이 시작하는 쥔 방향이 OLL 공식과 다를 수 있어, 공식 앞에 칠 윗면 돌리기를 표의 줄마다 따로 적었어요.";

/** 기준 스티커와 맞은편 색. `where`는 기준 스티커 자리를 말하는 앞말(「이 그림에서는」·「OLL 33처럼 쥐면」) */
const refStickerWords = (ref: number, where: string) =>
  `「기준 스티커」는 위 층 코너 블럭의 노랗지 않은 스티커 가운데 OLL 모양마다 정해 둔 자리이고, ${where} ${copula(STICKER_NAME[ref] as string)}. 색은 블럭을 알아보는 표시예요. 기준과 같은 색이면 기준 스티커와 같은 옆면이, 맞은편 색이면 그 맞은편 옆면이 제자리인 블럭이에요. 맞은편 색은 맞춘 큐브에서 그 면과 마주 보는 면의 색이에요.`;

/** 윗면을 보는 노랗지 않은 스티커를 부르는 법(1LLL 소개 강에만 있었다, 독자 검토) */
const UP_STICKER_WORDS =
  "노랗지 않은 스티커가 윗면을 보면 「윗면 앞-왼쪽 스티커」처럼 윗면 자리로 불러요.";

/** 코너 꼴 */
const CORNER_FORM_WORDS =
  "코너 꼴은 위 층 코너 블럭 넷이 서로 어떻게 놓였는지로 가른 여섯 꼴이에요. 코너 블럭이 서로 제자리, 대각선 코너 블럭 둘이 바뀜, 앞·오른쪽·뒤·왼쪽 코너 블럭 둘이 바뀜이고, 코너 블럭 스티커 둘로 가려요.";

/** ZBLL(이어 치기에 ZBLL 공식이 들 때) */
const ZBLL_WORDS =
  "COLL·ZBLL은 ZZ(ZBLL) 해법에서 배우는 마지막 층 공식이에요. COLL은 엣지 블럭이 다 위를 볼 때 코너 블럭 넷의 방향과 자리를 한 번에 맞추고, ZBLL은 엣지 블럭이 다 위를 볼 때 마지막 층을 공식 하나로 끝내는 모음이에요.";

/**
 * 표 줄의 경우 이름. 대칭인 OLL의 다른 줄은 표 그림에서 윗면을 얼마나 돌려 둔 모습인지 붙인다(「쥔」이라 하면 큐브를 통째로
 * 돌리는 것으로 읽혔다, 둘째 독자 검토)
 */
export const unitName = (u: Ll1Unit): string =>
  u.view ? `${ll1Name(u.id)}, 윗면 ${u.view}만큼 돌려 둔 모습` : ll1Name(u.id);

const stickers = (xs: number[]) =>
  xs.length === 0 ? "—" : xs.map((s) => STICKER_NAME[s]).join(", ");

// ── 경우 하나 ──

/** 경우 하나의 두 쪽: 시연(알아보는 글 → 공식 근거 → 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function ll1CaseSteps(id: string, first: boolean): LessonStep[] {
  const { oll } = ll1Parse(id);
  const { pre } = ll1Alg(id);
  const look = lookOf(id);
  const name = ll1Name(id);
  const focus = gripFocus(LL_HOLDS[oll]?.grip ?? "");
  const turn = pre ? ` 공식 앞에 ${ro(pre)} 윗면을 돌려요.` : "";
  // 대칭인 OLL은 두 쪽 모두 표 그림과 같은 모양이다
  const both =
    look.views > 1
      ? " 이 OLL은 윗면을 더 돌려도 같은 모양이에요. 섞인 큐브에서 다른 모습으로 멈추면 알아보는 표의 그 줄 돌리기를 따라요."
      : "";
  const start = first
    ? `섞인 큐브에서는 윗면이 돌아가 있어요. 큐브를 통째로 돌리지 말고, 노란 스티커가 표 그림과 같은 모양이 될 때까지 윗면을 돌려요.${both} 여기서는 표 그림에서 윗면을 한 번 돌려 두었으니 U'로 되돌려 ${name}의 표 그림과 같게 놓아요.`
    : `U'로 윗면을 되돌려 ${name}의 표 그림과 같게 놓아요.`;
  const merged = MERGED[pre];
  const join = !pre
    ? "그다음 공식을 쳐 보세요."
    : merged
      ? `그다음 ${ro(pre)} 한 번 더 돌리고 공식을 쳐요. 두 돌리기는 합쳐 ${merged} 한 번으로 돌려도 돼요.`
      : `그다음 ${ro(pre)} 한 번 더 돌리고 공식을 쳐요. U'와 U는 서로 지워지니 윗면을 돌리지 않고 바로 공식을 시작해도 돼요.`;
  return [
    {
      kind: "demo",
      body: `${name}: ${unitText(look, mainUnit(look, id))}${turn} ${ll1Plan(id)}`,
      setup: { alg: ll1HeldSetup(id) },
      alg: ll1DemoAlg(id),
      mask: MASK,
      chunks: ll1Chunks(id),
      ...(focus.length > 0 ? { focus } : {}),
    },
    {
      kind: "try",
      body: `${start} ${join}${first ? " 끝에 위 층이 옆 센터와 어긋나 있으면 윗면을 돌려 맞춰요." : ""}`,
      setup: { alg: ll1TrySetup(id) },
      alg: ll1TryAlg(id),
      goal: GOAL,
      mask: MASK,
    },
  ];
}

// ── OLL 강 ──

/** 보기 넷: 답과 헷갈리기 쉬운 것(같은 코너 꼴에서 같은 색이나 맞은편 색 엣지 블럭 자리가 같은 것) 셋 */
export function edgeChoices(units: Ll1Unit[], quiz: Ll1Unit): Ll1Unit[] {
  const others = units.filter((u) => u !== quiz && u.id !== quiz.id);
  const near = [
    ...others.filter((u) => u.same === quiz.same),
    ...others.filter((u) => u.opp === quiz.opp && u.same !== quiz.same),
  ];
  const picked = new Set<Ll1Unit>([quiz]);
  for (const u of near) {
    if (picked.size >= 4) break;
    if (![...picked].some((p) => p.id === u.id)) picked.add(u);
  }
  return units.filter((u) => picked.has(u));
}

/** 알아보기 ② 한 쪽: 코너 꼴 하나의 열두 줄과 문제 */
function edgeStep(look: Ll1OllLook, form: number, seed: number): LessonStep {
  const f = look.forms[form] as Ll1OllLook["forms"][number];
  const units = look.units.filter((u) => u.form === form);
  // 문제: 쪽마다·강마다 다른 줄부터 보아 보기 넷이 서는 첫 줄(늘 같은 자리면 보지 않고 맞힌다, 독자 검토)
  const from = (seed + form * 5) % units.length;
  const order = [...units.slice(from), ...units.slice(0, from)];
  const quiz =
    order.find((u) => edgeChoices(units, u).length === 4) ??
    (order[0] as Ll1Unit);
  const choices = edgeChoices(units, quiz);
  // 첫 표 쪽만 표 보는 법을 풀고, 문단마다 한 가지만 둔다(갈리는 법 / 표 / 미리 읽기 때 할 일 / 대칭인 OLL만 돌려 둔
  // 모습). 다음 꼴 쪽은 꼴 이름과 조건만 둔다(HQ 스크린샷: 한 문단 열 줄 가까이에 여러 이야기가 섞였다, docs/47 16-74)
  const lead =
    form === 0
      ? [
          "② 코너 꼴마다 열두 가지는 기준과 같은 색인 엣지 블럭과 맞은편 색인 엣지 블럭의 자리로 갈려요. 같은 색인 블럭은 기준 스티커와 같은 옆면이 제자리예요. 뒤집힌 엣지 블럭은 윗면을 보는 스티커로 봐요.",
          `아래 표는 코너 꼴 「${f.name}」의 열두 가지예요. 마지막 열은 공식 하나로 칠 때 공식 앞에 칠 윗면 돌리기예요.`,
          "미리 읽기로 풀 때는 이름 가운데의 돌리기를 PLL 공식 앞에 쳐요. 마지막 열과 다른 돌리기예요.",
          ...(look.views > 1
            ? [
                `같은 경우가 윗면을 돌려 둔 모습으로 많게는 ${look.views === 2 ? "두" : "네"} 줄에 나와요. 그런 줄을 미리 읽기로 풀 때는 먼저 이름 뒤에 적힌 만큼 윗면을 거꾸로 돌려 표 그림대로 놓아요.`,
              ]
            : []),
        ].join("\n")
      : `코너 꼴 「${f.name}」의 열두 가지예요. ${formText(f)}`;
  return {
    kind: "quiz",
    body: lead,
    table: {
      head: [
        "경우",
        "같은 색 엣지 블럭",
        "맞은편 색 엣지 블럭",
        "공식 하나로 칠 때 공식 앞",
      ],
      rows: units.map((u) => [
        unitName(u),
        SIDE_WORD[u.same],
        SIDE_WORD[u.opp],
        u.pre || "없음",
      ]),
    },
    setup: { alg: ll1HeldSetup(quiz.id, quiz.view) },
    mask: MASK,
    quiz: {
      question: "모양대로 쥐었어요. 어느 것일까요?",
      choices: choices.map(unitName),
      answer: choices.indexOf(quiz),
      why: `기준과 같은 색인 엣지 블럭은 ${SIDE_WORD[quiz.same]}, 맞은편 색인 엣지 블럭은 ${SIDE_WORD[quiz.opp]}에 있어요. 그래서 ${copula(unitName(quiz))}.`,
    },
  };
}

/** 알아보기 ①: 기준 스티커와 코너 꼴 여섯 */
function cornerStep(
  look: Ll1OllLook,
  num: string,
  symmetric: string,
): LessonStep {
  // 문제: 이웃한 코너 블럭이 바뀐 꼴 가운데 하나(OLL마다 돌려 가며)
  const form = 2 + (Number(num) % 4);
  // 대칭인 OLL은 그림 쪽 줄이 없는 꼴이 있어 다른 쪽 줄도 쓴다
  const inForm = look.units.filter((u) => u.form === form);
  const quiz = (inForm.find((u) => u.view === "") ?? inForm[0]) as Ll1Unit;
  return {
    kind: "quiz",
    body: `경우는 두 걸음으로 알아봐요. OLL ${num} 모양대로 쥐면 기준 스티커는 ${copula(STICKER_NAME[look.ref] as string)}. ${UP_STICKER_WORDS}\n① 코너 꼴부터 가려요. 아래 표의 코너 블럭 스티커 둘이 기준과 같은 색인지, 맞은편 색인지로 여섯 꼴이 갈려요. 「—」는 그 색으로 볼 스티커가 없다는 뜻이고, 한 자리에 둘이 적혀 있으면 둘 다 그 색이에요.${symmetric ? `\n${symmetric.trim()}` : ""}`,
    table: {
      head: ["코너 꼴", "기준과 같은 색", "기준과 맞은편 색"],
      rows: look.forms.map((f) => [f.name, stickers(f.same), stickers(f.opp)]),
    },
    setup: { alg: ll1HeldSetup(quiz.id, quiz.view) },
    mask: MASK,
    quiz: {
      question: "코너 꼴은 어느 것일까요?",
      choices: look.forms.map((f) => f.name),
      answer: form,
      why: `${formText(look.forms[form] as Ll1OllLook["forms"][number])} 그래서 코너 꼴은 ${copula(look.forms[form]?.name ?? "")}.`,
    },
  };
}

const LL1_ORDER = LL1_OLLS.map((o) => o.oll);

/** OLL 강 하나의 쪽 */
function ollSteps(o: Ll1OllInfo): LessonStep[] {
  const i = LL1_ORDER.indexOf(o.oll);
  const n = o.caseIds.length;
  const look = ll1OllLook(o.oll);
  const counts = ll1Counts(o);
  const hold = LL_HOLDS[o.oll]?.grip ?? "";
  // 앞 강을 마쳤다고 하지 않는다(강은 아무 데서나 시작하고 검색으로 바로 오기도 한다, docs/47 16-81 독자 검토)
  const lead = `${bundleWord(o.bundle)} 묶음의 OLL ${o.num} 모양 ${n}가지를 익혀요.`;
  const symmetric =
    look.views === 1
      ? ""
      : ` ${topic(`OLL ${o.num}`)} 윗면을 ${look.views === 2 ? "U2만큼" : "U만큼"} 돌려도 같은 모양이라, 노란 스티커가 표 그림과 같아지는 윗면 모습이 ${look.views === 2 ? "둘이에요" : "넷이에요"}. 어느 모습으로 놓였든 다음 쪽 표에서 맞는 줄을 찾아 그 줄의 공식 앞 윗면 돌리기를 따르면 돼요.`;
  // 공식 쌍은 「짝」이라 부르지 않는다(덩어리 말의 F2L 짝과 겹친다, 독자 검토)
  const parts = [
    `${counts.combo}가지는 전체 OLL·PLL처럼 다른 강에서 배운 공식을 이어 친 공식`,
    counts.fresh > 0 ? `${counts.fresh}가지는 새로 외우는 공식` : "",
    counts.pair > 0
      ? `${counts.pair}가지는 1LLL 새 공식을 거꾸로 치거나 거울에 비춰 친 공식`
      : "",
  ].filter((x) => x !== "");
  // 거꾸로·거울 공식의 원 공식이 다른 OLL 강에 있으면 그 강을 먼저 보라고 알린다(강은 아무 데서나 시작한다, 둘째 독자 검토)
  const elsewhere = [
    ...new Set(
      o.caseIds.flatMap((id) => {
        const r = ll1Role(id);
        if (r.role !== "pair") return [];
        const src = ll1Parse(r.src).oll;
        return src === o.oll ? [] : [ollNum(src)];
      }),
    ),
  ];
  const before =
    elsewhere.length > 0
      ? ` 거꾸로·거울로 친 공식 가운데 일부는 「1LLL: OLL ${elsewhere.join("·")}」 강에서 익히는 새 공식에서 나와 그 강을 먼저 보면 좋아요.`
      : "";
  // 「PLL 없음」 문제(대칭인 OLL 56·57은 그림 쪽으로 쥐면 「PLL 없음」인 경우가 없어 몇 가지인지 묻는다)
  const skip = o.caseIds.find((id) => id.endsWith("-skip"));
  const others = o.caseIds.filter((id) => id !== skip).slice(0, 2);
  const at = i % 3;
  const firstQuiz: NonNullable<LessonStep["quiz"]> = skip
    ? (() => {
        const ids = [...others.slice(0, at), skip, ...others.slice(at)];
        return {
          question: `OLL ${o.num} 공식만 치면 마지막 층이 다 맞는 경우는 어느 것일까요?`,
          choices: ids.map(ll1Name),
          answer: at,
          why: `「PLL 없음」은 OLL 공식을 친 뒤 남는 PLL이 없는 경우예요. 그래서 ${copula(ll1Name(skip))}.`,
        };
      })()
    : {
        question: `OLL ${o.num} 모양은 몇 가지인가요?`,
        choices: ["36", String(n), "72"],
        answer: 1,
        why: `윗면을 돌려도 같은 모양이라 72가지보다 적은 ${n}가지예요.`,
      };
  const combos = o.caseIds.filter((id) => ll1Role(id).role === "combo");
  const demoCombo =
    combos.find((id) => (pickOf(id).refs as string).includes(" + ")) ??
    (combos[0] as string);
  const taught = o.caseIds.filter((id) => ll1Role(id).role !== "combo");
  // 이름 읽는 법을 보일 경우: 이름 가운데 윗면 돌리기가 있는 첫 경우
  const example = o.caseIds.find(
    (id) => ll1Name(id).split(" + ").length === 3,
  ) as string;
  return [
    {
      kind: "quiz",
      // 문단마다 한 가지(쥐는 법 / 1LLL과 미리 읽기 / 갈래 셈 / 표 짜임 / 표 줄을 읽는 기준 스티커, 독자 검토)
      body: `${lead} 모두 OLL 강 「OLL ${o.num}」처럼 쥐어요. ${hold}\n${ll1Words(example)} 이름대로 미리 읽기로 치면 1LLL 공식을 몰라도 모두 풀려요.\n${n}가지 가운데 ${copula(parts.join(", "))}.${before} 이어 친 공식부터 공식 하나로 바꿔 가요.\n표는 ${n}가지를 코너 꼴 여섯 묶음으로 나눠 접어 두었어요. ${CORNER_FORM_WORDS} ${TWO_TURNS}\n줄마다 적힌 알아보는 글은 기준 스티커와 같은 색·맞은편 색으로 읽어요. ${refStickerWords(look.ref, `OLL ${o.num} 모양대로 쥐면`)} 알아보는 법은 다음 쪽부터 익혀요.`,
      setup: { alg: ll1HeldSetup(skip ?? (o.caseIds[0] as string)) },
      mask: MASK,
      sheet: `ll-1lll-o${o.num}` as SheetName,
      quiz: firstQuiz,
    },
    cornerStep(look, o.num, symmetric),
    ...look.forms.map((_, k) => edgeStep(look, k, i)),
    {
      kind: "look",
      body: `${counts.combo}가지는 앞에서 배운 공식 하나나 둘을 이어 친 공식이에요. 전체 OLL·PLL, 2단계 공식, COLL·ZBLL 공식이나 그 거꾸로·거울이고, 둘 사이에 윗면 돌리기 하나가 들어갈 때도 있어요. 새로 외울 것은 어느 공식을 잇는지뿐이니 이것부터 바꿔 가요.\n${ZBLL_WORDS}\n표는 경우마다 공식 앞 윗면 돌리기와 이을 공식이에요. 아직 안 봤을 수 있는 COLL·ZBLL 공식은 돌리는 차례를 함께 적었어요.`,
      table: {
        head: ["경우", "공식 앞", "이어 칠 공식"],
        rows: combos.map((id) => [
          ll1Name(id),
          ll1Alg(id).pre || "없음",
          refWords(pickOf(id).refs as string, true).join(" → "),
        ]),
      },
      setup: { alg: ll1HeldSetup(demoCombo) },
      mask: MASK,
    },
    ll1CaseSteps(demoCombo, true)[0] as LessonStep,
    {
      kind: "try",
      body: `이어 치는 ${counts.combo}가지 가운데 하나가 나와요. 노란 스티커가 표 그림과 같은 모양이 될 때까지 윗면을 돌려(U·U'·U2 가운데 하나) 놓고, 코너 꼴과 엣지 블럭 둘의 자리로 알아본 뒤 공식 앞 윗면 돌리기와 이을 공식을 쳐요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.`,
      cases: { set: "1lll", ids: combos },
      goal: GOAL,
      mask: MASK,
    },
    ...taught.flatMap((id, k) => ll1CaseSteps(id, k === 0)),
    {
      kind: "try",
      body: `OLL ${o.num}의 ${n}가지 가운데 하나가 나와요. 노란 스티커가 표 그림과 같은 모양이 될 때까지 윗면을 돌려 놓고, 코너 꼴과 엣지 블럭 둘의 자리로 알아본 뒤 공식 앞 윗면 돌리기와 공식을 쳐요. 아직 공식을 모르는 경우는 이름대로 미리 읽기로 풀어도 돼요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.`,
      cases: llGroupSetup(`1lll-o${o.num}`),
      goal: GOAL,
      mask: MASK,
    },
  ];
}

// ── 「1LLL 소개」 ──

/** 소개 강에서 보이는 경우: OLL 45(2단계 가로줄 공식 그대로라 익숙한 모양)에서 PLL 공식 앞에 윗면을 돌리는 경우 */
export const INTRO_CASE = "ll1-o45-ua-ui";

/** 미리 읽기 대안의 차례와 끝 윗면 돌리기(소개 강 시연·해 보기) */
export function previewOf(id: string): {
  chunks: AlgChunk[];
  alg: string;
} {
  const { oll, pll, pllPre } = ll1Parse(id);
  const p = ll1Preview({ oll, pll, pllPre, after: "" });
  const setup = ll1HeldSetup(id);
  const body = p.steps.map((s) => s.moves).join(" ");
  const after = endTurn(setup, body);
  const beforeEnd = applyMoves(
    3,
    solvedCube(3),
    parseMoves(3, `${setup} ${body}`),
  );
  const chunks = [
    ...p.steps.map((s) => ({ moves: s.moves, says: s.say })),
    ...(after ? [{ moves: after, says: endTurnSays(beforeEnd, after) }] : []),
  ];
  return { chunks, alg: chunks.map((c) => c.moves).join(" ") };
}

function introSteps(): LessonStep[] {
  const id = INTRO_CASE;
  const name = ll1Name(id);
  const look = lookOf(id);
  const u = mainUnit(look, id);
  const pv = previewOf(id);
  const held = { alg: ll1HeldSetup(id) };
  const focus = gripFocus(LL_HOLDS["oll-45"]?.grip ?? "");
  const total = LL1_IDS.length;
  const news = LL1_IDS.filter((x) => ll1Role(x).role === "new").length;
  const pairs = LL1_IDS.filter((x) => ll1Role(x).role === "pair").length;
  const combos = total - news - pairs;
  const pvLen = htm(pv.alg.replace(/ (U|U'|U2)$/, ""));
  const oneLen = htm(ll1Alg(id).alg);
  return [
    {
      kind: "look",
      body: "전체 OLL·PLL로는 마지막 층을 OLL 한 번, PLL 한 번, 공식 두 번으로 끝냈어요. 1LLL(1-Look Last Layer)은 마지막 층을 공식 한 번으로 끝내요. 마지막 층 경우는 다 맞은 것을 빼면 3,915가지예요. PLL 21가지, ZBLL 472가지, 나머지 3,422가지로 나뉘어요.\nZBLL은 엣지 블럭이 다 위를 볼 때 마지막 층을 공식 하나로 끝내는 모음이에요. ZZ(ZBLL) 해법의 ZBLL 강에서 익혀요. 1LLL의 OLL 강 공식 가운데 ZBLL 공식을 이어 치는 것이 있으니 그 강을 먼저 보면 좋아요. 나머지 3,422가지는 이 단계의 OLL 강에서 익혀요.",
      setup: held,
      mask: MASK,
    },
    {
      kind: "quiz",
      body: `3,915가지를 다 외운 사람은 아주 드물어요. 그래서 먼저 공식을 몰라도 푸는 「미리 읽기」를 익혀요. 미리 읽기는 OLL 공식을 치기 전에 그 뒤에 남을 PLL을 알아보는 것이에요. 경우 이름이 곧 미리 읽기 차례예요. ${topic(`「${name}」`)} OLL 강의 OLL 45 공식을 치고, 윗면을 U'로 돌린 뒤, Ua퍼뮤 공식을 치면 끝나는 경우예요. PLL 공식 뒤에 윗면을 돌려 맞출 때도 있어요. OLL 공식만으로 다 맞으면 「OLL 45 + PLL 없음」처럼 불러요.`,
      setup: held,
      mask: MASK,
      quiz: {
        question:
          "「OLL 33 + U2 + Jb퍼뮤」에서 PLL 공식 앞에 칠 윗면 돌리기는 어느 것일까요?",
        choices: ["없음", "U", "U2", "U'"],
        answer: 2,
        why: "이름 가운데 OLL 번호와 PLL 이름 사이가 PLL 공식 앞에 칠 윗면 돌리기예요. 없으면 바로 PLL 공식을 쳐요.",
      },
    },
    {
      kind: "demo",
      body: `${obj(name)} 미리 읽기로 풀어요. OLL 45 공식 → U' → Ua퍼뮤 공식 차례예요.`,
      setup: held,
      alg: pv.alg,
      mask: MASK,
      chunks: pv.chunks,
      ...(focus.length > 0 ? { focus } : {}),
    },
    {
      kind: "try",
      body: "미리 읽기로 풀어 보세요. OLL 45 공식을 치고 윗면을 U'로 돌린 뒤 Ua퍼뮤 공식을 쳐요. 끝에 위 층이 옆 센터와 어긋나 있으면 윗면을 돌려 맞춰요.",
      setup: held,
      alg: pv.alg,
      goal: GOAL,
      mask: MASK,
    },
    {
      ...(ll1CaseSteps(id, true)[0] as LessonStep),
      body: `같은 경우를 한 번에 치는 공식으로 풀면 ${pvLen}수가 ${oneLen}수로 줄어요. 공식 앞뒤 윗면 돌리기는 세지 않고, 가운데 층 돌리기 M은 두 수로 세요.${ll1Alg(id).pre ? ` 이 공식은 OLL 45 공식과 쥐는 방향이 달라 먼저 ${ro(ll1Alg(id).pre)} 돌려요.` : ""}\n${ll1Plan(id)}`,
    },
    {
      kind: "quiz",
      body: `알아보기는 OLL 모양대로 쥔 뒤 기준 스티커를 정하고 두 걸음으로 해요. ${END_STICKER_WORDS}\n${refStickerWords(look.ref, "이 그림에서는")}\n① ${CORNER_FORM_WORDS} ② 기준과 같은 색인 엣지 블럭과 맞은편 색인 엣지 블럭이 어느 옆에 있는지로 열둘 가운데 하나를 가려요. 노랗지 않은 스티커가 윗면을 보면 「윗면 앞-오른쪽 스티커」처럼 윗면 자리로 불러요.`,
      setup: held,
      mask: MASK,
      quiz: {
        question: "기준과 맞은편 색인 엣지 블럭은 어느 옆에 있나요?",
        choices: ["앞", "오른쪽", "뒤", "왼쪽"],
        answer: ["f", "r", "b", "l"].indexOf(u.opp),
        why: unitText(look, u),
      },
    },
    {
      kind: "look",
      body: `공식은 세 갈래예요. ① 이어 치기 ${combos.toLocaleString("ko-KR")}가지는 CFOP·2단계·COLL·ZBLL 강에서 배운 공식이나 그 거꾸로·거울 하나나 둘을 이어 친 것이고, 사이에 윗면 돌리기 하나가 들어가기도 해요. ② 새로 외우는 공식 ${news}가지는 1LLL 강에서 처음 배우는 공식이라 덩어리로 나눠 익혀요. ③ 거꾸로·거울 공식 ${pairs}가지는 1LLL 새 공식을 거꾸로 치거나 거울에 비춰 친 것이에요.\n「거꾸로」는 끝 수부터 거슬러 올라가며 수마다 도는 방향을 반대로 친 것이에요. 예를 들어 R U R'의 거꾸로는 R U' R'예요. 「거울에 비춘」 것은 왼쪽과 오른쪽을 맞바꾼 것이에요. R은 L', L은 R', r은 l'로 바꾸고, U·F는 도는 방향만 반대로 쳐요. 소문자 r·l·f·u는 그 쪽 두 층을 함께 돌리는 수예요.`,
      setup: held,
      mask: MASK,
    },
    {
      kind: "look",
      body: "3,422가지는 엣지 블럭이 하나라도 뒤집힌 OLL 50가지마다 강 하나로 익혀요. 강은 OLL 강 묶음 차례로 놓였어요. 점, T 모양·네모·C 모양·W 모양, 코너 블럭만 맞음·P, 가로줄·물고기, 기사·어색한 모양, L 모양, 번개 차례예요. 한 OLL은 72가지이고, 윗면을 돌려도 같은 모양인 OLL 1·55·56·57은 40가지, OLL 20은 22가지예요. 이 다섯은 섞인 큐브에서 나오는 일도 다른 OLL의 절반이고 OLL 20은 4분의 1이라 뒤로 미뤄도 돼요.\n한 OLL 안에서는 이어 치기, 새로 외우는 공식, 거꾸로·거울 공식 차례로 공식 하나로 바꿔 가고, 아직 못 바꾼 경우는 미리 읽기로 풀어요. 강은 어느 것부터 골라도 돼요. 표는 OLL마다 접고 펴며 3,422가지를 모두 보여요.",
      setup: held,
      mask: MASK,
      sheet: "ll-1lll-all",
    },
  ];
}

// ── 「1LLL 한 번에 알아보기」 ──

/** 알아보기 강에서 보이는 경우 */
export const RECOG_CASE = "ll1-o33-ja-u";

function recogSteps(): LessonStep[] {
  const id = RECOG_CASE;
  const look = lookOf(id);
  const u = mainUnit(look, id);
  const held = { alg: ll1HeldSetup(id) };
  const form = look.forms[u.form] as Ll1OllLook["forms"][number];
  const units = look.units.filter((x) => x.form === u.form);
  const choices = edgeChoices(units, u);
  const olls = ["oll-45", "oll-33", "oll-34", "oll-46"];
  return [
    {
      kind: "look",
      body: `실제로 풀 때는 어느 경우인지 모른 채 마지막 층을 만나요. ${ll1Words(id)} 그 경우의 공식을 아직 모르면 이름대로 미리 읽기로 풀어요.\n1LLL로 풀 때는 먼저 위 층 엣지 블럭을 보고 두 갈래로 나눠요. ① 엣지 블럭 넷 모두 노란 스티커가 위를 보면 윗면이 다 노란지 봐요. 다 노라면 PLL 공식을 쳐요. 아니면 ZBLL 경우예요. ZBLL은 엣지 블럭이 다 위를 볼 때 마지막 층을 공식 하나로 끝내는 모음이고, ZZ(ZBLL) 해법의 「ZBLL 472 한 번에 알아보기」 강에서 알아봐요. ZBLL 강을 아직 안 봤으면 그 경우는 OLL·PLL 두 번으로 풀어요.\n② 엣지 블럭이 하나라도 뒤집혀 있으면 1LLL 경우예요. CFOP OLL 강의 마지막 강 「OLL 57 한 번에 알아보기」처럼 OLL 모양을 알아보고 그 OLL 강처럼 쥐어요. 그다음 ③ 위 층 코너 블럭 넷이 어떻게 놓였는지, ④ 엣지 블럭 둘의 자리로 경우를 알아봐요. 표는 3,422가지를 OLL마다 접어 두었다가 누르면 펴서 보여요.`,
      setup: held,
      mask: MASK,
      sheet: "ll-1lll-all",
    },
    {
      kind: "quiz",
      body: "② OLL 모양을 알아봐요. 노란 스티커 모양과 옆면 윗줄의 노란 스티커를 보고 골라 보세요.",
      setup: held,
      mask: MASK,
      quiz: {
        question: "어느 OLL 모양일까요?",
        choices: olls.map((x) => `OLL ${ollNum(x)}`),
        answer: olls.indexOf(ll1Parse(id).oll),
        why: `위를 보는 노란 엣지 블럭 둘이 가로줄이고, 그 한쪽 끝에 위를 보는 코너 블럭 둘이 붙어 T 모양이에요. ${LL_HOLDS["oll-33"]?.look ?? ""} 그래서 OLL 33이에요.`,
      },
    },
    {
      kind: "quiz",
      body: `③ ${refStickerWords(look.ref, "OLL 33처럼 쥐면")}\n${CORNER_FORM_WORDS} 아래 표로 코너 꼴을 알아봐요.`,
      setup: held,
      mask: MASK,
      table: {
        head: ["코너 꼴", "기준과 같은 색", "기준과 맞은편 색"],
        rows: look.forms.map((f) => [
          f.name,
          stickers(f.same),
          stickers(f.opp),
        ]),
      },
      quiz: {
        question: "코너 꼴은 어느 것일까요?",
        choices: look.forms.map((f) => f.name),
        answer: u.form,
        why: `${formText(form)} 그래서 코너 꼴은 ${copula(form.name)}.`,
      },
    },
    {
      kind: "quiz",
      body: `④ 「${form.name}」 열두 가지 가운데 기준과 같은 색인 엣지 블럭, 맞은편 색인 엣지 블럭의 자리로 경우를 알아봐요.`,
      setup: held,
      mask: MASK,
      table: {
        head: ["경우", "같은 색 엣지 블럭", "맞은편 색 엣지 블럭"],
        rows: units.map((x) => [
          unitName(x),
          SIDE_WORD[x.same],
          SIDE_WORD[x.opp],
        ]),
      },
      quiz: {
        question: "어느 경우일까요?",
        choices: choices.map(unitName),
        answer: choices.indexOf(u),
        why: `기준과 같은 색인 엣지 블럭은 ${SIDE_WORD[u.same]}, 맞은편 색인 엣지 블럭은 ${SIDE_WORD[u.opp]}에 있어요. 그래서 ${copula(unitName(u))}.`,
      },
    },
    {
      kind: "try",
      body: "3,422가지 가운데 하나가 나와요. 윗면이 어느 쪽으로든 돌아가 있어요. OLL 모양을 알아보고 그 OLL 강처럼 쥔 뒤, 코너 꼴과 엣지 블럭 둘의 자리로 경우를 알아보고 공식 앞 윗면 돌리기와 공식을 쳐요. 공식을 모르면 이름대로 미리 읽기로 풀어요. 「다른 상황」 단추를 눌러 여러 번 만나 보세요.",
      cases: { set: "1lll", ids: LL1_IDS },
      goal: GOAL,
      mask: MASK,
    },
  ];
}

// ── 들머리 ──

/** 강 id(「cfop-1lll-intro」·「cfop-1lll-o33」)의 쪽. 1LLL 공식과 그 강이 쓰는 고른 공식 묶음을 불러온 뒤에 부른다 */
export function ll1LessonSteps(lessonId: string): LessonStep[] {
  if (lessonId === LL1_INTRO_ID) return introSteps();
  if (lessonId === LL1_RECOG_ID) return recogSteps();
  const num = lessonId.replace(/^cfop-1lll-o/, "");
  return ollSteps(ll1OllInfo(`oll-${num}`));
}

/** 강 하나가 쓰는 고른 공식 묶음(소개는 보이는 경우의 묶음, 알아보기 강은 고른 공식을 쓰지 않는다) */
function bundleFor(lessonId: string) {
  if (lessonId === LL1_INTRO_ID) return bundleOf(INTRO_CASE);
  if (lessonId === LL1_RECOG_ID) return null;
  return ll1OllInfo(`oll-${lessonId.replace(/^cfop-1lll-o/, "")}`).bundle;
}

/** 사이트가 강을 열 때: 1LLL 공식·그 묶음 고른 공식을 불러온 뒤 쪽을 만든다 */
export async function loadLl1LessonSteps(
  lessonId: string,
): Promise<LessonStep[]> {
  await loadLl1Algs();
  const b = bundleFor(lessonId);
  if (b) await loadLl1Picks(b);
  return ll1LessonSteps(lessonId);
}
