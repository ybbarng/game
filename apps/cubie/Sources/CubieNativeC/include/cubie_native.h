// Cubie 네이티브 화면의 한 판 C ABI(native/cubie-native/src/ffi_game.rs, docs/52 5-5). 손으로 쓴 머리 파일이다:
// ffi_game.rs의 함수·상수·구조체와 하나씩 맞아야 한다. 모든 함수는 주 스레드에서만 부른다.
// 그리기는 앱(Swift, Core Animation 층 트리)이 하고, 여기서는 키 → 수, 섞기와 섞기 연출 수, 맞춤 판정, 칸 색만 준다.
// wgpu 그리기(5-2 시제품, ffi.rs)는 크레이트 기능 `wgpu`로만 들어오고 앱은 링크하지 않는다.
#ifndef CUBIE_NATIVE_H
#define CUBIE_NATIVE_H

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct CubieGame CubieGame;

/// cubie_game_key가 돌려주는 값
enum {
  CUBIE_KEY_IGNORED = 0,   // 키를 먹지 않음(배치에 없음)
  CUBIE_KEY_CONSUMED = 1,  // 먹었지만 상태는 그대로(깊이·층 수, 다루지 않는 명령)
  CUBIE_KEY_MOVED = 2,     // 수를 둠(되돌리기 포함)
  CUBIE_KEY_SOLVED = 3,    // 섞인 큐브를 이 수로 다 맞춤
  CUBIE_KEY_SCRAMBLED = 4, // 섞음(Enter)
  CUBIE_KEY_RESET = 5,     // 맞춘 상태로(맞추던 판은 기록 없이 끝난다. Esc 자리는 먹기만 한다, docs/47 16-24)
  CUBIE_KEY_PEEK_BACK = 6, // 살짝 보기: 뒤(키를 떼면 앱이 처음 각도로)
  CUBIE_KEY_PEEK_DOWN = 7, // 살짝 보기: 아래
  CUBIE_KEY_VIEW_HOME = 8, // 처음 각도로
};

/// cubie_game_key의 조합 키
enum {
  CUBIE_FLAG_SHIFT = 1,
  CUBIE_FLAG_ALT = 2,
  CUBIE_FLAG_CTRL = 4,
  CUBIE_FLAG_CMD = 8,
  CUBIE_FLAG_REPEAT = 16,
};

/// 섞기 연출(사이트 scramble-show.ts)
enum {
  CUBIE_SHOW_INSTANT = 0, // 바로
  CUBIE_SHOW_MOVES = 1,   // 하나씩 빠르게(섞기 수가 연출 줄에 들어간다)
  CUBIE_SHOW_SPIN = 2,    // 짧은 연출(한 바퀴는 앱이 돌린다. 화면 상태는 바로 섞인 모양)
  CUBIE_SHOW_AUTO = 3,    // 크기에 맞게(5×5까지 하나씩, 6×6·7×7 짧은 연출)
};

/// 돌릴 수 하나
typedef struct CubieTurn {
  int32_t axis;  // 0 x · 1 y · 2 z
  int32_t from;  // 층 범위(1 = 축의 + 쪽 바깥층)
  int32_t to;
  int32_t turns; // 축의 + 쪽에서 볼 때 시계 방향 90°의 횟수(1·2·3)
  double ms;     // 돌리는 시간
} CubieTurn;

