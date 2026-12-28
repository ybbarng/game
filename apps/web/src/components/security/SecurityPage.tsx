"use client";

import { type ReactNode, useEffect, useState } from "react";

import { cn } from "@/lib/cn";
import { analyticsOff, setAnalyticsOff } from "@/stats/analytics";

import { ToggleSwitch } from "../ToggleSwitch";
import {
  ChatRoutingDemo,
  CommitRevealDemo,
  HostSignatureDemo,
  KeyProofDemo,
  MentalPokerDemo,
  ReplayAuditDemo,
  ShuffleProofDemo,
  ViewFilterDemo,
} from "./demos";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-4 flex-col gap-3">
      <h2 className="font-bold text-lg">{title}</h2>
      {children}
    </section>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed opacity-90">{children}</p>;
}

/** 설계 문서는 GitHub 저장소의 그 파일로 잇는다 */
const REPO = "https://github.com/ybbarng/game";

function Doc({ path }: { path: string }) {
  return (
    <a
      href={`${REPO}/blob/main/${path}`}
      target="_blank"
      rel="noreferrer"
      className="text-sky-300 hover:underline"
    >
      <code>{path}</code>
    </a>
  );
}

type Status = "막음" | "잡아냄" | "못 막음";

/** 「한눈에」 표가 쓰는 말. 표보다 먼저 보인다 */
const GLOSSARY: [string, string][] = [
  ["엔진", "게임 규칙을 계산하는 프로그램입니다. 방장 기기에서 돕니다."],
  [
    "컴퓨터 자리",
    "사람 대신 컴퓨터가 두는 자리입니다. 컴퓨터도 방장 기기에서 돕니다.",
  ],
  [
    "판·게임",
    "판은 카드를 한 번 나눠 그 카드를 다 낼 때까지 치는 한 번입니다. 게임은 방장이 시작해서 끝낼 때까지 여러 판을 이어 하는 전체입니다. 한 판은 여러 턴으로 이뤄지고, 턴은 모두가 카드를 한 장씩 내는 한 바퀴입니다.",
  ],
  [
    "행동 기록·다시 돌리기",
    "행동 기록은 누가 무엇을 했는지(카드를 냈다, 공약을 걸었다)를 차례대로 적은 목록입니다. 같은 시작 상태에 이 목록을 처음부터 다시 넣어 엔진으로 계산해 보는 것을 다시 돌리기라고 합니다.",
  ],
  [
    "방 코드",
    "초대 링크 안에 든 그 방의 비밀번호입니다. 링크를 받은 사람만 압니다.",
  ],
  [
    "해시",
    "어떤 값을 넣으면 그 값만의 짧은 지문 같은 값이 나오는 계산입니다. 거꾸로 풀 수 없고, 같은 해시가 나오는 다른 값을 찾을 수도 없습니다. SHA-256이 그 하나입니다.",
  ],
  [
    "약속",
    "비밀 값을 공개하기 전에 그 해시만 먼저 내 두는 것입니다. 나중에 값을 바꾸면 해시가 맞지 않아 들킵니다.",
  ],
  [
    "멘탈 포커",
    "모두가 카드를 자기 열쇠로 겹쳐 잠그고 섞어, 방장도 남의 패를 모르게 나누는 방법입니다. 방마다 켜고 끌 수 있고 기본은 켜짐입니다.",
  ],
  [
    "시드",
    "무작위로 정할 것을 정하는 출발 숫자입니다. 같은 시드면 늘 같은 결과가 나옵니다. 멘탈 포커를 끈 방에서는 카드 섞는 순서까지 정하고, 멘탈 포커를 켠 방에서는 덱 순서를 모두가 함께 잠그고 섞어 정하므로 컴퓨터의 무작위 선택 같은 나머지만 정합니다.",
  ],
  [
    "섞기 증명",
    "섞은 사람이 카드를 바꾸거나 복제하지 않고 순서만 바꿨다는 것을, 섞은 순서는 보이지 않은 채 다른 사람이 확인하게 하는 계산입니다. 멘탈 포커 절에서 자세히 봅니다.",
  ],
  [
    "칸·칸 표",
    "덱에서 카드 한 장이 놓인 곳이 칸입니다(참가자가 앉은 자리와 다릅니다). 멘탈 포커를 켠 방에서 방장 엔진은 남의 카드 대신 「12번 칸 카드」 같은 칸 표를 듭니다.",
  ],
  [
    "서명·공개 열쇠·열쇠 지문",
    "방장은 혼자 간직하는 서명 열쇠로 글에 서명하고, 누구나 짝이 되는 공개 열쇠로 그 서명이 진짜인지 확인합니다. 열쇠 지문은 공개 열쇠의 해시입니다. ECDSA는 이 서명 방식의 이름입니다.",
  ],
  [
    "신호 서버",
    "기기끼리 처음 서로를 찾을 때 연결 정보를 전해 주는 서버입니다.",
  ],
  [
    "중간자",
    "두 사람 사이에 끼어들어 양쪽과 따로 연결하고, 서로에게 상대인 척하는 사람입니다.",
  ],
  [
    "WebRTC·DTLS·연결 인증서",
    "WebRTC는 브라우저끼리 서버 없이 바로 잇는 기술이고, DTLS는 그 연결을 암호화하는 방식입니다. 연결 인증서는 브라우저가 만들어 그 페이지의 연결에 쓰는 신분증 같은 값입니다.",
  ],
  [
    "순방향 비밀성",
    "연결이 끝나면 그 연결의 열쇠를 버려서, 나중에 다른 열쇠가 새더라도 지난 대화를 풀 수 없는 성질입니다.",
  ],
  [
    "재접속 토큰",
    "잠깐 끊겼다 돌아온 사람이 원래 자리를 되찾을 때 내는 비밀 값입니다.",
  ],
  [
    "무늬 따르기",
    "그 턴에 처음 낸 카드와 같은 무늬(♠♥♦♣)가 손에 있으면 그 무늬를 내야 하는 규칙입니다. 마이티와 하트 모두 있고, 무늬 안 따르기는 이 규칙을 어기는 것입니다.",
  ],
  [
    "마이티 낱말",
    "n마는 n명이 하는 마이티입니다(2~7마). 공약은 판을 시작할 때 이번 판에 점수 카드를 몇 장 따겠다고 거는 것이고, 가장 높이 건 사람이 주공이 됩니다. 주공은 이번 판 공격을 맡은 사람, 프렌드는 주공의 숨은 짝입니다. 6마 죽이기(7마도 같음)는 6명 판에서 주공이 카드 한 장을 불러 그 카드를 가진 사람을 이번 판에서 빼는 규칙입니다. 조커콜은 정해진 카드로 조커를 불러 조커를 가진 사람이 조커를 내게 하는 규칙, 딜미스는 받은 패가 너무 나쁠 때 패를 보여 주고 다시 나누는 규칙입니다.",
  ],
];

