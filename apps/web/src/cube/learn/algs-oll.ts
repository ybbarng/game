// OLL(Orientation of the Last Layer, 윗면 한 색 만들기) 57 상황.
// 수순 확인: 번호(1~57)·모양 묶음 분류는 2026-11-04 기억으로 옮겼고, 2026-11-29 CubeSkills 「OLL Algorithms」
//   (Feliks Zemdegs·Andy Klise, https://www.cubeskills.com/uploads/pdf/tutorials/oll-algorithms.pdf) 표와 대조해
//   번호·묶음이 같음을 확인했다. 다른 점은 하나: CubeSkills는 번개 여섯(7·8·11·12·39·40)을 한 묶음으로 두고 여기서는
//   작은 번개·큰 번개로 나눴다. 공식 자체의 대조는 아직 눈으로만 했고, 엔진 확인은 docs/57 구현 첫 걸음이다.
//   공식이 맞는지는 oll.test.ts가 시뮬레이터로 확인한다(F2L을 지키고 57 상황이 서로 다름). 묶음 이름과 설명(note)은 우리말로 새로 썼다.
// 상황 만드는 공식이 따로 없으면 대표 공식의 거꾸로를 쓴다(docs/47 2-3).
import type { AlgCase } from "./types";

const oll = (
  n: number,
  group: string,
  name: string,
  algs: string[],
  note?: string,
): AlgCase => ({
  id: `oll-${n}`,
  set: "oll",
  name: `OLL ${n} ${name}`,
  group,
  algs,
  ...(note === undefined ? {} : { note }),
});

/** 모양 묶음. 키는 group 값, 값은 화면에 보일 설명 */
export const OLL_GROUPS = {
  dot: "점: 윗면 엣지가 하나도 노랗지 않음",
  ocll: "십자: 엣지 블럭은 다 노랗고 코너 블럭만 남음",
  "edges-only": "코너 블럭은 다 노랗고 엣지 블럭만 남음",
  square: "네모",
  "small-lightning": "작은 번개",
  fish: "물고기",
  knight: "기사(말 모양)",
  awkward: "어색한 모양",
  p: "P 모양",
  t: "T 모양",
  c: "C 모양",
  w: "W 모양",
  "big-lightning": "큰 번개",
  "small-l": "작은 L",
  i: "I 모양(가로줄)",
} as const;

