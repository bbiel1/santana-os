/** Geração do PDF da ordem de serviço (A4, frente). */

import { LOGO_DATA_URL } from "./logo-data.js";
import {
  formatDate,
  formatMoney,
  statusMeta,
  toast,
} from "./utils.js";

const NAVY = [7, 18, 42];
const BLUE = [37, 99, 235];
const GREEN = [5, 150, 105];
const SLATE = [71, 85, 105];
const LIGHT = [241, 245, 249];
const BORDER = [203, 213, 225];
const WHITE = [255, 255, 255];

function getJsPdf() {
  const ctor = window.jspdf?.jsPDF;
  if (!ctor) throw new Error("Biblioteca de PDF não carregou. Recarregue a página e tente de novo.");
  return ctor;
}

function text(doc, value, x, y, options = {}) {
  doc.text(String(value ?? ""), x, y, options);
}

function safeFilename(order) {
  const number = String(order.number || "OS").replace(/[^\w-]+/g, "-");
  return `${number}-Santana.pdf`;
}

function workshopLines(settings) {
  const address = [settings.address, settings.district, settings.city, settings.state].filter(Boolean).join(" · ");
  const contacts = [settings.phone, settings.whatsapp && `WhatsApp ${settings.whatsapp}`, settings.email].filter(Boolean).join(" · ");
  return { address, contacts };
}

function drawHeader(doc, order, settings, { continuation = false } = {}) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, pageW, 3, "F");

  if (!continuation) {
    try {
      doc.addImage(LOGO_DATA_URL, "PNG", 14, 10, 58, 31.9);
    } catch {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(...NAVY);
      text(doc, settings.workshop_name || "Mecânica Santana", 14, 24);
    }

    doc.setTextColor(...SLATE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    text(doc, "ORDEM DE SERVIÇO", pageW - 14, 17, { align: "right" });
    doc.setTextColor(...NAVY);
    doc.setFontSize(18);
    text(doc, order.number || "OS", pageW - 14, 26, { align: "right" });

    const meta = statusMeta(order.status);
    doc.setFontSize(8.5);
    doc.setTextColor(...BLUE);
    text(doc, meta.label.toUpperCase(), pageW - 14, 33, { align: "right" });
    doc.setTextColor(...SLATE);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    text(doc, `Aberta em ${formatDate(order.created_at)}`, pageW - 14, 38.5, { align: "right" });

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.4);
    doc.line(14, 46, pageW - 14, 46);

    const { address, contacts } = workshopLines(settings);
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE);
    text(doc, [settings.workshop_name, address].filter(Boolean).join(" · "), 14, 51.5);
    if (contacts) text(doc, contacts, 14, 56);
    if (settings.cnpj) text(doc, `CNPJ ${settings.cnpj}`, pageW - 14, 51.5, { align: "right" });
    return 64;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  text(doc, `${order.number || "OS"} — continuação`, 14, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE);
  text(doc, settings.workshop_name || "Mecânica Santana", pageW - 14, 13, { align: "right" });
  doc.setDrawColor(...BORDER);
  doc.line(14, 16.5, pageW - 14, 16.5);
  return 24;
}

function infoBox(doc, x, y, w, h, label, render) {
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2, 2, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.7);
  doc.setTextColor(...SLATE);
  text(doc, label.toUpperCase(), x + 4, y + 6);
  doc.setTextColor(...NAVY);
  render(x + 4, y + 12.5);
}

function drawInfo(doc, order, settings, y) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 4;
  const total = pageW - margin * 2;
  const w1 = total * 0.36;
  const w2 = total * 0.34;
  const w3 = total - w1 - w2 - gap * 2;

  const client = order.client || {};
  const vehicle = order.vehicle || {};

  infoBox(doc, margin, y, w1, 25, "Cliente", (tx, ty) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    text(doc, client.name || "—", tx, ty);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE);
    text(doc, client.phone || "Telefone não informado", tx, ty + 5);
  });

  infoBox(doc, margin + w1 + gap, y, w2, 25, "Veículo", (tx, ty) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    text(doc, vehicle.plate || vehicle.model || "—", tx, ty);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE);
    const model = [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(" ");
    text(doc, model || "Modelo não informado", tx, ty + 4.8);
    const extra = [vehicle.color, order.km ? `${Number(order.km).toLocaleString("pt-BR")} km` : "", order.fuel_level ? `Comb. ${order.fuel_level}` : ""]
      .filter(Boolean)
      .join(" · ");
    if (extra) text(doc, extra, tx, ty + 9.2);
  });

  infoBox(doc, margin + w1 + w2 + gap * 2, y, w3, 25, "Ordem de serviço", (tx, ty) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    text(doc, order.number || "—", tx, ty);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE);
    text(doc, statusMeta(order.status).label, tx, ty + 4.8);
    if (order.completed_at) text(doc, `Concluída ${formatDate(order.completed_at)}`, tx, ty + 9.2);
    else text(doc, `Atualizada ${formatDate(order.updated_at)}`, tx, ty + 9.2);
  });

  return y + 31;
}

