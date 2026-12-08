//! 그리기 없는 한 판의 C ABI(docs/52 5-5, Core Animation 그리기). 앱이 층 트리로 큐브를 그리고, 여기서는 키 → 수,
//! 섞기와 섞기 연출 수, 맞춤 판정, 화면 상태의 칸 색만 준다. wgpu를 링크하지 않는다.
//!
//! 머리 파일은 손으로 쓴 `apps/cubie/Sources/CubieNativeC/include/cubie_native.h`이고 여기 함수와 하나씩 맞아야 한다.
//! 모든 함수는 주 스레드에서만 부른다.

use std::ffi::{c_char, CStr};

use crate::game::{Game, Outcome, ScrambleShow};
use crate::keycode::mac_key_code;
use cube_core::hint::{pick_hint, HintAnswer};
use cube_core::keys::actions::parse_action;
use cube_core::keys::keymap::KeyBinding;
use cube_core::keys::{cubie_uses, preset_keymap, Command, KeyInput, Keymap, Preset};
use cube_core::practice::stage_by_id;
use cube_core::replay::replay_steps;
use cube_core::solved_cube;
use cube_core::state::face_colors;
use cube_core::topology::{cube_topology, MAX_SIZE, MIN_SIZE};

pub const KEY_IGNORED: i32 = 0;
pub const KEY_CONSUMED: i32 = 1;
pub const KEY_MOVED: i32 = 2;
pub const KEY_SOLVED: i32 = 3;
pub const KEY_SCRAMBLED: i32 = 4;
pub const KEY_RESET: i32 = 5;
pub const KEY_PEEK_BACK: i32 = 6;
pub const KEY_PEEK_DOWN: i32 = 7;
pub const KEY_VIEW_HOME: i32 = 8;

pub const FLAG_SHIFT: u32 = 1;
pub const FLAG_ALT: u32 = 2;
pub const FLAG_CTRL: u32 = 4;
pub const FLAG_CMD: u32 = 8;
pub const FLAG_REPEAT: u32 = 16;

pub const SHOW_INSTANT: i32 = 0;
pub const SHOW_MOVES: i32 = 1;
pub const SHOW_SPIN: i32 = 2;
pub const SHOW_AUTO: i32 = 3;

/// 돌릴 수 하나(C 구조체 `CubieTurn`과 같은 배치)
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct CubieTurn {
    /// 0 x · 1 y · 2 z
    pub axis: i32,
    /// 층 범위(1 = 축의 + 쪽 바깥층)
    pub from: i32,
    pub to: i32,
    /// 축의 + 쪽에서 볼 때 시계 방향 90°의 횟수(1·2·3)
    pub turns: i32,
    /// 돌리는 시간(ms)
    pub ms: f64,
}

/// 한 판
pub struct CubieGame {
    game: Game,
    /// Enter로 섞을 때 쓸 연출
    show: ScrambleShow,
}

/// n×n 한 판(2~7, 벗어나면 3)
#[no_mangle]
pub extern "C" fn cubie_game_new(n: u32) -> *mut CubieGame {
    let n = n as usize;
    let n = if (MIN_SIZE..=MAX_SIZE).contains(&n) {
        n
    } else {
        3
    };
    Box::into_raw(Box::new(CubieGame {
        game: Game::new(n),
        show: ScrambleShow::auto(n),
    }))
}

/// # Safety
/// `g`는 [`cubie_game_new`]가 돌려준 값이거나 NULL이고, 한 번만 부른다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_free(g: *mut CubieGame) {
    if !g.is_null() {
        drop(unsafe { Box::from_raw(g) });
    }
}

/// # Safety
/// `g`는 살아 있는 한 판이어야 한다(아래 함수 모두 같다).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_size(g: *const CubieGame) -> u32 {
    unsafe { &*g }.game.n as u32
}

fn show_of(code: i32, n: usize) -> ScrambleShow {
    match code {
        SHOW_INSTANT => ScrambleShow::Instant,
        SHOW_MOVES => ScrambleShow::Moves,
        SHOW_SPIN => ScrambleShow::Spin,
        _ => ScrambleShow::auto(n),
    }
}

/// Enter로 섞을 때 쓸 연출(`SHOW_*`, 기본 「크기에 맞게」)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_set_scramble_show(g: *mut CubieGame, show: i32) {
    let g = unsafe { &mut *g };
    g.show = show_of(show, g.game.n);
}

/// 맥 키 누름 하나(`NSEvent.keyCode`, 조합 키 `FLAG_*`). `seed`는 Enter(섞기)에 쓴다. 돌려주는 값은 `KEY_*`
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_key(
    g: *mut CubieGame,
    key_code: u16,
    flags: u32,
    seed: u32,
) -> i32 {
    let g = unsafe { &mut *g };
    let Some(code) = mac_key_code(key_code) else {
        return KEY_IGNORED;
    };
    let input = KeyInput {
        code,
        shift: flags & FLAG_SHIFT != 0,
        alt: flags & FLAG_ALT != 0,
        ctrl: flags & FLAG_CTRL != 0,
        meta: flags & FLAG_CMD != 0,
        repeat: flags & FLAG_REPEAT != 0,
    };
    // Enter 섞기는 정한 연출로(해석기는 섞기 명령만 알린다)
    let show = g.show;
    match g.game.key(&input, seed) {
        Outcome::Ignored => KEY_IGNORED,
        Outcome::Consumed => KEY_CONSUMED,
        Outcome::Moved { solved: true, .. } => KEY_SOLVED,
        Outcome::Moved { .. } => KEY_MOVED,
        Outcome::Scrambled { .. } => {
            if show != ScrambleShow::Instant {
                g.game.scramble_with(seed, show);
            }
            KEY_SCRAMBLED
        }
        Outcome::Reset => KEY_RESET,
        Outcome::View(Command::PeekBack) => KEY_PEEK_BACK,
        Outcome::View(Command::PeekDown) => KEY_PEEK_DOWN,
        Outcome::View(_) => KEY_VIEW_HOME,
    }
}

pub(crate) unsafe fn c_str<'a>(p: *const c_char) -> Option<&'a str> {
    if p.is_null() {
        return None;
    }
    unsafe { CStr::from_ptr(p) }.to_str().ok()
}

/// 글을 `out`에 `len`바이트까지 쓴다(UTF-8, 끝 NUL 없음). 글 전체 바이트 수를 돌려준다(모자라면 더 큰 자리로 다시 부른다)
pub(crate) unsafe fn write_str(s: &str, out: *mut u8, len: u32) -> u32 {
    let b = s.as_bytes();
    if !out.is_null() && b.len() <= len as usize {
        unsafe { std::ptr::copy_nonoverlapping(b.as_ptr(), out, b.len()) };
    }
    b.len() as u32
}

