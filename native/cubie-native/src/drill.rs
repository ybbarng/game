//! Cubie 상황 반복 연습(docs/47 16-52): 코어 진행기(`cube_core::drill::DrillSession`)를 한 판([`Game`])에 붙인다.
//! 연습하는 동안 키는 진행기로 간다. 수는 모두 받는다(틀린 수도 막지 않는다). 섞기 키는 같은 상황(섞어서면 다른 상황)을
//! 새로 만들고, 맞추기 키(맞춘 상태로 명령)는 그 상황을 맞춘 모양으로 바로 둔다. 큐브 맞춘 기록은 생기지 않는다
//! (한 판 세션에 수를 넣지 않는다).

use cube_core::drill::{DrillEvent, DrillPhase, DrillSession};
use cube_core::keys::{Command, KeyInput, KeyResult};
use cube_core::mask::{mask_at_slots, mask_for, Visibility};
use cube_core::practice::stage_by_id;

use crate::game::{Game, Outcome};
use crate::practice::format_ms;

pub const DRILL_EV_REPAINT: u32 = 1;
pub const DRILL_EV_PASSED: u32 = 2;

/// 통과 줄: 「통과 · 3.50초 · 15수」. 1분 넘으면 「1:02.00」처럼 분:초 꼴 뒤에 「초」를 붙이지 않는다(사이트 `drillPassText`와 같다)
pub fn pass_text(ms: f64, moves: u32) -> String {
    let t = format_ms(ms);
    let t = if t.contains(':') {
        t
    } else {
        format!("{t}초")
    };
    format!("통과 · {t} · {moves}수")
}

/// 상황 이름에 단계 이름이 낱말 하나로 들어 있나(앞이 처음·빈칸·여는 괄호, 뒤가 끝·빈칸·쉼표·닫는 괄호). 「OLLCP」 안의
/// 「OLL」, 「패리티를」 안의 「패리티」는 아니다(사이트 `namesStage`와 같다)
pub fn names_stage(stage: &str, case_name: &str) -> bool {
    case_name.match_indices(stage).any(|(at, _)| {
        let before = case_name[..at].chars().next_back();
        let after = case_name[at + stage.len()..].chars().next();
        before.is_none_or(|c| c == ' ' || c == '(')
            && after.is_none_or(|c| c == ' ' || c == ',' || c == ')')
    })
}

/// 말풍선·공식 목록 창 머리 「단계 · 상황」. 「·」 앞은 줄바꿈 없는 빈칸: 「·」가 줄 첫머리에 오지 않게(사이트 `NAME_DOT`).
/// 상황 이름에 단계 이름이 이미 들어 있으면(「F2L 35 …」·「OLL 1 …」·「토끼이빨(OLL 패리티, …)」) 상황 이름만 쓴다
/// (「F2L · F2L 35 …」가 되지 않게, 사이트 `stageCaseTitle`과 같은 글)
pub fn stage_case_title(stage: &str, case_name: &str) -> String {
    if names_stage(stage, case_name) {
        case_name.to_string()
    } else {
        format!("{stage}\u{a0}· {case_name}")
    }
}

/// 단계의 상황들(메뉴): 줄마다 「상황 id\t상황 이름\t모양 묶음(없으면 빈칸)」. 모르는 단계면 빈 목록
pub fn case_menu_lines(stage: &str) -> Vec<String> {
    stage_by_id(stage).map_or_else(Vec::new, |s| {
        s.cases
            .iter()
            .map(|c| format!("{}\t{}\t{}", c.id, c.name, c.group.unwrap_or("")))
            .collect()
    })
}

impl Game {
    /// 반복 연습을 연다(그 단계 크기의 한 판만). `case`가 빈 글이면 그 단계 상황을 섞어서. 못 열면 false
    pub fn drill_start(&mut self, stage: &str, case: &str, seed: u32) -> bool {
        match stage_by_id(stage) {
            Some(s) if s.n == self.n => {}
            _ => return false,
        }
        let Some(d) = DrillSession::new(stage, case, seed, self.drill_random_place) else {
            return false;
        };
        self.practice = None;
        self.placed = None;
        self.drill = Some(d);
        self.drill_events = 0;
        self.drain_drill();
        true
    }

    /// 고르기 창 「시작 위치를 무작위로」. 연습 중이면 다음 상황부터 따른다
    pub fn set_drill_random_place(&mut self, on: bool) {
        self.drill_random_place = on;
        if let Some(d) = self.drill.as_mut() {
            d.random_place = on;
        }
    }

    pub fn drill_stop(&mut self) {
        self.drill = None;
    }

    pub fn drilling(&self) -> bool {
        self.drill.is_some()
    }

    pub fn drill(&self) -> Option<&DrillSession> {
        self.drill.as_ref()
    }

