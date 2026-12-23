import { describe, expect, it } from "vitest";
import {
  isDraggableMatrixBlock,
  parseMatrixDragPayload,
  readMatrixDragPayload,
  serializeMatrixDragPayload,
  writeMatrixDragPayload,
} from "@/lib/domain/matrix-dnd";

describe("matrix HTML5 DnD (WebView2-safe)", () => {
  const assignment = {
    id: "asg-1",
    kind: "ASSIGNMENT" as const,
    projectId: "p1",
    projectCode: "COM-1",
  };

  it("tutti gli occupanti di cella sono trascinabili", () => {
    expect(isDraggableMatrixBlock({ kind: "ASSIGNMENT" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "PREPLANNING" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "RETURN" })).toBe(true);
    expect(isDraggableMatrixBlock({ kind: "AVAILABILITY" })).toBe(true);
  });

  it("WebView2: getData application/json vuoto, text/plain sufficiente", () => {
    const payload = serializeMatrixDragPayload(assignment);
    const dt = {
      store: {} as Record<string, string>,
      setData(type: string, data: string) {
        this.store[type] = data;
      },
      getData(type: string) {
        return this.store[type] ?? "";
      },
      effectAllowed: "none",
    };
    writeMatrixDragPayload(dt, payload);
    expect(dt.store["text/plain"]).toBe(payload);
    dt.store["application/json"] = "";
    const parsed = readMatrixDragPayload(dt);
    expect(parsed?.projectId).toBe("p1");
    expect(parsed?.kind).toBe("ASSIGNMENT");
  });

  it("accetta payload ritorno/snag/availability e rifiuta junk", () => {
    expect(
      parseMatrixDragPayload(
        JSON.stringify({
          id: "ret-1",
          kind: "RETURN",
          projectId: "p1",
          returnVisitId: "ret-1",
        }),
      )?.kind,
    ).toBe("RETURN");
    expect(
      parseMatrixDragPayload(
        JSON.stringify({
          id: "avail-av-1",
          kind: "AVAILABILITY",
          availabilityId: "av-1",
        }),
      )?.kind,
    ).toBe("AVAILABILITY");
    expect(parseMatrixDragPayload("not-json")).toBeNull();
    expect(parseMatrixDragPayload("")).toBeNull();
  });
});
