export function printViewHref(projectId: string, auto = false): string {
  return auto
    ? `/commesse/${projectId}/stampa?auto=1`
    : `/commesse/${projectId}/stampa`;
}
