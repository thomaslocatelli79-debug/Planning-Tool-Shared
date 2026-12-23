"use client";

import { forgotPasswordAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, TextInput } from "@/components/ui";

export function ForgotPasswordForm() {
  return (
    <ActionForm action={forgotPasswordAction}>
      <Field label="Email / Username" htmlFor="identifier" required>
        <TextInput
          id="identifier"
          name="identifier"
          autoComplete="username"
          autoFocus
          required
          maxLength={160}
          placeholder="name.surname or name@company.com"
        />
      </Field>
      <SubmitButton size="grande" className="w-full">
        Send request
      </SubmitButton>
    </ActionForm>
  );
}
