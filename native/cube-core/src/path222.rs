//! 2×2 처음 맞추기 강의 경우별 정해진 길(홈 시연 「처음 맞추기 해법」 `2-algs`, 사이트 `beginner-222-hero.ts`
//! `solve222Human`).
//!
//! 첫 층(흰 면 위, 기준 코너를 정해 코너 돌리기 `R' D' R D`) → 뒤집기 z2 → 윗면(윗면 공식 수네 되풀이) → 위 층 자리
//! (위 층 코너 바꾸기 A퍼뮤 되풀이). 탐색하지 않고 모양만 보고 경우를 골라 결정적이다.
//!
//! 옮긴 원본(웹 `apps/web/src/cube/learn/`):
//! - `beginner-path-222.ts`: 단계마다 다음 한 걸음(`nextStep222`의 첫 층·윗면·위 층 자리), `solve222`
//! - `beginner-222-hero.ts`: 시연이 읽는 사람 해법 꼴(걸음마다 살피는 자리, z2는 첫 층 끝, 쥐는 수와 공식 이음매만 합치기)
//!
//! 사이트와 같은지는 공통 시험 자료 `fixtures/hero-show.json`으로 본다.

use crate::human::{merge_marked, HumanSolve, SolveError, SolveStage, StageName};
use crate::notation::{format_move, parse_moves, CubeMove};
use crate::state::{apply_alg, face_colors, is_solved, State};

type R<T> = Result<T, SolveError>;

// ── 공식(사이트 `beginner-path.ts`·`beginner-path-222.ts`) ─────────

/// 코너 돌리기
const TWIST: &str = "R' D' R D";
/// 코너 돌리기를 거꾸로
const TWIST_BACK: &str = "D' R' D R";
/// 윗면 공식(수네)
const TOP_FACE: &str = "R U R' U R U2 R'";
/// 윗면 공식을 거꾸로
const TOP_FACE_BACK: &str = "R U2 R' U' R U' R'";
/// 위 층 코너 바꾸기(A퍼뮤)
const TOP_SWAP: &str = "R' F R' B2 R F' R' B2 R2";

// ── 면·스티커 ─────────────────────────────────────────

const U: u8 = 0;
const RR: u8 = 1;
const F: u8 = 2;
const D: u8 = 3;
const L: u8 = 4;
const B: u8 = 5;
const OPP: [u8; 6] = [D, L, B, U, RR, F];

const WHITE: u8 = 0;
const YELLOW: u8 = 3;

/// 맞은편 색(흰0 빨1 초2 노3 주4 파5)
fn opp_color(c: u8) -> u8 {
    (c + 3) % 6
}

/// 2×2 코너 자리마다 스티커 번호(엔진 조각 차례: UBL UBR UFL UFR DFR DBR DFL DBL)
const CORNERS: [[usize; 3]; 8] = [
    [0, 16, 21],
    [1, 5, 20],
    [2, 8, 17],
    [3, 4, 9],
    [6, 11, 13],
    [7, 15, 22],
    [10, 12, 19],
    [14, 18, 23],
];
const UFR: usize = 3;
const UFL: usize = 2;
const UBR: usize = 1;

fn face_of(i: usize) -> u8 {
    (i / 4) as u8
}

const Y4: [&str; 4] = ["", "y", "y'", "y2"];
const D4: [&str; 4] = ["", "D", "D'", "D2"];
const U4: [&str; 4] = ["", "U", "U'", "U2"];

const WHITE_CORNERS: [[u8; 3]; 4] = [[WHITE, 2, 1], [WHITE, 1, 5], [WHITE, 5, 4], [WHITE, 4, 2]];

fn play(s: &State, alg: &str) -> State {
    if alg.trim().is_empty() {
        return s.clone();
    }
    apply_alg(2, s, alg).expect("2×2 길 수 표기")
}

/// 빈 글을 빼고 띄어 잇는다(사이트 `join`)
fn join(xs: &[&str]) -> String {
    xs.iter()
        .filter(|x| !x.is_empty())
        .copied()
        .collect::<Vec<_>>()
        .join(" ")
}

