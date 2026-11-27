import * as Store from "../store.js";
import { bootPage, logout } from "../app.js";
import { clearCloudConfig, isCloudConfigured, readCloudConfig, saveCloudConfig } from "../config.js";
import {
  confirmDialog,
  escapeHtml,
  formatMoney,
  icon,
  openModal,
  renderAvatar,
  setBusy,
  showFieldError,
  toast,
} from "../utils.js";

const state = {
  settings: {},
  catalog: [],
  tab: "oficina",
};

const els = {};
const user = await bootPage();
const isAdmin = user?.role === "admin";
if (user) start();

function start() {
  cacheElements();
  applyAdminMode();
  bindTabs();
  bindWorkshop();
  bindCatalog();
  bindAccount();
  bindData();
  bindCloud();
  hydrateTab();
  loadSettings();
  loadCatalog();
}

function applyAdminMode() {
  if (isAdmin) return;

  els.workshopForm.querySelectorAll("input, textarea, select").forEach((field) => {
    field.disabled = true;
  });
  document.getElementById("saveWorkshop")?.classList.add("hidden");
  document.getElementById("reloadWorkshop")?.classList.add("hidden");
  const workshopNote = document.createElement("div");
  workshopNote.className = "banner";
  workshopNote.style.marginBottom = "14px";
  workshopNote.innerHTML = `${icon("info", 17)}<span><strong>Somente administradores</strong> podem alterar os dados da oficina.</span>`;
  els.workshopForm.parentElement.insertBefore(workshopNote, els.workshopForm);

  document.getElementById("addCatalogButton")?.classList.add("hidden");
  const catalogNote = document.createElement("div");
  catalogNote.className = "banner";
  catalogNote.style.marginBottom = "14px";
  catalogNote.innerHTML = `${icon("info", 17)}<span><strong>Somente administradores</strong> podem alterar o catálogo.</span>`;
  els.catalogList.parentElement.insertBefore(catalogNote, els.catalogList);
}

function cacheElements() {
  els.nav = document.getElementById("settingsNav");
  els.sections = [...document.querySelectorAll("[data-section]")];
  els.workshopForm = document.getElementById("workshopForm");
  els.catalogList = document.getElementById("catalogList");
  els.accountCard = document.getElementById("accountCard");
  els.accountName = document.getElementById("accountName");
  els.passwordCard = document.getElementById("passwordCard");
  els.passwordForm = document.getElementById("passwordForm");
  els.demoPasswordNote = document.getElementById("demoPasswordNote");
  els.cloudStatus = document.getElementById("cloudStatus");
  els.cloudForm = document.getElementById("cloudForm");
}

function bindTabs() {
  els.nav.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      state.tab = button.dataset.tab;
      applyTab();
      history.replaceState(null, "", `#${state.tab}`);
    });
  });
}

function hydrateTab() {
  const hash = location.hash.replace("#", "");
  const valid = ["oficina", "catalogo", "conta", "dados", "nuvem"];
  state.tab = valid.includes(hash) ? hash : "oficina";
  applyTab();
}

function applyTab() {
  els.nav.querySelectorAll("[data-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === state.tab);
  });
  els.sections.forEach((section) => {
    section.classList.toggle("active", section.dataset.section === state.tab);
  });
}

async function loadSettings() {
  try {
    state.settings = await Store.getSettings();
    fillForm(state.settings);
  } catch (error) {
    toast(error.message || "Não foi possível carregar os dados da oficina.", "error");
  }
}

function fillForm(settings) {
  for (const [key, value] of Object.entries(settings)) {
    const input = els.workshopForm.elements.namedItem(key);
    if (input) input.value = value ?? "";
  }
}

function bindWorkshop() {
  if (!isAdmin) return;
  document.getElementById("saveWorkshop").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    setBusy(button, true, "Salvando…");
    try {
      state.settings = await Store.saveSettings(readForm(els.workshopForm));
      fillForm(state.settings);
      toast("Dados da oficina salvos.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível salvar.", "error");
    } finally {
      setBusy(button, false);
    }
  });
  document.getElementById("reloadWorkshop").addEventListener("click", () => {
    fillForm(state.settings);
    toast("Alterações descartadas.", "info", 2200);
  });
}

