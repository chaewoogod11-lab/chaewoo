import Link from "next/link";
import type { ReactNode } from "react";

import { ONBOARDING_STEPS } from "@/features/profile/constants";

export function OnboardingStep({
  step,
  title,
  description,
  error,
  children,
}: {
  step: number;
  title: string;
  description: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section className="onboarding-shell">
      <div className="onboarding-progress">
        <div>
          <span>Private profile · {step}/7</span>
          <strong>{Math.round((step / 7) * 100)}%</strong>
        </div>
        <progress
          aria-label={`프로필 작성 진행률 ${Math.round((step / 7) * 100)}%`}
          className="progress-track"
          max={7}
          value={step}
        />
        <ol aria-label="프로필 작성 단계">
          {ONBOARDING_STEPS.map((item, index) => (
            <li className={index + 1 === step ? "is-current" : ""} key={item.slug}>
              {item.label}
            </li>
          ))}
        </ol>
      </div>
      <header className="step-heading">
        <p className="eyebrow">{ONBOARDING_STEPS[step - 1]?.label}</p>
        <h1>{title}</h1>
        <p>{description}</p>
        <span className="save-assurance">단계마다 저장되어 나중에 이어 쓸 수 있습니다.</span>
      </header>
      {error ? (
        <p aria-live="polite" className="form-message">
          {error}
        </p>
      ) : null}
      {children}
    </section>
  );
}

export function TextField({
  label,
  name,
  initial,
  type = "text",
  min,
  max,
  minLength,
  maxLength = 120,
  help,
}: {
  label: string;
  name: string;
  initial?: unknown;
  type?: "text" | "number";
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  help?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        defaultValue={typeof initial === "string" || typeof initial === "number" ? initial : ""}
        max={max}
        maxLength={maxLength}
        min={min}
        minLength={minLength}
        name={name}
        required
        type={type}
      />
      {help ? <small>{help}</small> : null}
    </label>
  );
}

export function SelectField({
  label,
  name,
  initial,
  options,
}: {
  label: string;
  name: string;
  initial?: unknown;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select defaultValue={typeof initial === "string" ? initial : ""} name={name} required>
        <option disabled value="">
          선택해주세요
        </option>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TextAreaField({
  label,
  name,
  initial,
  help,
  minLength = 20,
  maxLength = 1000,
}: {
  label: string;
  name: string;
  initial?: unknown;
  help?: string;
  minLength?: number;
  maxLength?: number;
}) {
  return (
    <label className="field field-full">
      <span>{label}</span>
      <textarea
        defaultValue={typeof initial === "string" ? initial : ""}
        maxLength={maxLength}
        minLength={minLength}
        name={name}
        required
        rows={5}
      />
      {help ? <small>{help}</small> : null}
    </label>
  );
}

export function ScaleField({
  label,
  name,
  initial,
}: {
  label: string;
  name: string;
  initial?: unknown;
}) {
  return (
    <fieldset className="scale-field">
      <legend>{label}</legend>
      <div>
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value}>
            <input
              defaultChecked={Number(initial) === value}
              name={name}
              required
              type="radio"
              value={value}
            />
            <span>{value}</span>
          </label>
        ))}
      </div>
      <small>
        <span>전혀 그렇지 않다</span>
        <span>매우 그렇다</span>
      </small>
    </fieldset>
  );
}

export function StepActions({
  back,
  label = "저장하고 계속하기",
}: {
  back?: string;
  label?: string;
}) {
  return (
    <div className="form-actions step-actions">
      {back ? (
        <Link className="button button-secondary" href={back}>
          이전
        </Link>
      ) : null}
      <button className="button button-primary" type="submit">
        {label}
      </button>
    </div>
  );
}
