// @vitest-environment node
// 윷 배우기 「말 길 모두 보기」·「모은 결과 쓰는 차례」 퀴즈(tutorial-paths.ts)를 엔진으로 다시 확인한다.
import {
  BACK_MO,
  CENTER,
  createYutScenario,
  DONE,
  defaultPrevPoint,
  HOME,
  isBonusThrow,
  JJI_MO,
  MO,
  POINT_XY,
  type Position,
  STANDARD_RULES,
  START,
  step,
  type ThrowValue,
  travel,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { YUT_LESSONS, type YutScene } from "./tutorial";
import {
  BONUS_ORDER_QUIZZES,
  HOME_ORDER_QUIZZES,
  HOME_PATH_QUIZZES,
  type Outcome,
  outcomeOfOption,
  type PathQuiz,
  playUses,
  pointLabel,
  SHORTCUT_PATH_QUIZZES,
} from "./tutorial-paths";

const VALUES: ThrowValue[] = [1, 2, 3, 4, 5, -1];
const PATH_QUIZZES: PathQuiz[] = [
  ...SHORTCUT_PATH_QUIZZES,
  ...HOME_PATH_QUIZZES,
];
const ORDER_QUIZZES = [...BONUS_ORDER_QUIZZES, ...HOME_ORDER_QUIZZES];

const key = (p: Position) => `${p.point}|${p.trail.join(",")}`;

/** 판에 없는 말에서 결과 여섯을 되풀이해 닿는 모든 자리(지나온 길까지) */
function reachable(): Map<string, Position> {
  const start: Position = { point: HOME, trail: [] };
  const seen = new Map([[key(start), start]]);
  const queue = [start];
  while (queue.length > 0) {
    const pos = queue.shift() as Position;
    for (const v of VALUES) {
      const moved = travel(pos, v, STANDARD_RULES.landOnHome);
      if (!moved || moved.finished) continue;
      if (seen.has(key(moved.to))) continue;
      seen.set(key(moved.to), moved.to);
      queue.push(moved.to);
    }
  }
  return seen;
}
const REACHABLE = reachable();

/** 출발·도착 구역(docs/60 「말 길 묶음 예순하나」의 열한 구역 + 남) */
function zone(point: number): string {
  if (point === HOME) return "판에 없음";
  if (point === DONE) return "남";
  if (point === START) return "참먹이";
  if (point === MO) return "모";
  if (point === BACK_MO) return "뒷모";
  if (point === JJI_MO) return "찌모";
  if (point === CENTER) return "방";
  if (point === 20 || point === 21) return "모 지름길 방 앞";
  if (point === 23 || point === 24) return "모 지름길 방 뒤";
  if (point === 25 || point === 26) return "뒷모 지름길 방 앞";
  if (point === 27 || point === 28) return "뒷모 지름길 방 뒤";
  return "바깥 길";
}

const BIG = [MO, BACK_MO, JJI_MO, CENTER];

/** 묶음: 출발 구역, 지나간 모서리·방(방은 지난 뒤 간 쪽), 멈춘 곳(빽도는 도착한 곳), 버림 */
function group(pos: Position, value: ThrowValue): string {
  const moved = travel(pos, value, STANDARD_RULES.landOnHome);
  if (!moved) return `${zone(pos.point)} · ${value} · 버림`;
  if (value === -1)
    return `${zone(pos.point)} · 빽도 → ${zone(moved.to.point)}`;
  const passed = moved.path
    .slice(0, -1)
    .flatMap((p, i) =>
      !BIG.includes(p)
        ? []
        : [p === CENTER ? `방→${zone(moved.path[i + 1] as number)}` : zone(p)],
    );
  const landing = moved.finished ? "남" : zone(moved.to.point);
  return `${zone(pos.point)} · [${passed.join(",")}] → ${landing}`;
}

/** 시험이 따로 정한 결과(엔진 travel 그대로, 판에 말이 없으면 빽도는 버림) */
function expected(from: Position, value: ThrowValue): Outcome {
  const moved = travel(from, value, STANDARD_RULES.landOnHome);
  if (!moved) return { kind: "discard" };
  return moved.finished
    ? { kind: "done" }
    : { kind: "point", point: moved.to.point };
}

const xy = (p: number) => POINT_XY[p] as { x: number; y: number };
/** 판 선을 따라 한 칸 거리(바깥 0.2, 대각선 √2/6) */
function isOneStep(a: number, b: number): boolean {
  const d = Math.hypot(xy(a).x - xy(b).x, xy(a).y - xy(b).y);
  return Math.abs(d - 0.2) < 1e-9 || Math.abs(d - Math.SQRT2 / 6) < 1e-9;
}
const isDiagonal = (a: number, b: number) =>
  Math.abs(xy(a).x - xy(b).x) > 1e-9 && Math.abs(xy(a).y - xy(b).y) > 1e-9;

describe("말 길 모두 보기: 모든 자리 × 모든 결과", () => {
  const all = new Set<string>();
  for (const pos of REACHABLE.values())
    for (const v of VALUES) all.add(group(pos, v));

  it("판에 없는 말에서 닿는 자리는 (자리, 바로 앞 점)으로 52가지다", () => {
    const states = new Set(
      [...REACHABLE.values()].map((p) => `${p.point}|${p.trail.at(-1)}`),
    );
    expect(states.size).toBe(52);
  });

  it("묶음은 61이다(docs/60 「말 길 묶음 예순하나」)", () => {
    expect(all.size).toBe(61);
  });

  it("문제 61이 묶음을 하나씩, 빠짐없이 덮는다", () => {
    const covered = PATH_QUIZZES.map((q) => group(q.from, q.spec.value));
    expect(covered).toHaveLength(61);
    expect(new Set(covered).size).toBe(61);
    expect([...covered].sort()).toEqual([...all].sort());
  });

  it("문제의 출발 자리는 실제 판에서 닿는 자리다(지나온 길까지)", () => {
    for (const q of PATH_QUIZZES)
      expect(REACHABLE.has(key(q.from)), key(q.from)).toBe(true);
  });
});

describe("말 길 문제의 보기와 정답", () => {
  it.each(PATH_QUIZZES.map((q) => [q.quiz.question, q] as const))(
    "%s",
    (_q, { from, spec, quiz, scene }) => {
      const answer = expected(from, spec.value);
      const outcomes = quiz.options.map((o) => outcomeOfOption(scene, o));
      // 보기마다 가리키는 곳이 있고, 정답 번호의 보기만 엔진이 정한 곳이다
      expect(outcomes.every((o) => o !== null)).toBe(true);
      expect(outcomes[quiz.answer]).toEqual(answer);
      expect(
        outcomes.filter((o) => JSON.stringify(o) === JSON.stringify(answer)),
      ).toHaveLength(1);
      expect(quiz.options.length).toBeGreaterThanOrEqual(3);
      // 표시는 말이 선 칸에 붙지 않고, 글자가 겹치지 않는다
      const marks = scene.marks ?? [];
      expect(marks.some((m) => m.point === from.point)).toBe(false);
      expect(new Set(marks.map((m) => m.label)).size).toBe(marks.length);
      expect(new Set(marks.map((m) => m.point)).size).toBe(marks.length);
    },
  );

  it("정답 글자가 한 자리에 몰리지 않는다(가·나·다·라 어느 것도 정답의 40%를 넘지 않는다)", () => {
    const letters = PATH_QUIZZES.map(
      ({ quiz }) => quiz.options[quiz.answer] as string,
    ).filter((o) => o.length === 1);
    for (const letter of ["가", "나", "다", "라"])
      expect(
        letters.filter((l) => l === letter).length / letters.length,
      ).toBeLessThan(0.4);
  });

  it("참먹이에 정확히 서는 문제는 「판에서 나요」를 보기로 둬 서는 것과 나는 것을 가른다", () => {
    const onStart = PATH_QUIZZES.filter(
      (q) =>
        q.outcome.kind === "point" &&
        q.outcome.point === START &&
        q.spec.value > 0,
    );
    expect(onStart.length).toBeGreaterThan(0);
    for (const q of onStart) expect(q.quiz.options).toContain("판에서 나요");
  });
});

describe("해설에 쓴 사실을 판에서 다시 센다", () => {
  const forward = PATH_QUIZZES.filter(
    (q) => q.spec.value > 0 && q.from.point !== START,
  );

  it.each(forward.map((q) => [q.quiz.question, q] as const))(
    "%s",
    (_q, { from, spec, quiz, path }) => {
      const moved = travel(from, spec.value, false);
      expect(moved?.path).toEqual(path);
      // 한 걸음씩 판 선을 따라 이웃 점으로 간다(판에 없는 말은 참먹이에서 나간다)
      const begin = from.point === HOME ? START : from.point;
      const steps = [begin, ...path];
      for (let i = 1; i < steps.length; i++)
        expect(
          isOneStep(steps[i - 1] as number, steps[i] as number),
          `${steps[i - 1]}→${steps[i]}`,
        ).toBe(true);
      // 몇 칸: 걸음 수가 결과 칸 수와 같다(지나서 나면 참먹이까지에서 끊긴다)
      if (moved?.finished) {
        expect(path.at(-1)).toBe(START);
        expect(path.length).toBeLessThan(spec.value);
        expect(quiz.explain).toContain(`${spec.value}칸이라 참먹이를 지나`);
      } else {
        expect(path).toHaveLength(spec.value);
        expect(quiz.explain).toContain(`${spec.value}칸 가서`);
        const to = path.at(-1) as number;
        expect(quiz.explain).toContain(
          to === START ? "참먹이에 정확히 서요" : `${pointLabel(to)}에 서요`,
        );
      }
      // 멈춰 있던 모·뒷모에서는 첫걸음이 대각선(지름길)이고, 해설이 꺾는다고 말한다
      const firstTurn = isDiagonal(begin, path[0] as number);
      if (from.point === MO || from.point === BACK_MO) {
        expect(firstTurn).toBe(true);
        expect(quiz.explain).toContain("첫걸음부터 지름길로 꺾어요");
      } else if (from.point === CENTER) {
        expect(path[0]).toBe(27);
        expect(quiz.explain).toContain("참먹이 쪽 지름길로 꺾어요");
      } else expect(quiz.explain).not.toContain("첫걸음부터");
      // 지나가기만 한 모·뒷모는 꺾지 않고(다음 걸음이 바깥 선), 방은 곧게 지나간다
      for (let i = 1; i < steps.length - 1; i++) {
        const a = steps[i - 1] as number;
        const p = steps[i] as number;
        const b = steps[i + 1] as number;
        if (p === MO || p === BACK_MO) {
          expect(isDiagonal(p, b)).toBe(false);
          expect(quiz.explain).toContain(
            `${pointLabel(p)}은 지나가기만 해서 꺾지 않고`,
          );
        }
        if (p === CENTER) {
          const cross =
            (xy(p).x - xy(a).x) * (xy(b).y - xy(p).y) -
            (xy(p).y - xy(a).y) * (xy(b).x - xy(p).x);
          expect(Math.abs(cross)).toBeLessThan(1e-9);
          expect(quiz.explain).toContain(
            `대각선을 따라 ${b === 27 ? "참먹이" : "찌모"} 쪽으로`,
          );
        }
      }
      // 「다음에는 지름길로 가요」: 거기서 한 칸 가면 대각선이다
      if (quiz.explain.includes("다음에는 지름길로")) {
        const to = moved?.to as Position;
        const next = travel(to, 1, false);
        expect(isDiagonal(to.point, next?.path[0] as number)).toBe(true);
      }
    },
  );

  it.each(
    PATH_QUIZZES.filter(
      (q) => q.spec.value === -1 && q.from.point !== HOME,
    ).map((q) => [q.quiz.question, q] as const),
  )("%s", (_q, { from, quiz }) => {
    const moved = travel(from, -1, false);
    const to = moved?.to.point as number;
    // 빽도는 지나온 길(없으면 판의 한 칸 뒤)로, 판 선을 따라 이웃 점이다
    expect(to).toBe(from.trail.at(-1) ?? defaultPrevPoint(from.point));
    expect(isOneStep(from.point, to)).toBe(true);
    expect(quiz.explain).toContain(`${pointLabel(to)}에 서요`);
    if (quiz.explain.includes("다음에는 지름길로")) {
      const next = travel(moved?.to as Position, 1, false);
      expect(isDiagonal(to, next?.path[0] as number)).toBe(true);
    }
  });
});

/** 장면을 엔진 상태로(배우기 화면과 같다) */
const stateOf = (scene: YutScene) =>
  createYutScenario({
    rules: STANDARD_RULES,
    pieces: scene.pieces,
    ...(scene.pending ? { pending: scene.pending } : {}),
    ...(scene.throwsLeft !== undefined ? { throwsLeft: scene.throwsLeft } : {}),
  });

describe("모은 결과 쓰는 차례", () => {
  it("문제가 10이다(한 번 더 6, 빽도와 나기 4)", () => {
    expect(BONUS_ORDER_QUIZZES).toHaveLength(6);
    expect(HOME_ORDER_QUIZZES).toHaveLength(4);
  });

  it("모은 결과는 윷·모로 더 던져 모은 꼴이다(윷·모가 아닌 결과는 하나뿐)", () => {
    for (const { spec } of ORDER_QUIZZES) {
      const pending = spec.scene.pending ?? [];
      expect(pending.length).toBeGreaterThanOrEqual(2);
      expect(pending.filter((v) => !isBonusThrow(v)).length).toBe(1);
    }
  });

  /** 시험이 따로 써 본다: 장면의 말 번호 순서로 놓인 말에 결과를 차례로 */
  function play(scene: YutScene, uses: { value: ThrowValue; at: number }[]) {
    let state = stateOf(scene);
    const order = scene.pieces.map((p) =>
      state.pieces.findIndex((q) => q.side === p.side && q.point === p.point),
    );
    for (const u of uses) {
      const from = state.pieces[order[u.at] as number]?.point as number;
      const r = step(state, 0, { type: "move", value: u.value, from });
      if (!r.ok) return null;
      state = r.state;
    }
    return order.map((i) => state.pieces[i]?.point);
  }

  it("「어디에 서나」 정답은 엔진으로 써 본 곳이다", () => {
    const where = ORDER_QUIZZES.filter((q) => q.spec.where);
    expect(where).toHaveLength(3);
    for (const { spec, quiz } of where) {
      const uses = (spec.where?.uses ?? []).map((u) => ({
        value: u.value,
        at: u.piece as number,
      }));
      const end = play(spec.scene, uses)?.[0] as number;
      expect(
        outcomeOfOption(
          quiz.scene as YutScene,
          quiz.options[quiz.answer] as string,
        ),
      ).toEqual(
        end === DONE ? { kind: "done" } : { kind: "point", point: end },
      );
    }
  });

  it("손으로 센 정답과 같다", () => {
    const answers = ORDER_QUIZZES.map(({ quiz }) => quiz.options[quiz.answer]);
    // 6번 칸: 윷으로 뒷모 칸에 멈춰 걸로 꺾어 방 / 걸로 9번 칸, 윷으로 13번 칸
    const marks = ORDER_QUIZZES.map(({ quiz }) => quiz.scene?.marks ?? []);
    const pointOf = (i: number) =>
      marks[i]?.find((m) => m.label === answers[i])?.point;
    expect(pointOf(0)).toBe(CENTER);
    expect(pointOf(1)).toBe(13);
    expect(answers.slice(2, 6)).toEqual([
      "개를 먼저 써요",
      "어느 차례든 꺾지 못해요",
      "가 말에 윷, 나 말에 걸",
      "가 말에 윷, 나 말에 개",
    ]);
    expect(answers.slice(6, 9)).toEqual([
      "가 말에 윷, 나 말에 걸",
      "빽도를 먼저 써요",
      "윷으로 새 말을 낸 뒤 그 말에 빽도",
    ]);
    // 빽도로 모 칸에 멈췄다가 윷으로 꺾어 방을 지나 찌모 쪽 첫 칸
    expect(pointOf(9)).toBe(23);
  });

  it("고르는 문제는 정답 보기 하나만 조건을 채운다(보기마다 엔진으로 다시 써 본다)", () => {
    const choose = ORDER_QUIZZES.filter((q) => q.spec.choose);
    expect(choose).toHaveLength(7);
    for (const { spec, quiz } of choose) {
      const { options, goal } = spec.choose as NonNullable<typeof spec.choose>;
      expect(new Set(quiz.options).size).toBe(quiz.options.length);
      // 차례가 적힌 보기마다 써 보고 조건을 채우는지
      const met = options.map((o) => {
        if (!("uses" in o)) return null;
        const p = playUses(spec.scene, o.uses);
        return p.error === null && goal(p);
      });
      const tried = met.filter((m) => m !== null);
      const metCount = tried.filter(Boolean).length;
      // 화면 보기 차례는 공용 셈이 정한다: 정답 보기 글로 자료의 보기를 찾는다
      const at = options.findIndex(
        (o) => o.label === quiz.options[quiz.answer],
      );
      const answer = options[at];
      expect(answer).toBeDefined();
      if (answer && "all" in answer) expect(metCount).toBe(tried.length);
      else if (answer && "none" in answer) expect(metCount).toBe(0);
      else {
        expect(metCount).toBe(1);
        expect(met[at]).toBe(true);
      }
    }
  });

  it("해설은 써 본 길이 지나가기만 한 모 칸·뒷모 칸을 꺾지 않는다고 밝힌다", () => {
    let checked = 0;
    for (const { spec, quiz } of ORDER_QUIZZES) {
      const plays = spec.where
        ? [playUses(spec.scene, spec.where.uses)]
        : (spec.choose?.options ?? []).flatMap((o) =>
            "uses" in o ? [playUses(spec.scene, o.uses)] : [],
          );
      for (const p of plays)
        for (const m of p.moves)
          for (const point of m.path.slice(0, -1))
            if (point === MO || point === BACK_MO) {
              checked += 1;
              expect(quiz.explain).toContain(
                `${pointLabel(point)}은 지나가기만 해서 꺾지 않아요.`,
              );
            }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("문제 글 말투", () => {
  it("질문과 해설은 해요체 문장으로 끝난다(study/tone.ts 판정)", () => {
    const quizzes = [...PATH_QUIZZES, ...ORDER_QUIZZES].map((q) => q.quiz);
    expect(
      toneProblems(quizzes.flatMap((q) => [q.question, q.explain])),
    ).toEqual([]);
  });
});

describe("배우기 장면이 실제 판에서 나올 수 있다", () => {
  const scenes = YUT_LESSONS.flatMap((l) =>
    l.steps.flatMap((s) => {
      const scene = s.kind === "mission" ? s.scenario : (s.scene ?? null);
      return scene
        ? [[`${l.id}: ${"title" in s ? s.title : s.question}`, scene] as const]
        : [];
    }),
  );

  it.each(scenes)("%s", (_where, scene) => {
    const state = stateOf(scene);
    for (const side of [0, 1]) {
      const mine = scene.pieces.filter((p) => p.side === side);
      // 말 수는 규칙의 말 수 안이다(createYutScenario가 넘으면 던진다)
      expect(mine.length).toBeLessThanOrEqual(STANDARD_RULES.pieces);
      // 한 점에 선 내 말들은 업힌 묶음이라 지나온 길이 같다
      for (const a of mine)
        for (const b of mine)
          if (a.point === b.point && a.point >= 0)
            expect((a.trail ?? []).join()).toBe((b.trail ?? []).join());
    }
    // 두 편이 한 점에 함께 설 수 없다(서는 순간 잡힌다)
    const board = scene.pieces.filter((p) => p.point >= 0);
    for (const a of board)
      for (const b of board)
        if (a.point === b.point) expect(a.side).toBe(b.side);
    // 이미 난 말은 판 위 말로 그리지 않는다
    expect(scene.pieces.every((p) => p.point !== DONE)).toBe(true);
    expect(state.phase).not.toBe("gameOver");
  });

  it("말 길·쓰는 차례 문제의 말은 지나온 길까지 실제로 닿는 자리다", () => {
    const quizScenes = [
      ...PATH_QUIZZES.map((q) => q.scene),
      ...ORDER_QUIZZES.map((q) => q.spec.scene),
    ];
    for (const scene of quizScenes)
      for (const p of scene.pieces)
        expect(
          REACHABLE.has(key({ point: p.point, trail: p.trail ?? [] })),
        ).toBe(true);
  });
});
