import { NAME_DOT } from "@/lib/bracket-josa";
import { cn } from "@/lib/cn";
import { wa } from "@/lib/josa";
import { CHANGED_LOOK } from "../lobby-change";
import { RichText } from "../tutorial/RichText";
import type { RuleChange } from "./rule-change";
import type { RuleList } from "./rule-list";

/** 기본 규칙과 다른 옵션 하나: 옵션 화면에 적힌 이름과 고른 값 */
export interface RuleDiff {
  label: string;
  value: string;
  /** 인원에 따라 이름이 달라지는 옵션을 같은 옵션으로 알아보는 열쇠. 없으면 이름으로 알아본다 */
  key?: string;
}

/** 방금 바뀐 줄. 바탕을 좌우로 조금 넓혀, 켜지고 꺼져도 글자 자리는 그대로다 */
const CHANGED = cn("-mx-2 px-2", CHANGED_LOOK);

/** 켜고 끄는 옵션의 값 */
export const onOff = (on: boolean) => (on ? "켬" : "끔");

/**
 * 규칙 이름 한 줄과 기본 규칙과 다른 옵션 목록. 대기실과 판 중 설정 메뉴가 함께 쓴다.
 * 기본 규칙 그대로면 이름만 보인다. `change`가 있으면 바뀐 줄이나 목록 전체를 밝힌다
 */
export function RuleDiffList({
  title,
  base,
  diffs,
  change = null,
}: RuleList & { change?: RuleChange | null }) {
  return (
    <div
      data-rule-list
      data-rule-changed={change?.whole || undefined}
      className={cn(
        "flex flex-col gap-1.5 text-xs",
        change?.whole && cn(CHANGED, "-my-1.5 rounded-lg py-1.5"),
      )}
    >
      <p
        data-rule-changed={change?.title || undefined}
        className={change?.title ? cn(CHANGED, "rounded") : "opacity-70"}
      >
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
            <div
              key={d.label}
              data-rule-changed={change?.labels.has(d.label) || undefined}
              className={cn(
                "flex justify-between gap-3 py-1",
                change?.labels.has(d.label) && CHANGED,
              )}
            >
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
