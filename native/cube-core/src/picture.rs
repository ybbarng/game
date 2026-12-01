//! 그림 큐브(가운데 방향까지 맞추기, docs/55) 섞기(`packages/cube-scramble/src/picture.ts`·`index.ts`
//! `scramblePicture333`). 같은 씨앗이면 사이트와 같은 섞기 글이 나온다(공통 자료 `picture.json`).
//!
//! 가운데 돌리기 공식은 Jaap Scherphuis 「Rubik's Cube 3x3x3」 해법 1의 8단계에서 옮겼다(docs/55 6절).

use crate::rng::Rng;
use crate::scramble::scramble_333;

const FACES: [char; 6] = ['U', 'R', 'F', 'D', 'L', 'B'];
const NORMAL: [[i32; 3]; 6] = [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
    [-1, 0, 0],
    [0, 0, -1],
];

const ADJACENT_PAIR: &str = "R L' F B' U D' R{x} U' D F' B R' L U{y}";
const OPPOSITE_PAIR: &str = "R L' F2 B2 R L' U{y} R L' F2 B2 R L' D{x}";
const HALF_TURN: &str = "R L U2 R' L' U R L U2 R' L' U";
const SUFFIX: [&str; 4] = ["", "", "2", "'"];

fn index_of(f: char) -> usize {
    FACES.iter().position(|&c| c == f).expect("면 글자")
}

fn face_of(v: [i32; 3]) -> usize {
    NORMAL
        .iter()
        .position(|&n| n == v)
        .expect("면을 찾지 못했다")
}

