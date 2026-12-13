import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { hydrateAfterFirstPaint } from "@/lib/persist-hydration";
import { type GameId, track } from "@/stats/track";

export interface TutorialProgress {
  /** 끝낸 단원 id */
  completed: string[];
  /**
   * 안 마친 단원에서 마지막으로 본 쪽 번호(0부터, 단원 id → 번호, 2026-12-13 더함). 단원을 다시 열면 이 쪽부터 잇는다.
   * 옛 기록에는 없어 빈 값으로 읽히고, 모양이 틀린 값은 `resumeStep`이 버린다. 단원을 마치면 지운다
   */
  resume: Record<string, number>;
  complete(id: string): void;
  /** 안 마친 단원에서 지금 본 쪽 번호를 남긴다 */
  saveStep(id: string, step: number): void;
  reset(): void;
}

/** 저장된 쪽 번호가 쓸 만한가(0 이상의 정수) */
const validStep = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;

/**
 * 단원을 다시 열 쪽 번호: 마친 단원은 처음부터(0), 안 마친 단원은 남긴 쪽이 단원 안이면 그 쪽, 아니면 0.
 * 쪽 번호만 남기므로 퀴즈·미션 쪽은 답하기 전 처음 상태로 열린다(큐브 강 `cube/learn/progress.ts` `resumeStep`과 같은 셈)
 */
export function resumeStep(
  progress: Pick<TutorialProgress, "completed" | "resume">,
  lessonId: string,
  stepCount: number,
): number {
  if (progress.completed.includes(lessonId)) return 0;
  const resume: unknown = progress.resume;
  if (typeof resume !== "object" || resume === null) return 0;
  const at: unknown = (resume as Record<string, unknown>)[lessonId];
  return validStep(at) && at < stepCount ? at : 0;
}

/** 저장소에서 읽은 `resume`에서 쓸 만한 쪽 번호만 남긴다(옛 기록에는 없다) */
function cleanResume(value: unknown): Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, step]) => validStep(step) && step > 0),
  );
}

/** `resume`에서 단원 하나를 뺀 것(없으면 그대로) */
function withoutResume(
  resume: Record<string, number>,
  id: string,
): Record<string, number> {
  if (!(id in resume)) return resume;
  const { [id]: _gone, ...rest } = resume;
  return rest;
}

/** 튜토리얼 진행 기록. 이 브라우저에만 남는다. 게임마다 저장 이름을 달리 한다 */
export function createTutorialProgress(name: string) {
  // 저장 이름이 `<게임>-tutorial`이다. 통계에 게임 이름으로 쓴다.
  const game = name.replace(/-tutorial$/, "") as GameId;
  const store = create<TutorialProgress>()(
    persist(
      (set) => ({
        completed: [],
        resume: {},
        complete: (id) =>
          set((s) => {
            const first = !s.completed.includes(id);
            track("lesson-finish", { game, lesson: id, first });
            return {
              completed: first ? [...s.completed, id] : s.completed,
              resume: withoutResume(s.resume, id),
            };
          }),
        saveStep: (id, step) =>
          set((s) => {
            if (s.completed.includes(id) || !validStep(step)) return {};
            // 첫 쪽은 남기지 않는다(남기지 않아도 처음부터 연다)
            if (step === 0) return { resume: withoutResume(s.resume, id) };
            if (s.resume[id] === step) return {};
            return { resume: { ...s.resume, [id]: step } };
          }),
        reset: () => set({ completed: [], resume: {} }),
      }),
      {
        name,
        storage: createJSONStorage(() => localStorage),
        // 옛 기록(`completed`만 있음)은 `resume`이 없어 빈 값으로, 모양이 틀린 쪽 번호는 버리고 읽는다
        merge: (persisted, current) => {
          const saved = (persisted ?? {}) as Partial<TutorialProgress>;
          return { ...current, ...saved, resume: cleanResume(saved.resume) };
        },
        // 미리 그려 둔 HTML과 첫 화면이 같아야 하므로 저장값은 첫 그리기 뒤에 읽는다(StoreHydration).
        skipHydration: true,
      },
    ),
  );
  return hydrateAfterFirstPaint(Object.assign(store, { game }));
}

export type TutorialProgressStore = ReturnType<typeof createTutorialProgress>;

/** 마이티 튜토리얼 진행 기록 */
export const useTutorialProgress = createTutorialProgress("mighty-tutorial");

/** 하트 튜토리얼 진행 기록 */
export const useHeartsTutorialProgress =
  createTutorialProgress("hearts-tutorial");

/** 마친 단원, 다음에 할 단원(눈에 띄게), 그 밖의 안 마친 단원 */
export type LessonState = "done" | "next" | "open";

/**
 * 단원은 잠그지 않는다. 규칙을 대충 아는 사람이 이 사이트만의 규칙 단원으로 바로 갈 수 있게 아무 단원이나 연다
 * (고정 규칙 1절, 2026-12-06). 안 마친 단원 가운데 맨 앞 하나만 다음에 할 단원으로 눈에 띄게 둔다.
 */
export function lessonStates(
  lessons: readonly { id: string }[],
  completed: readonly string[],
): LessonState[] {
  let nextGiven = false;
  return lessons.map((lesson) => {
    if (completed.includes(lesson.id)) return "done";
    if (!nextGiven) {
      nextGiven = true;
      return "next";
    }
    return "open";
  });
}

/** 오목 튜토리얼 진행 기록 */
export const useOmokTutorialProgress = createTutorialProgress("omok-tutorial");

/** 장기 튜토리얼 진행 기록 */
export const useJanggiTutorialProgress =
  createTutorialProgress("janggi-tutorial");

/** 원카드 튜토리얼 진행 기록 */
export const useOnecardTutorialProgress =
  createTutorialProgress("onecard-tutorial");