/// n×n 한 판(2~7, 벗어나면 3)
CubieGame *cubie_game_new(uint32_t n);
void cubie_game_free(CubieGame *game);
uint32_t cubie_game_size(const CubieGame *game);
/// Enter로 섞을 때 쓸 연출(CUBIE_SHOW_*, 기본 크기에 맞게)
void cubie_game_set_scramble_show(CubieGame *game, int32_t show);
/// 맥 키 누름(NSEvent.keyCode, CUBIE_FLAG_*). seed는 Enter(섞기)에 쓴다. CUBIE_KEY_*를 돌려준다
int32_t cubie_game_key(CubieGame *game, uint16_t key_code, uint32_t flags, uint32_t seed);
/// 코어 섞기(같은 씨앗이면 사이트와 같은 섞기)와 연출. 섞기 수 개수를 돌려준다
uint32_t cubie_game_scramble(CubieGame *game, uint32_t seed, int32_t show);
void cubie_game_reset(CubieGame *game);
/// 다음에 돌릴 수 하나를 꺼낸다(화면 상태에 바로 들어간다). 없으면 false
bool cubie_game_take_turn(CubieGame *game, CubieTurn *out);
bool cubie_game_has_turns(const CubieGame *game);
/// 섞기 연출 수가 남았으면 바로 끝낸 자리로. 남았던 게 있으면 true
bool cubie_game_finish_show(CubieGame *game);
/// 스티커 자리 수(6·n²)
uint32_t cubie_game_sticker_count(const CubieGame *game);
/// 스티커 자리 i의 조각 중심(두 배 좌표, x 오른쪽·y 위·z 앞)과 면 방향(i32 세 칸씩). 범위 밖이면 false
bool cubie_game_sticker_slot(const CubieGame *game, uint32_t i, int32_t *pos2, int32_t *normal);
/// 가린 칸(공식 연습 가리기)의 색 번호. 설정의 「가린 칸 색」(사이트 `hidden`)으로 칠한다
#define CUBIE_COLOR_MASKED 6
/// 화면 상태의 칸 색(자리마다 0~5, U R F D L B, 가린 칸은 CUBIE_COLOR_MASKED)을 len칸까지 쓴다. 쓴 칸 수를 돌려준다
uint32_t cubie_game_shown_colors(const CubieGame *game, uint8_t *out, uint32_t len);
/// 큐브 종류: 그림 큐브(3×3에서만 켜진다, 다음 섞기부터 그림 섞기·센터 방향까지 판정, docs/55)
void cubie_game_set_picture(CubieGame *game, bool picture);
bool cubie_game_picture(const CubieGame *game);
/// 화면 상태의 자리마다 무늬의 위(세계 방향 x·y·z 세 칸, −1·0·1)를 len칸까지 쓴다(자리 i는 out[3i..3i+3]). 쓴 칸 수
uint32_t cubie_game_shown_picture_ups(const CubieGame *game, int8_t *out, uint32_t len);
bool cubie_game_is_solved(const CubieGame *game);
/// 섞인 큐브를 맞추는 중인가(거울 판을 보일지)
bool cubie_game_is_scrambled(const CubieGame *game);
/// 섞은 뒤 둔 수
uint32_t cubie_game_move_count(const CubieGame *game);

/// 키 배치(사이트 `cube.keymap.v1`과 같은 꼴). preset "twoHand"·"notation"이면 목록은 보지 않고, "custom"이면 count개의
/// 키(codes = KeyboardEvent.code, mods = Shift 1·Alt 2·Ctrl 4, actions = 동작 이름). 모르는 동작은 버린다. 모르는 묶음이면 false
bool cubie_game_set_keymap(CubieGame *game, const char *preset, const char *const *codes, const uint8_t *mods,
                           const char *const *actions, uint32_t count);