fn cross(a: [i32; 3], b: [i32; 3]) -> [i32; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn neg(v: [i32; 3]) -> [i32; 3] {
    [-v[0], -v[1], -v[2]]
}

fn is_opposite(a: usize, b: usize) -> bool {
    NORMAL[a] == neg(NORMAL[b])
}

/// 처음으로 a와 이웃한 면(면 차례 U R F D L B)
fn first_neighbor(a: usize) -> usize {
    (0..6)
        .find(|&f| f != a && !is_opposite(f, a))
        .expect("이웃 면")
}

/// 큐브를 통째로 돌려 U가 `up`, R이 `right` 자리로 가게 했을 때의 면 글자 바꿈(면 차례 U R F D L B)
fn relabel(up: usize, right: usize) -> [usize; 6] {
    let u = NORMAL[up];
    let r = NORMAL[right];
    let f = cross(r, u);
    [
        up,
        right,
        face_of(f),
        face_of(neg(u)),
        face_of(neg(r)),
        face_of(neg(f)),
    ]
}

fn fill(template: &str, map: [usize; 6], x: usize, y: usize) -> String {
    template
        .replacen("{x}", SUFFIX[x], 1)
        .replacen("{y}", SUFFIX[y], 1)
        .split(' ')
        .map(|t| {
            let mut chars = t.chars();
            let f = chars.next().expect("수");
            format!("{}{}", FACES[map[index_of(f)]], chars.as_str())
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn pair_algorithm(a: usize, b: usize, y: usize) -> String {
    let x = (4 - y) % 4;
    if is_opposite(a, b) {
        fill(OPPOSITE_PAIR, relabel(a, first_neighbor(a)), x, y)
    } else {
        fill(ADJACENT_PAIR, relabel(a, b), x, y)
    }
}

fn half_turn_algorithm(a: usize) -> String {
    fill(HALF_TURN, relabel(a, first_neighbor(a)), 0, 0)
}

/// 맞춘 3×3에 두면 조각은 모두 제자리이고 가운데만 `turns`(면 차례 U R F D L B, 시계 방향 90° 횟수)만큼 도는 공식.
/// 합이 홀수면 만들 수 없어 `None`(사이트는 오류를 던진다)
pub fn center_twist_algorithm(turns: [u8; 6]) -> Option<String> {
    let mut w: Vec<usize> = turns.iter().map(|&t| (t % 4) as usize).collect();
    if w.iter().sum::<usize>() % 2 != 0 {
        return None;
    }
    let mut parts: Vec<String> = vec![];
    let odd: Vec<usize> = (0..6).filter(|&i| w[i] % 2 == 1).collect();
    for pair in odd.chunks(2) {
        let (a, b) = (pair[0], pair[1]);
        let y = w[a];
        parts.push(pair_algorithm(a, b, y));
        w[a] = 0;
        w[b] = (w[b] + y) % 4;
    }
    let half: Vec<usize> = (0..6).filter(|&i| w[i] == 2).collect();
    for pair in half.chunks(2) {
        if pair.len() == 2 {
            parts.push(pair_algorithm(pair[0], pair[1], 2));
        } else {
            parts.push(half_turn_algorithm(pair[0]));
        }
    }
    Some(parts.join(" "))
}

fn axis_of(f: char) -> usize {
    match f {
        'U' | 'D' => 0,
        'R' | 'L' => 1,
        _ => 2,
    }
}

/// 면 돌리기 글 줄이기: 같은 축이 잇달아 나오면 면마다 합치고(처음 나온 차례로), 0이 되면 지운다. 바뀌지 않을 때까지
pub fn simplify_face_turns(text: &str) -> String {
    let mut moves: Vec<String> = text.split_whitespace().map(str::to_string).collect();
    loop {
        let mut out: Vec<String> = vec![];
        let mut i = 0;
        while i < moves.len() {
            let axis = axis_of(moves[i].chars().next().expect("수"));
            let mut order: Vec<char> = vec![];
            let mut sum = [0usize; 6];
            while i < moves.len() && axis_of(moves[i].chars().next().expect("수")) == axis {
                let m = &moves[i];
                let f = m.chars().next().expect("수");
                let q = if m.ends_with('2') {
                    2
                } else if m.ends_with('\'') {
                    3
                } else {
                    1
                };
                if !order.contains(&f) {
                    order.push(f);
                }
                let k = index_of(f);
                sum[k] = (sum[k] + q) % 4;
                i += 1;
            }
            for f in order {
                let q = sum[index_of(f)];
                if q != 0 {
                    out.push(format!("{f}{}", SUFFIX[q]));
                }
            }
        }
        if out.len() == moves.len() {
            return out.join(" ");
        }
        moves = out;
    }
}

/// 그림 큐브 3×3 섞기 글(사이트 `scramblePicture333(seed).text`, 대회 종목 아님)
pub fn scramble_picture_333(seed: u32) -> String {
    let mut rng = Rng::new(seed);
    let pieces = scramble_333(&mut rng, None);
    let mut turns = [0u8; 6];
    let mut sum = 0u32;
    for t in turns.iter_mut().take(5) {
        let v = rng.next_int(4);
        *t = v as u8;
        sum += v;
    }
    turns[5] = (2 * rng.next_int(2) + sum % 2) as u8;
    let centers = center_twist_algorithm(turns).expect("합이 짝수다");
    simplify_face_turns(&format!("{centers} {pieces}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{apply_alg, is_solved_with, solved_cube};

    #[test]
    fn center_algorithm_keeps_pieces_and_turns_only_centers() {
        // 이웃 두 면 U 시계·R 반시계: 일반 판정은 맞고 그림 판정은 안 맞는다
        let alg = center_twist_algorithm([1, 3, 0, 0, 0, 0]).expect("짝");
        assert_eq!(alg, "R L' F B' U D' R' U' D F' B R' L U");
        let s = apply_alg(3, &solved_cube(3), &alg).expect("표기");
        assert!(is_solved_with(3, &s, false));
        assert!(!is_solved_with(3, &s, true));
    }

    #[test]
    fn odd_sum_is_impossible() {
        assert_eq!(center_twist_algorithm([1, 0, 0, 0, 0, 0]), None);
    }

    #[test]
    fn simplify_merges_same_axis() {
        assert_eq!(simplify_face_turns("R L R'"), "L");
        assert_eq!(simplify_face_turns("F R U U' R' B"), "F B");
    }
}