/// 키 배치를 바꾼다(사이트 `cube.keymap.v1`과 같은 꼴). `preset`이 "twoHand"·"notation"이면 그 배치(목록은 보지 않는다),
/// "custom"이면 `count`개의 키(`codes`는 `KeyboardEvent.code`, `mods`는 Shift 1·Alt 2·Ctrl 4, `actions`는 동작 이름).
/// 모르는 동작은 버린다(사이트 가져오기는 그 배치를 통째로 거절하지만, 앱은 설정 창이 저장한 값만 받는다).
/// 모르는 묶음 이름이면 바꾸지 않고 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. 배열 셋은 `count`칸, 글은 NUL로 끝나는 C 글.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_set_keymap(
    g: *mut CubieGame,
    preset: *const c_char,
    codes: *const *const c_char,
    mods: *const u8,
    actions: *const *const c_char,
    count: u32,
) -> bool {
    let g = unsafe { &mut *g };
    let Some(preset) = unsafe { c_str(preset) }.and_then(Preset::from_id) else {
        return false;
    };
    let keymap = if preset == Preset::Custom {
        let mut bindings = Vec::new();
        for i in 0..count as usize {
            let (code, action) = unsafe { (c_str(*codes.add(i)), c_str(*actions.add(i))) };
            let (Some(code), Some(action)) = (code, action) else {
                continue;
            };
            if parse_action(action).is_none() {
                continue;
            }
            bindings.push(KeyBinding {
                code: code.to_string(),
                mods: unsafe { *mods.add(i) } & 7,
                action: action.to_string(),
            });
        }
        Keymap { preset, bindings }
    } else {
        preset_keymap(preset)
    };
    g.game.set_keymap(keymap);
    true
}

/// 마지막으로 둔 수의 표기(기록에 적는 이름, 되돌리기면 거꾸로 돌린 수)를 `out`에 쓴다. 글 전체 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_last_notation(
    g: *const CubieGame,
    out: *mut u8,
    len: u32,
) -> u32 {
    unsafe { write_str((*g).game.last_notation(), out, len) }
}

/// 마지막으로 둔 수가 큐브 돌리기(x·y·z)인가
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_last_rotation(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.last_rotation()
}

/// 맥 키 코드(`NSEvent.keyCode`) → `KeyboardEvent.code`(배치가 쓰는 키만). 모르는 키면 빈 글. 글 바이트 수를 돌려준다
///
/// # Safety
/// `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_mac_key_code(key: u16, out: *mut u8, len: u32) -> u32 {
    unsafe { write_str(mac_key_code(key).unwrap_or(""), out, len) }
}

/// 마지막으로 둔 수가 되돌리기였나
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_last_undo(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.last_undo()
}

/// 마지막 섞기 글(WCA 표기)을 `out`에 쓴다. 글 전체 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_scramble_text(
    g: *const CubieGame,
    out: *mut u8,
    len: u32,
) -> u32 {
    unsafe { write_str((*g).game.scramble_text(), out, len) }
}

/// 보기만 하는 연출: 화면을 맞춘 모양(`solved` true) 또는 논리 상태(false)로 두고 줄을 비운다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_show_jump(g: *mut CubieGame, solved: bool) {
    let g = unsafe { &mut *g };
    if solved {
        let st = solved_cube(g.game.n);
        g.game.show_jump(st);
    } else {
        g.game.show_restore();
    }
}

/// 보기만 하는 수(표기 글, 여러 수면 시간을 나눈다)를 줄에 넣는다. 읽지 못하면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. `notation`은 NUL로 끝나는 C 글.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_show_push(
    g: *mut CubieGame,
    notation: *const c_char,
    ms: f64,
) -> bool {
    let g = unsafe { &mut *g };
    match unsafe { c_str(notation) } {
        Some(t) => g.game.show_push(t, ms),
        None => false,
    }
}

/// 한 수를 돌리는 시간(사이트 설정 `moveMs`, 0~200ms)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_set_move_ms(g: *mut CubieGame, ms: f64) {
    unsafe { &mut *g }.game.set_move_ms(ms);
}

/// 지금 상태의 힌트(사이트 `pickHint`, docs/47 15-15)를 줄 여덟으로 쓴다: 갈래(`hint`·`none`·`unsupported`),
/// 단계 이름, 상황 이름, 쥐는 법, 공식, 배우기 단원 id, 공식의 키 낱말, 쥐는 법의 키 낱말. 키 낱말은 「꼴:글」을 0x1f로
/// 이은 것이다(사이트 `mini/key-spans.ts` `algKeySpans`: 키마다 키캡, 수 사이 「 · 」, 키가 없는 수는 「?」,
/// docs/47 4-4 「수 표기와 키」). 글 전체 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_hint(g: *const CubieGame, out: *mut u8, len: u32) -> u32 {
    let g = unsafe { &*g };
    let n = g.game.n;
    let keys = |alg: &str| -> String {
        crate::practice::alg_key_spans(g.game.keymap(), n, alg).join("\u{1f}")
    };
    let lines: Vec<String> = match pick_hint(n, g.game.state()) {
        HintAnswer::Hint(h) => vec![
            "hint".into(),
            h.stage.clone(),
            h.name.clone().unwrap_or_default(),
            h.before.clone(),
            h.alg.clone(),
            h.lesson.unwrap_or("").into(),
            keys(&h.alg),
            keys(&h.before),
        ],
        HintAnswer::Unsupported => vec!["unsupported".into()],
        HintAnswer::None => vec!["none".into()],
    };
    unsafe { write_str(&lines.join("\n"), out, len) }
}

/// 다음 키·섞기의 시각(ms, 앱의 포커스 시계). 기록의 시간·다시 보기 글은 이 시각으로 잰다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_set_now(g: *mut CubieGame, now: f64) {
    unsafe { &mut *g }.game.set_now(now);
}

/// 섞은 뒤 맞추는 중인가(첫 수 전 포함)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_solving(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.solving()
}

/// 이정표가 새로 켜졌으면 true(한 번만)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_take_milestone(g: *mut CubieGame) -> bool {
    unsafe { &mut *g }.game.take_milestone()
}

fn json_str(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

/// 다 맞춰 생긴 기록 한 판(사이트 `SolveRecord` 꼴의 칸 가운데 세션이 아는 것: ms·penalty·moves·scramble·seed·replay·
/// splits·combo)을 JSON 글로 꺼낸다(한 번만). 없으면 빈 글. 글 전체 바이트 수를 돌려준다(모자라면 꺼내지 않는다)
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_take_record(g: *mut CubieGame, out: *mut u8, len: u32) -> u32 {
    let g = unsafe { &mut *g };
    let Some(r) = g.game.take_record() else {
        return 0;
    };
    let (scramble, seed) = g.game.session_scramble();
    let mut f = vec![
        format!("\"ms\":{}", r.ms),
        format!("\"penalty\":{}", r.penalty),
        format!("\"moves\":{}", r.moves),
        format!("\"scramble\":{}", json_str(scramble)),
        format!("\"replay\":{}", json_str(&r.replay)),
    ];
    if let Some(seed) = seed {
        f.push(format!("\"seed\":{seed}"));
    }
    if let Some(sp) = &r.splits {
        f.push(format!("\"splits\":{}", json_str(sp)));
    }
    if let Some(c) = r.combo {
        f.push(format!("\"combo\":{c}"));
    }
    let text = format!("{{{}}}", f.join(","));
    let need = unsafe { write_str(&text, out, len) };
    if need > len {
        // 자리가 모자라면 다시 꺼낼 수 있게 되돌려 둔다
        g.game.put_back_record(r);
    }
    need
}

/// 지금 키 배치에서 크기 `n`에 쓰는 키(단축키 표·메뉴 단축키 표시): 줄마다
/// 「KeyboardEvent.code\t조합(Shift 1·Alt 2·Ctrl 4)\t동작 이름」. Cubie가 쓰지 않는 키([`cubie_uses`])와 그 크기에서 쓸 수
/// 없는 동작은 뺀다(사이트 `KeysPanelPage`)
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_key_bindings(
    g: *const CubieGame,
    n: u32,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let n = n as usize;
    let lines: Vec<String> = g
        .game
        .keymap()
        .bindings
        .iter()
        .filter(|b| cubie_uses(b))
        .filter(|b| cube_core::keys::actions::is_available(n, &b.action))
        .map(|b| format!("{}\t{}\t{}", b.code, b.mods, b.action))
        .collect();
    unsafe { write_str(&lines.join("\n"), out, len) }
}

/// 단축키 표(F1)의 칸마다 적는 글(사이트 Cubie 미니 표와 같다, 코어 `keys::table`): 줄마다
/// 「KeyboardEvent.code\t조합(Shift 1·Alt 2)\t쓸 수 있나(1/0)\t동작 이름\t칸 글」. 한 키의 줄은 위에서부터 차례로 온다.
/// Cubie가 쓰지 않는 키([`cubie_uses`])는 뺀다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_key_table(
    g: *const CubieGame,
    n: u32,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let mut keymap = g.game.keymap().clone();
    keymap.bindings.retain(cubie_uses);
    let n = n as usize;
    let lines: Vec<String> = cube_core::keys::key_table(&keymap, n)
        .iter()
        .flat_map(|cell| {
            cell.lines.iter().map(move |l| {
                format!(
                    "{}\t{}\t{}\t{}\t{}\t{}",
                    cell.code,
                    l.mods,
                    u8::from(l.usable),
                    l.action,
                    l.label,
                    paint_text(n, &l.action)
                )
            })
        })
        .collect();
    unsafe { write_str(&lines.join("\n"), out, len) }
}