    pub fn take_drill_events(&mut self) -> u32 {
        std::mem::take(&mut self.drill_events)
    }

    /// 반복 연습 중이면 그 단계의 가리기를 화면 상태의 자리마다
    pub(crate) fn drill_mask(&self) -> Option<Vec<Visibility>> {
        let d = self.drill.as_ref()?;
        let m = mask_for(self.n, d.stage.mask)?;
        Some(mask_at_slots(self.shown(), &m))
    }

    fn drain_drill(&mut self) {
        let Some(d) = self.drill.as_mut() else {
            return;
        };
        let mut repaint = false;
        for e in d.take_events() {
            self.drill_events |= match e {
                DrillEvent::Repaint => {
                    repaint = true;
                    DRILL_EV_REPAINT
                }
                DrillEvent::Passed => DRILL_EV_PASSED,
            };
        }
        if repaint {
            if let Some(st) = self.drill.as_ref().map(|d| d.state.clone()) {
                self.jump_to(st);
            }
        }
    }

    /// 다음 상황(앱이 섞기 메뉴로 부른다, 섞기 키와 같다)
    pub fn drill_next(&mut self) {
        if let Some(d) = self.drill.as_mut() {
            d.next();
        }
        self.drain_drill();
    }

    /// 수 표기를 키 없이 넣는다(스크린샷·확인용). 키로 둔 수처럼 장면에도 넣는다. 연습 밖이거나 읽지 못하면 false
    pub fn drill_input(&mut self, notation: &str) -> bool {
        let now = self.now();
        let n = self.n;
        let Ok(moves) = cube_core::parse_moves(n, notation) else {
            return false;
        };
        if self.drill.is_none() {
            return false;
        }
        for m in moves {
            let d = self.drill.as_mut().expect("연습");
            d.input(&m, now);
            let st = d.state.clone();
            self.push_with_state(m, st);
        }
        self.drain_drill();
        true
    }

    /// 맞춘 모양으로(앱이 맞춘 상태로 메뉴로 부른다, 맞추기 키와 같다)
    pub fn drill_show_solved(&mut self) -> bool {
        let ok = self.drill.as_mut().is_some_and(DrillSession::show_solved);
        self.drain_drill();
        ok
    }

    /// 연습 중의 키
    pub(crate) fn drill_key(&mut self, input: &KeyInput) -> Outcome {
        let now = self.now();
        let out = match self.interp_handle(input) {
            None => Outcome::Ignored,
            Some(KeyResult::Move { notation, mv, .. }) => {
                let d = self.drill.as_mut().expect("연습");
                d.input(&mv, now);
                let st = d.state.clone();
                self.push_with_state(mv, st);
                Outcome::Moved {
                    notation,
                    solved: false,
                }
            }
            Some(KeyResult::Command { command, .. }) => {
                let d = self.drill.as_mut().expect("연습");
                match command {
                    Command::Scramble => {
                        d.next();
                        Outcome::Consumed
                    }
                    // 맞추기 키(기본 Shift+Enter). 아무것도 함께 누르지 않은 Esc 자리는 앱이 연습 끝내기로 쓴다
                    Command::Reset => {
                        if !(input.code == "Escape" && !input.shift && !input.alt && !input.ctrl) {
                            d.show_solved();
                        }
                        Outcome::Consumed
                    }
                    Command::Undo => match d.undo(now) {
                        Some(back) => {
                            let st = d.state.clone();
                            self.push_with_state(back, st);
                            Outcome::Moved {
                                notation: String::new(),
                                solved: false,
                            }
                        }
                        None => Outcome::Consumed,
                    },
                    Command::PeekBack | Command::PeekDown | Command::ViewHome => {
                        Outcome::View(command)
                    }
                    _ => Outcome::Consumed,
                }
            }
            Some(_) => Outcome::Consumed,
        };
        self.drain_drill();
        out
    }

    /// 말풍선 줄(공식 연습 줄과 같은 꼴 「꼴\t글[\t낱말들]」): 제목(단계 · 상황), 통과했으면 시간·수, 고른 공식이 있으면
    /// 친 데까지 표시한 공식
    pub fn drill_lines(&self) -> Vec<String> {
        let Some(d) = &self.drill else {
            return vec![];
        };
        // 사이트 `drillTitle`과 같은 글
        let mut lines = vec![format!(
            "title\t{}",
            stage_case_title(d.stage.title, d.case.name)
        )];
        if let Some((at, on_track)) = d.follow_progress() {
            let tokens = d.follow_tokens();
            let passed = d.phase != DrillPhase::Play;
            let mut spans: Vec<String> = Vec::new();
            for (i, t) in tokens.iter().enumerate() {
                let style = if passed || i < at {
                    "done"
                } else if i == at {
                    if on_track {
                        "now"
                    } else {
                        "wrong"
                    }
                } else {
                    "next"
                };
                if i > 0 {
                    spans.push("next: ".into());
                }
                spans.push(format!("{style}:{t}"));
            }
            lines.push(format!(
                "alg\t{}\t{}",
                tokens.join(" "),
                spans.join("\u{1f}")
            ));
        }
        if let (DrillPhase::Passed, Some(r)) = (d.phase, d.result) {
            lines.push(format!("ok\t{}", pass_text(r.ms, r.moves)));
        }
        lines
    }

