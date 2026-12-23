import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guard";
import { Card, CardBody } from "@/components/ui";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/cambio-password" : "/planning");

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        style={{
          background:
            "radial-gradient(900px 420px at 15% 10%, #1d4ed8 0%, transparent 55%), radial-gradient(700px 360px at 90% 0%, #0ea5e9 0%, transparent 50%), linear-gradient(160deg, #0b1f33 0%, #12304d 55%, #0f172a 100%)",
        }}
      />
      <div className="relative w-full max-w-md">
        <div className="mb-6 text-center">
          <img
            src="/brand/logo-horizontal-dark.svg"
            alt={PRODUCT_NAME}
            data-testid="product-brand"
            className="mx-auto h-12 w-auto"
          />
          <p className="mt-3 text-sm text-slate-200">Local password recovery</p>
        </div>

        <Card className="border-0 shadow-2xl">
          <CardBody className="py-6">
            <h2 className="mb-2 text-lg font-semibold text-slate-900">
              Forgot password?
            </h2>
            <p className="mb-4 text-sm text-slate-600">
              Enter your email or username. For an administrator, the temporary
              password is sent to the configured secondary recovery mailbox.
              For other users, an administrator handles the request in Users.
            </p>
            <ForgotPasswordForm />
            <p className="mt-4 text-center text-sm">
              <Link
                href="/login"
                className="font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                Back to sign in
              </Link>
            </p>
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