/// 칸 칠하기 글(코어 `keys::paint`, 처음 방향): 「f」(면 돌리기)·「s」(큐브 돌리기·가운데 층) + 면 번호 + 반대(0/1) +
/// 넓게·큐브 돌리기(0/1). 수가 아니면 빈 글
fn paint_text(n: usize, action: &str) -> String {
    use cube_core::keys::KeyPaint;
    match cube_core::keys::key_paint(n, action) {
        Some(KeyPaint::Face { color, prime, wide }) => {
            format!("f{color}{}{}", u8::from(prime), u8::from(wide))
        }
        Some(KeyPaint::Sweep {
            color,
            prime,
            whole,
        }) => format!("s{color}{}{}", u8::from(prime), u8::from(whole)),
        None => String::new(),
    }
}

/// 단축키 표 칸 색(사이트 `KeyPaint.tsx`, 코어 `keys::paint`): `which` 0 칸 바탕·1 반대 칸 바탕·2 선·3 사선·4 반대 사선.
/// 면 색 `rgb`(24비트)를 페이지 바탕과 섞은 색
#[no_mangle]
pub extern "C" fn cubie_key_tone(rgb: u32, which: u32) -> u32 {
    use cube_core::keys::paint::{calm_line, calm_tint, stripe_tint};
    match which {
        0 => calm_tint(rgb, false),
        1 => calm_tint(rgb, true),
        2 => calm_line(rgb),
        3 => stripe_tint(rgb, false),
        _ => stripe_tint(rgb, true),
    }
}

/// 그 배색(사이트 `colorScheme`)에서 이 면 색 칸에 사선 무늬를 넣나
///
/// # Safety
/// `scheme`은 NULL이거나 NUL로 끝나는 UTF-8 글.
#[no_mangle]
pub unsafe extern "C" fn cubie_key_striped(scheme: *const c_char, color: u8) -> bool {
    let scheme = unsafe { c_str(scheme) }.unwrap_or("");
    cube_core::keys::paint::striped_color(scheme, color)
}

/// 크기 n 큐브의 공식 연습 단계 목록(메뉴, docs/47 16-43): 줄마다 「id\t이름\t묶음」. 글 전체 바이트 수를 돌려준다
///
/// # Safety
/// `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_practice_menu(n: u32, out: *mut u8, len: u32) -> u32 {
    let lines: Vec<String> = cube_core::practice::menu_stages(n as usize)
        .iter()
        .map(|s| format!("{}\t{}\t{}", s.id, s.title, s.group))
        .collect();
    unsafe { write_str(&lines.join("\n"), out, len) }
}

/// 공식 연습을 연다(그 단계 크기의 한 판만, 시각은 [`cubie_game_set_now`]). 기록 글은 사이트와 같은 JSON. 못 열면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. 글은 NUL로 끝나는 C 글(NULL이면 빈 글).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_start(
    g: *mut CubieGame,
    stage: *const c_char,
    see: bool,
    alg_book: *const c_char,
    record: *const c_char,
    train: *const c_char,
    seed: u32,
) -> bool {
    let g = unsafe { &mut *g };
    let s = |p| unsafe { c_str(p) }.unwrap_or("");
    let (stage, book, rec, tr) = (s(stage), s(alg_book), s(record), s(train));
    g.game.practice_start(stage, see, book, rec, tr, seed)
}

/// 연습 끝내기
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_stop(g: *mut CubieGame) {
    unsafe { &mut *g }.game.practice_stop();
}

/// 시각이 닿은 일을 처리한다(맞춘 모습 멈춤 0.7초·틀린 키 1.5초). 연습 중에는 앱이 짧은 간격으로 부른다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_tick(g: *mut CubieGame, now: f64) {
    unsafe { &mut *g }.game.practice_tick(now);
}

/// 보고 치기: 공식 펼치기(힌트 키). 펼쳤으면 true
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_peek(g: *mut CubieGame) -> bool {
    unsafe { &mut *g }.game.practice_peek()
}

/// 진행기가 알린 일(비트: 1 다시 칠함 · 2 문제 맞춤 · 4 틀린 수 · 8 판 끝)을 꺼낸다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_events(g: *mut CubieGame) -> u32 {
    unsafe { &mut *g }.game.take_practice_events()
}

/// 말풍선 줄(사이트 `practiceBubbleLines`, 줄바꿈으로 이음). `again`은 「한 판 더」 키 이름. 글 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `again`은 C 글, `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_lines(
    g: *const CubieGame,
    again: *const c_char,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let again = unsafe { c_str(again) }.unwrap_or("Enter");
    unsafe { write_str(&g.game.practice_lines(again).join("\n"), out, len) }
}

/// 저장할 기록 글: `which` 0이면 공식 연습 기록(`cube.mini.practice.v1`), 1이면 보고 치기 기록(`cube.mini.train.v1`)
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_practice_record(
    g: *const CubieGame,
    which: u32,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let Some((rec, train)) = g.game.practice_records() else {
        return 0;
    };
    unsafe { write_str(if which == 0 { &rec } else { &train }, out, len) }
}

/// 단계 하나의 상황들(메뉴 「공식 연습 ▸ 묶음 ▸ 단계 ▸ 상황」, docs/47 16-52): 줄마다 「상황 id\t상황 이름\t모양 묶음」.
/// 글 바이트 수를 돌려준다
///
/// # Safety
/// `stage`는 NUL로 끝나는 C 글(NULL이면 빈 글), `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_practice_cases(stage: *const c_char, out: *mut u8, len: u32) -> u32 {
    let stage = unsafe { c_str(stage) }.unwrap_or("");
    unsafe { write_str(&crate::drill::case_menu_lines(stage).join("\n"), out, len) }
}