/// 마지막으로 둔 수의 표기(되돌리기면 거꾸로 돌린 수)를 out에 len바이트까지(UTF-8, NUL 없음). 글 전체 바이트 수를 돌려준다
uint32_t cubie_game_last_notation(const CubieGame *game, uint8_t *out, uint32_t len);
/// 마지막으로 둔 수가 큐브 돌리기(x·y·z)인가
bool cubie_game_last_rotation(const CubieGame *game);
/// 맥 키 코드 → KeyboardEvent.code(배치가 쓰는 키만, 모르면 빈 글). 글 바이트 수를 돌려준다
uint32_t cubie_mac_key_code(uint16_t key, uint8_t *out, uint32_t len);
/// 마지막으로 둔 수가 되돌리기였나
bool cubie_game_last_undo(const CubieGame *game);
/// 마지막 섞기 글(WCA 표기). 글 전체 바이트 수를 돌려준다(out이 NULL이면 길이만)
uint32_t cubie_game_scramble_text(const CubieGame *game, uint8_t *out, uint32_t len);
/// 보기만 하는 연출: 화면을 맞춘 모양(solved) 또는 논리 상태(false)로 두고 줄을 비운다
void cubie_game_show_jump(CubieGame *game, bool solved);
/// 보기만 하는 수를 줄에 넣는다(여러 수면 ms를 나눈다). 읽지 못하면 false
bool cubie_game_show_push(CubieGame *game, const char *notation, double ms);
/// 한 수를 돌리는 시간(사이트 설정 moveMs, 0~200ms)
void cubie_game_set_move_ms(CubieGame *game, double ms);
/// 지금 상태의 힌트(사이트 pickHint, 코어 사람 해법 포함)를 줄 여덟으로: 갈래(hint·none·unsupported), 단계, 상황 이름,
/// 쥐는 법, 공식, 배우기 단원, 공식의 키캡 줄, 쥐는 법의 키캡 줄. 글 전체 바이트 수를 돌려준다(out이 NULL이면 길이만)
uint32_t cubie_game_hint(const CubieGame *game, uint8_t *out, uint32_t len);
/// 다음 키·섞기의 시각(ms, 앱의 포커스 시계). 기록 시간·다시 보기 글은 이 시각으로 잰다
void cubie_game_set_now(CubieGame *game, double now);
/// 섞은 뒤 맞추는 중인가(첫 수 전 포함)
bool cubie_game_solving(const CubieGame *game);
/// 이정표가 새로 켜졌으면 true(한 번만)
bool cubie_game_take_milestone(CubieGame *game);
/// 다 맞춰 생긴 기록 한 판(ms·penalty·moves·scramble·seed·replay·splits·combo)을 JSON 글로 꺼낸다(한 번만, 없으면 0).
/// 글 전체 바이트 수를 돌려준다(len이 모자라면 꺼내지 않고 필요한 길이만)
uint32_t cubie_game_take_record(CubieGame *game, uint8_t *out, uint32_t len);
/// 지금 배치에서 크기 n에 쓰는 키(단축키 표): 줄마다 「code\t조합\t동작」(맞춘 상태로·살펴보기·쓸 수 없는 동작 뺌)
uint32_t cubie_game_key_bindings(const CubieGame *game, uint32_t n, uint8_t *out, uint32_t len);
/// 단축키 표(F1)의 칸마다 적는 글(사이트 미니 표와 같다): 줄마다
/// 「code\t조합(Shift 1·Alt 2)\t쓸 수 있나(1/0)\t동작\t칸 글\t칠하기」, 한 키의 줄은 위에서부터 차례로.
/// 칠하기는 「f」(면 돌리기)·「s」(큐브 돌리기·가운데 층) + 면 번호 + 반대(0/1) + 넓게·큐브 돌리기(0/1), 수가 아니면 빈 글
uint32_t cubie_game_key_table(const CubieGame *game, uint32_t n, uint8_t *out, uint32_t len);
/// 단축키 표 칸 색(사이트 KeyPaint): which 0 칸 바탕·1 반대 칸 바탕·2 선·3 사선·4 반대 사선. 면 색 rgb를 페이지 바탕과 섞은 색
uint32_t cubie_key_tone(uint32_t rgb, uint32_t which);
/// 그 배색(사이트 colorScheme)에서 이 면 색 칸에 사선 무늬를 넣나
bool cubie_key_striped(const char *scheme, uint8_t color);
/// 크기 n 큐브의 공식 연습 단계 목록(메뉴): 줄마다 「id\t이름\t묶음」. 글 바이트 수
uint32_t cubie_practice_menu(uint32_t n, uint8_t *out, uint32_t len);
/// 공식 연습을 연다(그 단계 크기의 한 판만). 기록 글은 사이트와 같은 JSON. 못 열면 false
bool cubie_game_practice_start(CubieGame *game, const char *stage, bool see, const char *alg_book, const char *record,
                               const char *train, uint32_t seed);
