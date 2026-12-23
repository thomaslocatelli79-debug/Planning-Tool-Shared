import { ButtonLink } from "@/components/ui";

export const metadata = { title: "Pagina non trovata" };

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="max-w-lg rounded-xl border-2 border-slate-300 bg-white p-6 text-center">
        <p className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Pagina non trovata
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Questa pagina non esiste
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Il collegamento potrebbe essere vecchio oppure l&apos;elemento e&apos;
          stato archiviato.
        </p>
        <div className="mt-5 flex justify-center">
          <ButtonLink href="/dashboard" size="grande">
            Torna alla dashboard
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
