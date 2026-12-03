"use client";

import { useEffect, useState } from "react";

import { isFreeTrain } from "../practice/stages";
import { AlgCheckApp } from "./AlgCheckApp";
import { PracticeApp } from "./PracticeApp";
import { TrainApp } from "./TrainApp";

type Screen = "practice" | "free" | "check";

/**
 * `/cube/train`이 여는 화면(docs/47 16-9). 기본은 공식 연습, 옛 묶음·내 목록·`?mode=free`는 자유 훈련,
 * `?mode=check`는 다 익혔는지 확인(docs/57 3절 6)
 */
export function TrainRoute() {
  const [screen, setScreen] = useState<Screen | null>(null);
  useEffect(() => {
    const search = window.location.search;
    setScreen(
      new URLSearchParams(search).get("mode") === "check"
        ? "check"
        : isFreeTrain(search)
          ? "free"
          : "practice",
    );
  }, []);
  if (screen === null)
    return <div data-game="cube" className="min-h-dvh bg-neutral-900" />;
  if (screen === "check") return <AlgCheckApp />;
  return screen === "free" ? <TrainApp /> : <PracticeApp />;
}
