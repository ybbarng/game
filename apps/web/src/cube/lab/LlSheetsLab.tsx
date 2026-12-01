"use client";

import { useEffect, useState } from "react";

import { LlSheet } from "@/cube/components/LlSheet";
import { isLlSheet, type LlSheetName } from "@/cube/learn/ll-sheets";
import { SHEETS, type SheetName } from "@/cube/learn/types";
import { useCubeSettings } from "@/cube/settings";

const NAMES = (Object.keys(SHEETS) as SheetName[]).filter(isLlSheet);

/**
 * 전체 OLL·PLL 묶음 열람 표를 강 없이 보는 숨은 주소(/cube/lab/ll, docs/57 6절 2번). 강(3·4번)이 표를 쪽에 넣기 전에
 * 표·화살표·연습 링크를 화면 시험과 스크린샷으로 보려고 둔다. `?sheet=ll-pll-adjacent`면 그 표 하나, 없으면 전부.
 * 강이 표를 모두 쓰게 되면 지운다.
 */
export function LlSheetsLab() {
  const settings = useCubeSettings();
  const [names, setNames] = useState<LlSheetName[] | null>(null);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("sheet");
    const one = NAMES.find((x) => x === want);
    setNames(one ? [one] : NAMES);
  }, []);
  return (
    <div data-game="cube" className="min-h-dvh bg-neutral-900 text-white">
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4">
        {names?.map((name) => (
          <LlSheet key={name} name={name} colors={settings.colors} />
        ))}
      </main>
    </div>
  );
}
