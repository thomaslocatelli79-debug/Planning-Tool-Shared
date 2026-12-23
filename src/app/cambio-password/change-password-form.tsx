"use client";

import Link from "next/link";
import { changePasswordAction } from "@/app/actions/auth";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Field, TextInput } from "@/components/ui";

export function ChangePasswordForm({ showBackLink }: { showBackLink: boolean }) {
  return (
    <ActionForm action={changePasswordAction}>
      <Field label="Current password" htmlFor="currentPassword" required>
        <TextInput
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
        />
      </Field>

      <Field
        label="New password"
        htmlFor="newPassword"
        required
        hint="At least 10 characters, with an uppercase letter, a lowercase letter and a digit."
      >
        <TextInput
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
        />
      </Field>

      <Field label="Repeat the new password" htmlFor="confirmPassword" required>
        <TextInput
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
      </Field>

      <SubmitButton size="grande" className="w-full">
        Save the new password
      </SubmitButton>

      {showBackLink ? (
        <p className="text-center text-sm">
          <Link href="/dashboard" className="font-semibold text-brand-700 underline">
            Back to the dashboard
          </Link>
        </p>
      ) : null}
    </ActionForm>
  );
}
