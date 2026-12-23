"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "./index";

export { parseTempPasswordMessage } from "@/lib/auth/temp-password-message";

export function TempPasswordBox({
  password,
  userLabel,
}: {
  password: string;
  userLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div
      role="status"
      className="rounded-lg border-2 border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-950"
    >
      <p className="font-semibold">Temporary password — {userLabel}</p>
      <p className="mt-1 font-mono text-base tracking-wide break-all">{password}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={buttonClass("secondario", "piccolo")}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? (
            <Check className="size-4" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
        <p className="text-xs font-semibold text-amber-900">
          The password is shown only once.
        </p>
      </div>
    </div>
  );
}