const THREATS: {
  attack: string;
  who: string;
  status: Status;
  how: string;
  link: string;
}[] = [
  {
    attack: "남의 패 엿보기",
    who: "참가자",
    status: "막음",
    how: "방장이 자리마다 그 자리에서 보이는 정보만 만들어 보냅니다.",
    link: "view",
  },
  {
    attack: "남의 패 엿보기",
    who: "방장",
    status: "막음",
    how: "멘탈 포커로 방장 엔진에도 칸 표만 있습니다. 컴퓨터 자리 패는 예외입니다.",
    link: "mental-poker",
  },
  {
    attack: "섞기 조작(원하는 패 받기)",
    who: "방장·참가자",
    status: "막음",
    how: "멘탈 포커로 모두가 차례로 잠그고 섞습니다. 한 사람만 정직해도 아무도 순서를 모릅니다.",
    link: "mental-poker",
  },
  {
    attack: "섞을 때 카드 바꿔치기·복제",
    who: "방장·참가자",
    status: "잡아냄",
    how: "섞기 증명이 틀리면 그 사람을 짚습니다. 6만 5천분의 1로 빠져나가도 마지막 턴에 같은 카드 두 장이 드러납니다.",
    link: "mental-poker",
  },
  {
    attack: "내 카드가 아닌 카드 내기",
    who: "참가자",
    status: "잡아냄",
    how: "낸 사람이 공개한 열쇠로 모두가 그 칸을 열어 보니 바로 드러납니다.",
    link: "mental-poker",
  },
  {
    attack: "무늬 안 따르기·조커콜 숨기기",
    who: "참가자",
    status: "잡아냄",
    how: "숨긴 카드가 드러나는 순간 그 자리를 찍고 판을 멈춥니다.",
    link: "mental-poker",
  },
  {
    attack: "죽이기에 「없다」 거짓말·숨은 프렌드 숨기기",
    who: "참가자",
    status: "잡아냄",
    how: "마지막 턴에 판 전체를 진짜 카드로 다시 계산합니다.",
    link: "mental-poker",
  },
  {
    attack: "카드 주인 떠보기",
    who: "방장",
    status: "잡아냄",
    how: "방장이 죽이기 같은 까닭 없이 「이 카드 누구 것이냐」고 물으면, 물음을 받은 기기가 방장이 보낸 다음 화면을 보고 바로 짚습니다.",
    link: "mental-poker",
  },
  {
    attack: "규칙 위반 눈감기·결과 조작",
    who: "방장",
    status: "잡아냄",
    how: "멘탈 포커를 켠 방은 판마다, 끈 방은 게임 끝에 참가자가 행동 기록을 다시 돌립니다.",
    link: "replay",
  },
  {
    attack: "게임 중 화면 조작",
    who: "방장",
    status: "잡아냄",
    how: "받은 화면 전부를 다시 돌린 화면과 맞춰 봅니다.",
    link: "replay",
  },
  {
    attack: "방장 사칭·중간자",
    who: "링크를 아는 사람·신호 서버",
    status: "막음",
    how: "초대 링크의 열쇠 지문과 ECDSA 서명으로 확인합니다. 서명에는 연결 인증서 지문까지 들어갑니다.",
    link: "identity",
  },
  {
    attack: "채팅에서 남인 척",
    who: "참가자",
    status: "막음",
    how: "방장이 메시지가 온 연결을 보고 이름을 붙입니다.",
    link: "chat",
  },
  {
    attack: "채팅 지어내기",
    who: "방장",
    status: "못 막음",
    how: "모든 말이 방장을 거칩니다.",
    link: "limits",
  },
  {
    attack: "시드에서 참가자 값 빼기",
    who: "방장",
    status: "잡아냄",
    how: "참가자가 자기 약속이 시작 알림·끝난 뒤 공개의 목록에 있는지 확인합니다.",
    link: "pentest",
  },
  {
    attack: "참가자 행동 바꿔치기",
    who: "방장",
    status: "잡아냄",
    how: "참가자가 자기가 보낸 행동과 기록 속 자기 행동을 맞춰 봅니다.",
    link: "pentest",
  },
  {
    attack: "컴퓨터 자리 조종",
    who: "방장",
    status: "잡아냄",
    how: "같은 컴퓨터·같은 무작위 값으로 컴퓨터 수를 다시 계산합니다.",
    link: "pentest",
  },
  {
    attack: "끝난 뒤 공개할 기록 숨기기",
    who: "방장",
    status: "잡아냄",
    how: "기록 없이 나가면 「검증하지 못했다」고 알립니다.",
    link: "pentest",
  },
  {
    attack: "재접속 토큰 가로채기",
    who: "링크를 아는 사람",
    status: "막음",
    how: "토큰 대신, 받을 사람의 연결 아이디를 섞어 그 사람만 쓸 수 있는 해시를 보냅니다.",
    link: "pentest",
  },
  {
    attack: "엿듣기",
    who: "신호 서버·네트워크",
    status: "막음",
    how: "연결 정보는 방 코드로 암호화하고, 게임 데이터는 WebRTC(DTLS, 순방향 비밀성)로 보냅니다.",
    link: "network",
  },
];

/** 모의 침투에서 실제로 통했던 공격과 고친 방법 */
const PENTEST: [string, string, string][] = [
  [
    "방장이 참가자 약속을 빼고 시드 고르기",
    "참가자는 목록에 자기 약속이 없으면 확인을 건너뛰었습니다.",
    "시작 알림과 끝난 뒤 공개의 약속 목록에 내 것이 그대로 있는지 확인합니다.",
  ],
  [
    "방장이 끝난 뒤 공개할 기록을 숨기고 나가기",
    "기록이 안 와도 아무 경고가 없었습니다.",
    '게임을 했는데 기록 없이 나가면 "검증하지 못했다"고 알립니다.',
  ],
  [
    "방장이 참가자 카드를 바꿔 넣기",
    "기록과 화면이 서로 맞으면 통과했습니다.",
    "내가 보낸 행동과 기록 속 내 행동을 맞춰 봅니다.",
  ],
  [
    "방장이 컴퓨터 자리를 조종",
    "컴퓨터 수는 규칙에만 맞으면 통과했습니다.",
    "알린 실력의 컴퓨터로 같은 무작위 값을 써서 다시 계산해 맞춰 봅니다.",
  ],
  [
    "새로고침한 사람의 토큰을 엿들어 자리 빼앗기",
    "입장 요청이 방 안 모두에게 토큰째로 갔습니다.",
    "토큰과 받는 사람 연결 아이디를 함께 넣은 SHA-256 해시만 보냅니다.",
  ],
  [
    "한 연결로 여러 자리 차지",
    "동시에 온 입장 요청을 따로 처리했습니다.",
    "입장을 하나씩 처리하고, 이미 앉은 연결이면 같은 자리를 줍니다.",
  ],
  [
    "참가자가 게임 강제 종료(그만두기)",
    "엔진이 차례와 상관없이 그만두기를 받았습니다.",
    "온라인 참가자에게는 그만두기를 막습니다.",
  ],
  [
    "모르는 행동으로 기록 부풀리기",
    "마이티 엔진에 모르는 행동을 거절하는 갈래가 없었습니다.",
    "엔진이 모르는 행동을 거절합니다.",
  ],
  [
    "약속과 다른 값으로 시작 막기",
    "값이 틀리면 시작이 오류로 멈췄습니다.",
    "받을 때 확인하고 틀리면 시드에서 뺍니다.",
  ],
  [
    "자리 없는 사람이 채팅·기록 엿듣기, 방 코드 맞히기",
    '"모두에게" 보내기가 방 안 모든 연결에 갔고, 방 코드가 6글자였습니다.',
    "앉은 참가자에게만 보내고, 방 코드를 16글자로 늘렸습니다.",
  ],
];

