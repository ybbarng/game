// 표기(R·U′ 같은 글자)를 배우기 전 강의 돌리기 말(2026-12-05 처음 온 사람 점검): 2강 해 보기의 힌트가 「모범 답: U′」였는데
// 표기는 3강에서 배운다. 표기를 배우기 전 강은 힌트·쪽 글을 「앞면 윗줄이 오른쪽으로 가게 윗면을 한 번」처럼 말로 쓴다.
// 줄이 가는 쪽은 1강 기본 방향(흰 면 위, 초록 면 앞)으로 앞에서 볼 때다. move-words.test.ts가 엔진으로 확인한다.
// 강 글(lessons-333.ts)이 부르므로 강의 묶음(courses.ts)을 부르지 않는다. 표기를 배웠는지는 notation-taught.ts
import { algTokens } from "./notation";

/** 면 글자 → [면 이름(목적격), 앞에서 보이는 줄, 글자만일 때 가는 쪽, 작은따옴표일 때 가는 쪽] */
const FACE_WORDS: Record<string, readonly [string, string, string, string]> = {
  U: ["윗면을", "앞면 윗줄이", "왼쪽", "오른쪽"],
  D: ["아랫면을", "앞면 아랫줄이", "오른쪽", "왼쪽"],
  R: ["오른쪽 면을", "앞면 오른쪽 줄이", "위", "아래"],
  L: ["왼쪽 면을", "앞면 왼쪽 줄이", "아래", "위"],
  F: ["앞면을", "윗면 앞줄이", "오른쪽", "왼쪽"],
  B: ["뒷면을", "윗면 뒷줄이", "왼쪽", "오른쪽"],
};

/** 수 하나를 말로(「앞면 윗줄이 오른쪽으로 가게 윗면을 한 번」, 반 바퀴는 「윗면을 반 바퀴」). 면 돌리기가 아니면 null */
export function moveClause(token: string): string | null {
  const m = /^([UDRLFB])(2|'|2')?$/.exec(token.replace("′", "'"));
  if (!m) return null;
  const [face, row, plain, prime] = FACE_WORDS[m[1] as string] as readonly [
    string,
    string,
    string,
    string,
  ];
  if (m[2]?.startsWith("2")) return `${face} 반 바퀴`;
  const to = m[2] === "'" ? prime : plain;
  return `${row} ${to}${to === "위" || to === "아래" ? "로" : "으로"} 가게 ${face} 한 번`;
}

/** 힌트 한 줄: 「앞면 윗줄이 오른쪽으로 가게 윗면을 한 번 돌려요.」 */
export function moveSentence(token: string): string {
  const c = moveClause(token);
  return c ? `${c} 돌려요.` : token;
}

/** 수 여럿을 「…한 번, 이어서 …반 바퀴」로 잇는다(쪽 글 「… 돌려 두었어요」 앞에 쓴다) */
export function movesClause(alg: string): string {
  return algTokens(alg)
    .map((t) => moveClause(t) ?? t)
    .join(", 이어서 ");
}
