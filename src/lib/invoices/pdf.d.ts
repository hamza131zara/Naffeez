export type InvoicePdfOptions = {
  format?: string;
  width?: string | number;
  height?: string | number;
  unit?: "mm" | "in";
  orientation?: "portrait" | "landscape";
  margin?: string | number;
  scale?: string | number;
};

export function getPdfPageSettings(options?: InvoicePdfOptions, kind?: "invoice" | "parcel"): {
  width: number; height: number; margin: number; scale: number; format: string;
};
export function buildInvoicePdf(snapshot: Record<string, unknown>, paymentStatus: string, options?: InvoicePdfOptions): Buffer;
export function buildParcelLabelPdf(snapshot: Record<string, unknown>, options?: InvoicePdfOptions): Buffer;
