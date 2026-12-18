/**
 * 게임 등록부. 첫 화면(게임 목록)이 이 순서대로 보여 준다(docs/18 5절, docs/19).
 * 새 게임은 여기에 한 줄 더하고 `app/<id>/page.tsx`를 둔다.
 */
export type GameEntry = {
  id:
    | "mighty"
    | "hearts"
    | "omok"
    | "janggi"
    | "chess"
    | "baduk"
    | "nyrongppong"
    | "gostop"
    | "minhwatu"
    | "baseball"
    | "stardraw"
    | "yut"
    | "galaxy"
    | "onecard"
    | "cube";
  name: string;
  englishName: string;
  /** 목록에 보일 한 줄 설명 */
  tagline: string;
  players: string;
  path: string;
};

export const GAMES: readonly GameEntry[] = [
  {
    id: "omok",
    name: "오목",
    englishName: "Gomoku",
    tagline: "가로·세로·대각선으로 돌 다섯 개를 먼저 잇는 사람이 이겨요.",
    players: "2명",
    path: "/omok",
  },
  {
    id: "janggi",
    name: "장기",
    englishName: "Janggi",
    tagline:
      "기물 열여섯 개로 상대 궁을 피할 곳 없이 몰아요. 한국 장기 규칙 그대로예요.",
    players: "2명",
    path: "/janggi",
  },
  {
    id: "baduk",
    name: "바둑",
    englishName: "Baduk",
    tagline: "돌을 번갈아 놓아 더 넓게 차지해요. 9·13·19줄 판이 있어요.",
    players: "2명",
    path: "/baduk",
  },
  {
    id: "chess",
    name: "체스",
    englishName: "Chess",
    tagline: "상대 킹을 피할 곳 없이 몰면 이겨요. 국제 규칙 그대로예요.",
    players: "2명",
    path: "/chess",
  },
  {
    id: "mighty",
    name: "마이티",
    englishName: "Mighty",
    tagline:
      "점수 카드를 몇 장 딸지 가장 높게 건 사람이 숨은 짝과 함께 나머지와 겨루는 대학가 카드게임이에요.",
    players: "2~7명",
    path: "/mighty",
  },
  {
    id: "hearts",
    name: "하트",
    englishName: "Hearts",
    tagline:
      "하트 카드와 ♠Q를 가져오지 않게 피하는 카드게임이에요. 윈도우 하트 규칙 그대로예요.",
    players: "4명",
    path: "/hearts",
  },
  {
    id: "gostop",
    name: "고스톱",
    englishName: "Go-Stop",
    tagline:
      "같은 달끼리 짝 맞춰 카드를 모으고, 점수가 나면 고? 스톱? 둘이나 셋이서 해요.",
    players: "2~3명",
    path: "/gostop",
  },
  {
    id: "minhwatu",
    name: "민화투",
    englishName: "Minhwatu",
    tagline: "같은 달끼리 짝을 맞춰 가져와 카드 점수로 겨루는 화투예요.",
    players: "2~4명",
    path: "/minhwatu",
  },
  {
    id: "nyrongppong",
    name: "나이롱뽕",
    englishName: "Nairong-ppong",
    tagline:
      "남이 버린 카드와 같은 달 두 장이 있으면 뽕! 손에 남은 카드의 벌점을 가장 작게 줄이는 화투예요.",
    players: "2~5명",
    path: "/nyrongppong",
  },
  {
    id: "onecard",
    name: "원카드",
    englishName: "One Card",
    tagline:
      "무늬나 숫자를 맞춰 먼저 다 내요. 한 장 남으면 버린 더미를 탁, 원카드!",
    players: "2~5명",
    path: "/onecard",
  },
  {
    id: "baseball",
    name: "숫자야구",
    englishName: "Number Baseball",
    tagline:
      "상대가 숨긴 수를 물어 가며 좁혀 먼저 맞혀요. 숨긴 수는 각자 기기에만 있어요.",
    players: "1~2명",
    path: "/baseball",
  },
  {
    id: "stardraw",
    name: "하늘의 별 따기",
    englishName: "Stardraw",
    tagline:
      "카노푸스 우주국이 다음에 빛날 별을 가장 잘 예측하는 우주인을 찾아요.",
    players: "누구나",
    path: "/stardraw",
  },
  {
    id: "yut",
    name: "윷놀이",
    englishName: "Yut",
    tagline:
      "윷가락을 던져 내 말을 먼저 판 한 바퀴 돌려요. 던진 결과는 모두의 기기가 함께 정해요.",
    players: "2~4명",
    path: "/yut",
  },
  {
    id: "galaxy",
    name: "은하 한 바퀴",
    englishName: "Galaxy Loop",
    tagline:
      "주사위를 굴려 계절 하늘을 돌며 별을 사요. 남이 내 별에 멈추면 이용료를 받고, 같은 별자리를 모을수록 더 받아요.",
    players: "2~4명",
    path: "/galaxy",
  },
  {
    id: "cube",
    name: "큐브 맞추기",
    englishName: "Cube",
    tagline:
      "키보드나 휴대폰으로 돌리는 3D 큐브예요. 처음 맞추는 법부터 실물 타이머·공식 훈련, 같은 섞기로 대결까지 해요.",
    players: "1~8명",
    path: "/cube",
  },
];

/**
 * 따로 빌드해 이 사이트 주소 아래에 올린 게임. Next 화면이 아니라 nginx가 내는 정적 앱이라(Dockerfile·`add-bungeo.mjs`)
 * 첫 화면 카드만 두고, 기록·사이트맵·콘솔 인사 같은 이 사이트 게임 기능은 없다. 카드는 위 목록 뒤에 같은 꼴로 보인다.
 * 주소 끝 빗금은 지우지 않는다(자산을 상대 주소로 불러 `/bungeo/`에서만 돈다, nginx.conf).
 */
export type LinkedGameEntry = Omit<GameEntry, "id"> & {
  id: "bungeo";
  /** 카드 그림(`public/` 아래 주소) */
  icon: string;
};

export const LINKED_GAMES: readonly LinkedGameEntry[] = [
  {
    id: "bungeo",
    name: "무량 붕어빵",
    englishName: "Infinite Bungeoppang",
    tagline:
      "붕어빵을 눌러 굽고, 직원과 기계를 들여 저절로 굽는 가게로 키워요.",
    players: "1명",
    path: "/bungeo/",
    icon: "/icons/bungeo-toktok.png",
  },
];
