// 시험 도우미(시험·bench에서만 불러 쓴다): bench 기록이 기댄 소스의 내용 지문.
// 게임마다 `*-hash-suite.ts`가 결과를 정하는 소스를 `import.meta.glob`(?raw)으로 모아 이 함수로 지문을 센다.
// 지문은 코드만 센다. 주석과 빈 줄, 줄 끝 빈칸은 빼서 설명만 고쳐서는 bench를 다시 돌리지 않아도 되게 한다.
// 문자열·템플릿 글·정규식 안의 글자(`//`·`/*`·빈 줄 포함)는 코드라 그대로 센다.

/** 정규식이 올 수 있는 낱말(이 낱말 뒤의 `/`는 나누기가 아니다) */
const REGEX_AFTER_WORDS = new Set([
  "return",
  "typeof",
  "instanceof",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "yield",
  "await",
]);

/** 지금까지 낸 코드 뒤에 오는 `/`가 정규식을 여는지(앞이 값이면 나누기) */
function regexAllowed(out: string): boolean {
  const trimmed = out.trimEnd();
  const last = trimmed.at(-1);
  if (last === undefined) return true;
  if (/[\w$]/.test(last)) {
    const word = /[\w$]+$/.exec(trimmed)?.[0] ?? "";
    return REGEX_AFTER_WORDS.has(word);
  }
  // 닫는 괄호·글 끝 뒤는 값이라 나누기
  return !(
    last === ")" ||
    last === "]" ||
    last === '"' ||
    last === "'" ||
    last === "`"
  );
}

/**
 * 소스 글에서 주석과 빈 줄, 줄 끝 빈칸을 뺀 코드.
 * 문자열('…'·"…"), 템플릿 글(`…`, 안의 `${…}`는 다시 코드), 정규식(/…/) 안은 건드리지 않는다.
 */
export function codeOnly(text: string): string {
  let out = "";
  /** 지금 줄이 out에서 시작한 자리 */
  let lineStart = 0;
  /** 코드가 아닌 글(문자열·템플릿·정규식)이 끝난 자리. 줄 끝 빈칸을 지울 때 이 앞은 건드리지 않는다 */
  let safe = 0;
  /** 열린 템플릿 `${`마다 그 안에서 센 중괄호 깊이 */
  const templates: number[] = [];
  let i = 0;
  const n = text.length;

  const trimCodeTail = () => {
    const floor = Math.max(safe, lineStart);
    let end = out.length;
    while (end > floor && /[ \t\r]/.test(out[end - 1] ?? "")) end--;
    out = out.slice(0, end);
  };
  const emitCodeNewline = () => {
    trimCodeTail();
    if (out.length === lineStart) return; // 빈 줄(주석만 있던 줄 포함)은 내지 않는다
    out += "\n";
    lineStart = out.length;
  };
  /** 템플릿 글을 i부터 읽는다. 끝 `까지 읽었으면 false, `${`로 코드에 들어갔으면 true */
  const readTemplate = (): boolean => {
    while (i < n) {
      const c = text[i] as string;
      if (c === "\\") {
        out += text.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (c === "`") {
        out += c;
        i++;
        safe = out.length;
        return false;
      }
      if (c === "$" && text[i + 1] === "{") {
        out += "${";
        i += 2;
        safe = out.length;
        templates.push(0);
        return true;
      }
      out += c;
      if (c === "\n") lineStart = out.length;
      i++;
    }
    safe = out.length;
    return false;
  };

  while (i < n) {
    const c = text[i] as string;
    const d = text[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && text[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && d === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (c === "\n") {
      emitCodeNewline();
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      out += c;
      i++;
      while (i < n) {
        const s = text[i] as string;
        if (s === "\\") {
          out += text.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += s;
        i++;
        if (s === c || s === "\n") break;
      }
      safe = out.length;
      continue;
    }
    if (c === "`") {
      out += c;
      i++;
      readTemplate();
      continue;
    }
    if (c === "/" && regexAllowed(out)) {
      out += c;
      i++;
      let inClass = false;
      while (i < n) {
        const s = text[i] as string;
        if (s === "\n") break;
        if (s === "\\") {
          out += text.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += s;
        i++;
        if (s === "[") inClass = true;
        else if (s === "]") inClass = false;
        else if (s === "/" && !inClass) break;
      }
      safe = out.length;
      continue;
    }
    if (templates.length > 0) {
      const top = templates.length - 1;
      if (c === "{") templates[top] = (templates[top] ?? 0) + 1;
      else if (c === "}") {
        if (templates[top] === 0) {
          templates.pop();
          out += c;
          i++;
          readTemplate();
          continue;
        }
        templates[top] = (templates[top] ?? 0) - 1;
      }
    }
    out += c;
    i++;
  }
  trimCodeTail();
  return out.endsWith("\n") ? out.slice(0, -1) : out;
}

/**
 * 소스 묶음의 내용 지문: 경로 차례로 경로와 코드(`codeOnly`)를 이어 FNV-1a 32비트 두 벌로 센 16자리.
 * 경로는 `import.meta.glob`이 준 그대로(이 파일을 부른 `*-hash-suite.ts` 기준)다.
 */
export function sourceHash(sources: Record<string, string>): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (const path of Object.keys(sources).sort()) {
    const text = `${path}\n${codeOnly(sources[path] ?? "")}`;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = Math.imul(b ^ c, 0x811c9dc5 | 1) >>> 0;
    }
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