export const OLL_CASES: AlgCase[] = [
  oll(1, "dot", "점·옆줄 둘", ["R U2 R2 F R F' U2 R' F R F'"]),
  oll(2, "dot", "점·옆줄 하나", [
    "r U r' U2 r U2 R' U2 R U' r'",
    "F R U R' U' F' f R U R' U' f'",
  ]),
  oll(3, "dot", "점·왼쪽 앞 코너", [
    "r' R2 U R' U r U2 r' U M'",
    "f R U R' U' f' U' F R U R' U' F'",
  ]),
  oll(4, "dot", "점·오른쪽 앞 코너", [
    "M U' r U2 r' U' R U' R' M'",
    "f R U R' U' f' U F R U R' U' F'",
  ]),
  oll(5, "square", "네모 왼쪽", ["l' U2 L U L' U l"]),
  oll(6, "square", "네모 오른쪽", ["r U2 R' U' R U' r'"]),
  oll(7, "small-lightning", "작은 번개 왼쪽", ["r U R' U R U2 r'"]),
  oll(8, "small-lightning", "작은 번개 오른쪽", ["l' U' L U' L' U2 l"]),
  oll(9, "fish", "물고기 왼쪽", ["R U R' U' R' F R2 U R' U' F'"]),
  oll(10, "fish", "물고기 오른쪽", ["R U R' U R' F R F' R U2 R'"]),
  oll(11, "small-lightning", "작은 번개 왼쪽 2", [
    "r U R' U R' F R F' R U2 r'",
  ]),
  oll(12, "small-lightning", "작은 번개 오른쪽 2", [
    "M' R' U' R U' R' U2 R U' M",
  ]),
  oll(13, "knight", "기사 1", ["F U R U' R2 F' R U R U' R'"]),
  oll(14, "knight", "기사 2", ["R' F R U R' F' R F U' F'"]),
  oll(15, "knight", "기사 3", ["l' U' l L' U' L U l' U l"]),
  oll(16, "knight", "기사 4", ["r U r' R U R' U' r U' r'"]),
  oll(17, "dot", "점·대각 코너", [
    "F R' F' R2 r' U R U' R' U' M'",
    "R U R' U R' F R F' U2 R' F R F'",
  ]),
  oll(18, "dot", "점·뒤 코너 둘", ["r U R' U R U2 r2 U' R U' R' U2 r"]),
  oll(19, "dot", "점·화살촉", ["r' R U R U R' U' M' R' F R F'"]),
  oll(
    20,
    "dot",
    "점·코너 다 노랑",
    ["r U R' U' M2 U R U' R' U' M'"],
    "코너 넷이 다 노랗고 엣지 넷이 모두 뒤집힌 「X」 모양",
  ),
  oll(
    21,
    "ocll",
    "H",
    ["R U2 R' U' R U R' U' R U' R'"],
    "앞과 뒤 옆면에 노란 스티커가 둘씩 마주 봐요.",
  ),
  oll(
    22,
    "ocll",
    "파이(Pi)",
    ["R U2 R2 U' R2 U' R2 U2 R"],
    "왼쪽 옆면에 나란히 선 노란 스티커 둘, 오른쪽 두 코너 블럭의 노랑은 앞과 뒤를 봐요.",
  ),
  oll(
    23,
    "ocll",
    "U",
    ["R2 D' R U2 R' D R U2 R"],
    "윗면 노랑이 앞쪽 두 코너 블럭에, 뒤 옆면에 나란히 선 노란 스티커 둘(U자 모양)",
  ),
  oll(24, "ocll", "T(크로스 T)", ["r U R' U' r' F R F'"]),
  oll(25, "ocll", "나비넥타이(L)", ["F' r U R' U' r' F R"]),
  oll(
    26,
    "ocll",
    "안티수네",
    ["R U2 R' U' R U' R'"],
    "위를 보는 노란 코너 하나가 오른쪽 뒤, 왼쪽 앞 코너 블럭의 노랑은 앞을 봄",
  ),
  oll(
    27,
    "ocll",
    "수네",
    ["R U R' U R U2 R'"],
    "위를 보는 노란 코너 하나가 왼쪽 앞, 오른쪽 앞 코너 블럭의 노랑은 앞을 봄",
  ),
  oll(28, "edges-only", "화살표", ["r U R' U' M U R U' R'"]),
  oll(29, "awkward", "어색한 1", ["R U R' U' R U' R' F' U' F R U R'"]),
  oll(30, "awkward", "어색한 2", ["F R' F R2 U' R' U' R U R' F2"]),
  oll(31, "p", "P 거꾸로", ["R' U' F U R U' R' F' R"]),
  oll(32, "p", "P", ["L U F' U' L' U L F L'"]),
  oll(33, "t", "T 1", ["R U R' U' R' F R F'"]),
  oll(34, "c", "C 1", ["R U R2 U' R' F R U R U' F'"]),
  oll(35, "fish", "물고기 3", ["R U2 R2 F R F' R U2 R'"]),
  oll(36, "w", "W 1", ["L' U' L U' L' U L U L F' L' F"]),
  oll(37, "fish", "물고기 4", ["F R' F' R U R U' R'"]),
  oll(38, "w", "W 2", ["R U R' U R U' R' U' R' F R F'"]),
  oll(39, "big-lightning", "큰 번개 1", ["L F' L' U' L U F U' L'"]),
  oll(40, "big-lightning", "큰 번개 2", ["R' F R U R' U' F' U R"]),
  oll(41, "awkward", "어색한 3", ["R U R' U R U2 R' F R U R' U' F'"]),
  oll(42, "awkward", "어색한 4", ["R' U' R U' R' U2 R F R U R' U' F'"]),
  oll(43, "p", "P 2", ["F' U' L' U L F"]),
  oll(44, "p", "P 3", ["F U R U' R' F'"]),
  oll(45, "t", "T 2", ["F R U R' U' F'"]),
  oll(46, "c", "C 2", ["R' U' R' F R F' U R"]),
  oll(47, "small-l", "작은 L 1", ["R' U' R' F R F' R' F R F' U R"]),
  oll(48, "small-l", "작은 L 2", ["F R U R' U' R U R' U' F'"]),
  oll(49, "small-l", "작은 L 3", ["r U' r2 U r2 U r2 U' r"]),
  oll(50, "small-l", "작은 L 4", ["r' U r2 U' r2 U' r2 U r'"]),
  oll(51, "i", "가로줄 1", ["F U R U' R' U R U' R' F'"]),
  oll(52, "i", "가로줄 2", ["R U R' U R U' B U' B' R'"]),
  oll(53, "small-l", "작은 L 5", ["l' U2 L U L' U' L U L' U l"]),
  oll(54, "small-l", "작은 L 6", ["r U2 R' U' R U R' U' R U' r'"]),
  oll(55, "i", "가로줄 3", ["R' F R U R U' R2 F' R2 U' R' U R U R'"]),
  oll(56, "i", "가로줄 4", ["r' U' r U' R' U R U' R' U R r' U r"]),
  oll(57, "edges-only", "H(엣지 둘 뒤집힘)", ["R U R' U' M' U R U' r'"]),
];
