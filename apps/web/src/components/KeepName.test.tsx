// 이름만 놓이는 칸은 문장과 달리 끝의 괄호 풀이 앞에서 줄을 바꾼다(고정 규칙 3절, 2026-12-26). 줄이 실제로 바뀌는 자리는
// 화면 시험 `cube-solo.spec.ts` 「설정: 키 배치 「사용자」…」가 본다. 앱은 `TextWrapTests`가 같은 예로 본다.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KeepJosa } from "./KeepJosa";
import { KeepName } from "./KeepName";

const plain = (html: string) => html.replace(/<[^>]+>/g, "");

describe("KeepName", () => {
  it.each([
    ["뒤 살짝 보기(누르는 동안)", "(누르는 동안)"],
    ["코너: 헤드라이트 하나(이웃 바꾸기, T퍼뮤)", "(이웃 바꾸기, T퍼뮤)"],
  ])("%s: 풀이를 앞말과 묶지 않고 한 덩이로 둔다", (name, note) => {
    const html = renderToStaticMarkup(<KeepName text={name} />);
    expect(plain(html)).toBe(name);
    const [head, tail] = html.split('<span class="inline-block"');
    expect(plain(head as string)).toBe(name.slice(0, -note.length));
    expect(plain(`<span${tail}`)).toBe(note);
  });

  it.each(["OLL 22 파이(Pi)", "축소법(처음 맞추기) 해법", "모서리 (흰색 앞)"])(
    "%s: 빈칸이 든 풀이로 끝나지 않으면 문장과 같게 그린다",
    (name) => {
      expect(renderToStaticMarkup(<KeepName text={name} />)).toBe(
        renderToStaticMarkup(<KeepJosa text={name} />),
      );
    },
  );
});