const RESOURCES: { title: string; url: string; note: string }[] = [
  {
    title: "Commitment scheme (Wikipedia)",
    url: "https://en.wikipedia.org/wiki/Commitment_scheme",
    note: "약속하고 공개하기의 바탕. 숨김(hiding)과 묶임(binding).",
  },
  {
    title: "Mental poker (Wikipedia)",
    url: "https://en.wikipedia.org/wiki/Mental_poker",
    note: "방장도 남의 패를 못 보게 하는 방법. Shamir·Rivest·Adleman의 교환 가능한 암호.",
  },
  {
    title: "Barnett & Smart, Mental Poker Revisited (2003)",
    url: "https://doi.org/10.1007/978-3-540-40974-8_29",
    note: "타원곡선 ElGamal 암호와 증명으로 하는 표준 멘탈 포커.",
  },
  {
    title: "Bultel & Lafourcade, Secure Trick-Taking Game Protocols (FC 2019)",
    url: "https://eprint.iacr.org/2019/375",
    note: "카드를 한 장씩 내 겨루는 게임(스페이드)에서 무늬 안 따르기를 그 자리에서 막는 영지식 증명.",
  },
  {
    title: "Bella et al., French Tarot 멘탈 포커 (FC 2023)",
    url: "https://eprint.iacr.org/2023/309",
    note: "따로 두는 카드(독)를 다룹니다. 마이티 바닥 카드와 구조가 같습니다.",
  },
  {
    title: "Web Crypto API (MDN)",
    url: "https://developer.mozilla.org/ko/docs/Web/API/Web_Crypto_API",
    note: "이 게임이 쓰는 브라우저의 SHA-256·ECDSA 기능.",
  },
  {
    title: "Elliptic Curve Digital Signature Algorithm (Wikipedia)",
    url: "https://en.wikipedia.org/wiki/Elliptic_Curve_Digital_Signature_Algorithm",
    note: "방장 서명에 쓰는 방식.",
  },
  {
    title: "WebRTC API (MDN)",
    url: "https://developer.mozilla.org/ko/docs/Web/API/WebRTC_API",
    note: "기기끼리 바로 잇는 데이터 통로.",
  },
  {
    title: "A Study of WebRTC Security",
    url: "https://webrtc-security.github.io/",
    note: "DTLS 암호화와 신호 서버 쪽 보안 정리.",
  },
  {
    title: "Trystero",
    url: "https://github.com/dmotz/trystero",
    note: "이 게임이 쓰는, 서버 없이 WebRTC를 잇는 라이브러리.",
  },
  {
    title: "Event Sourcing (Martin Fowler)",
    url: "https://martinfowler.com/eaaDev/EventSourcing.html",
    note: "행동 기록으로 상태를 다시 만드는 생각. 끝난 뒤 검증과 이어하기의 바탕.",
  },
];

