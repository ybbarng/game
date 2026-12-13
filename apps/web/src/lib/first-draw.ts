/**
 * 3D 장면(큐브·큐브 분해 모델·윷 멍석)이 첫 장을 화면에 낸 뒤에 표시를 붙이는 공용 도우미(docs/38 22절).
 *
 * GPU 없는 기기(소프트웨어 그리기)는 캔버스를 처음 화면에 내는 프레임에서 화면 스레드가 1~2초(CI는 더 길게) 멈춘다.
 * 장면들은 첫 장의 GPU 일이 끝날 때까지 캔버스를 숨겨 두었다가(`whenGpuDone`) 보이고, 보인 뒤 프레임이 두 번
 * 지나서(`afterShownFrames`) 「첫 장이 화면에 나왔다」는 표시를 붙인다. 화면 시험은 그 표시를 기다린 뒤에 나머지를 본다.
 */

/**
 * 지금까지 보낸 GPU 일이 다 끝나면 `done(true)`을 부른다. 신호(fence) 상태는 화면 스레드를 막지 않고 틈틈이
 * 본다(`clientWaitSync`·`finish`·`readPixels`는 그 자리에서 기다려 화면이 멈춘다). 기다리는 동안 `alive`가 거짓이
 * 되거나(장면을 치움) 문맥을 잃으면 `done(false)`. 신호를 못 만드는 문맥은 바로 끝난 것으로 본다
 */
export function whenGpuDone(
  gl: WebGL2RenderingContext,
  alive: () => boolean,
  done: (ok: boolean) => void,
): void {
  const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) ?? null;
  gl.flush();
  const poll = () => {
    if (!alive() || gl.isContextLost()) {
      if (sync) gl.deleteSync(sync);
      done(false);
      return;
    }
    if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) {
      setTimeout(poll, 16);
      return;
    }
    if (sync) gl.deleteSync(sync);
    done(true);
  };
  setTimeout(poll, 0);
}

/** 방금 보이게 한(또는 처음 그린) 캔버스가 화면에 나간 프레임이 지난 뒤에 `fn`을 부른다 */
export function afterShownFrames(fn: () => void): void {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
