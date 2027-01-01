#!/usr/bin/env node
// 느린 시험 찾기(2026-11-03). CI가 남긴 시험 시간(vitest JSON, playwright JSON)을 scripts/slow-tests.json의
// 기준과 비교해, 최근 몇 번의 실행에서 자꾸 기준을 넘는 시험을 라벨 `slow-test` 이슈 하나에 모은다.
// 지난 실행 기록은 그 이슈 본문 끝의 숨긴 JSON 블록에 이어 둔다(따로 저장소·artifact를 뒤지지 않는다).
// .github/workflows/slow-tests.yml이 main push CI가 성공한 뒤 돌린다. 어떤 일이 있어도 0으로 끝난다.
//
//   node scripts/slow-tests.mjs --unit unit.json --e2e e2e-1.json --e2e e2e-2.json [--selection selection.json] [--dry-run]
//
// CI가 바뀐 것만 시험하게 된 뒤(2026-11-04) 실행마다 돈 시험이 다르다. --selection(CI의 고르기 기록)과 결과에 나온
// 파일로 실행마다 무엇을 쟀는지 남기고, 시험마다 그 시험을 잰 실행만 센다(돌지 않은 시험을 빨라졌다고 읽지 않게).
//
// GITHUB_TOKEN·GITHUB_REPOSITORY가 없거나 --dry-run이면 이슈를 건드리지 않고 본문만 찍는다.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  readTimes,
  SHARD_SECONDS,
  specSeconds,
  timesFromReports,
} from "./affected-e2e.mjs";

export const LABEL = "slow-test";
const STATE_OPEN = "<!-- slow-tests-state";
const STATE_CLOSE = "-->";
/** 숨긴 기록이 이보다 크면 줄인다: 기준을 넘은 적 없는 시험, 파일 전체가 느린 파일의 시험 하나하나, 자리를 더 쓰는 종류의 옛 기록 차례(update) */
const STATE_MAX_CHARS = 40_000;
/** GitHub 이슈 본문 상한은 65,536자이고 넘으면 고치기가 통째로 실패한다. 이보다 길면 덜 필요한 것부터 뺀다(renderBody) */
const BODY_MAX_CHARS = 65_000;

const KIND_LABEL = {
  "unit-file": "단위 파일",
  "unit-test": "단위 시험",
  e2e: "화면 시험",
};
const KIND_ORDER = ["unit-file", "unit-test", "e2e"];

/** 저장소 기준 경로로. CI 작업마다 실행 위치(저장소를 받은 폴더)가 같지 않을 수 있어 알려진 첫 폴더로 찾는다 */
function toRepoPath(file, root) {
  const unix = path.resolve(root, file).split(path.sep).join("/");
  const m = unix.match(/\/((?:apps|packages|scripts)\/.*)$/);
  return m ? m[1] : path.relative(root, unix).split(path.sep).join("/");
}

function itemId(kind, name, file) {
  return createHash("sha1")
    .update(`${kind}\0${file}\0${name}`)
    .digest("hex")
    .slice(0, 10);
}

/** vitest JSON reporter 결과 → 파일·시험별 시간과 전체 시간 */
export function readVitest(report, root) {
  const items = [];
  const files = [];
  const start = report.startTime;
  let end = start;
  for (const f of report.testResults ?? []) {
    const file = toRepoPath(f.name, root);
    files.push(file);
    if (Number.isFinite(f.startTime) && Number.isFinite(f.endTime)) {
      end = Math.max(end, f.endTime);
      items.push({
        kind: "unit-file",
        name: file,
        file,
        ms: Math.round(f.endTime - f.startTime),
      });
    }
    for (const t of f.assertionResults ?? []) {
      if (t.status !== "passed" && t.status !== "failed") continue;
      if (typeof t.duration !== "number") continue;
      items.push({
        kind: "unit-test",
        name: t.fullName ?? t.title,
        // `-t`로 혼자 돌릴 때 쓴다(vitest는 describe까지 붙인 이름을 공백으로 잇지 않아 fullName으로는 안 맞는다)
        title: t.title,
        file,
        ms: Math.round(t.duration),
      });
    }
  }
  return { items, files, totalMs: Math.round(end - start) };
}

