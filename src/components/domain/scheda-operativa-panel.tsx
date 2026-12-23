"use client";

/**
 * Scheda operativa: cluster obbligatori a tendina (v4.1).
 */
import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { saveSchedaOperativaAction } from "@/app/actions/scheda-operativa";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader, Field, TextArea, TextInput } from "@/components/ui";
import {
  CIVIL_OPTIONS,
  DELIVERY_OPTIONS,
  ELECTRICAL_OPTIONS,
  HS_DOCS_OPTIONS,
  LIFT_ON_SITE_OPTIONS,
  LIFT_RESP_OPTIONS,
  LIFT_TYPE_OPTIONS,
  SITE_ACCESS_OPTIONS,
  UNLOADING_OPTIONS,
  hsDocsClusterStatus,
  isCompanyLiftResponsibility,
  isLiftNotRequired,
  isLiftOnSiteConfirmed,
  isSchedaOperativaComplete,
  listSchedaOperativaGaps,
  logisticsClusterStatus,
  normalizeHsDocs,
  normalizeSiteAccess,
  siteAccessClusterStatus,
  type ClusterStatus,
} from "@/lib/domain/scheda-operativa";
import { cn } from "@/lib/utils/cn";
import { SchedaPrintActions } from "@/components/domain/scheda-print-actions";

function statusLabel(status: ClusterStatus): string {
  if (status === "ok") return "OK";
  if (status === "alert") return "Waiting";
  return "Missing";
}

function Cluster({
  title,
  required,
  status,
  defaultOpen,
  children,
}: {
  title: string;
  required?: boolean;
  status: ClusterStatus;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen ?? status !== "ok");
  return (
    <div
      className={cn(
        "rounded-xl border bg-white",
        status === "ok"
          ? "border-emerald-200"
          : status === "alert"
            ? "border-amber-400"
            : "border-amber-300",
      )}
    >
      <button
        type="button"
        className="flex w-full min-h-12 items-center justify-between gap-2 px-4 py-3 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="font-semibold text-slate-900">
          {title}
          {required ? <span className="text-rose-600"> *</span> : null}
        </span>
        <span className="flex items-center gap-2 text-xs font-medium">
          <span
            className={cn(
              "rounded-full px-2 py-0.5",
              status === "ok"
                ? "bg-emerald-100 text-emerald-800"
                : status === "alert"
                  ? "bg-amber-200 text-amber-950"
                  : "bg-amber-100 text-amber-900",
            )}
          >
            {statusLabel(status)}
          </span>
          <ChevronDown
            className={cn("size-4 transition", open ? "rotate-180" : "")}
            aria-hidden
          />
        </span>
      </button>
      {/* Sempre nel DOM: se smontati i radio dei cluster OK, il submit manda undefined. */}
      <div
        className={cn(
          "space-y-3 border-t border-slate-100 px-4 py-3",
          !open && "hidden",
        )}
        hidden={!open}
      >
        {children}
      </div>
    </div>
  );
}

