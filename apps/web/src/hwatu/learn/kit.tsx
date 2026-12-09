"use client";

import type { TutorialKit } from "@/components/tutorial/kit";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { useGostopTutorialProgress } from "@/gostop/progress";
import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { cn } from "@/lib/cn";
import { useMinhwatuTutorialProgress } from "@/minhwatu/progress";
import { useNyrongppongTutorialProgress } from "@/nyrongppong/progress";
import type { TutorialProgressStore } from "@/tutorial/progress";

import {
  CARD_LESSON_IDS,
  type CardLesson,
  type HwatuPicture,
} from "./card-lessons";

/*
 * 화투패 익히기 단원을 세 게임 배우기에 잇는다(docs/60-curriculum-gostop.md 5절 1 추천안).
 * 단원은 한 곳(card-lessons.ts)에 두고 세 게임 배우기 목록 맨 앞에 같은 단원을 보인다.
 * 마친 기록은 단원을 연 게임의 진행 기록에 남고(통계도 그 게임으로 잡힌다), 목록은 세 게임 가운데 어디서든 마친 단원을 마친 것으로 보인다.
 */

/** 미션이 없어 판 화면·사건·행동은 쓰지 않는다 */
export type CardTutorial = TutorialKit<unknown, unknown, HwatuPicture, unknown>;

/** 카드 그림: 줄마다 이름과 카드. 퀴즈 그림(`secret`)은 화면 읽기 이름에 카드 이름(답)을 넣지 않는다 */
export function HwatuPictureView({ scenario }: { scenario: HwatuPicture }) {
  return (
    <div
      data-hwatu-picture
      className="mx-auto flex w-full flex-col gap-2 rounded-2xl bg-[#0a3622] p-3"
    >
      {scenario.rows.map((row, r) => {
        // 한 그림 안의 카드는 같은 크기로(한 장뿐인 줄이 특별해 보이지 않게). 가장 긴 줄이 짧으면(퀴즈 카드 한두 장)
        // 그림을 알아보게 크게, 길면 휴대폰 폭에 들게 작게
        const most = Math.max(...scenario.rows.map((x) => x.cards.length));
        const width = most <= 2 ? 64 : most <= 4 ? 48 : most <= 6 ? 40 : 30;
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: 줄은 차례가 바뀌지 않는다
            key={r}
            className={cn(
              "flex items-center gap-2",
              !row.label && "justify-center",
            )}
          >
            {row.label && (
              <span className="w-16 shrink-0 text-xs opacity-80">
                {row.label}
              </span>
            )}
            <div className="flex flex-wrap gap-1.5">
              {row.cards.map((card) => (
                <span
                  key={card.id}
                  className="flex flex-col items-center gap-0.5"
                  data-picture-card={card.id}
                  {...(card.tag ? { "data-tag": card.tag } : {})}
                >
                  <HwatuCardView
                    id={card.id}
                    width={width}
                    hideMonth={card.hideMonth === true}
                    {...(scenario.secret
                      ? { label: card.tag ? `카드 ${card.tag}` : "카드" }
                      : {})}
                  />
                  {card.tag && (
                    <span className="font-bold text-amber-200 text-sm">
                      {card.tag}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const noMission = () => {};

/** 게임 배우기 하나에 붙이는 화투패 익히기. 진행 기록·배경은 그 게임 것을 쓴다(미션은 없다) */
export function cardTutorial(
  game: { progress: TutorialProgressStore; background: string },
  lessons: readonly CardLesson[],
): CardTutorial {
  return {
    title: "화투패 익히기",
    background: game.background,
    lessons,
    progress: game.progress,
    glossary: false,
    startMission: noMission,
    subscribe: () => noMission,
    Scene: HwatuPictureView,
    Table: () => null,
  };
}

/** 세 게임 가운데 어디서든 마친 화투패 익히기 단원 */
export function useCardLessonsDone(): string[] {
  const gostop = useGostopTutorialProgress((s) => s.completed);
  const minhwatu = useMinhwatuTutorialProgress((s) => s.completed);
  const nyrongppong = useNyrongppongTutorialProgress((s) => s.completed);
  return [...new Set([...gostop, ...minhwatu, ...nyrongppong])].filter((id) =>
    CARD_LESSON_IDS.has(id),
  );
}

/** 게임 첫 화면 「배우기」 칸의 마친 단원 수와 전체 단원 수(화투패 익히기 포함) */
export function useHwatuLearned(
  cards: CardTutorial,
  game: { progress: TutorialProgressStore; lessons: readonly { id: string }[] },
): { learned: number; total: number } {
  const own = game.progress((s) => s.completed);
  const done = useCardLessonsDone();
  const ids = [...cards.lessons, ...game.lessons].map((l) => l.id);
  const finished = new Set([...own, ...done]);
  return {
    learned: ids.filter((id) => finished.has(id)).length,
    total: ids.length,
  };
}

/** 화투 게임 배우기 목록: 화투패 익히기 단원을 맨 앞에 둔다 */
export function HwatuTutorialHome<View, Event, Scenario, Action>({
  tutorial,
  cards,
  onOpen,
  onBack,
}: {
  tutorial: TutorialKit<View, Event, Scenario, Action>;
  cards: CardTutorial;
  onOpen: (lessonId: string) => void;
  onBack: () => void;
}) {
  const done = useCardLessonsDone();
  return (
    <TutorialHome
      tutorial={tutorial}
      lead={{ lessons: cards.lessons, completed: done }}
      onOpen={onOpen}
      onBack={onBack}
    />
  );
}

/** 단원 하나: 화투패 익히기 단원이면 그 묶음으로, 아니면 게임 배우기로 연다 */
export function HwatuLessonPlayer<View, Event, Scenario, Action>({
  tutorial,
  cards,
  lessonId,
  onExit,
}: {
  tutorial: TutorialKit<View, Event, Scenario, Action>;
  cards: CardTutorial;
  lessonId: string;
  onExit: () => void;
}) {
  if (cards.lessons.some((l) => l.id === lessonId))
    return (
      <LessonPlayer tutorial={cards} lessonId={lessonId} onExit={onExit} />
    );
  return (
    <LessonPlayer tutorial={tutorial} lessonId={lessonId} onExit={onExit} />
  );
}