function readForm(form) {
  const data = {};
  for (const field of form.elements) {
    if (!field.name) continue;
    data[field.name] = field.value;
  }
  return data;
}

async function loadCatalog() {
  try {
    state.catalog = await Store.listCatalog();
    renderCatalog();
  } catch (error) {
    els.catalogList.innerHTML = `<p class="text-sm text-red">${escapeHtml(error.message || "Não foi possível carregar o catálogo.")}</p>`;
  }
}

function renderCatalog() {
  if (!state.catalog.length) {
    els.catalogList.innerHTML = `<p class="text-sm muted">Nenhum serviço no catálogo. Cadastre o primeiro para agilizar as OS.</p>`;
    return;
  }
  els.catalogList.innerHTML = state.catalog
    .map(
      (item) => `<div class="catalog-row">
        <span class="stat-icon" style="width:32px;height:32px;border-radius:8px">${icon(item.active === false ? "x" : "wrench", 15)}</span>
        <span class="catalog-main">
          <strong>${escapeHtml(item.name)}${item.active === false ? ' <span class="badge tone-slate" style="font-size:8.5px;padding:1px 5px">inativo</span>' : ""}</strong>
          <small>${item.estimated_minutes ? `${item.estimated_minutes} min estimados` : "Tempo não informado"}</small>
        </span>
        <span class="catalog-price">${formatMoney(item.default_price)}</span>
        ${
          isAdmin
            ? `<button class="icon-btn" type="button" data-edit-catalog="${item.id}" aria-label="Editar ${escapeHtml(item.name)}">${icon("pencil", 15)}</button>
        <button class="icon-btn danger" type="button" data-delete-catalog="${item.id}" aria-label="Excluir ${escapeHtml(item.name)}">${icon("trash", 15)}</button>`
            : ""
        }
      </div>`,
    )
    .join("");

  els.catalogList.querySelectorAll("[data-edit-catalog]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.catalog.find((c) => c.id === button.dataset.editCatalog);
      if (item) openCatalogModal(item);
    });
  });
  els.catalogList.querySelectorAll("[data-delete-catalog]").forEach((button) => {
    button.addEventListener("click", async () => {
      const item = state.catalog.find((c) => c.id === button.dataset.deleteCatalog);
      if (!item) return;
      const ok = await confirmDialog({
        title: "Excluir serviço?",
        message: `“${item.name}” sairá do catálogo. As OS já criadas não serão alteradas.`,
        confirmLabel: "Excluir",
      });
      if (!ok) return;
      try {
        await Store.deleteCatalogItem(item.id);
        toast("Serviço removido do catálogo.", "success");
        await loadCatalog();
      } catch (error) {
        toast(error.message || "Não foi possível excluir.", "error");
      }
    });
  });
}

function bindCatalog() {
  if (!isAdmin) return;
  document.getElementById("addCatalogButton").addEventListener("click", () => openCatalogModal());
}

