// @vitest-environment node
import { baseballBeginnerBot, baseballBotFor } from "@game/baseball-ai";
import {
  type Action,
  allNumbers,
  type BaseballView,
  candidatesFor,
  cluesOf,
  commitmentOf,
  createBaseballScenario,
  createMatch,
  type GameEvent,
  score,
  viewOf,
} from "@game/baseball-engine";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";

import { baseballKit } from "./kit";
import { solveAll, strategyGuess } from "./question-quality";
import { autoAction, type SecretBook } from "./secret";
import {
  BASEBALL_LESSONS,
  BASEBALL_TUTORIAL_RULES,
  type BaseballLesson,
  type BaseballScene,
  EXPERT_LEVEL,
  missionStart,
  winDuel,
} from "./tutorial";
import {
  HINT_SWITCH,
  MEMO_SWITCH,
  SCREEN_EXPLAIN,
  SCREEN_LIMIT,
} from "./tutorial-screen";

type Mission = Extract<BaseballLesson["steps"][number], { kind: "mission" }>;

/** 화면 기능 이름을 대 보는 화면 소스(옵션 화면과 숫자 패드) */
const SCREEN_SOURCES = import.meta.glob<string>(
  ["./components/BaseballApp.tsx", "./components/parts.tsx"],
  { query: "?raw", import: "default", eager: true },
);
const appSource = SCREEN_SOURCES["./components/BaseballApp.tsx"] ?? "";
const partsSource = SCREEN_SOURCES["./components/parts.tsx"] ?? "";

const sceneState = (scene: BaseballScene) => {
  if (scene.duel) throw new Error("서로 맞히기 미션은 장면이 없다");
  return createBaseballScenario({ rules: BASEBALL_TUTORIAL_RULES, ...scene });
};

function runMission(mission: Mission, actions: Action[]) {
  if (!mission.scenario) throw new Error("장면이 없는 미션");
  const match = new LocalMatch({
    kit: baseballKit,
    rules: BASEBALL_TUTORIAL_RULES,
    seed: 1,
    humanSeat: 0,
    bot: baseballBeginnerBot,
    initialState: sceneState(mission.scenario),
  });
  const events: GameEvent[] = [];
  match.subscribe((s) => events.push(...s.events));
  const before = mission.check({ view: match.current(), events: [] });
  for (const action of actions) {
    const result = match.submit(action);
    if (!result.ok) throw new Error(`${mission.title}: ${result.error}`);
  }
  return { before, after: mission.check({ view: match.current(), events }) };
}

const missions = BASEBALL_LESSONS.flatMap((l) =>
  l.steps
    .filter(
      (s): s is Mission =>
        s.kind === "mission" && s.scenario !== null && !s.scenario.duel,
    )
    .map((m) => [m.title, m] as const),
);

describe("숫자야구 튜토리얼 미션", () => {
  it("장면이 있는 미션이 셋이다(실전은 처음부터)", () => {
    expect(missions).toHaveLength(3);
  });

  it.each(missions)("%s: 정답이면 성공, 실수면 실패", (_title, mission) => {
    expect(mission.solution && mission.mistake).toBeTruthy();
    const solved = runMission(mission, mission.solution ?? []);
    expect(solved.before).toBeNull();
    expect(solved.after).toBe("success");
    expect(runMission(mission, mission.mistake ?? []).after).toBe("fail");
  });

  it("실전 미션: 처음부터 컴퓨터 수를 맞히면 성공", () => {
    const real = BASEBALL_LESSONS.find((l) => l.id === "real")?.steps.find(
      (s): s is Mission => s.kind === "mission",
    );
    if (!real) throw new Error("실전 미션이 없다");
    const { state } = baseballKit.createMatch(BASEBALL_TUTORIAL_RULES, 5);
    const match = new LocalMatch({
      kit: baseballKit,
      rules: BASEBALL_TUTORIAL_RULES,
      seed: 5,
      humanSeat: 0,
      bot: baseballBeginnerBot,
      initialState: state,
    });
    const events: GameEvent[] = [];
    match.subscribe((s) => events.push(...s.events));
    // 컴퓨터가 비밀을 정한 뒤, 늘 남은 후보 가운데 첫 수를 묻는다.
    for (let i = 0; i < 10 && match.current().phase === "play"; i++) {
      const view = match.current();
      const guess = candidatesFor(view.rules, cluesOf(view, 0))[0] as string;
      expect(match.submit({ type: "guess", guess }).ok).toBe(true);
    }
    expect(real.check({ view: match.current(), events })).toBe("success");
  });
});

