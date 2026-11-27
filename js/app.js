/** Estrutura comum do app: sessão, navegação, conta e PWA. */

import * as Store from "./store.js";
import {
  confirmDialog,
  escapeHtml,
  icon,
  openModal,
  renderAvatar,
  toast,
} from "./utils.js";

export const PAGES = {
  dashboard: { label: "Painel", file: "index.html" },
  "nova-os": { label: "Nova OS", file: "nova-os.html" },
  clientes: { label: "Clientes", file: "clientes.html" },
  config: { label: "Configurações", file: "config.html" },
};

const NAV = [
  { key: "dashboard", label: "Painel", href: "index.html", icon: "dashboard" },
  { key: "nova-os", label: "Nova OS", href: "nova-os.html", icon: "plus", className: "nav-add" },
  { key: "clientes", label: "Clientes", href: "clientes.html", icon: "users" },
  { key: "config", label: "Configurações", href: "config.html", icon: "settings" },
];

function currentPage() {
  return document.body.dataset.page || "dashboard";
}

export async function bootPage() {
  let user = null;
  try {
    await Store.init();
    user = Store.getUser();
  } catch (error) {
    showFatal(error);
    return null;
  }

  if (!user) {
    const next = location.pathname.split("/").pop() + location.search;
    location.replace(`login.html?next=${encodeURIComponent(next)}`);
    return null;
  }

  renderShell(user);
  hydrateIcons();
  bindAccount();
  bindGlobalActions();
  registerServiceWorker();
  hideSplash();
  const cloudError = Store.getCloudError();
  if (cloudError) toast(cloudError, "error", 7000);
  return user;
}

export function renderShell(user) {
  const page = currentPage();
  const meta = PAGES[page] || PAGES.dashboard;
  const title = document.body.dataset.title || meta.label;
  const eyebrow = document.body.dataset.eyebrow || "Mecânica Santana";
  const mode = Store.getMode();

  const sidebar = document.getElementById("sidebar");
  if (sidebar) {
    sidebar.innerHTML = `
      <div class="sidebar-brand">
        <a href="index.html" class="brand" aria-label="Santana OS — início">
          <img class="brand-logo" src="assets/logo-mark.svg" alt="" width="46" height="46" />
          <span class="brand-text"><strong>Santana <em>OS</em></strong><span>Oficina Mecânica</span></span>
        </a>
        <span class="brand-tag">Gestão de serviços</span>
      </div>
      <nav class="side-nav" aria-label="Navegação principal">
        <div class="nav-label">Operação</div>
        ${NAV.filter((item) => item.key !== "config")
          .map(
            (item) => `
            <a class="nav-link ${item.className || ""} ${item.key === page ? "active" : ""}" href="${item.href}">
              ${icon(item.icon, 19)}<span>${item.label}</span>
            </a>`,
          )
          .join("")}
        <div class="nav-label">Gestão</div>
        <a class="nav-link ${page === "config" ? "active" : ""}" href="config.html">
          ${icon("settings", 19)}<span>Configurações</span>
        </a>
      </nav>
      <div class="sidebar-foot">
        <div class="mode-chip ${mode === "cloud" ? "cloud" : ""}">
          <span class="dot"></span>${mode === "cloud" ? "Nuvem sincronizada" : "Modo demonstração"}
        </div>
        <button class="user-button" type="button" data-account>
          ${renderAvatar(user.name, "sm")}
          <span class="user-info">
            <strong>${escapeHtml(user.name)}</strong>
            <small>${user.role === "admin" ? "Administrador" : "Mecânico"}</small>
          </span>
          ${icon("chevron-down", 16)}
        </button>
      </div>`;
  }

  const topbar = document.getElementById("topbar");
  if (topbar) {
    topbar.innerHTML = `
      <div class="topbar-left">
        <img class="topbar-logo" src="assets/logo-mark.svg" alt="" width="38" height="38" />
        <div class="topbar-titles">
          <div class="page-eyebrow"><span class="dot"></span>${escapeHtml(eyebrow)}</div>
          <h1 class="page-title">${escapeHtml(title)}</h1>
        </div>
      </div>
      <div class="topbar-actions">
        <span class="sync-pill ${mode === "cloud" ? "" : "demo"}" title="${mode === "cloud" ? "Conectado ao Supabase" : "Dados salvos neste aparelho"}">
          <span class="dot"></span><span class="sync-text">${mode === "cloud" ? "Sincronizado" : "Demonstração"}</span>
        </span>
        <button class="top-avatar-btn mobile-only" type="button" data-account aria-label="Sua conta">
          ${renderAvatar(user.name, "sm")}
        </button>
      </div>`;
  }

  const bottom = document.getElementById("bottomNav");
  if (bottom) {
    bottom.innerHTML = NAV.map((item) => {
      if (item.key === "nova-os") {
        return `<a class="bottom-link bottom-add ${item.key === page ? "active" : ""}" href="${item.href}" aria-label="Nova ordem de serviço">${icon("plus", 24)}<span>${item.label}</span></a>`;
      }
      return `<a class="bottom-link ${item.key === page ? "active" : ""}" href="${item.href}">
        ${icon(item.icon, 21)}<span>${item.label === "Configurações" ? "Ajustes" : item.label}</span>
      </a>`;
    }).join("");
  }
}

