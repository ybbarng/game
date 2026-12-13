// 큐브 중급 과정(2×2 3×3에서, CFOP, 루, ZZ, 페트루스, 4×4, 야우, 5×5, 블라인드)이 용어의 뜻을 먼저 알리고 쓰는지
// 본다(tutorial/term-order.ts). 먼저 배우는 과정(REQUIRES)에서 알린 말은 그냥 써도 되므로, 그 과정들을 앞에 이어
// 읽는다. 3×3·2×2 처음 맞추기는 glossary-333 쪽이 따로 본다. 실제로 보이는 공식 줄([공식])은 시연이라 빼고 글만 읽는다.
import { describe, expect, it } from "vitest";

import { sourceTexts } from "@/lib/source-texts";
import {
  earlySummaryUses,
  earlyUses,
  type OrderedTerm,
  type TextPlace,
} from "@/tutorial/term-order";

import { PATTERN_LINKS, PATTERNS } from "../patterns/data";
import { CUBIE_STAGES } from "../practice/size-stages";
import { stageSize } from "../practice/types";
import { ALG_SETS } from "./alg-sets";
import { findLesson } from "./courses";
import {
  D_TURN_TERM,
  GLOSSARY_333,
  loosePieceWords,
  movedPieceWords,
  SIDE_LAYER_TERM,
} from "./glossary-333";
import { COURSES, courseById } from "./index";
import { coursePlaces, courseSummaries } from "./term-places";
import { type Course, GOALS, type Lesson } from "./types";

/**
 * 먼저 배우는 과정부터 차례로(겹치면 한 번만). 바로 앞에 이어 읽는 과정(`continues`, 큐브의 기초 → 3×3 초보자)도
 * 먼저 배우는 과정으로 본다
 */
function chain(course: Course, seen = new Set<string>()): Course[] {
  const lead = COURSES.filter((c) => c.continues === course.id).map(
    (c) => c.id,
  );
  const before = [...(course.requires ?? []), ...lead].flatMap((id) => {
    const c = courseById(id);
    return c && !seen.has(id) ? chain(c, seen) : [];
  });
  if (seen.has(course.id)) return before;
  seen.add(course.id);
  return [...before, course];
}

/** 대상 과정의 단원 번호가 0부터, 앞 과정은 음수 단원으로 둔다(요약 검사가 앞 과정을 이미 배운 것으로 보게) */
function placesOf(course: Course): TextPlace[] {
  return chain(course).flatMap((c) =>
    coursePlaces(c, c.id === course.id ? undefined : -1),
  );
}

