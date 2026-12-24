"use client";

import { type Card, maxGoal, type RuleSet } from "@game/mighty-engine";
import { Fragment, type ReactNode, useId, useState } from "react";

import { cardLabel } from "@/game/terms";
import { cn } from "@/lib/cn";

import { Dialog } from "../Dialog";
import { HIT_AREA } from "../hit-area";
import { ActionButton, CardPicker } from "../panels/common";
import { ToggleSwitch } from "../ToggleSwitch";
import { RichText } from "../tutorial/RichText";
import {
  BOOL_GROUPS,
  CARD_FIELDS,
  DEAL_MISS_FIELDS,
  fieldText,
  isShownInEditor,
  LOSE_SCORING,
  LOSE_SCORING_TITLE,
  MIN_GOAL_LABEL,
  REVERSE_RUN_LABEL,
  reverseRunOptions,
  scoringTerms,
  WIN_SCORING,
  WIN_SCORING_TITLE,
  withPlayers,
} from "./rule-fields";

/** 옵션 이름 아래 풀이. 꺼진 스위치의 글은 이미 75%로 흐려, 더 흐리면 대비가 4.5보다 낮아진다 */
const HINT = "block text-xs opacity-75";

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string | undefined;
}) {
  return (
    <ToggleSwitch
      on={checked}
      onChange={onChange}
      className="-mx-2 flex w-[calc(100%+1rem)] justify-between gap-3 py-1.5 text-left"
    >
      <span className="text-sm">
        <RichText text={label} />
        {hint && (
          <span className={HINT}>
            <RichText text={hint} />
          </span>
        )}
      </span>
    </ToggleSwitch>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white/5 p-3">
      <h3 className="mb-1 font-bold text-amber-200 text-sm">{title}</h3>
      {children}
    </section>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  /** 무엇을 고르는지. 화면에는 바로 위 제목으로 보인다 */
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  // 이름이 같은 단추끼리 묶여 화살표 키로 옮겨 간다
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex cursor-pointer items-center gap-2 text-sm"
        >
          <input
            type="radio"
            name={name}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="accent-amber-400"
          />
          <span>
            <RichText text={o.label} />
          </span>
        </label>
      ))}
    </div>
  );
}

