//! Cubie 상황 반복 연습(docs/47 16-52). 공식 연습 단계([`crate::practice_data`])의 상황 하나(또는 그 단계 상황을 섞어서)를
//! 섞기 키마다 새로 만들고, 사용자는 공식 강요 없이 자유롭게 돌린다. 상황의 통과 모양([`drill_goal_met`]: 강 판정과 같되
//! 남은 윗면 돌리기를 봐주지 않는다, docs/47 16-84)에 닿으면 통과로 알리고 걸린 시간·수를 낸다. 큐브 맞춘
//! 기록(앱 `SolveRecord`·티어)에는 넣지 않는다. 앱은 연습하는 동안 키를 이 진행기로만 보낸다.
//!
//! 상황 만들기: 쥐기 → 단계가 보지 않는 곳을 흐트러뜨리는 수(아래 「채우기」) → 상황 만들기 수의 큐브 돌리기를 상쇄하는
//! 돌리기 → 상황 만들기(setup, 없으면 흔한 공식의 거꾸로) → 위치만 바꾸는 층 돌리기(고르기 창 「시작 위치를 무작위로」를
//! 켰을 때만, 무작위). 채우기 수는 맞춘 큐브(쥔 방향)에서 그 단계가 보는 것(가리기로 보이는 스티커와 통과 모양이 보는
//! 조각)을 그대로 두는 공식만 쓴다. 상황 만들기는 자리를 옮기는 순열이라, 보는 조각은 채우기 뒤에도 같은 자리로 가고 보지
//! 않는 조각만 달라진다. 가리지 않는 단계(가리기 「all」·「pll」)는 위치 돌리기만 바뀐다.
//!
//! 시계를 갖지 않는다. 시각(ms)은 부르는 쪽이 넣는다(공식 연습 진행기와 같다).
//!
//! 공식 목록과 따라 치기 표시: 상황마다 자료의 공식들(흔한 공식 먼저, 그 뒤 고를 공식)을 수 개수와 함께 낸다. 하나를 고르면
//! 지금 큐브에 맞춘 앞 돌리기(U·y)를 붙여 보이고, 상황을 만든 모양에서 그 공식 앞 k수를 둔 모양과 지금 모양이 같은 가장 큰
//! k까지를 「친 수」로 표시한다(틀린 수를 막지 않는다. 되돌리면 다시 맞는다).

#[cfg(test)]
use crate::judge::goal_met;
use crate::judge::{drill_goal_met, Goal};
use crate::mask::{mask_at_slots, mask_for, Visibility};
use crate::notation::{invert_moves, parse_moves, CubeMove};
use crate::practice::{alg_tokens, count_moves, stage_by_id, DrillCase, PracticeStage};
use crate::rng::Rng;
use crate::state::{apply_move, apply_moves, face_colors, solved_cube, State};
use crate::topology::cube_topology;

/// 채우기 공식을 이만큼 이어 붙인다
const FILL_STEPS: usize = 24;

// 채우기 공식(쥔 방향, 첫 두 층이 아래·마지막 층이 위). 모두 첫 두 층을 그대로 둔다
const SUNE: &str = "R U R' U R U2 R'";
const ANTI_SUNE: &str = "R U2 R' U' R U' R'";
const T_PERM: &str = "R U R' U' R' F R2 U' R' U' R U R' F'";
const UA_PERM: &str = "R U' R U R U R U' R' U' R2";
/// 같은 Ua를 큐브를 돌려 다른 세 엣지에(사이트 `y ${UA_PERM} y'`)
const UA_PERM_Y: &str = "y R U' R U R U R U' R' U' R2 y'";
const EDGE_FLIP: &str = "F R U R' U' F'";
const AA_PERM: &str = "x R' U R' D2 R U' R' D2 R2 x'";
const AB_PERM: &str = "x R2 D2 R U R' D2 R U' R x'";
/// 위 층 코너 둘을 반대로 비튼다(아래 두 층은 그대로, 초보자 코너 방향 공식 둘 사이에 U)
const TWIST_PAIR: &str = "R' D' R D R' D' R D U R' D' R D R' D' R D R' D' R D R' D' R D U'";

/// 둘째 층 엣지 넣기(첫 층은 그대로, 가운데 층 엣지를 위 층과 바꾼다)
const SECOND_IN: &str = "U R U' R' U' F' U F";