void cubie_game_practice_stop(CubieGame *game);
/// 시각이 닿은 일(멈춤 끝·틀린 키 끝)
void cubie_game_practice_tick(CubieGame *game, double now);
/// 보고 치기: 공식 펼치기
bool cubie_game_practice_peek(CubieGame *game);
/// 진행기가 알린 일(비트: 1 다시 칠함 · 2 문제 맞춤 · 4 틀린 수 · 8 판 끝)
uint32_t cubie_game_practice_events(CubieGame *game);
/// 말풍선 줄들(줄마다 「꼴\t글[\t낱말 꼴:글을 0x1f로 이음]」). 글 바이트 수
uint32_t cubie_game_practice_lines(const CubieGame *game, const char *again, uint8_t *out, uint32_t len);
/// 저장할 기록 글(which 0 공식 연습 기록, 1 보고 치기 기록). 글 바이트 수
uint32_t cubie_game_practice_record(const CubieGame *game, uint32_t which, uint8_t *out, uint32_t len);
/// 단계 하나의 상황들(메뉴, docs/47 16-52): 줄마다 「상황 id\t상황 이름\t모양 묶음」. 글 바이트 수
uint32_t cubie_practice_cases(const char *stage, uint8_t *out, uint32_t len);
/// 「연습할 상황 고르기」 상황 그림 칸 색(docs/47 16-61): 스티커 자리마다 0~5, 가린 칸 6. 쓴 칸 수(모르는 단계·상황이면 0)
uint32_t cubie_drill_picture(const char *stage, const char *case_id, uint8_t *out, uint32_t len);
/// 단계의 상황 그림이 윗면 평면도인가(아니면 비스듬한 입체 그림)
bool cubie_drill_picture_top(const char *stage);
/// 상황 반복 연습을 연다(그 단계 크기의 한 판만). case_id가 빈 글이면 그 단계 상황 섞어서. 못 열면 false
bool cubie_game_drill_start(CubieGame *game, const char *stage, const char *case_id, uint32_t seed);
/// 반복 연습의 시작 위치를 무작위로(고르기 창 스위치, 기본 꺼짐, docs/47 16-84). 연습 중이면 다음 상황부터 따른다
void cubie_game_drill_set_random_place(CubieGame *game, bool on);
void cubie_game_drill_stop(CubieGame *game);
/// 다음 상황(섞기 키와 같다)
void cubie_game_drill_next(CubieGame *game);
/// 그 상황을 맞춘 모양으로(맞추기 키와 같다)
bool cubie_game_drill_show_solved(CubieGame *game);
/// 진행기가 알린 일(비트: 1 다시 칠함 · 2 통과)
uint32_t cubie_game_drill_events(CubieGame *game);
/// 반복 연습 말풍선 줄들(공식 연습 줄과 같은 꼴). 글 바이트 수
uint32_t cubie_game_drill_lines(const CubieGame *game, uint8_t *out, uint32_t len);
/// 지금 상황의 공식 목록: 줄마다 「공식\t수 개수\t고름(1·0)」. 글 바이트 수
uint32_t cubie_game_drill_algs(const CubieGame *game, uint8_t *out, uint32_t len);
/// 따라 칠 공식 고르기(음수면 끈다, 고른 공식을 다시 고르면 끈다). 고른 차례(없으면 -1)
int32_t cubie_game_drill_follow(CubieGame *game, int32_t index);
/// 반복 연습에 수 표기를 키 없이 넣는다(스크린샷·확인용). 읽지 못하면 false
bool cubie_game_drill_input(CubieGame *game, const char *notation);
/// 상황 놓기 메뉴(docs/47 16-24): 줄마다 「단계 id\t단계 이름\t상황 id\t상황 이름\t모양 묶음」. 글 바이트 수
uint32_t cubie_place_menu(uint8_t *out, uint32_t len);
/// 상황 하나를 놓는다(3×3, 공식 연습 밖). 맞추던 판은 기록 없이 끝난다. 못 놓으면 false
bool cubie_game_place(CubieGame *game, const char *stage, const char *case_id, const char *alg_book);
/// 놓은 상황 「단계 id\t상황 id」(없으면 빈 글). 글 바이트 수
uint32_t cubie_game_placed(const CubieGame *game, uint8_t *out, uint32_t len);
/// 놓은 상황의 공식 펼치기·접기(힌트 키). 펼쳤으면 true
bool cubie_game_place_reveal(CubieGame *game);
/// 놓은 상황의 말풍선 줄들(공식 연습 줄과 같은 꼴). 글 바이트 수
uint32_t cubie_game_place_lines(const CubieGame *game, uint8_t *out, uint32_t len);
/// 다시 보기 글 → 걸음 줄들(「시각 표기」, 줄바꿈으로 이음). 글 전체 바이트 수를 돌려준다(out이 NULL이면 길이만)
uint32_t cubie_replay_steps(uint32_t n, const char *text, double max_pause_ms, double offset, uint8_t *out,
                            uint32_t len);