const NOTATION: OrderedTerm[] = [
  {
    term: "소문자 표기(f·r·d·l)",
    use: /(^|[^A-Za-z])[frludb]['2]?(?=[ ,.)」·]|$)/m,
    define: /소문자\(f·r·l·u·d·b\)|l2는 왼쪽 두 층/,
  },
  {
    term: "M",
    use: /(^|[^A-Za-z])M['2]?(?![A-Za-z])/m,
    define: /M은 L과 R 사이|돌리는 M\(L과/,
  },
  {
    term: "넓게 돌리기(Rw·Uw)",
    use: /[RLUDFB]w/,
    define: /Rw라고도 적어요|w를 붙인 [RLUDFB]w/,
  },
  {
    term: "안쪽 층(2R)",
    use: /(^|[^0-9A-Za-z×])[23][RLUDFB]/m,
    define: /숫자를 앞에 붙인 2R/,
  },
];

const CFOP_TERMS: OrderedTerm[] = [
  {
    term: "2단계 OLL·PLL",
    use: /2단계 (OLL|PLL)/,
    define:
      /\*\*2단계 OLL\*\*|2단계 OLL\(위 층 조각의 방향|2단계 PLL은 두 걸음으로/,
  },
  {
    term: "헤드라이트",
    use: /헤드라이트/,
    define: /헤드라이트라고 해요|「헤드라이트」라고/,
  },
  { term: "퍼뮤", use: /퍼뮤/, define: /「퍼뮤」는/ },
  // 중급 과정은 전문 이름을 쓰되 처음 나올 때 뜻을 먼저 알린다(2026-11-10, docs/standing-rules.md 1절)
  { term: "F2L", use: /F2L/, define: /F2L\(First Two Layers/ },
  {
    term: "OLL",
    use: /OLL/,
    define: /OLL\(Orientation of the Last Layer|OLL은 윗면을 노랗게/,
  },
  {
    term: "PLL",
    use: /PLL/,
    define: /PLL\(Permutation of the Last Layer|PLL은 마지막 층 조각의 자리/,
  },
  { term: "수네·안티수네", use: /수네/, define: /「수네」/ },
];

/** F2L 짝 강과 갈래 강 넷이 지어 쓰는 이름(docs/47 16-87) */
const F2L_PAIR_TERMS: OrderedTerm[] = [
  { term: "붙은 짝", use: /붙은 짝/, define: /「붙은 짝」은/ },
  { term: "가짜 짝", use: /가짜 짝/, define: /「가짜 짝」이에요/ },
  {
    term: "붙은 짝 넣기",
    use: /붙은 짝 (오른쪽|앞)에서 넣기|붙은 짝 넣기/,
    define: /「붙은 짝 오른쪽에서 넣기」라고/,
  },
  {
    term: "붙이며 넣기",
    use: /붙이며 넣기/,
    define: /「오른쪽에서 붙이며 넣기」라고/,
  },
  { term: "기본 넣기", use: /기본 넣기/, define: /「기본 넣기」라고/ },
  {
    term: "자리 올렸다 내리기",
    use: /자리 올렸다 내리기/,
    define: /「자리 올렸다 내리기」라고/,
  },
  { term: "숨기기", use: /숨기|숨겨|숨긴/, define: /「숨기기」라고/ },
];

/**
 * 「2단계 노란 면 걸음」·「2단계 수네 공식」처럼 「2단계 OLL·PLL」 강의를 줄여 부르는 꼴(docs/47 16-83). 이 사이트의
 * 「단계」는 맞추는 차례라 「둘째 단계」로도 읽힌다. CFOP는 강 머리가 그 강의를 바로 가리켜 줄여 써도 되고, 머리가 다른
 * 강의를 가리키는 강의(ZZ·루·페트루스·야우·블라인드)는 강(과 머리가 가리키는 강) 안에서 강의 이름을 먼저 대고 줄인다.
 * 강의 사슬을 읽으면 CFOP 강이 이미 이 이름을 대 사슬로는 못 잡아, 「깊은 주소로 바로 온 강」이 강 안만 따로 본다.
 * 단계 번호(「2단계(첫 층 코너)」)는 뺀다
 */
const TWO_LOOK_SHORT: OrderedTerm = {
  term: "2단계(2단계 OLL·PLL 강의를 줄인 말)",
  use: /2단계(?! ?(OLL|PLL))(?!\()/,
  define: /2단계 OLL·PLL (강의|해법)/,
};

/** COLL·ZBLL·1LLL이 옆면 윗줄 양 끝 스티커를 부르는 이름(「앞면 왼쪽 끝」, docs/47 16-83) */
const END_STICKER_TERM: OrderedTerm = {
  term: "끝 스티커 이름(앞면 왼쪽 끝)",
  use: /(앞면|뒷면|오른쪽 면|왼쪽 면) (왼쪽|오른쪽|앞쪽|뒤쪽) 끝/,
  define: /「앞면 왼쪽 끝」처럼 면 이름과|여덟을 이렇게 불러요/,
};

/** 루·ZZ·페트루스의 덩어리 「블록」(조각 하나 「블럭」과 다른 말)과 단계 이름 */
const BLOCK_TERMS: OrderedTerm[] = [
  { term: "블록", use: /블록/, define: /덩어리를 「블록」이라고 해요/ },
  {
    term: "CMLL",
    use: /CMLL/,
    define: /맞추는 단계\(CMLL\)|이 단계를 CMLL이라고/,
  },
  {
    term: "LSE",
    use: /LSE/,
    define: /맞추는 단계\(LSE\)|LSE\(Last Six Edges/,
  },
  { term: "엣지 방향(EO)", use: /EO(?!라인)/, define: /방향\(EO\)/ },
  {
    term: "좋은 엣지",
    use: /좋은 엣지|나쁜 엣지/,
    define: /「좋은 엣지」|보면 좋은 엣지/,
  },
  {
    term: "EO라인",
    use: /EO라인/,
    define: /EO라인\(엣지 방향 맞추기|EO라인은 엣지|단계를 EO라인이라고/,
  },
];

/** ZZ(ZBLL)의 ZBLL 강(docs/47 16-68): 새 낱말은 HQ가 정했다(docs/59 0절) */
const ZBLL_TERMS: OrderedTerm[] = [
  {
    // CFOP 강의의 「1LLL 소개」(ZZ보다 먼저 읽는 CFOP 강의 끝)에서도 뜻을 먼저 알린다
    term: "ZBLL",
    use: /ZBLL/,
    define:
      /ZBLL\(마지막 층을 공식 하나로\)|ZBLL은 이 두 공식을 공식 하나로|ZBLL은 엣지 블럭이 다 위를 볼 때 마지막 층을 공식 하나로/,
  },
  { term: "엣지 꼴", use: /엣지 꼴/, define: /「엣지 꼴」로 붙여요/ },
  { term: "옆 스티커", use: /옆 스티커/, define: /「옆 스티커」라고/ },
  {
    // ZZ 엣지 방향 강에서 먼저 「견주는 기준이 되는 스티커」로 알리고, ZBLL 소개에서 그 강의 기준을 다시 정한다.
    // CFOP 「1LLL 소개」도 먼저 정한다
    term: "기준 스티커",
    use: /기준 스티커/,
    define:
      /기준 스티커로 봐요|기준 스티커는 앞면·오른쪽 면 윗줄 끝|먼저 「기준 스티커」를 정해요|「기준 스티커」는 위 층 코너 블럭의/,
  },
];

/** CFOP(1LLL)의 1LLL 강(docs/47 16-73): 새 낱말은 HQ가 정했다(docs/59 0절·5절) */
const LL1_TERMS: OrderedTerm[] = [
  {
    term: "1LLL",
    use: /1LLL/,
    define: /1LLL(\([^)]*\))?은 마지막 층을 공식 한 번으로/,
  },
  {
    term: "미리 읽기",
    use: /미리 읽/,
    define: /미리 읽기는 OLL 공식을 치기 전에/,
  },
  { term: "코너 꼴", use: /코너 꼴/, define: /코너 꼴은 위 층 코너 블럭 넷이/ },
  {
    term: "맞은편 색",
    use: /맞은편 색/,
    define: /맞은편 색은 맞춘 큐브에서/,
  },
];

/** 큰 큐브 */
const BIG_TERMS: OrderedTerm[] = [
  { term: "날개", use: /날개/, define: /「날개」/ },
  { term: "축소법", use: /축소법/, define: /「축소법」/ },
  { term: "패리티", use: /패리티/, define: /「패리티」/ },
  // 패리티 이름(사용자 2026-11-26, docs/47 1-1): OLL 패리티는 토끼이빨, PLL 패리티는 바보토끼이빨
  { term: "토끼이빨", use: /(?<!바보)토끼이빨/, define: /「토끼이빨」/ },
  { term: "바보토끼이빨", use: /바보토끼이빨/, define: /「바보토끼이빨」/ },
];

/** 6×6·7×7로 넓히기(docs/47 16-29) */
const BIG67_TERMS: OrderedTerm[] = [
  { term: "세로 열", use: /세로 열/, define: /「세로 열」/ },
  { term: "막대", use: /막대/, define: /「막대」/ },
  { term: "막대 넣기", use: /막대 넣기/, define: /「막대 넣기」/ },
  // 「겹치다」와 큐브의 기초 「한 겹으로 함께 돌아요」(층)는 다른 말
  { term: "겹", use: /(?<!한 )겹(?![치쳐친칠])/, define: /「바깥 겹」/ },
  {
    term: "4R(한가운데 층)",
    use: /(^|[^0-9A-Za-z×-])4[RLUDFB]/m,
    define: /4R은 바깥에서 넷째 층|위에서 넷째 층, 곧 한가운데 가로 층\(4U\)/,
  },
  {
    term: "여러 안쪽 층(2-3Rw)",
    use: /\d-\d[RLUDFB]w/,
    define: /2-3Rw는 오른쪽에서 둘째·셋째 층/,
  },
  { term: "바깥 세 층(3Rw)", use: /(?<!-)3Rw/, define: /바깥 세 층 3Rw/ },
  { term: "위 세 층(3Uw)", use: /(?<!-)3Uw/, define: /3Uw\(위 세 층\)/ },
];

/** 블라인드 */
const BLD_TERMS: OrderedTerm[] = [
  { term: "버퍼", use: /버퍼/, define: /「버퍼」/ },
  { term: "고리 깨기", use: /고리 깨기/, define: /「고리 깨기」/ },
  { term: "준비 수", use: /준비 수/, define: /「준비 수」/ },
  { term: "패리티", use: /패리티/, define: /「패리티」/ },
];

/** 그림 큐브 「센터 방향 맞추기」(docs/55) */
const PICTURE_TERMS: OrderedTerm[] = [
  { term: "그림 큐브", use: /그림 큐브/, define: /「그림 큐브」/ },
  { term: "센터 방향", use: /센터 방향/, define: /「센터 방향」/ },
  {
    term: "시계 방향(면을 바깥에서 볼 때)",
    use: /시계/,
    define: /바깥에서 볼 때/,
  },
];

/** 2×2 처음 맞추기: 3×3을 몰라도 읽는 과정이라 층·구석 이름·거꾸로부터 스스로 알린다(2026-11-10) */
const TERMS_222: OrderedTerm[] = [
  { term: "층", use: /층/, define: /「층」/ },
  SIDE_LAYER_TERM,
  D_TURN_TERM,
  {
    term: "위 층·아래 층",
    use: /위 층|아래 층/,
    define: /「위 층」, 아래 것을 「아래 층」/,
  },
  {
    term: "구석 이름(앞-오른쪽 위)",
    use: /(앞|뒤|오른쪽)-(오른쪽|왼쪽|뒤) (위|아래)/,
    define: /「앞-오른쪽 위」/,
  },
  { term: "거꾸로 치기", use: /거꾸로/, define: /「거꾸로 친다」/ },
  {
    term: "기준 코너",
    use: /기준 코너/,
    define: /「기준 코너」|기준 코너 하나를 정하면/,
  },
  { term: "첫 층", use: /첫 층/, define: /「첫 층」/ },
  { term: "코너 돌리기", use: /코너 돌리기/, define: /「코너 돌리기」/ },
  { term: "윗면 공식", use: /윗면 공식/, define: /「윗면 공식」/ },
  { term: "바른 짝", use: /바른 짝/, define: /「바른 짝」/ },
  {
    term: "위 층 코너 바꾸기",
    use: /위 층 코너 바꾸기/,
    define: /「위 층 코너 바꾸기」/,
  },
  { term: "OLL", use: /OLL/, define: /줄여 OLL이라고/ },
  { term: "PBL", use: /PBL/, define: /줄여 PBL이라고/ },
  { term: "퍼뮤(쓰지 않음)", use: /퍼뮤|수네|헤드라이트/, define: /$^/ },
];

/**
 * 큐브의 기초 2×2(「2×2의 조각」, 2×2부터 하는 사람의 첫 강): 2×2에 있는 코너 블럭부터 알리고, 없는 엣지·센터 블럭은
 * 이름을 먼저 소개하지 않는다. 가리기·거울 판은 풀고 쓴다(2026-12-05 2×2 처음 온 사람 점검)
 */
const TERMS_BASICS_222: OrderedTerm[] = [
  { term: "조각", use: /조각/, define: /「조각」은/ },
  { term: "코너 블럭", use: /코너 블럭/, define: /「코너 블럭」/ },
  { term: "엣지 블럭(2×2에 없음)", use: /엣지 블럭/, define: /$^/ },
  {
    term: "센터 블럭",
    use: /센터 블럭/,
    define: /면 한가운데에 움직이지 않는 센터 블럭/,
  },
  { term: "가리기(까만 큐브)", use: /가리기|까만|까맣/, define: /「가리기」/ },
  { term: "거울 판", use: /거울/, define: /거울 판은 큐브의/ },
];

const SCOPE: Record<string, OrderedTerm[]> = {
  "cube-basics-222": TERMS_BASICS_222,
  "222-beginner": [...NOTATION, ...TERMS_222],
  "222-from333": [
    ...NOTATION,
    { term: "기준 코너", use: /기준 코너/, define: /「기준 코너」/ },
    { term: "퍼뮤(쓰지 않음)", use: /퍼뮤|수네|헤드라이트/, define: /$^/ },
  ],
  // 코너 방향 먼저(docs/47 16-33): 앞 과정은 3×3 처음 맞추기라 CFOP 낱말은 쓰지 않는다
  "333-twist-first": [
    ...NOTATION,
    // 신광사 설명서의 낱말(docs/47 16-33)
    { term: "기본형", use: /기본형/, define: /「기본형」이라고/ },
    {
      term: "오른쪽·왼쪽 넣기",
      use: /오른쪽 넣기|왼쪽 넣기/,
      define: /공식 「오른쪽 넣기」를.*「왼쪽 넣기」를/,
    },
    {
      term: "「엣지 방향」 공식",
      use: /「엣지 방향」 공식/,
      define: /「엣지 방향」 공식 R' U' F' U F R/,
    },
    {
      term: "「엣지 위치」 공식",
      use: /「엣지 위치」 공식/,
      define: /「엣지 위치」 공식 R' U' R U' R' U2 R/,
    },
    {
      term: "「코너 방향」 공식",
      use: /「코너 방향」 공식/,
      define: /「코너 방향」 공식 R' F' L' F R F' L F/,
    },
    {
      term: "공식 A·B",
      use: /공식 [AB](?![A-Za-z])|[AB]를 (한 번|쳐)/,
      define: /헤드라이트가 왼쪽 면이면.*공식 A, 오른쪽 면이면.*공식 B/,
    },
    // 사용자가 쓰던 낱말이라 코너 위치에서 그림과 함께 먼저 풀고 쓴다(2026-11-27 사용자, docs/47 1-1)
    {
      term: "헤드라이트",
      use: /헤드라이트/,
      define: /「헤드라이트」라고 불러요/,
    },
    // 공식 쪽에서 「거울」을 쓰면 화면의 뒤쪽 보기 판(거울)과 헷갈린다
    // (화면의 「거울 판」을 가리키는 것은 괜찮다)
    { term: "거울(쓰지 않음)", use: /거울(?! 판)/, define: /$^/ },
    { term: "퍼뮤(쓰지 않음)", use: /퍼뮤|수네/, define: /$^/ },
  ],
  // 공식 하나로 맞추기(docs/56): 덩어리 이름 넷은 공식을 먼저 보인 뒤 이름을 붙인다(사용자가 이 해법에서 쓰기로 한 말, 3-3절)
  "333-one-alg": [
    ...NOTATION,
    {
      term: "트위스트",
      use: /(?<![역손] ?)트위스트/,
      define: /R U R' U'예요.*이 네 수를 「트위스트」라고/,
    },
    {
      term: "역트위스트",
      use: /(?<!왼손 )역트위스트/,
      define: /U R U' R'을 「역트위스트」라고/,
    },
    {
      term: "왼손 트위스트",
      use: /왼손 트위스트/,
      define: /L' U' L U, .*「왼손 트위스트」라고/,
    },
    {
      term: "왼손 역트위스트",
      use: /왼손 역트위스트/,
      define: /U' L' U L, 「왼손 역트위스트」라고/,
    },
    {
      term: "엣지 위치·코너 위치 공식",
      use: /「(엣지|코너) 위치」 공식/,
      define:
        /「(엣지|코너) 위치」 공식을 쳐요\. 공식은 열여섯 수지만|「코너 위치」 공식을 쳐요\. 열여섯 수지만/,
    },
    { term: "거울(쓰지 않음)", use: /거울(?! 판)/, define: /$^/ },
    { term: "퍼뮤(쓰지 않음)", use: /퍼뮤|수네|헤드라이트/, define: /$^/ },
  ],
  // 코너 먼저(docs/47 16-59): 가운데 층 돌리기 M·E와 「빈자리」를 먼저 알리고 쓴다. 전문 이름(키홀)은 쓰지 않는다
  "333-corners-first": [
    ...NOTATION,
    {
      term: "E",
      use: /(^|[^A-Za-z])E['2]?(?![A-Za-z])/m,
      define: /E는 U와 D 사이 가운데 층/,
    },
    {
      term: "빈자리",
      use: /빈자리/,
      define: /않은 자리를 「빈자리」라고 부를게요/,
    },
    { term: "키홀(쓰지 않음)", use: /키홀/, define: /$^/ },
  ],
  "333-cross-f2l": [...NOTATION, ...CFOP_TERMS, ...F2L_PAIR_TERMS],
  "333-2look": [...NOTATION, ...CFOP_TERMS],
  cfop: [
    ...NOTATION,
    ...CFOP_TERMS,
    ...LL1_TERMS,
    ...ZBLL_TERMS.filter((t) => t.term !== "엣지 꼴"),
    END_STICKER_TERM,
  ],
  roux: [...NOTATION, ...CFOP_TERMS, ...BLOCK_TERMS],
  zz: [
    ...NOTATION,
    ...CFOP_TERMS,
    ...BLOCK_TERMS,
    ...ZBLL_TERMS,
    END_STICKER_TERM,
  ],
  petrus: [...NOTATION, ...CFOP_TERMS, ...BLOCK_TERMS],
  "444-reduction": [...NOTATION, ...BIG_TERMS],
  "444-yau": [
    ...NOTATION,
    ...CFOP_TERMS,
    ...BIG_TERMS,
    // 줄 안의 날개 자리와 한 면의 센터 블럭 둘씩(docs/47 1-1, 16-20)
    {
      term: "위 자리·아래 자리",
      use: /(위|아래) 자리/,
      define: /「위 자리」/,
    },
    {
      term: "위 두 칸·아래 두 칸",
      use: /(위|아래) 두 칸/,
      define: /「위 두 칸」/,
    },
  ],
  "555-reduction": [...NOTATION, ...BIG_TERMS],
  "big-666-777": [...NOTATION, ...BIG_TERMS, ...BIG67_TERMS],
  "bld-op": [...NOTATION, ...CFOP_TERMS, ...BLD_TERMS],
  "333-picture": [...NOTATION, ...PICTURE_TERMS],
};

// 조각 이름: 홀로 부르거나 색을 모두 대어 부르면 블럭을 붙인다(docs/standing-rules.md 2절). 2×2 둘은 glossary-333 쪽
describe("큐브 중급 과정 조각 이름(블럭)", () => {
  for (const course of COURSES) {
    if (!SCOPE[course.id] || course.size === 2) continue;
    it(`${course.title}: 홀로 쓴 엣지·코너·센터가 없다`, () => {
      const loose = [
        ...courseSummaries(course),
        ...coursePlaces(course),
      ].flatMap(({ where, text }) =>
        [
          ...loosePieceWords(text, { bigCube: course.size > 3 }),
          ...movedPieceWords(text, { bigCube: course.size > 3 }),
        ].map((w) => `${where}: …${w}…`),
      );
      expect(loose).toEqual([]);
    });
  }
});

// 큰 큐브 낱말 하나에 뜻 하나(docs/47 1-1, 16-20): 「줄」은 두 옆면 사이 세로 엣지 자리, 「칸」은 한 면의 센터 블럭 자리.
// 날개가 붙은 덩이는 「엣지」(「한 줄로 붙어요」 아님), 줄 안의 날개 자리는 「위 자리·아래 자리」(「위 칸」 아님),
// 한 면의 센터 블럭 둘씩은 「위 두 칸·아래 두 칸」(「윗줄·아랫줄」 아님)
describe("큰 큐브 줄·칸 낱말", () => {
  const OLD =
    /윗줄|아랫줄|(?<!오른쪽|왼쪽) (위|아래) 칸|한 줄로|한 줄이|한 줄에|한 줄의|한 줄\)|묶은 줄|안쪽 줄|면의 줄|엣지 [한두세열] 줄|묶인 줄/;
  for (const course of COURSES) {
    if (course.size < 4) continue;
    it(`${course.title}: 옛 꼴(윗줄·위 칸·한 줄로 등)을 쓰지 않는다`, () => {
      const found = bigCourseTexts(course).flatMap(({ where, text }) => {
        const m = text.match(OLD);
        return m
          ? [`${where}: …${text.slice(m.index ?? 0, (m.index ?? 0) + 12)}…`]
          : [];
      });
      expect(found).toEqual([]);
    });
  }
});

// 큰 큐브에서 「엣지 블럭」은 조각 하나(날개, 5×5 가운데 엣지 블럭)다. 날개가 붙은 덩이는 「엣지」라서(docs/47 1-1)
// 「흰-파랑 엣지 블럭의 제자리」처럼 덩이를 「엣지 블럭」으로 부르지 않는다. 조각을 세거나(「엣지 블럭 둘」·「셋」),
// 「가운데 엣지 블럭」, 3×3과 견주는 「3×3의 엣지 블럭」, 뜻을 알리는 「엣지 블럭(날개)」만 쓴다(docs/47 16-23)
describe("큰 큐브 엣지 낱말", () => {
  const PIECE_OK =
    /(가운데 |3×3의 )엣지 블럭|엣지 블럭( ?(둘|셋|넷|다섯|두 개|세 개|하나)|\(날개\))/g;
  for (const course of COURSES) {
    if (course.size < 4) continue;
    it(`${course.title}: 날개가 붙은 덩이를 「엣지 블럭」으로 부르지 않는다`, () => {
      const found = bigCourseTexts(course).flatMap(({ where, text }) => {
        const rest = text.replace(PIECE_OK, "");
        const at = rest.indexOf("엣지 블럭");
        return at < 0
          ? []
          : [`${where}: …${rest.slice(Math.max(0, at - 8), at + 12)}…`];
      });
      expect(found).toEqual([]);
    });
  }
});

// 「칸」은 한 면의 센터 블럭 자리에만 쓴다(docs/47 1-1 낱말표, 2026-11-26 사용자 확인). 스티커 하나는 「스티커」,
// F2L 자리는 「자리」(「앞-오른쪽 칸」 아님), 블라인드 글자가 붙는 곳은 「스티커 자리」, 면을 90° 돌리는 것은 「한 번」,
// 조각이 옆 자리로 옮기는 것은 「한 자리씩」(docs/47 16-49). 3×3은 면마다 센터 블럭이 하나, 2×2는 없어 센터 블럭 자리를
// 가를 일이 없으니 「칸」이 아예 나오지 않는다. 큰 큐브는 센터 블럭 자리(「위-앞 칸」·「위 두 칸」·「십자 칸」)로 쓰고,
// 그 밖의 뜻으로 쓰인 꼴(색 이름 + 칸, F2L 자리 이름 + 칸, 한 칸 돌리기)을 막는다.
describe("「칸」은 한 면의 센터 블럭 자리에만", () => {
  const NOT_CENTER_PLACE =
    /(흰|노란|노랑|초록|파랑|빨강|주황|색|아홉) 칸|(앞|뒤)-(왼쪽|오른쪽) 칸|한두? 칸(씩)? (더 )?(돌|밀)/;
  /** 크기 n의 글에서 다른 뜻으로 쓴 「칸」 */
  const misused = (n: number, where: string, text: string): string[] => {
    const m = n < 4 ? /칸/.exec(text) : NOT_CENTER_PLACE.exec(text);
    if (!m) return [];
    return [
      `${where}: …${text.slice(Math.max(0, m.index - 12), m.index + 8)}…`,
    ];
  };
  // 공식 모음(공식 화면·강의 공식 표)과 공식 연습 단계(사이트·Cubie)의 이름·묶음·설명도 같은 낱말을 쓴다
  it("공식 모음·공식 연습의 이름·묶음·설명", () => {
    const found = [
      ...ALG_SETS.flatMap((s) =>
        s.cases.flatMap((c) =>
          [c.name, c.group ?? "", c.note ?? ""].flatMap((t) =>
            misused(s.size, c.id, t),
          ),
        ),
      ),
      ...CUBIE_STAGES.flatMap((st) =>
        [st.title, ...st.cases.flatMap((c) => [c.name, c.group ?? ""])].flatMap(
          (t) => misused(stageSize(st), st.id, t),
        ),
      ),
    ];
    expect(found).toEqual([]);
  });
  for (const course of COURSES) {
    it(`${course.title}: 「칸」을 다른 뜻으로 쓰지 않는다`, () => {
      const found = bigCourseTexts(course).flatMap(({ where, text }) =>
        misused(course.size, where, text),
      );
      expect(found).toEqual([]);
    });
  }
  // 강 밖 큐브 화면(큐브 사이트 쓰는 법·조각 들기·큐브의 수학·블라인드 표·모양 만들기 설명)도 같은 낱말을
  // 쓴다(docs/47 16-49). 이 화면들에는 표 칸·쪽 칸처럼 화면 UI를 가리키는 「칸」이 있어 「칸」을 통째로 막지 않고,
  // 스티커·조각 자리 뜻으로 쓴 꼴을 막는다
  const OFF_LESSON_MISUSE =
    /칸을 (눌러|누르면)|칸 위를|그 칸은|(색|기준|옆) 칸|칸 셋|한 칸씩 (자리|옮)|모든 칸|(코너|엣지|센터) 칸|면 칸 ·|판의 칸/;
  const offLesson = (where: string, text: string): string[] => {
    const m = OFF_LESSON_MISUSE.exec(text) ?? NOT_CENTER_PLACE.exec(text);
    return m
      ? [`${where}: …${text.slice(Math.max(0, m.index - 12), m.index + 8)}…`]
      : [];
  };
  it("강 밖 큐브 화면 글(사이트 쓰는 법·조각 들기·큐브의 수학·블라인드 표)", () => {
    const found = Object.entries(OFF_LESSON_SOURCES).flatMap(([file, src]) =>
      sourceTexts(src).flatMap((t) => offLesson(`${file}:${t.line}`, t.text)),
    );
    expect(found).toEqual([]);
  });
  it("모양 만들기의 모양 설명과 이어 하기 결과(3×3은 「칸」이 아예 없다)", () => {
    const check = (n: number, where: string, text: string) => {
      const strict = misused(n, where, text);
      return strict.length > 0 ? strict : offLesson(where, text);
    };
    const found = [
      ...PATTERNS.flatMap((p) => check(p.size, p.id, p.look)),
      ...PATTERN_LINKS.flatMap((l) =>
        check(
          PATTERNS.find((p) => p.id === l.from)?.size ?? 3,
          `${l.from} → ${l.next}`,
          l.result,
        ),
      ),
    ];
    expect(found).toEqual([]);
  });
});

/** 강 밖 큐브 화면 소스(「칸」 시험이 화면 글만 뽑아 읽는다) */
const OFF_LESSON_SOURCES: Record<string, string> = import.meta.glob(
  [
    "../components/CubeIntroApp.tsx",
    "../components/PieceStage.tsx",
    "../components/StillCube.tsx",
    "../components/LearnLinks.tsx",
    "../components/math/*.tsx",
    "../math/*.ts",
    "!../**/*.test.{ts,tsx}",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** 과정의 글: 단원 요약·단계 글과 해 보기 화면의 「목표:」 글(GOALS). 큰 큐브 낱말 시험과 「칸」 시험이 쓴다 */
function bigCourseTexts(course: Course): { where: string; text: string }[] {
  const goals = course.lessons.flatMap((l) =>
    l.steps.flatMap((s, si) =>
      s.goal
        ? [{ where: `${l.title} ${si + 1}번 목표`, text: GOALS[s.goal] }]
        : [],
    ),
  );
  return [...courseSummaries(course), ...coursePlaces(course), ...goals];
}

// OLL 모양 이름(「T 모양」)과 PLL 공식 이름(「T퍼뮤」)은 같은 글자를 쓰니 늘 「모양」·「퍼뮤」를 붙여 구별한다
// (2026-11-10, docs/47 16-16). 수네·안티수네도 모양은 「수네 모양」, 공식은 「수네」.
describe("CFOP 모양 이름과 공식 이름", () => {
  const bare = /(^|[^A-Za-z0-9'])(H|T|Y|Z|Ua|Ub)(?![A-Za-z0-9'퍼]| 모양)/;
  for (const course of COURSES) {
    if (
      !["333-2look", "cfop", "roux", "zz", "petrus", "444-yau"].includes(
        course.id,
      )
    )
      continue;
    it(`${course.title}: H·T·U·Y·Z 이름에 「모양」이나 「퍼뮤」를 붙인다`, () => {
      const found = [
        ...courseSummaries(course),
        ...coursePlaces(course),
      ].flatMap(({ where, text }) => {
        const m = text.match(bare);
        return m
          ? [`${where}: …${text.slice(m.index ?? 0, (m.index ?? 0) + 12)}…`]
          : [];
      });
      expect(found).toEqual([]);
    });
  }
});

/**
 * 검색으로 강 주소에 바로 온 사람(2026-12-06 처음 온 사람 점검, docs/47 16-80~16-83): 강 머리 「먼저 배우면 좋아요」가
 * 가리키는 것만 마쳤다고 보고, 같은 강의의 앞 강을 건너뛰어 이 강 하나만 읽어도 용어 뜻을 안다. 머리가 가리키는 것은
 * 강의(`requires`, 큐브의 기초 `continues`)이고, 강이 먼저 볼 강(`Lesson.before`)을 정했으면 그 강이다(그 강도 제
 * 머리를 따라 읽는다). 강의마다 몇 개씩 고칠 때마다 다른 강의에서 같은 빈틈이 나와(#556~#558) 모든 강의를 본다.
 * 새 강의를 만들면 SCOPE(또는 DEEP_TERMS)에 용어를 두어 이 시험의 대상에 저절로 든다.
 */
const DEEP_TERMS: Record<string, OrderedTerm[]> = {
  ...SCOPE,
  // 3×3 처음 맞추기와 그 앞 큐브의 기초(3×3)는 glossary-333 용어를 쓴다
  "cube-basics": GLOSSARY_333,
  "333-beginner": GLOSSARY_333,
};

/**
 * 빼는 강의(까닭): 큐브의 기초 강의들은 해법 배우기의 맨 앞이라 「먼저 배우면 좋아요」가 없고, 강마다 앞 강에서 알린
 * 낱말(조각·면 이름·층)을 이어 쓰는 입문 차례다. 이 강의의 강에 바로 온 사람은 1강부터 읽는 것이 길이다.
 * 4×4·5×5 기초는 용어 목록이 따로 없다(낱말은 축소법 강의 쪽 BIG_TERMS로 본다)
 */
/** 강의 사슬 없이 강(과 머리가 가리키는 강) 안에서만 보는 용어 */
const DEEP_LOCAL_TERMS: Record<string, OrderedTerm[]> = {
  zz: [TWO_LOOK_SHORT],
  roux: [TWO_LOOK_SHORT],
  petrus: [TWO_LOOK_SHORT],
  "444-yau": [TWO_LOOK_SHORT],
  "bld-op": [TWO_LOOK_SHORT],
};

const DEEP_SKIP = new Set([
  "cube-basics",
  "cube-basics-222",
  "cube-basics-222-from333",
  "cube-basics-444",
  "cube-basics-555",
]);

/** 이 강 머리가 가리키는 강(먼저 볼 강, 그 강의 먼저 볼 강까지 앞에서부터) */
function pointedLessons(
  lesson: Lesson,
  seen = new Set<string>([lesson.id]),
): { course: Course; lesson: Lesson }[] {
  return (lesson.before ?? []).flatMap((id) => {
    const found = findLesson(id);
    if (!found || seen.has(id)) return [];
    seen.add(id);
    return [...pointedLessons(found.lesson, seen), found];
  });
}

describe("깊은 주소로 바로 온 강: 먼저 배울 것만 마치고 이 강만 읽어도 용어 뜻을 안다", () => {
  it("빼는 강의를 뺀 모든 강의가 용어 목록을 갖는다", () => {
    const missing = COURSES.filter(
      (c) => !DEEP_SKIP.has(c.id) && !DEEP_TERMS[c.id],
    ).map((c) => c.id);
    expect(missing).toEqual([]);
  });
  for (const course of COURSES) {
    if (DEEP_SKIP.has(course.id)) continue;
    const terms = DEEP_TERMS[course.id] ?? [];
    const local = DEEP_LOCAL_TERMS[course.id] ?? [];
    const before = chain(course)
      .filter((c) => c.id !== course.id)
      .flatMap((c) => coursePlaces(c, -1));
    it(course.title, () => {
      const bad = course.lessons.flatMap((l) => {
        const pointed = pointedLessons(l).flatMap(({ course: c, lesson }) =>
          coursePlaces({ ...c, lessons: [lesson] }, -1),
        );
        const own = [...pointed, ...coursePlaces({ ...course, lessons: [l] })];
        const late = (places: TextPlace[], list: OrderedTerm[]) =>
          earlyUses(
            places,
            list.filter((t) =>
              places.some((p) => p.group >= 0 && t.use.test(p.text)),
            ),
          ).map((e) => `${l.id}: ${e}`);
        return [...late([...before, ...own], terms), ...late(own, local)];
      });
      expect(bad).toEqual([]);
    });
  }
});

describe("큐브 중급 과정 용어", () => {
  for (const course of COURSES) {
    const terms = SCOPE[course.id];
    if (!terms) continue;
    const places = placesOf(course);
    it(`${course.title}: 용어 ${terms.length}개를 뜻을 알린 뒤에 쓴다`, () => {
      // 이 과정에 한 번도 안 나오는 말은 뜻을 알릴 필요도 없다
      const used = terms.filter((t) =>
        places.some((p) => p.group >= 0 && t.use.test(p.text)),
      );
      expect(earlyUses(places, used)).toEqual([]);
    });
    it(`${course.title}: 단원 목록은 그 단원까지 뜻을 알린 용어만 쓴다`, () => {
      expect(earlySummaryUses(courseSummaries(course), places, terms)).toEqual(
        [],
      );
    });
  }
});
