//! 목표 판정(`apps/web/src/cube/learn/judge.ts`의 층 목표, `algs/check.ts`의 `llDone`).
//! 모두 "지금 보이는 색"으로 본다. 홀수 크기는 면 정가운데 색이 기준이고, 짝수 크기는 큐브 전체 방향 24가지 중 하나라도
//! 맞으면 맞은 것으로 본다. 힌트(OLL·PLL 알아보기)에 쓰는 목표만 옮겼다.

use crate::groups::{cube_groups, piece_faces};
use crate::notation::CubeMove;
use crate::state::{apply_move, face_colors, is_solved, rotated_solved, State};
use crate::topology::{cube_rotations, cube_topology, PieceKind, B, D, F, L, OPPOSITE_FACE, R, U};

const WHITE: u8 = U as u8;
/// 흰색 맞은편(엔진 색 번호: 흰0 빨1 초2 노3 주4 파5)
const YELLOW: u8 = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Goal {
    /// 다 맞춤(큐브 전체 방향만 봐준다)
    Solved,
    /// 흰 십자
    Cross,
    /// 첫 두 층(십자 + 첫 층 코너 + 둘째 층 엣지 + 센터)
    F2l,
    /// F2L + 윗면 엣지 방향(노란 십자)
    YellowCross,
    /// F2L + 윗면 한 색
    Oll,
    /// OLL + 윗면 돌리기 하나로 윗층 코너가 맞음
    YellowCorners,
    /// 초보자 옆면 맞추기: F2L + 윗면 돌리기 하나로 윗층 엣지가 맞음
    YellowEdges,
    /// 초보자 코너 자리: 옆면 맞추기 + 윗층 코너가 제자리(방향은 안 봄)
    LlCornersPlaced,
    /// 다 맞음, 어느 면이든 한 번 돌리기는 봐준다
    Ll,
    /// 2×2 오르테가 위아래 면: 흰 면과 그 맞은편 노란 면이 한 색(옆색은 안 봄)
    BothFaces,
    /// 큰 큐브 센터: 면마다 센터 블럭이 한 색
    Centers,
    /// 큰 큐브 엣지 묶기: 센터 + 엣지 줄마다 한 엣지로 묶임
    EdgesPaired,
    /// 첫 층(흰 십자 + 흰 코너 넷)
    FirstLayer,
    /// 2×2 위 코너 자리: 첫 층 + 윗면 돌리기 하나 안에서 위 코너 넷이 제자리(방향은 안 봄)
    CornersPlaced2,
    /// 페트루스 2×2×2: 지금 쥔 방향의 왼쪽-뒤-아래 구석(위·오른쪽·앞면에 닿지 않는 조각)
    Petrus222,
    /// 페트루스 2×2×3: 지금 쥔 방향의 왼쪽 아래 두 층(위·오른쪽 면에 닿지 않는 조각)
    Petrus223,
    /// 페트루스 F2L: 지금 쥔 방향의 아래 두 층(윗면에 닿지 않는 조각, 바닥 색은 안 봄)
    PetrusF2l,
    /// 엣지 방향(ZZ·페트루스): 나쁜 엣지 없음, 센터 색 기준
    Eo,
    /// 루 첫 블록: 지금 쥔 방향의 왼쪽 1×2×3(왼쪽 면에 닿고 윗면에 닿지 않는 조각)
    RouxFb,
    /// 루 두 블록(왼쪽·오른쪽 1×2×3)
    RouxSb,
    /// 루 CMLL: 두 블록 + 위 코너(윗면 돌리기 하나는 봐준다)
    Cmll,
    /// 루 LSE 엣지 방향: CMLL + 위·아래 센터가 위·아래 색, 엣지 여섯의 위·아래 색 스티커가 위나 아래
    LseEo,
    /// 루 LSE 왼쪽·오른쪽: 엣지 방향 + 위-왼쪽·위-오른쪽 엣지
    LseUlur,
    /// 야우: 흰·노랑 센터 + 흰 십자 엣지 셋
    YauCross3,
    /// 야우: 센터 여섯 + 흰 십자 엣지 셋
    YauCenters,
    /// 야우: 센터 여섯 + 흰 십자 엣지 넷
    YauCross,
    /// 코너 먼저 첫 층 코너: 흰 코너 넷(센터 색 기준, 엣지는 안 봄)
    CfWhiteCorners,
    /// 코너 먼저 위 코너 자리: 흰 코너 넷 + 맞은편 코너 넷이 제자리(방향은 안 봄)
    CfCornersPlaced,
    /// 코너 먼저 코너 여덟: 코너 여덟이 제자리·바른 방향(센터 색 기준)
    CfCorners,
    /// 코너 먼저 흰 엣지: 코너 여덟 + 흰 면 엣지 넷(가운데 층이 센터를 옮겨 큐브 전체 방향 24가지로 본다)
    CfWhiteEdges,
    /// 코너 먼저 노란 엣지: 코너 여덟 + 흰·노란 면 엣지 여덟(방향 24가지)
    CfYellowEdges,
}