function drawComplaint(doc, order, y) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const width = pageW - margin * 2;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.7);
  doc.setTextColor(...SLATE);
  text(doc, "RECLAMAÇÃO / SOLICITAÇÃO DO CLIENTE", margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  const lines = doc.splitTextToSize(order.complaint || "—", width - 8);
  const height = Math.max(12, lines.length * 4.2 + 7);
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(margin, y + 2.5, width, height, 2, 2, "FD");
  doc.text(lines, margin + 4, y + 8.2);
  return y + height + 9;
}

function drawTableHeader(doc, y) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, pageW - margin * 2, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.8);
  doc.setTextColor(...WHITE);
  text(doc, "#", margin + 2.5, y + 5.3);
  text(doc, "SERVIÇO / PEÇA", margin + 9, y + 5.3);
  text(doc, "QTD", margin + 122, y + 5.3, { align: "right" });
  text(doc, "UNITÁRIO", margin + 146, y + 5.3, { align: "right" });
  text(doc, "TOTAL", margin + 172, y + 5.3, { align: "right" });
  text(doc, "OK", margin + 178, y + 5.3, { align: "left" });
  return y + 8;
}

function drawCheck(doc, cx, cy, done) {
  doc.setLineWidth(0.45);
  if (done) {
    doc.setDrawColor(...GREEN);
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(cx - 2.2, cy - 2.2, 5.2, 5.2, 1, 1, "FD");
    doc.setDrawColor(...GREEN);
    doc.line(cx - 1.2, cy + 0.2, cx - 0.2, cy + 1.3);
    doc.line(cx - 0.2, cy + 1.3, cx + 1.4, cy - 1.2);
  } else {
    doc.setDrawColor(...BORDER);
    doc.roundedRect(cx - 2.2, cy - 2.2, 5.2, 5.2, 1, 1, "S");
  }
}

function drawItems(doc, order, settings, startY) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const items = order.items || [];
  let y = startY;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.7);
  doc.setTextColor(...SLATE);
  text(doc, "ITENS DA ORDEM", margin, y);
  y += 2.5;
  y = drawTableHeader(doc, y);

  items.forEach((item, index) => {
    const description = doc.splitTextToSize(
      `${item.kind === "peca" ? "Peça · " : ""}${item.description || "—"}`,
      108,
    );
    const rowHeight = Math.max(8.5, description.length * 3.7 + 4.5);

    if (y + rowHeight > 258) {
      addFooter(doc, order, settings);
      doc.addPage();
      y = drawHeader(doc, order, settings, { continuation: true });
      y = drawTableHeader(doc, y);
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, pageW - margin * 2, rowHeight, "F");
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    text(doc, String(index + 1), margin + 2.5, y + 5.3);
    doc.text(description, margin + 9, y + 5.3);

    doc.setFontSize(7.4);
    text(doc, String(item.qty ?? 1).replace(".", ","), margin + 122, y + 5.3, { align: "right" });
    text(doc, formatMoney(item.unit_price), margin + 146, y + 5.3, { align: "right" });
    doc.setFont("helvetica", "bold");
    text(doc, formatMoney(item.total ?? Number(item.qty || 0) * Number(item.unit_price || 0)), margin + 172, y + 5.3, { align: "right" });
    drawCheck(doc, margin + 180, y + 3.8, item.done);

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowHeight, pageW - margin, y + rowHeight);
    y += rowHeight;
  });

  if (!items.length) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...SLATE);
    text(doc, "Nenhum item lançado.", margin + 4, y + 7);
    y += 13;
  }

  return y + 4;
}

function drawTotals(doc, order, y) {
  const pageW = doc.internal.pageSize.getWidth();
  const right = pageW - 14;
  const width = 74;
  const left = right - width;
  const totals = order.totals || { subtotal: 0, discount: 0, total: 0 };

  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(left, y, width, 26, 2, 2, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.3);
  doc.setTextColor(...SLATE);
  text(doc, "Subtotal", left + 4, y + 6.5);
  text(doc, "Desconto", left + 4, y + 12);
  doc.setTextColor(...NAVY);
  text(doc, formatMoney(totals.subtotal), right - 4, y + 6.5, { align: "right" });
  text(doc, `- ${formatMoney(totals.discount)}`, right - 4, y + 12, { align: "right" });

  doc.setFillColor(...NAVY);
  doc.roundedRect(left, y + 16, width, 10, 1.5, 1.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.3);
  doc.setTextColor(...WHITE);
  text(doc, "TOTAL", left + 4, y + 22.6);
  doc.setFontSize(10.5);
  text(doc, formatMoney(totals.total), right - 4, y + 22.8, { align: "right" });

  return y + 32;
}

