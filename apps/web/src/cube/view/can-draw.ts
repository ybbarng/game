/** 이 기기가 큐브 3D를 그릴 수 있나. 아직 묻지 않았으면 null */
let known: boolean | null = null;

/**
 * 3D를 그릴 수 있나. 처음에는 WebGL을 얻어 보고, 그 뒤로는 마지막으로 장면을 만들어 본 결과를 따른다.
 * 큐브를 새로 띄울 때마다 「그릴 수 있다」에서 다시 시작하면 거울을 말하는 글이 바뀌었다 돌아온다
 */
export function canDraw3d(): boolean {
  known ??= !testNo3d() && getsWebgl();
  return known;
}

/** 3D 장면을 만들었는지, 만들지 못했는지 적어 둔다 */
export function rememberDraw(ok: boolean): void {
  known = ok;
}

function getsWebgl(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    // 브라우저가 한 번에 내주는 문맥 수가 정해져 있어 바로 돌려준다
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

/**
 * 화면 시험의 「3D 끄기」(`window.__cubeNo3d`, e2e/cube.ts `no3d`). GPU 없는 CI는 장면 하나를 만들고 그리는 데
 * 몇 초씩 써서, 3D 그림을 보지 않는 시험도 그 시간을 기다렸다(2026-11-04 #1). 3D를 못 그리는 기기와 같은 길
 * (큐브 그림)로 간다. 제품은 이 값을 넣지 않는다
 */
export function testNo3d(): boolean {
  return (
    typeof window !== "undefined" &&
    (window as { __cubeNo3d?: boolean }).__cubeNo3d === true
  );
}
