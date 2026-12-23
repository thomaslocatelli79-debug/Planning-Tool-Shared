/**
 * Formato copia per incollare in Outlook (oggetto + corpo, senza invio).
 */
export function formatCopySubject(subject: string): string {
  return subject.trim();
}

export function formatCopyBody(body: string): string {
  return body.trim();
}

export function formatCopyAll(subject: string, body: string): string {
  return `Oggetto: ${subject.trim()}\n\n${body.trim()}`;
}
