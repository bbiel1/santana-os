import * as Store from "../store.js";
import { bootPage } from "../app.js";
import { isPlateLookupAvailable, lookupAndFill } from "../plate.js";
import {
  escapeHtml,
  formatMoney,
  getParam,
  icon,
  initials,
  setBusy,
  showFieldError,
  toast,
  uid,
} from "../utils.js";

const state = {
  clients: [],
  catalog: [],
  clientMode: "existing",
  selectedClient: null,
  selectedVehicle: null,
  needNewVehicle: false,
  items: [],
  saving: false,
};

const els = {};

const user = await bootPage();
if (user) start();

function start() {
  cacheElements();
  bindStaticEvents();
  loadData();
}

function cacheElements() {
  els.form = document.getElementById("osForm");
  els.clientMode = document.getElementById("clientMode");
  els.existingClientBox = document.getElementById("existingClientBox");
  els.newClientBox = document.getElementById("newClientBox");
  els.clientSearch = document.getElementById("clientSearch");
  els.clientList = document.getElementById("clientList");
  els.clientCombo = document.getElementById("clientCombo");
  els.selectedClient = document.getElementById("selectedClient");
  els.newClientName = document.getElementById("newClientName");
  els.newClientPhone = document.getElementById("newClientPhone");
  els.existingVehicleBox = document.getElementById("existingVehicleBox");
  els.vehicleSelect = document.getElementById("vehicleSelect");
  els.newVehicleBox = document.getElementById("newVehicleBox");
  els.cancelNewVehicle = document.getElementById("cancelNewVehicle");
  els.vehiclePlate = document.getElementById("vehiclePlate");
  els.vehicleMake = document.getElementById("vehicleMake");
  els.vehicleModel = document.getElementById("vehicleModel");
  els.vehicleYear = document.getElementById("vehicleYear");
  els.vehicleColor = document.getElementById("vehicleColor");
  els.lookupPlateBtn = document.getElementById("lookupPlateBtn");
  els.plateHint = document.getElementById("plateHint");
  els.complaint = document.getElementById("complaint");
  els.diagnosis = document.getElementById("diagnosis");
  els.km = document.getElementById("km");
  els.fuelLevel = document.getElementById("fuelLevel");
  els.discount = document.getElementById("discount");
  els.notes = document.getElementById("notes");
  els.quickCatalog = document.getElementById("quickCatalog");
  els.itemsEditor = document.getElementById("itemsEditor");
  els.addItemBtn = document.getElementById("addItemBtn");
  els.summaryText = document.getElementById("summaryText");
  els.summarySubtotal = document.getElementById("summarySubtotal");
  els.summaryDiscount = document.getElementById("summaryDiscount");
  els.summaryTotal = document.getElementById("summaryTotal");
  els.createBtn = document.getElementById("createOrderBtn");
}

function bindStaticEvents() {
  els.clientMode.querySelectorAll("[data-client-mode]").forEach((button) => {
    button.addEventListener("click", () => setClientMode(button.dataset.clientMode));
  });

  els.clientSearch.addEventListener("input", () => renderClientList(true));
  els.clientSearch.addEventListener("focus", () => renderClientList(true));
  els.clientSearch.addEventListener("keydown", (event) => {
    if (event.key === "Escape") els.clientList.classList.add("hidden");
  });
  document.addEventListener("click", (event) => {
    if (!els.clientCombo.contains(event.target)) els.clientList.classList.add("hidden");
  });

  els.vehicleSelect.addEventListener("change", () => {
    if (els.vehicleSelect.value === "__new") {
      state.needNewVehicle = true;
      state.selectedVehicle = null;
      showNewVehicleFields(true);
    } else {
      state.needNewVehicle = false;
      state.selectedVehicle = (state.selectedClient?.vehicles || []).find((v) => v.id === els.vehicleSelect.value) || null;
      showNewVehicleFields(false);
    }
    updateSummary();
  });

  els.cancelNewVehicle.addEventListener("click", () => {
    if (!(state.selectedClient?.vehicles || []).length) return;
    state.needNewVehicle = false;
    renderVehicles();
    updateSummary();
  });

  els.vehiclePlate.addEventListener("input", () => {
    els.vehiclePlate.value = els.vehiclePlate.value.toUpperCase();
    if (els.plateHint) {
      els.plateHint.textContent = "";
      els.plateHint.classList.remove("is-warning");
    }
    updateSummary();
  });

  if (els.lookupPlateBtn && isPlateLookupAvailable()) {
    els.lookupPlateBtn.addEventListener("click", handlePlateLookup);
  } else {
    els.lookupPlateBtn?.classList.add("hidden");
  }

  [els.vehicleMake, els.vehicleModel, els.vehicleYear, els.vehicleColor, els.newClientName, els.newClientPhone, els.complaint].forEach((input) => {
    input.addEventListener("input", updateSummary);
  });
  els.discount.addEventListener("input", updateSummary);

  els.addItemBtn.addEventListener("click", () => {
    state.items.push(blankItem());
    renderItems();
    updateSummary();
    const rows = els.itemsEditor.querySelectorAll(".item-row");
    rows[rows.length - 1]?.querySelector(".item-description")?.focus();
  });

  els.itemsEditor.addEventListener("input", (event) => {
    const field = event.target.dataset.field;
    if (!field) return;
    updateItemFromInput(event.target);
  });
  els.itemsEditor.addEventListener("change", (event) => {
    if (event.target.dataset.field) updateItemFromInput(event.target);
  });
  els.itemsEditor.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-item]");
    if (!button) return;
    const key = button.dataset.removeItem;
    state.items = state.items.filter((item) => item.key !== key);
    renderItems();
    updateSummary();
  });

  els.form.addEventListener("submit", submitOrder);
}

