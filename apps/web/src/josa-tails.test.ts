/*
 * 템플릿 자리(`${…}`) 바로 뒤에 받침에 따라 바뀌는 조사(이/가·은/는·을/를·와/과·으로/로·이에요/예요·
 * 이라/라(고·서·면)·이었/였·이어야/여야·이나/나·이랑/랑)를 그대로 붙인 글을 잡는다(docs/standing-rules.md 3절 「이름·카드·수 뒤 조사는 조사 도우미로」).
 * 「${카드}가 두 번 나왔어요」는 카드가 ♠10이면 「♠10가」가 된다. 자리 값을 모르니 `subj`·`obj` 등
 * (`@game/mighty-engine/josa`, 웹은 `lib/josa`)으로 고른다.
 * 보는 곳: 엔진·화투·멘탈 포커·컴퓨터 패키지의 소스(거절 사유·검증 실패 사유·오류 글), 별 따기 공통 코드·터미널 도구
 * (`stardraw-core`·`stardraw-cli`)와 별 따기 서버(`apps/stardraw-server`, 응답 글·운영 기록), 웹 소스 전체
 * (게임 폴더·`components`·`review`·`stats`·튜토리얼·수 배우기·큐브·별 따기·온라인 방 `net/`). 시험·시험 자료·시험 틀은 뺀다.
 * 굵은 글씨 표시·괄호 풀이를 사이에 둔 것(`**${money(x)}**이에요`, `${name}(컴퓨터)가`)도 같은 자리로 본다.
 * `.tsx`는 JSX 본문도 본다(`jsxTails`): `{값}` 바로 뒤, 안이 `{값}` 하나뿐인 태그(`<Num>{m}</Num>를`) 뒤,
 * 값을 받는 스스로 닫는 태그(`<SuitText text={name} />는`) 뒤. JSX에서는 `{topic(x)}`처럼 값과 조사를 함께 내거나
 * `{josaOf(m, obj)}`로 조사만 낸다. 태그 안이 고정 글(`<code>type</code>이`)이거나 속성이 모두 고정 글인 것은
 * 받침이 정해져 있어 보지 않는다.
 * 같은 파일들에서 받침을 직접 세거나 조사 짝에서 고르는 코드도 찾는다(「조사를 직접 고르는 코드」, 찾는 꼴은 `OWN_PICKS`).
 */
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: 소스에서 찾은 템플릿 자리를 글 그대로 적어 견준다
import { describe, expect, it } from "vitest";

const files: Record<string, string> = import.meta.glob(
  [
    "./**/*.{ts,tsx}",
    "../../../packages/{core,engine,*-engine,hwatu,fair-play,ai,*-ai}/src/**/*.ts",
    "../../../packages/stardraw-{core,cli}/src/**/*.ts",
    "../../stardraw-server/src/**/*.ts",
    "!./**/*.test.{ts,tsx}",
    "!./**/*.strength.ts", // 웹 bench
    "!./**/*-fixture.ts", // 시험 자료
    "!./**/*-suite.ts", // 시험 틀
    "!./**/__test__/**", // 시험 도우미
    "!./cube/native/{core-fixtures*,fixture-test-util}.ts", // 공통 시험 자료 만들기(시험 전용)
    "!./net/*-case.ts", // 시험 이름표
    "!./hwatu/card-table-sim.ts", // 시험·시연용 흉내
    "!./lib/josa.ts", // 조사 도우미 자신
    "!../../../packages/**/*.test.ts",
    "!../../stardraw-server/src/**/*.test.ts",
    "!../../../packages/stardraw-core/src/testing.ts", // 시험 도우미
    "!../../stardraw-server/src/testing.ts", // 시험 도우미
    "!../../../packages/stardraw-core/src/*.fixtures.ts", // 시험 자료
    "!../../../packages/core/src/josa.ts", // 조사 도우미 자신(「${word}(으)로」)
  ],
  { query: "?raw", import: "default", eager: true },
);

/**
 * 받침과 상관없이 맞는 자리. 자리 값이 늘 같은 끝소리로 끝나는 것만 둔다.
 * `place`는 자리부터 조사까지 그대로 적은 글이다.
 */
