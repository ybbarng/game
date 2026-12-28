import type { Page } from "@playwright/test";

interface StepOptions {
  /** 턴을 가져가려 하나(높은 카드를 내고 낮은 카드를 넘긴다), 피하려 하나(거꾸로). 없으면 손패의 맨 앞 것부터 고른다 */
  tricks?: "take" | "avoid";
  /** 거짓이면 카드를 내지 않는다. 다른 행동은 한다 */
  play?: boolean;
}

/** 화면에 맞는 행동 하나(자바스크립트로 단추를 누른다). 판이 끝났으면 "end" */
function stepScript(bidder: boolean, { tricks, play }: StepOptions): string {
  const visible = (el: Element | null | undefined): el is HTMLElement =>
    !!el && (el as HTMLElement).offsetParent !== null;
  const buttons = [...document.querySelectorAll("button")].filter(
    (b) => visible(b) && !b.disabled,
  );
  const byText = (re: RegExp) =>
    buttons.find((b) => re.test((b.textContent ?? "").trim()));
  const text = document.body.innerText;
  const click = (el: HTMLElement | undefined, what: string) => {
    if (!el) return "";
    // 손패 카드는 그 카드에서 누르기 시작해 손을 뗄 때(pointerup) 낸다. 단추는 click으로 누른다.
    if (el.hasAttribute("data-card"))
      for (const type of ["pointerdown", "pointerup"])
        el.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: 1,
            pointerType: "mouse",
          }),
        );
    else el.click();
    return what;
  };
  const ranks = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ");
  // 무늬 한 글자 뒤가 숫자다("H10"). 조커("JK")는 가장 낮게 본다
  const rankOf = (card: HTMLElement) =>
    ranks.indexOf((card.dataset.card ?? "").replace(/^[SDHC]/, ""));
  const choose = (cards: HTMLElement[], want: "low" | "high") =>
    tricks === undefined
      ? cards[0]
      : cards
          .toSorted((a, b) => rankOf(a) - rankOf(b))
          .at(want === "low" ? 0 : -1);
  if (/부정 감지 —/.test(text)) return "incident";
  // 하트: 넘길 카드 세 장을 고르고 넘긴다.
  const passButton = [...document.querySelectorAll("button")].find(
    (b) => visible(b) && (b.textContent ?? "").trim() === "넘기기",
  );
  if (passButton) {
    if (!passButton.disabled) return click(passButton, "pass3");
    const cards = buttons.filter(
      (b) =>
        b.hasAttribute("data-card") &&
        !b.className.includes("0_0_0_3px") &&
        !b.className.includes("brightness"),
    );
    return click(choose(cards, tricks === "take" ? "low" : "high"), "passPick");
  }
  // 2마: 보이는 카드와 안 보이는 카드 중 하나
  if (text.includes("한 장을 고르세요"))
    return click(byText(/안 보이는 카드/), "pick");
  const next = byText(/^다음 판$/);
  if (next) return click(next, "next");
  if (text.includes("이번 판에서 뺄 사람")) {
    const rank = buttons.find((b) =>
      /^(A|K|Q|J|10|[2-9])$/.test((b.textContent ?? "").trim()),
    );
    if (rank) rank.click();
    return click(byText(/지목$/), "kill");
  }
  if (text.includes("당선을 축하해요")) {
    // 버릴 카드를 다 골랐는가(2마 1장, 그 밖 3장): "(3/3)", "(1/1)"
    if (!/\((\d)\/\1\)/.test(text)) {
      const card = buttons.find(
        (b) =>
          /^[♠♥◆♣]|조커/.test(b.getAttribute("aria-label") ?? "") &&
          !b.className.includes("0_0_0_3px"),
      );
      return click(card, "discard");
    }
    return click(byText(/로 확정$/), "exchange");
  }
  if (text.includes("프렌드를 정하세요"))
    return click(byText(/^확정$/), "friend");
  if (text.includes("조커로 부를 무늬를 고르세요"))
    return click(
      document.querySelector<HTMLElement>("button[title='스페이드']") ??
        undefined,
      "jokerSuit",
    );
  const plain = byText(/^(그냥 내기|쪼콜 아님)$/);
  if (plain) return click(plain, "noCall");
  // 모두 포기하면 다시 나누기만 되풀이하므로 한 사람은 출마한다.
  const run = byText(/^출마/);
  if (bidder && run) return click(run, "bid");
  const pass = byText(/^포기$/);
  if (pass) return click(pass, "pass");
  if (run) return click(run, "bid");
  const cards = buttons.filter(
    (b) =>
      /^[♠♥◆♣]|조커/.test(b.getAttribute("aria-label") ?? "") &&
      !b.className.includes("brightness"),
  );
  if (play === false) return "";
  return click(choose(cards, tricks === "take" ? "high" : "low"), "play");
}

/** 그 화면에서 할 수 있는 행동 하나를 한다. 한 행동의 이름, 할 것이 없으면 "" */
export async function step(
  page: Page,
  bidder: boolean,
  options: StepOptions = {},
): Promise<string> {
  return page.evaluate(
    `(${stepScript.toString()})(${bidder}, ${JSON.stringify(options)})`,
  );
}
