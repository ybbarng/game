// 시험 자료: F2L 출처 공식 41가지(f2l-teach.test.ts가 쓴다, 제품 묶음에 넣지 않는다. docs/47 16-87).
//
// https://solvethecube.com/algorithms 「F2L」 표(2026-12-14 열어 옮김, 괄호는 뺐다)의 번호와 공식, 그리고 그 공식이 푸는 이
// 사이트 경우 id(경우 id 번호는 이 표 번호와 다르고, 공식 연습 이름 앞 번호와 자료 차례는 이 표 번호다, docs/47 16-88).
// 시험이 공식마다 그 경우를 푸는지, 공식 연습 이름이 이 번호를 쓰는지 엔진으로 본다.
// 강의 풀이(f2l-teach.ts)가 이 공식과 같으면 `same`(앞 윗면 돌리기만 다른 것 포함).
export const F2L_SOURCE: readonly {
  no: number;
  alg: string;
  id: string;
  same: boolean;
}[] = [
  { no: 1, alg: "R U R'", id: "f2l-4", same: true },
  { no: 2, alg: "F' U' F", id: "f2l-3", same: true },
  { no: 3, alg: "U R U' R'", id: "f2l-1", same: true },
  { no: 4, alg: "U' F' U F", id: "f2l-2", same: true },
  { no: 5, alg: "U' R U' R' U R U R'", id: "f2l-14", same: true },
  { no: 6, alg: "U F' U F U' F' U' F", id: "f2l-13", same: true },
  { no: 7, alg: "U' R U R' U R U R'", id: "f2l-10", same: true },
  { no: 8, alg: "U F' U' F U' F' U' F", id: "f2l-9", same: true },
  { no: 9, alg: "d R' U2 R d' R U R'", id: "f2l-12", same: false },
  { no: 10, alg: "U' R U2 R' d R' U' R", id: "f2l-11", same: false },
  { no: 11, alg: "R U' R' U d R' U' R", id: "f2l-16", same: false },
  { no: 12, alg: "F' U F U' d' F U F'", id: "f2l-15", same: false },
  { no: 13, alg: "U F' U2 F U F' U2 F", id: "f2l-8", same: false },
  { no: 14, alg: "U' R U2 R' U' R U2 R'", id: "f2l-7", same: false },
  { no: 15, alg: "U F' U' F U F' U2 F", id: "f2l-6", same: false },
  { no: 16, alg: "U' R U R' U' R U2 R'", id: "f2l-5", same: false },
  { no: 17, alg: "R U2 R' U' R U R'", id: "f2l-17", same: true },
  { no: 18, alg: "F' U2 F U F' U' F", id: "f2l-18", same: true },
  { no: 19, alg: "U R U2 R' U R U' R'", id: "f2l-19", same: true },
  { no: 20, alg: "U' F' U2 F U' F' U F", id: "f2l-20", same: true },
  { no: 21, alg: "U2 R U R' U R U' R'", id: "f2l-21", same: true },
  { no: 22, alg: "U2 F' U' F U' F' U F", id: "f2l-22", same: true },
  { no: 23, alg: "R U R' U' U' R U R' U' R U R'", id: "f2l-23", same: true },
  {
    no: 24,
    alg: "y' R' U' R U U R' U' R U R' U' R",
    id: "f2l-24",
    same: false,
  },
  { no: 25, alg: "U F' U F U F' U2 F", id: "f2l-34", same: false },
  { no: 26, alg: "U' R U' R' U' R U2 R'", id: "f2l-33", same: false },
  { no: 27, alg: "U F' U' F d' F U F'", id: "f2l-36", same: false },
  { no: 28, alg: "U' R U R' d R' U' R", id: "f2l-35", same: false },
  { no: 29, alg: "R U' R' d R' U R", id: "f2l-31", same: false },
  { no: 30, alg: "R U R' U' R U R' U' R U R'", id: "f2l-32", same: true },
  { no: 31, alg: "U R U' R' U' F' U F", id: "f2l-26", same: true },
  { no: 32, alg: "U' F' U F U R U' R'", id: "f2l-25", same: true },
  { no: 33, alg: "F' U F U' F' U F", id: "f2l-28", same: true },
  { no: 34, alg: "R U' R' U R U' R'", id: "f2l-27", same: true },
  { no: 35, alg: "R U R' U' R U R'", id: "f2l-30", same: true },
  { no: 36, alg: "F' U' F U F' U' F", id: "f2l-29", same: false },
  { no: 37, alg: "R U' R' U R U2 R' U R U' R'", id: "f2l-39", same: false },
  { no: 38, alg: "R U' R' U' R U R' U' R U2 R'", id: "f2l-38", same: false },
  {
    no: 39,
    alg: "R U R' U' R U' R' U d R' U' R",
    id: "f2l-41",
    same: false,
  },
  {
    no: 40,
    alg: "R U' R' d R' U' R U' R' U' R",
    id: "f2l-40",
    same: false,
  },
  { no: 41, alg: "R U' R' d R' U2 R U R' U2 R", id: "f2l-37", same: false },
];