impl Goal {
    /// 사이트 목표 이름(`GoalName`)에서. 「second-layer」는 F2L과 같은 판정이다
    pub fn from_id(id: &str) -> Option<Goal> {
        Some(match id {
            "solved" => Goal::Solved,
            "white-cross" | "cross" => Goal::Cross,
            "second-layer" | "f2l" => Goal::F2l,
            "yellow-cross" => Goal::YellowCross,
            // 2×2 윗면 한 색은 사이트에서도 OLL과 같은 판정(첫 층 + 윗면)
            "oll" | "2x2-top-face" => Goal::Oll,
            "2x2-both-faces" => Goal::BothFaces,
            "centers" => Goal::Centers,
            "edges-paired" => Goal::EdgesPaired,
            "yellow-corners" => Goal::YellowCorners,
            "yellow-edges" => Goal::YellowEdges,
            "ll-corners-placed" => Goal::LlCornersPlaced,
            "ll" => Goal::Ll,
            "first-layer" | "2x2-first-layer" => Goal::FirstLayer,
            "2x2-corners-placed" => Goal::CornersPlaced2,
            "petrus-222" => Goal::Petrus222,
            "petrus-223" => Goal::Petrus223,
            "petrus-f2l" => Goal::PetrusF2l,
            "eo" => Goal::Eo,
            "roux-fb" => Goal::RouxFb,
            "roux-sb" => Goal::RouxSb,
            "cmll" => Goal::Cmll,
            "lse-eo" => Goal::LseEo,
            "lse-ulur" => Goal::LseUlur,
            "yau-cross3" => Goal::YauCross3,
            "yau-centers" => Goal::YauCenters,
            "yau-cross" => Goal::YauCross,
            "cf-white-corners" => Goal::CfWhiteCorners,
            "cf-corners-placed" => Goal::CfCornersPlaced,
            "cf-corners" => Goal::CfCorners,
            "cf-white-edges" => Goal::CfWhiteEdges,
            "cf-yellow-edges" => Goal::CfYellowEdges,
            _ => return None,
        })
    }
}

/// 큐브 전체 방향 24가지마다 "자리 면 → 있어야 할 색"
fn all_frames(n: usize) -> Vec<[u8; 6]> {
    let nn = n * n;
    cube_rotations()
        .iter()
        .map(|g| {
            let c = face_colors(n, &rotated_solved(n, g));
            std::array::from_fn(|f| c[f * nn])
        })
        .collect()
}

/// 판정에 쓸 기준 방향들. 홀수 크기는 정가운데 색 하나로 정해진다
fn frames_of(n: usize, colors: &[u8]) -> Vec<[u8; 6]> {
    if n.is_multiple_of(2) {
        return all_frames(n);
    }
    let nn = n * n;
    let mid = (nn - 1) / 2;
    vec![std::array::from_fn(|f| colors[f * nn + mid])]
}