const EXCEPTIONS: { file: string; place: string; why: string }[] = [
  {
    file: "packages/baseball-engine/src/match.ts",
    place: '${rules.zero ? "" : "(1~9)"}로',
    why: "자리 값은 빈 글이나 「(1~9)」라 늘 「숫자로」·「숫자(1~9)로」로 읽힌다",
  },
  {
    file: "apps/web/src/game/mighty-commentary.ts",
    place: '${ruling ? "여당" : "야당"}으로',
    why: "둘 다 「당」(ㅇ 받침)으로 끝난다",
  },
  {
    file: "apps/web/src/omok/study.ts",
    place: '${direct ? "화월" : "포월"}이에요',
    why: "둘 다 「월」(받침)로 끝난다",
  },
  {
    file: "apps/web/src/galaxy/components/GalaxyGame.tsx",
    place: "${rank}이에요",
    why: "rank는 늘 「n등」(ㅇ 받침)이다",
  },
  {
    file: "apps/web/src/stats/achievements.ts",
    place: "${unit}을",
    why: "unit은 「판」·「게임」뿐이라 늘 받침이 있다",
  },
  {
    file: "apps/web/src/cube/math/counts.ts",
    place: "${power[1]}은",
    why: "「10^k」는 「10의 k제곱」으로 읽어 늘 「제곱」(받침)으로 끝난다",
  },
  {
    file: "apps/web/src/stardraw/learn/toys-draw.tsx",
    place: '${changed ? displayRound(changed, liveFrom).label : ""}로',
    why: "회차 표시(`displayRound().label`)는 늘 「n회」(받침 없음)로 끝나고, 이 글은 바뀐 일정(changed)이 있을 때만 보인다",
  },
  {
    file: "apps/web/src/galaxy/tutorial.ts",
    place: "${cardById(4).text}」예요",
    why: "우주국 공문 글(galaxy-engine cards.ts)은 늘 「~드립니다.」로 끝나 받침이 없다",
  },
  {
    file: "apps/web/src/galaxy/tutorial.ts",
    place: "${cardById(2).text}」예요",
    why: "우주국 공문 글(galaxy-engine cards.ts)은 늘 「~드립니다.」로 끝나 받침이 없다",
  },
];

/**
 * 조사 꼴. 긴 것부터 맞춘다(「이에요」를 「이」로 자르지 않게). 「이라·라」는 고·서·면 등이 이어진 것까지, 「이었·였」·「이어야·여야」는
 * 뒤에 무엇이 오든 본다. 「이고·이며·이면·이지만」은 받침이 없어도 맞는 말이라 보지 않고, 「고·면」만 붙인 것은
 * 「3고」·「앞면」 같은 낱말과 가릴 수 없어 보지 않는다(2026-12-26).
 */
const JOSA =
  "((?:이에요|예요|으로|이나|나|이랑|랑|이|가|은|는|을|를|와|과|로)(?![가-힣])" +
  "|이?라(?:고|서|면|도|는|며|니)?(?![가-힣])|이었|였|이어야|여야)";
const JOSA_AT = new RegExp(`^${JOSA}`);

/**
 * 자리 바로 뒤(`from`)의 조사. 사이에 굵은 글씨 표시(`**`)·닫는 낫표(」』)와 괄호 풀이(`(${magText(m)})`, 같은 줄 안에서 짝을 맞춤)가
 * 있으면 건너뛴다. 조사는 그 앞 자리 값에 붙기 때문이다. 조사가 없으면 null, 있으면 건너뛴 글부터 조사까지
 */
function tailAt(source: string, from: number): string | null {
  let i = from;
  if (source.startsWith("**", i)) i += 2;
  // 닫는 낫표(「${x}」을)도 건너뛴다. 조사 도우미도 끝의 」·』를 건너뛰고 앞 글자로 본다(2026-12-02 경우 그림 글)
  while (source[i] === "」" || source[i] === "』") i++;
  if (source[i] === "(") {
    let depth = 0;
    for (; ; i++) {
      const ch = source[i];
      if (ch === undefined || ch === "\n") return null;
      if (ch === "(") depth++;
      else if (ch === ")" && --depth === 0) break;
    }
    i++;
  }
  const m = JOSA_AT.exec(source.slice(i, i + 5));
  return m ? source.slice(from, i) + m[1] : null;
}