function drawNotesAndSignature(doc, order, settings, y) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const width = pageW - margin * 2;

  if (order.diagnosis || order.notes) {
    if (y > 238) {
      addFooter(doc, order, settings);
      doc.addPage();
      y = drawHeader(doc, order, settings, { continuation: true });
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.7);
    doc.setTextColor(...SLATE);
    text(doc, "DIAGNÓSTICO E OBSERVAÇÕES", margin, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.6);
    doc.setTextColor(...NAVY);
    const noteText = [order.diagnosis, order.notes].filter(Boolean).join("\n");
    const lines = doc.splitTextToSize(noteText, width - 8);
    const height = Math.min(30, lines.length * 3.6 + 6);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(margin, y + 2.5, width, height, 2, 2, "FD");
    doc.text(lines.slice(0, 7), margin + 4, y + 7.5);
    y += height + 9;
  }

  if (y > 246) {
    addFooter(doc, order, settings);
    doc.addPage();
    y = drawHeader(doc, order, settings, { continuation: true });
  }

  const sigY = Math.max(y + 10, 255);
  doc.setDrawColor(...SLATE);
  doc.setLineWidth(0.4);
  doc.line(margin, sigY, margin + 70, sigY);
  doc.line(pageW - margin - 70, sigY, pageW - margin, sigY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...SLATE);
  text(doc, "Assinatura do responsável", margin, sigY + 4);
  text(doc, "Assinatura do cliente", pageW - margin - 70, sigY + 4);
}

function addFooter(doc, order, settings) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const { address, contacts } = workshopLines(settings);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(14, pageH - 12, pageW - 14, pageH - 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE);
  text(doc, [settings.workshop_name, address].filter(Boolean).join(" · "), 14, pageH - 7.8);
  text(doc, contacts || "", 14, pageH - 4.8);
  text(doc, order.number || "", pageW - 14, pageH - 7.8, { align: "right" });
  text(doc, "Documento gerado pelo Santana OS", pageW - 14, pageH - 4.8, { align: "right" });
}

function addPageNumbers(doc) {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.3);
    doc.setTextColor(...SLATE);
    text(doc, `Página ${i} de ${total}`, pageW - 14, pageH - 13.4, { align: "right" });
  }
}

export function buildOrderPdf(order, settings = {}) {
  const JsPDF = getJsPdf();
  const doc = new JsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({
    title: `Ordem de serviço ${order.number || ""}`,
    subject: "Ordem de serviço — Mecânica Santana",
    author: settings.workshop_name || "Mecânica Santana",
    creator: "Santana OS",
  });

  let y = drawHeader(doc, order, settings);
  y = drawInfo(doc, order, settings, y);
  y = drawComplaint(doc, order, y);
  y = drawItems(doc, order, settings, y);

  if (y > 228) {
    addFooter(doc, order, settings);
    doc.addPage();
    y = drawHeader(doc, order, settings, { continuation: true });
  }

  y = drawTotals(doc, order, y);
  drawNotesAndSignature(doc, order, settings, y);
  addFooter(doc, order, settings);
  addPageNumbers(doc);
  return doc;
}

export function downloadOrderPdf(order, settings) {
  const doc = buildOrderPdf(order, settings);
  doc.save(safeFilename(order));
}

export async function shareOrderPdf(order, settings) {
  const doc = buildOrderPdf(order, settings);
  const filename = safeFilename(order);
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: `Ordem de serviço ${order.number}`,
        text: `Ordem de serviço ${order.number} — ${settings.workshop_name || "Mecânica Santana"}`,
      });
      return true;
    } catch (error) {
      if (error?.name === "AbortError") return false;
    }
  }

  doc.save(filename);
  toast("O PDF foi baixado. Anexe no WhatsApp ou no e-mail do cliente.", "info", 6000);
  return false;
}

export function whatsappSummary(order, settings) {
  const vehicle = order.vehicle || {};
  const client = order.client || {};
  const lines = [
    `*${settings.workshop_name || "Mecânica Santana"}*`,
    `Ordem de serviço *${order.number}*`,
    "",
    `Cliente: ${client.name || "—"}`,
    `Veículo: ${[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(" ")}${vehicle.plate ? ` · ${vehicle.plate}` : ""}`,
    "",
    "*Itens:*",
    ...(order.items || []).map((item) => `${item.done ? "✅" : "⬜"} ${item.description}${item.qty > 1 ? ` (${item.qty}x)` : ""} — ${formatMoney(item.total ?? item.unit_price)}`),
    "",
    `Total: *${formatMoney(order.totals?.total)}*`,
    order.status === "concluida" ? "\nSeu veículo está pronto para retirada. ✅" : "",
  ];
  return lines.join("\n").trim();
}

export function openWhatsApp(order, settings) {
  const message = whatsappSummary(order, settings);
  const digits = String(order.client?.phone || "").replace(/\D/g, "");
  let phone = digits;
  if (phone.length === 10 || phone.length === 11) phone = `55${phone}`;
  const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank", "noopener");
}

export { safeFilename };