/// 홈 시연 한 판(해법 id 「2-beginner」~「7-cfop」·「4-yau」, 씨앗): 줄마다 「시각 표기 회전ms」, 끝 줄 「end 시각」(「맞춤」 멈춤이
/// 시작하는 때). 맞춘 큐브에서 시작한다. 모르는 해법이면 빈 글. 글 전체 바이트 수(out이 NULL이면 길이만).
/// 큰 큐브는 풀이에 수백 ms가 들어 화면 스레드 밖에서 부른다(마지막 한 판은 기억해 두어 길이를 물은 뒤 다시 부르면 바로)
uint32_t cubie_hero_steps(const char *method, uint32_t seed, uint8_t *out, uint32_t len);
/// 같은 판의 섞기만(바로 끝난다): cubie_hero_steps의 앞 걸음과 같은 줄들, 끝 줄 「end 시각」은 풀기 시작하는 때
uint32_t cubie_hero_scramble(const char *method, uint32_t seed, uint8_t *out, uint32_t len);

// ---- 사용자 키 배치 편집(native/cubie-native/src/ffi_keymap.rs, 코어 keys/editor.rs) ----

/// 저장 글(cube.keymap.v1) → 편집기 화면 줄들: preset·mouse·keyless·conflicts 줄, 묶음마다 group 줄과 action 줄
/// (키는 「chordKey 0x1f 키 이름」을 0x1e로 이음). 글 전체 바이트 수
uint32_t cubie_keymap_view(const char *stored, uint32_t n, uint8_t *out, uint32_t len);
/// 키를 지정하기 전: 그 키에 다른 동작이 놓였으면 묻는 글, 아니면 빈 글
uint32_t cubie_keymap_ask(const char *stored, const char *action, const char *code, uint8_t mods, uint8_t *out,
                          uint32_t len);
/// 편집 하나(op: assign·unbind·clear·customFrom·preset·toCustom·mouse·import). 첫 줄 새 저장 글, 둘째 줄은 알림
/// 「msg\t글」이나 가져오기 오류 「err\t글」이 있을 때만
uint32_t cubie_keymap_edit(const char *stored, const char *op, const char *arg, const char *code, uint8_t mods,
                           uint8_t *out, uint32_t len);
/// 내보내기 글(JSON, 두 칸 들여쓰기)
uint32_t cubie_keymap_export(const char *stored, uint8_t *out, uint32_t len);
/// 키 누름 → 지정할 키의 조합 비트(Shift 1·Alt 2·Ctrl 4). 조합 키만 눌렀거나 ⌘ 조합이면 -1
int32_t cubie_keymap_chord(const char *code, bool shift, bool alt, bool ctrl, bool meta);

// ---- 기록 계산(native/cubie-native/src/ffi_records.rs, 코어 tier.rs) ----

/// 기록 한 판. ms가 음수면 DNF
typedef struct CubieTimeable {
  double ms;
  double penalty;
  uint32_t hints;
} CubieTimeable;

/// 내 티어
typedef struct CubieTier {
  double ao5;        // 최고 Ao5(ms)
  uint32_t tier;     // 0 아이언 … 9 챌린저
  int32_t division;  // 0 IV … 3 I, 단계 없는 티어는 -1
} CubieTier;

/// 대회 규칙 평균(3판보다 적으면 NaN, DNF면 무한대)
double cubie_average_of(const CubieTimeable *recs, uint32_t count);
/// 5판의 Ao5(DNF·개수가 5가 아니면 NaN)
double cubie_ao5(const CubieTimeable *five, uint32_t count);
/// 최고 Ao5(힌트 판이 든 5판은 건너뜀). 있으면 ms·at(그 5판의 첫 번호)에 쓰고 true
bool cubie_best_ao5(const CubieTimeable *recs, uint32_t count, double *ms, uint32_t *at);
/// 기록(새것이 앞)과 최고 5판으로 내 티어. 있으면 out에 쓰고 true
bool cubie_my_tier(uint32_t n, const CubieTimeable *recs, uint32_t count, const CubieTimeable *best5,
                   uint32_t best5_count, CubieTier *out);

