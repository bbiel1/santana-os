import * as Store from "../store.js";
import { bootPage } from "../app.js";
import {
  animateNumber,
  debounce,
  escapeHtml,
  formatMoney,
  formatRelative,
  icon,
  initials,
  normalizeSearch,
  progressOf,
  statusMeta,
  toast,
} from "../utils.js";

const state = {
  orders: [],
  filter: "todas",
  search: "",
  loading: true,
  error: "",
};

const els = {};

const FILTERS = [
  { key: "todas", label: "Todas" },
  { key: "abertas", label: "Em aberto" },
  { key: "em_andamento", label: "Em andamento" },
  { key: "aguardando_peca", label: "Aguardando peça" },
  { key: "concluida", label: "Prontas" },
  { key: "entregue", label: "Entregues" },
];

const user = await bootPage();
if (user) start();

function start() {
  cacheElements();
  els.demoBanner.classList.toggle("hidden", !Store.isDemo());
  const now = new Date();
  els.todayLabel.textContent = now.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  bindEvents();
  loadOrders();

  const refresh = debounce(() => loadOrders({ quiet: true }), 700);
  Store.subscribeRealtime(refresh);
  window.addEventListener("focus", () => loadOrders({ quiet: true }));
}

function cacheElements() {
  els.demoBanner = document.getElementById("demoBanner");
  els.todayLabel = document.getElementById("todayLabel");
  els.statProgress = document.getElementById("statProgress");
  els.statProgressFoot = document.getElementById("statProgressFoot");
  els.statWaiting = document.getElementById("statWaiting");
  els.statWaitingFoot = document.getElementById("statWaitingFoot");
  els.statReady = document.getElementById("statReady");
  els.statReadyFoot = document.getElementById("statReadyFoot");
  els.statDelivered = document.getElementById("statDelivered");
  els.statDeliveredFoot = document.getElementById("statDeliveredFoot");
  els.search = document.getElementById("searchInput");
  els.searchClear = document.getElementById("searchClear");
  els.filterRow = document.getElementById("filterRow");
  els.orders = document.getElementById("ordersContainer");
  els.refresh = document.getElementById("refreshButton");
}

function bindEvents() {
  els.search.addEventListener(
    "input",
    debounce(() => {
      state.search = els.search.value.trim();
      els.searchClear.classList.toggle("hidden", !state.search);
      renderOrders();
    }, 180),
  );
  els.searchClear.addEventListener("click", () => {
    els.search.value = "";
    state.search = "";
    els.searchClear.classList.add("hidden");
    renderOrders();
    els.search.focus();
  });
  els.refresh.addEventListener("click", async (event) => {
    event.preventDefault();
    await loadOrders({ quiet: true });
    toast("Painel atualizado.", "success", 2200);
  });
}

async function loadOrders({ quiet = false } = {}) {
  if (!quiet) {
    state.loading = true;
    state.error = "";
    renderSkeleton();
  }
  try {
    state.orders = await Store.listOrders({});
    state.loading = false;
    state.error = "";
    renderStats();
    renderFilters();
    renderOrders();
  } catch (error) {
    console.error(error);
    state.loading = false;
    state.error = error.message || "Não foi possível carregar as ordens.";
    renderError();
  }
}

function renderSkeleton() {
  els.orders.innerHTML = Array.from({ length: 3 })
    .map(
      () => `<div class="order-card" style="pointer-events:none">
        <div class="order-main">
          <div class="skeleton" style="width:120px;height:12px;margin-bottom:9px"></div>
          <div class="skeleton" style="width:70%;height:17px;margin-bottom:9px"></div>
          <div class="skeleton" style="width:55%;height:11px"></div>
        </div>
        <div class="order-middle"><div class="skeleton" style="width:100%;height:6px"></div></div>
        <div class="order-side"><div class="skeleton" style="width:70px;height:16px"></div><div class="skeleton" style="width:54px;height:9px;margin-top:7px"></div></div>
      </div>`,
    )
    .join("");
}

function renderError() {
  els.orders.innerHTML = `<div class="empty-state">
    <span class="empty-icon">${icon("alert-circle", 27)}</span>
    <h3>Não foi possível carregar o painel</h3>
    <p>${escapeHtml(state.error)}</p>
    <button class="btn btn-primary" id="retryLoad" type="button">${icon("refresh", 17)} Tentar de novo</button>
  </div>`;
  document.getElementById("retryLoad")?.addEventListener("click", () => loadOrders());
}

function renderStats() {
  const orders = state.orders;
  const inProgress = orders.filter((o) => o.status === "em_andamento").length;
  const waiting = orders.filter((o) => o.status === "aguardando_peca").length;
  const ready = orders.filter((o) => o.status === "concluida").length;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const delivered = orders.filter((o) => o.status === "entregue" && o.delivered_at && new Date(o.delivered_at) >= monthStart).length;

  setStat(els.statProgress, inProgress);
  setStat(els.statWaiting, waiting);
  setStat(els.statReady, ready);
  setStat(els.statDelivered, delivered);
  els.statProgressFoot.textContent = inProgress ? `${inProgress === 1 ? "veículo" : "veículos"} em execução` : "nenhum em execução";
  els.statWaitingFoot.textContent = waiting ? `${waiting === 1 ? "peça" : "peças"} a caminho` : "nada parado";
  els.statReadyFoot.textContent = ready ? `${ready === 1 ? "pronta" : "prontas"} para retirada` : "nenhuma pronta";
  els.statDeliveredFoot.textContent = `entregas em ${new Date().toLocaleDateString("pt-BR", { month: "long" })}`;
}

