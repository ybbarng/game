import { describe, expect, it } from "vitest";

import { findLesson } from "../learn/courses";
import { courseOwner } from "../learn/method-lessons";
import { LESSON_RENAMES } from "../learn/progress";
import { MAP_METHODS } from "../learn/solve-map";
import {
  lessonPath,
  methodPath,
  oldLessonTarget,
  oldMethodTarget,
} from "./learn-paths";

// 강 화면(`LearnApp.findLesson`)과 같은 찾기: 옛 이름도 지금 강으로
const canonical = (id: string) =>
  findLesson(LESSON_RENAMES[id] ?? id)?.lesson.id ?? null;
const isMethod = (id: string) => MAP_METHODS.some((m) => m.id === id);
const owner = (course: string) => courseOwner(course)?.id;

describe("새 주소", () => {
  it("강은 /cube/learn/<id>, 해법 화면은 /cube/methods/<id>", () => {
    expect(lessonPath("333-start")).toBe("/cube/learn/333-start");
    expect(methodPath("cfop")).toBe("/cube/methods/cfop");
  });
});

describe("옛 강 주소 /cube/learn?lesson=", () => {
  it("있는 강은 새 강 주소로 넘어간다", () => {
    expect(oldLessonTarget("?lesson=333-start", canonical)).toBe(
      "/cube/learn/333-start",
    );
  });

  it("옛 이름의 강은 지금 이름의 강 주소로 넘어간다", () => {
    expect(oldLessonTarget("?lesson=333-yellow-cross", canonical)).toBe(
      "/cube/learn/333-ll-cross",
    );
  });

  it("다른 쿼리와 # 뒤는 그대로 붙는다", () => {
    expect(
      oldLessonTarget("?lesson=cfop-cross&records=cubie", canonical, "#top"),
    ).toBe("/cube/learn/cfop-cross?records=cubie#top");
  });

  it("없는 강이나 lesson이 없으면 해법 배우기로 넘어간다", () => {
    expect(oldLessonTarget("?lesson=no-such-lesson", canonical)).toBe(
      "/cube/methods?lesson=no-such-lesson",
    );
    expect(oldLessonTarget("", canonical)).toBe("/cube/methods");
  });
});

describe("옛 해법 화면 주소 /cube/methods?method= · ?m=", () => {
  it("?method=<해법>은 그 해법 화면 주소로, 나머지 쿼리는 그대로", () => {
    expect(oldMethodTarget("?method=cfop&x=roux", isMethod, owner)).toBe(
      "/cube/methods/cfop?x=roux",
    );
  });

  it("?m=<강의>는 그 강의의 주인 해법 화면 주소로", () => {
    expect(oldMethodTarget("?m=333-beginner", isMethod, owner)).toBe(
      "/cube/methods/beginner",
    );
  });

  it("카드가 없는 강의(?m=bld-op)·지도·모르는 해법·첫 화면은 넘기지 않는다", () => {
    expect(oldMethodTarget("?m=bld-op", isMethod, owner)).toBeNull();
    expect(
      oldMethodTarget("?view=map&method=cfop", isMethod, owner),
    ).toBeNull();
    expect(oldMethodTarget("?method=nope", isMethod, owner)).toBeNull();
    expect(oldMethodTarget("", isMethod, owner)).toBeNull();
  });
});