/** 원작 옵션 59개를 묶어서 고치는 화면 */
export function RuleEditor({
  initial,
  onApply,
  onClose,
}: {
  initial: RuleSet;
  onApply: (rules: RuleSet) => void;
  onClose: () => void;
}) {
  const [{ rules, kept }, setEdit] = useState<ReturnType<typeof withPlayers>>({
    rules: { ...initial, dealMiss: { ...initial.dealMiss } },
    kept: null,
  });
  const [pickingCard, setPickingCard] = useState<
    (typeof CARD_FIELDS)[number]["key"] | null
  >(null);
  const set = <K extends keyof RuleSet>(key: K, value: RuleSet[K]) =>
    setEdit((e) => ({ ...e, rules: { ...e.rules, [key]: value } }));
  const max = maxGoal(rules);
  const ids = useId();

  return (
    <Dialog
      onClose={onClose}
      closeOnOutside={false}
      labelledBy="rule-editor-title"
      overlayClassName="flex justify-center overflow-y-auto bg-felt-dark/95 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
      className="flex h-fit w-full max-w-lg flex-col gap-3 py-4"
    >
      <div className="flex items-center justify-between">
        <h2 id="rule-editor-title" className="font-bold text-lg">
          규칙 자세히
        </h2>
        <button
          type="button"
          onClick={onClose}
          className={cn(HIT_AREA, "rounded-lg bg-white/10 px-3 py-1 text-sm")}
        >
          닫기
        </button>
      </div>

      <Section title="기본">
        <label className="flex items-center justify-between py-1.5 text-sm">
          <span>인원</span>
          <select
            value={rules.playerCount}
            onChange={(e) =>
              setEdit(withPlayers(rules, Number(e.target.value), kept))
            }
            className="rounded-md bg-black/40 px-2 py-1 max-sm:text-base"
          >
            {[2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}명
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between py-1.5 text-sm">
          <span>{MIN_GOAL_LABEL}</span>
          <input
            type="number"
            min={4}
            max={max}
            value={rules.minGoal}
            onChange={(e) =>
              set(
                "minGoal",
                Math.min(max, Math.max(4, Number(e.target.value) || 4)),
              )
            }
            className="w-20 rounded-md bg-black/40 px-2 py-1 text-right max-sm:text-base"
          />
        </label>
        {CARD_FIELDS.map((f) => (
          <div key={f.key} className="py-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span data-card-rule={f.key}>
                {f.label}
                {"hint" in f && (
                  <span id={`${ids}-${f.key}-hint`} className={HINT}>
                    <RichText text={f.hint} />
                  </span>
                )}
              </span>
              <button
                type="button"
                aria-label={`${f.label}: ${cardLabel(rules[f.key])}`}
                aria-describedby={
                  "hint" in f ? `${ids}-${f.key}-hint` : undefined
                }
                aria-expanded={pickingCard === f.key}
                onClick={() =>
                  setPickingCard(pickingCard === f.key ? null : f.key)
                }
                className="shrink-0 rounded-md bg-white px-2 py-0.5 font-bold text-black"
              >
                {cardLabel(rules[f.key])}
              </button>
            </div>
            {pickingCard === f.key && (
              <div className="mt-2">
                <CardPicker
                  value={rules[f.key]}
                  available={(c: Card) => c !== "JK"}
                  allowJoker={false}
                  onChange={(c) => set(f.key, c)}
                />
              </div>
            )}
          </div>
        ))}
      </Section>

      {BOOL_GROUPS.map((group) => (
        <Section key={group.title} title={group.title}>
          {group.fields
            .filter((f) => isShownInEditor(f.key, rules, initial))
            .map((f) => (
              <Fragment key={f.key}>
                <Toggle
                  checked={rules[f.key]}
                  onChange={(v) => set(f.key, v)}
                  {...fieldText(f, rules.playerCount)}
                />
                {f.key === "doubleForReverseRun" && rules[f.key] && (
                  <div className="mt-1 mb-2 pl-3">
                    <p className="mb-1 text-xs opacity-60">
                      {REVERSE_RUN_LABEL}
                    </p>
                    <Choice
                      label={REVERSE_RUN_LABEL}
                      value={rules.reverseRunCondition}
                      options={reverseRunOptions(rules.playerCount)}
                      onChange={(v) => set("reverseRunCondition", v)}
                    />
                  </div>
                )}
              </Fragment>
            ))}
        </Section>
      ))}

      <Section title="딜미스">
        <p className="pb-1 text-xs opacity-60">
          받은 카드가 너무 나쁘면 딜미스를 선언하고 다시 나눠요. 켠 조건에 맞을
          때 선언할 수 있어요.
        </p>
        {DEAL_MISS_FIELDS.map((f) => (
          <Toggle
            key={f.key}
            checked={rules.dealMiss[f.key]}
            onChange={(v) => set("dealMiss", { ...rules.dealMiss, [f.key]: v })}
            label={f.label}
            hint={f.hint}
          />
        ))}
      </Section>

      <Section title={WIN_SCORING_TITLE}>
        <p className="pb-1 text-xs opacity-60">
          <RichText text={scoringTerms(rules.playerCount)} />
        </p>
        <Choice
          label={WIN_SCORING_TITLE}
          value={rules.winScoring}
          options={WIN_SCORING}
          onChange={(v) => set("winScoring", v)}
        />
      </Section>
      <Section title={LOSE_SCORING_TITLE}>
        <Choice
          label={LOSE_SCORING_TITLE}
          value={rules.loseScoring}
          options={LOSE_SCORING}
          onChange={(v) => set("loseScoring", v)}
        />
      </Section>

      <div
        data-rule-buttons
        // 뒤로 지나가는 옵션 글이 단추에 비치지 않게 바탕은 불투명하고 위 끝만 흐리다(`PanelButtons`와 같다).
        // 창의 아래 여백까지 덮어 단추 밑으로도 글이 새지 않는다
        className="sticky bottom-[calc(-1*max(0.75rem,env(safe-area-inset-bottom)))] flex gap-2 bg-gradient-to-t from-[calc(100%-1rem)] from-felt-dark to-transparent pt-4 pb-[calc(0.5rem+max(0.75rem,env(safe-area-inset-bottom)))]"
      >
        <ActionButton variant="secondary" className="flex-1" onClick={onClose}>
          취소
        </ActionButton>
        <ActionButton className="flex-1" onClick={() => onApply(rules)}>
          이 규칙으로
        </ActionButton>
      </div>
    </Dialog>
  );
}