async function loadData() {
  renderItems();
  try {
    const [clients, catalog] = await Promise.all([Store.listClients(), Store.listCatalog()]);
    state.clients = clients;
    state.catalog = catalog.filter((item) => item.active !== false);
    renderCatalog();
    if (!clients.length) setClientMode("new");
    else {
      const wanted = getParam("cliente");
      if (wanted) {
        const client = clients.find((c) => c.id === wanted);
        if (client) selectClient(client, getParam("veiculo"));
      }
    }
    updateSummary();
  } catch (error) {
    console.error(error);
    els.quickCatalog.innerHTML = `<p class="text-sm text-red">${escapeHtml(error.message || "Não foi possível carregar o catálogo.")}</p>`;
  }
}

function blankItem(overrides = {}) {
  return { key: uid(), kind: "servico", description: "", qty: 1, unit_price: 0, ...overrides };
}

function setClientMode(mode) {
  state.clientMode = mode;
  els.clientMode.querySelectorAll("[data-client-mode]").forEach((button) => {
    const active = button.dataset.clientMode === mode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  if (mode === "new") {
    state.selectedClient = null;
    state.selectedVehicle = null;
    state.needNewVehicle = true;
    els.existingClientBox.classList.add("hidden");
    els.newClientBox.classList.remove("hidden");
    els.selectedClient.innerHTML = "";
    els.clientList.classList.add("hidden");
    els.existingVehicleBox.classList.add("hidden");
    showNewVehicleFields(true);
    els.cancelNewVehicle.classList.add("hidden");
  } else {
    els.newClientBox.classList.add("hidden");
    els.existingClientBox.classList.remove("hidden");
    if (state.selectedClient) {
      renderSelectedClient();
      renderVehicles();
    } else {
      els.selectedClient.classList.add("hidden");
      els.clientSearch.parentElement.classList.remove("hidden");
      renderClientList(false);
    }
  }
  updateSummary();
}

function renderClientList(show = false) {
  const query = els.clientSearch.value.trim();
  const needle = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const filtered = state.clients.filter((client) => {
    if (!needle) return true;
    return [client.name, client.phone, ...(client.vehicles || []).flatMap((v) => [v.plate, v.make, v.model])]
      .join(" ")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes(needle);
  });

  if (!filtered.length) {
    els.clientList.innerHTML = `<div class="combo-empty">Nenhum cliente encontrado. ${state.clients.length ? "Use “Novo cliente” para cadastrar." : ""}</div>`;
  } else {
    els.clientList.innerHTML = filtered
      .slice(0, 8)
      .map(
        (client) => `<button class="combo-option" type="button" data-client="${client.id}" role="option">
          <span class="avatar avatar-sm">${escapeHtml(initials(client.name))}</span>
          <span style="min-width:0"><strong>${escapeHtml(client.name)}</strong><br><small>${escapeHtml(client.phone || "sem telefone")} · ${(client.vehicles || []).length} ${(client.vehicles || []).length === 1 ? "veículo" : "veículos"}</small></span>
        </button>`,
      )
      .join("");
    els.clientList.querySelectorAll("[data-client]").forEach((button) => {
      button.addEventListener("click", () => {
        const client = state.clients.find((c) => c.id === button.dataset.client);
        if (client) selectClient(client);
      });
    });
  }
  if (show) els.clientList.classList.remove("hidden");
}

function selectClient(client, wantedVehicleId = null) {
  state.selectedClient = client;
  state.needNewVehicle = false;
  state.selectedVehicle = null;
  els.clientSearch.value = "";
  els.clientList.classList.add("hidden");
  renderSelectedClient();
  renderVehicles(wantedVehicleId);
  updateSummary();
}

function renderSelectedClient() {
  const client = state.selectedClient;
  if (!client) return;
  els.clientSearch.parentElement.classList.add("hidden");
  els.selectedClient.classList.remove("hidden");
  els.selectedClient.innerHTML = `<div class="selected-client-card">
    ${`<span class="avatar">${escapeHtml(initials(client.name))}</span>`}
    <div class="selected-client-main">
      <strong>${escapeHtml(client.name)}</strong>
      <small>${escapeHtml(client.phone || "sem telefone")} · ${(client.vehicles || []).length} ${(client.vehicles || []).length === 1 ? "veículo cadastrado" : "veículos cadastrados"}</small>
    </div>
    <button class="btn btn-ghost btn-sm" type="button" id="changeClient">${icon("refresh", 14)} Trocar</button>
  </div>`;
  els.selectedClient.querySelector("#changeClient").addEventListener("click", () => {
    state.selectedClient = null;
    state.selectedVehicle = null;
    els.selectedClient.classList.add("hidden");
    els.clientSearch.parentElement.classList.remove("hidden");
    els.clientSearch.focus();
    els.existingVehicleBox.classList.add("hidden");
    showNewVehicleFields(true);
    updateSummary();
  });
}

function renderVehicles(wantedVehicleId = null) {
  const vehicles = state.selectedClient?.vehicles || [];
  if (state.clientMode === "new" || !vehicles.length || state.needNewVehicle) {
    els.existingVehicleBox.classList.add("hidden");
    showNewVehicleFields(true);
    els.cancelNewVehicle.classList.toggle("hidden", !vehicles.length);
    return;
  }

  els.existingVehicleBox.classList.remove("hidden");
  els.vehicleSelect.innerHTML =
    vehicles
      .map((v) => {
        const label = [v.plate, v.make, v.model, v.year].filter(Boolean).join(" · ");
        return `<option value="${escapeHtml(v.id)}">${escapeHtml(label || "Veículo sem descrição")}</option>`;
      })
      .join("") + `<option value="__new">+ Cadastrar novo veículo</option>`;

  const wanted = wantedVehicleId && vehicles.some((v) => v.id === wantedVehicleId) ? wantedVehicleId : vehicles[0].id;
  els.vehicleSelect.value = wanted;
  state.selectedVehicle = vehicles.find((v) => v.id === wanted) || vehicles[0];
  showNewVehicleFields(false);
  els.cancelNewVehicle.classList.add("hidden");
}

function showNewVehicleFields(show) {
  els.newVehicleBox.classList.toggle("hidden", !show);
  if (show) {
    els.vehiclePlate.value = "";
    els.vehicleMake.value = "";
    els.vehicleModel.value = "";
    els.vehicleYear.value = "";
    els.vehicleColor.value = "";
    if (els.plateHint) {
      els.plateHint.textContent = "";
      els.plateHint.classList.remove("is-warning");
    }
  }
}

function renderCatalog() {
  if (!state.catalog.length) {
    els.quickCatalog.innerHTML = `<p class="text-sm muted">Nenhum serviço no catálogo. Adicione itens manualmente ou cadastre o catálogo em Configurações.</p>`;
    return;
  }
  els.quickCatalog.innerHTML = state.catalog
    .map(
      (item) => `<button class="catalog-chip" type="button" data-catalog="${escapeHtml(item.id)}">
        <span class="catalog-chip-icon">${icon("plus", 14)}</span>
        <span><strong>${escapeHtml(item.name)}</strong><small>${formatMoney(item.default_price)}${item.estimated_minutes ? ` · ${item.estimated_minutes} min` : ""}</small></span>
      </button>`,
    )
    .join("");
  els.quickCatalog.querySelectorAll("[data-catalog]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.catalog.find((c) => c.id === button.dataset.catalog);
      if (!item) return;
      addCatalogItem(item);
    });
  });
}

