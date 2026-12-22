// 강의 이름과 강 이름(id 포함)만 담은 가벼운 목록. 강 글까지 든 `learn/courses`는 불러오는 것만으로 화면이 멈춰(2026-12-22 잰 값
// 약 70ms) 첫 화면처럼 이름만 필요한 곳은 이것을 쓴다.
// 자료(course-lines.json)는 `COURSES`에서 만든 것이라 손으로 고치지 않는다. 강의를 바꾸면 course-lines.test.ts가 실패하고,
// 그때 다시 쓰는 명령을 알려 준다.
import lines from "./course-lines.json" with { type: "json" };

export interface LessonLine {
  id: string;
  title: string;
}

export interface CourseLine {
  id: string;
  title: string;
  /** 크기 붙인 해법 이름(`courseMethod(course).name`). 해법이 아닌 강의는 없다 */
  method?: string;
  /** 바로 뒤에 이어 읽는 강의 id(`Course.continues`) */
  continues?: string;
  lessons: LessonLine[];
}

/** 모든 강의(`COURSES`와 같은 차례) */
export const COURSE_LINES: readonly CourseLine[] = lines;