/** playwright JSON reporter 결과 → 화면 시험별 시간과 조각 전체 시간. 건너뛴 시험은 뺀다 */
export function readPlaywright(report, root) {
  const items = [];
  const files = new Set();
  const base = report.config?.rootDir ?? root;
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      const file = toRepoPath(path.resolve(base, spec.file), root);
      files.add(file);
      for (const test of spec.tests ?? []) {
        const last = test.results?.at(-1);
        if (!last || last.status === "skipped" || test.status === "skipped") {
          continue;
        }
        items.push({
          kind: "e2e",
          name: `[${test.projectName}] ${[...titles, spec.title].join(" › ")}`,
          file,
          line: spec.line,
          project: test.projectName,
          ms: Math.round(last.duration),
        });
      }
    }
    for (const s of suite.suites ?? []) walk(s, [...titles, s.title]);
  };
  // 맨 위 묶음은 파일이라 제목에 넣지 않는다
  for (const s of report.suites ?? []) walk(s, []);
  return {
    items,
    files: [...files],
    totalMs: Math.round(report.stats?.duration ?? 0),
  };
}

/** 이슈 본문에서 숨긴 기록을 꺼낸다. 없거나 깨졌으면 빈 기록 */
export function parseState(body) {
  const empty = { v: 1, items: {}, runs: [], firstSeen: {} };
  if (!body) return empty;
  const at = body.lastIndexOf(STATE_OPEN);
  if (at < 0) return empty;
  const end = body.indexOf(STATE_CLOSE, at + STATE_OPEN.length);
  if (end < 0) return empty;
  try {
    const json = JSON.parse(body.slice(at + STATE_OPEN.length, end));
    const s = json.v === 2 ? unpack(json) : json;
    return {
      v: 1,
      items: s.items ?? {},
      runs: Array.isArray(s.runs) ? s.runs : [],
      firstSeen: s.firstSeen ?? {},
      ...(s.drift?.length ? { drift: s.drift } : {}),
    };
  } catch {
    return empty;
  }
}

/**
 * 이슈에 적는 꼴(v 2). 시험과 파일을 목록에 한 번만 적고 나머지는 그 번호로 가리켜, 코드가 쓰는 꼴의 절반쯤이다.
 * 시험은 [종류, 파일, 이름(파일 전체면 0), 제목(이름이 제목으로 끝나면 그 길이), 줄, 프로젝트], 실행의 시간은
 * [시험, ms, 시험, ms, …]. 시험의 id는 종류·이름·파일로 다시 계산한다
 */
function pack(state) {
  const items = Object.entries(state.items);
  const at = new Map(items.map(([id], i) => [id, i]));
  const files = [...new Set(items.map(([, item]) => item.file))].sort((a, b) =>
    fileId(a) < fileId(b) ? -1 : 1,
  );
  const fileIds = files.map(fileId);
  return {
    ...state,
    v: 2,
    files,
    items: items.map(([, { kind, name, file, title, line, project }]) => [
      KIND_ORDER.indexOf(kind),
      files.indexOf(file),
      name === file ? 0 : name,
      title && name.endsWith(title) ? title.length : (title ?? 0),
      ...(line ? [line, project] : []),
    ]),
    runs: state.runs.map((r) => ({
      ...r,
      times: Object.entries(r.times).flatMap(([id, ms]) => [at.get(id), ms]),
      ...(r.ran
        ? {
            ran: Object.fromEntries(
              GROUPS.map((g) => [
                g,
                r.ran[g]?.map((id) => fileIds.indexOf(id)) ?? null,
              ]),
            ),
          }
        : {}),
    })),
    firstSeen: Object.entries(state.firstSeen).map(([id, day]) => [
      at.get(id),
      day,
    ]),
  };
}

function unpack({ files, ...state }) {
  const items = state.items.map(([kind, file, name, title, line, project]) => {
    const full = name || files[file];
    return {
      kind: KIND_ORDER[kind],
      name: full,
      file: files[file],
      ...(title
        ? { title: typeof title === "number" ? full.slice(-title) : title }
        : {}),
      ...(line ? { line } : {}),
      ...(project ? { project } : {}),
    };
  });
  const ids = items.map((i) => itemId(i.kind, i.name, i.file));
  const pairs = (flat) =>
    Array.from({ length: flat.length / 2 }, (_, i) => [
      ids[flat[2 * i]],
      flat[2 * i + 1],
    ]);
  return {
    ...state,
    items: Object.fromEntries(items.map((item, i) => [ids[i], item])),
    runs: state.runs.map((r) => ({
      ...r,
      times: Object.fromEntries(pairs(r.times)),
      ...(r.ran
        ? {
            ran: Object.fromEntries(
              GROUPS.map((g) => [
                g,
                r.ran[g]?.map((i) => fileId(files[i])) ?? null,
              ]),
            ),
          }
        : {}),
    })),
    firstSeen: Object.fromEntries(
      state.firstSeen.map(([i, day]) => [ids[i], day]),
    ),
  };
}

