import { SuitText } from "@/components/SuitText";
import type { StepTable } from "@/tutorial/types";

/** 수를 견주는 작은 표. 수 칸은 줄을 바꾸지 않는다 */
export function NumberTable({ table }: { table: StepTable }) {
  return (
    <div
      data-number-table
      className="mx-auto w-full max-w-sm rounded-2xl bg-black/25 p-3"
    >
      <table className="w-full text-center text-sm tabular-nums">
        <caption className="pb-2 text-white/70 text-xs">
          {table.caption}
        </caption>
        <thead>
          <tr className="text-white/70 text-xs">
            {table.columns.map((c) => (
              <th key={c} scope="col" className="px-1 pb-2 font-normal">
                <SuitText text={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([name, ...cells]) => (
            <tr key={name} className="border-white/10 border-t">
              <th scope="row" className="whitespace-nowrap py-1.5 font-normal">
                <SuitText text={name ?? ""} />
              </th>
              {cells.map((cell, i) => (
                <td key={table.columns[i + 1]} className="whitespace-nowrap">
                  <SuitText text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