/** 글 안의 `${…}` 자리마다 닫는 괄호를 찾아, 바로 뒤에 조사가 붙은 것을 돌려준다 */
function bareTails(source: string): { line: number; place: string }[] {
  const found: { line: number; place: string }[] = [];
  for (
    let at = source.indexOf("${");
    at >= 0;
    at = source.indexOf("${", at + 2)
  ) {
    let depth = 0;
    let end = -1;
    for (let i = at + 1; i < source.length; i++) {
      if (source[i] === "{") depth++;
      else if (source[i] === "}" && --depth === 0) {
        end = i;
        break;
      }
    }
    if (end < 0) continue;
    const tail = tailAt(source, end + 1);
    if (tail === null) continue;
    found.push({
      line: source.slice(0, at).split("\n").length,
      place: source.slice(at, end + 1) + tail,
    });
  }
  return found;
}

/** `}`에서 거꾸로 짝이 되는 `{`를 찾는다. 못 찾으면 -1 */
function openerOf(source: string, close: number): number {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (source[i] === "}") depth++;
    else if (source[i] === "{" && --depth === 0) return i;
  }
  return -1;
}

/** JSX 본문에서 값 바로 뒤에 붙은 조사. 템플릿 자리(`${…}`)는 `bareTails`가 본다 */
function jsxTails(source: string): { line: number; place: string }[] {
  const found: { line: number; place: string }[] = [];
  const push = (at: number, place: string) =>
    found.push({ line: source.slice(0, at).split("\n").length, place });
  // {값}를 · {값}(풀이)를
  for (const m of source.matchAll(/\}/g)) {
    const tail = tailAt(source, m.index + 1);
    if (tail === null) continue;
    const at = openerOf(source, m.index);
    if (at < 0 || source[at - 1] === "$") continue;
    push(at, source.slice(at, m.index + 1) + tail);
  }
  // <Num>{m}</Num>를: 태그 안이 값 하나뿐인 것만(고정 글이면 받침이 정해져 있다)
  for (const m of source.matchAll(
    new RegExp(
      `<([A-Za-z][\\w.]*)(?:\\s[^<>]*)?>\\{[^<>]*\\}</\\1>${JOSA}`,
      "g",
    ),
  ))
    push(m.index, m[0]);
  // <SuitText text={name} />는: 속성에 고정 글이 아닌 값이 있는 것만
  for (const m of source.matchAll(
    new RegExp(`<[A-Za-z][\\w.]*\\s[^<>]*/>${JOSA}`, "g"),
  ))
    if (/=\{(?!["'`])/.test(m[0])) push(m.index, m[0]);
  return found;
}

/** 템플릿 자리는 모든 파일, JSX 본문은 `.tsx`만(`.ts`의 `{…}`는 코드라 보지 않는다) */
const tails = (key: string, source: string) =>
  key.endsWith(".tsx")
    ? [...bareTails(source), ...jsxTails(source)]
    : bareTails(source);

/** glob 열쇠(「./net/…」·「../../../packages/…」·「../../stardraw-server/…」)를 저장소 기준 경로로 */
const repoPath = (key: string) =>
  key.startsWith("./")
    ? `apps/web/src/${key.slice(2)}`
    : key.startsWith("../../../")
      ? key.slice("../../../".length)
      : `apps/${key.slice("../../".length)}`;

describe("템플릿 자리·JSX 본문 뒤 조사", () => {
  it("자리 뒤에 받침을 가리지 않는 조사를 붙인 글을 찾는다", () => {
    const source = [
      "const a = `${cardText(card)}가 두 번 나왔어요.`;",
      "const b = `자리 ${slot}을 열 수 없어요.`;",
      "const c = `${n}가지 · ${subj(name)} 이겼어요 · ${n}번`;",
      "const d = `평균 ${n}이에요.`;",
    ].join("\n");
    expect(bareTails(source)).toEqual([
      { line: 1, place: "${cardText(card)}가" },
      { line: 2, place: "${slot}을" },
      { line: 4, place: "${n}이에요" },
    ]);
  });

  it("「이라·라」와 이어진 꼴, 「이었·였」·「이어야·여야」·「이나·나」도 찾는다", () => {
    const source = [
      "const a = `나는 ${side}이라 돈 20을 받았어요.`;",
      "const b = `「평균 ${n}」이라고 나왔어요. ${suit}라서 ${name}이라면`;",
      "const c = `${best}였어요. ${done}이었고, ${round}여야 해요. ${a}나 ${b}`;",
      "const d = `${n}라운드 · ${n}이라크 · ${n}나라 · ${ra(side)}고 · ${n}이고`;",
    ].join("\n");
    expect(bareTails(source)).toEqual([
      { line: 1, place: "${side}이라" },
      { line: 2, place: "${n}」이라고" },
      { line: 2, place: "${suit}라서" },
      { line: 2, place: "${name}이라면" },
      { line: 3, place: "${best}였" },
      { line: 3, place: "${done}이었" },
      { line: 3, place: "${round}여야" },
      { line: 3, place: "${a}나" },
    ]);
    expect(jsxTails("<p>{who}라고 <Num>{m}</Num>이라 {k}였어요</p>")).toEqual([
      { line: 1, place: "{who}라고" },
      { line: 1, place: "{k}였" },
      { line: 1, place: "<Num>{m}</Num>이라" },
    ]);
  });

  it("굵은 글씨 표시와 괄호 풀이를 건너뛴 뒤의 조사도 찾는다", () => {
    const source = [
      "const a = `**${money(n)}**이에요. ${copula(`**${money(m)}**`)}`;",
      "const b = `**${ko(id)}**(${magText(mag(id))})예요. ${name}(컴퓨터)가`;",
      "const c = `${n}(으)로 · ${obj(`${a}(${b})`)} · ${x} (풀이)를`;",
    ].join("\n");
    expect(bareTails(source)).toEqual([
      { line: 1, place: "${money(n)}**이에요" },
      { line: 2, place: "${ko(id)}**(${magText(mag(id))})예요" },
      { line: 2, place: "${name}(컴퓨터)가" },
      { line: 3, place: "${n}(으)로" },
    ]);
  });

  it("JSX 본문에서 값 바로 뒤에 붙은 조사를 찾는다", () => {
    const source = [
      "<li>카드 <Num>{m}</Num>를 r = {r}로 감싸요.</li>",
      "<b>{n}장</b>을 <code>type</code>이 {topic(x)} 같아요.",
      '<SuitText text={name} />는 <SuitText text={"♥이다"} />를',
      "<p>{`${a}`}가</p>",
    ].join("\n");
    expect(jsxTails(source)).toEqual([
      { line: 1, place: "{r}로" },
      { line: 4, place: "{`${a}`}가" },
      { line: 1, place: "<Num>{m}</Num>를" },
      { line: 3, place: "<SuitText text={name} />는" },
    ]);
  });

  it("엔진·멘탈 포커·컴퓨터·별 따기 패키지와 웹 화면 글은 자리 뒤 조사를 도우미로 고른다", () => {
    expect(Object.keys(files).length).toBeGreaterThan(1000);
    const problems: string[] = [];
    for (const [key, source] of Object.entries(files)) {
      const file = repoPath(key);
      for (const { line, place } of tails(key, source)) {
        if (EXCEPTIONS.some((e) => e.file === file && e.place === place))
          continue;
        problems.push(`${file}:${line}  ${place}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("예외 목록의 자리는 아직 소스에 있다(고쳐서 없어지면 목록에서도 지운다)", () => {
    const stale = EXCEPTIONS.filter(({ file, place }) => {
      const key = Object.keys(files).find((k) => repoPath(k) === file);
      return (
        !key || !tails(key, files[key] as string).some((t) => t.place === place)
      );
    }).map((e) => `${e.file}  ${e.place}`);
    expect(stale).toEqual([]);
  });
});

/** 받침에 따라 갈리는 조사 짝 */
const PAIRS = [
  ["이", "가"],
  ["은", "는"],
  ["을", "를"],
  ["과", "와"],
  ["으로", "로"],
  ["이에요", "예요"],
  ["이었어요", "였어요"],
  ["이라", "라"],
  ["이나", "나"],
];
/**
 * 조사를 직접 고르는 꼴: 한글 첫 글자 번호로 받침을 세거나, 짝에서 고른다(`? "을" : "를"`, `["을", "를"]`). 따옴표는
 * 셋 다 보고, 조사 뒤에 같은 글이 붙은 것(`? "을 노려요" : "를 노려요"`)도 본다.
 * 받침을 보고 `if`로 나눠 돌려주거나, 두 조사를 상수에 따로 담거나, 조사 뒤 글이 서로 다른 것은 찾지 못한다.
 */
const OWN_PICKS = [
  /0xac00|\b44032\b/gi,
  ...PAIRS.flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ])
    .map(([x, y]) => {
      const two = (between: string) =>
        `(["'\`])${x}((?:(?!\\1)[^\\n])*)\\1\\s*${between}\\s*\\1${y}\\2\\1`;
      return [`\\?\\s*${two(":")}`, `\\[\\s*${two(",")}\\s*,?\\s*\\]`];
    })
    .flatMap((forms) => forms.map((form) => new RegExp(form, "g"))),
];

/** 받침을 직접 보지만 조사를 고르는 것이 아닌 파일 */
const OWN_PICK_EXCEPTIONS = [
  // 꾸미는 말(「넣을」·「돌아간」)이 ㄴ·ㄹ로 끝나는지 본다
  "apps/web/src/cube/learn/glossary-333.ts",
];

const ownPicks = (source: string) =>
  OWN_PICKS.flatMap((form) => [...source.matchAll(form)])
    .sort((a, b) => a.index - b.index)
    .map((m) => m[0].replace(/\s+/g, " "));

describe("조사를 직접 고르는 코드", () => {
  it("받침을 직접 세거나 조사 짝에서 고르는 꼴을 찾는다", () => {
    const source = [
      "const code = word.charCodeAt(0) - 0xAC00;",
      'const a = `${who}${who === "지구" ? "와" : "과"} 같아요`;',
      "const b = last === 1",
      '  ? "가"',
      '  : "이";',
      'const c = parts.length === 1 ? "가" : "는";',
      "const d = `${obj(name)} 잡아요`;",
    ].join("\n");
    expect(ownPicks(source)).toEqual([
      "0xAC00",
      '? "와" : "과"',
      '? "가" : "이"',
    ]);
  });

  it("배열 짝·뒤에 글이 붙은 짝·다른 따옴표도 찾는다", () => {
    // 장기 review-notes.ts에 있던 옛 도우미
    const label = [
      "function label(board: Board, at: number, josa: [string, string]): string {",
      "  const name = KIND_NAMES[kindAt(board, at)];",
      "  return `${name}(${pointName(at)})${hasBatchim(name) ? josa[0] : josa[1]}`;",
      "}",
      'notes.push(`이 수 뒤 ${label(after, risky.at, ["이", "가"])} 위험해요.`);',
      "label(board, free.at, [",
      '  "을",',
      '  "를",',
      "]);",
    ].join("\n");
    expect(ownPicks(label)).toEqual(['["이", "가"]', '[ "을", "를", ]']);
    const source = [
      'const a = last ? "을 " : "를 ";',
      'const b = last ? "을 노려요" : "를 노려요";',
      "const c = last ? `은` : `는`;",
      "const d = last ? '이나' : '나';",
      'const e = last ? "이었어요" : "였어요";',
      'const f = last ? "이 판" : "가위";',
      'const g = ["이", "그"];',
    ].join("\n");
    expect(ownPicks(source)).toEqual([
      '? "을 " : "를 "',
      '? "을 노려요" : "를 노려요"',
      "? `은` : `는`",
      "? '이나' : '나'",
      '? "이었어요" : "였어요"',
    ]);
  });

  it("조사는 공용 도우미(`@game/core/josa`)로만 고른다", () => {
    const problems = Object.entries(files).flatMap(([key, source]) =>
      OWN_PICK_EXCEPTIONS.includes(repoPath(key))
        ? []
        : ownPicks(source).map((place) => `${repoPath(key)}  ${place}`),
    );
    expect(problems).toEqual([]);
  });

  it("예외 파일은 아직 받침을 직접 본다", () => {
    const stale = OWN_PICK_EXCEPTIONS.filter((file) => {
      const key = Object.keys(files).find((k) => repoPath(k) === file);
      return !key || ownPicks(files[key] as string).length === 0;
    });
    expect(stale).toEqual([]);
  });
});
