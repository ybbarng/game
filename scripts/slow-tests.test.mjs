import { describe, expect, it } from "vitest";
import {
  issueStateOf,
  issueTitle,
  lackingGroups,
  parseState,
  ranOf,
  readPlaywright,
  readVitest,
  renderBody,
  soloCommand,
  steadyDrift,
  timesDrift,
  update,
} from "./slow-tests.mjs";

const ROOT = "/home/runner/work/game/game";
const CONFIG = {
  window: 3,
  minHits: 2,
  watchRatio: 0.8,
  limits: { "unit-file": 5000, "unit-test": 2500, e2e: 15000 },
};

/** 가짜 vitest JSON: files = { 경로: [[제목, ms], ...] }. 파일 시간은 시험 시간의 합 */
function vitestReport(files) {
  let t = 1_000_000;
  const start = t;
  const testResults = Object.entries(files).map(([file, tests]) => {
    const startTime = t;
    t += tests.reduce((a, [, ms]) => a + ms, 0);
    return {
      name: `${ROOT}/${file}`,
      startTime,
      endTime: t,
      status: "passed",
      assertionResults: tests.map(([title, ms]) => ({
        title,
        fullName: `묶음 ${title}`,
        status: ms == null ? "skipped" : "passed",
        duration: ms ?? undefined,
      })),
    };
  });
  return { startTime: start, testResults };
}

/** 가짜 playwright JSON: tests = [[파일, 줄, 제목, 프로젝트, ms|null(건너뜀)], ...] */
function playwrightReport(tests, duration = 100_000) {
  return {
    config: { rootDir: `${ROOT}/apps/web/e2e` },
    stats: { duration },
    suites: tests.map(([file, line, title, project, ms]) => ({
      title: file,
      file,
      specs: [],
      suites: [
        {
          title: "묶음",
          file,
          specs: [
            {
              title,
              file,
              line,
              tests: [
                {
                  projectName: project,
                  status: ms == null ? "skipped" : "expected",
                  results:
                    ms == null ? [] : [{ duration: ms, status: "passed" }],
                },
              ],
            },
          ],
        },
      ],
    })),
  };
}

/**
 * 한 번의 CI 실행 결과를 기록에 더한다. selection은 CI 고르기 기록(없으면 전부 돈 실행으로 본다:
 * 옛 실행과 같은 길)
 */
function run(
  prevBody,
  { unit = {}, e2e = [], selection },
  at,
  config = CONFIG,
) {
  const v = readVitest(vitestReport(unit), ROOT);
  const p = readPlaywright(playwrightReport(e2e), ROOT);
  const r = update(
    parseState(prevBody),
    {
      items: [...v.items, ...p.items],
      unitMs: v.totalMs,
      e2eMs: [p.totalMs],
      ...(selection
        ? { ran: ranOf(selection, { unit: v.files, e2e: p.files }) }
        : {}),
    },
    config,
    { at, sha: `${at}abcdef` },
  );
  return { ...r, body: renderBody(r.state, r.slow, config) };
}

describe("시험 시간 읽기", () => {
  it("vitest는 파일 시간·시험 시간·전체 시간을 저장소 기준 경로로 읽고, 건너뛴 시험은 뺀다", () => {
    const r = readVitest(
      vitestReport({
        "apps/web/src/a.test.ts": [
          ["하나", 100],
          ["둘", 200],
        ],
        "packages/x/src/b.test.ts": [
          ["셋", 50],
          ["건너뜀", null],
        ],
      }),
      ROOT,
    );
    expect(r.totalMs).toBe(350);
    expect(r.items).toEqual([
      expect.objectContaining({
        kind: "unit-file",
        file: "apps/web/src/a.test.ts",
        ms: 300,
      }),
      expect.objectContaining({
        kind: "unit-test",
        name: "묶음 하나",
        ms: 100,
      }),
      expect.objectContaining({ kind: "unit-test", name: "묶음 둘", ms: 200 }),
      expect.objectContaining({
        kind: "unit-file",
        file: "packages/x/src/b.test.ts",
        ms: 50,
      }),
      expect.objectContaining({ kind: "unit-test", title: "셋", ms: 50 }),
    ]);
  });

  it("다른 폴더에서 받은 vitest 결과도 apps·packages부터의 경로로 읽는다", () => {
    const r = readVitest(
      vitestReport({ "apps/web/src/a.test.ts": [["하나", 1]] }),
      "/somewhere/else",
    );
    expect(r.items[0].file).toBe("apps/web/src/a.test.ts");
  });

  it("playwright는 프로젝트·묶음 제목·줄을 붙여 읽고, 건너뛴 시험은 뺀다", () => {
    const r = readPlaywright(
      playwrightReport(
        [
          ["online.spec.ts", 56, "한 판", "desktop", 22_800],
          ["online.spec.ts", 56, "한 판", "phone-portrait", null],
        ],
        348_000,
      ),
      ROOT,
    );
    expect(r.totalMs).toBe(348_000);
    expect(r.items).toEqual([
      {
        kind: "e2e",
        name: "[desktop] 묶음 › 한 판",
        file: "apps/web/e2e/online.spec.ts",
        line: 56,
        project: "desktop",
        ms: 22_800,
      },
    ]);
  });
});