fn reps(alg: &str, k: usize) -> String {
    vec![alg; k].join(" ")
}

fn first_turn<'a>(s: &State, turns: &[&'a str], ok: impl Fn(&State) -> bool) -> R<&'a str> {
    turns
        .iter()
        .copied()
        .find(|x| ok(&play(s, x)))
        .ok_or(SolveError("쥘 방향을 찾지 못했다"))
}

/// 자리 하나의 (색, 그 색 스티커가 보는 면), 스티커 차례대로
fn corner_at(col: &[u8], slot: usize) -> [(u8, u8); 3] {
    CORNERS[slot].map(|i| (col[i], face_of(i)))
}

fn color_face(col: &[u8], slot: usize, color: u8) -> Option<u8> {
    corner_at(col, slot)
        .iter()
        .find(|(c, _)| *c == color)
        .map(|(_, f)| *f)
}

/// 색 묶음(코너 하나)이 든 자리
fn slot_of(col: &[u8], colors: &[u8; 3]) -> usize {
    let mut want = *colors;
    want.sort_unstable();
    CORNERS
        .iter()
        .position(|st| {
            let mut got = st.map(|i| col[i]);
            got.sort_unstable();
            got == want
        })
        .expect("코너가 어디에도 없다")
}

/// 면 묶음(비트)
fn mask(faces: &[u8]) -> u8 {
    faces.iter().fold(0, |m, &f| m | (1 << f))
}

fn faces_at(slot: usize) -> u8 {
    mask(&CORNERS[slot].map(face_of))
}

/// 코너 하나가 정하는 면 색(면 → 색, 맞은편 면은 맞은편 색)
type Frame = [u8; 6];
fn frame_from(col: &[u8], slot: usize) -> Frame {
    let mut f = [0u8; 6];
    for (c, face) in corner_at(col, slot) {
        f[face as usize] = c;
        f[OPP[face as usize] as usize] = opp_color(c);
    }
    f
}

fn center_of(f: &Frame, color: u8) -> u8 {
    f.iter().position(|&c| c == color).expect("면 색") as u8
}

/// 조각이 제자리·바른 방향
fn corner_ok(col: &[u8], f: &Frame, colors: &[u8; 3]) -> bool {
    corner_at(col, slot_of(col, colors))
        .iter()
        .all(|&(c, face)| center_of(f, c) == face)
}

// ── 걸음 ─────────────────────────────────────────────

/// 한 걸음: 쥐는 수와 공식(사이트 `Path222Step`의 `hold`·`alg`)
struct Step {
    hold: String,
    alg: String,
}

impl Step {
    fn new(hold: &str, alg: String) -> Self {
        Step {
            hold: hold.to_string(),
            alg,
        }
    }

    fn moves(&self) -> String {
        join(&[&self.hold, &self.alg])
    }
}

/// 경우마다 공식과 횟수(사이트 `PATH_222_STAGES`)
fn case_alg(id: &str) -> String {
    let (alg, times) = match id {
        "bottom-right" | "stuck" => (TWIST, 1),
        "bottom-front" => (TWIST_BACK, 1),
        "bottom-down" => (TWIST, 3),
        "slot-right" => (TWIST, 2),
        "slot-front" => (TWIST_BACK, 2),
        "one-front" | "none" | "two" => (TOP_FACE, 1),
        "one-right" => (TOP_FACE_BACK, 1),
        "none-sides" => (TOP_FACE, 2),
        _ => unreachable!("경우 없음: {id}"),
    };
    reps(alg, times)
}

/// 흰색이 위를 보는 위 층 코너의 색
fn white_up_corners(col: &[u8]) -> Vec<[u8; 3]> {
    (0..4)
        .filter(|&k| color_face(col, k, WHITE) == Some(U))
        .map(|k| corner_at(col, k).map(|(c, _)| c))
        .collect()
}

