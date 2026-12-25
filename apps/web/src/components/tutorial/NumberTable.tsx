"use client";

import { SuitText, useSuitStyle } from "@/components/SuitText";
import { cn } from "@/lib/cn";
import type { StepTable } from "@/tutorial/types";

import { RichText } from "./RichText";

/**
 * 수를 견주는 작은 표. 칸은 줄을 바꾸지 않고, 표가 상자보다 넓어질 때만 줄 이름이 낱말 사이에서 줄을 바꾼다. 무늬를 이름으로 적는 설정이면 「다이아몬드 K −23.2」처럼 길어져
 * 좁은 휴대폰에서 표가 상자를 넘치므로, 카드 이름과 수 사이에서 줄을 바꾸고 글씨를 줄인다. 수는 갈리지 않는다.
 * 칸이 넷 이상이면 좁은 휴대폰에서 글씨를 조금 줄여 칸 사이를 벌린다
 */
export function NumberTable({ table }: { table: StepTable }) {
  const named = useSuitStyle() === "name";
  const cell = cn("px-1.5 py-1.5 font-normal", !named && "whitespace-nowrap");
  return (
    <div
      data-number-table
      className={cn(
        "mx-auto w-full max-w-sm rounded-2xl bg-black/25 p-3",
        named ? "max-[359px]:px-1" : "max-[359px]:px-2",
      )}
    >
      <table
        className={cn(
          "wrap-normal w-full break-keep text-center text-sm tabular-nums",
          named
            ? "max-[359px]:text-xs"
            : table.columns.length > 3 && "max-[359px]:text-[13px]",
        )}
      >
        <caption className="pb-2 text-white/70 text-xs">
          {table.caption}
        </caption>
        <thead>
          <tr
            className={cn(
              "text-white/70 text-xs",
              named && "max-[359px]:text-[11px]",
            )}
          >
            {table.columns.map((c) => (
              <th key={c} scope="col" className="px-1.5 pb-2 font-normal">
                <SuitText text={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([name, ...cells]) => (
            <tr key={name} className="border-white/10 border-t">
              <th scope="row" className="px-1.5 py-1.5 font-normal">
                <SuitText text={name ?? ""} />
              </th>
              {cells.map((text, i) => (
                <td key={table.columns[i + 1]} className={cell}>
                  <SuitText text={text} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.note && (
        <p className="border-white/10 border-t pt-2 text-center text-white/70 text-xs">
          <RichText text={table.note} />
        </p>
      )}
    </div>
  );
}