struct View<'a> {
    n: usize,
    colors: &'a [u8],
    frame: [u8; 6],
    top: usize,
}

fn piece_ok(v: &View, piece: usize) -> bool {
    let topo = cube_topology(v.n);
    topo.pieces[piece]
        .stickers
        .iter()
        .all(|&s| v.colors[s] == v.frame[topo.stickers[s].face])
}

fn all_ok(v: &View, pieces: &[usize]) -> bool {
    pieces.iter().all(|&p| piece_ok(v, p))
}

/// 조각 하나가 제자리인가(방향은 안 본다)
fn piece_placed(v: &View, piece: usize) -> bool {
    let topo = cube_topology(v.n);
    let stickers = &topo.pieces[piece].stickers;
    let mut have: Vec<u8> = stickers.iter().map(|&s| v.colors[s]).collect();
    let mut want: Vec<u8> = stickers
        .iter()
        .map(|&s| v.frame[topo.stickers[s].face])
        .collect();
    have.sort_unstable();
    want.sort_unstable();
    have == want
}

/// 같은 묶음(면마다)의 칸이 모두 한 색인가: 묶음 열쇠는 `key(스티커)`, 빈 묶음은 맞음
fn uniform_by(colors: &[u8], stickers: impl Iterator<Item = (usize, usize)>) -> bool {
    let mut seen: Vec<(usize, u8)> = Vec::new();
    for (key, s) in stickers {
        match seen.iter().find(|(k, _)| *k == key) {
            Some(&(_, c)) if c != colors[s] => return false,
            Some(_) => {}
            None => seen.push((key, colors[s])),
        }
    }
    true
}

/// 큰 큐브 센터가 맞았나(사이트 `centersSolved`): 면마다 센터 블럭 칸이 한 색
fn centers_solved(n: usize, colors: &[u8]) -> bool {
    let topo = cube_topology(n);
    uniform_by(
        colors,
        topo.pieces
            .iter()
            .filter(|p| matches!(p.kind, PieceKind::Center | PieceKind::InnerCenter))
            .flat_map(|p| p.stickers.iter().map(|&s| (topo.stickers[s].face, s))),
    )
}

/// 엣지 줄(두 면 사이 한 줄)마다 칸이 면마다 한 색인가(사이트 `unpairedEdgeLines` = 0)
fn edges_paired(n: usize, colors: &[u8]) -> bool {
    let topo = cube_topology(n);
    let mut lines: Vec<((usize, usize), Vec<usize>)> = Vec::new();
    for p in topo
        .pieces
        .iter()
        .filter(|p| matches!(p.kind, PieceKind::Edge | PieceKind::Wing))
    {
        let mut faces: Vec<usize> = p.stickers.iter().map(|&s| topo.stickers[s].face).collect();
        faces.sort_unstable();
        let key = (faces[0], faces[1]);
        match lines.iter_mut().find(|(k, _)| *k == key) {
            Some((_, list)) => list.extend(&p.stickers),
            None => lines.push((key, p.stickers.clone())),
        }
    }
    lines.iter().all(|(_, stickers)| {
        uniform_by(colors, stickers.iter().map(|&s| (topo.stickers[s].face, s)))
    })
}

/// 닿은 면 가운데 하나라도 `faces`에 드나
fn has(piece_faces_: &[usize], faces: &[usize]) -> bool {
    piece_faces_.iter().any(|f| faces.contains(f))
}

/// 닿은 면 조건에 맞는 조각 자리(센터 포함, 사이트 `judge-methods.ts` `slab`)
fn slab(n: usize, pred: impl Fn(&[usize]) -> bool) -> Vec<usize> {
    (0..cube_topology(n).pieces.len())
        .filter(|&p| pred(&piece_faces(n, p)))
        .collect()
}