function addCatalogItem(catalogItem) {
  const blank = state.items.find((item) => !item.description.trim());
  if (blank) {
    blank.description = catalogItem.name;
    blank.kind = "servico";
    blank.unit_price = Number(catalogItem.default_price || 0);
    blank.qty = 1;
  } else {
    state.items.push(
      blankItem({
        description: catalogItem.name,
        unit_price: Number(catalogItem.default_price || 0),
        kind: "servico",
      }),
    );
  }
  renderItems();
  updateSummary();
  toast(`“${catalogItem.name}” adicionado.`, "success", 1800);
}

function renderItems() {
  if (!state.items.length) {
    els.itemsEditor.innerHTML = `<div class="items-empty">${icon("wrench", 20)}<span>Nenhum item adicionado. Toque em um serviço do catálogo ou adicione manualmente.</span></div>`;
    return;
  }
  els.itemsEditor.innerHTML = state.items.map(itemRow).join("");
}

function itemRow(item) {
  const total = Number(item.qty || 0) * Number(item.unit_price || 0);
  return `<div class="item-row" data-key="${item.key}">
    <div class="item-type">
      <select class="select" data-field="kind" aria-label="Tipo do item">
        <option value="servico" ${item.kind === "servico" ? "selected" : ""}>Serviço</option>
        <option value="peca" ${item.kind === "peca" ? "selected" : ""}>Peça</option>
      </select>
    </div>
    <div class="item-description-wrap">
      <input class="input item-description" data-field="description" type="text" placeholder="Descrição do serviço ou peça" value="${escapeHtml(item.description)}" />
    </div>
    <div class="item-qty">
      <input class="input" data-field="qty" type="number" min="0.5" step="0.5" value="${Number(item.qty || 1)}" aria-label="Quantidade" inputmode="decimal" />
    </div>
    <div class="item-price">
      <div class="input-suffix">
        <input class="input" data-field="unit_price" type="number" min="0" step="0.01" value="${Number(item.unit_price || 0)}" aria-label="Valor unitário" inputmode="decimal" />
        <span>R$</span>
      </div>
    </div>
    <div class="item-total">${formatMoney(total)}</div>
    <button class="icon-btn danger item-remove" type="button" data-remove-item="${item.key}" aria-label="Remover item">${icon("trash", 16)}</button>
  </div>`;
}