/// 첫 층의 기준 코너: 흰색이 위를 보는 위 층 코너 가운데 맞은 코너가 가장 많은 것(같으면 색 차례)
fn pick_reference(col: &[u8]) -> Option<[u8; 3]> {
    let mut cand = white_up_corners(col);
    cand.sort_by_key(|c| {
        let mut s = *c;
        s.sort_unstable();
        s
    });
    let mut best = None;
    let mut best_count = -1i32;
    for r in cand {
        let f = frame_from(col, slot_of(col, &r));
        let n = WHITE_CORNERS
            .iter()
            .filter(|cc| corner_ok(col, &f, cc))
            .count() as i32;
        if n > best_count {
            best = Some(r);
            best_count = n;
        }
    }
    best
}

/// 아래 층 흰 코너를 앞-오른쪽 아래에 두었을 때 흰색이 보는 쪽
fn bottom_case(col: &[u8], cc: &[u8; 3]) -> &'static str {
    match color_face(col, slot_of(col, cc), WHITE) {
        Some(RR) => "bottom-right",
        Some(F) => "bottom-front",
        _ => "bottom-down",
    }
}

fn first_layer_next(s: &State) -> R<Option<Step>> {
    let col = face_colors(2, s);
    let low_of = |c: &[u8]| -> Vec<[u8; 3]> {
        WHITE_CORNERS
            .iter()
            .copied()
            .filter(|cc| faces_at(slot_of(c, cc)) & (1 << D) != 0)
            .collect()
    };
    let at = |t: &State, cc: &[u8; 3], faces: &[u8]| {
        faces_at(slot_of(&face_colors(2, t), cc)) == mask(faces)
    };
    let Some(reference) = pick_reference(&col) else {
        // 기준이 아직 없다: 아래 층 흰 코너 하나를 앞-오른쪽 아래로 옮겨 올리면 그것이 기준
        let low = low_of(&col);
        if let Some(cc) = low.first() {
            let d = first_turn(s, &D4, |t| at(t, cc, &[D, F, RR]))?;
            let id = bottom_case(&face_colors(2, &play(s, d)), cc);
            return Ok(Some(Step::new(d, case_alg(id))));
        }
        let cc = WHITE_CORNERS[0];
        let y = first_turn(s, &Y4, |t| at(t, &cc, &[U, F, RR]))?;
        let w = color_face(&face_colors(2, &play(s, y)), UFR, WHITE);
        let alg = if w == Some(RR) {
            reps(TWIST, 2)
        } else {
            reps(TWIST_BACK, 2)
        };
        return Ok(Some(Step::new(y, alg)));
    };
    let frame_in = |t: &State| {
        let c = face_colors(2, t);
        frame_from(&c, slot_of(&c, &reference))
    };
    let f = frame_in(s);
    let todo: Vec<[u8; 3]> = WHITE_CORNERS
        .iter()
        .copied()
        .filter(|cc| !corner_ok(&col, &f, cc))
        .collect();
    if todo.is_empty() {
        return Ok(None);
    }
    let low: Vec<[u8; 3]> = low_of(&col)
        .into_iter()
        .filter(|cc| todo.contains(cc))
        .collect();
    let cc = if low.is_empty() { todo[0] } else { low[0] };
    let home_at_fr = |t: &State| {
        let tf = frame_in(t);
        mask(&[center_of(&tf, cc[1]), center_of(&tf, cc[2])]) == mask(&[F, RR])
    };
    let place = faces_at(slot_of(&col, &cc));
    if place & (1 << D) != 0 {
        let y = first_turn(s, &Y4, home_at_fr)?;
        let d = first_turn(&play(s, y), &D4, |t| at(t, &cc, &[D, F, RR]))?;
        let hold = join(&[y, d]);
        let id = bottom_case(&face_colors(2, &play(s, &hold)), &cc);
        return Ok(Some(Step::new(&hold, case_alg(id))));
    }
    let home = place == mask(&[U, center_of(&f, cc[1]), center_of(&f, cc[2])]);
    if home {
        let y = first_turn(s, &Y4, home_at_fr)?;
        let w = color_face(&face_colors(2, &play(s, y)), UFR, WHITE);
        let id = if w == Some(RR) {
            "slot-right"
        } else {
            "slot-front"
        };
        return Ok(Some(Step::new(y, case_alg(id))));
    }
    let y = first_turn(s, &Y4, |t| at(t, &cc, &[U, F, RR]))?;
    Ok(Some(Step::new(y, case_alg("stuck"))))
}

