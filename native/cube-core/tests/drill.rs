//! 상황 반복 연습이 사이트와 같은지 본다(`fixtures/drill.json`, 사이트 `practice/drill.ts`가 만듦).
//! 단계·상황·씨앗 → 시작 모양, 진행기 차례(수·되돌리기·다음 상황·맞춘 모양·공식 고르기) → 상황·통과·시간·수·친 수·모양.

mod json;

use cube_core::drill::{
    join_aligned, picture_colors, picture_is_top, DrillEvent, DrillPhase, DrillSession,
};
use cube_core::notation::{parse_moves, AXIS_NAMES};
use cube_core::practice::stage_by_id;
use cube_core::state::{face_colors, State};
use json::Json;

fn colors(n: usize, s: &State) -> String {
    face_colors(n, s)
        .iter()
        .map(|c| char::from(b'0' + c))
        .collect()
}

struct Bad(Vec<String>);

impl Bad {
    fn check<T: PartialEq + std::fmt::Debug>(&mut self, what: &str, have: T, want: T) {
        if have != want {
            self.0
                .push(format!("{what}\n    코어: {have:?}\n    사이트: {want:?}"));
        }
    }
}

fn snapshot(d: &DrillSession) -> String {
    let n = d.stage.n;
    let phase = match d.phase {
        DrillPhase::Play => "play",
        DrillPhase::Passed => "passed",
        DrillPhase::Shown => "shown",
    };
    let algs: Vec<String> = d.algs().iter().map(|(a, k)| format!("{a}/{k}")).collect();
    format!(
        "{} {phase} passes {} result {:?} follow {:?} [{}] progress {:?} algs {:?} state {}",
        d.case.id,
        d.passes,
        d.result.map(|r| (r.ms, r.moves)),
        d.follow_index(),
        d.follow_tokens().join(" "),
        d.follow_progress(),
        algs,
        colors(n, &d.state)
    )
}

fn want_snapshot(w: &Json) -> String {
    let result = match w.get("took") {
        Json::Null => None,
        r => Some((r.arr()[0].num(), r.arr()[1].num() as u32)),
    };
    let follow = w.get("follow").opt_num().map(|x| x as usize);
    let progress = match w.get("progress") {
        Json::Null => None,
        p => Some((p.arr()[0].num() as usize, p.arr()[1].bool())),
    };
    let algs: Vec<String> = w
        .get("algs")
        .arr()
        .iter()
        .map(|a| a.str().to_string())
        .collect();
    format!(
        "{} {} passes {} result {:?} follow {:?} [{}] progress {:?} algs {:?} state {}",
        w.get("case").str(),
        w.get("phase").str(),
        w.get("passes").num(),
        result,
        follow,
        w.get("tokens").str(),
        progress,
        algs,
        w.get("state").str()
    )
}

