/**
 * 그림 큐브(가운데 방향까지 맞추기, docs/55) 섞기에 쓰는 가운데 돌리기 공식.
 *
 * 공식은 Jaap Scherphuis, 「Rubik's Cube 3x3x3」 해법 1의 8단계 「Orient the face centres」에서 옮겼다
 * (https://www.jaapsch.net/puzzles/cube3.htm, docs/55 6절). 맞춘 큐브에 두면 조각은 모두 제자리이고 가운데만 돈다.
 * - 이웃한 두 면: `R L' F B' U D' R{x} U' D F' B R' L U{y}` → U 가운데 y, R 가운데 x(시계 방향 90° 횟수, x+y는 4의 배수)
 * - 맞은편 두 면: `R L' F2 B2 R L' U{y} R L' F2 B2 R L' D{x}` → U 가운데 y, D 가운데 x(같은 조건)
 * - 한 면 180°: `R L U2 R' L' U R L U2 R' L' U` → U 가운데 180°
 * 다른 면은 큐브를 통째로 돌린 것처럼 면 글자를 바꿔 쓴다(돌리기 방향은 그대로 남는다).
 *
 * Rust 코어 `native/cube-core/src/picture.rs`가 같은 글을 낸다(공통 자료 `picture.json`).
 */

export const PICTURE_FACES = ["U", "R", "F", "D", "L", "B"] as const;
type Face = (typeof PICTURE_FACES)[number];

const NORMAL: Record<Face, readonly [number, number, number]> = {
  U: [0, 1, 0],
  R: [1, 0, 0],
  F: [0, 0, 1],
  D: [0, -1, 0],
  L: [-1, 0, 0],
  B: [0, 0, -1],
};

const ADJACENT_PAIR = "R L' F B' U D' R{x} U' D F' B R' L U{y}";
const OPPOSITE_PAIR = "R L' F2 B2 R L' U{y} R L' F2 B2 R L' D{x}";
const HALF_TURN = "R L U2 R' L' U R L U2 R' L' U";

function faceOf(v: readonly number[]): Face {
  const f = PICTURE_FACES.find((face) =>
    NORMAL[face].every((c, i) => c === v[i]),
  );
  if (!f) throw new Error("면을 찾지 못했다");
  return f;
}

function cross(a: readonly number[], b: readonly number[]): number[] {
  const [a0, a1, a2] = a as [number, number, number];
  const [b0, b1, b2] = b as [number, number, number];
  return [a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0];
}

const neg = (v: readonly number[]) => v.map((c) => -c || 0);

function isOpposite(a: Face, b: Face): boolean {
  return NORMAL[a].every((c, i) => c === -(NORMAL[b][i] as number));
}

/** 처음으로 a와 이웃한 면(면 차례 U R F D L B) */
function firstNeighbor(a: Face): Face {
  return PICTURE_FACES.find((f) => f !== a && !isOpposite(f, a)) as Face;
}

/** 큐브를 통째로 돌려 U가 `up`, R이 `right` 자리로 가게 했을 때의 면 글자 바꿈 */
function relabel(up: Face, right: Face): Record<Face, Face> {
  const u = NORMAL[up];
  const r = NORMAL[right];
  // 맞춘 큐브에서 F = R × U
  const f = cross(r, u);
  return {
    U: up,
    R: right,
    F: faceOf(f),
    D: faceOf(neg(u)),
    L: faceOf(neg(r)),
    B: faceOf(neg(f)),
  };
}

const SUFFIX = ["", "", "2", "'"];

function fill(
  template: string,
  map: Record<Face, Face>,
  x: number,
  y: number,
): string {
  return template
    .replace("{x}", SUFFIX[x] as string)
    .replace("{y}", SUFFIX[y] as string)
    .split(" ")
    .map((t) => map[t[0] as Face] + t.slice(1))
    .join(" ");
}

