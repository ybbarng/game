import { useEffect, useRef } from "react";

/**
 * 화면이 아직 있는지. 기다린 일이 끝난 뒤 소리·진동·화면 넘김을 하기 전에 본다: 저장처럼 떠난 뒤에도 해야 하는 일은
 * 그대로 하고, 떠난 화면이 내는 것만 막는다. 타이머 하나만 걸 때는 `useLater`
 */
export function useAlive(): { readonly current: boolean } {
  const alive = useRef(true);
  useEffect(() => {
    // 개발 모드(StrictMode)는 화면을 한 번 떼었다 다시 붙인다
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
