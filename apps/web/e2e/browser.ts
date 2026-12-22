/**
 * 화면 시험이 띄우는 브라우저(2026-11-04 사내 보안 공지).
 * Playwright 1.64.x에 들어 있는 Chromium·headless shell(156.0.8078.4)은 CVE-2026-118306·118331·118348·118344로
 * 취약하다. 그래서 번들 브라우저를 받지 않고, 패치된 시스템 Chrome(`channel: "chrome"`)만 샌드박스를 켜서 띄운다.
 * 실행이 실패해도 샌드박스를 끄지 않는다.
 */
export const BROWSER = {
  channel: "chrome",
  launchOptions: {
    chromiumSandbox: true,
    args: [
      // Chrome이 GPU 없이 그릴 때 드물게 영영 멈추는 결함을 피한다(Chrome 159, 2026-12-22, 숫자·근거는 docs/38 2절).
      // 화면 밖 타일을 미리 그리는 뒤쪽(BEST_EFFORT) 작업이 마지막 타일을 끝내면서 「다 그렸다」를 이어 돌릴 작업자를
      // 깨우지 않으면, 다음 화면을 넘기려던 페이지의 주 스레드가 끝없이 기다린다. 뒤쪽 작업을 끄면 그 길이 없다.
      // Chrome이 고치면 뺀다. spec에서 `args`를 바꿀 때는 `...BROWSER.launchOptions.args`를 먼저 펼친다
      "--disable-best-effort-tasks",
      // `E2E_SOFT_GL=1`: GPU 없이 소프트웨어로 그린다(SwiftShader). GPU 없는 CI에서만 느린 3D 화면을 이 맥에서
      // 재현할 때 쓴다(2026-11-04 #90). `E2E_CPU_SLOW`(e2e/test.ts)와 함께 쓰면 CI에 더 가깝다
      ...(process.env.E2E_SOFT_GL
        ? ["--use-angle=swiftshader", "--use-gl=angle", "--disable-gpu"]
        : []),
    ] as string[],
  },
} as const;

/**
 * 위 CVE가 고쳐진 가장 낮은 Chrome 버전. 이보다 낮으면 시험을 시작하지 않는다.
 * CI(ci.yml 「Chrome 판 확인」)가 이 줄을 그대로 읽어 러너의 Chrome이 이 판 이상이면 설치를 건너뛴다. 줄 모양을 바꾸지 않는다
 */
export const MIN_CHROME = "156.0.8078.73";

/** 점으로 나눈 버전 비교: a가 b보다 낮으면 음수 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
