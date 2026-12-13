import type { ReactNode } from "react";

import { SITE } from "@/components/brand/brand";
import { GAMES, LINKED_GAMES } from "@/games/registry";

import { IconArt } from "./brand/icon-art";
import { MadeWith } from "./brand/MadeWith";

/** 공용 화면: 게임마다가 아니라 사이트 전체에 걸친 것 */
const SHARED_LINKS = [
  {
    href: "/security",
    icon: "🔒",
    title: "어떻게 지켜지나요?",
    detail: "서버 없이, 방장도 남의 패를 모르게 하는 방법",
  },
  {
    href: "/learn",
    icon: "🧩",
    title: "보안 배우기",
    detail: "암호와 공정한 섞기를 직접 해 보며 배우기",
  },
  {
    href: "/profile",
    icon: "📊",
    title: "내 기록",
    detail: "판과 승률",
  },
] as const;

type CardGame = {
  name: string;
  englishName: string;
  tagline: string;
  players: string;
  path: string;
};

/** 게임 카드 하나. Next 라우터가 아닌 일반 링크(<a>)라 누르면 페이지를 통째로 새로 받는다 */
function GameCard({ game, art }: { game: CardGame; art: ReactNode }) {
  return (
    <a
      href={game.path}
      className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 transition hover:border-white/25 hover:bg-white/10"
    >
      <span className="size-16 shrink-0 overflow-hidden rounded-2xl">
        {art}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-bold text-lg">
          {game.name}{" "}
          <span className="font-normal text-sm text-white/50">
            {game.englishName}
          </span>
        </span>
        <span className="break-keep text-sm text-white/70">{game.tagline}</span>
        <span className="text-white/75 text-xs">{game.players}</span>
      </span>
    </a>
  );
}

/**
 * 첫 화면: 게임 목록과 공용 화면. 게임은 등록부(`games/registry.ts`) 순서대로, 따로 빌드한 게임은 그 뒤에 보인다.
 * 휴대폰은 한 줄에 하나, 넓은 화면은 두 줄로 놓는다.
 */
export function GameCenterHome() {
  return (
    <main
      data-game="center"
      className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#020617_70%)] px-4 py-8 text-white"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        <header className="flex flex-col gap-1 text-center">
          <h1 className="font-black text-3xl tracking-tight">{SITE.name}</h1>
          <p className="text-sm text-white/70">누구든 공정하게</p>
        </header>

        <section aria-label="게임" className="grid gap-3 sm:grid-cols-2">
          {GAMES.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              art={<IconArt game={game.id} />}
            />
          ))}
          {LINKED_GAMES.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              art={
                // biome-ignore lint/performance/noImgElement: 정적 내보내기라 next/image 최적화를 쓰지 않는다. 작은 그림 하나다
                <img
                  src={game.icon}
                  alt=""
                  width={64}
                  height={64}
                  className="size-full"
                />
              }
            />
          ))}
        </section>

        <section aria-label="더 보기" className="grid gap-2 sm:grid-cols-3">
          {SHARED_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="flex items-center gap-3 rounded-xl bg-white/5 px-4 py-3 transition hover:bg-white/10 sm:flex-col sm:items-start sm:gap-1"
            >
              <span className="text-xl">{link.icon}</span>
              <span className="flex flex-col">
                <span className="font-semibold text-sm">{link.title}</span>
                <span className="text-white/60 text-xs">{link.detail}</span>
              </span>
            </a>
          ))}
        </section>

        <footer className="flex flex-col gap-1 text-center text-white/75 text-xs">
          <p>
            <MadeWith />
          </p>
          <p>
            붕어빵 톡톡(Copyright (c) 2026 Bang Yongbae,{" "}
            <a
              href="/licenses/bungeo-toktok.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              MIT 라이선스 전문
            </a>
            )
          </p>
        </footer>
      </div>
    </main>
  );
}
