import { type LessonLike, lessonQuizOrders } from "./answer-slots";

/** 브라우저가 쉴 때 일을 하나 하고, 그만두게 하는 함수를 돌려준다 */
export type WhenIdle = (work: () => void) => () => void;

/** 사파리에는 `requestIdleCallback`이 없어 잠시 뒤에 한다 */
const whenIdle: WhenIdle = (work) => {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(work);
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(work, 100);
  return () => clearTimeout(id);
};

/**
 * 단원 목록이나 설명 쪽이 보이는 동안, 미뤄 둔 단원(`lazyLesson`)의 쪽을 쉬는 시간마다 하나씩 만들고 끝에 퀴즈 보기 차례를
 * 정해 둔다. 하지 않으면 첫 퀴즈를 그릴 때 이 일을 한 번에 하느라 화면이 멈춘다(2026-12-22 은하 약 100ms). 다 하기 전에
 * 퀴즈를 열면 남은 일을 그때 하므로 보이는 것은 늘 같다. 그만두게 하는 함수를 돌려준다
 */
export function warmLessons(
  lessons: readonly LessonLike[],
  idle: WhenIdle = whenIdle,
): () => void {
  const works = [
    ...lessons.map((l) => () => void l.steps),
    () => void lessonQuizOrders(lessons),
  ];
  let cancel = () => {};
  const next = (i: number) => {
    const work = works[i];
    if (!work) return;
    cancel = idle(() => {
      work();
      next(i + 1);
    });
  };
  next(0);
  return () => cancel();
}
