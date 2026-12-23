import { requireUser } from "@/lib/auth/guard";
import { Card, CardBody, Panel } from "@/components/ui";
import { ChangePasswordForm } from "./change-password-form";

export const metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const user = await requireUser();

  return (
    <main className="flex min-h-screen items-start justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md">
        <h1 className="mb-1 text-center text-2xl font-bold text-brand-700">
          New password
        </h1>
        <p className="mb-6 text-center text-sm text-slate-600">
          {user.mustChangePassword
            ? "On first sign-in you must choose a personal password."
            : "You can update your password whenever you want."}
        </p>

        {user.mustChangePassword ? (
          <Panel tone="giallo" title="Temporary password" className="mb-4">
            You are using the password assigned by an administrator. Choose
            your own to continue.
          </Panel>
        ) : null}

        <Card>
          <CardBody className="py-6">
            <ChangePasswordForm showBackLink={!user.mustChangePassword} />
          </CardBody>
        </Card>

        <p className="mt-4 text-center text-xs text-slate-500">
          At least 10 characters, one uppercase letter, one lowercase letter and one digit.
        </p>
      </div>
    </main>
  );
}