/** HTML 주석 안에 넣어도 닫히지 않게 `<`·`>`를 JSON 이스케이프로(JSON 밖에는 이 글자가 없다) */
function stateBlock(state) {
  const json = JSON.stringify(pack(state))
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e");
  return `${STATE_OPEN}\n${json}\n${STATE_CLOSE}`;
}

/** 실행과 시험을 짝지을 때마다 같은 파일을 묻는다(시험이 많으면 수십만 번). 해시는 파일마다 한 번만 센다 */
const idOfFile = new Map();
function fileId(file) {
  const known = idOfFile.get(file);
  if (known) return known;
  const id = createHash("sha1").update(file).digest("hex").slice(0, 8);
  idOfFile.set(file, id);
  return id;
}

const KIND_GROUP = { "unit-file": "unit", "unit-test": "unit", e2e: "e2e" };
const GROUPS = ["unit", "e2e"];
const GROUP_LABEL = { unit: "단위 시험", e2e: "화면 시험" };

/**
 * 그 실행에서 이 시험을 쟀는가. CI가 바뀐 것만 시험하게 된 뒤(2026-11-04) 실행마다 돈 파일이 다르다.
 * run.ran이 없거나(옛 기록) 종류별 값이 null이면 전부 돈 실행, 배열이면 그 파일(fileId)만 돌았다
 */
function measured(run, item) {
  const ran = run.ran?.[KIND_GROUP[item.kind]];
  return ran == null || ran.includes(fileId(item.file));
}

/** 그 종류를 전부 쟀는가(고른 것만 잰 실행은 아니다) */
const isFull = (run, group) => run.ran?.[group] == null;

/**
 * 판단에 필요한 실행만 남긴다(2026-12-22). 최근 keep번만 남기면, 하루에 그보다 많이 머지한 날 매일 전체 실행이
 * 밀려나 거기서만 재는 화면 시험과 잘 안 바뀌는 단위 시험의 기록이 사라진다. 그래서 다음을 함께 남긴다.
 *   ① 최근 keep번 ② 종류마다 전부 잰 최근 window번 ③ 기록에 있는 시험마다 그것을 잰 최근 window번
 * ③이 있어야 고친 뒤 빨라진 일부 실행이 먼저 사라져 옛 전체 실행만 보고 다시 느리다고 하지 않는다.
 * 돈 파일 목록은 기록에 있는 시험의 파일만 남기고 개수를 따로 적는다. 목록에 없던 시험이 나중에 느려져도, 빠진 것은
 * 기준을 넘지 않은 실행뿐이라 넘은 횟수는 그대로다. 시험의 시간도 그것을 잰 최근 window번 것만 남긴다. 그보다 옛
 * 시간은 다시 쓰이지 않는다
 */
function retain(runs, items, { keep, window }) {
  const seen = new Set(runs.flatMap((r) => Object.keys(r.times)));
  const tracked = Object.entries(items).filter(([id]) => seen.has(id));
  const needed = new Set(runs.slice(-keep));
  const need = (list) => {
    for (const r of list) needed.add(r);
  };
  for (const g of GROUPS) need(runs.filter((r) => isFull(r, g)).slice(-window));
  const recent = new Map(runs.map((r) => [r, new Set()]));
  for (const [id, item] of tracked) {
    const list = runs.filter((r) => measured(r, item)).slice(-window);
    need(list);
    for (const r of list) recent.get(r).add(id);
  }
  const files = new Set(tracked.map(([, item]) => fileId(item.file)));
  return runs
    .filter((r) => needed.has(r))
    .map((r) => {
      const times = Object.fromEntries(
        Object.entries(r.times).filter(([id]) => recent.get(r).has(id)),
      );
      if (!r.ran) return { ...r, times };
      const ran = {};
      const ranCount = {};
      for (const g of GROUPS) {
        ran[g] = r.ran[g]?.filter((id) => files.has(id)) ?? null;
        ranCount[g] = (r.ranCount ? r.ranCount[g] : r.ran[g]?.length) ?? null;
      }
      return { ...r, times, ran, ranCount };
    });
}

/** 그 실행에 이 종류를 잰 기록이 남아 있는가 */
const hasGroup = (run, group) =>
  isFull(run, group) || run.ran[group].length > 0;

/** 그 실행에서 이 종류의 기록만 버린다. 잰 적 없는 것으로 남아 빨라졌다고 읽지 않는다. 전체 시간과 잰 파일 수는 둔다 */
function dropGroup(run, group, items) {
  return {
    ...run,
    times: Object.fromEntries(
      Object.entries(run.times).filter(
        ([id]) => KIND_GROUP[items[id].kind] !== group,
      ),
    ),
    ran: { unit: null, e2e: null, ...run.ran, [group]: [] },
    ranCount: { unit: null, e2e: null, ...run.ranCount },
  };
}