/** 어떻게 지켜지나요? — 온라인 대전의 보안 구조와 직접 해 보는 시연 */
export function SecurityPage() {
  return (
    <main className="min-h-dvh bg-slate-950 px-4 py-8 text-slate-100">
      <article className="mx-auto flex max-w-3xl flex-col gap-10">
        <header className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <a href="/" className="text-sm underline opacity-70">
              ← 처음으로
            </a>
            <a href="/learn" className="text-sm underline opacity-70">
              처음부터 배우기 →
            </a>
          </div>
          <h1 className="font-black text-3xl">어떻게 지켜지나요?</h1>
          <P>
            마이티와 하트 같은 카드 게임의 온라인 대전에는 게임 서버가 없습니다.
            방장의 브라우저가 게임 규칙을 계산하는 프로그램(엔진)을 돌리고,
            기기끼리 서버 없이 바로 이어집니다. 서버가 없는데 누가 프로그램을
            고치면 어떻게 될까요? 이 페이지는 무엇을 막고, 무엇을 잡아내고,
            무엇은 못 막는지를 실제 코드로 보여 줍니다. 아래 상자는 모두 이
            브라우저에서 게임의 실제 함수를 돌립니다.
          </P>
          <nav className="flex flex-wrap gap-1.5 text-xs">
            {[
              ["summary", "한눈에"],
              ["network", "연결"],
              ["view", "보이는 정보"],
              ["shuffle", "섞기"],
              ["mental-poker", "멘탈 포커"],
              ["replay", "끝난 뒤 검증"],
              ["race", "반응 속도"],
              ["identity", "방장 확인"],
              ["chat", "채팅"],
              ["pentest", "모의 침투"],
              ["server-data", "서버로 가는 것"],
              ["limits", "한계"],
              ["learn", "더 공부하기"],
            ].map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className="rounded-full border border-white/15 px-2.5 py-1 hover:bg-white/10"
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        <Section id="summary" title="한눈에">
          <P>
            아래 표는 뒤의 절들을 한 줄씩 줄인 것입니다. 표에 나오는 말은 먼저
            여기서 짧게 풀고, 자세한 것은 각 절에서 봅니다.
          </P>
          <ul className="flex flex-col gap-1 text-sm leading-relaxed opacity-90">
            {GLOSSARY.map(([word, meaning]) => (
              <li key={word}>
                <b>{word}</b>: {meaning}
              </li>
            ))}
          </ul>
          <P>
            표의 결과 칸에서 "막음"은 애초에 할 수 없다는 뜻입니다. "잡아냄"은
            해도 정상 프로그램이 스스로 찾아내 그 사람을 짚는다는 뜻이고, 찾는
            때는 공격마다 다릅니다(바로, 숨긴 카드가 드러날 때, 늦어도 그 판
            마지막 턴이나 게임이 끝날 때). "못 막음"은 지금 구조의 한계입니다.
            공격자 한 명이 프로그램을 고치고 나머지는 정상 프로그램을 쓴다고
            가정합니다.
          </P>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="opacity-60">
                <tr>
                  <th className="py-1 pr-2">공격</th>
                  <th className="pr-2">누가</th>
                  <th className="pr-2">결과</th>
                  <th>어떻게</th>
                </tr>
              </thead>
              <tbody>
                {THREATS.map((t) => (
                  <tr
                    key={`${t.attack}-${t.who}`}
                    className="border-white/10 border-t"
                  >
                    <td className="py-1.5 pr-2">{t.attack}</td>
                    <td className="pr-2 opacity-80">{t.who}</td>
                    <td className="pr-2">
                      <span
                        className={cn(
                          "whitespace-nowrap rounded px-1.5 py-0.5 font-semibold",
                          t.status === "막음" && "bg-emerald-700/70",
                          t.status === "잡아냄" && "bg-sky-700/70",
                          t.status === "못 막음" && "bg-rose-800/70",
                        )}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="opacity-80">
                      <a href={`#${t.link}`} className="hover:underline">
                        {t.how}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="network" title="기기끼리 바로 잇기">
          <svg
            viewBox="0 0 600 200"
            className="w-full"
            role="img"
            aria-label="신호 서버로 서로를 찾고, WebRTC로 방장과 참가자가 바로 이어지는 구조"
          >
            <title>연결 구조</title>
            <rect
              x={210}
              y={10}
              width={180}
              height={40}
              rx={8}
              fill="#334155"
            />
            <text
              x={300}
              y={35}
              textAnchor="middle"
              fontSize={13}
              fill="#e2e8f0"
            >
              신호 서버(byb.kr)
            </text>
            {[
              [80, 150, "참가자 A"],
              [300, 150, "방장(엔진)"],
              [520, 150, "참가자 B"],
            ].map(([x, y, label]) => (
              <g key={label as string}>
                <line
                  x1={x as number}
                  y1={(y as number) - 20}
                  x2={300}
                  y2={50}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
                <rect
                  x={(x as number) - 60}
                  y={(y as number) - 20}
                  width={120}
                  height={40}
                  rx={8}
                  fill={label === "방장(엔진)" ? "#92400e" : "#0c4a6e"}
                />
                <text
                  x={x as number}
                  y={(y as number) + 5}
                  textAnchor="middle"
                  fontSize={13}
                  fill="white"
                >
                  {label}
                </text>
              </g>
            ))}
            <line
              x1={140}
              y1={150}
              x2={240}
              y2={150}
              stroke="#fbbf24"
              strokeWidth={3}
            />
            <line
              x1={360}
              y1={150}
              x2={460}
              y2={150}
              stroke="#fbbf24"
              strokeWidth={3}
            />
            <text
              x={190}
              y={185}
              textAnchor="middle"
              fontSize={11}
              fill="#fbbf24"
            >
              WebRTC(DTLS)
            </text>
            <text
              x={410}
              y={185}
              textAnchor="middle"
              fontSize={11}
              fill="#fbbf24"
            >
              WebRTC(DTLS)
            </text>
            <text x={455} y={95} fontSize={11} fill="#94a3b8">
              점선: 서로 찾기(암호화된 연결 정보)
            </text>
          </svg>
          <P>
            신호 서버는 "이 방에 누가 있나"를 알리는 게시판 역할만 합니다.
            아무것도 저장하지 않고, 지금 같은 방을 보고 있는 사람에게만
            넘깁니다. 기기끼리 이으려면 서로 어디로 어떻게 접속할지 적은 연결
            정보(SDP라는 형식의 글)를 주고받아야 합니다. 이 연결 정보는 방
            코드를 비밀번호로 암호화해 올리므로 서버도 읽지 못하고, 링크를
            모르는 사람은 들어올 수 없습니다. 서로 찾고 연결 정보를 주고받는
            일은 공개 라이브러리 Trystero가 맡습니다. 연결이 맺어진 뒤의 게임
            데이터는 WebRTC 연결(DTLS)로 기기끼리 바로 오가고 신호 서버를 거치지
            않습니다. 회사 와이파이처럼 기기끼리 바로 잇는 길이 막힌 곳에서만,
            데이터를 대신 옮겨 주는 중계 서버(TURN 서버)가 암호화된 채로
            전합니다. 중계 서버도 내용을 읽지 못합니다. 게임 진행 메시지는
            참가자와 방장 사이로만 오갑니다(그림처럼 방장을 가운데 둔 별 모양).
            다만 부정 알림, 끝난 뒤 검증 결과(아래 「끝난 뒤 검증」 절),
            원카드에서 더미를 친 기록(아래 반응 속도 절)처럼 방장이 숨기면 안
            되는 것은 참가자끼리도 직접 보냅니다. 코드:{" "}
            <code>apps/web/src/net/p2p-transport.ts</code>.
          </P>
        </Section>

        <Section id="view" title="보이는 정보만 보내기">
          <P>
            이 게임의 원작인 옛 마이티 프로그램(Mighty Network)은 섞은 덱 전체를
            모든 참가자에게 보냈습니다. 개발자 도구만 열면 누구나 모든 패를 볼
            수 있었습니다. 여기서는 방장 기기만 게임 전체 상태(코드 이름{" "}
            <code>MatchState</code>)를 갖고, 참가자에게는 그 자리에서 보이는
            것만 골라 내는 함수(코드 이름 <code>viewOf</code>)로 만든 그 자리의
            화면만 보냅니다. 남의 손패, 바닥 카드, 버린 카드(주공 말고), 공개 전
            프렌드, 무작위 수를 만드는 상태가 빠집니다. 시드를 무작위로 바꿔
            가며 아무 행동이나 골라 판을 끝까지 두어 보는 시험이, 걸음마다
            참가자에게 갈 화면에 남의 카드가 섞여 들지 않았는지 확인합니다.
          </P>
          <P>
            아래 상자는 멘탈 포커를 끈 방의 모습이라 방장 기기에 모든 패가
            있습니다. 멘탈 포커를 켠 방(기본)에서는 방장 기기에도 남의 패 대신
            칸 표만 있고, 그 방법은 아래 멘탈 포커 절에서 봅니다.
          </P>
          <ViewFilterDemo />
        </Section>

        <Section id="shuffle" title="섞기: 약속하고 공개하기">
          <P>
            앞 절은 방장이 덱을 정직하게 섞었다고 보고 한 이야기입니다. 섞기는
            시드 하나로 정해집니다. 같은 시드를 넣으면 엔진은 늘 같은 순서로
            섞습니다. 방장이 시드를 고를 수 있다면 원하는 패를 받을 수 있습니다.
            그래서 시드를 모두가 함께 만듭니다. 이 방법을 약속하고
            공개하기(commit-reveal)라고 합니다.
          </P>
          <P>
            아래 식에서 i는 자리 번호이고(0은 방장, n은 마지막 자리), ‖는 값을
            차례로 이어 붙인다는 뜻입니다.
          </P>
          <ol className="list-decimal pl-5 text-sm leading-relaxed opacity-90">
            <li>
              각자 비밀 값 r<sub>i</sub>를 만들고 h<sub>i</sub> = SHA-256(r
              <sub>i</sub>)만 보냅니다(참가자는 들어올 때).
            </li>
            <li>
              시작할 때 방장이 <b>자기 것까지 모든 해시를 먼저</b> 알립니다.
              참가자는 그 뒤에야 r<sub>i</sub>를 방장에게만 보냅니다.
            </li>
            <li>
              시드 = SHA-256(r<sub>0</sub>‖r<sub>1</sub>‖…‖r<sub>n</sub>). 한
              사람이라도 정직하게 무작위 값을 냈다면 아무도 시드를 정할 수
              없습니다.
            </li>
            <li>
              게임이 끝나면 방장이 모든 r<sub>i</sub>를 공개하고, 참가자는
              해시와 맞는지, 자기 값이 그대로인지 확인합니다.
            </li>
          </ol>
          <P>
            r<sub>i</sub>를 시작할 때 모두에게 공개하지 않는 이유: 그러면
            참가자도 시드를 계산해 덱 전체를 알 수 있습니다. 방장은 시드를 알게
            되므로 남의 패를 볼 수는 있습니다. 그래서 마이티는 이 위에 멘탈
            포커를 씁니다(아래). 멘탈 포커를 켠 방에서는 덱 순서를 모두가 함께
            잠그고 섞어 정하고 시드는 컴퓨터의 무작위 선택 같은 나머지만
            정하므로, 시드를 시작하자마자 공개합니다.
          </P>
          <CommitRevealDemo />
        </Section>

        <Section id="mental-poker" title="멘탈 포커: 방장도 남의 패를 모르게">
          <P>
            약속하고 공개하기로는 아무도 시드를 마음대로 정할 수 없지만, 엔진을
            돌리는 방장 기기는 시드를 알아서 모든 패를 볼 수 있습니다. 멘탈
            포커는 아예 아무도 덱을 혼자 볼 수 없게 합니다. 마이티·하트를 비롯한
            카드·화투 게임의 친구와 하기는 이 방식(암호화방)이 기본입니다. 방을
            만들 때나 대기실에서 일반방으로 바꿀 수 있지만, 그러면 방장 기기가
            모든 패를 압니다(아래 한계).
          </P>
          <P>
            바탕은 Shamir·Rivest·Adleman(1979)이 낸 교환 가능한 암호(SRA)입니다.
            여러 사람이 차례로 잠근 카드를 잠근 순서와 상관없이 하나씩 풀 수
            있는 자물쇠입니다. 원리는 거듭제곱입니다. 카드를 나타내는 수 m을
            열쇠 k만큼 거듭제곱하고 아주 큰 소수 p로 나눈 나머지(m<sup>k</sup>{" "}
            mod p)로 잠그면, 열쇠끼리 곱해지므로 잠근 순서가 상관없습니다.
            아래에서는 이것을 「거듭제곱 방식」이라고 부릅니다. 게임은 처음에
            2048비트 수로 이 방식을 썼고, 지금은 같은 원리를 타원곡선이라는 수학
            구조(ristretto255) 위로 옮겨 씁니다. 타원곡선에서는 카드를 점 M으로
            나타내고, 점을 열쇠 수 k번 더한 값 k·M으로 잠급니다. 거듭제곱 자리에
            이 「k번 더하기」가 들어갈 뿐 원리는 같습니다. 카드를 나타내는 점은
            해시로 정해, 잠근 값에서 카드를 거꾸로 맞춰 볼 수 없게 합니다.
            옮기고 나니 잠그기 한 번의 계산은 열 배쯤 빨라지고 주고받는 값은
            8분의 1로 줄었습니다. 이 절의 상자들(멘탈 포커, 열쇠 증명, 섞기
            증명)은 원리가 그대로 보이게 거듭제곱 방식을 1024비트 수로 돌립니다.
            작은 수로 직접 해 보려면{" "}
            <a href="/learn" className="underline">
              보안 배우기
            </a>{" "}
            5단원을 보세요.
          </P>
          <ol className="list-decimal pl-5 text-sm leading-relaxed opacity-90">
            <li>
              섞기: 기기마다 차례로 덱 전체를 자기 열쇠로 잠그고 섞어 넘깁니다.
            </li>
            <li>
              다시 잠그기: 각자 섞기 열쇠를 풀고 칸마다 다른 열쇠로 잠급니다.
              그래야 한 칸 열쇠를 공개해도 다른 칸이 안전합니다.
            </li>
            <li>
              나눠 주기: 칸 s를 j에게 줄 때 j를 뺀 모두가 s의 열쇠를 공개합니다.
              j만 마지막 자물쇠를 풀 수 있습니다.
            </li>
            <li>
              내기: 낸 사람이 그 칸 열쇠를 공개하면 모두가 그 카드를 직접
              엽니다. 다른 카드라고 속여 내면 모두가 연 카드와 달라 바로
              드러납니다.
            </li>
            <li>
              마지막 턴이 시작되면 모두 남은 열쇠를 공개합니다(남은 카드는 한
              장씩이라 더 숨길 것이 없습니다). 각 기기가 판 전체를 진짜 카드로
              처음부터 다시 계산해 맞춰 봅니다.
            </li>
          </ol>
          <P>
            <b>방장 엔진은 카드를 모른 채 어떻게 진행할까요?</b> 엔진 상태의
            손패에 카드 대신 칸 표(<code>?_12</code> = 12번 칸의 카드)를
            넣습니다. 칸 표는 무늬도 숫자도 없습니다. 방장은 앞의 「보이는
            정보」 절처럼 자리마다 화면을 만들어 보내지만, 그 화면의 손패도 칸
            표입니다. 각 기기는 받은 화면의 칸 표를 나눠 주기 때 자기가 연
            카드로 바꿔 봅니다. 어느 칸을 누가 받는지는 칸 번호와, 누가 무엇을
            냈는지처럼 모두에게 보이는 진행 기록만 보고 모든 기기가 같은
            방법으로 계산합니다. 그래서 방장이 칸을 더 가져갈 틈이 없습니다.
            엔진이 남의 카드를 알아야 하는 순간에는 그 카드를 가진 기기가 그 칸
            열쇠를 공개합니다.
          </P>
          <MentalPokerDemo />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="opacity-60">
                <tr>
                  <th className="py-1 pr-2">순간</th>
                  <th>공개하는 것</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    "카드를 낼 때",
                    "낸 사람이 그 칸 열쇠를 공개합니다. 연 카드가 낸다고 한 카드여야 합니다.",
                  ],
                  [
                    "딜미스",
                    "패 전부의 열쇠를 공개합니다. 딜미스는 원래도 패를 보여 줍니다.",
                  ],
                  [
                    "6·7마 죽이기",
                    "불린 카드를 가진 사람이 그 칸 열쇠를 공개합니다. 바닥 카드와 죽은 사람 카드는 새 칸으로 다시 섞습니다.",
                  ],
                  [
                    "프렌드가 점수를 땄을 때",
                    "그 턴을 이긴 사람이 숨은 프렌드면 프렌드 카드 칸을 공개합니다. 방장 엔진은 카드를 몰라 누가 이겼는지 모르니, 엔진이 물으면 그 사람이 자기 카드로 직접 계산해 본 뒤에 답합니다.",
                  ],
                  [
                    "마지막 턴",
                    "모두 열쇠를 공개하고, 각 기기가 판 전체를 진짜 카드로 다시 계산합니다.",
                  ],
                ].map(([when, proof]) => (
                  <tr key={when} className="border-white/10 border-t align-top">
                    <td className="py-1.5 pr-2 font-semibold">{when}</td>
                    <td className="opacity-90">{proof}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <P>
            <b>무늬 안 따르기는 어떻게 잡을까요?</b> 남의 남은 패를 모르니 그
            자리에서는 확인할 수 없습니다. 하지만 마이티는 한 판 동안 손패를 다
            냅니다. 카드 c가 나중에 드러나는 순간 "c는 앞선 턴에도 손에
            있었다"가 확정됩니다. 그 사람이 앞선 턴에 낸 카드를 x라고 하면, 그때
            손에는 적어도 x와 c가 있었습니다. 손패를 {"{x, c}"} 두 장으로만 놓고
            그 턴을 다시 따져 위반이면 바로 멈춥니다. 엔진의 금지 규칙은 손에
            카드가 늘어도 풀리지 않으므로, 정직한 사람을 잘못 잡는 일은
            없습니다(
            <code>packages/fair-play/src/renege.ts</code>).
          </P>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="opacity-60">
                <tr>
                  <th className="py-1 pr-2">부정</th>
                  <th className="pr-2">언제 잡나</th>
                  <th>누구인지</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    "내 카드가 아닌 카드 내기",
                    "바로, 모두가 그 칸을 열어 볼 때",
                    "그 사람",
                  ],
                  [
                    "무늬 안 따르기·조커콜에 조커 숨기기",
                    "숨긴 카드가 드러날 때, 늦어도 마지막 턴",
                    "그 사람",
                  ],
                  ['6마 죽이기에 "없다" 거짓말', "마지막 턴", "그 사람"],
                  [
                    "숨은 프렌드가 점수를 따고도 숨기기",
                    "마지막 턴",
                    "그 사람",
                  ],
                  ["방장이 죽이기 없이 카드 주인 묻기", "다음 화면", "방장"],
                  [
                    "방장의 진행 조작·컴퓨터 조종·행동 바꿔치기",
                    "마지막 턴",
                    "방장",
                  ],
                  [
                    "나눠 줄 때 틀린 열쇠 공개",
                    "카드가 안 열릴 때, 아래 열쇠 증명으로",
                    "그 사람",
                  ],
                  [
                    "섞을 때 카드 바꿔치기·복제",
                    "섞기 증명을 확인할 때, 빠져나가도 마지막 턴(같은 카드 두 장이 드러남)",
                    "그 사람",
                  ],
                ].map(([what, when, who]) => (
                  <tr key={what} className="border-white/10 border-t align-top">
                    <td className="py-1.5 pr-2 font-semibold">{what}</td>
                    <td className="pr-2 opacity-90">{when}</td>
                    <td
                      className={cn(
                        who === "가릴 수 없음" ? "text-rose-300" : "opacity-90",
                      )}
                    >
                      {who}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <P>
            정직한 기기는 모두 같은 공개 정보로 같은 계산을 하므로 부정을 각자
            스스로 찾습니다. 찾으면 <b>찾은 기기의 화면</b>에 그 자리와 까닭이
            크게 뜨고, 그 사람 이름 옆에 "⚠ 부정 감지"가 붙고, 그 판이 멈춥니다.
            그 기기는 다른 모두에게도 직접 알리지만, 받은 쪽은 이것을 "그 사람의
            알림"으로 채팅에만 남기고 판을 멈추지 않습니다. 거짓 알림으로 남의
            판을 멈추지 못하게 하려는 것입니다. 진짜 부정이면 받은 쪽도 스스로
            찾아 멈춥니다.
          </P>
          <P>
            <b>누가 나가면?</b> 그 사람 카드는 그 사람 열쇠로만 열리므로
            컴퓨터가 대신할 수 없습니다. 열쇠는 그 브라우저 탭에만 남겨 두어,
            새로고침이나 잠깐 끊김은 방장이 그동안의 메시지를 다시 보내 같은
            판을 이어 갑니다. 방장은 언제든 게임을 끝낼 수 있고, 60초가 지나도
            돌아오지 않으면 남은 사람 모두에게 끝내기 투표가 열립니다. 과반이
            끝내기를 고르면 끝납니다.
          </P>
          <P>
            <b>얼마나 걸리나요?</b> 한 컴퓨터에 탭 5~6개를 띄워 모든 자리를
            사람으로 채우고(차례로 섞는 사람이 가장 많은 경우) 예전 2048비트로
            두어 보니, 판 시작에 모두 함께 섞는 시간이 1.3~1.5초, 6마 죽이기 뒤
            다시 섞기가 0.6초쯤 걸렸습니다. 타원곡선으로 옮긴 뒤로는 잠그기 한
            번은 열 배쯤 빨라졌고, 섞기 전체 시간은 3분의 1 남짓으로 줄었습니다.
            카드를 낼 때는 열쇠 하나를 공개하고 여는 것뿐이라 느껴지지 않습니다.
          </P>
          <P>
            <b>틀린 열쇠를 낸 사람은?</b> 열쇠를 공개했는데 카드가 열리지
            않으면, 누가 틀린 열쇠를 냈는지 알아야 합니다. 그래서 공개하는
            열쇠에 <b>Chaum–Pedersen 증명</b>(1992)을 붙입니다. 지수는 몇 번
            거듭제곱했는지를 나타내는 수입니다. 이 증명은 "값 두 쌍이 같은 비밀
            지수로 이어져 있다"를 그 지수를 보이지 않고 증명합니다. 아래에서 두
            쌍은 (g, V)와 (A, B)입니다. 이렇게 비밀은 하나도 보이지 않고 맞다는
            것만 보이는 증명을 영지식 증명이라고 합니다. 아래 식은 읽기 쉽게
            거듭제곱 방식의 표기로 씁니다. 타원곡선에서는 거듭제곱 자리에 「k번
            더하기」가 들어갈 뿐 같은 계산입니다.
          </P>
          <ol className="list-decimal pl-5 text-sm leading-relaxed opacity-90">
            <li>
              칸마다 다시 잠글 때 각자 받은 값 I를 O = I<sup>u·k</sup>로
              잠그고(u는 섞기 열쇠를 푸는 지수, k는 칸 열쇠), V = g<sup>u</sup>
              를 함께 공개합니다. g는 모두가 미리 정해 함께 쓰는 바탕 수입니다.
              V로는 u를 알 수 없습니다.
            </li>
            <li>
              나중에 칸 열쇠 k를 공개할 때 A = I<sup>k</sup>, B = O로 두고 "B =
              A<sup>u</sup>이고 V = g<sup>u</sup>"를 증명합니다. 무작위 수 w로 a
              = g<sup>w</sup>, b = A<sup>w</sup>를 만듭니다. 확인하는 쪽이 낼
              무작위 수(도전값) d는 주고받는 대신 a, b의 해시로
              정하고(Fiat–Shamir 방식), z = w + d·u를 냅니다. 확인하는 쪽은 g
              <sup>z</sup> = a·V<sup>d</sup>, A<sup>z</sup> = b·B<sup>d</sup>를
              봅니다. u가 같지 않으면 두 식을 함께 맞출 수 없습니다.
            </li>
            <li>
              열쇠 여러 개는 열쇠마다 곱할 수(가중치)를 해시로 정해, 곱해 합친
              값 하나로 증명합니다. 가중치를 미리 알 수 없어 틀린 열쇠끼리
              어긋남을 지우게 고를 수 없습니다. 마이티 덱 53장(52장과 조커)의
              열쇠 53개를 증명하는 데도, 확인하는 데도 0.01초쯤
              걸립니다(2048비트일 때는 0.1초 남짓).
            </li>
            <li>
              평소에는 확인하지 않고, 카드가 열리지 않을 때만 그 칸 열쇠들의
              증명을 확인해 틀린 사람을 짚습니다. 증명이 모두 맞으면 섞는
              단계에서 조작한 것이고, 그것은 아래 섞기 증명이 잡습니다.
            </li>
          </ol>
          <KeyProofDemo />
          <P>
            <b>섞을 때 카드를 바꿨다면?</b> 열쇠 증명은 열쇠 거짓말만 잡습니다.
            섞을 때 카드를 바꿔치기하거나 복제하면(그 카드를 엿보려고), 순서가
            섞여 받은 덱과 넘긴 덱의 칸끼리 짝을 지을 수 없으니 다른 증명이
            있어야 합니다. 섞은 사람마다 <b>섞기 증명</b>을 냅니다. 미리 여러
            벌을 내 두고 그 가운데 하나씩 골라 열어 보이는 방식이라 「골라 열어
            보기」(영어 cut-and-choose, Sako–Kilian 1995식)라고 부릅니다.
          </P>
          <ol className="list-decimal pl-5 text-sm leading-relaxed opacity-90">
            <li>
              증명할 것: 넘긴 덱 Y가 받은 덱 X를 같은 열쇠 e로 잠그고 순서만
              바꾼 것(Y<sub>i</sub> = X<sub>π(i)</sub>
              <sup>e</sup>). π는 섞은 순서입니다. 넘긴 덱의 i번째 자리에 받은
              덱의 π(i)번째 카드를 잠가 놓았다는 뜻입니다. 바꿔치기·복제·빼기는
              모두 이것을 깹니다.
            </li>
            <li>
              중간 덱 Z = σ(X<sup>t</sup>)를 16벌 먼저 냅니다. X<sup>t</sup>는
              받은 덱의 카드마다 무작위 수 t로 한 번 더 잠근 것이고, σ(…)는 그
              덱의 순서를 무작위 순서 σ로 바꾼 것입니다. 회마다 도전값이 0이면
              σ와 t를 보여 X → Z를, 1이면 Z → Y를 열쇠 증명과 같은 방법으로
              보입니다. 둘 다 보이면 e와 π가 드러나지만 한 쪽만 보이므로
              아무것도 새지 않습니다. 거짓 덱은 둘 중 하나가 틀려 한 번에 ½로
              들키고, 16번이면 빠져나갈 확률이 (½)
              <sup>16</sup>, 곧 6만 5천분의 1입니다.
            </li>
            <li>
              도전값은 모두가 함께 정합니다. 섞을 때 비밀 값의 해시를 걸고,
              모두의 중간 덱이 모인 뒤 비밀 값을 공개해 해시합니다. 한 사람만
              정직해도 아무도 미리 알 수 없습니다.
            </li>
            <li>
              섞은 덱은 바로 넘기고 증명은 내 카드가 열린 뒤에 보내 판 시작이
              늦어지지 않습니다(만들기 0.3초, 하나 확인 0.2초. 2048비트일 때는
              1.6초와 0.9초). 증명이 틀리면 그 사람을 짚습니다. 6·7마 다시
              섞기도 같습니다.
            </li>
          </ol>
          <ShuffleProofDemo />
          <P>
            <b>더 강한 영지식 증명은?</b> 더 강한 섞기 증명(Neff, Bayer–Groth)은
            한 번에 거의 확실하게 증명하고, "남은 카드에 그 턴에 처음 낸 무늬가
            없다"를 증명하는 Bultel·Lafourcade(FC 2019)의 방식이 있습니다.
            게임은 이미 타원곡선을 쓰지만 잠그는 방식은 SRA 그대로입니다. 남은
            표준적인 다음 단계는 잠그는 방식을 Barnett·Smart(2003)의 ElGamal
            암호로 바꾸고 이 증명들을 붙이는 것입니다. 설계와 조사:{" "}
            <Doc path="docs/13-mental-poker.md" />,{" "}
            <Doc path="docs/15-shuffle-proof.md" />.
          </P>
        </Section>

        <Section id="replay" title="끝난 뒤 검증: 다시 돌려 맞춰 보기">
          <P>
            엔진은 같은 입력을 넣으면 늘 같은 결과를 내는 계산(순수 함수)입니다.
            같은 규칙, 같은 시드, 같은 행동 기록이면 같은 결과가 나옵니다(한
            걸음 계산 <code>step</code>, 기록 전체 다시 돌리기{" "}
            <code>replay</code>). 게임이 끝나면(멘탈 포커를 켠 방은 판마다
            마지막 턴에) 방장은 비밀 값과 행동 기록 전체를 공개하고, 참가자는
            기록을 처음부터 한 걸음씩 다시 돌립니다. 그리고 두 가지를
            확인합니다.
          </P>
          <ul className="list-disc pl-5 text-sm leading-relaxed opacity-90">
            <li>
              모든 행동이 규칙에 맞는가 — 방장이 위반을 눈감아 줬거나 결과를
              바꿨다면 여기서 걸립니다.
            </li>
            <li>
              게임 중 받은 화면이 모두, 다시 돌린 화면 목록에 차례대로 들어
              있는가 — 방장이 중간에 다른 화면을 보여 줬다면 여기서 걸립니다.
            </li>
          </ul>
          <P>
            결과는 참가자가 다른 모두에게 <b>직접</b> 알립니다(방장을 거치면
            방장이 숨길 수 있으니까요). 실패하면 그 게임은 무효로 표시되고
            기록이 남습니다. 코드: <code>guest-room.ts</code>의{" "}
            <code>verify</code>.
          </P>
          <ReplayAuditDemo />
        </Section>

        <Section id="race" title="누가 먼저 쳤나: 원카드 반응 속도 겨루기">
          <P>
            이 절은 빠르기를 겨루는 게임(지금은 원카드) 이야기입니다. 원카드에서
            누군가 한 장이 되면 버린 더미를 가장 빨리 친 사람이 이깁니다. 한
            장이 된 본인이 먼저 치면 무사하고, 다른 사람이 먼저 치면 본인이
            벌칙으로 카드를 받습니다. 본인을 잡으려고 치는 다른 사람을 아래에서
            「잡는 사람」이라고 부릅니다. 서버가 없으니 방장 기기에 먼저 닿은
            순서로 정하면 인터넷이 느린 사람이 늘 집니다. 그래서 각자{" "}
            <b>자기 기기에서</b> &quot;한 장이 된 화면이 그려진 때부터 친
            때까지&quot;(반응 시간)를 재서 보내고, 그 값으로 겨룹니다. 친 기록은
            방장을 거치지 않고 모두에게 직접 가고, 방장은 늦게 닿는 더 빠른
            기록을 잠깐 기다렸다가 순서를 발표합니다. 참가자는 직접 받은
            기록으로 그 순서를 다시 계산해 보고, 다르면 부정 감지 창(경찰관
            그림이 뜨는 창)을 띄웁니다.
          </P>
          <P>
            반응 시간은 보낸 사람이 재므로 꾸밀 수 있습니다. 그래서 방장은
            &quot;한 장이 된 화면을 보낸 때부터 기록이 닿은 때까지&quot;에서
            셋을 뺀 값을 아래 경계로 삼고, 그보다 짧게 보고한 반응 시간을 그
            값까지 늘려 인정합니다(버리지는 않습니다). 첫째는 친 뒤 기록을
            보내기까지 늘 걸리는 0.15초입니다(실수로 스친 것을 거르려고 0.15초
            손을 대고 있어야 확정합니다). 둘째는 그 사람과의 왕복 시간입니다.
            앱이 방 안에서 2초마다 짧은 신호를 보내고 답이 돌아오기까지
            재는데(이것을 「핑」이라고 합니다), 그 가운데 가장 짧은 값을 쓰되
            0.15초까지만 뺍니다. 셋째는 인터넷이 순간마다 조금씩 느려졌다
            빨라지는 것을 봐주는 0.05초, 곧 「흔들림 여유」입니다. 0.1초보다
            빠른 반응은 보고 친 것이 아니라 미리 짐작한 것으로 보고 모두 0.1초로
            치며, 0.01초 안쪽으로 비기면 한 장이 된 본인이 이깁니다. 잡는
            사람끼리 비기면 친 기록마다 붙은 아이디로 모든 기기가 같은 방법으로
            순서를 뽑습니다. 이 판정 자료는 서버로 보내지 않습니다.
          </P>
          <ul className="list-disc pl-5 text-sm leading-relaxed opacity-90">
            <li>
              <b>정직한 사람끼리는 공정합니다.</b> 인터넷 빠르기 차이가 0.15초
              안이면 반응 속도대로 갈립니다.
            </li>
            <li>
              <b>마음먹고 앱을 고치면 조금 이득을 볼 수 있습니다.</b> 반응
              시간을 흔들림 여유만큼 줄여 보낼 수 있고, 핑 답만 늦춰 인터넷이
              느린 척하면 최대 0.15초까지 더 줄일 수 있습니다(느린 척은 진짜
              느린 망과 구별할 수 없어, 봐주는 양에 상한을 둡니다). 0.1초 아래는
              모두 같게 치므로 미리 짐작해 바로 친 본인을 거짓으로 이기지는
              못합니다.
            </li>
            <li>
              <b>방장은 어떤 사람에게 화면을 늦게 보낼 수 있습니다.</b> 그러면
              그 사람이 방장 자신이 친 기록을 확인하는 기준이 느슨해집니다.
              지금은 막지 않습니다.
            </li>
            <li>
              잡는 사람끼리 비겼을 때 순서를 뽑는 재료(친 기록의 아이디)는 미리
              약속하지 않아, 마지막에 친 사람이 아이디를 골라 뽑기를 움직일 수
              있습니다. 바뀌는 것은 누가 잡았나뿐이고 벌칙은 같습니다.
            </li>
            <li>
              기기마다 화면이 그려지고 터치가 잡히는 데 걸리는 시간 차이(0.0몇
              초)는 지울 수 없습니다.
            </li>
          </ul>
          <P>
            맞고 틀림(그 화면에 한 장인 사람이 있었나, 너무 옛 화면을 보고
            쳤나)은 반응 시간과 상관없이 &quot;친 사람이 본 화면&quot;으로 정해,
            이 한계와 상관없이 지킵니다. 설계:{" "}
            <Doc path="docs/42-onecard-realtime.md" /> 17절,{" "}
            <Doc path="docs/43-fair-simultaneity.md" /> 7-2절.
          </P>
        </Section>

        <Section id="identity" title="방장 확인: 링크 속 열쇠 지문과 서명">
          <P>
            링크를 아는 사람은 모두 같은 방에 있습니다. 새로 들어오는 사람에게
            다른 참가자가 먼저 "어서 와, 너는 2번 자리야"라고 답하면 방장 행세를
            할 수 있습니다. 그래서 방장은 방을 열 때 ECDSA 열쇠 쌍(P-256이라는
            곡선을 쓰는 종류)을 만들고, 공개 열쇠의 지문 (SHA-256 앞 16바이트)을
            초대 링크에 넣습니다.
          </P>
          <ol className="list-decimal pl-5 text-sm leading-relaxed opacity-90">
            <li>참가자는 입장 요청에 임의의 값(nonce)을 넣습니다.</li>
            <li>
              방장은{" "}
              <code>
                게임|nonce|참가자 연결 아이디|자리|토큰|방장 인증서 지문|참가자
                인증서 지문
              </code>
              에 서명해 공개 열쇠와 함께 답합니다. 인증서 지문은 이 연결을
              암호화하는 WebRTC(DTLS) 인증서의 지문입니다.
            </li>
            <li>
              참가자는 공개 열쇠의 지문이 링크와 같은지, 서명이 맞는지, 서명된
              연결 아이디와 인증서 지문이 자기 연결에서 본 것과 같은지 확인한
              뒤에야 그 연결을 방장으로 믿습니다. 그 뒤로는 그 연결의 메시지만
              방장 메시지로 받습니다.
            </li>
          </ol>
          <P>
            nonce는 예전 서명을 다시 써먹는 것(재전송)을, 연결 아이디는 진짜
            방장과 참가자 사이에 끼어드는 중간자를 막습니다. 인증서 지문은 신호
            서버가 끼어드는 것을 막습니다. 연결 정보는 방 코드로 암호화되어
            있지만, 신호 서버를 운영하는 쪽이 방 코드까지 알게 되어 연결 정보를
            바꿔치기해 가운데 낀다고 해 봅시다. 그러면 참가자가 연결한 상대는
            신호 서버의 인증서라 방장이 서명한 지문과 다릅니다. 신호 서버는 방장
            서명 열쇠가 없어 지문을 고쳐 다시 서명할 수 없습니다(메신저의 "보안
            코드 비교"를 기계가 하는 셈입니다). 코드:{" "}
            <code>apps/web/src/net/identity.ts</code>.
          </P>
          <HostSignatureDemo />
        </Section>

        <Section id="chat" title="채팅과 사칭">
          <P>
            모든 게임 메시지에는 "어느 연결에서 왔는가"가 붙습니다. 이것은
            메시지 내용이 아니라 WebRTC 연결이 정하므로 고친 프로그램도 바꿀 수
            없습니다. 방장은 이 연결로 자리를 찾아 이름을 붙이므로, 참가자는
            다른 사람인 척 말할 수 없습니다. 참가자끼리 직접 보내는 끝난 뒤 검증
            알림도 대기실에 적힌 자리별 연결 아이디와 맞아야 받습니다.
          </P>
          <ChatRoutingDemo />
        </Section>

        <Section id="pentest" title="모의 침투: 고친 프로그램으로 해 본 공격">
          <P>
            소스 코드를 다 가진 공격자 한 명이 자기 프로그램을 고친다고
            가정하고(나머지는 정상 프로그램), 공격자 역할만 따로 맡긴 다른 AI가
            공격 방법을 찾았습니다. 항목마다 공격을 실제로 해 보는 시험을 먼저
            만들어 정말 통하는지 확인하고, 고친 뒤 같은 시험이 막히는지
            봤습니다(
            <code>apps/web/src/net/attacks.test.ts</code>). 처음에는 아래
            공격들이 실제로 통했습니다.
          </P>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="opacity-60">
                <tr>
                  <th className="py-1 pr-2">공격</th>
                  <th className="pr-2">원인</th>
                  <th>고친 방법</th>
                </tr>
              </thead>
              <tbody>
                {PENTEST.map(([attack, cause, fix]) => (
                  <tr
                    key={attack}
                    className="border-white/10 border-t align-top"
                  >
                    <td className="py-1.5 pr-2 font-semibold">{attack}</td>
                    <td className="pr-2 opacity-80">{cause}</td>
                    <td className="opacity-90">{fix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <P>
            그대로 둔 것: 다른 사람이 손패의 몇 번째 카드를 냈는지는 보입니다.
            오프라인에서 보는 것과 같은 정보라서 일부러 남겼습니다. 전체 목록:{" "}
            <Doc path="docs/12-redteam-2026-10-21.md" />.
          </P>
        </Section>

        <Section id="server-data" title="이 사이트가 서버로 보내는 것">
          <P>
            게임은 기기끼리 바로 하고, 혼자 하기와 내 기록·복기는 이 기기에만
            남습니다. 서버로 가는 것은 아래 넷뿐입니다. 앞의 셋은 인터넷 대전을
            할 때만 씁니다.
          </P>
          <ul className="list-disc pl-5 text-sm leading-relaxed opacity-90">
            <li>
              <b>신호 서버</b>: 방에 들어갈 때 서로를 찾는 연결 정보를
              주고받습니다. 내용은 방 코드로 암호화되어 서버가 읽지 못하고,
              저장하지 않습니다.
            </li>
            <li>
              <b>중계 서버(TURN)</b>: 기기끼리 바로 이어지지 않을 때만 게임
              데이터를 넘겨 줍니다. 데이터는 기기 사이에서 암호화되어 있어 중계
              서버도 읽지 못합니다.
            </li>
            <li>
              <b>연결 진단</b>(<code>/diag</code>): 연결이 왜 늦거나 끊기는지
              고치려고, 연결과 나눠 주기에 걸린 시간, 연결 길(직접·중계), 왕복
              시간, 브라우저 정보(종류, 휴대폰인지, CPU 수, 망 종류)를 보냅니다.
              같은 방의 기록을 잇는 데는 방 코드 원문이 아니라 해시 앞 12자리만
              씁니다. 패·이름·채팅은 보내지 않습니다. 서버는 IP 주소를
              앞부분만(IPv4 주소의 앞 세 마디) 남기고, 기록은 14일 뒤 지웁니다.
            </li>
            <li>
              <b>사이트 통계</b>(<code>stats.byb.kr</code>, 직접 운영하는
              umami라는 통계 프로그램): 어느 화면을 열었는지와 판 시작·판
              끝·배우기 단원 끝 같은 몇 가지 일을 셉니다. 보내는 값은 게임 이름,
              혼자·온라인, 컴퓨터 단계, 단원 이름처럼 정해 둔 것뿐입니다. 방
              코드·초대 링크·이름·채팅·패는 보내지 않습니다. 주소의{" "}
              <code>?</code>·<code>#</code> 뒤는 통계 프로그램이 먼저 지우고,
              보내기 직전에 한 번 더 봐서 그래도 남아 있으면 아예 보내지
              않습니다. 쿠키를 쓰지 않고 IP를 저장하지 않습니다. 브라우저에서
              "추적하지 말라"(DNT·GPC)를 켰거나 아래에서 끄면 보내지 않습니다.
            </li>
          </ul>
          <AnalyticsSwitch />
          <P>
            쿠키나 광고 추적은 쓰지 않습니다. 설계:{" "}
            <Doc path="docs/33-site-analytics.md" />.
          </P>
        </Section>

        <Section id="limits" title="한계: 아직 못 막는 것">
          <ul className="list-disc pl-5 text-sm leading-relaxed opacity-90">
            <li>
              <b>컴퓨터 자리 패는 방장 기기가 봅니다.</b> 컴퓨터는 방장 기기에서
              돌기 때문에 그 카드도 방장 기기가 엽니다. 모르는 사람과 할 때는
              빈자리를 사람으로 채우세요. 멘탈 포커를 끈 방은 예전처럼 방장
              기기가 모든 패를 압니다.
            </li>
            <li>
              <b>방장이 아예 나가면 방이 끝납니다.</b> 방장 기기에 엔진과
              방장·컴퓨터 자리 열쇠가 있기 때문입니다. 같은 탭에서 새로고침한
              것은 탭에 남긴 진행·열쇠·서명 열쇠로 그 판을 이어 가고, 잠깐 끊긴
              것은 참가자가 기다렸다 이어 갑니다(60초).
            </li>
            <li>
              <b>
                섞기 조작은 (½)<sup>16</sup>, 곧 6만 5천분의 1 확률로 빠져나갈
                수 있습니다.
              </b>{" "}
              그래도 그 판 마지막 턴에 같은 카드가 드러나 판은 멈춥니다. 틀린
              열쇠를 내거나 섞기를 조작하면 증명이 틀린 사람을 짚습니다. 기기가
              셋 이상이면 누가 했는지 가리지 못할 때도 있고, 그때는 이름 없이
              판만 멈춥니다.
            </li>
            <li>
              무늬 안 따르기는 그 자리에서 막지 못하고, 숨긴 카드가 드러날 때
              잡습니다. 잡히면 판은 무효가 되고, 그때까지 드러난 카드는 이미
              보인 뒤입니다.
            </li>
            <li>
              <b>방장은 채팅을 지어낼 수 있습니다.</b> 모든 말이 방장을
              거칩니다. 참가자마다 서명 열쇠를 두면 막을 수 있습니다.
            </li>
            <li>
              멘탈 포커를 끈 방의 끝난 뒤 검증은 게임이 끝날 때 한 번입니다.
              멘탈 포커를 켠 방은 판마다 마지막 턴에 확인합니다.
            </li>
            <li>
              음성 통화로 패를 알려 주는 짜고 치기, 나온 카드를 세 주는 도움
              프로그램은 어떤 구조로도 막을 수 없습니다. 오프라인 마이티와
              같습니다.
            </li>
          </ul>
          <P>
            설계 문서: <Doc path="docs/07-security.md" />, 모의 침투:{" "}
            <Doc path="docs/12-redteam-2026-10-21.md" />.
          </P>
        </Section>

        <Section id="learn" title="더 공부하기">
          <ul className="flex flex-col gap-2 text-sm">
            {RESOURCES.map((r) => (
              <li key={r.url}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-sky-300 hover:underline"
                >
                  {r.title}
                </a>
                <span className="opacity-70"> — {r.note}</span>
              </li>
            ))}
          </ul>
        </Section>
      </article>
    </main>
  );
}

/** 이 기기에서 사이트 통계를 보낼지(docs/33 C). 첫 페이지 보기 전에 읽을 수 있게 따로 저장한다 */
function AnalyticsSwitch() {
  const [off, setOff] = useState(false);
  useEffect(() => setOff(analyticsOff()), []);
  return (
    <ToggleSwitch
      on={!off}
      onChange={(send) => {
        setAnalyticsOff(!send);
        setOff(!send);
      }}
      className="-mx-2 self-start text-sm"
    >
      이 기기에서 사이트 통계 보내기
    </ToggleSwitch>
  );
}
