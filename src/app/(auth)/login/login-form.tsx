"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sendMagicLink, signIn, signUp } from "@/features/auth/actions";
import type { AuthFormState } from "@/features/auth/schemas";

const initial: AuthFormState = { status: "idle" };

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations();
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [authState, authAction, authPending] = useActionState(
    mode === "signIn" ? signIn : signUp,
    initial,
  );
  const [linkState, linkAction, linkPending] = useActionState(sendMagicLink, initial);
  const state = linkState.status !== "idle" ? linkState : authState;

  return (
    <div className="space-y-5">
      <form action={authAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <FieldGroup>
          {mode === "signUp" && (
            <Field>
              <FieldLabel htmlFor="fullName">{t("auth.fullName")}</FieldLabel>
              <Input id="fullName" name="fullName" autoComplete="name" required />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
            <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
          </Field>
          <Field>
            <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
            <Input
              id="password"
              name="password"
              type="password"
              minLength={8}
              autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              required
            />
          </Field>
        </FieldGroup>
        {state.messageKey && (
          <p
            role="status"
            className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-primary"}
          >
            {t(state.messageKey as never)}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={authPending}>
          {mode === "signIn" ? t("auth.signIn") : t("auth.signUp")}
        </Button>
        {mode === "signIn" && (
          <Button
            type="submit"
            variant="outline"
            className="w-full"
            formAction={linkAction}
            formNoValidate
            disabled={linkPending}
          >
            {t("auth.magicLink")}
          </Button>
        )}
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "signIn" ? t("auth.noAccount") : t("auth.haveAccount")}{" "}
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={() => setMode(mode === "signIn" ? "signUp" : "signIn")}
        >
          {mode === "signIn" ? t("auth.signUp") : t("auth.signIn")}
        </button>
      </p>
    </div>
  );
}