describe("숫자야구 튜토리얼 장면", () => {
  it("장면마다 내가 물을 차례이고, 미션 장면은 설명한 만큼 후보가 남는다", () => {
    const expected: Record<string, number> = {
      "하나 남은 수": 1,
      "자리 찾기": 1,
      "둘 중 하나": 2,
    };
    for (const lesson of BASEBALL_LESSONS)
      for (const step of lesson.steps) {
        const scene =
          step.kind === "mission" ? step.scenario : (step.scene ?? null);
        if (!scene || scene.duel) continue;
        const state = sceneState(scene);
        expect(viewOf(state, 0).decision).toEqual({ kind: "guess" });
        if (step.kind === "mission") {
          const left = candidatesFor(state.rules, cluesOf(state, 0));
          expect(left).toHaveLength(expected[step.title] ?? -1);
          expect(left).toContain(scene.secret);
        }
      }
  });

  it("퀴즈 정답 번호가 보기 안에 있다", () => {
    for (const lesson of BASEBALL_LESSONS)
      for (const step of lesson.steps) {
        if (step.kind !== "quiz") continue;
        expect(step.answer).toBeGreaterThanOrEqual(0);
        expect(step.answer).toBeLessThan(step.options.length);
      }
  });
});

describe("실전 「맞히는 순서」의 횟수", () => {
  /** 123·456을 먼저 묻고 그다음 남은 후보 가운데 가장 작은 수를 물어 맞히기까지의 횟수 */
  function solveInOrder(secret: string): number {
    const clues: { guess: string; strikes: number; balls: number }[] = [];
    for (;;) {
      const fixed = ["123", "456"][clues.length];
      const guess =
        fixed ?? (candidatesFor(BASEBALL_TUTORIAL_RULES, clues)[0] as string);
      const answer = score(secret, guess);
      clues.push({ guess, ...answer });
      if (answer.strikes === 3) return clues.length;
    }
  }

  it("설명에 적은 「가장 많이 n번」·「평균」은 그 차례로 504개 비밀 수를 모두 풀어 잰 값이다", () => {
    const secrets = allNumbers(BASEBALL_TUTORIAL_RULES);
    const counts = secrets.map(solveInOrder);
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    // 문서 1절에 옮겨 둔 값: 평균 4.81번, 가장 많이 7번
    expect(mean.toFixed(2)).toBe("4.81");
    expect(Math.max(...counts)).toBe(7);

    const real = BASEBALL_LESSONS.find((l) => l.id === "real");
    const body = real?.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [],
    );
    const line = body?.find((b) => b.includes("123과 456을 먼저 묻고"));
    expect(line).toContain(`**${Math.max(...counts)}번** 안에 맞혀요`);
    expect(line).toContain(`평균은 ${mean.toFixed(1)}번이에요.`);
  });
});

/* ───────── 「남은 후보 화면 쓰기」 미션(실전 단원 끝) ───────── */

const missionTitled = (title: string) => {
  const found = BASEBALL_LESSONS.flatMap((l) => l.steps).find(
    (s): s is Mission => s.kind === "mission" && s.title === title,
  );
  if (!found) throw new Error(`미션 「${title}」이 없다`);
  return found;
};

