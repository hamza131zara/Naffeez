const PRESETS = {
  A4: [595.28, 841.89],
  A5: [419.53, 595.28],
  LETTER: [612, 792],
  THERMAL80: [226.77, 600],
  THERMAL58: [164.41, 600],
  LABEL4X6: [288, 432]
};

function number(value, fallback, min, max) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

export function getPdfPageSettings(options = {}, kind = "invoice") {
  const format = String(options.format || (kind === "parcel" ? "LABEL4X6" : "A4")).toUpperCase();
  let [width, height] = PRESETS[format] || PRESETS[kind === "parcel" ? "LABEL4X6" : "A4"];
  if (format === "CUSTOM") {
    const inches = options.unit === "in";
    const unit = inches ? 72 : 72 / 25.4;
    const minDimension = inches ? 40 / 25.4 : 40;
    const maxWidth = inches ? 450 / 25.4 : 450;
    const maxHeight = inches ? 1000 / 25.4 : 1000;
    width = number(options.width, inches ? 210 / 25.4 : 210, minDimension, maxWidth) * unit;
    height = number(options.height, inches ? 297 / 25.4 : 297, minDimension, maxHeight) * unit;
  }
  if (options.orientation === "landscape" && height > width) [width, height] = [height, width];
  if (options.orientation === "portrait" && width > height) [width, height] = [height, width];
  return {
    width,
    height,
    margin: number(options.margin, 10, 0, 30) * (72 / 25.4),
    scale: number(options.scale, 100, 70, 125) / 100,
    format: format === "CUSTOM" ? "CUSTOM" : (PRESETS[format] ? format : (kind === "parcel" ? "LABEL4X6" : "A4"))
  };
}