/// 조각들이 큐브 전체 방향 24가지 중 하나에서 모두 제자리·바른 방향인가(사이트 `judge-methods.ts` `any`)
fn any_frame(n: usize, colors: &[u8], pieces: &[usize]) -> bool {
    all_frames(n).into_iter().any(|frame| {
        let v = View {
            n,
            colors,
            frame,
            top: U,
        };
        all_ok(&v, pieces)
    })
}

/// 루 1×2×3 블록: 옆면 `side`에 닿고 윗면에 닿지 않는 자리(옆 센터 포함)
fn roux_block(n: usize, side: usize) -> Vec<usize> {
    slab(n, |f| f.contains(&side) && !f.contains(&U))
}

/// 엣지 조각 가운데 닿은 면 조건에 맞는 것
fn edge_slab(n: usize, pred: impl Fn(&[usize]) -> bool) -> Vec<usize> {
    let topo = cube_topology(n);
    slab(n, pred)
        .into_iter()
        .filter(|&p| topo.pieces[p].kind == PieceKind::Edge)
        .collect()
}

/// 윗면 돌리기 몇 번까지 봐주나: 강 판정은 넷 다, 연습 통과(`exact`)는 돌리지 않은 것만(docs/47 16-84)
fn top_turns(exact: bool) -> std::ops::Range<usize> {
    0..if exact { 1 } else { 4 }
}

/// 루 마지막 단계들(사이트 `rouxLast`): 두 블록 + 위 코너가 윗면 돌리기 하나 안에서(`exact`면 돌리지 않고) 맞고, 단계마다 더 볼 것
fn roux_last(n: usize, state: &State, goal: Goal, exact: bool) -> bool {
    let topo = cube_topology(n);
    let top_corners: Vec<usize> = slab(n, |f| f.contains(&U))
        .into_iter()
        .filter(|&p| topo.pieces[p].kind == PieceKind::Corner)
        .collect();
    let pieces = [roux_block(n, L), roux_block(n, R), top_corners].concat();
    // LSE가 다루는 엣지 여섯(위 넷 + 아래 앞·뒤)과 위-왼쪽·위-오른쪽 엣지
    let lse = edge_slab(n, |f| f.contains(&U) || (f.contains(&D) && has(f, &[F, B])));
    let ulur = edge_slab(n, |f| f.contains(&U) && has(f, &[L, R]));
    let nn = n * n;
    let mid = (nn - 1) / 2;
    top_turns(exact).any(|k| {
        let s = turn_face(n, state, U, k);
        let colors = face_colors(n, &s);
        all_frames(n).into_iter().any(|fr| {
            let v = View {
                n,
                colors: &colors,
                frame: fr,
                top: U,
            };
            if !all_ok(&v, &pieces) {
                return false;
            }
            if goal == Goal::Cmll {
                return true;
            }
            let ud = [fr[U], fr[D]];
            let oriented = ud.contains(&colors[U * nn + mid])
                && ud.contains(&colors[D * nn + mid])
                && lse
                    .iter()
                    .all(|&p| sticker_on(n, &colors, p, &ud, &[U, D]).unwrap_or(false));
            oriented && (goal == Goal::LseEo || all_ok(&v, &ulur))
        })
    })
}

/// 센터 블럭(정가운데·안쪽 센터) 스티커: (면, 스티커) 차례
fn center_stickers(n: usize) -> Vec<(usize, usize)> {
    let topo = cube_topology(n);
    topo.pieces
        .iter()
        .filter(|p| matches!(p.kind, PieceKind::Center | PieceKind::InnerCenter))
        .flat_map(|p| p.stickers.iter().map(|&s| (topo.stickers[s].face, s)))
        .collect()
}

/// 면 f의 센터 블럭이 모두 color인가(사이트 `centerFaceIs`)
fn center_face_is(centers: &[(usize, usize)], colors: &[u8], f: usize, color: u8) -> bool {
    centers
        .iter()
        .all(|&(face, s)| face != f || colors[s] == color)
}

