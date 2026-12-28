"use client";

import type { ComponentPropsWithoutRef } from "react";

// Firefox exposes native missing-value errors to Orca on first focus.
export function deferRequired(form: HTMLFormElement | null) {
  if (!form) return;
  const nativeFields = form.querySelectorAll<HTMLInputElement>(
    "input[required]:not([data-required-on-submit])",
  );
  const setRequired = (required: boolean) => {
    for (const field of nativeFields) {
      field.required = required;
      if (required) field.removeAttribute("aria-required");
      else field.setAttribute("aria-required", "true");
    }
    for (const field of form.querySelectorAll<HTMLInputElement>("input[data-required-on-submit]")) {
      field.required = required;
    }
  };
  setRequired(false);

  const validate = (event: SubmitEvent) => {
    setRequired(true);
    if (!form.reportValidity()) {
      event.preventDefault();
      return;
    }
    // Actions may reset the form while keeping the same fields mounted.
    setRequired(false);
  };

  form.addEventListener("submit", validate);
  return () => {
    form.removeEventListener("submit", validate);
    for (const field of nativeFields) {
      field.required = true;
      field.removeAttribute("aria-required");
    }
  };
}

export function AuthForm(props: ComponentPropsWithoutRef<"form">) {
  return <form {...props} ref={deferRequired} />;
}
