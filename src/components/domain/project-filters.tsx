/**
 * Barra di ricerca e filtri dell'elenco commesse, con viste rapide.
 * I campi avanzati sono raccolti in un blocco richiudibile.
 */
import Link from "next/link";
import { Search } from "lucide-react";
import {
  applyProjectFiltersAction,
  clearProjectFiltersAction,
} from "@/app/actions/filters";
import { Button, Field, Select, TextInput, buttonClass } from "@/components/ui";
import { MACRO_AREAS, PRIORITIES, PROJECT_STATUSES } from "@/lib/domain/enums";
import {
  MACRO_AREA_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/lib/domain/labels";
import { QUICK_VIEWS, type ProjectFilters } from "@/lib/services/projects";
import { cn } from "@/lib/utils/cn";

type Options = {
  teams: Array<{ id: string; code: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  planners: Array<{ id: string; fullName: string }>;
  regions: string[];
};

export function ProjectFiltersBar({
  filters,
  options,
  showAdvanced,
}: {
  filters: ProjectFilters;
  options: Options;
  showAdvanced: boolean;
}) {
  const activeView = filters.vista ?? "tutte";

  return (
    <div className="mb-5 space-y-3">
      {/* Viste rapide */}
      <nav aria-label="Quick views" className="flex flex-wrap gap-2">
        {QUICK_VIEWS.map((view) => (
          <Link
            key={view.key}
            href={`/commesse?vista=${view.key}`}
            aria-current={activeView === view.key ? "true" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-lg border px-3 py-1.5 text-sm font-semibold",
              activeView === view.key
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {view.label}
          </Link>
        ))}
      </nav>

      <form action={applyProjectFiltersAction} className="space-y-3">
        <input type="hidden" name="vista" value={activeView} />

        <div className="flex flex-wrap items-end gap-2">
          <Field label="Search" htmlFor="q" className="min-w-64 flex-1">
            <TextInput
              id="q"
              name="q"
              defaultValue={filters.q ?? ""}
              placeholder="Code, customer, city, contact, crew, planner"
            />
          </Field>
          <Button type="submit" size="normale">
            <Search className="size-4" aria-hidden="true" />
            Search
          </Button>
          <Link
            href={
              showAdvanced ? "/commesse?vista=" + activeView : `/commesse?vista=${activeView}&avanzati=1`
            }
            className={buttonClass("secondario", "normale")}
          >
            {showAdvanced ? "Hide filters" : "More filters"}
          </Link>
        </div>

        {showAdvanced ? (
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="avanzati" value="1" />
            <Field label="Crew" htmlFor="squadra">
              <Select id="squadra" name="squadra" defaultValue={filters.squadra ?? ""}>
                <option value="">All crews</option>
                {options.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.code} - {team.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Supplier" htmlFor="fornitore">
              <Select id="fornitore" name="fornitore" defaultValue={filters.fornitore ?? ""}>
                <option value="">All suppliers</option>
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Planner" htmlFor="planner">
              <Select id="planner" name="planner" defaultValue={filters.planner ?? ""}>
                <option value="">All planners</option>
                {options.planners.map((planner) => (
                  <option key={planner.id} value={planner.id}>
                    {planner.fullName}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Region" htmlFor="regione">
              <Select id="regione" name="regione" defaultValue={filters.regione ?? ""}>
                <option value="">All regions</option>
                {options.regions.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Macro-area" htmlFor="macroArea">
              <Select id="macroArea" name="macroArea" defaultValue={filters.macroArea ?? ""}>
                <option value="">All areas</option>
                {MACRO_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {MACRO_AREA_LABELS[area]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Status" htmlFor="stato">
              <Select id="stato" name="stato" defaultValue={filters.stato ?? ""}>
                <option value="">All statuses</option>
                {PROJECT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {PROJECT_STATUS_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Priority" htmlFor="priorita">
              <Select id="priorita" name="priorita" defaultValue={filters.priorita ?? ""}>
                <option value="">All priorities</option>
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="From" htmlFor="dal">
                <TextInput id="dal" name="dal" type="date" defaultValue={filters.dal ?? ""} />
              </Field>
              <Field label="To" htmlFor="al">
                <TextInput id="al" name="al" type="date" defaultValue={filters.al ?? ""} />
              </Field>
            </div>

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
              <Button type="submit">Apply filters</Button>
            </div>
          </div>
        ) : null}
      </form>

      <form action={clearProjectFiltersAction}>
        <button
          type="submit"
          className="text-sm font-semibold text-brand-700 underline hover:text-brand-800"
        >
          Clear search and filters
        </button>
      </form>
    </div>
  );
}