function MultiChecks({
  name,
  options,
  selected,
  onChange,
}: {
  name: string;
  options: readonly { code: string; label: string }[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="space-y-2">
      {options.map((opt) => {
        const checked = selected.includes(opt.code);
        return (
          <label key={opt.code} className="flex items-start gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              name={name}
              value={opt.code}
              className="mt-0.5 size-4"
              checked={checked}
              onChange={() => {
                if (checked) onChange(selected.filter((c) => c !== opt.code));
                else onChange([...selected, opt.code]);
              }}
            />
            <span>{opt.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function SchedaOperativaPanel({
  projectId,
  canEdit,
  initial,
  catalogs,
}: {
  projectId: string;
  canEdit: boolean;
  catalogs?: {
    electrical?: { code: string; label: string }[];
    civil?: { code: string; label: string }[];
    liftTypes?: { code: string; label: string }[];
    liftResp?: { code: string; label: string }[];
    delivery?: { code: string; label: string }[];
    unloading?: { code: string; label: string }[];
  };
  initial: {
    siteAccess: string;
    hsDocs: string;
    electrical: string[];
    electricalOther: string | null;
    civil: string[];
    civilOther: string | null;
    otherWorks: string | null;
    delivery: string;
    unloading: string;
    liftResponsibility: string;
    liftTypes: string[];
    liftOther: string | null;
    liftOnSiteStatus?: string | null;
  };
}) {
  const [siteAccess, setSiteAccess] = useState(
    normalizeSiteAccess(initial.siteAccess),
  );
  const [hsDocs, setHsDocs] = useState(normalizeHsDocs(initial.hsDocs));
  const [electrical, setElectrical] = useState(initial.electrical);
  const [electricalOther, setElectricalOther] = useState(initial.electricalOther ?? "");
  const [civil, setCivil] = useState(initial.civil);
  const [civilOther, setCivilOther] = useState(initial.civilOther ?? "");
  const [otherWorks, setOtherWorks] = useState(initial.otherWorks ?? "");
  const [otherNa, setOtherNa] = useState(
    !initial.otherWorks?.trim() && Boolean(initial.otherWorks === "Nessuna" || initial.otherWorks === "N/A"),
  );
  const [delivery, setDelivery] = useState(initial.delivery || "");
  const [unloading, setUnloading] = useState(initial.unloading || "");
  const [liftResp, setLiftResp] = useState(initial.liftResponsibility || "");
  const [liftTypes, setLiftTypes] = useState(initial.liftTypes);
  const [liftOther, setLiftOther] = useState(initial.liftOther ?? "");
  const [liftOnSite, setLiftOnSite] = useState(
    initial.liftOnSiteStatus || "DA_VERIFICARE",
  );

  const electricalOptions = catalogs?.electrical?.length
    ? catalogs.electrical
    : [...ELECTRICAL_OPTIONS];
  const civilOptions = catalogs?.civil?.length ? catalogs.civil : [...CIVIL_OPTIONS];
  const liftTypeOptions = catalogs?.liftTypes?.length
    ? catalogs.liftTypes
    : [...LIFT_TYPE_OPTIONS];
  const liftRespOptions = catalogs?.liftResp?.length
    ? catalogs.liftResp
    : [...LIFT_RESP_OPTIONS];
  const deliveryOptions = catalogs?.delivery?.length
    ? catalogs.delivery
    : [...DELIVERY_OPTIONS];
  const unloadingOptions = catalogs?.unloading?.length
    ? catalogs.unloading
    : [...UNLOADING_OPTIONS];

  const snapshot = useMemo(
    () => ({
      siteAccess,
      hsDocs,
      electrical,
      electricalOther,
      civil,
      civilOther,
      otherWorks: otherNa ? "Nessuna" : otherWorks,
      otherWorksNa: otherNa,
      delivery,
      unloading,
      liftResponsibility: liftResp,
      liftTypes,
      liftOther,
      liftOnSiteStatus: liftOnSite,
    }),
    [
      siteAccess,
      hsDocs,
      electrical,
      electricalOther,
      civil,
      civilOther,
      otherWorks,
      otherNa,
      delivery,
      unloading,
      liftResp,
      liftTypes,
      liftOther,
      liftOnSite,
    ],
  );

  const gaps = listSchedaOperativaGaps(snapshot);
  const complete = isSchedaOperativaComplete(snapshot);

  if (!canEdit) {
    return (
      <Card>
        <CardHeader title="Operational Sheet" description="Read only." />
        <CardBody className="space-y-3">
          <SchedaPrintActions projectId={projectId} />
          <p className="text-sm text-slate-700">
            {complete
              ? "Blocking requirements: complete."
              : `${gaps.length} items missing: ${gaps.map((g) => g.label).join(", ")}.`}
          </p>
        </CardBody>
      </Card>
    );
  }

  return (
    <ActionForm action={saveSchedaOperativaAction} className="space-y-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input type="hidden" name="otherWorksNa" value={otherNa ? "on" : ""} />

      <Card>
        <CardHeader
          title="Operational Sheet"
          description="Complete every section. It is required to close the project and to run the project check."
        />
        <CardBody className="space-y-3">
          <SchedaPrintActions projectId={projectId} />
          {!complete ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
              Missing: {gaps.map((g) => g.label).join(" · ")}
            </p>
          ) : (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
              Blocking requirements: complete. Save to update the percentage
              above.
            </p>
          )}

          <Cluster
            title="Site access"
            required
            status={siteAccessClusterStatus(siteAccess)}
          >
            <div className="space-y-2">
              {SITE_ACCESS_OPTIONS.map((opt) => (
                <label key={opt.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="siteAccess"
                    value={opt.code}
                    checked={siteAccess === opt.code}
                    onChange={() => setSiteAccess(opt.code)}
                    required
                  />
                  {opt.label}
                </label>
              ))}
              {siteAccess === "ACCESSO_IN_ATTESA" ? (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  Alert: site access is still waiting for confirmation. The
                  requirement is OK only with another choice or N/A.
                </p>
              ) : null}
            </div>
          </Cluster>

          <Cluster
            title="Safety documentation"
            required
            status={hsDocsClusterStatus(hsDocs)}
          >
            <div className="space-y-2">
              {HS_DOCS_OPTIONS.map((opt) => (
                <label key={opt.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="hsDocs"
                    value={opt.code}
                    checked={hsDocs === opt.code}
                    onChange={() => setHsDocs(opt.code)}
                    required
                  />
                  {opt.label}
                </label>
              ))}
              {hsDocs && hsDocsClusterStatus(hsDocs) === "alert" ? (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                  It becomes OK only with approved documentation or N/A.
                </p>
              ) : null}
            </div>
          </Cluster>

          <Cluster
            title="Electrical preparations"
            required
            status={
              electrical.length > 0 &&
              !(electrical.includes("ALTRO") && !electricalOther.trim())
                ? "ok"
                : "missing"
            }
          >
            <MultiChecks
              name="electrical"
              options={electricalOptions}
              selected={electrical}
              onChange={setElectrical}
            />
            {electrical.includes("ALTRO") ? (
              <Field label="Other (electrical)" htmlFor="electricalOther" required>
                <TextInput
                  id="electricalOther"
                  name="electricalOther"
                  value={electricalOther}
                  onChange={(e) => setElectricalOther(e.target.value)}
                  required
                />
              </Field>
            ) : (
              <input type="hidden" name="electricalOther" value="" />
            )}
          </Cluster>

          <Cluster
            title="Civil preparations"
            required
            status={
              civil.length > 0 && !(civil.includes("ALTRO") && !civilOther.trim())
                ? "ok"
                : "missing"
            }
          >
            <MultiChecks
              name="civil"
              options={civilOptions}
              selected={civil}
              onChange={setCivil}
            />
            {civil.includes("ALTRO") ? (
              <Field label="Other (civil)" htmlFor="civilOther" required>
                <TextInput
                  id="civilOther"
                  name="civilOther"
                  value={civilOther}
                  onChange={(e) => setCivilOther(e.target.value)}
                  required
                />
              </Field>
            ) : (
              <input type="hidden" name="civilOther" value="" />
            )}
          </Cluster>

          <Cluster
            title="Other works"
            required
            status={otherNa || Boolean(otherWorks.trim()) ? "ok" : "missing"}
          >
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={otherNa}
                onChange={(e) => setOtherNa(e.target.checked)}
              />
              None / N/A
            </label>
            {!otherNa ? (
              <Field label="Description" htmlFor="otherWorks" required>
                <TextArea
                  id="otherWorks"
                  name="otherWorks"
                  value={otherWorks}
                  onChange={(e) => setOtherWorks(e.target.value)}
                  rows={2}
                  required
                />
              </Field>
            ) : (
              <input type="hidden" name="otherWorks" value="Nessuna" />
            )}
          </Cluster>

          <Cluster
            title="Logistics"
            required
            status={logisticsClusterStatus(delivery, unloading)}
          >
            <p className="text-xs font-semibold uppercase text-slate-500">Material delivery</p>
            <div className="space-y-2">
              {deliveryOptions.map((opt) => (
                <label key={opt.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="delivery"
                    value={opt.code}
                    checked={delivery === opt.code}
                    onChange={() => setDelivery(opt.code)}
                    required
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            <p className="pt-2 text-xs font-semibold uppercase text-slate-500">Material unloading</p>
            <div className="space-y-2">
              {unloadingOptions.map((opt) => (
                <label key={opt.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="unloading"
                    value={opt.code}
                    checked={unloading === opt.code}
                    onChange={() => setUnloading(opt.code)}
                    required
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </Cluster>

          <Cluster
            title="Lifting equipment"
            required
            status={
              Boolean(liftResp) &&
              (isLiftNotRequired(liftResp) ||
                (liftTypes.length > 0 &&
                  !(liftTypes.includes("ALTRO") && !liftOther.trim()) &&
                  (!isCompanyLiftResponsibility(liftResp) ||
                    isLiftOnSiteConfirmed(liftOnSite))))
                ? "ok"
                : "missing"
            }
          >
            <p className="text-xs font-semibold uppercase text-slate-500">Responsibility</p>
            <div className="space-y-2">
              {liftRespOptions.map((opt) => (
                <label key={opt.code} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="liftResponsibility"
                    value={opt.code}
                    checked={liftResp === opt.code}
                    onChange={() => setLiftResp(opt.code)}
                    required
                  />
                  {opt.label}
                </label>
              ))}
            </div>
            {liftResp && !isLiftNotRequired(liftResp) ? (
              <>
                <p className="pt-2 text-xs font-semibold uppercase text-slate-500">
                  Type
                </p>
                <MultiChecks
                  name="liftTypes"
                  options={liftTypeOptions}
                  selected={liftTypes}
                  onChange={setLiftTypes}
                />
                {liftTypes.includes("ALTRO") ? (
                  <Field label="Other equipment" htmlFor="liftOther" required>
                    <TextInput
                      id="liftOther"
                      name="liftOther"
                      value={liftOther}
                      onChange={(e) => setLiftOther(e.target.value)}
                      required
                    />
                  </Field>
                ) : (
                  <input type="hidden" name="liftOther" value="" />
                )}
                {isCompanyLiftResponsibility(liftResp) ? (
                  <div className="pt-3">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Equipment delivered / available on site
                    </p>
                    <div className="mt-2 space-y-2">
                      {LIFT_ON_SITE_OPTIONS.map((opt) => (
                        <label
                          key={opt.code}
                          className="flex items-center gap-2 text-sm"
                        >
                          <input
                            type="radio"
                            name="liftOnSiteStatus"
                            value={opt.code}
                            checked={liftOnSite === opt.code}
                            onChange={() => setLiftOnSite(opt.code)}
                            required
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input type="hidden" name="liftOnSiteStatus" value="DA_VERIFICARE" />
                )}
              </>
            ) : (
              <>
                <input type="hidden" name="liftOther" value="" />
                <input type="hidden" name="liftOnSiteStatus" value="DA_VERIFICARE" />
              </>
            )}
          </Cluster>

          <SubmitButton size="grande">Save operational sheet</SubmitButton>
        </CardBody>
      </Card>
    </ActionForm>
  );
}