describe("「남은 후보 화면 쓰기」 미션", () => {
  /**
   * 1절 ③(모든 수 가운데 평균 남는 후보가 가장 작은 수)으로 504개 비밀 수를 모두 풀어(답 묶음을 따라 나무로), 비밀 수마다 맞힐
   * 때까지 물은 수들. `solveAll`과 같은 고르는 법이지만 비밀 수마다의 물음을 남긴다
   */
  const all = allNumbers(BASEBALL_TUTORIAL_RULES);
  /** 비밀 수마다 ③으로 맞힐 때까지 물은 수들(시험 안에서 처음 부를 때 센다) */
  let solved: Map<string, string[]> | null = null;
  const pathsOf = () => {
    if (solved) return solved;
    const paths = new Map<string, string[]>();
    const walk = (candidates: readonly string[], asked: string[]) => {
      const guess =
        asked.length === 0
          ? (all[0] as string)
          : strategyGuess(3, candidates, all);
      if (candidates.includes(guess)) paths.set(guess, [...asked, guess]);
      const groups = new Map<string, string[]>();
      for (const secret of candidates) {
        if (secret === guess) continue;
        const s = score(secret, guess);
        const key = `${s.strikes}-${s.balls}`;
        groups.set(key, [...(groups.get(key) ?? []), secret]);
      }
      for (const g of groups.values()) walk(g, [...asked, guess]);
    };
    walk(all, []);
    solved = paths;
    return paths;
  };
  const longestOf = (paths: Map<string, string[]>) =>
    Math.max(...[...paths.values()].map((p) => p.length));
  const mission = missionTitled(`${SCREEN_LIMIT}번 안에`);
  const play = (secret: string, guesses: readonly string[]) => {
    const match = new LocalMatch({
      kit: baseballKit,
      rules: BASEBALL_TUTORIAL_RULES,
      seed: 1,
      humanSeat: 0,
      bot: baseballBeginnerBot,
      initialState: createBaseballScenario({
        rules: BASEBALL_TUTORIAL_RULES,
        secret,
      }),
    });
    const events: GameEvent[] = [];
    match.subscribe((s) => events.push(...s.events));
    for (const g of guesses) {
      if (match.current().phase !== "play") break;
      expect(match.submit({ type: "guess", guess: g }).ok).toBe(true);
    }
    return mission.check({ view: match.current(), events });
  };

  it("미션 횟수는 ③으로 504개 비밀 수를 모두 풀어 가장 많이 걸린 횟수다(1절 표 6번, `solveAll`과 같다)", () => {
    const paths = pathsOf();
    const longest = longestOf(paths);
    expect(paths.size).toBe(all.length);
    expect(longest).toBe(6);
    expect(solveAll(3, BASEBALL_TUTORIAL_RULES).max).toBe(longest);
    expect(SCREEN_LIMIT).toBe(longest);
    expect(mission.objective).toContain(`**${longest}번 안에**`);
    const body =
      SCREEN_EXPLAIN.kind === "explain" ? SCREEN_EXPLAIN.body.join(" ") : "";
    expect(body).toContain(`**${longest}번** 안에 맞혀요`);
    expect(body).toContain(`비밀 수 ${all.length}개를 모두 ${longest}번 안에`);
  });

  it("③대로 물으면 가장 오래 걸리는 비밀 수도 마지막 물음에서 성공하고, 한 번 더 걸리면 실패한다", () => {
    const paths = pathsOf();
    const longest = longestOf(paths);
    const [secret, path] = [...paths].find(([, p]) => p.length === longest) as [
      string,
      string[],
    ];
    expect(play(secret, path)).toBe("success");
    // 첫 물음 앞에 맞히지 못하는 물음 하나를 더하면 맞히는 물음이 7번째라 실패
    const wasted = all.find((n) => !path.includes(n)) as string;
    expect(play(secret, [wasted, ...path])).toBe("fail");
    expect(play(secret, path.slice(0, -1))).toBeNull();
  });

  it("미션은 장면 없이 컴퓨터 수 맞히기 처음부터 한 판이다", () => {
    expect(mission.scenario).toBeNull();
    const { state, level } = missionStart(null, 3);
    expect(state.rules).toEqual(BASEBALL_TUTORIAL_RULES);
    expect(level).toBe(0);
  });

  it("화면 기능 이름은 화면 글과 같다(옵션 스위치·메모 스위치)", () => {
    expect(appSource).toContain(HINT_SWITCH);
    expect(partsSource).toContain(MEMO_SWITCH);
  });
});

/* ───────── 「고수와 한 판」 미션(비밀 수와 공정한 답 단원 끝) ───────── */