function openCatalogModal(item = null) {
  const editing = Boolean(item);
  openModal({
    title: editing ? "Editar serviço" : "Novo serviço do catálogo",
    subtitle: "Usado para adicionar itens rapidamente em uma OS.",
    size: "md",
    body: `<form id="catalogForm" class="form-grid" novalidate>
      <div class="field full">
        <label for="catalogName">Nome do serviço <span class="req">*</span></label>
        <input class="input" id="catalogName" type="text" placeholder="Ex.: Revisão de freios" value="${escapeHtml(item?.name || "")}" autofocus />
      </div>
      <div class="field">
        <label for="catalogPrice">Valor sugerido</label>
        <div class="input-suffix"><input class="input" id="catalogPrice" type="number" min="0" step="0.01" value="${Number(item?.default_price || 0)}" inputmode="decimal" /><span>R$</span></div>
      </div>
      <div class="field">
        <label for="catalogMinutes">Tempo estimado</label>
        <div class="input-suffix"><input class="input" id="catalogMinutes" type="number" min="0" step="5" value="${Number(item?.estimated_minutes || 0)}" inputmode="numeric" /><span>min</span></div>
      </div>
      <div class="field full">
        <label class="checkbox-row"><input type="checkbox" id="catalogActive" ${item?.active === false ? "" : "checked"} /> Serviço ativo no catálogo</label>
      </div>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>${icon("check", 17)} ${editing ? "Salvar" : "Cadastrar"}</button>`,
    onMount(root, close) {
      const save = root.querySelector("[data-save]");
      const form = root.querySelector("#catalogForm");
      root.querySelector("[data-cancel]").addEventListener("click", close);
      save.addEventListener("click", async () => {
        const name = form.querySelector("#catalogName").value.trim();
        if (!name) {
          showFieldError(form.querySelector("#catalogName"), "Informe o nome do serviço.");
          return;
        }
        setBusy(save, true, "Salvando…");
        try {
          await Store.saveCatalogItem({
            id: item?.id,
            name,
            default_price: Number(form.querySelector("#catalogPrice").value || 0),
            estimated_minutes: Number(form.querySelector("#catalogMinutes").value || 0),
            active: form.querySelector("#catalogActive").checked,
          });
          close();
          toast(editing ? "Serviço atualizado." : "Serviço cadastrado.", "success");
          await loadCatalog();
        } catch (error) {
          toast(error.message || "Não foi possível salvar o serviço.", "error");
          setBusy(save, false);
        }
      });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        save.click();
      });
    },
  });
}

function bindAccount() {
  renderAccount();
  document.getElementById("saveAccount").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (!els.accountName.value.trim()) {
      showFieldError(els.accountName, "Informe seu nome.");
      return;
    }
    setBusy(button, true, "Salvando…");
    try {
      await Store.updateProfileName(els.accountName.value.trim());
      renderAccount();
      const userButtonName = document.querySelector(".user-button strong");
      if (userButtonName) userButtonName.textContent = Store.getUser().name;
      toast("Nome atualizado.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível atualizar o nome.", "error");
    } finally {
      setBusy(button, false);
    }
  });

  const passwordButton = document.getElementById("savePassword");
  if (Store.isDemo()) {
    els.demoPasswordNote.classList.remove("hidden");
    els.passwordForm.querySelectorAll("input").forEach((input) => (input.disabled = true));
    passwordButton.disabled = true;
  } else {
    els.demoPasswordNote.classList.add("hidden");
  }
  passwordButton.addEventListener("click", async () => {
    const password = document.getElementById("newPassword").value;
    const confirm = document.getElementById("confirmPassword").value;
    if (password.length < 6) {
      showFieldError(document.getElementById("newPassword"), "Use pelo menos 6 caracteres.");
      return;
    }
    if (password !== confirm) {
      showFieldError(document.getElementById("confirmPassword"), "As senhas não conferem.");
      return;
    }
    setBusy(passwordButton, true, "Alterando…");
    try {
      await Store.changePassword(password);
      els.passwordForm.reset();
      toast("Senha alterada.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível alterar a senha.", "error");
    } finally {
      setBusy(passwordButton, false);
    }
  });

  document.getElementById("logoutButton").addEventListener("click", logout);
}

function renderAccount() {
  const current = Store.getUser();
  if (!current) return;
  els.accountName.value = current.name;
  els.accountCard.innerHTML = `
    ${renderAvatar(current.name, "lg")}
    <div>
      <strong>${escapeHtml(current.name)}</strong>
      <small>${escapeHtml(current.email)}</small>
      <div style="margin-top:6px"><span class="badge tone-${Store.isDemo() ? "amber" : "emerald"}"><span class="dot"></span>${Store.isDemo() ? "Demonstração" : "Nuvem sincronizada"}</span></div>
    </div>
    <span class="badge tone-blue">${current.role === "admin" ? "Administrador" : "Mecânico"}</span>`;
}