/// 「연습할 상황 고르기」 창의 상황 그림 칸 색(docs/47 16-61, 코어 `drill::picture_colors`): 스티커 자리마다 색 번호
/// 0~5(U R F D L B), 가린 칸은 [`COLOR_MASKED`]. `out`에 `len`칸까지 쓰고 쓴 칸 수를 돌려준다. 모르는 단계·상황이면 0
///
/// # Safety
/// 글은 NUL로 끝나는 C 글(NULL이면 빈 글), `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_drill_picture(
    stage: *const c_char,
    case_id: *const c_char,
    out: *mut u8,
    len: u32,
) -> u32 {
    let s = |p| unsafe { c_str(p) }.unwrap_or("");
    let Some(st) = stage_by_id(s(stage)) else {
        return 0;
    };
    let Some(c) = st.case(s(case_id)) else {
        return 0;
    };
    let colors = cube_core::drill::picture_colors(st, c);
    let k = colors.len().min(len as usize);
    unsafe { std::ptr::copy_nonoverlapping(colors.as_ptr(), out, k) };
    k as u32
}

/// 단계의 상황 그림이 윗면 평면도인가(아니면 비스듬한 입체 그림, 코어 `drill::picture_is_top`). 모르는 단계면 false
///
/// # Safety
/// `stage`는 NUL로 끝나는 C 글(NULL이면 빈 글).
#[no_mangle]
pub unsafe extern "C" fn cubie_drill_picture_top(stage: *const c_char) -> bool {
    stage_by_id(unsafe { c_str(stage) }.unwrap_or("")).is_some_and(cube_core::drill::picture_is_top)
}

/// 상황 반복 연습을 연다(그 단계 크기의 한 판만, 시각은 [`cubie_game_set_now`]). `case_id`가 빈 글이면 그 단계 상황
/// 섞어서. 못 열면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. 글은 NUL로 끝나는 C 글(NULL이면 빈 글).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_start(
    g: *mut CubieGame,
    stage: *const c_char,
    case_id: *const c_char,
    seed: u32,
) -> bool {
    let g = unsafe { &mut *g };
    let s = |p| unsafe { c_str(p) }.unwrap_or("");
    let (stage, case_id) = (s(stage), s(case_id));
    g.game.drill_start(stage, case_id, seed)
}

/// 반복 연습의 시작 위치를 무작위로(고르기 창 스위치, 기본 꺼짐). 연습 중이면 다음 상황부터 따른다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_set_random_place(g: *mut CubieGame, on: bool) {
    unsafe { &mut *g }.game.set_drill_random_place(on);
}

/// 반복 연습 끝내기
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_stop(g: *mut CubieGame) {
    unsafe { &mut *g }.game.drill_stop();
}

/// 다음 상황(섞기 메뉴, 섞기 키와 같다)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_next(g: *mut CubieGame) {
    unsafe { &mut *g }.game.drill_next();
}

/// 그 상황을 맞춘 모양으로(맞춘 상태로 메뉴, 맞추기 키와 같다)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_show_solved(g: *mut CubieGame) -> bool {
    unsafe { &mut *g }.game.drill_show_solved()
}

/// 진행기가 알린 일(비트: 1 다시 칠함 · 2 통과)을 꺼낸다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_events(g: *mut CubieGame) -> u32 {
    unsafe { &mut *g }.game.take_drill_events()
}

/// 반복 연습 말풍선 줄(공식 연습 줄과 같은 꼴, 줄바꿈으로 이음). 글 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_lines(
    g: *const CubieGame,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    unsafe { write_str(&g.game.drill_lines().join("\n"), out, len) }
}

/// 지금 상황의 공식 목록: 줄마다 「공식\t수 개수\t고름(1·0)」. 글 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_algs(g: *const CubieGame, out: *mut u8, len: u32) -> u32 {
    let g = unsafe { &*g };
    unsafe { write_str(&g.game.drill_alg_lines().join("\n"), out, len) }
}

/// 반복 연습에 수 표기를 키 없이 넣는다(스크린샷·확인용, 키처럼 장면에도 넣는다). 읽지 못하면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. `notation`은 NUL로 끝나는 C 글(NULL이면 빈 글).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_input(
    g: *mut CubieGame,
    notation: *const c_char,
) -> bool {
    let g = unsafe { &mut *g };
    let text = unsafe { c_str(notation) }.unwrap_or("");
    g.game.drill_input(text)
}

/// 따라 칠 공식 고르기(음수면 끈다, 고른 공식을 다시 고르면 끈다). 고른 차례(없으면 -1)를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_drill_follow(g: *mut CubieGame, index: i32) -> i32 {
    unsafe { &mut *g }.game.drill_follow(index)
}

/// 상황 놓기 메뉴(docs/47 16-24): 줄마다 「단계 id\t단계 이름\t상황 id\t상황 이름\t모양 묶음(없으면 빈칸)」. 글 바이트 수를
/// 돌려준다
///
/// # Safety
/// `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_place_menu(out: *mut u8, len: u32) -> u32 {
    unsafe { write_str(&crate::place::place_menu_lines().join("\n"), out, len) }
}

/// 상황 하나를 놓는다(3×3, 공식 연습 밖). 맞추던 판은 기록 없이 끝난다. 내 공식은 사이트와 같은 JSON. 못 놓으면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. 글은 NUL로 끝나는 C 글(NULL이면 빈 글).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_place(
    g: *mut CubieGame,
    stage: *const c_char,
    case_id: *const c_char,
    alg_book: *const c_char,
) -> bool {
    let g = unsafe { &mut *g };
    let s = |p| unsafe { c_str(p) }.unwrap_or("");
    let (stage, case_id, book) = (s(stage), s(case_id), s(alg_book));
    g.game.place(stage, case_id, book)
}

/// 놓은 상황(「단계 id\t상황 id」, 없으면 빈 글)을 `out`에 쓴다. 글 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_placed(g: *const CubieGame, out: *mut u8, len: u32) -> u32 {
    let g = unsafe { &*g };
    let text = g
        .game
        .placed()
        .map(|p| format!("{}\t{}", p.stage, p.case))
        .unwrap_or_default();
    unsafe { write_str(&text, out, len) }
}

/// 놓은 상황의 공식 펼치기·접기(힌트 키). 펼쳤으면 true
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_place_reveal(g: *mut CubieGame) -> bool {
    unsafe { &mut *g }.game.place_reveal()
}

/// 놓은 상황의 말풍선 줄(공식 연습 줄과 같은 꼴, 줄바꿈으로 이음). 놓은 상황이 없으면 빈 글. 글 바이트 수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_game_place_lines(
    g: *const CubieGame,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    unsafe { write_str(&g.game.place_lines().join("\n"), out, len) }
}

/// 다시 보기 글 → 걸음(사이트 `solveSteps`, 수 사이 멈춤은 `max_pause_ms`까지, 첫 수가 `offset`). 걸음마다 한 줄
/// 「시각 표기」(수가 여럿이면 빈칸으로 이음)를 `out`에 쓴다. 글 전체 바이트 수를 돌려준다
///
/// # Safety
/// `text`는 NUL로 끝나는 C 글, `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_replay_steps(
    n: u32,
    text: *const c_char,
    max_pause_ms: f64,
    offset: f64,
    out: *mut u8,
    len: u32,
) -> u32 {
    let n = n as usize;
    let Some(text) = (unsafe { c_str(text) }) else {
        return 0;
    };
    let lines: Vec<String> = replay_steps(n, text, max_pause_ms, offset)
        .into_iter()
        .map(|s| format!("{} {}", s.at, cube_core::format_moves(n, &s.moves)))
        .collect();
    unsafe { write_str(&lines.join("\n"), out, len) }
}

