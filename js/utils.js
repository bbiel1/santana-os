/** Utilidades compartilhadas do Santana OS. */

export const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
export const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const STATUS = {
  aberta: { label: "Aberta", tone: "slate", icon: "clipboard", hint: "Aguardando início do serviço" },
  em_andamento: { label: "Em andamento", tone: "blue", icon: "wrench", hint: "Serviço sendo executado" },
  aguardando_peca: { label: "Aguardando peça", tone: "amber", icon: "clock", hint: "Parado à espera de peça" },
  concluida: { label: "Concluída", tone: "emerald", icon: "check", hint: "Serviço pronto para entrega" },
  entregue: { label: "Entregue", tone: "teal", icon: "check-circle", hint: "Veículo devolvido ao cliente" },
  cancelada: { label: "Cancelada", tone: "red", icon: "x", hint: "Ordem cancelada" },
};

export const STATUS_ORDER = ["aberta", "em_andamento", "aguardando_peca", "concluida", "entregue"];

export const FUEL_LEVELS = ["Reserva", "1/4", "1/2", "3/4", "Cheio"];

export const KINDS = {
  servico: { label: "Serviço", tone: "blue" },
  peca: { label: "Peça", tone: "violet" },
};

export function statusMeta(status) {
  return STATUS[status] || { label: status || "—", tone: "slate", icon: "clipboard", hint: "" };
}

export function kindMeta(kind) {
  return KINDS[kind] || KINDS.servico;
}

export function formatMoney(value) {
  const n = Number(value || 0);
  return brl.format(Number.isFinite(n) ? n : 0);
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return dateFmt.format(d);
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return dateTimeFmt.format(d);
}

