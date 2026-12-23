import { ButtonLink } from "@/components/ui";

export const metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="max-w-lg rounded-xl border-2 border-amber-300 bg-amber-50 p-6 text-center">
        <p className="text-sm font-bold uppercase tracking-wide text-amber-800">
          Access denied
        </p>
        <h1 className="mt-2 text-2xl font-bold text-amber-950">
          This section is not part of your role
        </h1>
        <p className="mt-3 text-sm text-amber-900">
          Your profile does not include access to this page. If you think this is
          a mistake, ask the administrator to check your permissions.
        </p>
        <div className="mt-5 flex justify-center">
          <ButtonLink href="/dashboard" size="grande">
            Back to the dashboard
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
