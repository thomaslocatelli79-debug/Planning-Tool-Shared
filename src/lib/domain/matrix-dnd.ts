/**
 * Payload HTML5 drag&drop della matrice.
 * WebView2 ignora spesso MIME custom (application/json): serve anche text/plain.
 */
import {
  buildMatrixDragPayload,
  isDraggablePlanningEntity,
  resolvePlanningEntityFromMatrixBlock,
  type MatrixDragEntityPayload,
  type MatrixOccupantKind,
  type PlanningMoveTarget,
} from "@/lib/domain/planning-entity";

export const MATRIX_DND_JSON_TYPE = "application/json";
export const MATRIX_DND_TEXT_TYPE = "text/plain";
export const MATRIX_DND_TEXT_ALIAS = "text";

export type MatrixDragKind = MatrixOccupantKind;

export type MatrixDragPayload = MatrixDragEntityPayload;

const CLICK_SUPPRESS_MS = 500;
let dragActive = false;
let dragEndedAt = 0;

export function beginMatrixDrag(): void {
  dragActive = true;
  dragEndedAt = 0;
}

export function endMatrixDrag(): void {
  dragActive = false;
  dragEndedAt = Date.now();
}

/** WebView2 spesso spara click sul chip dopo un drop riuscito. */
export function shouldIgnoreClickAfterMatrixDrag(now = Date.now()): boolean {
  if (dragActive) return true;
  return dragEndedAt > 0 && now - dragEndedAt < CLICK_SUPPRESS_MS;
}

export function isDraggableMatrixBlock(block: { kind: string }): boolean {
  return isDraggablePlanningEntity(block);
}

export function serializeMatrixDragPayload(
  block: MatrixDragPayload | Record<string, unknown>,
): string {
  const compact =
    "kind" in block && "id" in block
      ? buildMatrixDragPayload(block as Parameters<typeof buildMatrixDragPayload>[0])
      : null;
  return JSON.stringify(compact ?? block);
}

export function parseMatrixDragPayload(
  raw: string | null | undefined,
): MatrixDragPayload | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as MatrixDragPayload;
    if (!parsed?.id || !parsed.kind) return null;
    if (!isDraggableMatrixBlock(parsed)) return null;
    const target = resolvePlanningEntityFromMatrixBlock(parsed);
    if (!target) return null;
    if (parsed.kind !== "AVAILABILITY" && !parsed.projectId) return null;
    return {
      ...parsed,
      targetType: target.targetType,
      targetId: target.targetId,
    };
  } catch {
    return null;
  }
}

export function planningTargetFromDrag(
  payload: MatrixDragPayload | null,
): PlanningMoveTarget | null {
  if (!payload) return null;
  return resolvePlanningEntityFromMatrixBlock(payload);
}

/** Legge il payload da DataTransfer WebView2-safe (json, poi text/plain, poi text). */
export function readMatrixDragPayload(dataTransfer: {
  getData: (format: string) => string;
}): MatrixDragPayload | null {
  const raw =
    safeGet(dataTransfer, MATRIX_DND_JSON_TYPE) ||
    safeGet(dataTransfer, MATRIX_DND_TEXT_TYPE) ||
    safeGet(dataTransfer, MATRIX_DND_TEXT_ALIAS);
  return parseMatrixDragPayload(raw);
}

export function writeMatrixDragPayload(
  dataTransfer: {
    setData: (format: string, data: string) => void;
    effectAllowed: string;
  },
  payload: string,
): void {
  dataTransfer.effectAllowed = "move";
  try {
    dataTransfer.setData(MATRIX_DND_TEXT_TYPE, payload);
  } catch {
    /* WebView2 può rifiutare un type */
  }
  try {
    dataTransfer.setData(MATRIX_DND_TEXT_ALIAS, payload);
  } catch {
    /* ignore */
  }
  try {
    dataTransfer.setData(MATRIX_DND_JSON_TYPE, payload);
  } catch {
    /* MIME custom spesso ignorato o lanciato in WebView2 */
  }
}

function safeGet(dataTransfer: { getData: (format: string) => string }, format: string): string {
  try {
    return dataTransfer.getData(format) || "";
  } catch {
    return "";
  }
}