/**
 * 느린 시험이 없다고 말하기에 기록이 모자란 종류. 모든 시험을 minHits번은 재 봐야 자꾸 느린 것이 있는지 안다
 */
export function lackingGroups(state, { minHits }) {
  return GROUPS.map((group) => ({
    group,
    full: state.runs.filter((r) => isFull(r, group)).length,
  })).filter(({ full }) => full < minHits);
}

/**
 * 화면 시험을 조각에 나눌 때 쓰는 시간 기준(scripts/e2e-times.json)이 실제와 조각 하나 몫의 절반 넘게 다른 spec.
 * 시험이 불어난 spec 하나를 가볍다고 보면 그 조각만 길어진다(2026-12-24 tutorial: 기준 30.5초, 실제 약 1,160초)
 */
export function timesDrift(actual, times) {
  return Object.entries(actual)
    .map(([spec, now]) => ({
      spec,
      was: Math.round(specSeconds(times, spec)),
      now: Math.round(now),
    }))
    .filter(({ was, now }) => Math.abs(now - was) > SHARD_SECONDS / 2)
    .sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was));
}

/** 이슈에 올릴 어긋난 기준: 화면 시험을 전부 잰 실행에서 minHits번 이어서 어긋난 것(한 번 우연히 느린 것은 뺀다) */
export const steadyDrift = (state, { minHits }) =>
  (state.drift ?? []).filter(({ hits }) => hits >= minHits);

/**
 * 이번 실행을 기록에 더하고 이슈에 올릴 시험을 고른다. 화면 시험을 전부 잰 실행이면 current.drift(timesDrift)로
 * 어긋난 기준을 새로 적고, 일부만 잰 실행이면 앞에서 적은 것을 그대로 둔다.
 * current: { items, unitMs, e2eMs: number[], ran?: { unit, e2e } }(ran은 종류별로 null=전부 또는 돈 파일 경로 배열),
 * meta: { at: "YYYY-MM-DD", sha }.
 * 시험마다 "그 시험을 잰" 최근 window번 실행으로 판단한다. 고른 시험만 돈 실행에서 빠진 시험을 "빨라졌다"로 읽지
 * 않게(빠진 실행은 세지 않는다). 어떤 실행을 남기는지는 retain에 있다
 */