function setStat(el, value) {
  if (el.dataset.value === String(value)) return;
  if (el.dataset.value == null) {
    el.textContent = "0";
    el.dataset.value = "0";
  }
  animateNumber(el, value);
}

function filterCounts() {
  const orders = state.orders;
  return {
    todas: orders.length,
    abertas: orders.filter((o) => ["aberta", "em_andamento", "aguardando_peca"].includes(o.status)).length,
    em_andamento: orders.filter((o) => o.status === "em_andamento").length,
    aguardando_peca: orders.filter((o) => o.status === "aguardando_peca").length,
    concluida: orders.filter((o) => o.status === "concluida").length,
    entregue: orders.filter((o) => o.status === "entregue").length,
  };
}

function renderFilters() {
  const counts = filterCounts();
  els.filterRow.innerHTML = FILTERS.map(
    (f) => `<button class="chip ${state.filter === f.key ? "active" : ""}" type="button" data-filter="${f.key}" role="tab" aria-selected="${state.filter === f.key}">
      ${f.label}<span class="chip-count">${counts[f.key] ?? 0}</span>
    </button>`,
  ).join("");
  els.filterRow.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      renderFilters();
      renderOrders();
    });
  });
}

function filteredOrders() {
  let orders = state.orders;
  if (state.filter !== "todas") {
    if (state.filter === "abertas") orders = orders.filter((o) => ["aberta", "em_andamento", "aguardando_peca"].includes(o.status));
    else orders = orders.filter((o) => o.status === state.filter);
  }
  if (state.search) {
    const needle = normalizeSearch(state.search);
    orders = orders.filter((order) =>
      normalizeSearch(
        [order.number, order.client?.name, order.client?.phone, order.vehicle?.plate, order.vehicle?.make, order.vehicle?.model, order.complaint, ...(order.items || []).map((i) => i.description)].join(" "),
      ).includes(needle),
    );
  }
  return orders;
}

function renderOrders() {
  if (state.loading) return;
  const orders = filteredOrders();
  if (!orders.length) {
    const hasAny = state.orders.length > 0;
    els.orders.innerHTML = `<div class="empty-state">
      <span class="empty-icon">${icon(hasAny ? "search" : "clipboard", 27)}</span>
      <h3>${hasAny ? "Nenhuma OS encontrada" : "Sua oficina começa aqui"}</h3>
      <p>${hasAny ? "Tente outro termo de busca ou toque em “Todas” para ver todas as ordens." : "Crie a primeira ordem de serviço e acompanhe cada etapa do carro até a entrega."}</p>
      ${
        hasAny
          ? `<button class="btn btn-ghost" type="button" id="clearFilters">${icon("refresh", 17)} Limpar filtros</button>`
          : `<a class="btn btn-primary" href="nova-os.html">${icon("plus", 17)} Criar primeira OS</a>`
      }
    </div>`;
    document.getElementById("clearFilters")?.addEventListener("click", () => {
      state.filter = "todas";
      state.search = "";
      els.search.value = "";
      els.searchClear.classList.add("hidden");
      renderFilters();
      renderOrders();
    });
    return;
  }

  els.orders.innerHTML = orders.map(orderCard).join("");
}

function orderCard(order) {
  const meta = statusMeta(order.status);
  const percent = progressOf(order.totals.doneCount, order.totals.itemCount);
  const vehicle = order.vehicle;
  const vehicleText = [vehicle?.make, vehicle?.model, vehicle?.year].filter(Boolean).join(" ");
  return `<a class="order-card is-${meta.tone}" href="os.html?id=${encodeURIComponent(order.id)}" aria-label="Abrir ${escapeHtml(order.number)} de ${escapeHtml(order.client?.name || "cliente")}">
    <div class="order-main">
      <div class="order-top">
        <span class="avatar avatar-sm">${escapeHtml(initials(order.client?.name || "?"))}</span>
        <span class="order-id">${escapeHtml(order.number)}</span>
        <span class="badge tone-${meta.tone} status-badge"><span class="dot"></span>${escapeHtml(meta.label)}</span>
      </div>
      <div class="order-client">${escapeHtml(order.client?.name || "Cliente não encontrado")}</div>
      <div class="order-meta">
        ${vehicle?.plate ? `<span class="plate">${escapeHtml(vehicle.plate)}</span>` : ""}
        ${vehicleText ? `<span class="order-vehicle">${icon("car", 13)} ${escapeHtml(vehicleText)}</span>` : ""}
        <span class="sep"></span>
        <span>atualizada ${escapeHtml(formatRelative(order.updated_at))}</span>
      </div>
    </div>
    <div class="order-middle">
      <div class="order-progress-top"><span>Checklist</span><strong>${order.totals.doneCount}/${order.totals.itemCount} · ${percent}%</strong></div>
      <div class="progress"><div class="progress-bar ${percent === 100 ? "is-done" : ""}" style="width:${percent}%"></div></div>
      <small>${order.totals.doneValue > 0 ? `${formatMoney(order.totals.doneValue)} já concluído` : "Nenhum item concluído"}</small>
    </div>
    <div class="order-side">
      <span class="order-total">${formatMoney(order.totals.total)}</span>
      <span class="order-updated">${escapeHtml(formatRelative(order.updated_at))}</span>
    </div>
  </a>`;
}
