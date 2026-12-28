"use client";

import { useActionState, useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { messages } from "@/i18n/messages";
import type { AuthFormState } from "@/server/auth/account-actions";
import { Button } from "./button";
import { Input } from "./input";
import { AuthForm } from "@/components/auth-form";

type AccountFormProps = {
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
} & (
  | { kind: "register" | "requestReset"; tokenHash?: never }
  | { kind: "confirm" | "reset"; tokenHash: string }
);

export function AccountForm({ action, kind, tokenHash }: AccountFormProps) {
  const [state, submit, pending] = useActionState(action, {});
  const [email, setEmail] = useState("");
  const text = messages[useLocale()];
  const copy = text.auth[kind];
  const needsEmail = kind === "register" || kind === "requestReset";
  const needsPassword = kind === "register" || kind === "reset";

  return (
    <>
      <div role="status">
        {state.success && <p>{text.authFeedback[state.success]}</p>}
      </div>
      <div id="account-form-error" role="alert">
        {state.error && (
          <p className="mb-4 rounded-control border border-expense p-3 text-expense">{text.authFeedback[state.error]}</p>
        )}
      </div>
      {!state.success && (
        <AuthForm
          action={submit}
          className="grid gap-4"
          aria-busy={pending}
          aria-describedby={state.error ? "account-form-error" : undefined}
        >
          {tokenHash && <input type="hidden" name="token_hash" value={tokenHash} />}
          {needsEmail && (
            <Input
              id="account-email"
              name="email"
              label={text.email}
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              requiredOnSubmit
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
          {needsPassword && (
            <>
              <Input
                id="account-password"
                name="password"
                type="password"
                autoComplete="new-password"
                label={text.password}
                hint={text.auth.passwordHint}
                minLength={12}
                maxLength={72}
                requiredOnSubmit
              />
              <Input
                id="account-password-confirmation"
                name="password_confirmation"
                type="password"
                autoComplete="new-password"
                label={text.auth.passwordConfirmation}
                minLength={12}
                maxLength={72}
                requiredOnSubmit
              />
            </>
          )}
          <Button type="submit" disabled={pending} className="justify-self-start">
            {pending ? copy.pending : copy.submit}
          </Button>
        </AuthForm>
      )}
    </>
  );
}