export function formatRelative(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const diff = Date.now() - d.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return "ontem";
  if (days < 7) return `há ${days} dias`;
  return formatDate(value);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function normalizeSearch(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function getParam(name) {
  return new URLSearchParams(location.search).get(name);
}

export function safeNextUrl(fallback = "index.html") {
  const next = getParam("next");
  if (!next) return fallback;
  if (/^[a-z0-9_-]+\.html(?:\?.*)?$/i.test(next) && !next.includes("//")) return next;
  return fallback;
}

export function progressOf(done, total) {
  if (!total) return 0;
  return Math.round((done / total) * 100);
}

export function plural(n, singular, pluralWord) {
  return `${n} ${n === 1 ? singular : pluralWord}`;
}

export function csvEscape(value) {
  const text = String(value ?? "");
  if (/[";\n\r]/.test(text)) return '"' + text.replaceAll('"', '""') + '"';
  return text;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadCsv(filename, rows) {
  const csv = "\ufeff" + rows.map((row) => row.map(csvEscape).join(";")).join("\r\n");
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}

/* ------------------------------------------------------------------ */
/* Ícones (SVG em linha, sem dependências)                             */
/* ------------------------------------------------------------------ */

const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  clipboard: '<path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M8 12h8M8 16h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.33.44.61.8.76H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  car: '<path d="M5 17h14M3 17l1.6-6.4A2 2 0 0 1 6.5 9h11a2 2 0 0 1 1.9 1.6L21 17"/><path d="M4 17v3h3v-2h10v2h3v-3"/><circle cx="7" cy="14" r="1"/><circle cx="17" cy="14" r="1"/>',
  wrench: '<path d="M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 0 0 6-6l-3 3-2.3-.7-.7-2.3 3-3Z"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  "check-circle": '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  "arrow-left": '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "chevron-right": '<path d="m9 6 6 6-6 6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5M12 3v12"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2Z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  "map-pin": '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  gauge: '<path d="M12 14 16 8"/><path d="M3.5 18a9 9 0 1 1 17 0"/><circle cx="12" cy="14" r="1.5"/>',
  fuel: '<path d="M4 22V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v17M2 22h13"/><path d="M13 8h3a2 2 0 0 1 2 2v7a1.5 1.5 0 0 0 3 0V9l-2-2"/><path d="M6 9h5"/>',
  "file-text": '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8M8 9h2"/>',
  printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  cloud: '<path d="M17.5 19H6a4 4 0 0 1-.9-7.9A6 6 0 0 1 16.9 9a5 5 0 0 1 .6 10Z"/>',
  "cloud-off": '<path d="M17.5 19H6a4 4 0 0 1-.9-7.9m4.7-2.8A6 6 0 0 1 16.9 9a5 5 0 0 1 2.2 9.3M2 2l20 20"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  "eye-off": '<path d="M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.1M6.2 6.2A18.4 18.4 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.1-.8M2 2l20 20"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  "more-vertical": '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  "refresh": '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  sparkles: '<path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z"/><path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14ZM5 14l.7 2.3L8 17l-2.3.7L5 20l-.7-2.3L2 17l2.3-.7L5 14Z"/>',
  package: '<path d="m21 8-9 5-9-5"/><path d="M3 8v8l9 5 9-5V8l-9-5-9 5Z"/><path d="M12 13v8"/>',
  "user-plus": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  "clipboard-check": '<path d="M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>',
  "trending-up": '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  "credit-card": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  "alert-circle": '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
  building: '<path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
  "corner-down-left": '<path d="M9 10 4 15l5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
};

export function icon(name, size = 20, className = "") {
  const paths = ICON_PATHS[name] || ICON_PATHS.info;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}

const WHATSAPP_PATH =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z";

export function whatsappIcon(size = 20, className = "") {
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="${WHATSAPP_PATH}"/></svg>`;
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

function toastRoot() {
  let root = document.getElementById("toastRoot");
  if (!root) {
    root = document.createElement("div");
    root.id = "toastRoot";
    root.className = "toast-root";
    document.body.appendChild(root);
  }
  return root;
}

export function toast(message, type = "success", timeout = 4200) {
  const root = toastRoot();
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  const iconName = type === "error" ? "alert-circle" : type === "info" ? "info" : "check-circle";
  el.innerHTML = `<span class="toast-icon">${icon(iconName, 19)}</span><span class="toast-text">${escapeHtml(message)}</span><button class="toast-close" aria-label="Fechar">${icon("x", 15)}</button>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add("is-visible"));
  const remove = () => {
    el.classList.remove("is-visible");
    setTimeout(() => el.remove(), 220);
  };
  el.querySelector(".toast-close").addEventListener("click", remove);
  setTimeout(remove, timeout);
}

/* ------------------------------------------------------------------ */
/* Modais                                                              */
/* ------------------------------------------------------------------ */

let openModals = 0;

export function openModal({ title, subtitle = "", body = "", footer = "", size = "md", onMount, onClose, closable = true }) {
  let root = document.getElementById("modalRoot");
  if (!root) {
    root = document.createElement("div");
    root.id = "modalRoot";
    document.body.appendChild(root);
  }

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<div class="modal modal-${size}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
    <header class="modal-head">
      <div><h2>${escapeHtml(title)}</h2>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}</div>
      ${closable ? `<button class="icon-btn modal-close" aria-label="Fechar">${icon("x", 20)}</button>` : ""}
    </header>
    <div class="modal-body"></div>
    ${footer ? `<footer class="modal-foot">${footer}</footer>` : ""}
  </div>`;

  const bodyEl = backdrop.querySelector(".modal-body");
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.innerHTML = body;
  if (footer instanceof Node) {
    backdrop.querySelector(".modal-foot").innerHTML = "";
    backdrop.querySelector(".modal-foot").appendChild(footer);
  }

  root.appendChild(backdrop);
  openModals++;
  document.body.classList.add("modal-open");
  const previousFocus = document.activeElement;

  const close = () => {
    if (!backdrop.isConnected) return;
    backdrop.classList.remove("is-visible");
    openModals = Math.max(0, openModals - 1);
    if (!openModals) document.body.classList.remove("modal-open");
    setTimeout(() => backdrop.remove(), 200);
    document.removeEventListener("keydown", onKeydown);
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
    if (typeof onClose === "function") onClose();
  };

  const onKeydown = (event) => {
    if (event.key === "Escape" && closable) close();
    if (event.key === "Tab") trapFocus(event, backdrop);
  };
  document.addEventListener("keydown", onKeydown);

  backdrop.querySelector(".modal-close")?.addEventListener("click", close);
  if (closable) {
    backdrop.addEventListener("mousedown", (event) => {
      if (event.target === backdrop) close();
    });
  }

  requestAnimationFrame(() => {
    backdrop.classList.add("is-visible");
    const focusTarget = backdrop.querySelector("[autofocus], input:not([type=hidden]), select, textarea, button:not(.modal-close)");
    requestAnimationFrame(() => focusTarget?.focus({ preventScroll: true }));
  });

  if (typeof onMount === "function") onMount(backdrop, close);
  return { close, backdrop };
}

function trapFocus(event, container) {
  const focusable = [...container.querySelectorAll('a[href], button:not([disabled]), textarea, input:not([type=hidden]), select, [tabindex]:not([tabindex="-1"])')].filter(
    (el) => el.offsetParent !== null,
  );
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function confirmDialog({ title = "Confirmar", message, confirmLabel = "Confirmar", cancelLabel = "Cancelar", tone = "danger" }) {
  return new Promise((resolve) => {
    let answered = false;
    const modal = openModal({
      title,
      size: "sm",
      body: `<p class="confirm-text">${escapeHtml(message)}</p>`,
      footer: `<button class="btn btn-ghost" data-cancel>${escapeHtml(cancelLabel)}</button><button class="btn btn-${tone}" data-confirm>${escapeHtml(confirmLabel)}</button>`,
      onMount(root, close) {
        root.querySelector("[data-cancel]").addEventListener("click", () => {
          answered = true;
          close();
          resolve(false);
        });
        root.querySelector("[data-confirm]").addEventListener("click", () => {
          answered = true;
          close();
          resolve(true);
        });
      },
      onClose() {
        if (!answered) resolve(false);
      },
    });
    return modal;
  });
}

export function setBusy(button, busy, busyLabel = "Salvando…") {
  if (!button) return;
  if (busy) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner spinner-sm"></span>${escapeHtml(busyLabel)}`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
  }
}

export function showFieldError(input, message) {
  if (!input) return;
  input.classList.add("is-invalid");
  const holder = input.closest(".field") || input.parentElement;
  let hint = holder.querySelector(".field-error");
  if (!hint) {
    hint = document.createElement("small");
    hint.className = "field-error";
    holder.appendChild(hint);
  }
  hint.textContent = message;
  input.addEventListener(
    "input",
    () => {
      input.classList.remove("is-invalid");
      hint?.remove();
    },
    { once: true },
  );
}

export function renderAvatar(name, size = "md") {
  return `<span class="avatar avatar-${size}">${escapeHtml(initials(name))}</span>`;
}

export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      resolve();
    } catch (e) {
      reject(e);
    } finally {
      area.remove();
    }
  });
}

export function animateNumber(el, target, duration = 550) {
  if (!el) return;
  const start = Number(el.dataset.value || 0);
  const diff = target - start;
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    const value = Math.round(start + diff * (1 - Math.pow(1 - p, 3)));
    el.textContent = String(value);
    if (p < 1) requestAnimationFrame(tick);
    else {
      el.dataset.value = String(target);
      el.textContent = String(target);
    }
  };
  requestAnimationFrame(tick);
}