function bindAccount() {
  document.querySelectorAll("[data-account]").forEach((button) => {
    button.addEventListener("click", () => openAccount());
  });
}

function openAccount() {
  const user = Store.getUser();
  if (!user) return;
  const mode = Store.getMode();
  openModal({
    title: "Sua conta",
    subtitle: "Perfil conectado a este aparelho",
    size: "sm",
    body: `
      <div class="account-card" style="margin-bottom:14px">
        ${renderAvatar(user.name, "lg")}
        <div>
          <strong>${escapeHtml(user.name)}</strong>
          <small>${escapeHtml(user.email)}</small>
          <div style="margin-top:6px"><span class="badge tone-${mode === "cloud" ? "emerald" : "amber"}"><span class="dot"></span>${mode === "cloud" ? "Nuvem" : "Demonstração"}</span></div>
        </div>
      </div>
      <div class="detail-list">
        <div class="detail-item">
          <span class="detail-label">Permissão</span>
          <span class="detail-value">${user.role === "admin" ? "Administrador — acesso completo" : "Mecânico — ordens e checklist"}</span>
        </div>
        <div class="detail-item">
          <span class="detail-label">Armazenamento</span>
          <span class="detail-value">${mode === "cloud" ? "Supabase (sincroniza celular e tablet)" : "Somente neste navegador. Conecte a nuvem em Configurações."}</span>
        </div>
      </div>`,
    footer: `
      <a class="btn btn-ghost" href="config.html">${icon("settings", 17)} Configurações</a>
      <button class="btn btn-danger-ghost" type="button" data-logout>${icon("logout", 17)} Sair</button>`,
    onMount(root) {
      root.querySelector("[data-logout]")?.addEventListener("click", () => logout());
    },
  });
}

export async function logout() {
  const ok = await confirmDialog({
    title: "Sair do Santana OS?",
    message: Store.getMode() === "demo" ? "Você pode entrar novamente na demonstração quando quiser. Os dados de exemplo continuam neste aparelho." : "Você precisará entrar novamente com e-mail e senha.",
    confirmLabel: "Sair",
    tone: "danger",
  });
  if (!ok) return;
  await Store.signOut();
  location.replace("login.html");
}

function bindGlobalActions() {
  document.querySelectorAll("[data-logout]").forEach((button) => {
    if (button.closest(".modal")) return;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      logout();
    });
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (!location.protocol.startsWith("http")) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* PWA indisponível em alguns contextos */
    });
  });
}

function hideSplash() {
  const splash = document.getElementById("splash");
  if (!splash) return;
  splash.classList.add("is-hidden");
  setTimeout(() => splash.remove(), 320);
}

/** Troca os marcadores data-icon pelo SVG correspondente. */
export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (el.dataset.iconDone === "1") return;
    const name = el.dataset.icon;
    const hasContent = el.textContent.trim().length > 0 || el.querySelector("svg");
    if (hasContent) el.insertAdjacentHTML("afterbegin", icon(name, 18));
    else el.innerHTML = icon(name, 18);
    el.dataset.iconDone = "1";
  });
}

function showFatal(error) {
  console.error(error);
  hideSplash();
  const main = document.querySelector(".app-main") || document.body;
  main.innerHTML = `<div class="fatal">
    <h1>Não foi possível abrir o app</h1>
    <p>${escapeHtml(error?.message || "Erro inesperado.")}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="location.reload()">Tentar de novo</button>
      <a class="btn btn-ghost" href="login.html">Ir para o login</a>
    </div>
  </div>`;
}

/** Preenche campos de um formulário a partir de um objeto. */
export function fillForm(form, data) {
  for (const [key, value] of Object.entries(data || {})) {
    const field = form.elements.namedItem(key);
    if (!field) continue;
    if (field instanceof RadioNodeList) continue;
    if (field.type === "checkbox") field.checked = Boolean(value);
    else field.value = value ?? "";
  }
}

/** Lê um formulário como objeto simples. */
export function readForm(form) {
  const data = {};
  for (const field of form.elements) {
    if (!field.name || field.disabled) continue;
    if (field.type === "checkbox") data[field.name] = field.checked;
    else if (field.type === "number") data[field.name] = field.value === "" ? "" : Number(field.value);
    else data[field.name] = field.value;
  }
  return data;
}