/// 위 층 코너마다 노란색이 보는 면(자리 차례: 0 UBL, 1 UBR, 2 UFL, 3 UFR)
fn yellow_faces(s: &State) -> [Option<u8>; 4] {
    let col = face_colors(2, s);
    [0, 1, 2, 3].map(|k| color_face(&col, k, YELLOW))
}

fn top_face_next(s: &State) -> R<Option<Step>> {
    let n = yellow_faces(s).iter().filter(|&&f| f == Some(U)).count();
    if n == 4 {
        return Ok(None);
    }
    if n == 1 {
        let u = first_turn(s, &U4, |t| yellow_faces(t)[UFL] == Some(U))?;
        if yellow_faces(&play(s, u))[UFR] == Some(F) {
            return Ok(Some(Step::new(u, case_alg("one-front"))));
        }
        let u2 = first_turn(s, &U4, |t| yellow_faces(t)[UBR] == Some(U))?;
        return Ok(Some(Step::new(u2, case_alg("one-right"))));
    }
    if n == 0 {
        let sides = |t: &State| {
            let y = yellow_faces(t);
            y[0] == Some(L) && y[2] == Some(L) && y[1] == Some(RR) && y[3] == Some(RR)
        };
        if let Ok(u) = first_turn(s, &U4, sides) {
            return Ok(Some(Step::new(u, case_alg("none-sides"))));
        }
        let left = |t: &State| {
            let y = yellow_faces(t);
            y[0] == Some(L) && y[2] == Some(L)
        };
        let u = first_turn(s, &U4, left)?;
        return Ok(Some(Step::new(u, case_alg("none"))));
    }
    let u = first_turn(s, &U4, |t| yellow_faces(t)[UFL] == Some(F))?;
    Ok(Some(Step::new(u, case_alg("two"))))
}

/// 위 층에서 바른 짝(옆면 윗줄 두 칸이 같은 색)인 면(F R B L 차례)
fn paired_faces(s: &State) -> Vec<u8> {
    let col = face_colors(2, s);
    [(F, 8, 9), (RR, 4, 5), (B, 20, 21), (L, 16, 17)]
        .iter()
        .filter(|(_, a, b)| col[*a] == col[*b])
        .map(|(f, _, _)| *f)
        .collect()
}

fn top_layer_next(s: &State) -> R<Option<Step>> {
    if is_solved(2, s) {
        return Ok(None);
    }
    let p = paired_faces(s);
    match p.len() {
        4 => {
            let u = first_turn(s, &U4, |t| is_solved(2, t))
                .map_err(|_| SolveError("윗면 돌리기로 맞지 않는다"))?;
            Ok(Some(Step::new(u, String::new())))
        }
        1 => {
            let u = first_turn(s, &U4, |t| paired_faces(t).contains(&B))?;
            Ok(Some(Step::new(u, TOP_SWAP.to_string())))
        }
        0 => Ok(Some(Step::new("", TOP_SWAP.to_string()))),
        _ => Err(SolveError("바른 짝이 두세 면이다")),
    }
}

#[derive(Clone, Copy)]
enum Stage {
    FirstLayer,
    TopFace,
    TopLayer,
}

/// 그 단계를 규칙대로 끝까지(사이트 `runStage222`, 걸음 열 개를 넘으면 실패)
fn run_stage(stage: Stage, s: &State) -> R<(State, Vec<Step>)> {
    let mut steps = vec![];
    let mut state = s.clone();
    loop {
        let next = match stage {
            Stage::FirstLayer => first_layer_next(&state)?,
            Stage::TopFace => top_face_next(&state)?,
            Stage::TopLayer => top_layer_next(&state)?,
        };
        let Some(st) = next else {
            return Ok((state, steps));
        };
        state = play(&state, &st.moves());
        steps.push(st);
        if steps.len() > 10 {
            return Err(SolveError("2×2 처음 맞추기 단계가 끝나지 않는다"));
        }
    }
}

fn parse(text: &str) -> Vec<CubeMove> {
    parse_moves(2, text).expect("2×2 길 수 표기")
}