describe("기준 비교와 흔들림", () => {
  const slowFile = (ms) => ({ "apps/web/src/slow.test.ts": [["느림", ms]] });

  it("한 번만 기준을 넘은 것은 올리지 않는다(최근 3번 가운데 2번 이상만)", () => {
    const a = run(null, { unit: slowFile(6000) }, "2026-11-01");
    expect(a.slow).toEqual([]);
    const b = run(a.body, { unit: slowFile(1000) }, "2026-11-02");
    expect(b.slow).toEqual([]);
    const c = run(b.body, { unit: slowFile(1000) }, "2026-11-03");
    expect(c.slow).toEqual([]);
  });

  it("두 번 넘으면 올리고, 처음 본 날은 처음 넘은 실행의 날이며 다음 실행에도 이어진다", () => {
    const a = run(null, { unit: slowFile(6000) }, "2026-11-01");
    const b = run(a.body, { unit: slowFile(1000) }, "2026-11-02");
    const c = run(b.body, { unit: slowFile(7000) }, "2026-11-03");
    expect(c.slow.map((s) => [s.kind, s.firstSeen])).toEqual([
      ["unit-file", "2026-11-01"],
      ["unit-test", "2026-11-01"],
    ]);
    // 기준의 80% 아래인 실행은 기록에 없다
    expect(c.slow[0].times).toEqual([6000, null, 7000]);
    const d = run(c.body, { unit: slowFile(6500) }, "2026-11-04");
    expect(d.slow[0].firstSeen).toBe("2026-11-01");
  });

  it("기준 안으로 들어와 최근 3번 가운데 넘은 것이 1번만 남으면 빠진다", () => {
    let body = null;
    for (const [ms, at] of [
      [6000, "2026-11-01"],
      [6000, "2026-11-02"],
      [1000, "2026-11-03"],
    ]) {
      body = run(body, { unit: slowFile(ms) }, at).body;
    }
    expect(parseState(body).firstSeen).not.toEqual({});
    const r = run(body, { unit: slowFile(1000) }, "2026-11-04");
    expect(r.slow).toEqual([]);
    expect(r.state.firstSeen).toEqual({});
    expect(r.state.runs).toHaveLength(3);
  });

  it("기준과 같은 시간은 넘은 것이 아니다", () => {
    const e2e = [["a.spec.ts", 1, "딱 기준", "desktop", 15_000]];
    const a = run(null, { e2e }, "2026-11-01");
    expect(run(a.body, { e2e }, "2026-11-02").slow).toEqual([]);
  });
});

