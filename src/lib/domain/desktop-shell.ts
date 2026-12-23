/**
 * Rilevamento shell Tauri lato browser. Nessuna dipendenza npm extra.
 */
export type TauriInvoke = (
  command: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

export function getTauriInvoke(): TauriInvoke | null {
  if (typeof window === "undefined") return null;
  const fromApi = (
    window as unknown as {
      __TAURI__?: { core?: { invoke?: TauriInvoke } };
    }
  ).__TAURI__?.core?.invoke;
  if (typeof fromApi === "function") return fromApi;
  const fromInternals = (
    window as unknown as {
      __TAURI_INTERNALS__?: { invoke?: TauriInvoke };
    }
  ).__TAURI_INTERNALS__?.invoke;
  return typeof fromInternals === "function" ? fromInternals : null;
}

export function isTauriDesktopShell(): boolean {
  return getTauriInvoke() != null;
}
