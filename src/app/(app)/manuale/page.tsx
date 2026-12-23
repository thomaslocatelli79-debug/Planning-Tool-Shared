import { PageHeader, Panel } from "@/components/ui";
import { MATRIX_CATEGORY_LABELS, MATRIX_LEGEND_CATEGORIES } from "@/lib/domain/matrix-category";
import { PRODUCT_NAME } from "@/lib/domain/product-branding";

export const metadata = { title: "Manual" };

export default function ManualePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <PageHeader
        title="Operational manual"
        description={`How ${PRODUCT_NAME} works today, after the post-beta refinement.`}
      />

      <Section title={`1. What ${PRODUCT_NAME} is`}>
        <p>
          It is the company tool for booking crew capacity and preparing work
          on site. The Planner decides dates and crews; H&S and Operations
          complete the prerequisites. The Installer reviews their own planning,
          proposes changes and declares availability for their own teams.
        </p>
      </Section>

      <Section title="2. Roles">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Planner</strong> — creates and moves planning, confirms
            dates, reviews proposals. Does not use Force Planning.
          </li>
          <li>
            <strong>Operations / Admin</strong> — the same operational scope,
            plus registries, Force Planning (when enabled) and backup (Admin).
          </li>
          <li>
            <strong>H&S</strong> — reviews access and safety documentation.
          </li>
          <li>
            <strong>Installer</strong> — sees only their own supplier. Can open
            sheets as read-only, write in chat, send proposals and set Active /
            Unavailable / Deactivate on their own teams. Does not change the
            official planning.
          </li>
        </ul>
      </Section>

      <Section title="3. Planning Matrix">
        <p>
          On open it shows <strong>4 weeks</strong>. You can choose 1, 2 or 8.
          Rows are days, columns are crews. A multi-day block colours{" "}
          <em>every</em> occupied day, not only the first.
        </p>
        <p>
          Dragging a block <strong>does not confirm</strong> the project: it
          moves the allocation. Preplanning stays preplanning; Confirmed / To
          verify depends on the real prerequisites, not on the drag.
        </p>
        <p>
          If the cell is already occupied by another project: you can{" "}
          <strong>MERGE</strong> two activities on the same day, or Cancel (the
          conflict remains). If you drag the same project onto another crew:
          Move, or Add crew (two installers on the same project, without
          duplicating the master).
        </p>
        <p>
          Click an empty cell: Project (preplanning), <strong>Return Visit</strong>,{" "}
          <strong>Snag</strong>, or Other / not a project (Service, Sick leave,
          Training, Leave, Other).
        </p>
      </Section>

      <Section title="4–6. Legend and states">
        <ul className="space-y-2">
          {MATRIX_LEGEND_CATEGORIES.map((cat) => (
            <li key={cat}>
              <strong>{MATRIX_CATEGORY_LABELS[cat]}</strong>
              {" — "}
              {STATUS_HELP[cat]}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-slate-600">
          Precedence: Not a project → Snag/Return Visit → Completed → At risk
          (critical issue) → Change request → Waiting for the customer (also
          after a reconfirmation) → To verify → Confirmed → Preplanning.
        </p>
        <p className="text-sm text-slate-600">
          Preplanning = capacity booked, not final. Confirmed = official dates
          and crew. To verify = confirmed but at least one execution
          prerequisite is missing.
        </p>
      </Section>

      <Section title="7. Operational Sheet">
        <p>
          Mandatory clusters: access, H&S, electrical, civil, other works,
          logistics, lifting equipment. Complete them here: the data is
          reflected on Planning, the project check and printouts.
        </p>
      </Section>

      <Section title="8. H&S">
        <p>
          Access is OK only with accreditation, a compliant portal, or N/A.
          Documents are OK only if approved or N/A. Waiting does not block a
          date move: it is a warning, not a capacity conflict.
        </p>
      </Section>

      <Section title="9. Logistics">
        <p>
          OK only when delivery is defined <em>and</em> unloading is assigned.
          &quot;Material to be delivered&quot; on its own is not OK. Valid:
          already delivered, delivery on the installation day, customer
          collection. Unloading: Customer, Company or Installer.
        </p>
      </Section>

      <Section title="10–11. Change Planning and drag and drop">
        <p>
          The same red button and the same save. A cause is required. You do
          not type CAMBIA. A preplanning move uses the cause &quot;Refinement&quot;
          and does <strong>not</strong> create an Issue, a Return Visit or a Snag.
        </p>
        <p>
          If the slot is occupied: without a merge nothing is saved (conflict,
          first free date, alternative crews). With Merge on the matrix or
          inside Change Planning, the Planner authorises two projects on
          the same crew and day. It is not a global switch-off of conflicts.
        </p>
        <p>
          Incomplete Readiness or H&S waiting does <strong>not</strong> block a
          date change: they are warnings. Only capacity conflicts, an occupied
          crew or an unavailable crew block the change (unless the projects are
          explicitly merged).
        </p>
        <p>
          From the sheet: <strong>Remove from planning</strong> frees the
          capacity and keeps the project. It is not a registry deletion.
        </p>
      </Section>

      <Section title="12. Issues (single register)">
        <p>
          The Issues page is the only engine for classifying and counting
          unexpected events (KPIs). Category, then impact, then resolution,
          then an optional note. An issue is not counted twice if it also
          creates a Return Visit.
        </p>
        <p>
          A date change before the work is a planning refinement, not a Return
          Visit. An issue on the installation day is recorded here; if another
          visit is needed, the Planner creates a linked Return Visit.
        </p>
      </Section>

      <Section title="13. Return Visit and Snag">
        <p>
          <strong>Return Visit:</strong> an extra visit because the original
          installation was not completed (missing or damaged material, site
          not accessible, and so on).
        </p>
        <p>
          <strong>Snag:</strong> a visit requested because the customer disputes
          a defect or a non-conformity after the work. Do not use Snag as a
          generic synonym of Return Visit.
        </p>
        <p>
          They are created from a Planning cell (explicit choices) and consume
          capacity. They stay linked to the project, and optionally to an issue
          that is already open.
        </p>
      </Section>

      <Section title="14–15. Installer proposals">
        <p>
          The Installer proposes a date and/or a duration (for example 6 → 8
          days). The official plan does not change until the Planner accepts,
          declines, or edits and accepts. Acceptance reruns the capacity checks
          and updates the occupied days on the matrix.
        </p>
      </Section>

      <Section title="16. Non-project blocks">
        <p>
          Service, Sick leave, Training, Leave, Other: they occupy the crew,
          have a distinct colour and enter conflicts. They are not projects.
        </p>
      </Section>

      <Section title="17. Capacity and conflicts">
        <p>
          One engine: active assignments, return visits, preplanning and
          unavailability. Two Planners on the same crew and date: one of them
          goes through, unless they merge explicitly. Two crews on the same
          project: both are allowed, with independent capacity. A stale matrix
          is rechecked on save.
        </p>
      </Section>

      <Section title="18. Supplier isolation">
        <p>
          The Installer does not see planning, crews or projects of other
          suppliers. They see only their own assignments. They cannot drag,
          merge, remove planning, create official Return Visits or Snags, or
          edit Issues, H&S, Readiness or the customer confirmation. They do not
          use Force Planning. They can declare availability for their own
          teams. They do not see attachments marked Internal.
        </p>
      </Section>

      <Section title="19. Print / PDF and the sheet">
        <p>
          From the sheet: browser print and the Operational Sheet PDF. The
          preview offers Print, Save a copy and Close. Print, Create PDF,
          Change Planning and Back to the matrix stay available.
        </p>
      </Section>

      <Section title="21. Attachments">
        <p>
          The sheet stores only HTTPS references (name, category, visibility
          Internal / Shareable). Files stay in the IT repository
          (SharePoint/OneDrive). There is no local upload and no file in the
          database. Without a company repository the SharePoint integration
          waits; external links remain usable when the function is enabled.
        </p>
      </Section>

      <Section title="22. Multi-crew sync, Force Planning, Installer availability">
        <p>
          If a project has more than one crew and you change the date or the
          duration, before saving you choose: apply to all, this crew only, or
          cancel. If one crew is in conflict, nothing is saved.
        </p>
        <p>
          <strong>Force Planning</strong> is not a normal state: it is an
          exceptional action (Admin / Operations, when enabled in Settings) to
          confirm despite warnings. It does not bypass an occupied crew, leave,
          unavailability or a deactivated team. A reason is required. It stays
          in the activity log.
        </p>
        <p>
          On Availability, the Installer sets Active / Unavailable / Deactivate
          only on their own teams. Projects already planned stay where they
          are, and the Planner receives a conflict notification to resolve with
          Change Planning.
        </p>
      </Section>

      <Section title="20. Access and password">
        <p>
          Sign in with the company user. The password must be changed on the
          first access. Forgotten password: the recovery flow already in place.
          Do not share credentials.
        </p>
      </Section>
    </div>
  );
}

const STATUS_HELP: Record<string, string> = {
  PREPLANNING: "capacity booked, not yet official.",
  PROPOSTA: "an Installer change request is waiting.",
  ATTESA_CLIENTE:
    "official dates, or new dates, still to be confirmed with the customer.",
  DA_VERIFICARE:
    "planning confirmed, but at least one execution prerequisite is missing.",
  CONFERMATO: "date and crew accepted; execution prerequisites may still be missing.",
  GREEN_LIGHT: "confirmed (historical prerequisites met; it is not a separate operational state).",
  A_RISCHIO: "a planned activity with an issue that threatens execution.",
  RITORNO: "an extra visit because the installation was not completed (for example, material missing).",
  SNAG: "a visit requested by the customer for a defect or non-conformity after the work. It is not a synonym of Return Visit.",
  NON_DISPONIBILE: "leave, sick leave, training, service or another capacity block.",
  COMPLETATO: "activity closed with a completion event.",
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Panel>
      <h2 className="mb-2 text-lg font-bold text-slate-900">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-slate-800">
        {children}
      </div>
    </Panel>
  );
}
