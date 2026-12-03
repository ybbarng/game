// 시험 도우미: OLL 강 글(알아보는 법·쥐는 법·가르기 쪽)이 말하는 모양을 엔진 상태로 맞춰 보기.
// 노란 면이 위인 3×3에서 「위를 보는 노란 코너 블럭을 앞-왼쪽에」, 「노란 엣지 블럭 둘을 뒤와 왼쪽에」, 「앞면 윗줄 왼쪽 두
// 스티커가 노래요」 같은 낱말을 찾아, 그 쥔 모양에서 정말 그런지 본다. 「두 스티커」·「셋이 다」·「가운데만」·「양 끝」은 그 윗줄
// 세 스티커가 정확히 그 꼴인지 본다(나머지 스티커는 노랗지 않다).
import { faceColors } from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";

// 면 번호(엔진 차례 U R F D L B). 윗면 스티커는 뒤 줄부터 왼→오른(0 뒤-왼쪽, 2 뒤-오른쪽, 6 앞-왼쪽, 8 앞-오른쪽)
const FACE = { 앞면: 2, "오른쪽 면": 1, 뒷면: 5, "왼쪽 면": 4 } as const;
type Face = keyof typeof FACE;

const CORNER = {
  "뒤-왼쪽": 0,
  "뒤-오른쪽": 2,
  "앞-왼쪽": 6,
  "앞-오른쪽": 8,
} as const;
const EDGE = { 뒤: 1, 왼쪽: 3, 오른쪽: 5, 앞: 7 } as const;
type Side = keyof typeof EDGE;
const SIDE_CORNERS: Record<Side, number[]> = {
  뒤: [0, 2],
  왼쪽: [0, 6],
  오른쪽: [2, 8],
  앞: [6, 8],
};
const CORNER_EDGES: Record<keyof typeof CORNER, Side[]> = {
  "뒤-왼쪽": ["뒤", "왼쪽"],
  "뒤-오른쪽": ["뒤", "오른쪽"],
  "앞-왼쪽": ["앞", "왼쪽"],
  "앞-오른쪽": ["앞", "오른쪽"],
};
const SIDE_FACE: Record<Side, Face> = {
  앞: "앞면",
  뒤: "뒷면",
  왼쪽: "왼쪽 면",
  오른쪽: "오른쪽 면",
};
/** 코너 블럭의 옆면 스티커: [면, 윗줄 자리] */
const CORNER_SIDE: Record<
  keyof typeof CORNER,
  Partial<Record<Side, number>>
> = {
  "앞-오른쪽": { 앞: 2, 오른쪽: 0 },
  "앞-왼쪽": { 앞: 0, 왼쪽: 2 },
  "뒤-오른쪽": { 오른쪽: 2, 뒤: 0 },
  "뒤-왼쪽": { 뒤: 2, 왼쪽: 0 },
};

/**
 * 옆면 윗줄의 「왼쪽 두 스티커」 꼴(윗줄 세 자리는 앞면 왼→오른, 오른쪽 면 앞→뒤, 뒷면 오른→왼, 왼쪽 면 뒤→앞).
 * 값은 그 줄에서 노란 자리(#)의 꼴
 */
const TWO: Record<Face, Record<string, string>> = {
  앞면: {
    왼쪽: "##.",
    오른쪽: ".##",
    "왼쪽 면 쪽": "##.",
    "오른쪽 면 쪽": ".##",
  },
  "오른쪽 면": {
    앞쪽: "##.",
    뒤쪽: ".##",
    "앞면 쪽": "##.",
    "뒷면 쪽": ".##",
  },
  뒷면: { "오른쪽 면 쪽": "##.", "왼쪽 면 쪽": ".##" },
  "왼쪽 면": {
    뒤쪽: "##.",
    앞쪽: ".##",
    "뒷면 쪽": "##.",
    "앞면 쪽": ".##",
  },
};

export interface OllClaim {
  text: string;
  holds: (s: PuzzleState) => boolean;
}