function updateItemFromInput(input) {
  const row = input.closest("[data-key]");
  if (!row) return;
  const item = state.items.find((i) => i.key === row.dataset.key);
  if (!item) return;
  const field = input.dataset.field;
  if (field === "qty" || field === "unit_price") item[field] = input.value === "" ? 0 : Number(input.value);
  else item[field] = input.value;
  const total = Number(item.qty || 0) * Number(item.unit_price || 0);
  const totalEl = row.querySelector(".item-total");
  if (totalEl) totalEl.textContent = formatMoney(total);
  updateSummary();
}

function itemsSubtotal() {
  return state.items.reduce((sum, item) => sum + Number(item.qty || 0) * Number(item.unit_price || 0), 0);
}

function updateSummary() {
  const subtotal = itemsSubtotal();
  const discount = Number(els.discount.value || 0);
  const total = Math.max(0, subtotal - discount);
  const validItems = state.items.filter((item) => item.description.trim());
  els.summarySubtotal.textContent = formatMoney(subtotal);
  els.summaryDiscount.textContent = formatMoney(discount);
  els.summaryTotal.textContent = formatMoney(total);

  const clientName = state.clientMode === "new" ? els.newClientName.value.trim() : state.selectedClient?.name || "";
  let vehicleLabel = "";
  if (state.clientMode !== "new" && state.selectedClient && !state.needNewVehicle) {
    const v = state.selectedVehicle;
    vehicleLabel = v ? [v.plate, v.make, v.model].filter(Boolean).join(" · ") : "";
  } else {
    vehicleLabel = [els.vehiclePlate.value.trim(), els.vehicleModel.value.trim()].filter(Boolean).join(" · ");
  }
  const parts = [clientName || "Cliente não selecionado"];
  if (vehicleLabel) parts.push(vehicleLabel);
  parts.push(`${validItems.length} ${validItems.length === 1 ? "item" : "itens"}`);
  els.summaryText.textContent = parts.join(" · ");
}