    /// 공식 목록 창의 줄: 「공식\t수 개수\t고름(1·0)」
    pub fn drill_alg_lines(&self) -> Vec<String> {
        let Some(d) = &self.drill else {
            return vec![];
        };
        let sel = d.follow_index();
        d.algs()
            .iter()
            .enumerate()
            .map(|(i, (a, k))| format!("{a}\t{k}\t{}", u8::from(sel == Some(i))))
            .collect()
    }

    /// 따라 칠 공식 고르기(음수면 끈다). 같은 공식을 다시 고르면 끈다. 고른 뒤 고른 차례(없으면 -1)
    pub fn drill_follow(&mut self, index: i32) -> i32 {
        let Some(d) = self.drill.as_mut() else {
            return -1;
        };
        let want = usize::try_from(index).ok();
        let next = if want.is_some() && want == d.follow_index() {
            None
        } else {
            want
        };
        if !d.set_follow(next) {
            d.set_follow(None);
        }
        d.follow_index().map_or(-1, |i| i as i32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use cube_core::drill::DrillPhase;
    use cube_core::judge::{goal_met, Goal};
    use cube_core::parse_moves;

    fn key(code: &str) -> KeyInput<'_> {
        KeyInput {
            code,
            ..Default::default()
        }
    }

    // 고르기 창 「시작 위치를 무작위로」: 꺼져 있으면(기본) 같은 상황은 늘 같은 모양에서 시작하고, 켜면 다음 상황부터
    // 위치가 바뀐다(PLL은 채우기가 없어 위치 돌리기만 다르다)
    #[test]
    fn random_place_switch_applies_from_the_next_case() {
        let mut g = Game::new(3);
        assert!(g.drill_start("pll", "pll-t", 3));
        let mut starts = std::collections::HashSet::new();
        for _ in 0..6 {
            g.drill_next();
            starts.insert(g.drill().unwrap().start.clone());
        }
        assert_eq!(starts.len(), 1);
        g.set_drill_random_place(true);
        for _ in 0..8 {
            g.drill_next();
            starts.insert(g.drill().unwrap().start.clone());
        }
        assert!(starts.len() > 1);
        // 끈 값은 다음에 여는 연습에도 남는다
        g.set_drill_random_place(false);
        assert!(g.drill_start("pll", "pll-t", 3));
        assert!(!g.drill().unwrap().random_place);
    }

    #[test]
    fn title_names_the_stage_once_for_every_case() {
        // 「F2L · F2L 35 …」·「패리티 · 토끼이빨(OLL 패리티, …)」처럼 같은 낱말을 되풀이하지 않는다(사이트 `stage-case-title.test.ts`)
        let twice: Vec<String> = cube_core::practice_data::PRACTICE_STAGES
            .iter()
            .flat_map(|s| {
                s.cases
                    .iter()
                    .map(move |c| stage_case_title(s.title, c.name))
                    .filter(move |t| t.matches(s.title).count() != 1)
            })
            .collect();
        assert_eq!(twice, Vec::<String>::new());
    }

    #[test]
    fn title_is_the_case_name_when_it_already_names_the_stage() {
        assert_eq!(
            stage_case_title("OLL", "OLL 1 점·옆줄 둘"),
            "OLL 1 점·옆줄 둘"
        );
        assert_eq!(
            stage_case_title("패리티", "토끼이빨(OLL 패리티, 엣지 하나 뒤집기)"),
            "토끼이빨(OLL 패리티, 엣지 하나 뒤집기)"
        );
        assert_eq!(stage_case_title("PLL", "T 퍼뮤"), "PLL\u{a0}· T 퍼뮤");
        assert_eq!(stage_case_title("OLL", "OLLCP 1"), "OLL\u{a0}· OLLCP 1");
        assert_eq!(
            stage_case_title("OLL", "엣지 뒤집기(OLL)"),
            "엣지 뒤집기(OLL)"
        );
        let mut g = Game::new(3);
        g.set_now(0.0);
        g.scramble(42);
        assert!(g.drill_start("f2l", "f2l-1", 3));
        let name = g.drill().unwrap().case.name;
        assert!(name.starts_with("F2L "), "{name}");
        assert_eq!(g.drill_lines()[0], format!("title\t{name}"));
    }

    #[test]
    fn drill_runs_inside_the_game_and_leaves_no_record() {
        let mut g = Game::new(3);
        g.set_now(0.0);
        g.scramble(42);
        assert!(g.drill_start("pll", "pll-t", 3));
        assert!(g.drilling());
        assert_eq!(g.take_drill_events() & DRILL_EV_REPAINT, DRILL_EV_REPAINT);
        assert_eq!(g.state(), &g.drill().unwrap().state);
        assert_eq!(g.drill_lines(), ["title\tPLL\u{a0}· T 퍼뮤"]);
        // 고른 공식을 친다(키 해석 없이 진행기에 바로)
        assert_eq!(g.drill_follow(0), 0);
        let tokens = g.drill().unwrap().follow_tokens().to_vec();
        let mut t = 0.0;
        for tok in &tokens {
            for m in parse_moves(3, tok).unwrap() {
                t += 100.0;
                g.set_now(t);
                let d = g.drill.as_mut().unwrap();
                d.input(&m, t);
            }
        }
        assert_eq!(g.drill().unwrap().phase, DrillPhase::Passed);
        let lines = g.drill_lines();
        assert!(
            lines.iter().any(|l| l.starts_with("ok\t통과 · ")),
            "{lines:?}"
        );
        assert!(lines.iter().any(|l| l.starts_with("alg\t")), "{lines:?}");
        // 기록은 생기지 않는다
        assert!(g.take_record().is_none());
        // 같은 공식을 다시 고르면 끈다
        assert_eq!(g.drill_follow(0), -1);
        g.drill_stop();
        assert!(!g.drilling());
    }

    #[test]
    fn scramble_key_makes_the_next_case_and_reset_key_shows_it_solved() {
        let mut g = Game::new(3);
        assert!(g.drill_start("f2l", "", 7));
        g.take_drill_events();
        // 수 하나(두 손 배치 I = R)는 받아서 장면에 넣는다
        let before = g.state().clone();
        assert!(matches!(g.key(&key("KeyI"), 0), Outcome::Moved { .. }));
        assert_ne!(g.state(), &before);
        assert_eq!(g.state(), &g.drill().unwrap().state);
        // 섞기 키: 새 상황(장면을 다시 칠한다)
        let start = g.drill().unwrap().start.clone();
        assert_eq!(g.key(&key("Enter"), 0), Outcome::Consumed);
        assert_eq!(g.take_drill_events() & DRILL_EV_REPAINT, DRILL_EV_REPAINT);
        assert_ne!(g.drill().unwrap().start, start);
        assert_eq!(g.state(), &g.drill().unwrap().start);
        // 맞추기 키(Shift+Enter): 그 상황의 통과 모양
        let shift_enter = KeyInput {
            code: "Enter",
            shift: true,
            ..Default::default()
        };
        assert_eq!(g.key(&shift_enter, 0), Outcome::Consumed);
        let goal = Goal::from_id(g.drill().unwrap().case.goal).unwrap();
        assert!(goal_met(3, g.state(), goal));
        assert_eq!(g.drill().unwrap().phase, DrillPhase::Shown);
        assert!(g.take_record().is_none());
        // 맨 Esc는 진행기가 쓰지 않는다(앱이 연습 끝내기로)
        let st = g.state().clone();
        g.key(&key("Escape"), 0);
        assert_eq!(g.state(), &st);
    }

    #[test]
    fn pass_text_drops_seconds_unit_after_minutes() {
        assert_eq!(pass_text(3_500.0, 15), "통과 · 3.50초 · 15수");
        assert_eq!(pass_text(62_000.0, 30), "통과 · 1:02.00 · 30수");
    }

    #[test]
    fn drill_follows_cube_size_and_masks_like_the_stage() {
        assert!(!Game::new(4).drill_start("pll", "pll-t", 1));
        assert!(!Game::new(3).drill_start("pll", "없음", 1));
        let mut g = Game::new(3);
        assert!(g.drill_start("beginner-cross", "", 1));
        let m = g.drill_mask().expect("십자 단계는 가린다");
        assert_eq!(m.iter().filter(|v| **v == Visibility::Visible).count(), 14);
        let lines = case_menu_lines("pll");
        assert!(
            lines.contains(&"pll-t\tT 퍼뮤\tadjacent".to_string()),
            "{lines:?}"
        );
        assert!(case_menu_lines("없음").is_empty());
        let algs = g.drill_alg_lines();
        assert!(!algs.is_empty());
        assert!(algs
            .iter()
            .all(|l| l.split('\t').count() == 3 && l.ends_with("\t0")));
    }
}
