"use client";

import { useEffect, useMemo, useState } from "react";
import {
  resetCustomerMailTemplateAction,
  saveCustomerMailTemplateAction,
  savePostSalesEmailAction,
} from "@/app/actions/customer-mail";
import {
  CUSTOMER_MAIL_MILESTONES,
  CUSTOMER_MAIL_MILESTONE_LABELS,
  CUSTOMER_MAIL_MILESTONE_USAGE,
  CUSTOMER_MAIL_PLACEHOLDERS,
  GENERATED_CONTENT_LABEL,
  generateSyntheticMasterPreview,
  MASTER_EDITABLE_LABEL,
  MISSING_POST_SALES_EMAIL_WARNING,
  SYNTHETIC_PREVIEW_LABEL,
  validateTemplatePlaceholders,
  type CustomerMailMilestone,
  type MasterTemplate,
} from "@/lib/domain/customer-mail";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader, Field, TextArea, TextInput } from "@/components/ui";

type TemplateFields = {
  subject: string;
  intro: string;
  main: string;
  closing: string;
};

export function CustomerMailTemplatesAdmin({
  templates,
  postSalesEmail,
}: {
  templates: Record<CustomerMailMilestone, TemplateFields>;
  postSalesEmail: string;
}) {
  const [drafts, setDrafts] = useState<Record<CustomerMailMilestone, TemplateFields>>(
    () => ({ ...templates }),
  );
  const [previewMilestone, setPreviewMilestone] =
    useState<CustomerMailMilestone | null>(null);

  useEffect(() => {
    setDrafts({ ...templates });
  }, [templates]);

  return (
    <Card>
      <div id="scheda-master-mail" data-testid="scheda-master-mail">
        <CardHeader title="Master Mail sheet" />
        <CardBody className="space-y-4">
          <p className="text-sm text-slate-600">
            This is where the customer communication wording is defined. The
            system adds the project sections automatically (preparations and
            structured responsibilities). No email is sent.
          </p>
          <p className="text-xs text-slate-500">
            Allowed placeholders:{" "}
            {CUSTOMER_MAIL_PLACEHOLDERS.map((name) => `{{${name}}}`).join(", ")}.
          </p>
          <PostSalesEmailEditor initialValue={postSalesEmail} />
          {CUSTOMER_MAIL_MILESTONES.map((milestone) => {
            const current = drafts[milestone];
            return (
              <MilestoneMasterEditor
                key={milestone}
                milestone={milestone}
                current={current}
                previewOpen={previewMilestone === milestone}
                onChange={(next) =>
                  setDrafts((prev) => ({ ...prev, [milestone]: next }))
                }
                onTogglePreview={() =>
                  setPreviewMilestone((currentPreview) =>
                    currentPreview === milestone ? null : milestone,
                  )
                }
              />
            );
          })}
        </CardBody>
      </div>
    </Card>
  );
}

function PostSalesEmailEditor({ initialValue }: { initialValue: string }) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);
  const missing = value.trim().length === 0;
  return (
    <div
      className="rounded-lg border border-slate-200 p-3"
      data-testid="post-sales-email-setting"
    >
      <h3 className="mb-1 font-bold">Post-sales support email</h3>
      <p className="mb-3 text-xs text-slate-600">
        Address inserted in the completion email. There is no default address:
        if the field stays empty, the Planner sees a warning and the draft does
        not invent a recipient.
      </p>
      <ActionForm action={savePostSalesEmailAction} messagePosition="sotto">
        <Field label="POST-SALES SUPPORT EMAIL" htmlFor="post-sales-email">
          <TextInput
            id="post-sales-email"
            name="postSalesEmail"
            type="email"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={160}
            data-testid="post-sales-email"
          />
        </Field>
        {missing ? (
          <p
            className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-950"
            data-testid="post-sales-email-missing"
          >
            {MISSING_POST_SALES_EMAIL_WARNING}
          </p>
        ) : null}
        <SubmitButton>Save support email</SubmitButton>
      </ActionForm>
    </div>
  );
}