/// 야우 목표(사이트 `judge-methods.ts` yau-*): 흰 센터가 있는 면(맞은편이 노랑) 기준, 흰 면 쪽 십자 엣지 줄 수
fn yau_goal(n: usize, colors: &[u8], goal: Goal) -> bool {
    let centers = center_stickers(n);
    let Some(white) = (0..6).find(|&f| {
        center_face_is(&centers, colors, f, WHITE)
            && center_face_is(&centers, colors, OPPOSITE_FACE[f], YELLOW)
    }) else {
        return false;
    };
    // 면마다 첫 센터 스티커 색(센터가 없는 면은 없다: 야우는 4×4)
    let own: [u8; 6] = std::array::from_fn(|f| {
        centers
            .iter()
            .find(|&&(face, _)| face == f)
            .map_or(255, |&(_, s)| colors[s])
    });
    let all = goal != Goal::YauCross3;
    if all && !(0..6).all(|f| center_face_is(&centers, colors, f, own[f])) {
        return false;
    }
    let topo = cube_topology(n);
    let lines: Vec<Vec<usize>> = (0..6)
        .filter(|&g| g != white && g != OPPOSITE_FACE[white])
        .map(|g| {
            slab(n, |f| f.contains(&white) && f.contains(&g))
                .into_iter()
                .filter(|&p| matches!(topo.pieces[p].kind, PieceKind::Edge | PieceKind::Wing))
                .collect()
        })
        .collect();
    // 센터가 다 맞았으면 면마다 센터 색을 기준으로 센다(옆 센터가 십자와 어긋나 돌아간 것을 걸러 낸다)
    let frames = if all { vec![own] } else { all_frames(n) };
    let best = frames
        .into_iter()
        .filter(|fr| fr[white] == WHITE)
        .map(|frame| {
            let v = View {
                n,
                colors,
                frame,
                top: U,
            };
            lines.iter().filter(|pieces| all_ok(&v, pieces)).count()
        })
        .max()
        .unwrap_or(0);
    best >= if goal == Goal::YauCross { 4 } else { 3 }
}

/// 홀수 크기의 센터 색 기준(사이트 `judge-methods.ts` `centerFrame`, 짝수 크기는 면 첫 칸)
fn center_frame(n: usize, colors: &[u8]) -> [u8; 6] {
    let nn = n * n;
    let mid = (nn - 1) / 2;
    std::array::from_fn(|f| colors[f * nn + mid])
}

/// 닿은 면 조건에 맞는 코너 조각
fn corner_slab(n: usize, pred: impl Fn(&[usize]) -> bool) -> Vec<usize> {
    let topo = cube_topology(n);
    slab(n, pred)
        .into_iter()
        .filter(|&p| topo.pieces[p].kind == PieceKind::Corner)
        .collect()
}

/// 코너 먼저 「코너 여덟」 걸음의 목표(사이트 `judge-methods.ts` `cornersFirstCorners`, 센터 색 기준, 엣지는 안 본다)
fn corners_first_corners(n: usize, colors: &[u8], goal: Goal) -> bool {
    let frame = center_frame(n, colors);
    let v = View {
        n,
        colors,
        frame,
        top: U,
    };
    let white = frame.iter().position(|&c| c == WHITE).unwrap_or(0);
    let yellow = frame.iter().position(|&c| c == YELLOW).unwrap_or(0);
    let corners = |f: usize| corner_slab(n, |x| x.contains(&f));
    if goal == Goal::CfCorners {
        return all_ok(&v, &[corners(white), corners(yellow)].concat());
    }
    if !all_ok(&v, &corners(white)) {
        return false;
    }
    goal == Goal::CfWhiteCorners || corners(yellow).iter().all(|&p| piece_placed(&v, p))
}