/// 걸음 하나의 수(사이트 `stepTokens`): 쥐는 수 + 공식 그대로, 쥐는 수 끝과 공식 첫 수가 같은 층이면 그 둘만 합친다
fn step_tokens(st: &Step) -> Vec<String> {
    let hold = parse(&st.hold);
    let alg = parse(&st.alg);
    let seam: Vec<(CubeMove, bool)> = hold
        .last()
        .into_iter()
        .chain(alg.first())
        .map(|&m| (m, false))
        .collect();
    let mut out: Vec<CubeMove> = hold[..hold.len().saturating_sub(1)].to_vec();
    out.extend(merge_marked(&seam, false).into_iter().map(|(m, _)| m));
    out.extend(alg.iter().skip(1));
    out.iter().map(|m| format_move(2, m)).collect()
}

/// 홈 시연 2×2 처음 맞추기(사이트 `solve222Human`): 첫 층 → 윗면 → 위 층 자리, 걸음마다 살피는 자리
pub fn solve_222_beginner_human(state: &State) -> R<HumanSolve> {
    let (s1, first) = run_stage(Stage::FirstLayer, state)?;
    let (s2, top) = run_stage(Stage::TopFace, &play(&s1, "z2"))?;
    let (_, layer) = run_stage(Stage::TopLayer, &s2)?;
    let mut first: Vec<Vec<String>> = first.iter().map(step_tokens).collect();
    // 강은 윗면 단계 앞에 z2를 둔다: 첫 층 마지막 걸음 끝으로 옮긴다
    match first.last_mut() {
        Some(last) => last.push("z2".into()),
        None => first.push(vec!["z2".into()]),
    }
    let groups = [
        (StageName::FirstLayer, first),
        (StageName::TopFace, top.iter().map(step_tokens).collect()),
        (StageName::TopLayer, layer.iter().map(step_tokens).collect()),
    ];
    let mut moves: Vec<String> = vec![];
    let mut stages = vec![];
    let mut looks = vec![];
    for (name, steps) in groups {
        let start = moves.len();
        for t in steps {
            if t.is_empty() {
                continue;
            }
            if moves.len() > start {
                looks.push(moves.len());
            }
            moves.extend(t);
        }
        stages.push(SolveStage {
            name,
            start,
            end: moves.len(),
        });
    }
    Ok(HumanSolve {
        moves,
        stages,
        looks,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hero_show::hero_scramble;
    use crate::rng::Rng;

    #[test]
    fn solves_hero_scrambles_with_lesson_algs_only() {
        // 사이트 `ai-algs-match-picks.test.ts`와 같은 확인: 끝까지 맞추고, 윗면은 수네·그 거꾸로, 위 층 자리는 A퍼뮤만
        for seed in 1..=24u32 {
            let mut rng = Rng::new(seed);
            let (_, _, state) = hero_scramble(2, &mut || rng.next_float());
            let r = solve_222_beginner_human(&state).expect("2×2 처음 맞추기");
            let end = apply_alg(2, &state, &r.moves.join(" ")).expect("수");
            assert!(is_solved(2, &end), "씨앗 {seed}");
            let names: Vec<_> = r.stages.iter().map(|s| s.name).collect();
            assert_eq!(
                names,
                [
                    StageName::FirstLayer,
                    StageName::TopFace,
                    StageName::TopLayer
                ]
            );
            let face = r.stages[1];
            let mut cuts = vec![face.start];
            cuts.extend(r.looks.iter().filter(|&&l| l > face.start && l < face.end));
            cuts.push(face.end);
            for w in cuts.windows(2) {
                let step = &r.moves[w[0]..w[1]];
                let body = if step.first().is_some_and(|m| m.starts_with('U')) {
                    &step[1..]
                } else {
                    step
                };
                let body = body.join(" ");
                assert!(
                    [
                        TOP_FACE.to_string(),
                        reps(TOP_FACE, 2),
                        TOP_FACE_BACK.to_string()
                    ]
                    .contains(&body),
                    "씨앗 {seed} 윗면 {body}"
                );
            }
        }
    }
}
