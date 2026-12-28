/**
 * 받은 공개 장부 파일을 읽을 수 없다. 받지 못한 것(연결 실패·서버 오류)과 달리 장부가 틀린 것이라,
 * 터미널 검사기는 오류(끝 상태 2)가 아니라 실패(1)로 끝낸다
 */
export class MalformedLedgerFile extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedLedgerFile";
  }
}

/** 받은 응답을 JSON 물건으로 읽는다. 읽을 수 없으면 `MalformedLedgerFile`, 받다가 끊긴 것은 그대로 던진다 */
export async function readJsonFile<T>(res: Response, path: string): Promise<T> {
  const text = await res.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (typeof body !== "object" || body === null)
    throw new MalformedLedgerFile(`${path}의 모양이 맞지 않습니다`);
  return body as T;
}

/** 파일 안의 값을 푼다. 풀 수 없으면 어느 것인지(`what`)와 까닭을 붙여 `MalformedLedgerFile` */
export function decodeOr<T>(what: string, decode: () => T): T {
  try {
    return decode();
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    throw new MalformedLedgerFile(
      `${what} 읽을 수 없습니다(${why.replace(/\.$/, "")})`,
    );
  }
}
