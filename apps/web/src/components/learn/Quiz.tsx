"use client";

import { useState } from "react";

import { AnswerBox } from "@/components/AnswerBox";
import { KeepJosa } from "@/components/KeepJosa";
import { cn } from "@/lib/cn";

export interface QuizItem {
  q: string;
  options: string[];
  answer: number;
  /** 답을 고른 뒤 보이는 풀이 */
  why: string;
}

/** 맞았을 때와 틀렸을 때 풀이 앞에 붙는 말. 화면 본문의 말투에 맞춘다 */
export interface QuizFeedback {
  right: string;
  wrong: string;
}

const PLAIN_FEEDBACK: QuizFeedback = {
  right: "맞았다.",
  wrong: "다시 생각해 보자.",
};

/**
 * 확인 퀴즈: 고르면 바로 맞았는지와 풀이를 보인다. 다 맞히면 `onPass`.
 * `inOrder`면 앞 물음을 맞혀야 다음 물음이 보인다. `onWrong`은 틀린 보기를 고를 때마다 부른다
 */
export function Quiz({
  items,
  onPass,
  onWrong,
  inOrder = false,
  feedback = PLAIN_FEEDBACK,
}: {
  items: QuizItem[];
  onPass: () => void;
  onWrong?: () => void;
  inOrder?: boolean;
  feedback?: QuizFeedback;
}) {
  const [picked, setPicked] = useState<(number | null)[]>(() =>
    items.map(() => null),
  );
  const pick = (i: number, option: number) => {
    const next = picked.map((p, k) => (k === i ? option : p));
    setPicked(next);
    if (option !== items[i]?.answer) onWrong?.();
    if (next.every((p, k) => p === items[k]?.answer)) onPass();
  };
  const firstOpen = picked.findIndex((p, k) => p !== items[k]?.answer);
  const shown = inOrder && firstOpen >= 0 ? firstOpen + 1 : items.length;
  return (
    <div className="flex flex-col gap-3 break-keep rounded-2xl border border-amber-300/20 bg-amber-950/20 p-4">
      <div className="font-semibold text-amber-200 text-xs tracking-wide">
        ✎ 확인해 보기
      </div>
      {items.slice(0, shown).map((item, i) => {
        const chosen = picked[i];
        return (
          <div key={item.q} className="flex flex-col gap-1.5">
            <p className="font-semibold text-sm">
              {i + 1}. <KeepJosa text={item.q} />
            </p>
            <div className="flex flex-col gap-1">
              {item.options.map((o, k) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={chosen === k}
                  onClick={() => pick(i, k)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-left text-sm",
                    chosen === k
                      ? k === item.answer
                        ? "border-emerald-400 bg-emerald-900/50"
                        : "border-rose-400 bg-rose-900/50"
                      : "border-white/15 bg-white/5 hover:bg-white/10",
                  )}
                >
                  <KeepJosa text={o} />
                </button>
              ))}
            </div>
            <AnswerBox turn={chosen ?? null}>
              {chosen !== null && (
                <p
                  className={cn(
                    "text-xs",
                    chosen === item.answer
                      ? "text-emerald-200"
                      : "text-rose-200",
                  )}
                >
                  {chosen === item.answer ? feedback.right : feedback.wrong}{" "}
                  {chosen === item.answer ? <KeepJosa text={item.why} /> : ""}
                </p>
              )}
            </AnswerBox>
          </div>
        );
      })}
    </div>
  );
}