/// 코너 먼저 흰·노란 엣지 목표(사이트 `judge-methods.ts`): 가운데 층을 돌려 옆 센터가 비켜도 되게 센터가 아니라 큐브
/// 전체 방향 24가지 가운데 하나에서 코너 여덟과 흰 면(노란 엣지면 노란 면도)에 닿은 엣지가 맞으면
fn corners_first_edges(n: usize, colors: &[u8], goal: Goal) -> bool {
    let all_corners = corner_slab(n, |_| true);
    let topo = cube_topology(n);
    let edges_on = |f: usize| -> Vec<usize> {
        slab(n, |x| x.contains(&f))
            .into_iter()
            .filter(|&p| topo.pieces[p].kind == PieceKind::Edge)
            .collect()
    };
    all_frames(n).into_iter().any(|frame| {
        let v = View {
            n,
            colors,
            frame,
            top: U,
        };
        if !all_ok(&v, &all_corners) {
            return false;
        }
        let mut faces = vec![frame.iter().position(|&c| c == WHITE).unwrap_or(0)];
        if goal == Goal::CfYellowEdges {
            faces.push(frame.iter().position(|&c| c == YELLOW).unwrap_or(0));
        }
        faces.iter().all(|&f| all_ok(&v, &edges_on(f)))
    })
}

/// 조각의 스티커 가운데 `want` 색인 첫 스티커가 `faces` 가운데 한 면에 있나(그런 스티커가 없으면 `None`)
fn sticker_on(n: usize, colors: &[u8], piece: usize, want: &[u8], faces: &[usize]) -> Option<bool> {
    let topo = cube_topology(n);
    topo.pieces[piece]
        .stickers
        .iter()
        .find(|&&s| want.contains(&colors[s]))
        .map(|&s| faces.contains(&topo.stickers[s].face))
}

/// ZZ의 엣지 방향(사이트 `edgesOriented`): 엣지마다 기준 스티커(위·아래 색, 없으면 앞·뒤 색)가 기준 면(위·아래에 닿은
/// 자리면 위·아래, 가운데 줄이면 앞·뒤)에 있으면 바른 방향
fn edges_oriented(n: usize, colors: &[u8], fr: &[u8; 6]) -> bool {
    let ud = [fr[U], fr[D]];
    let fb = [fr[F], fr[B]];
    let topo = cube_topology(n);
    (0..topo.pieces.len())
        .filter(|&p| topo.pieces[p].kind == PieceKind::Edge)
        .all(|p| {
            let faces = piece_faces(n, p);
            let ref_faces: &[usize] = if has(&faces, &[U, D]) {
                &[U, D]
            } else {
                &[F, B]
            };
            sticker_on(n, colors, p, &ud, ref_faces)
                .or_else(|| sticker_on(n, colors, p, &fb, ref_faces))
                .unwrap_or(false)
        })
}

fn face_is(n: usize, colors: &[u8], f: usize, color: u8) -> bool {
    let nn = n * n;
    (0..nn).all(|k| colors[f * nn + k] == color)
}

fn top_edges_oriented(v: &View, edges: &[usize]) -> bool {
    let topo = cube_topology(v.n);
    edges.iter().all(|&p| {
        topo.pieces[p]
            .stickers
            .iter()
            .all(|&s| topo.stickers[s].face != v.top || v.colors[s] == v.frame[v.top])
    })
}

/// 면 f를 바깥에서 볼 때 시계 방향으로 한 번 돌리는 수
pub fn face_turn(n: usize, f: usize) -> CubeMove {
    // U R F는 + 쪽 1층, D L B는 - 쪽(n층)을 반대 방향으로
    let (axis, positive) = [
        (1, true),
        (0, true),
        (2, true),
        (1, false),
        (0, false),
        (2, false),
    ][f];
    if positive {
        CubeMove {
            axis,
            from: 1,
            to: 1,
            turns: 1,
        }
    } else {
        CubeMove {
            axis,
            from: n,
            to: n,
            turns: 3,
        }
    }
}

/// 자리 면 f를 k번 돌린 상태
fn turn_face(n: usize, state: &State, f: usize, k: usize) -> State {
    let m = face_turn(n, f);
    let mut s = state.clone();
    for _ in 0..k {
        s = apply_move(n, &s, &m);
    }
    s
}

