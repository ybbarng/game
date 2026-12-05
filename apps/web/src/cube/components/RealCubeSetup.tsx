"use client";

// 실물 큐브를 들고 따라 하는 사람의 「내 큐브로 같은 상황 만들기」(2026-12-05 처음 온 사람 점검, docs/47 16-78): 시연·해 보기·
// 따라 하기는 정해 둔 상황에서 시작하는데 실물 큐브로 따라 하는 사람은 그 상황을 만들 길이 없었다. 쪽 아래에 접어 두고(펼칠
// 때만 보인다), 맞춘 큐브에서 칠 수를 보인다(learn/real-setup.ts). 표기를 배우기 전 강은 수마다 말로.
import { KeepJosa } from "@/components/KeepJosa";
import { realSetup } from "../learn/real-setup";
import type { Lesson, LessonStep } from "../learn/types";

export function RealCubeSetup({
  lesson,
  step,
}: {
  lesson: Lesson;
  step: LessonStep;
}) {
  const setup = realSetup(lesson, step);
  if (!setup) return null;
  return (
    <details
      className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm"
      data-real-setup={setup.kind}
    >
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-white/80">
        내 큐브로 같은 상황 만들기
      </summary>
      <div className="flex flex-col gap-2 break-keep pb-3 text-white/80">
        <p>
          <KeepJosa text={setup.lead} />
        </p>
        {setup.kind === "words" && (
          <ol className="list-decimal pl-5" data-real-setup-moves>
            {setup.lines.map((l, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 같은 수가 되풀이된다
              <li key={i}>
                <KeepJosa text={l} />
              </li>
            ))}
          </ol>
        )}
        {setup.kind === "moves" && (
          <p className="wrap-anywhere font-mono" data-real-setup-moves>
            {setup.alg}
          </p>
        )}
      </div>
    </details>
  );
}