#[test]
fn drill_matches_site() {
    let root = json::parse(include_str!("../fixtures/drill.json"));
    let mut bad = Bad(vec![]);
    let mut total = 0;
    for c in root.get("cases").arr() {
        // 잇기 판(join)은 단계가 없다
        let stage = if c.has("stage") {
            c.get("stage").str()
        } else {
            ""
        };
        match c.get("kind").str() {
            "start" => {
                for x in c.get("cases").arr() {
                    total += 1;
                    let id = x.get("id").str();
                    let seed = x.get("seed").num() as u32;
                    let random = x.get("random").bool();
                    let d = DrillSession::new(stage, id, seed, random).expect("상황");
                    bad.check(
                        &format!("{stage} {id} 씨앗 {seed} 무작위 {random} 시작 모양"),
                        colors(d.stage.n, &d.start).as_str(),
                        x.get("start").str(),
                    );
                }
            }
            // 고르기 창 상황 그림(docs/47 16-61): 평면도인가·상황마다 칸 색(가린 칸 6)
            "picture" => {
                let st = stage_by_id(stage).expect("단계");
                total += 1;
                bad.check(
                    &format!("{stage} 평면도"),
                    picture_is_top(st),
                    c.get("top").bool(),
                );
                for x in c.get("cases").arr() {
                    total += 1;
                    let id = x.get("id").str();
                    let have: String = picture_colors(st, st.case(id).expect("상황"))
                        .iter()
                        .map(|c| char::from(b'0' + c))
                        .collect();
                    bad.check(
                        &format!("{stage} {id} 그림"),
                        have.as_str(),
                        x.get("colors").str(),
                    );
                }
            }
            // 고른 공식의 낱말(앞 돌리기를 이음매에서 합친 것)
            "follow" => {
                for x in c.get("cases").arr() {
                    total += 1;
                    let id = x.get("id").str();
                    let seed = x.get("seed").num() as u32;
                    let random = x.get("random").bool();
                    let mut d = DrillSession::new(stage, id, seed, random).expect("상황");
                    let have: Vec<Option<String>> = (0..d.algs().len())
                        .map(|i| d.set_follow(Some(i)).then(|| d.follow_tokens().join(" ")))
                        .collect();
                    let want: Vec<Option<String>> = x
                        .get("tokens")
                        .arr()
                        .iter()
                        .map(|t| t.opt_str().map(str::to_string))
                        .collect();
                    bad.check(&format!("{stage} {id} 씨앗 {seed} 고른 공식"), have, want);
                }
            }
            // 통과 판정: 고른 공식을 한 낱말씩 쳐서 처음 통과한 낱말 차례(docs/47 16-55)
            "pass" => {
                for x in c.get("cases").arr() {
                    total += 1;
                    let id = x.get("id").str();
                    let seed = x.get("seed").num() as u32;
                    let random = x.get("random").bool();
                    let count = DrillSession::new(stage, id, seed, random)
                        .expect("상황")
                        .algs()
                        .len();
                    let have: Vec<Option<i64>> = (0..count)
                        .map(|i| {
                            let mut d = DrillSession::new(stage, id, seed, random).expect("상황");
                            if !d.set_follow(Some(i)) {
                                return None;
                            }
                            let n = d.stage.n;
                            let tokens = d.follow_tokens().to_vec();
                            for (k, tok) in tokens.iter().enumerate() {
                                for m in parse_moves(n, tok).expect("낱말") {
                                    d.input(&m, k as f64);
                                }
                                if d.phase == DrillPhase::Passed {
                                    return Some(k as i64);
                                }
                            }
                            Some(-1)
                        })
                        .collect();
                    let want: Vec<Option<i64>> = x
                        .get("at")
                        .arr()
                        .iter()
                        .map(|t| t.opt_num().map(|v| v as i64))
                        .collect();
                    bad.check(
                        &format!("{stage} {id} 씨앗 {seed} 처음 통과한 낱말"),
                        have,
                        want,
                    );
                }
            }
            "join" => {
                for p in c.get("pairs").arr() {
                    total += 1;
                    let a = p.arr();
                    bad.check(
                        &format!("잇기 「{}」 + 「{}」", a[0].str(), a[1].str()),
                        join_aligned(a[0].str(), a[1].str()).join(" "),
                        a[2].str().to_string(),
                    );
                }
            }
            "session" => {
                let pick = c.get("pick").str();
                let seed = c.get("seed").num() as u32;
                let random = c.get("random").bool();
                let mut d = DrillSession::new(stage, pick, seed, random).expect("단계");
                d.take_events();
                let n = d.stage.n;
                let out = c.get("out").arr();
                let name = format!("{stage} 「{pick}」 씨앗 {seed} 무작위 {random}");
                bad.check(
                    &format!("{name} 처음"),
                    snapshot(&d),
                    want_snapshot(&out[0]),
                );
                for (i, (op, want)) in c.get("ops").arr().iter().zip(&out[1..]).enumerate() {
                    total += 1;
                    let what = format!("{name} 차례 {i} {op:?}");
                    let result: Option<String> = match op.get("op").str() {
                        "move" => {
                            let t = op.get("t").num();
                            for m in parse_moves(n, op.get("notation").str()).expect("수") {
                                d.input(&m, t);
                            }
                            None
                        }
                        "undo" => d.undo(op.get("t").num()).map(|m| {
                            format!(
                                "{} {} {} {}",
                                AXIS_NAMES[m.axis as usize], m.from, m.to, m.turns
                            )
                        }),
                        "next" => {
                            d.next();
                            None
                        }
                        "show" => Some(d.show_solved().to_string()),
                        "follow" => Some(
                            d.set_follow(op.get("index").opt_num().map(|x| x as usize))
                                .to_string(),
                        ),
                        other => panic!("모르는 차례 {other}"),
                    };
                    let want_result = match want.get("result") {
                        Json::Null => None,
                        Json::Bool(b) => Some(b.to_string()),
                        Json::Arr(a) => Some(format!(
                            "{} {} {} {}",
                            a[0].str(),
                            a[1].num(),
                            a[2].num(),
                            a[3].num()
                        )),
                        other => panic!("모르는 결과 {other:?}"),
                    };
                    bad.check(&what, result, want_result);
                    let events: Vec<&str> = d
                        .take_events()
                        .into_iter()
                        .map(|e| match e {
                            DrillEvent::Repaint => "repaint",
                            DrillEvent::Passed => "passed",
                        })
                        .collect();
                    let want_events: Vec<&str> =
                        want.get("events").arr().iter().map(Json::str).collect();
                    bad.check(&what, events, want_events);
                    bad.check(&what, snapshot(&d), want_snapshot(want));
                }
            }
            other => panic!("모르는 판 {other}"),
        }
    }
    assert!(total > 300, "견준 것이 너무 적다: {total}");
    assert!(
        bad.0.is_empty(),
        "사이트와 다른 것 {}개(전체 {total}):\n{}",
        bad.0.len(),
        bad.0.iter().take(8).cloned().collect::<Vec<_>>().join("\n")
    );
}