describe("바뀐 것만 돈 실행(2026-11-04)", () => {
  const KEEP = { ...CONFIG, keep: 10 };
  const slowFile = { "apps/web/src/slow.test.ts": [["느림", 6000]] };
  const otherFile = { "packages/x/src/fast.test.ts": [["빠름", 10]] };
  const partial = { unit: "changed", e2e: "none" };

  it("그 시험이 빠진 실행은 세지 않는다(빠졌다고 빨라진 것이 아니다)", () => {
    let body = null;
    body = run(body, { unit: slowFile }, "2026-11-01", KEEP).body;
    body = run(body, { unit: slowFile }, "2026-11-02", KEEP).body;
    for (const at of ["2026-11-03", "2026-11-04", "2026-11-05"]) {
      body = run(body, { unit: otherFile, selection: partial }, at, KEEP).body;
    }
    const r = run(
      body,
      { unit: otherFile, selection: partial },
      "2026-11-06",
      KEEP,
    );
    expect(r.slow.map((s) => [s.kind, s.times])).toEqual([
      ["unit-file", [6000, 6000]],
      ["unit-test", [6000, 6000]],
    ]);
  });

  it("그 시험을 잰 일부 실행은 센다", () => {
    let body = null;
    body = run(body, { unit: slowFile }, "2026-11-01", KEEP).body;
    body = run(
      body,
      { unit: { ...slowFile, ...otherFile }, selection: partial },
      "2026-11-02",
      KEEP,
    ).body;
    const fast = { "apps/web/src/slow.test.ts": [["느림", 100]] };
    const r = run(body, { unit: fast, selection: partial }, "2026-11-03", KEEP);
    expect(r.slow[0].times).toEqual([6000, 6000, null]);
    const r2 = run(
      r.body,
      { unit: fast, selection: partial },
      "2026-11-04",
      KEEP,
    );
    // 잰 최근 3번 가운데 넘은 것이 1번만 남아 빠진다
    expect(r2.slow).toEqual([]);
  });

  const slowE2e = [["slow.spec.ts", 1, "느린 화면", "desktop", 20_000]];
  /** 느린 단위 시험·화면 시험이 든 전체 실행을 날마다 한 번 돌린 뒤의 본문 */
  const fullRuns = (days) =>
    days.reduce(
      (body, at) =>
        run(
          body,
          {
            unit: slowFile,
            e2e: slowE2e,
            selection: { unit: "all", e2e: "all" },
          },
          at,
          KEEP,
        ).body,
      null,
    );
  /** 다른 단위 시험만 돈 실행을 times번 잇는다(main push CI처럼 화면 시험은 없다) */
  const partialRuns = (body, times, unit = otherFile) => {
    let r;
    for (let i = 0; i < times; i++) {
      r = run(
        r?.body ?? body,
        { unit, selection: partial },
        "2026-11-04",
        KEEP,
      );
    }
    return r;
  };

  it("전체 실행 뒤 일부만 도는 실행이 10번 넘게 이어져도 느린 화면 시험과 단위 시험이 남는다", () => {
    const r = partialRuns(fullRuns(["2026-11-01", "2026-11-02"]), 25);
    expect(r.slow.map((s) => [s.kind, s.times, s.firstSeen])).toEqual([
      ["unit-file", [6000, 6000], "2026-11-01"],
      ["unit-test", [6000, 6000], "2026-11-01"],
      ["e2e", [20_000, 20_000], "2026-11-01"],
    ]);
    // 판단에 쓰지 않는 옛 일부 실행은 버린다(전체 2번 + 최근 10번)
    expect(r.state.runs).toHaveLength(12);
  });

  it("고친 뒤 빨라진 일부 실행도 남아, 옛 전체 실행만 보고 느리다고 되돌아가지 않는다", () => {
    const fast = { "apps/web/src/slow.test.ts": [["느림", 100]] };
    const fixed = partialRuns(
      fullRuns(["2026-11-01", "2026-11-02", "2026-11-03"]),
      2,
      fast,
    );
    const r = partialRuns(fixed.body, 25);
    expect(r.slow.map((s) => s.kind)).toEqual(["e2e"]);
    // 최근 세 번이 모두 빨라져도 그 기록이 남아야 옛 전체 실행 둘만 보고 느리다고 하지 않는다
    const full = run(
      r.body,
      { unit: fast, e2e: slowE2e, selection: { unit: "all", e2e: "all" } },
      "2026-11-05",
      KEEP,
    );
    expect(full.slow.map((s) => s.kind)).toEqual(["e2e"]);
  });

  it("일부 실행이 파일을 많이 재도 본문 크기 때문에 느린 화면 시험 기록을 버리지 않는다", () => {
    const many = Object.fromEntries(
      Array.from({ length: 700 }, (_, i) => [
        `packages/x/src/fast-${i}.test.ts`,
        [["빠름", 1]],
      ]),
    );
    const r = partialRuns(fullRuns(["2026-11-01", "2026-11-02"]), 12, many);
    expect(r.slow.map((s) => s.kind)).toEqual([
      "unit-file",
      "unit-test",
      "e2e",
    ]);
    expect(r.body).toContain("(일부 700파일)");
  });

  it("기준 가까이 걸린 시험이 많아 기록이 커도, 전체 실행 대신 기준을 넘은 적 없는 시험부터 버린다", () => {
    // 기준의 80%는 넘고 기준은 넘지 않은 시험 800개: 기록에는 남지만 느린 시험은 아니다
    const near = Array.from({ length: 800 }, (_, i) => [
      "near.spec.ts",
      i,
      `기준 가까이 걸리는 화면 시험 ${i}`,
      "desktop",
      13_000,
    ]);
    const full = (ms) => ({
      unit: otherFile,
      e2e: [["slow.spec.ts", 1, "느린 화면", "desktop", ms], ...near],
      selection: { unit: "all", e2e: "all" },
    });
    // 가운데 실행에서는 기준 안이었다. 그 실행에서 기록이 넘쳐도 앞에서 넘은 시험의 기록은 남아야 한다
    const once = run(null, full(20_000), "2026-11-01", KEEP);
    const twice = run(once.body, full(13_000), "2026-11-02", KEEP);
    const third = run(twice.body, full(20_000), "2026-11-03", KEEP);
    expect(third.slow.map((s) => [s.name, s.times])).toEqual([
      ["[desktop] 묶음 › 느린 화면", [20_000, 13_000, 20_000]],
    ]);
    expect(lackingGroups(third.state, KEEP)).toEqual([]);
    expect(Object.keys(third.state.items)).toHaveLength(1);
  });

  const all = { unit: "all", e2e: "all" };
  /** 파일 120개에 셋씩 늘 느린 단위 시험(시험 이름만으로도 기록이 상한을 넘는다). 첫 파일만 시험마다 ms */
  const manySlow = (ms) =>
    Object.fromEntries(
      Array.from({ length: 120 }, (_, f) => [
        `apps/web/src/net/slow-room-${f}.test.ts`,
        [0, 1, 2].map((t) => [
          `암호화방에서 참가자가 새로고침한 뒤에도 판을 끝까지 두고 다시 확인한다 ${f}-${t}`,
          f === 0 ? ms : 4000,
        ]),
      ]),
    );

  it("느린 단위 시험이 아주 많아도 전체 실행이 이어지는 동안 느린 파일과 화면 시험이 매번 모두 남는다", () => {
    const shown = [];
    let body = null;
    for (let day = 1; day <= 6; day++) {
      const r = run(
        body,
        { unit: manySlow(4000), e2e: slowE2e, selection: all },
        `2026-11-0${day}`,
        KEEP,
      );
      body = r.body;
      const count = (kind) => r.slow.filter((s) => s.kind === kind).length;
      shown.push([count("unit-file"), count("e2e")]);
    }
    expect(shown).toEqual([[0, 0], ...Array(5).fill([120, 1])]);
  });

  it("느린 단위 시험이 아주 많고 일부 실행이 쌓여도, 전체 실행에서만 재는 느린 화면 시험이 이슈에 남는다", () => {
    // 2026-12-24 이슈: 느린 단위 시험이 102개일 때 화면 시험 기록이 0번이었다
    let r = run(
      null,
      { unit: manySlow(4000), e2e: slowE2e, selection: all },
      "2026-11-01",
      KEEP,
    );
    r = partialRuns(r.body, 20, manySlow(4000));
    r = run(
      r.body,
      { unit: manySlow(4000), e2e: slowE2e, selection: all },
      "2026-11-02",
      KEEP,
    );
    r = partialRuns(r.body, 2, manySlow(4000));
    // 첫 파일을 고쳤다. 그 뒤로 그 파일을 재지 않는 실행이 이어져도 다시 느리다고 하지 않는다
    r = partialRuns(r.body, 2, manySlow(100));
    const { "apps/web/src/net/slow-room-0.test.ts": _, ...others } =
      manySlow(100);
    r = partialRuns(r.body, 16, others);

    expect(
      r.slow.filter((s) => s.kind === "e2e").map((s) => [s.name, s.times]),
    ).toEqual([["[desktop] 묶음 › 느린 화면", [20_000, 20_000]]]);
    expect(r.body).toContain("| 화면 시험 | [desktop] 묶음 › 느린 화면 |");
    expect(lackingGroups(r.state, KEEP).map((l) => l.group)).not.toContain(
      "e2e",
    );
    expect(r.slow.filter((s) => s.kind === "unit-file")).toHaveLength(119);
    expect(r.slow.map((s) => s.file)).not.toContain(
      "apps/web/src/net/slow-room-0.test.ts",
    );
    expect(r.body.length).toBeLessThan(65_536);
    expect(parseState(r.body)).toEqual(r.state);
  });

  it("전체를 잰 기록이 모자라면 느린 시험이 없다고 말하지 않고, 열린 이슈를 닫지 않는다", () => {
    const r = partialRuns(null, 3);
    const lacking = lackingGroups(r.state, KEEP);
    expect(lacking).toEqual([
      { group: "unit", full: 0 },
      { group: "e2e", full: 0 },
    ]);
    expect(r.body).not.toContain("기준을 넘는 시험이 없다");
    expect(r.body).toContain(
      "화면 시험은 전체를 잰 기록이 0번뿐이라 느린 시험이 있는지 아직 모른다(2번부터 판단한다).",
    );
    expect(issueTitle(r.slow, lacking)).toBe(
      "느린 시험: 기록이 모자라 아직 모름",
    );
    expect(issueStateOf(r.slow, lacking, "open")).toBe("open");
    expect(issueStateOf(r.slow, lacking, "closed")).toBe("closed");
    expect(issueStateOf(r.slow, lacking, undefined)).toBe("closed");
  });

  it("전체 실행을 두 번 쟀고 넘은 것이 없으면 없다고 말하고 이슈를 닫는다", () => {
    const all = { unit: otherFile, selection: { unit: "all", e2e: "all" } };
    const e2e = [["fast.spec.ts", 1, "빠름", "desktop", 100]];
    const a = run(null, { ...all, e2e }, "2026-11-01", KEEP);
    const b = run(a.body, { ...all, e2e }, "2026-11-02", KEEP);
    const r = partialRuns(b.body, 25);
    const lacking = lackingGroups(r.state, KEEP);
    expect(lacking).toEqual([]);
    expect(r.body).toContain("지금은 기준을 넘는 시험이 없다.");
    expect(issueStateOf(r.slow, lacking, "open")).toBe("closed");
  });

  it("조각 나누기 기준이 실제와 두 번 이어서 크게 다르면 이슈를 열고, 전부 다시 잴 때까지 일부 실행이 지우지 않는다", () => {
    const times = { seconds: { a: 30, b: 100, c: 300 } };
    // 자료에 없는 spec은 나눌 때처럼 평균(143초)으로 친다. 조각 하나 몫의 절반(120초)까지는 두고 본다
    const drift = timesDrift({ a: 1160, b: 220, c: 100, d: 200 }, times);
    expect(drift).toEqual([
      { spec: "a", was: 30, now: 1160 },
      { spec: "c", was: 300, now: 100 },
    ]);

    const [a, c] = drift;
    const step = (prevBody, more) => {
      const r = update(
        parseState(prevBody),
        { items: [], e2eMs: [], ...more },
        CONFIG,
        { at: "2026-12-24", sha: "abcdef0" },
      );
      const steady = steadyDrift(r.state, CONFIG);
      return {
        body: renderBody(r.state, r.slow, CONFIG),
        specs: steady.map((d) => d.spec),
        issue: issueStateOf(r.slow, [], "closed", steady),
        title: issueTitle(r.slow, [], steady),
      };
    };
    // 한 번 어긋난 것은 적어 두기만 한다
    const once = step(null, { drift: [a, c] });
    expect(once).toMatchObject({ specs: [], issue: "closed" });
    expect(once.body).not.toContain("조각 나누기 기준이");
    // 일부만 잰 실행은 세지 않는다. 두 번째에도 어긋난 a만 올리고, 이번에 맞은 c는 뺀다
    const partial = step(once.body, {});
    expect(partial.specs).toEqual([]);
    const twiceOff = step(partial.body, { drift: [a] });
    expect(twiceOff).toMatchObject({
      specs: ["a"],
      issue: "open",
      title: "느린 시험: 화면 시험 조각 기준 새로 쓰기",
    });
    expect(twiceOff.body).toContain("| `a` | 30초 | 1160초 |");
    expect(step(twiceOff.body, {}).specs).toEqual(["a"]);
    // c는 다시 어긋나도 처음부터 센다
    expect(step(twiceOff.body, { drift: [a, c] }).specs).toEqual(["a"]);
    expect(step(twiceOff.body, { drift: [] })).toMatchObject({
      specs: [],
      issue: "closed",
    });
  });

  it("전체 시간 표에 일부 실행을 표시한다", () => {
    const r = run(
      null,
      { unit: otherFile, selection: partial },
      "2026-11-03",
      KEEP,
    );
    expect(r.body).toContain("| 2026-11-03 `2026-11` | 0.0초 (일부 1파일) |");
  });

  it("고르기 기록: 전부면 null, 아니면 결과에 나온 파일, 기록이 없으면 결과에 나온 파일", () => {
    const files = { unit: ["a.test.ts"], e2e: ["e2e/x.spec.ts"] };
    expect(ranOf({ unit: "all", e2e: "all" }, files)).toEqual({
      unit: null,
      e2e: null,
    });
    expect(ranOf({ unit: "changed", e2e: "some" }, files)).toEqual(files);
    expect(ranOf(null, files)).toEqual(files);
  });

  it("전부 돈 실행이어도 결과를 받지 못한 종류나 조각이 있으면 전부 쟀다고 보지 않는다", () => {
    const all = { unit: "all", e2e: "all", shards: 6 };
    const files = { unit: [], e2e: ["e2e/x.spec.ts"] };
    expect(ranOf(all, files, 5)).toEqual(files);
    expect(ranOf(all, files, 6)).toEqual({ unit: [], e2e: null });
  });
});

