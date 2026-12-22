import type { ReactNode } from "react";

import { glueRanges } from "@/lib/bracket-josa";

import { SuitText } from "../SuitText";

type Run = { text: string; bold: boolean; glue: number };

/**
 * 글을 굵은 글씨 조각으로 나누고, 굵은 글씨 표시를 걷어 낸 글로 찾은 묶음 자리(`glueRanges`: 닫는 괄호·낫표와 뒤 조사
 * 「(손패)가」, 숫자·단위와 뒤 조사 「2.6%예요.」, 가운뎃점과 앞 조각 「하늘·」, 낱말 뒤 여는 괄호 「활로(숨」)에는 같은
 * 묶음 번호를 단다. 묶음이 굵은 글씨 경계를 넘어도(`**「원카드!」**를`, `**2.6%**예요`) 같은 번호다. 묶음 밖은 -1
 */
export function richRuns(text: string): Run[] {
  const pieces = text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((part) => part.length > 0)
    .map((part) =>
      part.startsWith("**") && part.endsWith("**")
        ? { text: part.slice(2, -2), bold: true }
        : { text: part, bold: false },
    );
  const ranges = glueRanges(pieces.map((p) => p.text).join(""));
  const glueAt = (i: number) => ranges.findIndex(([s, e]) => s <= i && i < e);
  const runs: Run[] = [];
  let at = 0;
  for (const piece of pieces) {
    for (let i = 0; i < piece.text.length; i++) {
      const glue = glueAt(at + i);
      const last = runs[runs.length - 1];
      if (last && i > 0 && last.glue === glue) last.text += piece.text[i];
      else runs.push({ text: piece.text[i] ?? "", bold: piece.bold, glue });
    }
    at += piece.text.length;
  }
  return runs;
}

function RunText({ run }: { run: Run }) {
  return run.bold ? (
    <b className="text-amber-200">
      <SuitText text={run.text} />
    </b>
  ) : (
    <SuitText text={run.text} />
  );
}

/**
 * `**굵게**`만 지원하는 아주 작은 글 표시. 무늬 기호는 설정한 표기 방식으로 그린다.
 * 닫는 괄호·낫표 뒤 조사와 숫자·단위 뒤 조사(「2.6%예요」), 가운뎃점 앞(「하늘 / ·달」), 낱말 뒤 여는 괄호 앞(「활로 / (숨」), 카드 무늬 뒤(「♣ / 예요」)에서 줄이 바뀌지 않게 그 자리를
 * 줄바꿈 없는 묶음으로 감싼다(`lib/bracket-josa.ts`)
 */
export function RichText({ text }: { text: string }) {
  const runs = richRuns(text);
  const out: ReactNode[] = [];
  for (let i = 0; i < runs.length; ) {
    const run = runs[i] as Run;
    if (run.glue < 0) {
      out.push(<RunText key={i} run={run} />);
      i++;
      continue;
    }
    const group: Run[] = [];
    const start = i;
    while (i < runs.length && runs[i]?.glue === run.glue) {
      group.push(runs[i] as Run);
      i++;
    }
    out.push(
      <span key={start} className="whitespace-nowrap" data-keep-josa>
        {group.map((g, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 글 조각은 순서가 곧 정체다
          <RunText key={k} run={g} />
        ))}
      </span>,
    );
  }
  return <>{out}</>;
}