function look(s: PuzzleState) {
  const c = faceColors(3, s);
  const y = c[4];
  return {
    up: (i: number) => c[i] === y,
    row: (f: Face) =>
      [0, 1, 2].map((i) => (c[FACE[f] * 9 + i] === y ? "#" : ".")).join(""),
  };
}

const POS = "(?:앞|뒤)-(?:왼쪽|오른쪽)|앞|뒤|왼쪽|오른쪽";
const FACES = "앞면|뒷면|왼쪽 면|오른쪽 면";

/** 코너 자리 낱말(「앞-왼쪽」, 옆 하나면 그 옆의 코너 둘) → 윗면 스티커 자리 */
const cornerSpots = (p: string): number[] =>
  p in CORNER ? [CORNER[p as keyof typeof CORNER]] : SIDE_CORNERS[p as Side];

export function ollClaims(text: string): OllClaim[] {
  const out: OllClaim[] = [];
  const add = (t: string, holds: OllClaim["holds"]) =>
    out.push({ text: t, holds });

  // 위를 보는 코너 블럭 자리
  for (const m of text.matchAll(
    new RegExp(
      `위를 보는 (?:노란 )?코너 블럭(?: 둘)?(?:을|은|이) (${POS})(?:(?:과|와) (${POS}))?`,
      "g",
    ),
  )) {
    const spots = [m[1], m[2]]
      .filter((x): x is string => !!x)
      .flatMap(cornerSpots);
    add(m[0], (s) => spots.every((i) => look(s).up(i)));
  }
  // 「그 코너 블럭을 X에 두면」(위를 보는 코너 블럭을 가리킨다)
  for (const m of text.matchAll(
    new RegExp(`그 코너 블럭을 (${POS})에 두(?:면|고)`, "g"),
  )) {
    const spots = cornerSpots(m[1] as string);
    add(m[0], (s) => spots.every((i) => look(s).up(i)));
  }
  // 코너 블럭 하나의 노랑이 어느 옆을 보나
  for (const m of text.matchAll(
    /((?:앞|뒤)-(?:왼쪽|오른쪽)) 코너 블럭의 노랑이 (앞|뒤|왼쪽|오른쪽)을 봐/g,
  )) {
    const corner = m[1] as keyof typeof CORNER;
    const side = m[2] as Side;
    const at = CORNER_SIDE[corner][side];
    add(m[0], (s) =>
      at === undefined ? false : look(s).row(SIDE_FACE[side])[at] === "#",
    );
  }
  // 노란 엣지 블럭 둘의 자리(그 둘만 위를 본다)
  for (const m of text.matchAll(
    /(?:노란 엣지 블럭(?: 둘)?|ㄱ자)을 (앞|뒤|왼쪽|오른쪽)(?:과|와) (앞|뒤|왼쪽|오른쪽)에/g,
  )) {
    const want = new Set([m[1], m[2]] as Side[]);
    add(m[0], (s) =>
      (Object.keys(EDGE) as Side[]).every(
        (e) => look(s).up(EDGE[e]) === want.has(e),
      ),
    );
  }
  // 뒤집힌 엣지 블럭 둘(그 둘만 위를 보지 않는다)
  for (const m of text.matchAll(
    /뒤집힌 엣지 블럭 둘을 (앞|뒤|왼쪽|오른쪽)(?:과|와) (앞|뒤|왼쪽|오른쪽)에/g,
  )) {
    const want = new Set([m[1], m[2]] as Side[]);
    add(m[0], (s) =>
      (Object.keys(EDGE) as Side[]).every(
        (e) => look(s).up(EDGE[e]) !== want.has(e),
      ),
    );
  }
  // 노란 네모: 코너 블럭과 그 옆 엣지 블럭 둘이 위를 본다
  for (const m of text.matchAll(/네모를 ((?:앞|뒤)-(?:왼쪽|오른쪽))에/g)) {
    const corner = m[1] as keyof typeof CORNER;
    const spots = [CORNER[corner], ...CORNER_EDGES[corner].map((e) => EDGE[e])];
    add(m[0], (s) => spots.every((i) => look(s).up(i)));
  }
  // 가로줄 방향
  for (const m of text.matchAll(/가로줄을 (왼쪽-오른쪽|앞-뒤)으?로/g)) {
    const [on, off] =
      m[1] === "왼쪽-오른쪽"
        ? [
            [3, 5],
            [1, 7],
          ]
        : [
            [1, 7],
            [3, 5],
          ];
    add(
      m[0],
      (s) => on.every((i) => look(s).up(i)) && off.every((i) => !look(s).up(i)),
    );
  }
  // 윗줄 셋이 노란 옆면
  for (const m of text.matchAll(
    /윗줄 셋이 노란 옆면을 (앞|뒤|왼쪽|오른쪽)(?:(?:과|와) (앞|뒤|왼쪽|오른쪽))?에/g,
  )) {
    const sides = [m[1], m[2]].filter((x): x is Side => !!x);
    add(m[0], (s) => sides.every((x) => look(s).row(SIDE_FACE[x]) === "###"));
  }
  // 노란 스티커 둘이 양 끝에 있는 옆면
  for (const m of text.matchAll(
    /(?:노란 스티커 둘이 나란한|윗줄 양 끝이 노란) 옆면을 (앞|뒤|왼쪽|오른쪽)에/g,
  )) {
    const side = m[1] as Side;
    add(m[0], (s) => look(s).row(SIDE_FACE[side]) === "#.#");
  }
  for (const m of text.matchAll(
    /노란 스티커가 둘씩 있는 옆면을 (앞|뒤|왼쪽|오른쪽)(?:과|와) (앞|뒤|왼쪽|오른쪽)에/g,
  )) {
    const sides = [m[1], m[2]] as Side[];
    add(m[0], (s) =>
      sides.every(
        (x) => look(s).row(SIDE_FACE[x]).replaceAll(".", "").length === 2,
      ),
    );
  }
  // 옆면 윗줄 꼴
  for (const m of text.matchAll(
    new RegExp(
      `(${FACES}) 윗줄(?:은|이)? (셋이 다|셋 다|가운데만|양 끝이|양 끝과)`,
      "g",
    ),
  )) {
    const face = m[1] as Face;
    const want =
      m[2] === "가운데만" ? ".#." : m[2]?.startsWith("양 끝") ? "#.#" : "###";
    add(m[0], (s) => look(s).row(face) === want);
  }
  for (const m of text.matchAll(
    new RegExp(
      `(${FACES}) 윗줄의? (왼쪽|오른쪽|앞쪽|뒤쪽|왼쪽 면 쪽|오른쪽 면 쪽|앞면 쪽|뒷면 쪽) 두 스티커가 노(?:래|랗)`,
      "g",
    ),
  )) {
    const face = m[1] as Face;
    const want = TWO[face][m[2] as string];
    add(m[0], (s) => want !== undefined && look(s).row(face) === want);
  }
  for (const m of text.matchAll(
    new RegExp(`(${FACES})(?:과|와) (${FACES}) 윗줄 가운데 스티커가 노래`, "g"),
  )) {
    const faces = [m[1], m[2]] as Face[];
    add(m[0], (s) => faces.every((f) => look(s).row(f) === ".#."));
  }
  // 한쪽 끝 스티커 하나만 노람(「앞면 윗줄 오른쪽 끝만」)
  for (const m of text.matchAll(
    new RegExp(
      `(${FACES}) 윗줄의? (왼쪽|오른쪽|앞쪽|뒤쪽|왼쪽 면 쪽|오른쪽 면 쪽) 끝만 노(?:래|랗)`,
      "g",
    ),
  )) {
    const face = m[1] as Face;
    const two = TWO[face][m[2] as string];
    // 두 스티커 꼴(「##.」)에서 가운데를 뺀 것이 그쪽 끝 하나
    const want =
      two === undefined
        ? undefined
        : `${two[0] === "#" ? "#" : "."}.${two[2] === "#" ? "#" : "."}`;
    add(m[0], (s) => want !== undefined && look(s).row(face) === want);
  }
  return out;
}