describe("이슈 본문", () => {
  const twice = (input) => {
    const a = run(null, input, "2026-11-02");
    return run(a.body, input, "2026-11-03");
  };

  it("넘은 시험 표·혼자 돌려 보기 명령·전체 시간을 쓰고, 숨긴 기록을 되읽을 수 있다", () => {
    const r = twice({
      unit: {
        "apps/web/src/net/room.test.ts": [
          ["방 (두 판) | 끝까지", 3000],
          ["빠름", 2500],
        ],
      },
      e2e: [["online.spec.ts", 56, "한 판", "desktop", 22_800]],
    });
    expect(r.slow.map((s) => s.kind)).toEqual([
      "unit-file",
      "unit-test",
      "e2e",
    ]);
    expect(issueTitle(r.slow)).toBe("느린 시험 3개: 기준을 넘는 시험 고치기");
    expect(r.body).toContain("### 기준을 넘는 시험 3개");
    expect(r.body).toContain(
      "| 단위 파일 | (파일 전체) | `apps/web/src/net/room.test.ts` | 5.5초 · 5.5초 | 5.0초 | 2026-11-02 |",
    );
    // 이름 안의 | 는 표 칸을 나누지 않게
    expect(r.body).toContain("묶음 방 (두 판) \\| 끝까지");
    expect(r.body).toContain(
      "| 화면 시험 | [desktop] 묶음 › 한 판 | `apps/web/e2e/online.spec.ts:56` | 22.8초 · 22.8초 | 15.0초 | 2026-11-02 |",
    );
    expect(r.body).toContain("pnpm vitest run apps/web/src/net/room.test.ts\n");
    expect(r.body).toContain(
      "pnpm --filter @game/web exec playwright test e2e/online.spec.ts:56 --project=desktop --workers=1",
    );
    expect(r.body).toContain("| 2026-11-03 `2026-11` | 5.5초 | 100.0초 |");
    expect(parseState(r.body)).toEqual(r.state);
  });

  it("단위 시험 하나는 제목을 정규식으로 이스케이프해 -t로 고른다", () => {
    expect(
      soloCommand({
        kind: "unit-test",
        file: "packages/engine/src/deck.test.ts",
        name: "덱 4마(♣3) it's $1",
        title: "4마(♣3) it's $1",
      }),
    ).toBe(
      "pnpm vitest run packages/engine/src/deck.test.ts -t '4마\\(♣3\\) it'\\''s \\$1$'",
    );
  });

  it("넘은 것이 없으면 「지금은 없음」으로 쓴다", () => {
    const r = twice({ unit: { "a/b.test.ts": [["빠름", 10]] } });
    expect(issueTitle(r.slow)).toBe("느린 시험: 지금은 없음");
    expect(r.body).toContain("지금은 기준을 넘는 시험이 없다.");
    expect(r.body).not.toContain("혼자 돌려 보기");
  });

  it("느린 시험이 많아도 GitHub 본문 상한(65,536자)을 넘지 않고, 표와 기록에는 모두 남는다", () => {
    const e2e = Array.from({ length: 120 }, (_, i) => [
      `cube-screen-${i}.spec.ts`,
      100,
      `${i}번째 화면 시험 ${"긴 이름 ".repeat(20)}`,
      "desktop",
      20_000,
    ]);
    const r = twice({ e2e });
    expect(r.body.length).toBeLessThan(65_536);
    expect(r.body.match(/^\| 화면 시험 \|/gm)).toHaveLength(120);
    expect(parseState(r.body)).toEqual(r.state);
  });

  it("표가 너무 길면 파일 전체가 이미 표에 있는 단위 시험부터 빼고, 뺀 수를 알린다", () => {
    const unit = Object.fromEntries(
      Array.from({ length: 100 }, (_, f) => [
        `apps/web/src/net/slow-${f}.test.ts`,
        [0, 1, 2].map((t) => [`${"긴 이름 ".repeat(15)}${f}-${t}`, 4000]),
      ]),
    );
    const r = twice({
      unit,
      e2e: [["online.spec.ts", 56, "한 판", "desktop", 22_800]],
    });
    expect(r.body.length).toBeLessThan(65_536);
    expect(r.body.match(/^\| 단위 파일 \|/gm)).toHaveLength(100);
    expect(r.body).not.toMatch(/^\| 단위 시험 \|/m);
    expect(r.body).toContain("| 화면 시험 | [desktop] 묶음 › 한 판 |");
    expect(r.body).toContain("본문이 길어 300개는 표에서 뺐다");
    expect(issueTitle(r.slow)).toContain("느린 시험 401개");
    // 다음 실행이 읽을 기록에도 느린 파일과 화면 시험은 두 번씩 남는다
    const next = run(r.body, { unit: {} }, "2026-11-04");
    expect(next.slow.filter((s) => s.kind === "unit-file")).toHaveLength(100);
    expect(next.slow.filter((s) => s.kind === "e2e")).toHaveLength(1);
  });

  it("시험을 번호로 가리키기 전 꼴(v 1)의 기록도 이어서 읽는다", () => {
    const old = {
      v: 1,
      items: {
        b1: { kind: "unit-file", name: "a/b.test.ts", file: "a/b.test.ts" },
      },
      runs: [{ at: "2026-11-02", sha: "abcdef0", times: { b1: 6000 } }],
      firstSeen: { b1: "2026-11-02" },
    };
    expect(
      parseState(`<!-- slow-tests-state\n${JSON.stringify(old)}\n-->`),
    ).toEqual(old);
  });

  it("이름에 --> 가 있어도 숨긴 기록이 깨지지 않는다", () => {
    const r = twice({ unit: { "apps/x.test.ts": [["a --> b <c>", 3000]] } });
    expect(parseState(r.body).items).toEqual(r.state.items);
    const block = r.body.slice(r.body.lastIndexOf("<!-- slow-tests-state"));
    expect(block.match(/-->/g)).toHaveLength(1);
    // 표 칸에서는 HTML로 읽히지 않게(명령 칸은 코드 블록이라 그대로)
    expect(r.body).toContain("묶음 a --&gt; b &lt;c&gt;");
  });

  it("기록이 없거나 깨진 본문은 빈 기록으로 읽는다", () => {
    const empty = { v: 1, items: {}, runs: [], firstSeen: {} };
    expect(parseState(null)).toEqual(empty);
    expect(parseState("사람이 쓴 글")).toEqual(empty);
    expect(parseState("<!-- slow-tests-state\n{깨짐\n-->")).toEqual(empty);
  });
});