async function handlePlateLookup() {
  try {
    const info = await lookupAndFill({
      plateInput: els.vehiclePlate,
      makeInput: els.vehicleMake,
      modelInput: els.vehicleModel,
      yearInput: els.vehicleYear,
      colorInput: els.vehicleColor,
      button: els.lookupPlateBtn,
      hint: els.plateHint,
    });
    updateSummary();
    toast(`Dados de ${info.placa} preenchidos.`, "success", 2600);
  } catch (error) {
    toast(error.message || "Não foi possível consultar a placa.", "error", 6000);
  }
}

async function submitOrder(event) {
  event.preventDefault();
  if (state.saving) return;

  const isNewClient = state.clientMode === "new";
  if (isNewClient && !els.newClientName.value.trim()) {
    showFieldError(els.newClientName, "Informe o nome do cliente.");
    els.newClientName.focus();
    return;
  }
  if (!isNewClient && !state.selectedClient) {
    showFieldError(els.clientSearch, "Selecione um cliente da lista.");
    els.clientSearch.focus();
    return;
  }

  const vehicles = state.selectedClient?.vehicles || [];
  const useNewVehicle = isNewClient || state.needNewVehicle || !vehicles.length || !state.selectedVehicle;
  if (useNewVehicle) {
    if (!els.vehiclePlate.value.trim() && !els.vehicleModel.value.trim()) {
      showFieldError(els.vehicleModel, "Informe pelo menos a placa ou o modelo do veículo.");
      els.vehicleModel.focus();
      return;
    }
  }

  if (!els.complaint.value.trim()) {
    showFieldError(els.complaint, "Descreva o que o cliente pediu.");
    els.complaint.focus();
    return;
  }

  const items = state.items
    .filter((item) => item.description.trim())
    .map((item) => ({
      kind: item.kind,
      description: item.description.trim(),
      qty: Number(item.qty || 1),
      unit_price: Number(item.unit_price || 0),
    }));
  if (!items.length) {
    toast("Adicione pelo menos um serviço ou peça antes de criar a OS.", "error");
    els.itemsEditor.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  state.saving = true;
  setBusy(els.createBtn, true, "Criando OS…");
  try {
    let client = state.selectedClient;
    if (isNewClient) {
      client = await Store.saveClient({ name: els.newClientName.value.trim(), phone: els.newClientPhone.value.trim() });
      state.selectedClient = client;
      state.clientMode = "existing";
      els.newClientBox.classList.add("hidden");
      els.existingClientBox.classList.remove("hidden");
      renderSelectedClient();
    }

    let vehicle = state.selectedVehicle;
    if (useNewVehicle) {
      vehicle = await Store.saveVehicle({
        client_id: client.id,
        plate: els.vehiclePlate.value.trim(),
        make: els.vehicleMake.value.trim(),
        model: els.vehicleModel.value.trim(),
        year: els.vehicleYear.value ? Number(els.vehicleYear.value) : null,
        color: els.vehicleColor.value.trim(),
      });
      state.selectedVehicle = vehicle;
      state.needNewVehicle = false;
      if (!state.selectedClient.vehicles) state.selectedClient.vehicles = [];
      state.selectedClient.vehicles.push(vehicle);
    }

    const order = await Store.createOrder({
      client_id: client.id,
      vehicle_id: vehicle.id,
      complaint: els.complaint.value.trim(),
      diagnosis: els.diagnosis.value.trim(),
      km: els.km.value,
      fuel_level: els.fuelLevel.value,
      discount: Number(els.discount.value || 0),
      notes: els.notes.value.trim(),
      items,
    });
    toast(`Ordem ${order.number} criada.`, "success");
    setTimeout(() => location.replace(`os.html?id=${encodeURIComponent(order.id)}`), 350);
  } catch (error) {
    console.error(error);
    toast(error.message || "Não foi possível criar a ordem.", "error", 6000);
    state.saving = false;
    setBusy(els.createBtn, false);
  }
}
