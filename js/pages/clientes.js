import * as Store from "../store.js";
import { bootPage } from "../app.js";
import { isPlateLookupAvailable, lookupAndFill } from "../plate.js";
import {
  confirmDialog,
  debounce,
  escapeHtml,
  formatDate,
  formatMoney,
  getParam,
  icon,
  initials,
  openModal,
  setBusy,
  showFieldError,
  statusMeta,
  toast,
} from "../utils.js";

const state = {
  clients: [],
  search: "",
  loading: true,
  error: "",
  openIds: new Set(),
};

const els = {};
const user = await bootPage();
const isAdmin = user?.role === "admin";
if (user) start();

function start() {
  els.summary = document.getElementById("clientsSummary");
  els.search = document.getElementById("clientSearch");
  els.clear = document.getElementById("clientSearchClear");
  els.container = document.getElementById("clientsContainer");
  els.newButton = document.getElementById("newClientButton");
  els.export = document.getElementById("exportClients");

  els.newButton.addEventListener("click", () => openClientModal());
  els.export.addEventListener("click", async () => {
    try {
      await Store.exportClientsCsv();
      toast("Exportação gerada.", "success");
    } catch (error) {
      toast(error.message || "Não foi possível exportar.", "error");
    }
  });
  els.search.addEventListener(
    "input",
    debounce(() => {
      state.search = els.search.value.trim();
      els.clear.classList.toggle("hidden", !state.search);
      renderClients();
      updateSummary();
    }, 180),
  );
  els.clear.addEventListener("click", () => {
    els.search.value = "";
    state.search = "";
    els.clear.classList.add("hidden");
    renderClients();
    updateSummary();
    els.search.focus();
  });

  loadClients();
  const refresh = debounce(() => loadClients({ silent: true }), 700);
  Store.subscribeRealtime(refresh);
  window.addEventListener("focus", () => loadClients({ silent: true }));
}

async function loadClients({ silent = false } = {}) {
  if (!silent) {
    state.loading = true;
    renderLoading();
  }
  try {
    state.clients = await Store.listClients();
    state.loading = false;
    state.error = "";
    const wanted = getParam("cliente");
    if (wanted && state.clients.some((c) => c.id === wanted)) state.openIds.add(wanted);
    renderClients();
    updateSummary();
  } catch (error) {
    console.error(error);
    state.loading = false;
    state.error = error.message || "Não foi possível carregar os clientes.";
    renderError();
  }
}

function renderLoading() {
  els.container.innerHTML = `<div class="clients-list">${Array.from({ length: 4 })
    .map(
      () => `<div class="client-card" style="padding:15px;display:flex;gap:11px;align-items:center">
        <div class="skeleton" style="width:38px;height:38px;border-radius:50%"></div>
        <div style="flex:1"><div class="skeleton" style="width:55%;height:14px;margin-bottom:7px"></div><div class="skeleton" style="width:35%;height:10px"></div></div>
      </div>`,
    )
    .join("")}</div>`;
}

function renderError() {
  els.container.innerHTML = `<div class="empty-state">
    <span class="empty-icon">${icon("alert-circle", 27)}</span>
    <h3>Não foi possível carregar</h3>
    <p>${escapeHtml(state.error)}</p>
    <button class="btn btn-primary" type="button" id="retryClients">${icon("refresh", 17)} Tentar de novo</button>
  </div>`;
  document.getElementById("retryClients")?.addEventListener("click", () => loadClients());
}