fn frame_goal(goal: Goal, v: &View, state: &State, exact: bool) -> bool {
    let n = v.n;
    let white = v.frame.iter().position(|&c| c == WHITE).unwrap_or(0);
    let g = cube_groups(n, white);
    match goal {
        Goal::Solved
        | Goal::Ll
        | Goal::BothFaces
        | Goal::Centers
        | Goal::EdgesPaired
        | Goal::Petrus222
        | Goal::Petrus223
        | Goal::PetrusF2l
        | Goal::Eo
        | Goal::RouxFb
        | Goal::RouxSb
        | Goal::Cmll
        | Goal::LseEo
        | Goal::LseUlur
        | Goal::YauCross3
        | Goal::YauCenters
        | Goal::YauCross
        | Goal::CfWhiteCorners
        | Goal::CfCornersPlaced
        | Goal::CfCorners
        | Goal::CfWhiteEdges
        | Goal::CfYellowEdges => {
            unreachable!()
        }
        Goal::Cross => all_ok(v, &g.cross),
        Goal::FirstLayer => all_ok(v, &g.cross) && all_ok(v, &g.first_layer_corners),
        Goal::CornersPlaced2 => {
            all_ok(v, &g.first_layer_corners)
                && top_turns(exact).any(|k| {
                    let s = turn_face(n, state, v.top, k);
                    let colors = face_colors(n, &s);
                    let tv = View {
                        colors: &colors,
                        ..*v
                    };
                    g.last_layer_corners.iter().all(|&p| piece_placed(&tv, p))
                })
        }
        Goal::F2l => all_ok(v, &g.f2l),
        Goal::YellowCross => all_ok(v, &g.f2l) && top_edges_oriented(v, &g.last_layer_edges),
        Goal::Oll => all_ok(v, &g.f2l) && face_is(n, v.colors, v.top, v.frame[v.top]),
        Goal::YellowCorners => {
            if !frame_goal(Goal::Oll, v, state, false) {
                return false;
            }
            top_turns(exact).any(|k| {
                let s = turn_face(n, state, v.top, k);
                let colors = face_colors(n, &s);
                let tv = View {
                    colors: &colors,
                    ..*v
                };
                all_ok(&tv, &g.last_layer_corners)
            })
        }
        Goal::YellowEdges | Goal::LlCornersPlaced => {
            if !all_ok(v, &g.f2l) {
                return false;
            }
            top_turns(exact).any(|k| {
                let s = turn_face(n, state, v.top, k);
                let colors = face_colors(n, &s);
                let tv = View {
                    colors: &colors,
                    ..*v
                };
                all_ok(&tv, &g.last_layer_edges)
                    && (goal == Goal::YellowEdges
                        || g.last_layer_corners.iter().all(|&p| piece_placed(&tv, p)))
            })
        }
    }
}

/// 목표가 됐나(사이트 `goalMet`)
pub fn goal_met(n: usize, state: &State, goal: Goal) -> bool {
    judge_goal(n, state, goal, false)
}

/// 상황 반복 연습의 통과(docs/47 16-84, 사이트 `drillGoalMet`). [`goal_met`]과 같되 남은 윗면 돌리기를 봐주지 않는다: 강
/// 판정이 윗면 돌리기 하나를 봐주는 마지막 층 자리 목표(`Ll`·옆면 맞추기·코너 자리·코너 방향·2×2 코너 자리·루 LSE 왼오른 엣지)도
/// 돌리지 않은 모양에서 맞아야 통과다. 판정은 센터 색(짝수 크기는 큐브 전체 방향) 기준이라 큐브를 통째로 돌려도 맞으면
/// 통과다. 방향만 보는 목표(노란 십자·OLL 등)는 윗면 돌리기가 결과를 바꾸지 않아 [`goal_met`]과 같다
pub fn drill_goal_met(n: usize, state: &State, goal: Goal) -> bool {
    judge_goal(n, state, goal, true)
}