export function update(prev, current, config, meta) {
  const { limits, window, minHits, watchRatio } = config;
  const keep = Math.max(config.keep ?? window, window);
  const items = { ...prev.items };
  const times = {};
  for (const it of current.items) {
    const limit = limits[it.kind];
    if (!limit || it.ms < limit * watchRatio) continue;
    const id = itemId(it.kind, it.name, it.file);
    times[id] = Math.max(times[id] ?? 0, it.ms);
    items[id] = {
      kind: it.kind,
      name: it.name,
      file: it.file,
      ...(it.title ? { title: it.title } : {}),
      ...(it.line ? { line: it.line } : {}),
      ...(it.project ? { project: it.project } : {}),
    };
  }
  const ranIds = (files) => (files == null ? null : files.map(fileId).sort());
  const partial = current.ran?.unit != null || current.ran?.e2e != null;
  let runs = retain(
    [
      ...prev.runs,
      {
        at: meta.at,
        sha: meta.sha,
        unitMs: current.unitMs ?? null,
        e2eMs: current.e2eMs ?? [],
        times,
        ...(partial
          ? {
              ran: {
                unit: ranIds(current.ran.unit),
                e2e: ranIds(current.ran.e2e),
              },
            }
          : {}),
      },
    ],
    items,
    { keep, window },
  );

  // 그 시험을 잰 최근 window번
  const recent = (id, rs = runs) =>
    rs.filter((r) => items[id] && measured(r, items[id])).slice(-window);
  const overIn = (id) =>
    recent(id).filter((r) => (r.times[id] ?? 0) > limits[items[id]?.kind]);
  const slowIds = Object.keys(items).filter(
    (id) => items[id] && overIn(id).length >= minHits,
  );
  const firstSeen = {};
  for (const id of slowIds) {
    firstSeen[id] = prev.firstSeen[id] ?? overIn(id)[0].at;
  }

  // 이어서 몇 번 어긋났는지 함께 적는다. 한 번이라도 맞으면 처음부터 센다
  const drift =
    current.drift?.map((d) => ({
      ...d,
      hits: 1 + (prev.drift?.find((p) => p.spec === d.spec)?.hits ?? 0),
    })) ?? prev.drift;
  /** 이 실행들만 남긴 기록. 이름표와 돈 파일 목록은 남은 실행에 시간이 있는 시험 것만 */
  const stateOf = (rs) => {
    const used = new Set(rs.flatMap((r) => Object.keys(r.times)));
    const only = (byId) =>
      Object.fromEntries(Object.entries(byId).filter(([id]) => used.has(id)));
    const files = new Set([...used].map((id) => fileId(items[id].file)));
    return {
      v: 1,
      items: only(items),
      runs: rs.map((r) =>
        r.ran
          ? {
              ...r,
              ran: Object.fromEntries(
                GROUPS.map((g) => [
                  g,
                  r.ran[g]?.filter((f) => files.has(f)) ?? null,
                ]),
              ),
            }
          : r,
      ),
      firstSeen: only(firstSeen),
      ...(drift?.length ? { drift } : {}),
    };
  };
  /** 줄이기 전 기록. 이번 표는 이것으로 쓴다 */
  const kept = runs;
  const tooBig = (s) => stateBlock(s).length > STATE_MAX_CHARS;
  let state = stateOf(runs);
  // 크면 남긴 실행에서 한 번도 기준을 넘지 않은 시험부터 버린다. 넘은 횟수는 그대로고 표에 「—」로 보일 뿐이다.
  // 옛 실행부터 버리면 매일 전체 실행이 먼저 사라져, 느린 화면 시험이 많을수록 하나도 못 올린다(2026-12-24)
  if (tooBig(state)) {
    const ever = new Set(
      runs.flatMap((r) =>
        Object.keys(r.times).filter(
          (id) => r.times[id] > limits[items[id]?.kind],
        ),
      ),
    );
    runs = runs.map((r) => ({
      ...r,
      times: Object.fromEntries(
        Object.entries(r.times).filter(([id]) => ever.has(id)),
      ),
    }));
    state = stateOf(runs);
  }
  // 그래도 크면 파일 전체가 기준을 넘은 파일의 시험 하나하나를 덜어 낸다. 파일은 그대로 표에 남는다
  if (tooBig(state)) {
    const over = new Set(
      runs.flatMap((r) =>
        Object.keys(r.times)
          .filter(
            (id) =>
              items[id].kind === "unit-file" &&
              r.times[id] > limits["unit-file"],
          )
          .map((id) => items[id].file),
      ),
    );
    runs = runs.map((r) => ({
      ...r,
      times: Object.fromEntries(
        Object.entries(r.times).filter(
          ([id]) =>
            !(items[id].kind === "unit-test" && over.has(items[id].file)),
        ),
      ),
    }));
    state = stateOf(runs);
  }
  // 그래도 크면 자리를 더 쓰는 종류의 가장 옛 기록부터 버린다. 실행을 통째로 버리면 느린 단위 시험이 많을 때 매일 전체
  // 실행이 밀려나, 거기서만 재는 화면 시험이 하나도 남지 않는다(2026-12-25). 종류마다 새 기록부터 남으므로 옛 값으로
  // 되돌아가지 않고, 전체 실행까지 버렸으면 lackingGroups가 모자란다고 알린다
  const sizeWithout = (group) =>
    stateBlock(stateOf(runs.map((r) => dropGroup(r, group, items)))).length;
  while (tooBig(state) && runs.length > 1) {
    const group = sizeWithout("unit") < sizeWithout("e2e") ? "unit" : "e2e";
    const oldest = runs.find((r) => hasGroup(r, group));
    if (!oldest) break;
    const newest = runs.at(-1);
    runs = runs
      .filter((r) => r === newest || GROUPS.some((g) => hasGroup(r, g)))
      .map((r) => (r === oldest ? dropGroup(r, group, items) : r));
    state = stateOf(runs);
  }

  const slow = slowIds
    .map((id) => ({
      id,
      ...items[id],
      limit: limits[items[id].kind],
      times: recent(id, kept).map((r) => r.times[id] ?? null),
      firstSeen: firstSeen[id],
    }))
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        Math.max(...b.times) - Math.max(...a.times),
    );
  return { state, slow };
}

const shortSha = (sha) => (sha ? `\`${sha.slice(0, 7)}\`` : "");
const sec = (ms) => `${(ms / 1000).toFixed(1)}초`;
/** 표 칸 안에서 `|`가 칸을 나누지 않고, `<`·`>`가 HTML(숨긴 기록의 주석 끝 포함)로 읽히지 않게 */
const cell = (s) =>
  String(s).replace(/\|/g, "\\|").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const shellQuote = (s) => `'${s.replace(/'/g, "'\\''")}'`;
const regexEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 혼자 돌려 보는 명령 한 줄(저장소 맨 위에서) */
export function soloCommand(item) {
  if (item.kind === "unit-file") {
    return `pnpm vitest run ${item.file}`;
  }
  if (item.kind === "unit-test") {
    return `pnpm vitest run ${item.file} -t ${shellQuote(`${regexEscape(item.title ?? item.name)}$`)}`;
  }
  const spec = item.file.replace(/^apps\/web\//, "");
  return `pnpm --filter @game/web exec playwright test ${spec}:${item.line} --project=${item.project} --workers=1`;
}

/**
 * 이슈 본문(한국어). 끝에 다음 실행이 읽을 기록을 숨겨 둔다. 너무 길면 혼자 돌려 보는 명령, 파일 전체가 이미 표에 있는
 * 단위 시험, 종류마다 많이 걸린 것 뒤의 나머지 차례로 뺀다
 */
export function renderBody(state, slow, config, meta = {}) {
  const listed = new Set(
    slow.filter((s) => s.kind === "unit-file").map((s) => s.file),
  );
  const brief = slow.filter(
    (s) => !(s.kind === "unit-test" && listed.has(s.file)),
  );
  const top = (n) =>
    KIND_ORDER.flatMap((k) => brief.filter((s) => s.kind === k).slice(0, n));
  const tries = [
    [slow, slow],
    [slow, []],
    [brief, []],
    ...[60, 30, 15, 5].map((n) => [top(n), []]),
  ];
  let body;
  for (const [rows, solo] of tries) {
    body = bodyText(state, slow, config, meta, rows, solo);
    if (body.length <= BODY_MAX_CHARS) break;
  }
  return body;
}

/** rows: 표에 적을 시험, solo: 혼자 돌려 보는 명령을 적을 시험 */
function bodyText(state, slow, config, meta, rows, solo) {
  const { limits, window, minHits } = config;
  const last = state.runs.at(-1);
  const lines = [];
  lines.push(
    `main CI가 성공할 때마다 시험 시간을 재서, 기준을 자꾸 넘는 시험을 여기에 모은다. 그 시험을 잰 최근 ${window}번 실행 가운데 ${minHits}번 이상 넘은 것만 올린다(한 번 우연히 느린 것은 뺀다. CI는 바뀐 것만 시험하므로 그 시험이 돌지 않은 실행은 세지 않는다).`,
    "",
    `기준(CI에서 잰 시간, \`scripts/slow-tests.json\`): 단위 시험 파일 ${sec(limits["unit-file"])} · 단위 시험 하나 ${sec(limits["unit-test"])} · 화면 시험 하나 ${sec(limits.e2e)}.`,
    `마지막 갱신: ${last?.at ?? "-"} ${shortSha(last?.sha)}${meta.runUrl ? ` ([CI 실행](${meta.runUrl}))` : ""}`,
    "",
  );
  const lacking = lackingGroups(state, config);
  for (const { group, full } of lacking) {
    const some = slow.some((s) => KIND_GROUP[s.kind] === group);
    lines.push(
      `${GROUP_LABEL[group]}은 전체를 잰 기록이 ${full}번뿐이라 ${some ? "표에 없는 느린 시험이 더 있을 수 있다" : "느린 시험이 있는지 아직 모른다"}(${minHits}번부터 ${some ? "모두 " : ""}판단한다).`,
      "",
    );
  }
  if (slow.length === 0) {
    if (lacking.length === 0) {
      lines.push("지금은 기준을 넘는 시험이 없다.", "");
    }
  } else {
    lines.push(
      `### 기준을 넘는 시험 ${slow.length}개`,
      "",
      "| 종류 | 시험 | 파일 | 잰 최근 시간(옛 → 새) | 기준 | 처음 본 날 |",
      "|---|---|---|---|---|---|",
    );
    for (const s of rows) {
      const where = s.line ? `${s.file}:${s.line}` : s.file;
      const recent = s.times.map((t) => (t == null ? "—" : sec(t))).join(" · ");
      lines.push(
        `| ${KIND_LABEL[s.kind]} | ${cell(s.kind === "unit-file" ? "(파일 전체)" : s.name)} | \`${cell(where)}\` | ${recent} | ${sec(s.limit)} | ${s.firstSeen} |`,
      );
    }
    if (rows.length < slow.length) {
      lines.push(
        "",
        `본문이 길어 ${slow.length - rows.length}개는 표에서 뺐다(파일 전체가 표에 있는 단위 시험부터).`,
      );
    }
    lines.push(
      "",
      "`—`는 그 실행에서 기준을 넘지 않았다는 뜻이다(기록을 줄이려고, 기준의 80% 아래거나 기록이 넘쳐 버린 값은 적지 않는다). 그 시험이 돌지 않은 실행은 칸에 넣지 않는다.",
      "",
      ...(solo.length
        ? [
            "#### 혼자 돌려 보기(저장소 맨 위에서. 화면 시험은 먼저 `pnpm --filter @game/web build`)",
            "",
            "```sh",
            ...solo.map(soloCommand),
            "```",
            "",
          ]
        : []),
      "고칠 때는 CLAUDE.md 시험 규칙을 따른다: 확인할 지점까지만 두고, 덱·판 수·참가자 수는 역할에 필요한 만큼, 운은 결정적으로, 시간 상한을 늘려 덮지 않는다. 이 감시가 재지 않는 곳(모듈 맨 위·beforeAll 등)으로 일을 옮겨 숫자만 줄이지 않는다. 고쳐서 main에 올리면 다음 실행들에서 기준 안으로 들어와 표에서 빠지고, 모두 빠지면 이 이슈가 닫힌다.",
      "",
    );
  }
  const drift = steadyDrift(state, config);
  if (drift.length) {
    lines.push(
      "### 조각 나누기 기준이 실제와 다르다",
      "",
      "CI는 `scripts/e2e-times.json`의 시간으로 화면 시험을 조각에 나눈다. 아래 spec은 기준과 실제가 크게 달라 한 조각만 길어질 수 있다. 시험이 불어난 까닭을 먼저 보고, 그 파일의 notes대로 기준을 새로 쓴다.",
      "",
      "| spec | 기준 | 실제 |",
      "|---|---|---|",
      ...drift.map(
        ({ spec, was, now }) => `| \`${cell(spec)}\` | ${was}초 | ${now}초 |`,
      ),
      "",
    );
  }
  lines.push(
    "### 전체 시간",
    "",
    "| 실행 | 단위 시험 전체 | 화면 시험 조각 |",
    "|---|---|---|",
  );
  // 고른 시험만 돈 실행은 「일부」를 붙인다(전체 시간이 줄어도 빨라진 것이 아니다)
  // 개수가 없으면 전부 돈 실행이다(시험마다의 기록은 자리가 모자라 버렸을 수 있다)
  const part = (r, group) => {
    const n = r.ranCount ? r.ranCount[group] : r.ran?.[group]?.length;
    return n == null ? "" : ` (일부 ${n}파일)`;
  };
  for (const r of state.runs) {
    lines.push(
      `| ${r.at} ${shortSha(r.sha)} | ${r.unitMs == null ? "—" : `${sec(r.unitMs)}${part(r, "unit")}`} | ${r.e2eMs.length ? `${r.e2eMs.map(sec).join(" · ")}${part(r, "e2e")}` : "—"} |`,
    );
  }
  lines.push("", stateBlock(state), "");
  return lines.join("\n");
}

/** 이슈 제목: 남은 개수가 목록에서 바로 보이게 */
export function issueTitle(slow, lacking = [], drift = []) {
  if (slow.length) return `느린 시험 ${slow.length}개: 기준을 넘는 시험 고치기`;
  if (drift.length) return "느린 시험: 화면 시험 조각 기준 새로 쓰기";
  return lacking.length
    ? "느린 시험: 기록이 모자라 아직 모름"
    : "느린 시험: 지금은 없음";
}

/** 이슈를 열지 닫을지. 기록이 모자라 모르면 지금 상태(current)를 그대로 두고, 새로 만드는 이슈면 닫아 둔다 */
export function issueStateOf(slow, lacking, current, drift = []) {
  if (slow.length || drift.length) return "open";
  return lacking.length ? (current ?? "closed") : "closed";
}

async function github(method, url, body) {
  const repo = process.env.GITHUB_REPOSITORY;
  const res = await fetch(`https://api.github.com/repos/${repo}${url}`, {
    method,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = new Error(`${method} ${url}: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/** 라벨이 붙은 이슈 하나(열린 것 우선, 없으면 가장 먼저 만든 닫힌 것) */
async function findIssue() {
  const list = await github(
    "GET",
    `/issues?labels=${LABEL}&state=all&sort=created&direction=asc&per_page=100`,
  );
  const issues = list.filter((i) => !i.pull_request);
  return issues.find((i) => i.state === "open") ?? issues[0] ?? null;
}

/**
 * CI 고르기 기록(scripts/affected-e2e.mjs --selection-out)과 결과에 나온 파일로, 종류마다 전부 돌았는지(null)
 * 돈 파일 목록인지 정한다. 기록이 없으면 결과에 나온 파일만 잰 것으로 본다. 전부 돌았어도 결과 파일을 다 받지 못했으면
 * (e2eParts: 받은 조각 수) 받은 것만 잰 것으로 본다. 받지 못한 시험을 빨라졌다고 읽지 않게
 */
export function ranOf(
  selection,
  ranFiles,
  e2eParts = selection?.shards ?? null,
) {
  const e2eWhole =
    ranFiles.e2e.length > 0 && e2eParts === (selection?.shards ?? e2eParts);
  return {
    unit:
      selection?.unit === "all" && ranFiles.unit.length > 0
        ? null
        : ranFiles.unit,
    e2e: selection?.e2e === "all" && e2eWhole ? null : ranFiles.e2e,
  };
}

function parseArgs(argv) {
  const args = { unit: [], e2e: [], dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--unit") args.unit.push(argv[++i]);
    else if (a === "--e2e") args.e2e.push(argv[++i]);
    else if (a === "--limits") args.limits = argv[++i];
    else if (a === "--selection") args.selection = argv[++i];
    else if (a === "--dry-run") args.dryRun = true;
  }
  return args;
}

function readJson(file) {
  if (!file || !existsSync(file)) {
    console.log(`::warning::시험 시간 파일이 없다: ${file}`);
    return null;
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

async function main() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const args = parseArgs(process.argv.slice(2));
  const root = process.cwd();
  const config = JSON.parse(
    readFileSync(args.limits ?? path.join(here, "slow-tests.json"), "utf8"),
  );

  const current = { items: [], unitMs: null, e2eMs: [] };
  const ranFiles = { unit: [], e2e: [] };
  const e2eReports = [];
  for (const f of args.unit) {
    const r = readJson(f);
    if (!r) continue;
    const v = readVitest(r, root);
    current.items.push(...v.items);
    ranFiles.unit.push(...v.files);
    current.unitMs = v.totalMs;
  }
  for (const f of args.e2e) {
    const r = readJson(f);
    if (!r) continue;
    const p = readPlaywright(r, root);
    current.items.push(...p.items);
    ranFiles.e2e.push(...p.files);
    current.e2eMs.push(p.totalMs);
    e2eReports.push(r);
  }
  current.ran = ranOf(
    args.selection ? readJson(args.selection) : null,
    ranFiles,
    current.e2eMs.length,
  );
  const times = readTimes(path.join(here, "e2e-times.json"));
  if (current.ran.e2e === null && times)
    current.drift = timesDrift(timesFromReports(e2eReports), times);
  if (current.items.length === 0) {
    console.log("::warning::시험 시간이 하나도 없어 이슈를 건드리지 않는다");
    return;
  }

  const online =
    !args.dryRun && process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY;
  const issue = online ? await findIssue() : null;
  const { state, slow } = update(parseState(issue?.body), current, config, {
    at: new Date().toISOString().slice(0, 10),
    sha: process.env.SHA ?? process.env.GITHUB_SHA ?? "",
  });
  const body = renderBody(state, slow, config, {
    runUrl: process.env.RUN_URL,
  });
  const lacking = lackingGroups(state, config);
  const drift = steadyDrift(state, config);
  const title = issueTitle(slow, lacking, drift);
  console.log(title);
  for (const s of slow) console.log(`  ${KIND_LABEL[s.kind]} ${s.name}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## ${title}\n\n${body.slice(0, body.lastIndexOf(STATE_OPEN))}`,
    );
  }
  if (!online) {
    console.log(body);
    return;
  }

  // 첫 실행에서 나중을 위해 기록만 남길 때도 이슈가 있어야 한다(기록은 닫힌 이슈 본문에도 이어 둔다)
  const state_ = issueStateOf(slow, lacking, issue?.state, drift);
  if (!issue) {
    try {
      await github("POST", "/labels", {
        name: LABEL,
        color: "fbca04",
        description: "CI에서 기준보다 오래 걸리는 시험(scripts/slow-tests.mjs)",
      });
    } catch (e) {
      if (e.status !== 422) throw e; // 422: 이미 있다
    }
    const created = await github("POST", "/issues", {
      title,
      body,
      labels: [LABEL],
    });
    if (state_ === "closed") {
      await github("PATCH", `/issues/${created.number}`, {
        state: "closed",
        state_reason: "completed",
      });
    }
    console.log(`이슈 #${created.number}을 만들었다(${state_})`);
    return;
  }
  await github("PATCH", `/issues/${issue.number}`, {
    title,
    body,
    state: state_,
    ...(state_ === "closed" ? { state_reason: "completed" } : {}),
  });
  console.log(`이슈 #${issue.number}을 고쳤다(${state_})`);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  // 느린 시험 알림 때문에 CI가 떨어지지 않게 늘 0으로 끝난다
  main().catch((e) => {
    console.log(`::warning::느린 시험 이슈를 고치지 못했다: ${e.message}`);
  });
}