/// 시각표 → 줄 글(「시각 표기 회전ms」 줄들, 끝 줄 「end 시각」)
fn hero_lines(cues: &[cube_core::hero_show::HeroCue], end: f64) -> String {
    let mut lines: Vec<String> = cues
        .iter()
        .map(|c| format!("{} {} {}", c.at, c.mv, c.move_ms))
        .collect();
    lines.push(format!("end {end}"));
    lines.join("\n")
}

/// 마지막으로 만든 한 판(해법 id, 씨앗, 글). 부르는 쪽은 길이를 먼저 묻고 다시 부르므로(`NativeCore.string`) 큰 큐브
/// 풀이(7×7 약 0.6초)를 두 번 하지 않게 기억해 둔다
static LAST_HERO: std::sync::Mutex<Option<(String, u32, String)>> = std::sync::Mutex::new(None);

/// 홈 시연 한 판(코어 `hero_show`, 사이트 `HeroLoop` 한 바퀴): 해법 id(사이트 `HERO_METHODS`, `2-beginner`~`7-cfop`·`4-yau`)와
/// 씨앗으로 섞기 → 쥐는 방향 → 풀이의 시각표를 줄마다 「시각 표기 회전ms」로, 끝 줄은 「end 시각」(「맞춤」 멈춤이
/// 시작하는 때)으로 `out`에 쓴다. 맞춘 큐브(흰 위·초록 앞)에서 시작한다. 모르는 해법이면 빈 글. 글 전체 바이트 수를
/// 돌려준다. 큰 큐브는 풀이에 수백 ms가 들어 앱은 화면 스레드 밖에서 부른다(섞기는 [`cubie_hero_scramble`]로 먼저)
///
/// # Safety
/// `method`는 NUL로 끝나는 C 글, `out`은 `len`바이트를 쓸 수 있는 자리(NULL이면 길이만).
#[no_mangle]
pub unsafe extern "C" fn cubie_hero_steps(
    method: *const c_char,
    seed: u32,
    out: *mut u8,
    len: u32,
) -> u32 {
    use cube_core::hero_show::{hero_show, hero_timeline, HeroMethod};
    let Some(id) = (unsafe { c_str(method) }) else {
        return 0;
    };
    let hit = LAST_HERO.lock().ok().and_then(|last| {
        last.as_ref()
            .filter(|(m, s, _)| m == id && *s == seed)
            .map(|(_, _, t)| t.clone())
    });
    let text = hit.unwrap_or_else(|| {
        let text = HeroMethod::from_id(id)
            .and_then(|m| {
                let mut rng = cube_core::rng::Rng::new(seed);
                hero_show(m, &mut || rng.next_float())
                    .ok()
                    .map(|s| (m.size(), s))
            })
            .map(|(n, show)| {
                let (cues, end) = hero_timeline(n, &show.steps);
                hero_lines(&cues, end)
            })
            .unwrap_or_default();
        if let Ok(mut last) = LAST_HERO.lock() {
            *last = Some((id.to_string(), seed, text.clone()));
        }
        text
    });
    unsafe { write_str(&text, out, len) }
}

/// 홈 시연 한 판의 섞기만(풀이 없이, 바로 끝난다): [`cubie_hero_steps`]의 앞 걸음과 같은 섞기 수의 시각표, 끝 줄
/// 「end 시각」은 섞은 뒤 멈춤이 끝나 풀기 시작하는 때. 앱은 이것으로 섞기를 먼저 보이며 뒤에서 풀이를 만든다
/// (사이트 `HeroLoop`도 섞는 동안 워커가 푼다). 모르는 해법이면 빈 글
///
/// # Safety
/// [`cubie_hero_steps`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_hero_scramble(
    method: *const c_char,
    seed: u32,
    out: *mut u8,
    len: u32,
) -> u32 {
    use cube_core::hero_show::{
        hero_scramble, hero_timeline, hero_timing, scramble_steps, HeroMethod,
    };
    let text = (unsafe { c_str(method) })
        .and_then(HeroMethod::from_id)
        .map(|m| {
            let n = m.size();
            let mut rng = cube_core::rng::Rng::new(seed);
            let (scramble, _, _) = hero_scramble(n, &mut || rng.next_float());
            let steps = scramble_steps(&scramble, m.label(), &hero_timing(n));
            let end: f64 = steps.iter().map(|s| s.ms).sum();
            let (cues, _) = hero_timeline(n, &steps);
            hero_lines(&cues, end)
        })
        .unwrap_or_default();
    unsafe { write_str(&text, out, len) }
}

/// 코어 섞기(같은 씨앗이면 사이트와 같은 섞기)와 연출(`SHOW_*`). 섞기 수 개수를 돌려준다
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_scramble(g: *mut CubieGame, seed: u32, show: i32) -> u32 {
    let g = unsafe { &mut *g };
    let show = show_of(show, g.game.n);
    match g.game.scramble_with(seed, show) {
        Outcome::Scrambled { text } => text.split_whitespace().count() as u32,
        _ => 0,
    }
}

/// 맞춘 상태로
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_reset(g: *mut CubieGame) {
    unsafe { &mut *g }.game.reset();
}

/// 다음에 돌릴 수 하나를 `out`에 꺼낸다(화면 상태에 바로 들어간다). 없으면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_take_turn(g: *mut CubieGame, out: *mut CubieTurn) -> bool {
    let g = unsafe { &mut *g };
    let Some((m, ms)) = g.game.take_turn() else {
        return false;
    };
    if !out.is_null() {
        unsafe {
            *out = CubieTurn {
                axis: m.axis as i32,
                from: m.from as i32,
                to: m.to as i32,
                turns: m.turns as i32,
                ms,
            }
        };
    }
    true
}

/// 줄에 돌릴 수가 남았나
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_has_turns(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.has_turns()
}

/// 섞기 연출 수가 남았으면 바로 끝낸 자리로. 남았던 게 있으면 true
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_finish_show(g: *mut CubieGame) -> bool {
    unsafe { &mut *g }.game.finish_show()
}

/// 스티커 자리 수(6·n²)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_sticker_count(g: *const CubieGame) -> u32 {
    cube_topology(unsafe { &*g }.game.n).stickers.len() as u32
}

/// 스티커 자리 `i`의 조각 중심(두 배 좌표, x 오른쪽·y 위·z 앞)과 면 방향. 범위 밖이면 false
///
/// # Safety
/// [`cubie_game_size`]와 같다. `pos2`·`normal`은 i32 세 칸을 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_sticker_slot(
    g: *const CubieGame,
    i: u32,
    pos2: *mut i32,
    normal: *mut i32,
) -> bool {
    let topo = cube_topology(unsafe { &*g }.game.n);
    let Some(s) = topo.stickers.get(i as usize) else {
        return false;
    };
    let p = topo.pieces[s.piece].position;
    for (k, (&pk, &nk)) in p.iter().zip(&s.normal).enumerate() {
        unsafe {
            *pos2.add(k) = pk;
            *normal.add(k) = nk;
        }
    }
    true
}

/// 가린 칸(공식 연습 가리기)의 색 번호. 앱이 설정의 「가린 칸 색」(사이트 `hidden`: 검정·회색)으로 칠한다
pub const COLOR_MASKED: u8 = 6;