fn judge_goal(n: usize, state: &State, goal: Goal, exact: bool) -> bool {
    if goal == Goal::Solved || (exact && goal == Goal::Ll) {
        return is_solved(n, state);
    }
    if goal == Goal::Ll {
        return (0..6).any(|f| (0..4).any(|k| is_solved(n, &turn_face(n, state, f, k))));
    }
    let colors = face_colors(n, state);
    match goal {
        Goal::BothFaces => {
            return (0..6).any(|f| {
                face_is(n, &colors, f, WHITE) && face_is(n, &colors, OPPOSITE_FACE[f], YELLOW)
            })
        }
        Goal::Centers => return centers_solved(n, &colors),
        Goal::EdgesPaired => return centers_solved(n, &colors) && edges_paired(n, &colors),
        // 다른 해법 목표(사이트 `judge-methods.ts`): 지금 쥔 방향의 자리로 보고, 색은 큐브 전체 방향 24가지 중 하나
        Goal::Petrus222 => return any_frame(n, &colors, &slab(n, |f| !has(f, &[U, R, F]))),
        Goal::Petrus223 => return any_frame(n, &colors, &slab(n, |f| !has(f, &[U, R]))),
        Goal::PetrusF2l => return any_frame(n, &colors, &slab(n, |f| !has(f, &[U]))),
        Goal::Eo => return edges_oriented(n, &colors, &center_frame(n, &colors)),
        Goal::RouxFb => return any_frame(n, &colors, &roux_block(n, L)),
        Goal::RouxSb => {
            return any_frame(n, &colors, &[roux_block(n, L), roux_block(n, R)].concat())
        }
        // CMLL·LSE 방향은 연습에서도 남은 윗면 돌리기를 봐준다: 루는 LSE 동안 윗면을 자유롭게 돌려 이 두 단계 끝의
        // 윗면 위치가 다음 단계에 영향이 없다. LSE 왼오른 엣지는 다음 단계(마지막 네 엣지)가 왼·오른 엣지가 제자리라고
        // 보고 시작하므로 정확히 맞춰야 한다(docs/47 16-84, 사이트 `methodGoalMet`)
        Goal::Cmll | Goal::LseEo | Goal::LseUlur => {
            return roux_last(n, state, goal, exact && goal == Goal::LseUlur)
        }
        Goal::YauCross3 | Goal::YauCenters | Goal::YauCross => return yau_goal(n, &colors, goal),
        Goal::CfWhiteCorners | Goal::CfCornersPlaced | Goal::CfCorners => {
            return corners_first_corners(n, &colors, goal)
        }
        Goal::CfWhiteEdges | Goal::CfYellowEdges => return corners_first_edges(n, &colors, goal),
        _ => {}
    }
    frames_of(n, &colors).into_iter().any(|frame| {
        let white = frame.iter().position(|&c| c == WHITE).unwrap_or(0);
        let v = View {
            n,
            colors: &colors,
            frame,
            top: OPPOSITE_FACE[white],
        };
        frame_goal(goal, &v, state, exact)
    })
}

/// 홀수 크기에서 흰 센터 맞은편(윗면) 자리 면
fn top_face_odd(n: usize, state: &State) -> usize {
    let colors = face_colors(n, state);
    let nn = n * n;
    let mid = (nn - 1) / 2;
    let white = (0..6).find(|&f| colors[f * nn + mid] == WHITE).unwrap_or(0);
    OPPOSITE_FACE[white]
}

/// 윗면 돌리기 하나만 남았거나 다 맞음(사이트 `check.ts` `llDone`). 2×2는 위·아래 층 돌리기를 모두 봐준다
pub fn ll_done(n: usize, state: &State) -> bool {
    if n % 2 == 1 {
        let top = top_face_odd(n, state);
        return (0..4).any(|k| is_solved(n, &turn_face(n, state, top, k)));
    }
    (0..4).any(|a| {
        let s = turn_face(n, state, crate::topology::U, a);
        (0..4).any(|b| is_solved(n, &turn_face(n, &s, crate::topology::D, b)))
    })
}
