"use client";

import { KeepJosa } from "@/components/KeepJosa";
import type { TutorialKit } from "@/components/tutorial/kit";
import { LessonPlayer } from "@/components/tutorial/LessonPlayer";
import { TutorialHome } from "@/components/tutorial/TutorialHome";
import { HwatuCardView } from "@/hwatu/components/HwatuCard";
import { cn } from "@/lib/cn";
import type { TutorialProgressStore } from "@/tutorial/progress";

import type { CardLesson, HwatuPicture } from "./card-lessons";
import { CARD_LESSON_IDS } from "./ids";

/*
 * 화투패 익히기 단원을 세 게임 배우기에 잇는다(docs/60-curriculum-gostop.md 5절 1 추천안).
 * 단원은 한 곳(card-lessons.ts·hand-lessons.ts)에 두고 세 게임 배우기 목록 맨 앞에 같은 단원을 보인다.
 * 마친 기록은 단원을 연 게임의 진행 기록에 남고(통계도 그 게임으로 잡힌다), 목록은 함께 보는 진행 기록(`shared`) 가운데
 * 어디서든 마친 단원을 마친 것으로 보인다. 단원 글은 처음 쓸 때(`lessons`를 처음 읽을 때) 만든다.
 */

/** 미션이 없어 판 화면·사건·행동은 쓰지 않는다 */
export type CardTutorial = TutorialKit<unknown, unknown, HwatuPicture, unknown>;

/** 게임 하나에 붙인 화투패 익히기: 단원 id(글을 만들지 않고 셀 때)와 진도를 함께 보는 진행 기록 */
export type CardKit = CardTutorial & {
  ids: readonly string[];
  shared: readonly TutorialProgressStore[];
};

/** 한 그림 안 카드 너비: 같은 그림은 모두 같은 크기로(한 장뿐인 줄이 특별해 보이지 않게) */
export function pictureCardWidth(picture: HwatuPicture): number {
  const most = Math.max(...picture.rows.map((x) => x.cards.length));
  // 줄 이름이 없는 그림(고르기 퀴즈)은 이름 칸만큼 넓게 쓴다
  const labeled = picture.rows.some((x) => x.label);
  if (most <= 2) return 64;
  if (labeled) return most <= 4 ? 48 : most <= 6 ? 40 : 30;
  // 375px 휴대폰에서 한 줄에 들게(다섯 장 48px, 여섯 장 40px)
  return most <= 4 ? 56 : most <= 5 ? 48 : most <= 6 ? 40 : 30;
}

/** 카드 그림: 줄마다 이름과 카드. 퀴즈 그림(`secret`)은 화면 읽기 이름에 카드 이름(답)을 넣지 않는다 */
export function HwatuPictureView({ scenario }: { scenario: HwatuPicture }) {
  const width = pictureCardWidth(scenario);
  return (
    <div
      data-hwatu-picture
      className="mx-auto flex w-full flex-col gap-2 rounded-2xl bg-[#0a3622] p-3"
    >
      {scenario.caption && (
        <p
          data-picture-caption
          className="text-center font-semibold text-amber-200 text-xs"
        >
          <KeepJosa text={scenario.caption} />
        </p>
      )}
      {scenario.rows.map((row, r) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: 줄은 차례가 바뀌지 않는다
          key={r}
          className={cn(
            "flex items-center gap-2",
            !row.label && "justify-center",
          )}
        >
          {row.label && (
            <span
              data-picture-row-label
              className="w-16 shrink-0 text-xs opacity-80"
            >
              {row.label}
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {/* 카드가 없는 줄(정산 그림의 진 사람 광 등)은 빈 줄이 아니라 없다고 적는다 */}
            {row.cards.length === 0 && (
              <span data-picture-empty className="text-xs opacity-60">
                없음
              </span>
            )}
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
      ))}
    </div>
  );
}

const noMission = () => {};

/**
 * 게임 배우기 하나에 붙이는 화투패 익히기. 진행 기록·배경은 그 게임 것을 쓴다(미션은 없다).
 * `lessons`는 처음 읽을 때 한 번 만든다(퀴즈 정답 셈이 화면을 불러오는 순간 돌지 않게)
 */
export function cardTutorial(
  game: { progress: TutorialProgressStore; background: string },
  cards: {
    ids: readonly string[];
    lessons: () => readonly CardLesson[];
    shared: readonly TutorialProgressStore[];
  },
): CardKit {
  return {
    title: "화투패 익히기",
    background: game.background,
    get lessons() {
      return cards.lessons();
    },
    ids: cards.ids,
    shared: cards.shared,
    progress: game.progress,
    glossary: false,
    startMission: noMission,
    subscribe: () => noMission,
    Scene: HwatuPictureView,
    Table: () => null,
  };
}

/** 함께 보는 진행 기록 가운데 어디서든 마친 화투패 익히기 단원 */
export function useCardLessonsDone(cards: CardKit): string[] {
  // 진행 기록 목록은 게임마다 정해져 있어 그리는 동안 바뀌지 않는다(훅 차례가 늘 같다)
  const completed = cards.shared.map((store) => store((s) => s.completed));
  return [...new Set(completed.flat())].filter((id) => CARD_LESSON_IDS.has(id));
}

/** 게임 첫 화면 「배우기」 칸의 마친 단원 수와 전체 단원 수(화투패 익히기 포함). 단원 글은 만들지 않는다 */
export function useHwatuLearned(
  cards: CardKit,
  game: { progress: TutorialProgressStore; lessons: readonly { id: string }[] },
): { learned: number; total: number } {
  const own = game.progress((s) => s.completed);
  const done = useCardLessonsDone(cards);
  const ids = [...cards.ids, ...game.lessons.map((l) => l.id)];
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
  cards: CardKit;
  onOpen: (lessonId: string) => void;
  onBack: () => void;
}) {
  const done = useCardLessonsDone(cards);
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
  cards: CardKit;
  lessonId: string;
  onExit: () => void;
}) {
  const done = useCardLessonsDone(cards);
  if (cards.ids.includes(lessonId))
    return (
      // 중간 쪽은 단원을 연 게임의 진행 기록에 남는다. 세 게임 어디에서든 마쳤으면 처음부터 연다
      <LessonPlayer
        tutorial={cards}
        lessonId={lessonId}
        onExit={onExit}
        finishedAnywhere={done.includes(lessonId)}
      />
    );
  return (
    <LessonPlayer tutorial={tutorial} lessonId={lessonId} onExit={onExit} />
  );
}