/// 화면 상태의 칸 색(스티커 자리마다 색 번호 0~5, U R F D L B, 가린 칸은 [`COLOR_MASKED`])을 `out`에 `len`칸까지
/// 쓴다. 쓴 칸 수를 돌려준다. 가리기는 공식 연습 중에만 있다(사이트 미니처럼 까맣게·회색 모두 같은 값)
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_shown_colors(
    g: *const CubieGame,
    out: *mut u8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let mut colors = face_colors(g.game.n, g.game.shown());
    if let Some(mask) = g.game.shown_mask().or_else(|| g.game.drill_mask()) {
        for (c, v) in colors.iter_mut().zip(mask) {
            if v != cube_core::mask::Visibility::Visible {
                *c = COLOR_MASKED;
            }
        }
    }
    let k = colors.len().min(len as usize);
    unsafe { std::ptr::copy_nonoverlapping(colors.as_ptr(), out, k) };
    k as u32
}

/// 큐브 종류(docs/55): `picture`면 그림 큐브(3×3에서만 켜진다, 다음 섞기부터 그림 섞기·센터 방향까지 판정)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_set_picture(g: *mut CubieGame, picture: bool) {
    unsafe { &mut *g }.game.set_picture(picture);
}

/// 그림 큐브인가(3×3에서 그림을 골랐을 때만 참)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_picture(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.picture()
}

/// 화면 상태의 스티커 자리마다 무늬의 위(세계 방향 x·y·z 세 칸, 각 −1·0·1, 코어 `picture::picture_up`)를 `out`에
/// `len`칸까지 쓴다(자리 i는 `out[3i..3i+3]`). 쓴 칸 수를 돌려준다. 그림 큐브 무늬를 그 방향으로 그린다
///
/// # Safety
/// [`cubie_game_size`]와 같다. `out`은 `len`바이트를 쓸 수 있는 자리.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_shown_picture_ups(
    g: *const CubieGame,
    out: *mut i8,
    len: u32,
) -> u32 {
    let g = unsafe { &*g };
    let topo = cube_topology(g.game.n);
    let shown = g.game.shown();
    let ups: Vec<i8> = topo
        .stickers
        .iter()
        .enumerate()
        .flat_map(|(i, s)| {
            let normal = [s.normal[0], s.normal[1], s.normal[2]];
            cube_core::picture::picture_up(normal, shown.twist[i]).map(|v| v as i8)
        })
        .collect();
    let k = ups.len().min(len as usize);
    unsafe { std::ptr::copy_nonoverlapping(ups.as_ptr(), out, k) };
    k as u32
}

/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_is_solved(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.is_solved()
}

/// 섞인 큐브를 맞추는 중인가(거울 판을 보일지)
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_is_scrambled(g: *const CubieGame) -> bool {
    unsafe { &*g }.game.is_scrambled()
}

