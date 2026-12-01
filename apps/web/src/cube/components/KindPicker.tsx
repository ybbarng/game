"use client";

import { cn } from "@/lib/cn";

import { type CubeKind, KIND_LABELS, kindsFor } from "../picture/kind";

/**
 * 큐브 종류 칩 묶음(docs/55 3절 4번, docs/47 16-50): 일반·그림. 크기 단추(`SizePicker`) 옆에 같은 모양으로 둔다.
 * 여럿 중 하나를 고르는 단추 묶음이라 스위치가 아니다. 그 크기에 고를 종류가 하나뿐이면(3×3이 아니면) 그리지 않는다.
 *
 * 저장하지 않는다. 하는 화면은 `onPick`에서 `setCurrentKind`를 부른다.
 * 화면 시험 표시: 묶음에 `data-cube-kind`(값은 `data-value`), 단추마다 `data-kind-option`과 `aria-pressed`.
 */
export function KindPicker({
  n,
  value,
  onPick,
  disabled = false,
  className,
}: {
  n: number;
  value: CubeKind;
  onPick: (kind: CubeKind) => void;
  disabled?: boolean;
  className?: string;
}) {
  const kinds = kindsFor(n);
  if (kinds.length < 2) return null;
  return (
    <fieldset
      data-cube-kind
      data-value={value}
      className={cn(
        "m-0 inline-flex min-w-0 flex-wrap gap-0.5 rounded-xl border-0 bg-white/5 p-0.5",
        className,
      )}
    >
      <legend className="sr-only">큐브 종류</legend>
      {kinds.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={k === value}
          disabled={disabled}
          data-kind-option={k}
          onClick={(e) => {
            if (k !== value) onPick(k);
            e.currentTarget.blur();
          }}
          className={cn(
            "min-w-11 rounded-lg px-2 py-1 text-sm transition-transform active:scale-[0.97] disabled:opacity-50",
            k === value
              ? "bg-sky-500 font-semibold text-black"
              : "text-white/70 hover:bg-white/10 hover:text-white",
          )}
        >
          {KIND_LABELS[k]}
        </button>
      ))}
    </fieldset>
  );
}
