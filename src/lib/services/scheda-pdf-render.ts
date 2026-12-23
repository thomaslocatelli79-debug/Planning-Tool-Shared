/**
 * Renderer PDF Scheda Operativa (pdfkit, in memoria).
 */
import PDFDocument from "pdfkit";
import {
  PRODUCT_NAME,
  PRODUCT_NAME_DOCUMENT_HEADER,
} from "@/lib/domain/product-branding";

export async function renderSchedaPdfBuffer(params: {
  titleLines: string[];
  sections: Array<{ title: string; lines: string[] }>;
  footer: string;
  compress?: boolean;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      compress: params.compress ?? true,
      info: {
        Title: "Scheda Operativa",
        Author: PRODUCT_NAME,
        Subject: PRODUCT_NAME_DOCUMENT_HEADER,
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc
      .fontSize(16)
      .font("Helvetica-Bold")
      .text(PRODUCT_NAME_DOCUMENT_HEADER, { align: "left" });
    doc.fontSize(14).text("SCHEDA OPERATIVA");
    doc.moveDown(0.5);
    doc.fontSize(10).font("Helvetica");
    for (const line of params.titleLines) {
      doc.text(line);
    }
    doc.moveDown(0.8);

    for (const section of params.sections) {
      doc.font("Helvetica-Bold").fontSize(11).text(section.title);
      doc.moveDown(0.2);
      doc.font("Helvetica").fontSize(10);
      for (const line of section.lines) {
        doc.text(line, { width: 500 });
      }
      doc.moveDown(0.6);
    }

    doc.moveDown(0.5);
    doc.fontSize(8).fillColor("#555555").text(params.footer, { align: "left" });
    doc.end();
  });
}

export function describeSchedaPdfFailure(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  if (/ENOENT|afm|font|Cannot find module|pdfkit/i.test(detail)) {
    return "The PDF engine in this package is incomplete. Use Print.";
  }
  return "The PDF could not be created. You can use Print.";
}