/// 섞은 뒤 둔 수
///
/// # Safety
/// [`cubie_game_size`]와 같다.
#[no_mangle]
pub unsafe extern "C" fn cubie_game_move_count(g: *const CubieGame) -> u32 {
    unsafe { &*g }.game.move_count() as u32
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 그림 큐브 무늬의 위: 윗면 센터(자리 4)는 처음에 뒤(−z), U 한 번(시계) 뒤 화면 상태에서는 오른쪽(+x)
    #[test]
    fn picture_ups_follow_the_shown_center_twist() {
        unsafe {
            let g = cubie_game_new(3);
            cubie_game_set_picture(g, true);
            assert!(cubie_game_picture(g));
            let mut ups = [0i8; 54 * 3];
            assert_eq!(
                cubie_game_shown_picture_ups(g, ups.as_mut_ptr(), 54 * 3),
                162
            );
            assert_eq!(&ups[12..15], &[0, 0, -1]);
            let u = cube_core::parse_moves(3, "U").unwrap()[0];
            (*g).game.key_move_for_test(u);
            assert!((*g).game.take_turn().is_some());
            cubie_game_shown_picture_ups(g, ups.as_mut_ptr(), 54 * 3);
            assert_eq!(&ups[12..15], &[1, 0, 0]);
            cubie_game_free(g);
        }
    }

    /// C로 부르는 차례 그대로: 섞고(연출 하나씩), 수를 꺼내 화면 상태가 논리 상태를 따라가는지
    #[test]
    fn practice_mask_comes_as_masked_color() {
        unsafe {
            let g = cubie_game_new(3);
            let mut colors = [0u8; 54];
            let none = c"";
            assert!(cubie_game_practice_start(
                g,
                c"beginner-cross".as_ptr(),
                false,
                none.as_ptr(),
                none.as_ptr(),
                none.as_ptr(),
                3
            ));
            cubie_game_shown_colors(g, colors.as_mut_ptr(), 54);
            // 십자 단계: 십자 엣지 넷 × 2 + 센터 여섯 = 14칸만 제 색, 나머지 40칸은 가린 칸
            assert_eq!(colors.iter().filter(|&&c| c == COLOR_MASKED).count(), 40);
            assert!(colors.iter().all(|&c| c <= COLOR_MASKED));
            cubie_game_practice_stop(g);
            cubie_game_shown_colors(g, colors.as_mut_ptr(), 54);
            assert!(!colors.contains(&COLOR_MASKED));
            cubie_game_free(g);
        }
    }

    /// 고르기 창 상황 그림은 그 상황 연습을 열었을 때 큐브 창이 칠하는 칸 색과 같다(윗면을 돌려 내지 않는 단계는 그대로)
    #[test]
    fn drill_picture_is_what_the_cube_window_paints() {
        assert_eq!(cube_core::drill::PICTURE_MASKED, COLOR_MASKED);
        unsafe {
            for (stage, n) in [
                (c"beginner-cross", 3usize),
                (c"beginner-first-corners", 3),
                (c"444-edge-pairs", 4),
            ] {
                let stage_id = stage.to_str().unwrap();
                let st = stage_by_id(stage_id).unwrap();
                assert!(st.hold.is_empty(), "윗면을 돌려 내지 않는 단계");
                let case_id = st.cases[st.cases.len() - 1].id;
                let cid = std::ffi::CString::new(case_id).unwrap();
                let mut pic = vec![0u8; 6 * n * n];
                let k = cubie_drill_picture(
                    stage.as_ptr(),
                    cid.as_ptr(),
                    pic.as_mut_ptr(),
                    pic.len() as u32,
                );
                assert_eq!(k as usize, 6 * n * n, "{stage_id}");
                let g = cubie_game_new(n as u32);
                assert!(cubie_game_drill_start(g, stage.as_ptr(), cid.as_ptr(), 9));
                let mut shown = vec![0u8; 6 * n * n];
                cubie_game_shown_colors(g, shown.as_mut_ptr(), shown.len() as u32);
                assert_eq!(pic, shown, "{stage_id} {case_id}");
                cubie_game_free(g);
            }
            assert!(cubie_drill_picture_top(c"pll".as_ptr()));
            assert!(!cubie_drill_picture_top(c"f2l".as_ptr()));
            assert!(!cubie_drill_picture_top(c"없는-단계".as_ptr()));
            let mut out = [0u8; 54];
            assert_eq!(
                cubie_drill_picture(c"pll".as_ptr(), c"없는-상황".as_ptr(), out.as_mut_ptr(), 54),
                0
            );
        }
    }

    #[test]
    fn c_calls_follow_the_game() {
        unsafe {
            let g = cubie_game_new(3);
            assert_eq!(cubie_game_sticker_count(g), 54);
            let count = cubie_game_scramble(g, 42, SHOW_MOVES);
            assert!(count > 0);
            let mut colors = [0u8; 54];
            cubie_game_shown_colors(g, colors.as_mut_ptr(), 54);
            // 연출 전 화면은 맞춘 모양: 면마다 한 색
            assert!(colors.chunks(9).all(|f| f.iter().all(|&c| c == f[0])));
            let mut t = CubieTurn::default();
            let mut taken = 0;
            while cubie_game_take_turn(g, &mut t) {
                assert!((0..3).contains(&t.axis) && t.ms > 0.0);
                taken += 1;
            }
            assert_eq!(taken, count);
            assert!(!cubie_game_is_solved(g));
            assert!(cubie_game_is_scrambled(g));
            // 범위 밖 크기는 3
            let h = cubie_game_new(9);
            assert_eq!(cubie_game_size(h), 3);
            let mut p = [0i32; 3];
            let mut nrm = [0i32; 3];
            assert!(cubie_game_sticker_slot(
                h,
                0,
                p.as_mut_ptr(),
                nrm.as_mut_ptr()
            ));
            // 0번은 U면(위를 향함), 조각은 맨 윗줄
            assert_eq!((nrm, p[1]), ([0, 1, 0], 2));
            assert!(!cubie_game_sticker_slot(
                h,
                54,
                p.as_mut_ptr(),
                nrm.as_mut_ptr()
            ));
            cubie_game_free(h);
            // 키: I = R(두 손 배치), Enter = 섞기
            cubie_game_reset(g);
            assert_eq!(cubie_game_key(g, 34, 0, 0), KEY_MOVED);
            assert_eq!(cubie_game_key(g, 36, 0, 5), KEY_SCRAMBLED);
            assert!(cubie_game_has_turns(g));
            assert!(cubie_game_finish_show(g));
            assert!(!cubie_game_has_turns(g));
            cubie_game_free(g);
        }
    }

    fn notation(g: *const CubieGame) -> String {
        let mut buf = [0u8; 32];
        let k = unsafe { cubie_game_last_notation(g, buf.as_mut_ptr(), 32) } as usize;
        String::from_utf8(buf[..k].to_vec()).unwrap()
    }

    /// 사용자 배치: J를 R'로, 모르는 동작은 버린다. 「표기」로 바꾸면 R 키가 R
    #[test]
    fn custom_keymap_and_last_notation() {
        use std::ffi::CString;
        unsafe {
            let g = cubie_game_new(3);
            let codes = [CString::new("KeyJ").unwrap(), CString::new("KeyQ").unwrap()];
            let actions = [CString::new("R'").unwrap(), CString::new("nope").unwrap()];
            let cp: Vec<_> = codes.iter().map(|c| c.as_ptr()).collect();
            let ap: Vec<_> = actions.iter().map(|c| c.as_ptr()).collect();
            let mods = [0u8, 0];
            let custom = CString::new("custom").unwrap();
            assert!(cubie_game_set_keymap(
                g,
                custom.as_ptr(),
                cp.as_ptr(),
                mods.as_ptr(),
                ap.as_ptr(),
                2
            ));
            assert_eq!(cubie_game_key(g, 38, 0, 0), KEY_MOVED); // J
            assert_eq!(notation(g), "R'");
            assert_eq!(cubie_game_key(g, 12, 0, 0), KEY_IGNORED); // Q: 버린 키
                                                                  // 되돌리기 키가 없는 배치라 ⌫는 먹지 않는다
            assert_eq!(cubie_game_key(g, 51, 0, 0), KEY_IGNORED);
            let bad = CString::new("weird").unwrap();
            assert!(!cubie_game_set_keymap(
                g,
                bad.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                0
            ));
            let nota = CString::new("notation").unwrap();
            assert!(cubie_game_set_keymap(
                g,
                nota.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                0
            ));
            assert_eq!(cubie_game_key(g, 15, 0, 0), KEY_MOVED); // R
            assert_eq!(notation(g), "R");
            assert!(!cubie_game_last_rotation(g));
            // ⌫ = 되돌리기: 거꾸로 돌린 수 표기
            assert_eq!(cubie_game_key(g, 51, 0, 0), KEY_MOVED);
            assert_eq!(notation(g), "R'");
            cubie_game_free(g);
        }
    }

    /// 맞춘 상태로(docs/47 16-24): 앱 키 목록·단축키 표에 Shift+Enter가 들고 Esc 자리는 빠진다. Shift+Enter를 누르면
    /// 맞추던 판은 기록 없이 끝나 맞춘 큐브가 된다. Esc는 맞춘 상태로가 아니다(앱이 먼저 가로챈다)
    #[test]
    fn reset_key_is_listed_and_abandons_the_solve_without_record() {
        unsafe {
            let g = cubie_game_new(3);
            let mut buf = vec![0u8; 8192];
            let k = cubie_game_key_bindings(g, 3, buf.as_mut_ptr(), 8192) as usize;
            let text = std::str::from_utf8(&buf[..k]).unwrap().to_string();
            assert!(text.lines().any(|l| l == "Enter\t1\treset"), "{text}");
            assert!(!text.lines().any(|l| l.starts_with("Escape\t")), "{text}");
            let k = cubie_game_key_table(g, 3, buf.as_mut_ptr(), 8192) as usize;
            let table = std::str::from_utf8(&buf[..k]).unwrap();
            assert!(
                table.lines().any(|l| l == "Enter\t1\t1\treset\t처음으로\t"),
                "{table}"
            );
            cubie_game_set_now(g, 0.0);
            cubie_game_scramble(g, 42, SHOW_INSTANT);
            cubie_game_set_now(g, 500.0);
            assert_eq!(cubie_game_key(g, 34, 0, 0), KEY_MOVED);
            assert_eq!(cubie_game_key(g, 53, 0, 0), KEY_CONSUMED);
            assert!(cubie_game_solving(g));
            assert_eq!(cubie_game_key(g, 36, FLAG_SHIFT, 0), KEY_RESET);
            assert!(cubie_game_is_solved(g));
            assert!(!cubie_game_solving(g) && !cubie_game_is_scrambled(g));
            assert_eq!(cubie_game_move_count(g), 0);
            assert_eq!(cubie_game_take_record(g, buf.as_mut_ptr(), 8192), 0);
            // 맞춘 큐브를 다시 돌려 맞춰도 기록은 없다(섞어야 판이 열린다)
            assert_eq!(cubie_game_key(g, 34, 0, 0), KEY_MOVED);
            assert_eq!(cubie_game_key(g, 40, 0, 0), KEY_MOVED);
            assert!(cubie_game_is_solved(g));
            assert_eq!(cubie_game_take_record(g, buf.as_mut_ptr(), 8192), 0);
            cubie_game_free(g);
        }
    }

    /// 살짝 보기는 보기 명령으로 알린다(두 손: ← 뒤, ↓ 아래)
    #[test]
    fn peek_keys_report_view_commands() {
        unsafe {
            let g = cubie_game_new(3);
            assert_eq!(cubie_game_key(g, 123, 0, 0), KEY_PEEK_BACK);
            assert_eq!(cubie_game_key(g, 125, 0, 0), KEY_PEEK_DOWN);
            cubie_game_free(g);
        }
    }

    /// 보기만 하는 연출은 논리 상태를 건드리지 않고, 끝나면 논리 상태로 돌아간다
    #[test]
    fn show_only_moves_leave_logic_alone() {
        use std::ffi::CString;
        unsafe {
            let g = cubie_game_new(3);
            cubie_game_scramble(g, 3, SHOW_INSTANT);
            cubie_game_show_jump(g, true);
            let mut colors = [0u8; 54];
            cubie_game_shown_colors(g, colors.as_mut_ptr(), 54);
            assert!(colors.chunks(9).all(|f| f.iter().all(|&c| c == f[0])));
            let t = CString::new("R U2").unwrap();
            assert!(cubie_game_show_push(g, t.as_ptr(), 200.0));
            let mut turn = CubieTurn::default();
            assert!(cubie_game_take_turn(g, &mut turn));
            assert_eq!(turn.ms, 100.0);
            assert!(!cubie_game_is_solved(g));
            cubie_game_show_jump(g, false);
            assert!(!cubie_game_has_turns(g));
            cubie_game_free(g);
        }
    }

    /// 단축키 표: 3×3 두 손의 X·. 는 사이트처럼 M′, ↑는 처음 각도, 처음으로(Esc)는 뺀다
    #[test]
    fn key_table_uses_site_labels() {
        unsafe {
            let g = cubie_game_new(3);
            let mut buf = vec![0u8; 8192];
            let k = cubie_game_key_table(g, 3, buf.as_mut_ptr(), 8192) as usize;
            let text = std::str::from_utf8(&buf[..k]).unwrap();
            let lines: Vec<&str> = text.lines().collect();
            assert!(lines.contains(&"KeyX\t0\t1\t2L'\tM'\ts410"), "{text}");
            assert!(lines.contains(&"Period\t0\t1\t2R\tM'\ts410"), "{text}");
            assert!(
                lines.contains(&"ArrowUp\t0\t1\tviewHome\t처음 각도\t"),
                "{text}"
            );
            assert!(
                lines.contains(&"Digit3\t1\t1\tdepth:3\t바깥 3층\t"),
                "{text}"
            );
            assert!(!text.contains("Escape"), "{text}");
            // 4×4에서 T·B(M′·M)는 못 쓰지만 흐리게 남는다
            let k = cubie_game_key_table(g, 4, buf.as_mut_ptr(), 8192) as usize;
            let text = std::str::from_utf8(&buf[..k]).unwrap();
            assert!(text.lines().any(|l| l == "KeyT\t0\t0\tM'\tM'\t"), "{text}");
            // 「두 손」 J = U(면 돌리기, 흰 면), 칸 바탕은 사이트 calmTint
            assert!(
                text.lines().any(|l| l == "KeyJ\t0\t1\tU\tU\tf000"),
                "{text}"
            );
            assert_eq!(cubie_key_tone(0xffffff, 0), 0x3c3c3c);
            assert!(cubie_key_striped(c"colorblind".as_ptr(), 4));
            assert!(!cubie_key_striped(c"standard".as_ptr(), 4));
            cubie_game_free(g);
        }
    }

    #[test]
    fn replay_steps_as_lines() {
        use std::ffi::CString;
        unsafe {
            let t = CString::new("R@0 U'@300 x@5000").unwrap();
            let mut buf = [0u8; 64];
            let k = cubie_replay_steps(3, t.as_ptr(), 1000.0, 50.0, buf.as_mut_ptr(), 64) as usize;
            assert_eq!(
                std::str::from_utf8(&buf[..k]).unwrap(),
                "50 R\n350 U'\n1350 x"
            );
            assert_eq!(
                cubie_replay_steps(3, t.as_ptr(), 1000.0, 50.0, std::ptr::null_mut(), 0),
                k as u32
            );
        }
    }

    #[test]
    fn hero_steps_as_lines() {
        use std::ffi::CString;
        unsafe {
            let m = CString::new("3-beginner").unwrap();
            let need = cubie_hero_steps(m.as_ptr(), 5, std::ptr::null_mut(), 0) as usize;
            let mut buf = vec![0u8; need];
            let k = cubie_hero_steps(m.as_ptr(), 5, buf.as_mut_ptr(), need as u32) as usize;
            let text = std::str::from_utf8(&buf[..k]).unwrap();
            let lines: Vec<&str> = text.lines().collect();
            assert!(lines[0].starts_with("0 "));
            assert!(lines.last().unwrap().starts_with("end "));
            assert!(lines.len() > 100);
            // 같은 씨앗이면 같은 판
            let mut again = vec![0u8; need];
            cubie_hero_steps(m.as_ptr(), 5, again.as_mut_ptr(), need as u32);
            assert_eq!(buf, again);
            let roux = CString::new("3-petrus").unwrap();
            assert_eq!(
                cubie_hero_steps(roux.as_ptr(), 5, std::ptr::null_mut(), 0),
                0
            );
        }
    }

    /// 해법 표 전부(2×2~7×7): 섞기만 낸 시각표는 한 판 시각표의 앞 걸음과 같고, 끝 시각은 그 판의 다음 수 앞이다
    #[test]
    fn hero_scramble_is_prefix_of_steps() {
        use cube_core::hero_show::HeroMethod;
        use std::ffi::CString;
        let read = |f: &dyn Fn(*mut u8, u32) -> u32| {
            let need = f(std::ptr::null_mut(), 0) as usize;
            let mut buf = vec![0u8; need];
            f(buf.as_mut_ptr(), need as u32);
            String::from_utf8(buf).unwrap()
        };
        for m in HeroMethod::all() {
            let id = CString::new(m.id()).unwrap();
            let full = read(&|o, l| unsafe { cubie_hero_steps(id.as_ptr(), 9, o, l) });
            let pre = read(&|o, l| unsafe { cubie_hero_scramble(id.as_ptr(), 9, o, l) });
            let full: Vec<&str> = full.lines().collect();
            let pre: Vec<&str> = pre.lines().collect();
            let k = pre.len() - 1;
            assert!(k > 5, "{}", m.id());
            assert_eq!(full[..k], pre[..k], "{}", m.id());
            let end: f64 = pre[k].strip_prefix("end ").unwrap().parse().unwrap();
            let next: f64 = full[k].split(' ').next().unwrap().parse().unwrap();
            assert!(next >= end, "{}", m.id());
        }
    }

    /// 섞고 거꾸로 두면 기록 한 판이 JSON으로 한 번만 나온다(시각은 넣어 준 값)
    #[test]
    fn record_comes_out_once_with_session_fields() {
        use cube_core::scramble::{scramble, ScrambleEvent};
        unsafe {
            let g = cubie_game_new(3);
            cubie_game_set_now(g, 1000.0);
            cubie_game_scramble(g, 42, SHOW_INSTANT);
            assert!(cubie_game_solving(g));
            let text = scramble(ScrambleEvent::from_id("333").unwrap(), 42).text;
            let inverse =
                cube_core::notation::invert_moves(&cube_core::parse_moves(3, &text).unwrap());
            let mut t = 2000.0;
            for m in &inverse {
                cubie_game_set_now(g, t);
                g.as_mut().unwrap().game.key_move_for_test(*m);
                t += 300.0;
            }
            assert!(!cubie_game_solving(g));
            let mut buf = vec![0u8; 4096];
            let k = cubie_game_take_record(g, buf.as_mut_ptr(), 4096) as usize;
            let json = std::str::from_utf8(&buf[..k]).unwrap();
            assert!(
                json.starts_with('{') && json.contains("\"seed\":42"),
                "{json}"
            );
            assert!(
                json.contains(&format!("\"moves\":{}", inverse.len())),
                "{json}"
            );
            assert!(
                json.contains(&format!("\"ms\":{}", 300.0 * (inverse.len() - 1) as f64)),
                "{json}"
            );
            assert!(json.contains("\"splits\":\""), "{json}");
            assert_eq!(cubie_game_take_record(g, buf.as_mut_ptr(), 4096), 0);
            cubie_game_free(g);
        }
    }
}