function MilestoneMasterEditor({
  milestone,
  current,
  previewOpen,
  onChange,
  onTogglePreview,
}: {
  milestone: CustomerMailMilestone;
  current: TemplateFields;
  previewOpen: boolean;
  onChange: (next: TemplateFields) => void;
  onTogglePreview: () => void;
}) {
  const validation = validateTemplatePlaceholders(
    current.subject,
    current.intro,
    current.main,
    current.closing,
  );
  const preview = useMemo(() => {
    if (!previewOpen) return null;
    const template: MasterTemplate = {
      milestone,
      subject: current.subject,
      intro: current.intro,
      main: current.main,
      closing: current.closing,
      body: [current.intro, current.main, current.closing]
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n\n"),
    };
    return generateSyntheticMasterPreview({ milestone, template });
  }, [
    previewOpen,
    milestone,
    current.subject,
    current.intro,
    current.main,
    current.closing,
  ]);

  return (
    <div
      className="rounded-lg border border-slate-200 p-3"
      data-testid={`master-mail-${milestone}`}
    >
      <h3 className="mb-1 font-bold">
        {CUSTOMER_MAIL_MILESTONE_LABELS[milestone]}
      </h3>
      <p className="mb-3 text-xs text-slate-600">
        {CUSTOMER_MAIL_MILESTONE_USAGE[milestone]}
      </p>
      <ActionForm action={saveCustomerMailTemplateAction} messagePosition="sotto">
        <input type="hidden" name="milestone" value={milestone} />
        <Field label="Subject" htmlFor={`tpl-subject-${milestone}`}>
          <TextInput
            id={`tpl-subject-${milestone}`}
            name="subject"
            value={current.subject}
            onChange={(event) =>
              onChange({ ...current, subject: event.target.value })
            }
            maxLength={500}
          />
        </Field>
        <Field label="Introduction" htmlFor={`tpl-intro-${milestone}`}>
          <TextArea
            id={`tpl-intro-${milestone}`}
            name="intro"
            value={current.intro}
            onChange={(event) =>
              onChange({ ...current, intro: event.target.value })
            }
            maxLength={8000}
            className="min-h-28"
          />
        </Field>
        <Field label="Main text" htmlFor={`tpl-main-${milestone}`}>
          <TextArea
            id={`tpl-main-${milestone}`}
            name="main"
            value={current.main}
            onChange={(event) =>
              onChange({ ...current, main: event.target.value })
            }
            maxLength={8000}
            className="min-h-24"
          />
        </Field>
        <Field label="Closing" htmlFor={`tpl-closing-${milestone}`}>
          <TextArea
            id={`tpl-closing-${milestone}`}
            name="closing"
            value={current.closing}
            onChange={(event) =>
              onChange({ ...current, closing: event.target.value })
            }
            maxLength={8000}
            className="min-h-20"
          />
        </Field>
        {!validation.ok ? (
          <p
            className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-950"
            data-testid={`master-mail-placeholder-warning-${milestone}`}
          >
            Placeholders not allowed: {validation.unknown.join(", ")}.
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-2">
          <SubmitButton data-testid={`master-mail-save-${milestone}`}>
            SAVE
          </SubmitButton>
          <button
            type="button"
            className="inline-flex min-h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-bold"
            onClick={onTogglePreview}
            data-testid={`master-mail-preview-${milestone}`}
          >
            PREVIEW
          </button>
        </div>
      </ActionForm>
      <ActionForm
        action={resetCustomerMailTemplateAction}
        messagePosition="sotto"
        className="mt-2"
      >
        <input type="hidden" name="milestone" value={milestone} />
        <SubmitButton
          variant="secondario"
          size="piccolo"
          data-testid={`master-mail-reset-${milestone}`}
        >
          RESTORE DEFAULT
        </SubmitButton>
      </ActionForm>
      {preview ? (
        <div
          className="mt-3 space-y-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-sm text-slate-900"
          data-testid={`master-mail-preview-panel-${milestone}`}
        >
          <p className="text-xs font-bold uppercase tracking-wide text-sky-900">
            {SYNTHETIC_PREVIEW_LABEL}
          </p>
          <p className="text-xs text-slate-600">
            Sample data, not read from a real project.
          </p>
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">
              {MASTER_EDITABLE_LABEL}
            </p>
            <p className="whitespace-pre-wrap rounded bg-white p-2 text-xs">
              {`Subject:\n${preview.subject}\n\n${preview.intro}\n\n${preview.main}\n\n${preview.closing}`}
            </p>
          </div>
          {preview.generatedSections ? (
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500">
                {GENERATED_CONTENT_LABEL}
              </p>
              <p className="whitespace-pre-wrap rounded border border-dashed border-slate-400 bg-white p-2 text-xs">
                {preview.generatedSections}
              </p>
            </div>
          ) : null}
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">
              Full sample draft
            </p>
            <p
              className="whitespace-pre-wrap rounded bg-white p-2 text-xs"
              data-testid={`master-mail-preview-body-${milestone}`}
            >
              {preview.draft.body}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