/// 단계가 보지 않는 곳을 흐트러뜨리는 공식들(쥔 방향). 빈 목록이면 흐트러뜨리지 않는다
pub fn fill_algs(stage: &PracticeStage) -> &'static [&'static str] {
    let white_up = stage.hold.is_empty();
    match (stage.n, stage.mask) {
        // 첫 층(흰 십자 + 흰 코너): 첫 층 밖 두 층. 흰 면 아래면 위 층 공식과 둘째 층 넣기, 흰 면 위면 그것을 x2로 뒤집어
        (3, "first-layer") if white_up => &[
            "D",
            "x2 R U R' U R U2 R' x2",
            "x2 R U R' U' R' F R2 U' R' U' R U R' F' x2",
            "x2 F R U R' U' F' x2",
            "x2 U R U' R' U' F' U F x2",
        ],
        (3, "first-layer") => &["U", SUNE, T_PERM, EDGE_FLIP, SECOND_IN],
        // 코너 방향(아래 두 층 + 윗층 엣지 + 윗층 코너 노란 스티커만 봄): 방향을 그대로 두고 코너 자리만 돌리는 공식
        // (A 퍼뮤 둘은 같은 코너 셋을 돌려 모습이 셋뿐이라, 큐브를 y로 돌려 다른 코너 셋을 도는 것을 더한다)
        (3, "ll-twist") if white_up => &[
            "x2 x R' U R' D2 R U' R' D2 R2 x' x2",
            "x2 x R2 D2 R U R' D2 R U' R x' x2",
            "y x2 x R' U R' D2 R U' R' D2 R2 x' x2 y'",
        ],
        (3, "ll-twist") => &[AA_PERM, AB_PERM, "y x R' U R' D2 R U' R' D2 R2 x' y'"],
        // 페트루스(노란 면 위로 쥠): F2L은 마지막 층(엣지 방향은 그대로), 블록은 블록에 닿지 않는 면 돌리기
        (3, "petrus-f2l") => &["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM],
        // 루 LSE는 위 코너가 통과 모양에 들어 코너를 흐트러뜨리지 않는다(루 블록·CMLL 단계는 섞기에서 이어 온 상황이 있어
        // 가리지 않는다)
        (3, "eo-edges") if stage.method == "roux" => &[],
        // 엣지 방향(엣지와 센터만 봄, 코너는 회색): 위 층 코너만 옮기거나 비트는 공식(블록 코너는 그대로)
        (3, "eo-edges") => &[
            AA_PERM,
            AB_PERM,
            "y x R' U R' D2 R U' R' D2 R2 x' y'",
            TWIST_PAIR,
        ],
        (3, "petrus-222") => &["R", "U", "F", "R'", "U'", "F'", "R2", "U2", "F2"],
        (3, "petrus-223") => &["R", "U", "R'", "U'", "R2", "U2"],
        // 흰 십자(쥐기 없음, 십자가 위): 아래 층과, 옆면을 내렸다가 아래를 돌리고 다시 올리기(십자 엣지는 제자리)
        (3, "cross") if white_up => &[
            "D", "R D R'", "R' D R", "L D L'", "L' D L", "F D F'", "F' D F", "B D B'", "B' D B",
        ],
        // 첫 두 층: 마지막 층 전부. ZZ는 엣지 방향을 그대로 둔다
        (3, "f2l") if stage.method == "zz" => &["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM],
        (3, "f2l") => &["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM, EDGE_FLIP],
        // 노란 십자(윗면 엣지 방향만 봄): 엣지 방향을 그대로 두는 공식
        (3, "ll-cross") => &["U", SUNE, ANTI_SUNE, T_PERM, UA_PERM],
        // 옆면 맞추기(윗면 엣지까지 봄): 코너만 옮기거나 비트는 공식
        (3, "ll-edges") => &[AA_PERM, AB_PERM, TWIST_PAIR],
        // OLL(윗면 색만 봄): 방향을 그대로 두고 자리만 옮기는 공식
        (3, "oll") => &["U", T_PERM, UA_PERM],
        // ZZ(COLL·EPLL) COLL(코너만 봄): 위 층 엣지 자리만 섞는 3-사이클 둘(코너는 그대로)
        (3, "coll") => &[UA_PERM, UA_PERM_Y],
        // 코너 블럭과 센터 블럭만 보는 단계(코너 먼저 「코너 여덟」): 엣지 블럭만 옮기거나 뒤집는 공식(위·옆·아래 층 엣지
        // 셋 돌리기, 위 엣지 둘 뒤집기). 어느 쪽으로 쥐어도 코너·센터는 그대로다
        (3, "corners-centers") => &[
            UA_PERM,
            "y R U' R U R U R U' R' U' R2 y'",
            "x2 R U' R U R U R U' R' U' R2 x2",
            "z R U' R U R U R U' R' U' R2 z'",
            "M' U M' U M' U2 M U M U M U2",
        ],
        // 2×2 윗면·오르테가 OLL: 위 층 코너 자리(오르테가는 아래 층 자리도 안 봄)
        (2, "f2l-oll") => &["U", T_PERM],
        (2, "oll") => &[
            "U",
            "D",
            T_PERM,
            "x2 R U R' U' R' F R2 U' R' U' R U R' F' x2",
        ],
        _ => &[],
    }
}

/// 위치만 바꾸는 층 X를 돌리는 넷(X 자리에 U·D)
const TURN_SUFFIXES: [&str; 4] = ["", "X", "X2", "X'"];

fn parse(n: usize, alg: &str) -> Vec<CubeMove> {
    parse_moves(n, alg).expect("연습 공식")
}

/// 상황 만들기 수(사이트 `caseSetup`): 자료의 setup이 있으면 그것(경우 표 그림을 만드는 수), 없으면 대표 공식의 거꾸로(공식
/// 모음 그림과 같은 모양)다. 대표 공식 맨 앞의 윗면 돌리기도 그대로 거꾸로 한다(docs/47 16-84)
pub fn case_setup(stage: &PracticeStage, c: &DrillCase) -> Vec<CubeMove> {
    let n = stage.n;
    match c.setup {
        Some(s) => parse(n, s),
        None => invert_moves(&parse(n, c.algs[0])),
    }
}

/// 큐브 전체 방향 24가지(윗면에 올 면 여섯 × 세로축 넷)를 큐브 돌리기 글로(사이트 `ORIENTATIONS`)
fn orientations() -> Vec<String> {
    ["", "x", "x2", "x'", "z", "z'"]
        .iter()
        .flat_map(|a| {
            ["", "y", "y2", "y'"]
                .iter()
                .map(move |b| format!("{a} {b}").trim().to_string())
        })
        .collect()
}

/// 상황 만들기 수 안의 큐브 돌리기(x·y·z)를 상쇄하는 돌리기(docs/47 16-84, 사이트 `setupTurnBack`). 시작 모양 = 쥐기 →
/// 채우기 → 이 돌리기 → 상황 만들기라, 상황 만들기가 큐브를 통째로 돌려도 시작 모양은 쥔 방향 그대로 놓인다. 드러난
/// 큐브 돌리기만 상쇄한다: 가운데 줄(M·E)·넓게 돌리기가 가운데 칸을 블럭과 따로 옮기는 상황(루·코너 먼저 11)은 블럭
/// 기준으로 두어 가운데 칸이 쥔 방향과 다르다(가운데 칸에 맞춰 돌리면 루 블록·맞춘 코너 블럭이 제자리를 떠난다)
pub fn setup_turn_back(n: usize, setup: &[CubeMove]) -> String {
    let rots: Vec<CubeMove> = setup.iter().copied().filter(|m| m.is_rotation(n)).collect();
    if rots.is_empty() {
        return String::new();
    }
    let solved = solved_cube(n);
    orientations()
        .into_iter()
        .find(|g| {
            let mut moves = parse(n, g);
            moves.extend(&rots);
            apply_moves(n, &solved, &moves) == solved
        })
        .expect("큐브 돌리기를 상쇄할 방향")
}

/// 상황의 시작 모양(채우기 공식 차례·윗면 돌리기를 정해서). 시험·확인용으로 드러낸다
pub fn drill_start_with(stage: &PracticeStage, c: &DrillCase, fill: &[&str], turn: &str) -> State {
    let n = stage.n;
    let setup = case_setup(stage, c);
    let mut moves = parse(n, stage.hold);
    for f in fill {
        moves.extend(parse(n, f));
    }
    moves.extend(parse(n, &setup_turn_back(n, &setup)));
    moves.extend(setup);
    moves.extend(parse(n, turn));
    apply_moves(n, &solved_cube(n), &moves)
}

/// 씨앗으로 상황 하나의 시작 모양을 만든다(같은 씨앗이면 같은 모양). `random_place`(고르기 창의 「시작 위치를
/// 무작위로」)면 위치만 바꾸는 층(단계 자료 `free_face`, 사이트 `freeFace`)을 0~3번 무작위로 돌린다. 꺼져 있거나 그런 층이
/// 없으면 난수를 뽑지 않는다
pub fn drill_start(
    stage: &PracticeStage,
    c: &DrillCase,
    rng: &mut Rng,
    random_place: bool,
) -> State {
    let algs = fill_algs(stage);
    let mut fill: Vec<&str> = Vec::new();
    if !algs.is_empty() {
        for _ in 0..FILL_STEPS {
            fill.push(algs[rng.next_int(algs.len() as u32) as usize]);
        }
    }
    let turn = if random_place && !stage.free_face.is_empty() {
        TURN_SUFFIXES[rng.next_int(4) as usize].replace('X', stage.free_face)
    } else {
        String::new()
    };
    drill_start_with(stage, c, &fill, &turn)
}

/// 상황 그림에서 가린 칸의 색 번호(앱 `COLOR_MASKED`와 같은 값, 사이트는 null)
pub const PICTURE_MASKED: u8 = 6;

/// 「연습할 상황 고르기」 창의 상황 그림 모양(docs/47 16-61): 연습을 시작할 때와 같은 쥐기·상황 만들기이고, 보지 않는 곳을
/// 흐트러뜨리는 채우기와 윗면 돌리기는 두지 않는다(그 둘은 섞을 때마다 달라지는 것이라 그림은 대표 하나로)
pub fn picture_state(stage: &PracticeStage, c: &DrillCase) -> State {
    drill_start_with(stage, c, &[], "")
}

/// 상황 그림의 칸 색(스티커 자리마다 0~5, 단계의 가리기로 가린 칸은 [`PICTURE_MASKED`])
pub fn picture_colors(stage: &PracticeStage, c: &DrillCase) -> Vec<u8> {
    masked_colors(stage, &picture_state(stage, c))
}

fn masked_colors(stage: &PracticeStage, st: &State) -> Vec<u8> {
    let n = stage.n;
    let mut colors = face_colors(n, st);
    if let Some(m) = mask_for(n, stage.mask) {
        for (c, v) in colors.iter_mut().zip(mask_at_slots(st, &m)) {
            if v != Visibility::Visible {
                *c = PICTURE_MASKED;
            }
        }
    }
    colors
}

/// 상황 그림을 윗면 평면도로 그리나(아니면 비스듬한 입체 그림). 그 단계 모든 상황에서 그림에 보이는 칸 가운데 쥔 방향의
/// 맞춘 큐브와 다른 칸이 모두 위 층에 있으면 평면도다(OLL·PLL·노란 십자·코너 방향처럼 위 층만 보는 단계). 상황을 만드는
/// 공식이 큐브를 세로축으로 돌려 끝나면(y가 남는 PLL 공식) 맞춘 큐브도 그만큼 돌려 견준다
pub fn picture_is_top(stage: &PracticeStage) -> bool {
    let n = stage.n;
    let held = apply_moves(n, &solved_cube(n), &parse(n, stage.hold));
    let turned: Vec<Vec<u8>> = ["", "y", "y2", "y'"]
        .iter()
        .map(|y| masked_colors(stage, &apply_moves(n, &held, &parse(n, y))))
        .collect();
    let topo = cube_topology(n);
    let top = n as i32 - 1;
    !stage.cases.is_empty()
        && stage.cases.iter().all(|c| {
            let pic = picture_colors(stage, c);
            turned.iter().any(|h| {
                pic.iter().zip(h).enumerate().all(|(i, (a, b))| {
                    a == b || topo.pieces[topo.stickers[i].piece].position[1] == top
                })
            })
        })
}

/// 낱말 하나 → (면·돌리기 이름, 시계 방향 쿼터 수 1·2·3). 「U」 1, 「U2」·「U2'」 2, 「U'」 3
fn turn_of(token: &str) -> (&str, u8) {
    if let Some(base) = token.strip_suffix("2'") {
        (base, 2)
    } else if let Some(base) = token.strip_suffix('2') {
        (base, 2)
    } else if let Some(base) = token.strip_suffix('\'') {
        (base, 3)
    } else {
        (token, 1)
    }
}

/// 같은 면(같은 큐브 돌리기) 두 낱말을 합친다: `Some(None)`이면 서로 지워지고, 다른 면이면 `None`
fn merge_turns(a: &str, b: &str) -> Option<Option<String>> {
    let (fa, ka) = turn_of(a);
    let (fb, kb) = turn_of(b);
    if fa != fb {
        return None;
    }
    Some(match (ka + kb) % 4 {
        0 => None,
        1 => Some(fa.to_string()),
        2 => Some(format!("{fa}2")),
        _ => Some(format!("{fa}'")),
    })
}

/// 앞 돌리기(`pre`, U·y)와 공식(`alg`)을 잇는다. 이음매에서 같은 면 수가 이어지면 하나로 합친다(U2 + U → U',
/// U + U' → 없앰, y + y' → 없앰). 서로 지워지면 그 앞 낱말과 공식의 다음 낱말을 다시 견준다. 합쳐지는 것은 앞 돌리기
/// 낱말과 공식 낱말 사이뿐이다(공식 안의 낱말끼리는 합치지 않는다). 사이트 `joinAligned`와 같다
pub fn join_aligned(pre: &str, alg: &str) -> Vec<String> {
    let mut out = alg_tokens(pre);
    let rest = alg_tokens(alg);
    let mut i = 0;
    while i < rest.len() {
        let Some(top) = out.last() else { break };
        match merge_turns(top, &rest[i]) {
            None => break,
            Some(None) => {
                out.pop();
                i += 1;
            }
            Some(Some(m)) => {
                *out.last_mut().expect("앞 낱말") = m;
                i += 1;
                break;
            }
        }
    }
    out.extend(rest[i..].iter().cloned());
    out
}

/// 맞춤에 쓰는 층(위치만 바꾸는 층, 없으면 윗면) 돌리기 넷. 붙일 것 없는 것이 먼저(사이트 `layerTurns`)
fn layer_turns(stage: &PracticeStage) -> [String; 4] {
    let f = if stage.free_face.is_empty() {
        "U"
    } else {
        stage.free_face
    };
    [
        String::new(),
        f.to_string(),
        format!("{f}'"),
        format!("{f}2"),
    ]
}

/// 이 시작 모양을 이 공식으로 정확히 통과 모양까지 풀려면 앞(큐브 세로축 돌리기 y와 층 돌리기)과 뒤(층 돌리기)에 무엇을
/// 붙여야 하나(사이트 `drillAlign`). 층은 위치만 바꾸는 층(없으면 윗면)이다. 연습 통과는 남은 층 돌리기를 봐주지 않아
/// (docs/47 16-84), 끝 돌리기가 다른 공식은 뒤에 층 돌리기를 붙인다. 뒤에 붙일 것 없는 맞춤이 먼저다
pub fn drill_align(
    stage: &PracticeStage,
    c: &DrillCase,
    start: &State,
    alg: &str,
) -> Option<(String, String)> {
    let n = stage.n;
    let body = parse_moves(n, alg).ok()?;
    if body.is_empty() {
        return None;
    }
    let goal = Goal::from_id(c.goal).expect("연습 상황의 통과 모양");
    let turns = layer_turns(stage);
    let pres: Vec<String> = ["", "y", "y'", "y2"]
        .iter()
        .flat_map(|r| {
            turns
                .iter()
                .map(move |u| format!("{r} {u}").trim().to_string())
        })
        .collect();
    for post in &turns {
        for pre in &pres {
            let mut moves = parse(n, pre);
            moves.extend(&body);
            moves.extend(parse(n, post));
            if drill_goal_met(n, &apply_moves(n, start, &moves), goal) {
                return Some((pre.clone(), post.clone()));
            }
        }
    }
    None
}

/// 공식 낱말 뒤에 층 돌리기 `post`를 잇는다(끝 낱말과 같은 면이면 합친다, 사이트 `joinPost`)
pub fn join_post(mut tokens: Vec<String>, post: &str) -> Vec<String> {
    if post.is_empty() {
        return tokens;
    }
    match tokens.last().and_then(|t| merge_turns(t, post)) {
        None => tokens.push(post.to_string()),
        Some(None) => {
            tokens.pop();
        }
        Some(Some(m)) => *tokens.last_mut().expect("끝 낱말") = m,
    }
    tokens
}

/// 상황의 공식 목록(자료의 공식 다음에 고를 공식, 같은 것은 한 번)
pub fn case_algs(c: &DrillCase) -> Vec<&'static str> {
    let mut out: Vec<&'static str> = Vec::new();
    for &a in c.algs.iter().chain(c.choices) {
        if !out.contains(&a) {
            out.push(a);
        }
    }
    out
}

/// 무엇을 연습하나: 상황 하나, 또는 그 단계 상황 섞어서
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum DrillPick {
    Case(String),
    Mixed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DrillPhase {
    /// 돌리는 중(첫 수 전 포함)
    Play,
    /// 통과 모양에 닿았다(그 뒤에도 마음대로 돌릴 수 있다)
    Passed,
    /// 맞추기 키로 맞춘 모양을 보였다(통과로 치지 않는다)
    Shown,
}

/// 앱에 알릴 일
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DrillEvent {
    /// 장면을 [`DrillSession::state`]로 통째 다시 칠한다(새 상황·맞춘 모양)
    Repaint,
    /// 통과(소리)
    Passed,
}

/// 통과 결과
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DrillResult {
    /// 첫 수부터 통과까지
    pub ms: f64,
    /// 둔 수(큐브 돌리기 빼고, 되돌리기도 한 수)
    pub moves: u32,
}

/// 따라 치는 공식
#[derive(Clone, Debug)]
struct Follow {
    index: usize,
    tokens: Vec<String>,
    /// 시작 모양에서 앞 k수를 둔 모양(k = 0..=수 개수)
    prefix: Vec<State>,
}

/// 상황 반복 연습 진행기
pub struct DrillSession {
    pub stage: &'static PracticeStage,
    pub pick: DrillPick,
    pub case: &'static DrillCase,
    pub start: State,
    pub state: State,
    pub phase: DrillPhase,
    pub result: Option<DrillResult>,
    /// 통과한 횟수(이번 연습)
    pub passes: u32,
    /// 시작 위치를 무작위로(고르기 창 스위치, 기본 꺼짐). 바꾸면 다음 상황부터 따른다
    pub random_place: bool,
    rng: Rng,
    started_at: Option<f64>,
    moves: u32,
    history: Vec<CubeMove>,
    follow: Option<Follow>,
    events: Vec<DrillEvent>,
}

impl DrillSession {
    /// 단계와 상황(빈 글이면 섞어서)으로 연다. 모르는 단계·상황이면 `None`. `random_place`는 고르기 창의 「시작 위치를
    /// 무작위로」
    pub fn new(stage_id: &str, case_id: &str, seed: u32, random_place: bool) -> Option<Self> {
        let stage = stage_by_id(stage_id)?;
        let pick = if case_id.is_empty() {
            DrillPick::Mixed
        } else {
            stage.case(case_id)?;
            DrillPick::Case(case_id.to_string())
        };
        let first = stage.cases.first()?;
        let start = solved_cube(stage.n);
        let mut s = DrillSession {
            stage,
            pick,
            case: first,
            start: start.clone(),
            state: start,
            phase: DrillPhase::Play,
            result: None,
            passes: 0,
            random_place,
            rng: Rng::new(seed),
            started_at: None,
            moves: 0,
            history: vec![],
            follow: None,
            events: vec![],
        };
        s.next();
        Some(s)
    }

    pub fn take_events(&mut self) -> Vec<DrillEvent> {
        std::mem::take(&mut self.events)
    }

    /// 다음 상황(섞기 키). 섞어서면 앞 상황과 다른 상황(상황이 하나뿐이면 같은 상황)
    pub fn next(&mut self) {
        let cases = self.stage.cases;
        self.case = match &self.pick {
            DrillPick::Case(id) => self.stage.case(id).expect("상황"),
            DrillPick::Mixed => {
                let prev = self.case.id;
                let pool: Vec<&'static DrillCase> =
                    if cases.len() > 1 && self.passes + self.moves > 0 {
                        cases.iter().filter(|c| c.id != prev).collect()
                    } else {
                        cases.iter().collect()
                    };
                pool[self.rng.next_int(pool.len() as u32) as usize]
            }
        };
        self.start = drill_start(self.stage, self.case, &mut self.rng, self.random_place);
        self.state = self.start.clone();
        self.phase = DrillPhase::Play;
        self.result = None;
        self.started_at = None;
        self.moves = 0;
        self.history.clear();
        // 섞어서 연습하면 상황마다 공식이 달라 고른 공식을 놓는다. 상황 하나면 같은 공식을 새 모양에 맞춰 다시 단다
        let keep = match (&self.pick, &self.follow) {
            (DrillPick::Case(_), Some(f)) => Some(f.index),
            _ => None,
        };
        self.follow = None;
        if let Some(i) = keep {
            self.set_follow(Some(i));
        }
        self.events.push(DrillEvent::Repaint);
    }

    fn goal(&self) -> Goal {
        Goal::from_id(self.case.goal).expect("연습 상황의 통과 모양")
    }

    /// 수 하나(시각 `now`). 상태를 고치고 통과를 본다
    pub fn input(&mut self, m: &CubeMove, now: f64) {
        let n = self.stage.n;
        self.state = apply_move(n, &self.state, m);
        self.history.push(*m);
        if !m.is_rotation(n) {
            if self.started_at.is_none() {
                self.started_at = Some(now);
            }
            self.moves += 1;
        }
        self.check(now);
    }

    fn check(&mut self, now: f64) {
        if self.phase != DrillPhase::Play || !drill_goal_met(self.stage.n, &self.state, self.goal())
        {
            return;
        }
        self.phase = DrillPhase::Passed;
        self.passes += 1;
        self.result = Some(DrillResult {
            ms: (now - self.started_at.unwrap_or(now)).max(0.0),
            moves: self.moves,
        });
        self.events.push(DrillEvent::Passed);
    }

    /// 마지막 수를 되돌린다(장면에 넣을 수를 돌려준다)
    pub fn undo(&mut self, now: f64) -> Option<CubeMove> {
        let last = self.history.pop()?;
        let back = last.inverse();
        let n = self.stage.n;
        self.state = apply_move(n, &self.state, &back);
        if !back.is_rotation(n) {
            self.moves += 1;
        }
        self.check(now);
        Some(back)
    }

    /// 맞추기 키: 그 상황을 맞춘 모양으로 바로 둔다(흔한 공식, 안 되면 다른 공식으로). 통과로 치지 않는다
    pub fn show_solved(&mut self) -> bool {
        let n = self.stage.n;
        for alg in case_algs(self.case) {
            let Some((pre, post)) = drill_align(self.stage, self.case, &self.start, alg) else {
                continue;
            };
            let mut moves = parse(n, &pre);
            moves.extend(parse(n, &alg_tokens(alg).join(" ")));
            moves.extend(parse(n, &post));
            self.state = apply_moves(n, &self.start, &moves);
            self.history.clear();
            if self.phase == DrillPhase::Play {
                self.phase = DrillPhase::Shown;
            }
            self.events.push(DrillEvent::Repaint);
            return true;
        }
        false
    }

    /// 지금 상황의 공식 목록: (공식, 수 개수)
    pub fn algs(&self) -> Vec<(&'static str, u32)> {
        case_algs(self.case)
            .into_iter()
            .map(|a| (a, count_moves(&alg_tokens(a))))
            .collect()
    }

    /// 따라 칠 공식을 고른다(`None`이면 끈다). 지금 모양에 맞출 수 없는 공식이면 false
    pub fn set_follow(&mut self, index: Option<usize>) -> bool {
        let Some(i) = index else {
            self.follow = None;
            return true;
        };
        let algs = case_algs(self.case);
        let Some(&alg) = algs.get(i) else {
            return false;
        };
        let n = self.stage.n;
        let Some((pre, post)) = drill_align(self.stage, self.case, &self.start, alg) else {
            return false;
        };
        let tokens = join_post(join_aligned(&pre, alg), &post);
        let mut prefix = vec![self.start.clone()];
        for t in &tokens {
            let last = prefix.last().expect("앞 모양").clone();
            prefix.push(apply_moves(n, &last, &parse(n, t)));
        }
        self.follow = Some(Follow {
            index: i,
            tokens,
            prefix,
        });
        true
    }

    /// 고른 공식 차례(없으면 `None`)
    pub fn follow_index(&self) -> Option<usize> {
        self.follow.as_ref().map(|f| f.index)
    }

    /// 따라 치는 공식의 낱말(앞 돌리기 포함)
    pub fn follow_tokens(&self) -> &[String] {
        self.follow.as_ref().map_or(&[], |f| &f.tokens)
    }

    /// 친 수: (지금 모양과 같은 가장 긴 앞부분의 수 개수, 지금 모양이 그 앞부분 모양과 같은가). 공식이 없으면 `None`
    pub fn follow_progress(&self) -> Option<(usize, bool)> {
        let f = self.follow.as_ref()?;
        match f.prefix.iter().rposition(|s| *s == self.state) {
            Some(k) => Some((k, true)),
            None => {
                // 벗어났으면, 지금까지 둔 수가 앞부분과 겹치는 데까지를 친 수로 본다
                let n = self.stage.n;
                let mut st = self.start.clone();
                let mut k = 0;
                for m in &self.history {
                    st = apply_move(n, &st, m);
                    match f.prefix.iter().position(|s| *s == st) {
                        Some(j) if j > k => k = j,
                        _ => {}
                    }
                }
                Some((k, false))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::practice::{case_start, PRACTICE_N};
    use crate::practice_data::PRACTICE_STAGES;

    fn color(n: usize, st: &State, slot: usize) -> u16 {
        st.perm[slot] / (n * n) as u16
    }

    /// 위치만 바꾸는 층 돌리기 넷(없으면 돌리지 않은 것 하나)
    fn place_turns(stage: &PracticeStage) -> Vec<String> {
        if stage.free_face.is_empty() {
            return vec![String::new()];
        }
        TURN_SUFFIXES
            .iter()
            .map(|t| t.replace('X', stage.free_face))
            .collect()
    }

    // 섞을 때마다 그 상황이다: 가리기로 보이는 스티커는 같은 위치 돌리기의 처음 모양과 같은 색이고, 흔한 공식(앞 돌리기를
    // 맞춰)으로 정확히 통과 모양이 된다. 모든 단계·상황, 씨앗 여럿, 시작 위치 무작위 꺼짐·켜짐
    #[test]
    fn every_drill_start_is_that_case() {
        for stage in PRACTICE_STAGES {
            let n = stage.n;
            let mask = mask_for(n, stage.mask);
            for c in stage.cases {
                for seed in 0..6u32 {
                    let mut rng = Rng::new(seed * 7919 + 1);
                    let st = drill_start(stage, c, &mut rng, seed % 2 == 1);
                    let alg = c.algs[0];
                    assert!(
                        drill_align(stage, c, &st, alg).is_some(),
                        "{} {} 씨앗 {seed}: 흔한 공식으로 풀리지 않음",
                        stage.id,
                        c.id
                    );
                    if let Some(m) = &mask {
                        let shown = mask_at_slots(&st, m);
                        // 같은 위치 돌리기의 처음 모양 가운데 보이는 스티커가 모두 같은 것이 있어야 한다
                        let same = place_turns(stage).iter().any(|t| {
                            let canon = drill_start_with(stage, c, &[], t);
                            let cshown = mask_at_slots(&canon, m);
                            (0..st.perm.len()).all(|i| {
                                (cshown[i] == Visibility::Visible)
                                    == (shown[i] == Visibility::Visible)
                                    && (cshown[i] != Visibility::Visible
                                        || color(n, &canon, i) == color(n, &st, i))
                            })
                        });
                        assert!(same, "{} {} 씨앗 {seed}: 보이는 곳이 다름", stage.id, c.id);
                    }
                }
            }
        }
    }

    // 상황 그림은 연습을 시작할 때 보이는 모습이다: 시작 위치 무작위가 꺼져 있으면(기본) 섞을 때 만든 시작 모양과 보이는
    // 칸이 그대로 같다. 켜 두면 같은 위치 돌리기를 맞추면 같다. 모든 단계·상황, 씨앗 여럿
    #[test]
    fn picture_shows_the_drill_start() {
        for stage in PRACTICE_STAGES {
            for c in stage.cases {
                let pic = picture_colors(stage, c);
                assert_eq!(pic.len(), 6 * stage.n * stage.n);
                for seed in 0..4u32 {
                    let mut rng = Rng::new(seed * 31 + 7);
                    let shown = masked_colors(stage, &drill_start(stage, c, &mut rng, false));
                    assert_eq!(pic, shown, "{} {} 씨앗 {seed}", stage.id, c.id);
                    let mut rng = Rng::new(seed * 31 + 7);
                    let shown = masked_colors(stage, &drill_start(stage, c, &mut rng, true));
                    let n = stage.n;
                    let same = place_turns(stage).iter().any(|t| {
                        let turned = apply_moves(n, &picture_state(stage, c), &parse(n, t));
                        masked_colors(stage, &turned) == shown
                    });
                    assert!(
                        same,
                        "{} {} 씨앗 {seed}: 그림과 시작 모습이 다름",
                        stage.id, c.id
                    );
                }
            }
        }
    }

    // 위 층만 보는 단계는 윗면 평면도, 그 밖은 입체 그림
    #[test]
    fn last_layer_stages_use_the_top_picture() {
        for id in [
            "oll",
            "pll",
            "2look-oll",
            "2look-pll",
            "beginner-yellow-cross",
            "beginner-edges",
            "tf-eo",
            "tf-twist",
            "ortega-oll",
            "222-top-face",
            "222-top-layer",
        ] {
            assert!(picture_is_top(stage_by_id(id).unwrap()), "{id}");
        }
        for id in [
            "f2l",
            "beginner-cross",
            "beginner-first-corners",
            "beginner-second",
            "zz-pair",
            "pt-222",
            "roux-fb",
            "roux-lse-ep",
            "ortega-pbl",
            "444-edge-pairs",
        ] {
            assert!(!picture_is_top(stage_by_id(id).unwrap()), "{id}");
        }
    }

    // 가리는 단계는 섞을 때마다 모습이 달라진다(보지 않는 곳이 흐트러진다)
    #[test]
    fn hidden_parts_change_between_drills() {
        for stage in PRACTICE_STAGES.iter().filter(|s| !fill_algs(s).is_empty()) {
            let c = &stage.cases[0];
            let mut rng = Rng::new(3);
            let starts: std::collections::HashSet<State> = (0..8)
                .map(|_| drill_start(stage, c, &mut rng, false))
                .collect();
            assert!(
                starts.len() >= 5,
                "{}: 모습이 {}가지뿐",
                stage.id,
                starts.len()
            );
        }
        // 흐트러뜨리지 않는 단계는 시작 위치 무작위를 켰을 때만 위치가 바뀐다
        let pll = stage_by_id("pll").unwrap();
        assert!(fill_algs(pll).is_empty());
        let c = &pll.cases[0];
        let mut rng = Rng::new(3);
        let off: std::collections::HashSet<State> = (0..8)
            .map(|_| drill_start(pll, c, &mut rng, false))
            .collect();
        let on: std::collections::HashSet<State> = (0..8)
            .map(|_| drill_start(pll, c, &mut rng, true))
            .collect();
        assert_eq!((off.len(), on.len() > 1), (1, true));
    }

    // 위치만 바꾸는 층: 쥐기 z2 단계는 윗면, 흰 면 위로 쥔 십자·첫 층 코너는 아랫면, 코너 먼저 두 단계는 없음
    #[test]
    fn free_face_of_stages() {
        let face = |id: &str| stage_by_id(id).unwrap().free_face;
        assert_eq!(
            [
                face("f2l"),
                face("pll"),
                face("beginner-edges"),
                face("beginner-cross"),
                face("beginner-first-corners"),
                face("cf-corners"),
                face("cf-edges"),
            ],
            ["U", "U", "U", "D", "D", "", ""]
        );
    }

    // 시작 모양은 쥔 방향 그대로 놓인다: 상황 만들기 수에 큐브 돌리기(x·y·z)가 있어도(마주 봄 「… U' y' …」) 가운데 칸이
    // 쥐기 방향이다. 다른 것은 가운데 줄(M·E)·넓게 돌리기가 가운데 칸을 블럭과 따로 옮기는 정한 11상황뿐이다(루 블록·코너
    // 먼저 코너 블럭 기준으로 둔다, docs/47 16-84, 사이트 `drill.test.ts`). 모든 단계·상황 × 씨앗 넷
    #[test]
    fn drill_start_keeps_the_held_centers() {
        let mut checked = 0;
        let mut off = std::collections::BTreeSet::new();
        for stage in PRACTICE_STAGES.iter().filter(|s| s.n % 2 == 1) {
            let n = stage.n;
            let held = face_colors(n, &apply_moves(n, &solved_cube(n), &parse(n, stage.hold)));
            let centers: Vec<usize> = cube_topology(n)
                .pieces
                .iter()
                .filter(|p| p.stickers.len() == 1)
                .flat_map(|p| p.stickers.iter().copied())
                .collect();
            for c in stage.cases {
                for seed in 0..4u32 {
                    let st = drill_start(stage, c, &mut Rng::new(seed), seed % 2 == 0);
                    let have = face_colors(n, &st);
                    if !centers.iter().all(|&s| have[s] == held[s]) {
                        off.insert(format!("{}/{}", stage.id, c.id));
                    }
                    checked += 1;
                }
            }
        }
        assert!(checked > 1000, "{checked}");
        let want: std::collections::BTreeSet<String> = [
            "roux-sb/roux-sb-demo",
            "roux-sb/roux-sb-try",
            "roux-cmll/roux-cmll-demo",
            "roux-lse-eo/roux-lse-eo-demo",
            "roux-lse-ep/roux-lse-ep-try",
            "cf-edges/cf-edges-front",
            "cf-edges/cf-edges-back",
            "cf-edges/cf-edges-top",
            "cf-edges/cf-edges-front-left",
            "cf-edges/cf-edges-top-2",
            "cf-edges/cf-edges-centers",
        ]
        .into_iter()
        .map(String::from)
        .collect();
        assert_eq!(off, want);
    }

    // 채우기 공식은 쥔 방향 맞춘 큐브에서 단계가 보는 곳과 통과 모양을 그대로 둔다
    #[test]
    fn fill_algs_keep_what_the_stage_sees() {
        for stage in PRACTICE_STAGES {
            let n = stage.n;
            let held = apply_moves(n, &solved_cube(n), &parse(n, stage.hold));
            let goal = Goal::from_id(stage.cases[0].goal).unwrap();
            for f in fill_algs(stage) {
                let st = apply_moves(n, &held, &parse(n, f));
                assert!(
                    goal_met(n, &st, goal),
                    "{} 「{f}」가 통과 모양을 깸",
                    stage.id
                );
            }
        }
    }

    fn mv(n: usize, s: &str) -> CubeMove {
        parse(n, s)[0]
    }

    #[test]
    fn solving_the_case_passes_once_with_time_and_moves() {
        let mut d = DrillSession::new("pll", "pll-t", 5, false).unwrap();
        assert_eq!(d.phase, DrillPhase::Play);
        assert_eq!(d.take_events(), [DrillEvent::Repaint]);
        assert!(d.set_follow(Some(0)));
        let tokens = d.follow_tokens().to_vec();
        assert_eq!(d.follow_progress(), Some((0, true)));
        let mut t = 1000.0;
        let mut typed = 0u32;
        for (i, tok) in tokens.iter().enumerate() {
            for m in parse(3, tok) {
                d.input(&m, t);
                t += 100.0;
                typed += u32::from(!m.is_rotation(3));
            }
            if d.phase == DrillPhase::Passed {
                break;
            }
            assert_eq!(d.follow_progress(), Some((i + 1, true)), "{tok}");
        }
        assert_eq!(d.phase, DrillPhase::Passed);
        let r = d.result.unwrap();
        assert_eq!(r.moves, typed);
        // 첫 수(1000)부터 통과한 수까지, 수마다 100ms
        assert_eq!(r.ms, f64::from(typed - 1) * 100.0);
        assert_eq!(d.take_events(), [DrillEvent::Passed]);
        assert_eq!(d.passes, 1);
        // 통과 뒤 더 돌려도 다시 알리지 않는다
        d.input(&mv(3, "R"), t);
        d.input(&mv(3, "R'"), t + 100.0);
        assert!(d.take_events().is_empty());
        // 섞기 키: 같은 상황, 새 모양, 고른 공식은 그대로
        d.next();
        assert_eq!(d.case.id, "pll-t");
        assert_eq!(d.phase, DrillPhase::Play);
        assert_eq!(d.follow_index(), Some(0));
    }

    #[test]
    fn wrong_moves_are_not_blocked_and_undo_gets_back_on_track() {
        let mut d = DrillSession::new("oll", "oll-21", 9, false).unwrap();
        assert!(d.set_follow(Some(0)));
        let first = d.follow_tokens()[0].clone();
        let other = if first.starts_with('D') { "B" } else { "D" };
        let before = d.state.clone();
        d.input(&mv(3, other), 0.0);
        assert_ne!(d.state, before, "틀린 수도 큐브에 들어간다");
        assert_eq!(d.follow_progress(), Some((0, false)));
        assert!(d.undo(10.0).is_some());
        assert_eq!(d.follow_progress(), Some((0, true)));
        assert!(d.set_follow(None));
        assert_eq!(d.follow_progress(), None);
    }

    #[test]
    fn show_solved_reaches_the_goal_without_passing() {
        for stage in PRACTICE_STAGES {
            let mut d = DrillSession::new(stage.id, stage.cases[0].id, 2, true).unwrap();
            d.take_events();
            assert!(d.show_solved(), "{}", stage.id);
            assert!(drill_goal_met(stage.n, &d.state, d.goal()), "{}", stage.id);
            assert_eq!(d.phase, DrillPhase::Shown);
            assert_eq!(d.passes, 0);
            assert_eq!(d.take_events(), [DrillEvent::Repaint]);
        }
    }

    #[test]
    fn mixed_drill_moves_between_cases_of_the_stage() {
        let mut d = DrillSession::new("f2l", "", 4, false).unwrap();
        assert_eq!(d.pick, DrillPick::Mixed);
        let mut seen = std::collections::HashSet::new();
        for _ in 0..12 {
            let prev = d.case.id;
            d.input(&mv(3, "U"), 0.0);
            d.next();
            assert_ne!(d.case.id, prev, "앞 상황과 다른 상황");
            assert!(d.stage.case(d.case.id).is_some());
            seen.insert(d.case.id);
        }
        assert!(seen.len() >= 6, "{seen:?}");
        assert!(DrillSession::new("f2l", "없는-상황", 1, false).is_none());
        assert!(DrillSession::new("없는-단계", "", 1, false).is_none());
    }

    #[test]
    fn alg_list_has_counts_and_no_duplicates() {
        let d = DrillSession::new("pll", "pll-t", 1, false).unwrap();
        let algs = d.algs();
        assert!(!algs.is_empty());
        assert_eq!(algs[0].0, d.case.algs[0]);
        let set: std::collections::HashSet<_> = algs.iter().map(|a| a.0).collect();
        assert_eq!(set.len(), algs.len());
        assert!(algs
            .iter()
            .all(|(a, k)| *k == count_moves(&alg_tokens(a)) && *k > 0));
        // 맞춘 큐브에서 시작하는 것은 공식 연습과 같은 처음 모양(채우기 없음·돌리기 없음)
        let stage = stage_by_id("pll").unwrap();
        let c = stage.case("pll-t").unwrap();
        assert_eq!(
            drill_start_with(stage, c, &[], ""),
            case_start(stage, c, "")
        );
        assert_eq!(PRACTICE_N, 3);
    }

    fn joined(pre: &str, alg: &str) -> String {
        join_aligned(pre, alg).join(" ")
    }

    #[test]
    fn aligned_turn_merges_with_the_same_face_first_move() {
        assert_eq!(joined("U2", "U R U' R'"), "U' R U' R'");
        assert_eq!(joined("U'", "U2 R"), "U R");
        assert_eq!(joined("U", "U' R U"), "R U");
        // 서로 지워지면 그 앞 낱말과 다음 낱말을 다시 견준다(y U + U' y' → 모두 지워짐)
        assert_eq!(joined("y U", "U' y' R U"), "R U");
        assert_eq!(joined("y'", "y2 R"), "y R");
        assert_eq!(joined("y", "y' R"), "R");
    }

    #[test]
    fn aligned_turn_keeps_other_faces_and_moves_inside_the_alg() {
        assert_eq!(joined("", "R U R'"), "R U R'");
        assert_eq!(joined("U", "R U R'"), "U R U R'");
        assert_eq!(joined("y", "U R"), "y U R");
        assert_eq!(joined("y U", "R"), "y U R");
        // 넓게 돌리기(u)·Uw는 U와 다른 수다
        assert_eq!(joined("U", "u R"), "U u R");
        // 공식 안의 같은 면 수끼리는 합치지 않는다(합치는 것은 이음매 한 번)
        assert_eq!(joined("U", "U R R"), "U2 R R");
        assert_eq!(joined("U2", "U U R"), "U' U R");
    }

    #[test]
    fn t_perm_does_not_pass_before_its_last_move_f_prime() {
        // 강 판정 Ll은 끝 수 F′ 전 모양도 맞음으로 보지만(어느 면이든 한 번), 연습은 정확히 맞춘 모양만 통과다(docs/47 16-84)
        let mut d = DrillSession::new("pll", "pll-t", 7, true).unwrap();
        assert!(d.set_follow(Some(0)));
        let t = d.follow_tokens().to_vec();
        assert_eq!(t.last().map(String::as_str), Some("F'"));
        let mut passed_at = None;
        for (k, tok) in t.iter().enumerate() {
            for m in parse(3, tok) {
                d.input(&m, k as f64);
            }
            if k + 1 == t.len() - 1 {
                assert!(goal_met(3, &d.state, Goal::Ll));
            }
            if passed_at.is_none() && d.phase == DrillPhase::Passed {
                passed_at = Some(k);
            }
        }
        assert_eq!(passed_at, Some(t.len() - 1));
    }

    // 마지막 층 자리 목표는 남은 윗면 돌리기를 봐주지 않는다: 강 판정은 맞음으로 보는 「윗면 돌리기 하나 남음」이 연습에서는
    // 통과가 아니다(옆면 맞추기·코너 자리·PLL·2×2 코너 자리·루 LSE 왼오른 엣지). 방향만 보는 목표(노란 십자·OLL)와 루
    // CMLL·LSE 방향(LSE 동안 윗면을 자유롭게 돌려 다음 단계에 영향이 없다)은 그대로 통과다
    #[test]
    fn last_layer_place_goals_do_not_forgive_a_top_turn() {
        // 쥐기 z2로 맞춘 큐브에서 윗면만 한 번 돌린 모양
        let left_u = |n: usize| apply_moves(n, &solved_cube(n), &parse(n, "z2 U"));
        let place = [
            (3, Goal::YellowEdges),
            (3, Goal::LlCornersPlaced),
            (3, Goal::YellowCorners),
            (3, Goal::Ll),
            (2, Goal::CornersPlaced2),
            (3, Goal::LseUlur),
        ];
        for (n, g) in place {
            let st = left_u(n);
            assert_eq!(
                (goal_met(n, &st, g), drill_goal_met(n, &st, g)),
                (true, false),
                "{g:?}"
            );
        }
        for g in [Goal::YellowCross, Goal::Oll, Goal::Cmll, Goal::LseEo] {
            assert!(drill_goal_met(3, &left_u(3), g), "{g:?}");
        }
    }

    #[test]
    fn merged_follow_tokens_still_reach_the_goal() {
        // 모든 단계·상황·공식: 합친 낱말을 시작 모양에 차례로 두면 정확히 통과 모양이다(합쳐도 같은 수). 시작 위치 무작위를
        // 켜 앞 돌리기가 붙는 공식이 생기게 한다
        let mut merged = 0;
        for stage in crate::practice_data::PRACTICE_STAGES {
            for c in stage.cases {
                let mut d = DrillSession::new(stage.id, c.id, 11, true).unwrap();
                for i in 0..d.algs().len() {
                    if !d.set_follow(Some(i)) {
                        continue;
                    }
                    let t = d.follow_tokens().to_vec();
                    let alg = case_algs(c)[i];
                    let (pre, post) = drill_align(stage, c, &d.start, alg).unwrap();
                    let parts =
                        alg_tokens(&pre).len() + alg_tokens(alg).len() + alg_tokens(&post).len();
                    if t.len() < parts {
                        merged += 1;
                    }
                    let mut s = d.start.clone();
                    for tok in &t {
                        s = apply_moves(stage.n, &s, &parse(stage.n, tok));
                    }
                    assert!(
                        drill_goal_met(stage.n, &s, d.goal()),
                        "{} {} {t:?}",
                        stage.id,
                        c.id
                    );
                }
            }
        }
        assert!(merged > 0, "합쳐진 공식이 하나도 없다");
    }
}
