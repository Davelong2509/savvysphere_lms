import { signaturePng } from "./signature";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export type CertificateDocument = {
  recipient_name: string;
  course_title: string;
  verification_code: string;
  issued_at: string;
  completed_at: string | null;
  certificate_heading: string;
  signatory: string | null;
  signatory_title: string | null;
  signature_png?: string | null;
};

export async function certificatePdf(record: CertificateDocument, verification: URL, font?: Buffer) {
  const qr = QRCode.create(verification.href, { errorCorrectionLevel: "M" }).modules;
  const pdf = new PDFDocument({ size: "A4", layout: "landscape", margin: 0,
    info: { Title: `SavvySphere Academy · ${record.certificate_heading}`, Author: "SavvySphere Academy" } });
  const chunks: Buffer[] = [];
  const result = new Promise<Buffer>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  const w = pdf.page.width;
  const h = pdf.page.height;
  const fontName = font ?? "Helvetica";
  pdf.rect(0,0,w,h).fill("#FCFAFC");
  pdf.roundedRect(28,28,w-56,h-56,12).lineWidth(1.5).stroke("#653676");
  pdf.roundedRect(36,36,w-72,h-72,8).lineWidth(0.6).stroke("#E1D1E6");
  pdf.font(fontName).fontSize(13).fillColor("#633172").text("SAVVYSPHERE ACADEMY", 50, 82,
    { width: w-100, align: "center", characterSpacing: 3 });
  const centred = (value: string, top: number, size: number, maxHeight: number, face: Buffer | string = fontName) => {
    pdf.font(face).fontSize(size);
    const width = w-190;
    while (pdf.heightOfString(value, { width }) > maxHeight && size > 10) pdf.fontSize(--size);
    pdf.fillColor("#25182C").text(value,95,top,{ width, height:maxHeight, align:"center", ellipsis:true });
  };
  centred(record.certificate_heading, 118, 33, 80);
  centred("Awarded to", 210, 13, 23);
  centred(record.recipient_name, 243, 32, 74);
  centred("for completing", 316, 13, 24);
  centred(record.course_title, 347, 21, 68);
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Europe/London" })
    .format(new Date(record.completed_at ?? record.issued_at));
  centred(`${record.completed_at ? "Completed" : "Issued"} ${date}`, 426, 13, 25);

  if (record.signature_png) {
    const png = Buffer.from(record.signature_png,"base64");
    if (signaturePng(png)) {
      try { pdf.image(png,75,451,{ fit: [152,40] }); } catch { /* A malformed optional image must not invalidate the certificate. */ }
    }
  }
  if (record.signatory) {
    pdf.font(fontName).fontSize(12).fillColor("#25182C").text(record.signatory,75,497,{ width:260,height:32,ellipsis:true });
    pdf.fontSize(10).text(record.signatory_title || "Authorised signatory",75,526,{ width:260,height:26,ellipsis:true });
  }
  const cellSize = 1.75;
  const qrSize = (qr.size+8)*cellSize;
  const x = w-55-qrSize;
  const y = h-57-qrSize;
  pdf.rect(x,y,qrSize,qrSize).fill("#ffffff");
  pdf.fillColor("#25182C");
  for (let row=0; row<qr.size; row++) {
    for (let col=0; col<qr.size; col++) {
      if (qr.get(row,col)) pdf.rect(x+(col+4)*cellSize,y+(row+4)*cellSize,cellSize,cellSize);
    }
  }
  pdf.fill();
  pdf.link(x,y,qrSize,qrSize,verification.href);
  pdf.font(fontName).fontSize(9).fillColor("#633172")
    .text("Verify this certificate",w/2-135,h-66,{ width:270,align:"center",link:verification.href,underline:true })
    .text(record.verification_code,w/2-135,h-51,{ width:270,align:"center" });
  pdf.end();
  return result;
}