function filtered() {
  if (!state.search) return state.clients;
  const needle = normalize(state.search);
  return state.clients.filter((client) =>
    normalize([client.name, client.phone, client.notes, ...(client.vehicles || []).flatMap((v) => [v.plate, v.make, v.model, v.year])].join(" ")).includes(needle),
  );
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function updateSummary() {
  const total = state.clients.length;
  const vehicles = state.clients.reduce((sum, client) => sum + (client.vehicles || []).length, 0);
  const filteredCount = filtered().length;
  els.summary.textContent =
    state.search && filteredCount !== total
      ? `${filteredCount} de ${total} clientes · ${vehicles} veículos`
      : `${total} ${total === 1 ? "cliente cadastrado" : "clientes cadastrados"} · ${vehicles} ${vehicles === 1 ? "veículo" : "veículos"}`;
}

function renderClients() {
  if (state.loading) return;
  const clients = filtered();
  if (!clients.length) {
    const hasClients = state.clients.length > 0;
    els.container.innerHTML = `<div class="empty-state">
      <span class="empty-icon">${icon(hasClients ? "search" : "users", 27)}</span>
      <h3>${hasClients ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}</h3>
      <p>${hasClients ? "Tente buscar por outro nome, telefone ou placa." : "Cadastre o primeiro cliente para abrir uma ordem de serviço."}</p>
      ${
        hasClients
          ? `<button class="btn btn-ghost" type="button" id="clearClientSearch">${icon("refresh", 17)} Limpar busca</button>`
          : `<button class="btn btn-primary" type="button" id="emptyNewClient">${icon("user-plus", 17)} Cadastrar cliente</button>`
      }
    </div>`;
    document.getElementById("clearClientSearch")?.addEventListener("click", () => {
      els.search.value = "";
      state.search = "";
      els.clear.classList.add("hidden");
      renderClients();
      updateSummary();
    });
    document.getElementById("emptyNewClient")?.addEventListener("click", () => openClientModal());
    return;
  }

  els.container.innerHTML = `<div class="clients-list">${clients.map(clientCard).join("")}</div>`;
  els.container.querySelectorAll("[data-client-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.clientToggle;
      if (state.openIds.has(id)) state.openIds.delete(id);
      else state.openIds.add(id);
      button.closest(".client-card")?.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(state.openIds.has(id)));
    });
  });
  els.container.querySelectorAll("[data-edit-client]").forEach((button) => {
    button.addEventListener("click", () => {
      const client = state.clients.find((c) => c.id === button.dataset.editClient);
      if (client) openClientModal(client);
    });
  });
  els.container.querySelectorAll("[data-add-vehicle]").forEach((button) => {
    button.addEventListener("click", () => {
      const client = state.clients.find((c) => c.id === button.dataset.addVehicle);
      if (client) openVehicleModal(client);
    });
  });
  els.container.querySelectorAll("[data-delete-client]").forEach((button) => {
    button.addEventListener("click", () => {
      const client = state.clients.find((c) => c.id === button.dataset.deleteClient);
      if (client) removeClient(client);
    });
  });
  els.container.querySelectorAll("[data-delete-vehicle]").forEach((button) => {
    button.addEventListener("click", () => {
      const client = state.clients.find((c) => (c.vehicles || []).some((v) => v.id === button.dataset.deleteVehicle));
      const vehicle = client?.vehicles?.find((v) => v.id === button.dataset.deleteVehicle);
      if (client && vehicle) removeVehicle(client, vehicle);
    });
  });
}

