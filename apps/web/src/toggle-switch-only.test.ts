/*
 * 켜고 끄는 설정은 모든 화면에서 공용 `components/ToggleSwitch`로 둔다(docs/standing-rules.md 3절).
 * 웹 소스에 체크 상자(`type="checkbox"` 입력 칸이나 `role="checkbox"`)가 다시 들어오면 실패한다.
 * 여러 개 고르기라 체크 상자가 맞는 자리만 아래 예외 목록에 둔다. 예외는 파일이 아니라 자리(태그 안 표지)로 정해,
 * 같은 파일에 켜고 끄는 체크 상자가 새로 들어와도 잡힌다.
 */
import { describe, expect, it } from "vitest";

const FILES: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** 여러 개 고르기라 체크 상자로 남기는 자리: 파일과 그 태그에만 있는 표지, 근거 */
const MULTI_PICK = [
  {
    file: "./cube/components/TrainApp.tsx",
    marker: "data-case-pick",
    why: "공식 연습 「고른 것만」에서 상황 목록의 여러 칸을 함께 고른다(칸마다 이름은 상황 이름). 켜고 끄는 설정 하나가 아니라 목록에서 여럿 고르기다.",
  },
];

const CHECKBOX =
  /\b(?:type|role)=(?:"checkbox"|'checkbox'|\{\s*["'`]checkbox["'`]\s*\})/g;

type Place = { file: string; line: number; tag: string };

/** 체크 상자를 쓴 자리와 그 태그 글(여는 `<`부터 태그 끝까지) */
function checkboxPlaces(files: Record<string, string>): Place[] {
  const out: Place[] = [];
  for (const [file, src] of Object.entries(files)) {
    for (const m of src.matchAll(CHECKBOX)) {
      const start = src.lastIndexOf("<", m.index);
      // 태그 끝: 스스로 닫는 `/>`, 또는 화살표 함수(`=>`)가 아닌 `>`
      const rest = src.slice(m.index);
      const end = /\/>|(?<!=)>/.exec(rest);
      const tag = src.slice(start, m.index + (end ? end.index : rest.length));
      out.push({ file, line: src.slice(0, m.index).split("\n").length, tag });
    }
  }
  return out;
}

const allowed = (p: Place) =>
  MULTI_PICK.some((x) => x.file === p.file && p.tag.includes(x.marker));

describe("켜고 끄는 설정은 체크 상자 대신 공용 ToggleSwitch로", () => {
  it("웹 화면 전체에 type·role이 checkbox인 칸이 예외 자리 밖에 없다", () => {
    expect(Object.keys(FILES).length).toBeGreaterThan(300);
    const found = checkboxPlaces(FILES)
      .filter((p) => !allowed(p))
      .map((p) => `${p.file}:${p.line}`);
    expect(found).toEqual([]);
  });

  it("예외 자리마다 근거가 있고 그 자리가 아직 소스에 있다(지운 뒤 남은 예외가 없다)", () => {
    const places = checkboxPlaces(FILES);
    for (const x of MULTI_PICK) {
      expect(x.why.length, x.file).toBeGreaterThan(20);
      const hits = places.filter((p) => p.file === x.file && allowed(p));
      expect(hits.length, x.file).toBe(1);
    }
  });

  it("점검이 type·role 표기를 모두 잡고, 예외 표지가 없는 같은 파일의 체크 상자도 잡는다", () => {
    const src = [
      '<input type="checkbox" checked={a} />',
      "<input type='checkbox' checked={b} />",
      '<input type={"checkbox"} checked={c} />',
      '<div role="checkbox" aria-checked={d} onClick={() => setD(!d)}>',
      '<input type="radio" checked={e} />',
      "<ToggleSwitch on={f} onChange={setF}>이름</ToggleSwitch>",
      '<input type="checkbox" data-case-pick={g} onChange={() => pick(g)} />',
    ].join("\n");
    const found = checkboxPlaces({ "./cube/components/TrainApp.tsx": src })
      .filter((p) => !allowed(p))
      .map((p) => p.line);
    expect(found).toEqual([1, 2, 3, 4]);
  });
});