describe("「고수와 한 판」 미션", () => {
  const mission = missionTitled("고수와 한 판");
  const scene = mission.scenario as BaseballScene;
  const SECRET = "847";
  const SALT = "0".repeat(32);

  /** 고수와 한 판: 나는 늘 남은 후보 가운데 가장 작은 수를 묻는다. 판 끝 판정과 엔진이 정한 이긴 자리를 함께 돌려준다 */
  function playDuel(seed: number) {
    const { state, level } = missionStart(scene, seed);
    const match = new LocalMatch({
      kit: baseballKit,
      rules: state.rules,
      seed,
      humanSeat: 0,
      bot: baseballBotFor(level),
      initialState: state,
    });
    const events: GameEvent[] = [];
    match.subscribe((s) => events.push(...s.events));
    const book: SecretBook = {};
    const before = mission.check({ view: match.current(), events: [] });
    for (let i = 0; i < 40; i++) {
      const view = match.current();
      const d = view.decision;
      if (!d || d.kind === "continue") break;
      let action: Action | null;
      if (d.kind === "commit") {
        book[view.roundNumber] = { secret: SECRET, salt: SALT };
        action = { type: "commit", hash: commitmentOf(SECRET, SALT) };
      } else if (d.kind === "guess") {
        const left = candidatesFor(view.rules, cluesOf(view, 0));
        action = { type: "guess", guess: left[0] as string };
      } else action = autoAction(view, book);
      if (!action) throw new Error(`할 수 없는 차례: ${d.kind}`);
      const result = match.submit(action);
      if (!result.ok) throw new Error(result.error);
    }
    const ended = events.find(
      (e): e is Extract<GameEvent, { type: "roundEnded" }> =>
        e.type === "roundEnded",
    );
    return {
      before,
      status: mission.check({ view: match.current(), events }),
      ended,
      starter: state.starter,
    };
  }

  it("서로 맞히기·세 자리·1~9·공정 규칙 켬·한 판, 컴퓨터는 고수, 선공은 엔진이 씨앗으로 정한다", () => {
    expect(scene.duel?.level).toBe(EXPERT_LEVEL);
    expect(baseballBotFor(EXPERT_LEVEL).name).toBe("고수");
    const starters = new Set<number>();
    for (let seed = 1; seed <= 8; seed++) {
      const { state, level } = missionStart(scene, seed);
      expect(state.rules).toEqual({
        digits: 3,
        zero: false,
        mode: "duel",
        fair: true,
        winsToFinish: 1,
      });
      expect(level).toBe(EXPERT_LEVEL);
      expect(state.starter).toBe(createMatch(state.rules, seed).state.starter);
      starters.add(state.starter);
    }
    expect([...starters].sort()).toEqual([0, 1]);
  });

  it("이기면 성공, 지거나 비기면 실패, 판이 끝나기 전에는 아직이다(씨앗 여덟 판을 끝까지)", () => {
    const outcomes = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const { before, status, ended, starter } = playDuel(seed);
      expect(before).toBeNull();
      if (!ended) throw new Error(`${seed}: 판이 끝나지 않았다`);
      const r = ended.result;
      const won = "seat" in r && r.seat === 0;
      expect(status, `${seed}: ${r.kind}`).toBe(won ? "success" : "fail");
      outcomes.add(`${r.kind}${"seat" in r ? r.seat : ""}·선공${starter}`);
    }
    // 여덟 판에 이긴 판과 진 판이 모두 있다(판정이 한쪽으로만 나오지 않는다)
    expect([...outcomes].some((o) => o.startsWith("hit0"))).toBe(true);
    expect([...outcomes].some((o) => !o.startsWith("hit0"))).toBe(true);
  });

  it("비긴 판(공정 규칙에서 후공도 맞힘)은 실패다", () => {
    const view = { mySeat: 0 } as BaseballView;
    const draw: GameEvent = {
      type: "roundEnded",
      result: { kind: "draw" },
      wins: [0, 0],
    };
    expect(mission.check({ view, events: [draw] })).toBe("fail");
    expect(winDuel({ view, events: [] })).toBeNull();
  });
});