/// 티어를 정한 5판(사이트 bestFiveDetail)
typedef struct CubieBestFive {
  double ms;      // 최고 5판 평균(ms)
  uint32_t kept;  // 1 따로 남겨 둔 최고 5판, 0 기록 목록 안
  uint32_t at;    // 목록이면 그 5판의 첫 자리(새것이 앞)
  uint32_t fast;  // 그 5판 안에서 빠진 가장 빠른 판의 자리(0~4)
  uint32_t slow;  // 가장 느린 판의 자리
} CubieBestFive;

bool cubie_best_five(const CubieTimeable *recs, uint32_t count, const CubieTimeable *best5, uint32_t best5_count,
                     CubieBestFive *out);

/// 다음 판 목표(사이트 nextSolve)
typedef struct CubieNextSolve {
  uint32_t kind;     // 0 그 시간 안이면 닿음, 1 몇 초든 닿음, 2 다음 판 하나로는 못 닿음
  uint32_t tier;     // 닿을 구간: 0 아이언 … 9 챌린저
  int32_t division;  // 0 IV … 3 I, 없으면 -1
  double cut_ms;     // 그 구간 상한(ms)
  double value;      // kind 0: 다음 판 시간 상한(ms), 2: 지금 최고에서 줄일 시간(ms)
} CubieNextSolve;

bool cubie_next_solve(uint32_t n, const CubieTimeable *recs, uint32_t count, const CubieTimeable *best5,
                      uint32_t best5_count, CubieNextSolve *out);

/// 지금 구간 안의 자리(사이트 tierBand, 기록 창 가로 막대)
typedef struct CubieTierBand {
  uint32_t tier;        // 지금 구간: 0 아이언 … 9 챌린저
  int32_t division;     // 0 IV … 3 I, 없으면 -1
  double low_ms;        // 왼쪽 끝(지금 구간 상한, ms). 상한 없는 맨 아래 구간이면 -1
  int32_t up_tier;      // 바로 위 구간 티어, 꼭대기면 -1
  int32_t up_division;  // 바로 위 구간 구간, 없으면 -1
  double high_ms;       // 오른쪽 끝(바로 위 구간 상한, ms). 꼭대기면 0
  double ratio;         // 0 왼쪽 ~ 1 오른쪽
  int32_t down_tier;    // 바로 아래 구간 티어(막대 왼쪽 칸), 맨 아래면 -1
  int32_t down_division; // 바로 아래 구간의 구간, 없으면 -1
} CubieTierBand;

bool cubie_tier_band(uint32_t n, double ms, CubieTierBand *out);
/// 티어 이력 글: 판마다 「p\t번호\t시각\t최고 5판 평균(없으면 -)」, 바뀐 순간마다 「c\t번호\t시각\t전 티어\t전 구간\t새 티어\t새 구간\t평균」
/// (구간 없으면 -1, 첫 티어면 전 티어 -1). nos·ats는 recs와 같은 칸 수. 글 바이트 수
uint32_t cubie_tier_history(uint32_t n, const CubieTimeable *recs, const uint32_t *nos, const double *ats, uint32_t count,
                            uint8_t *out, uint32_t len);

/// 기록 창 요약(사이트 summarize, 코어 summary.rs). 값이 없으면 NaN, DNF면 무한대
typedef struct CubieSummary {
  uint32_t count;
  double best;  // 가장 빠른 시간(벌점 포함)
  double mean;  // 맞춘 판 모두의 평균
  double ao5;   // 최근 5판 평균(모자라면 NaN, DNF면 무한대)
  double ao12;  // 최근 12판 평균
} CubieSummary;

void cubie_mini_summary(const CubieTimeable *recs, uint32_t count, CubieSummary *out);
/// 티어표 글: 첫 줄 「WCA 경기자 수\t자료 날짜\tWCA 문구\tWCA 주소」, 그 뒤 티어 열 줄(아이언부터)
/// 「구간 상한(초, 쉼표, 끝없음 inf)\t진입 시간 이하 경기자 수\t상위 %」(대회 밖은 뒤 두 칸이 빈다). 글 바이트 수
uint32_t cubie_tier_table(uint32_t n, uint8_t *out, uint32_t len);
/// 기본 배치("twoHand"·"notation")의 키 전부(사이트 차례): 줄마다 「code\t조합(Shift 1·Alt 2·Ctrl 4)\t동작」. 글 바이트 수
uint32_t cubie_preset_bindings(const char *preset, uint8_t *out, uint32_t len);

#ifdef __cplusplus
}
#endif

#endif