function ascii(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pdfLiteral(value) {
  return ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrap(value, widthChars) {
  const words = ascii(value).split(" ").filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (word.length > widthChars) {
      if (current) { lines.push(current); current = ""; }
      for (let i = 0; i < word.length; i += widthChars) lines.push(word.slice(i, i + widthChars));
      continue;
    }
    if (!current) current = word;
    else if ((current + " " + word).length <= widthChars) current += " " + word;
    else { lines.push(current); current = word; }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function makePdf(pages) {
  const objects = [];
  const pageRefs = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  for (let index = 0; index < pages.length; index += 1) {
    const pageObject = 5 + index * 2;
    const contentObject = pageObject + 1;
    pageRefs.push(pageObject + " 0 R");
    const page = pages[index];
    const stream = page.commands.join("\n") + "\n";
    objects[pageObject] =
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + page.width.toFixed(2) + " " + page.height.toFixed(2) +
      "] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + contentObject + " 0 R >>";
    objects[contentObject] = "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream";
  }
  objects[2] = "<< /Type /Pages /Count " + pages.length + " /Kids [" + pageRefs.join(" ") + "] >>";
  let output = "%PDF-1.4\n%NAFFEEZ\n";
  const offsets = [0];
  for (let i = 1; i < objects.length; i += 1) {
    offsets[i] = output.length;
    output += i + " 0 obj\n" + objects[i] + "\nendobj\n";
  }
  const xref = output.length;
  output += "xref\n0 " + objects.length + "\n";
  output += "0000000000 65535 f \n";
  for (let i = 1; i < objects.length; i += 1) output += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  output += "trailer\n<< /Size " + objects.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return Buffer.from(output, "ascii");
}

function createPage(settings) {
  const commands = [];
  return {
    width: settings.width,
    height: settings.height,
    commands,
    text(value, x, y, size = 10, bold = false) {
      commands.push("BT /" + (bold ? "F2" : "F1") + " " + size.toFixed(2) + " Tf 1 0 0 1 " +
        x.toFixed(2) + " " + y.toFixed(2) + " Tm (" + pdfLiteral(value) + ") Tj ET");
    },
    line(x1, y1, x2, y2) {
      commands.push("q 0.65 G 0.5 w " + x1.toFixed(2) + " " + y1.toFixed(2) +
        " m " + x2.toFixed(2) + " " + y2.toFixed(2) + " l S Q");
    }
  };
}

function money(value, currency = "PKR") {
  const minor = Number(value || 0);
  return currency + " " + (Number.isFinite(minor) ? (minor / 100).toFixed(2) : "0.00");
}

function addWrapped(page, text, x, y, maxWidth, size, lineHeight, bold = false) {
  const chars = Math.max(10, Math.floor(maxWidth / (size * 0.52)));
  const lines = wrap(text, chars);
  for (const line of lines) {
    page.text(line, x, y, size, bold);
    y -= lineHeight;
  }
  return y;
}

function addInvoicePage(snapshot, paymentStatus, settings, pages) {
  const currency = snapshot.currency || "PKR";
  const seller = snapshot.seller || {};
  const buyer = snapshot.buyer || {};
  const order = snapshot.order || {};
  const totals = snapshot.totals || {};
  const items = Array.isArray(snapshot.items) ? snapshot.items : [];
  const narrow = settings.width < 300;
  const margin = settings.margin;
  const scale = settings.scale;
  const size = (n) => n * scale;
  let page = createPage(settings);
  let y = settings.height - margin - size(8);
  const newPage = () => { pages.push(page); page = createPage(settings); y = settings.height - margin - size(12); };

  const textWidth = settings.width - margin * 2;
  page.text("NAFFEEZ", margin, y, size(narrow ? 19 : 24), true);
  page.text(snapshot.preview_only === true ? "PREVIEW ONLY" : "INVOICE", narrow ? margin : settings.width - margin - size(snapshot.preview_only === true ? 92 : 54), y, size(narrow ? 11 : 14), true);
  y -= size(narrow ? 22 : 30);
  page.text("Invoice: " + (snapshot.invoice_number || "Preview"), margin, y, size(9), true);
  y -= size(14);
  page.text("Order: " + (order.order_number || ""), margin, y, size(9));
  y -= size(13);
  page.text("Issued: " + String(snapshot.issued_at || "").slice(0, 10), margin, y, size(8));
  y -= size(18);

  page.text("SELLER", margin, y, size(8), true); y -= size(12);
  y = addWrapped(page, seller.name || "Naffeez", margin, y, textWidth, size(9), size(11), true);
  for (const line of [
    seller.legal_name,
    seller.address,
    seller.support_phone ? "Phone: " + seller.support_phone : "",
    seller.support_email ? "Email: " + seller.support_email : "",
    seller.business_registration_number ? "Registration: " + seller.business_registration_number : "",
    seller.tax_registration_number ? "Tax ID: " + seller.tax_registration_number : ""
  ].filter(Boolean)) y = addWrapped(page, line, margin, y, textWidth, size(7.5), size(9));
  y -= size(7);

  page.text("BILL TO / SHIP TO", margin, y, size(8), true); y -= size(12);
  for (const line of [
    buyer.name, buyer.phone ? "Phone: " + buyer.phone : "", buyer.email ? "Email: " + buyer.email : "",
    buyer.address_line1, buyer.address_line2,
    [buyer.city, buyer.province, buyer.postal_code].filter(Boolean).join(", "),
    buyer.country
  ].filter(Boolean)) y = addWrapped(page, line, margin, y, textWidth, size(8), size(10));
  y -= size(8);

  page.line(margin, y, settings.width - margin, y); y -= size(14);
  page.text("ITEMS", margin, y, size(8), true); y -= size(12);
  if (narrow) {
    for (const item of items) {
      const description = [item.title, item.color, item.size, item.sku].filter(Boolean).join(" / ");
      y = addWrapped(page, description, margin, y, textWidth, size(8), size(10), true);
      page.text(String(item.quantity) + " x " + money(item.unit_price_minor, currency), margin, y, size(7.5));
      page.text(money(item.line_total_minor, currency), settings.width - margin - size(74), y, size(7.5), true);
      y -= size(13);
      if (y < margin + size(100)) newPage();
    }
  } else {
    const xQty = settings.width - margin - size(150);
    const xUnit = settings.width - margin - size(105);
    const xTotal = settings.width - margin - size(48);
    page.text("Description", margin, y, size(7.5), true);
    page.text("Qty", xQty, y, size(7.5), true);
    page.text("Unit", xUnit, y, size(7.5), true);
    page.text("Total", xTotal, y, size(7.5), true);
    y -= size(12);
    page.line(margin, y, settings.width - margin, y); y -= size(13);
    for (const item of items) {
      const description = [item.title, item.color, item.size, item.sku].filter(Boolean).join(" / ");
      const descLines = wrap(description, Math.floor((xQty - margin - size(10)) / size(4.5)));
      for (let lineIndex = 0; lineIndex < descLines.length; lineIndex += 1) {
        if (y < margin + size(100)) newPage();
        page.text(descLines[lineIndex], margin, y, size(7.5), lineIndex === 0);
        if (lineIndex === 0) {
          page.text(String(item.quantity), xQty, y, size(7.5));
          page.text((Number(item.unit_price_minor || 0) / 100).toFixed(2), xUnit, y, size(7.5));
          page.text((Number(item.line_total_minor || 0) / 100).toFixed(2), xTotal, y, size(7.5), true);
        }
        y -= size(10);
      }
      y -= size(4);
    }
  }

  y -= size(6);
  page.line(margin, y, settings.width - margin, y); y -= size(14);
  const totalRows = [
    ["Subtotal", totals.subtotal_minor],
    ["Delivery", totals.shipping_minor],
    ["Discount", -Number(totals.discount_minor || 0)],
    ["Gift card", -Number(totals.gift_card_minor || 0)]
  ].filter(([label, amount]) => label === "Subtotal" || label === "Delivery" || Number(amount || 0) !== 0);
  for (const [label, amount] of totalRows) {
    page.text(String(label), margin, y, size(8));
    page.text(money(amount, currency), settings.width - margin - size(98), y, size(8), true);
    y -= size(12);
  }
  page.line(margin, y, settings.width - margin, y); y -= size(16);
  page.text("TOTAL PAYABLE", margin, y, size(10), true);
  page.text(money(totals.total_minor, currency), settings.width - margin - size(110), y, size(10), true);
  y -= size(18);
  page.text("Payment status: " + String(paymentStatus || "pending").replaceAll("_", " "), margin, y, size(8), true);
  y -= size(16);
  if (snapshot.preview_only === true) {
    page.text("STAGING PREVIEW - NOT A VALID INVOICE", margin, y, size(8), true);
    y -= size(12);
  }
  if (snapshot.seller_details_complete !== true) {
    y = addWrapped(page, "Owner setup required: the seller legal address and registration details are not yet confirmed.", margin, y, textWidth, size(7), size(9));
  }
  y = addWrapped(page, "This document reflects the saved order and invoice snapshot. Please contact Naffeez support for assistance.", margin, y - size(4), textWidth, size(7), size(9));
  page.text("Thank you for shopping with Naffeez.", margin, Math.max(margin, y - size(6)), size(8), true);
  pages.push(page);
}

export function buildInvoicePdf(snapshot, paymentStatus, options = {}) {
  const settings = getPdfPageSettings(options, "invoice");
  const pages = [];
  addInvoicePage(snapshot, paymentStatus, settings, pages);
  return makePdf(pages);
}

export function buildParcelLabelPdf(snapshot, options = {}) {
  const settings = getPdfPageSettings({ ...options, format: options.format || "LABEL4X6" }, "parcel");
  const page = createPage(settings);
  const margin = settings.margin;
  const buyer = snapshot.buyer || {};
  const order = snapshot.order || {};
  let y = settings.height - margin;
  page.text("NAFFEEZ", margin, y, 24, true); y -= 34;
  page.text(snapshot.preview_only === true ? "PREVIEW ONLY - NOT FOR SHIPPING" : "DELIVERY LABEL", margin, y, 10, true); y -= 25;
  page.line(margin, y, settings.width - margin, y); y -= 22;
  page.text("ORDER REFERENCE", margin, y, 8, true); y -= 18;
  page.text(order.order_number || "", margin, y, 14, true); y -= 30;
  page.text("RECIPIENT", margin, y, 8, true); y -= 18;
  y = addWrapped(page, buyer.name || "Name not provided", margin, y, settings.width - margin * 2, 18, 23, true);
  y -= 8;
  page.text("PHONE / WHATSAPP", margin, y, 8, true); y -= 17;
  page.text(buyer.phone || "Not provided", margin, y, 13, true); y -= 28;
  page.text("DELIVERY ADDRESS", margin, y, 8, true); y -= 18;
  for (const line of [
    buyer.address_line1, buyer.address_line2,
    [buyer.city, buyer.province].filter(Boolean).join(", "),
    buyer.postal_code, buyer.country || "Pakistan"
  ].filter(Boolean)) y = addWrapped(page, line, margin, y, settings.width - margin * 2, 11, 15, true);
  y -= 18;
  page.line(margin, y, settings.width - margin, y); y -= 22;
  page.text("HANDLE WITH CARE", margin, y, 8, true);
  return makePdf([page]);
}