/** 면 a 가운데를 y, 면 b 가운데를 -y(시계 방향 90° 횟수)만큼 돌리는 공식. y는 1·2·3 */
function pairAlgorithm(a: Face, b: Face, y: number): string {
  const x = (4 - y) % 4;
  if (isOpposite(a, b))
    return fill(OPPOSITE_PAIR, relabel(a, firstNeighbor(a)), x, y);
  return fill(ADJACENT_PAIR, relabel(a, b), x, y);
}

function halfTurnAlgorithm(a: Face): string {
  return fill(HALF_TURN, relabel(a, firstNeighbor(a)), 0, 0);
}

/**
 * 맞춘 3×3에 두면 조각은 모두 제자리이고 가운데만 `turns`만큼 도는 공식(맞춤 없이 이어 붙인 글, 줄이기 전).
 * `turns`는 면 차례 U R F D L B로 시계 방향 90° 횟수(0~3). 합이 홀수면 만들 수 없다(짝 조건).
 *
 * 나누는 차례: ① 홀수인 면을 차례로 둘씩 짝지어 앞 면을 맞추고(뒤 면에는 짝수가 남는다)
 * ② 180°가 남은 면을 둘씩 짝지어 한 번에, ③ 하나 남으면 한 면 180° 공식.
 */
export function centerTwistAlgorithm(turns: readonly number[]): string {
  if (turns.length !== 6) throw new Error("면 여섯의 값이 필요하다");
  const w = turns.map((t) => ((t % 4) + 4) % 4);
  if (w.reduce((s, t) => s + t, 0) % 2 !== 0)
    throw new Error("가운데 돌아간 양의 합이 180°의 배수가 아니다");
  const parts: string[] = [];
  const odd = PICTURE_FACES.filter((_, i) => (w[i] as number) % 2 === 1);
  for (let k = 0; k < odd.length; k += 2) {
    const a = odd[k] as Face;
    const b = odd[k + 1] as Face;
    const ia = PICTURE_FACES.indexOf(a);
    const ib = PICTURE_FACES.indexOf(b);
    const y = w[ia] as number;
    parts.push(pairAlgorithm(a, b, y));
    w[ia] = 0;
    w[ib] = ((w[ib] as number) + y) % 4;
  }
  const half = PICTURE_FACES.filter((_, i) => w[i] === 2);
  for (let k = 0; k + 1 < half.length; k += 2)
    parts.push(pairAlgorithm(half[k] as Face, half[k + 1] as Face, 2));
  if (half.length % 2 === 1) parts.push(halfTurnAlgorithm(half.at(-1) as Face));
  return parts.join(" ");
}

const AXIS_OF: Record<Face, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };

/**
 * 면 돌리기 글 줄이기: 같은 축(U·D, R·L, F·B)이 잇달아 나오면 면마다 합치고(처음 나온 차례로), 0이 되면 지운다.
 * 바뀌지 않을 때까지 되풀이한다. 면 글자 + `''`·`2`·`'` 꼴만 받는다.
 */
export function simplifyFaceTurns(text: string): string {
  let moves = text.split(" ").filter(Boolean);
  for (;;) {
    const out: string[] = [];
    let i = 0;
    while (i < moves.length) {
      const axis = AXIS_OF[(moves[i] as string)[0] as Face];
      const order: Face[] = [];
      const sum = new Map<Face, number>();
      while (
        i < moves.length &&
        AXIS_OF[(moves[i] as string)[0] as Face] === axis
      ) {
        const m = moves[i] as string;
        const f = m[0] as Face;
        const q = m.endsWith("2") ? 2 : m.endsWith("'") ? 3 : 1;
        if (!sum.has(f)) order.push(f);
        sum.set(f, ((sum.get(f) ?? 0) + q) % 4);
        i++;
      }
      for (const f of order) {
        const q = sum.get(f) as number;
        if (q !== 0) out.push(f + (SUFFIX[q] as string));
      }
    }
    if (out.length === moves.length) return out.join(" ");
    moves = out;
  }
}
