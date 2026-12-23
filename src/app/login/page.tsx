import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guard";
import { Card, CardBody } from "@/components/ui";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePassword ? "/cambio-password" : "/planning");

  const showDemoHint = process.env.NODE_ENV !== "production";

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
          <h1 className="mt-3 text-lg font-semibold text-white" data-testid="product-name">
            {PRODUCT_NAME}
          </h1>
          <p className="mt-3 text-sm text-slate-200">
            Shared installation planning
          </p>
        </div>

        <Card className="border-0 shadow-2xl">
          <CardBody className="py-6">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Sign in</h2>
            <LoginForm />
          </CardBody>
        </Card>

        {showDemoHint ? (
          <p className="mt-4 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs text-slate-100 backdrop-blur">
            Development environment: demonstration credentials are listed in
            the project README.md file.
          </p>
        ) : null}

        <p className="mt-6 text-center text-xs text-slate-400">
          Intended for the company local network.
        </p>
      </div>
    </main>
  );
}
