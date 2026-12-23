"use client";

import Link from "next/link";
import { loginAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, TextInput } from "@/components/ui";

export function LoginForm() {
  return (
    <ActionForm action={loginAction}>
      <Field label="Email / Username" htmlFor="identifier" required>
        <TextInput
          id="identifier"
          name="identifier"
          autoComplete="username"
          autoFocus
          required
          placeholder="name.surname or name@company.com"
        />
      </Field>

      <Field label="Password" htmlFor="password" required>
        <TextInput
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>

      <SubmitButton size="grande" className="w-full">
        Sign in
      </SubmitButton>

      <p className="text-center text-sm">
        <Link
          href="/password-dimenticata"
          className="font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          Forgot password?
        </Link>
      </p>
    </ActionForm>
  );
}
