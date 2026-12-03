//! 큐브 계산 코어(docs/52 4절 「권하는 구조」의 코어, 5절 2단계).
//!
//! 사이트 TypeScript 엔진을 그대로 옮겼다. 같은 입력이면 같은 결과를 내야 하고, `fixtures/*.json`(사이트 엔진이 만든
//! 공통 시험 자료)으로 양쪽이 같은지 본다.
//!
//! | 모듈 | 옮긴 원본 |
//! |---|---|
//! | [`rng`] | `packages/engine/src/rng.ts`(mulberry32) |
//! | [`topology`]·[`state`]·[`notation`]·[`groups`] | `packages/cube-engine`(스티커 순열·방향, 표기, 맞춤 판정, 조각 묶음) |
//! | [`solver`] | `packages/cube-solver`(조각 표현, 2×2 거리표, 3×3 2단계 해법) |
//! | [`scramble`] | `packages/cube-scramble`(대회 규칙 섞기) |
//! | [`picture`] | `packages/cube-scramble/src/picture.ts`·`scramblePicture333`(그림 큐브 가운데 돌리기 공식·섞기) |
//! | [`judge`]·[`spot`] | `apps/web/src/cube/learn/judge.ts`·`algs/check.ts`·`algs/spot.ts`·`mini/hint-pick.ts`(OLL·PLL 알아보기) |
//! | [`tier`] | `apps/web/src/cube/timer/stats.ts`·`tiers/rank.ts`·`tiers/table.ts` |
//! | [`summary`] | 웹 `mini/store.ts` `summarize`(Cubie 기록 창 요약: 최고·평균·5번·12번 평균) |
//! | [`replay`] | `apps/web/src/cube/records.ts`·`replay-player.ts`(다시 보기·구간 기록 글) |
//! | [`keys`] | `apps/web/src/cube/input/`(키 배치·해석기: 키 → 수·명령), 키캡 줄은 `keys/move-keys.ts`·`keys/reach.ts` |
//! | [`progress`]·[`combo`]·[`session`] | `packages/cube-engine/src/solve-progress.ts`(조각 점수·이정표·흐름 진행 칸), 웹 `flow/combo.ts`·`solve-session.ts`(Cubie 미니의 한 판: 기록 칸) |
//! | [`hero`]·[`hero_show`] | 웹 `hero/methods.ts`(홈 시연 해법 표·첫 면 색 고르기)·`hero/present.ts`·`hero/loop.ts`·`piece-marks.ts`(보여 주기 변환·연출 걸음) |
//! | [`taught`] | `packages/cube-ai` `taught.ts`(배우는 방식 2×2·3×3 초보자, 홈 시연) |
//! | [`roux_zz`] | `packages/cube-ai` `methods-roux-zz.ts`·`piece-search.ts`(루·ZZ, 홈 시연) |
//! | [`yau`] | 웹 `cube/learn/yau-solve.ts`·`yau-hero.ts`와 쓰는 단원 길(`beginner-path.ts`·`big-path.ts`·`big-solve.ts`·`yau-path.ts`, 홈 시연 4×4 야우) |
//! | [`path222`] | 웹 `cube/learn/beginner-path-222.ts`·`beginner-222-hero.ts`(2×2 처음 맞추기 강의 길, 홈 시연 「처음 맞추기 해법」) |
//! | [`reduction`]·[`big`] | `packages/cube-reduction`(축소법 네 단계)·`packages/cube-ai` `big.ts`(축소 뒤 3×3 사람 해법, 홈 시연 4×4~7×7) |
//! | [`human`]·[`hint`] | `packages/cube-ai`(`solveCfop`·`solveAdvanced2`와 그 단계·탐색), 웹 `mini/hint-pick.ts`(공식 보기 고르기) |
//! | [`mask`] | `packages/cube-engine/src/mask.ts`·웹 `learn/judge.ts` `maskFor`(공식 연습 가리기) |
//! | [`drill`] | (Cubie만) 상황 반복 연습: 공식 연습 단계의 상황 하나를 섞기마다 새로 만들고 자유롭게 맞춘다(docs/47 16-52) |
//! | [`practice`] | 웹 `practice/`(단계·키 비용·공식 고르기·출제·문제·따라 치기 판정·한 판·진행기)와 `mini/practice.ts`(메뉴 단계) |
//!
//! [`data`]·[`keymap_data`]·[`human_data`]·[`practice_data`]는 사이트 자료(공식 상황·티어 표·키 배치)에서 만든 파일이라 손으로 고치지 않는다.

#[rustfmt::skip]
pub mod data;
pub mod big;
pub mod combo;
pub mod drill;
pub mod groups;
pub mod hero;
pub mod hero_show;
pub mod hint;
pub mod human;
#[rustfmt::skip]
pub mod human_data;
pub mod judge;
#[rustfmt::skip]
pub mod keymap_data;
pub mod keys;
pub mod mask;
pub mod notation;
pub mod path222;
pub mod picture;
pub mod practice;
#[rustfmt::skip]
pub mod practice_data;
pub mod progress;
pub mod reduction;
pub mod replay;
pub mod rng;
pub mod roux_zz;
pub mod scramble;
pub mod session;
pub mod solver;
pub mod spot;
pub mod state;
pub mod summary;
pub mod taught;
pub mod tier;
pub mod topology;
pub mod yau;

pub use notation::{format_moves, parse_moves, CubeMove, NotationError};
pub use state::{apply_moves, is_solved, solved_cube, State};
