import { NAME_DOT } from "@/lib/bracket-josa";
import { wa } from "@/lib/josa";

import { RichText } from "../tutorial/RichText";
import type { RuleList } from "./rule-list";

/** 기본 규칙과 다른 옵션 하나: 옵션 화면에 적힌 이름과 고른 값 */
export interface RuleDiff {
  label: string;
  value: string;
}

/** 켜고 끄는 옵션의 값 */
export const onOff = (on: boolean) => (on ? "켬" : "끔");

/**
 * 규칙 이름 한 줄과 기본 규칙과 다른 옵션 목록. 대기실과 판 중 설정 메뉴가 함께 쓴다.
 * 기본 규칙 그대로면 이름만 보인다
 */
export function RuleDiffList({ title, base, diffs }: RuleList) {
  return (
    <div data-rule-list className="flex flex-col gap-1.5 text-xs">
      <p className="opacity-70">
        {/* 줄이 바뀌어도 「·」가 줄 첫머리에 오지 않게 한다 */}
        <RichText text={title.replaceAll(" · ", NAME_DOT)} />
      </p>
      {base && diffs.length > 0 && (
        <h3 className="mt-1 font-semibold">
          <RichText text={`${wa(base)} 다른 규칙`} />
        </h3>
      )}
      {diffs.length > 0 && (
        <dl className="flex flex-col divide-y divide-white/10 rounded-lg bg-white/5 px-2.5 py-0.5">
          {diffs.map((d) => (
            <div key={d.label} className="flex justify-between gap-3 py-1">
              <dt className="opacity-80">
                <RichText text={d.label} />
              </dt>
              <dd className="max-w-[55%] shrink-0 text-right font-semibold">
                <RichText text={d.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