function clientCard(client) {
  const open = state.openIds.has(client.id);
  const orders = client.orders || [];
  const vehicles = client.vehicles || [];
  const firstVehicle = vehicles[0];
  const newOsHref = `nova-os.html?cliente=${encodeURIComponent(client.id)}${firstVehicle ? `&veiculo=${encodeURIComponent(firstVehicle.id)}` : ""}`;
  return `<article class="client-card ${open ? "is-open" : ""}" data-client-card="${client.id}">
    <button class="client-header" type="button" data-client-toggle="${client.id}" aria-expanded="${open}">
      <span class="avatar">${escapeHtml(initials(client.name))}</span>
      <span class="client-main">
        <strong>${escapeHtml(client.name)}</strong>
        <small>${icon("phone", 12)} ${escapeHtml(client.phone || "sem telefone")} <span class="sep">·</span> ${vehicles.length} ${vehicles.length === 1 ? "veículo" : "veículos"} ${orders.length ? `· ${orders.length} ${orders.length === 1 ? "OS" : "OSs"}` : ""}</small>
      </span>
      <span class="client-caret">${icon("chevron-down", 18)}</span>
    </button>
    <div class="client-body">
      <div class="client-vehicles">
        ${
          vehicles.length
            ? vehicles
                .map(
                  (vehicle) => `<span class="vehicle-chip">${icon("car", 12)}<span class="plate">${escapeHtml(vehicle.plate || "sem placa")}</span> ${escapeHtml([vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(" "))}${
                    isAdmin
                      ? `<button class="icon-btn danger vehicle-remove" type="button" data-delete-vehicle="${vehicle.id}" aria-label="Excluir veículo ${escapeHtml(vehicle.plate || vehicle.model || "sem placa")}">${icon("x", 11)}</button>`
                      : ""
                  }</span>`,
                )
                .join("")
            : `<span class="client-empty">Nenhum veículo cadastrado.</span>`
        }
      </div>
      ${
        orders.length
          ? `<div class="client-history">
              <div class="client-history-title">Últimas ordens</div>
              ${orders
                .slice(0, 5)
                .map((order) => {
                  const meta = statusMeta(order.status);
                  return `<a class="history-row" href="os.html?id=${encodeURIComponent(order.id)}">
                    <span class="history-num">${escapeHtml(order.number)}</span>
                    <span class="badge tone-${meta.tone}" style="font-size:9px;padding:2px 6px">${escapeHtml(meta.label)}</span>
                    <span style="color:var(--muted)">${escapeHtml(String(order.complaint || "").slice(0, 34))}${String(order.complaint || "").length > 34 ? "…" : ""}</span>
                    <span class="history-date">${escapeHtml(formatDate(order.created_at))}</span>
                  </a>`;
                })
                .join("")}
            </div>`
          : `<div class="client-empty">Nenhuma ordem de serviço para este cliente.</div>`
      }
      <div class="client-actions">
        <a class="btn btn-primary btn-sm" href="${newOsHref}">${icon("plus", 15)} Nova OS</a>
        <button class="btn btn-ghost btn-sm" type="button" data-add-vehicle="${client.id}">${icon("car", 15)} Adicionar veículo</button>
        <button class="btn btn-ghost btn-sm" type="button" data-edit-client="${client.id}">${icon("pencil", 15)} Editar cliente</button>
        ${
          isAdmin
            ? `<button class="btn btn-danger-ghost btn-sm" type="button" data-delete-client="${client.id}">${icon("trash", 15)} Excluir cliente</button>`
            : ""
        }
      </div>
    </div>
  </article>`;
}

async function removeClient(client) {
  const ok = await confirmDialog({
    title: "Excluir cliente?",
    message: `“${client.name}” e os veículos vinculados serão removidos. Se o cliente tiver ordem de serviço, a exclusão será bloqueada para não perder o histórico.`,
    confirmLabel: "Excluir cliente",
  });
  if (!ok) return;
  try {
    await Store.deleteClient(client.id);
    state.openIds.delete(client.id);
    toast("Cliente excluído.", "success");
    await loadClients({ silent: true });
  } catch (error) {
    toast(error.message || "Não foi possível excluir o cliente.", "error", 6000);
  }
}

async function removeVehicle(client, vehicle) {
  const label = [vehicle.plate, vehicle.make, vehicle.model].filter(Boolean).join(" · ") || "este veículo";
  const ok = await confirmDialog({
    title: "Excluir veículo?",
    message: `“${label}” será removido de ${client.name}. Se houver ordem de serviço vinculada, a exclusão será bloqueada para não perder o histórico.`,
    confirmLabel: "Excluir veículo",
  });
  if (!ok) return;
  try {
    await Store.deleteVehicle(vehicle.id);
    state.openIds.add(client.id);
    toast("Veículo excluído.", "success");
    await loadClients({ silent: true });
  } catch (error) {
    toast(error.message || "Não foi possível excluir o veículo.", "error", 6000);
  }
}

function openClientModal(client = null) {
  const editing = Boolean(client);
  openModal({
    title: editing ? "Editar cliente" : "Novo cliente",
    subtitle: editing ? "Atualize os dados de contato." : "Cadastre o cliente para abrir ordens de serviço.",
    size: "md",
    body: `<form id="clientForm" class="form-grid" novalidate>
      <div class="field full">
        <label for="clientName">Nome completo <span class="req">*</span></label>
        <input class="input" id="clientName" type="text" placeholder="Ex.: Carlos Eduardo Oliveira" value="${escapeHtml(client?.name || "")}" autofocus />
      </div>
      <div class="field full">
        <label for="clientPhone">Telefone / WhatsApp</label>
        <input class="input" id="clientPhone" type="tel" placeholder="(11) 99999-9999" value="${escapeHtml(client?.phone || "")}" inputmode="tel" />
      </div>
      <div class="field full">
        <label for="clientNotes">Observações</label>
        <textarea class="textarea" id="clientNotes" rows="2" placeholder="Preferências de contato, informações úteis…">${escapeHtml(client?.notes || "")}</textarea>
      </div>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>${icon("check", 17)} ${editing ? "Salvar" : "Cadastrar cliente"}</button>`,
    onMount(root, close) {
      const save = root.querySelector("[data-save]");
      const form = root.querySelector("#clientForm");
      root.querySelector("[data-cancel]").addEventListener("click", close);
      save.addEventListener("click", async () => {
        const name = form.querySelector("#clientName").value.trim();
        if (!name) {
          showFieldError(form.querySelector("#clientName"), "Informe o nome do cliente.");
          return;
        }
        setBusy(save, true, "Salvando…");
        try {
          const saved = await Store.saveClient({
            id: client?.id,
            name,
            phone: form.querySelector("#clientPhone").value.trim(),
            notes: form.querySelector("#clientNotes").value.trim(),
          });
          state.openIds.add(saved.id);
          close();
          toast(editing ? "Cliente atualizado." : "Cliente cadastrado.", "success");
          await loadClients({ silent: true });
        } catch (error) {
          toast(error.message || "Não foi possível salvar o cliente.", "error");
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

function openVehicleModal(client) {
  openModal({
    title: "Adicionar veículo",
    subtitle: client.name,
    size: "md",
    body: `<form id="vehicleForm" class="form-grid form-grid-3" novalidate>
      <div class="field">
        <label for="vehiclePlate">Placa</label>
        <input class="input" id="vehiclePlate" type="text" placeholder="ABC-1D23" maxlength="8" style="text-transform:uppercase" autofocus />
        <button class="btn btn-soft btn-sm plate-lookup-btn" type="button" id="lookupPlateBtn">${icon("search", 15)} Buscar dados</button>
        <small class="field-hint" id="plateHint"></small>
      </div>
      <div class="field">
        <label for="vehicleMake">Marca</label>
        <input class="input" id="vehicleMake" type="text" placeholder="Volkswagen" />
      </div>
      <div class="field">
        <label for="vehicleModel">Modelo <span class="req">*</span></label>
        <input class="input" id="vehicleModel" type="text" placeholder="Gol 1.6" />
      </div>
      <div class="field">
        <label for="vehicleYear">Ano</label>
        <input class="input" id="vehicleYear" type="number" min="1950" max="2100" placeholder="2018" inputmode="numeric" />
      </div>
      <div class="field">
        <label for="vehicleColor">Cor</label>
        <input class="input" id="vehicleColor" type="text" placeholder="Prata" />
      </div>
      <div class="field full">
        <label for="vehicleNotes">Observações</label>
        <input class="input" id="vehicleNotes" type="text" placeholder="Detalhes do veículo, chave reserva…" />
      </div>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>${icon("check", 17)} Adicionar veículo</button>`,
    onMount(root, close) {
      const save = root.querySelector("[data-save]");
      const form = root.querySelector("#vehicleForm");
      const plateInput = form.querySelector("#vehiclePlate");
      const plateHint = form.querySelector("#plateHint");
      const lookupBtn = form.querySelector("#lookupPlateBtn");
      root.querySelector("[data-cancel]").addEventListener("click", close);

      plateInput.addEventListener("input", () => {
        plateInput.value = plateInput.value.toUpperCase();
        plateHint.textContent = "";
        plateHint.classList.remove("is-warning");
      });

      if (isPlateLookupAvailable()) {
        lookupBtn.addEventListener("click", async () => {
          try {
            const info = await lookupAndFill({
              plateInput,
              makeInput: form.querySelector("#vehicleMake"),
              modelInput: form.querySelector("#vehicleModel"),
              yearInput: form.querySelector("#vehicleYear"),
              colorInput: form.querySelector("#vehicleColor"),
              button: lookupBtn,
              hint: plateHint,
            });
            toast(`Dados de ${info.placa} preenchidos.`, "success", 2600);
          } catch (error) {
            toast(error.message || "Não foi possível consultar a placa.", "error", 6000);
          }
        });
      } else {
        lookupBtn.classList.add("hidden");
      }

      save.addEventListener("click", async () => {
        const plate = form.querySelector("#vehiclePlate").value.trim();
        const model = form.querySelector("#vehicleModel").value.trim();
        if (!plate && !model) {
          showFieldError(form.querySelector("#vehicleModel"), "Informe pelo menos a placa ou o modelo.");
          return;
        }
        setBusy(save, true, "Salvando…");
        try {
          await Store.saveVehicle({
            client_id: client.id,
            plate,
            make: form.querySelector("#vehicleMake").value.trim(),
            model,
            year: form.querySelector("#vehicleYear").value || null,
            color: form.querySelector("#vehicleColor").value.trim(),
            notes: form.querySelector("#vehicleNotes").value.trim(),
          });
          state.openIds.add(client.id);
          close();
          toast("Veículo adicionado.", "success");
          await loadClients({ silent: true });
        } catch (error) {
          toast(error.message || "Não foi possível adicionar o veículo.", "error");
          setBusy(save, false);
        }
      });
    },
  });
}