function bindData() {
  document.getElementById("exportClientes").addEventListener("click", async () => {
    try {
      await Store.exportClientsCsv();
      toast("Clientes exportados.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível exportar.", "error");
    }
  });
  document.getElementById("exportOrdens").addEventListener("click", async () => {
    try {
      await Store.exportOrdersCsv();
      toast("Ordens exportadas.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível exportar.", "error");
    }
  });

  const demoCard = document.getElementById("demoDataCard");
  demoCard.classList.toggle("hidden", !Store.isDemo());
  document.getElementById("resetDemo").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Restaurar dados de exemplo?",
      message: "As ordens, clientes e veículos atuais deste navegador serão substituídos pelos exemplos originais. O catálogo e os dados da oficina serão mantidos.",
      confirmLabel: "Restaurar exemplos",
      tone: "primary",
    });
    if (!ok) return;
    try {
      await Store.resetDemoData();
      toast("Dados de exemplo restaurados.", "success");
      setTimeout(() => location.reload(), 600);
    } catch (error) {
      toast(error.message || "Não foi possível restaurar.", "error");
    }
  });
  document.getElementById("wipeDemo").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Limpar todas as movimentações?",
      message: "Clientes, veículos e ordens de serviço deste aparelho serão apagados. Essa ação não pode ser desfeita.",
      confirmLabel: "Limpar tudo",
    });
    if (!ok) return;
    try {
      await Store.wipeDemoData();
      toast("Movimentações removidas.", "success");
      setTimeout(() => location.reload(), 600);
    } catch (error) {
      toast(error.message || "Não foi possível limpar.", "error");
    }
  });
}

function bindCloud() {
  const config = readCloudConfig();
  const cloud = isCloudConfigured();
  const error = Store.getCloudError();
  document.getElementById("cloudUrl").value = config.url || "";
  document.getElementById("cloudKey").value = config.anonKey || "";
  document.getElementById("disconnectCloud").classList.toggle("hidden", !cloud);

  els.cloudStatus.className = `cloud-status ${cloud ? "cloud" : ""}`;
  els.cloudStatus.innerHTML = `<span class="cloud-icon">${icon(cloud ? "cloud" : "database", 20)}</span>
    <div>
      <strong>${cloud ? "Conectado ao Supabase" : "Modo demonstração"}</strong>
      <p>${
        cloud
          ? `Projeto: ${escapeHtml(config.url)}${error ? ` — atenção: ${escapeHtml(error)}` : ""}`
          : "Os dados ficam salvos apenas neste navegador e não sincronizam entre aparelhos."
      }</p>
    </div>`;

  document.getElementById("saveCloud").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const url = document.getElementById("cloudUrl").value.trim().replace(/\/+$/, "");
    const key = document.getElementById("cloudKey").value.trim();
    if (!/^https:\/\/.+\.supabase\.co$/i.test(url)) {
      showFieldError(document.getElementById("cloudUrl"), "Use a URL do projeto, no formato https://xxxx.supabase.co.");
      return;
    }
    if (key.length < 40) {
      showFieldError(document.getElementById("cloudKey"), "Cole a chave anon/public completa.");
      return;
    }
    const ok = await confirmDialog({
      title: cloud ? "Atualizar conexão?" : "Conectar ao Supabase?",
      message: "O app vai recarregar e pedir o login da nuvem. Os dados de demonstração permanecem salvos separadamente neste navegador.",
      confirmLabel: "Salvar e recarregar",
      tone: "primary",
    });
    if (!ok) return;
    setBusy(button, true, "Salvando…");
    saveCloudConfig(url, key);
    location.replace("login.html");
  });

  document.getElementById("disconnectCloud").addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Desconectar da nuvem?",
      message: "O app voltará para o modo demonstração neste navegador. Nenhum dado do Supabase será apagado.",
      confirmLabel: "Desconectar",
    });
    if (!ok) return;
    try {
      const client = Store.getSupabaseClient();
      if (client) await client.auth.signOut();
    } catch {
      /* segue com a desconexão local */
    }
    clearCloudConfig();
    location.replace("login.html");
  });
}
