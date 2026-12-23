import { expect, it, vi } from "vitest";

const work = vi.hoisted(() => ({
  /** 미뤄 만드는 단원 id */
  lazy: [] as string[],
  /** 쪽을 만든 단원 id */
  built: [] as string[],
  /** 한 번만 만드는 값(문제·설명·셈)을 만든 횟수 */
  made: 0,
  /**
   * 불러오는 동안 조사 도우미로 글을 지은 문제·설명 함수(`파일 함수`). `once`를 거치지 않고 만들어도 잡는다. 단원 파일은 모두
   * 이름에 problem·explain·quiz가 든 함수에서 글을 짓는다
   */
  writers: new Set<string>(),
  loading: true,
}));

vi.mock("@/tutorial/lazy-lesson", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/tutorial/lazy-lesson")>();
  const lazyLesson: typeof real.lazyLesson = (head, build) => {
    const { id } = head as unknown as { id: string };
    work.lazy.push(id);
    return real.lazyLesson(head, () => {
      work.built.push(id);
      return build();
    });
  };
  const once: typeof real.once = (make) =>
    real.once(() => {
      work.made++;
      return make();
    });
  return { lazyLesson, once };
});
vi.mock("@/lib/josa", async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  const watched = (f: (...args: unknown[]) => unknown) =>
    function helper(...args: unknown[]) {
      if (work.loading)
        for (const [, name, file] of (new Error().stack ?? "").matchAll(
          /at (\w*(?:problem|explain|quiz)\w*) .*\/galaxy\/(tutorial[\w-]*\.ts)/gi,
        ))
          work.writers.add(`${file} ${name}`);
      return f(...args);
    };
  return Object.fromEntries(
    Object.entries(real).map(([name, f]) => [
      name,
      typeof f === "function" ? watched(f as () => unknown) : f,
    ]),
  );
});

// 은하 첫 화면은 단원 수만, 단원 목록은 제목만 읽는다. 불러올 때 쪽까지 만들면 첫 화면이 멈춘다
it("단원 21개 모두, 불러오고 제목을 읽는 동안에는 쪽을 만들지 않고 쪽을 읽을 때 만든다", async () => {
  const { GALAXY_LESSONS } = await import("./tutorial");
  const ids = GALAXY_LESSONS.map((l) => l.id);
  expect(GALAXY_LESSONS.map((l) => `${l.title} ${l.summary}`)).toHaveLength(21);
  work.loading = false;

  expect([...work.lazy].sort(), "미뤄 만드는 단원").toEqual([...ids].sort());
  expect(work.built, "불러올 때 쪽을 만든 단원").toEqual([]);
  expect(work.made, "불러올 때 만든 문제·설명·셈").toBe(0);
  expect([...work.writers], "불러올 때 문제·설명을 만든 함수").toEqual([]);

  work.loading = true;
  for (const l of GALAXY_LESSONS) expect(l.steps.length).toBeGreaterThan(0);
  expect(work.built).toEqual(ids);
  // 위의 「만든 함수」 검사가 문제·설명을 따로 둔 단원 파일 열 개와 별 견주기 풀이가 있는 `tutorial.ts`를 모두 보는지
  expect(new Set([...work.writers].map((w) => w.split(" ")[0])).size).toBe(11);
});
