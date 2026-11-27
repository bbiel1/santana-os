import * as Store from "../store.js";
import { bootPage, hydrateIcons } from "../app.js";
import {
  confirmDialog,
  copyText,
  debounce,
  escapeHtml,
  formatDateTime,
  formatMoney,
  formatRelative,
  getParam,
  icon,
  kindMeta,
  openModal,
  setBusy,
  showFieldError,
  statusMeta,
  toast,
  whatsappIcon,
} from "../utils.js";
import { downloadOrderPdf, openWhatsApp, shareOrderPdf } from "../pdf.js";

const STATUS_ORDER = ["aberta", "em_andamento", "aguardando_peca", "concluida", "entregue"];

const state = {
  id: getParam("id"),
  order: null,
  settings: {},
  loading: true,
  error: "",
  busy: false,
};

const page = document.getElementById("pageContent");
const user = await bootPage();
if (user) start();

function start() {
  if (!state.id) {
    renderError("Nenhuma ordem foi indicada. Volte ao painel e escolha uma OS.");
    return;
  }
  loadOrder();

  const refresh = debounce(() => {
    if (document.body.classList.contains("modal-open")) return;
    loadOrder({ silent: true });
  }, 700);
  Store.subscribeRealtime(refresh);
  window.addEventListener("focus", () => {
    if (!document.body.classList.contains("modal-open")) loadOrder({ silent: true });
  });
}

async function loadOrder({ silent = false } = {}) {
  if (!silent) {
    state.loading = true;
    page.innerHTML = `<div class="loading-block"><span class="spinner"></span> Carregando ordem de serviço…</div>`;
  }
  try {
    const [order, settings] = await Promise.all([
      Store.getOrder(state.id),
      Store.getSettings().catch(() => ({})),
    ]);
    state.order = order;
    state.settings = settings;
    state.loading = false;
    state.error = "";
    render();
    document.title = `${order.number} — Santana OS`;
    const eyebrow = document.querySelector(".page-eyebrow");
    if (eyebrow) eyebrow.innerHTML = `<span class="dot"></span>${escapeHtml(order.number)}`;
  } catch (error) {
    console.error(error);
    if (!silent) renderError(error.message || "Não foi possível carregar a ordem.");
    else toast(error.message || "Não foi possível atualizar a ordem.", "error");
  }
}

function renderError(message) {
  page.innerHTML = `<div class="breadcrumb"><a href="index.html">${icon("arrow-left", 16)} Voltar para o painel</a></div>
    <div class="empty-state" style="margin-top:20px">
      <span class="empty-icon">${icon("alert-circle", 27)}</span>
      <h3>Ordem não encontrada</h3>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn-primary" href="index.html">${icon("dashboard", 17)} Ir para o painel</a>
    </div>`;
  hydrateIcons(page);
}

function render() {
  const order = state.order;
  const meta = statusMeta(order.status);
  const totals = order.totals;
  const client = order.client || {};
  const vehicle = order.vehicle || {};
  const vehicleText = [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(" ");
  const phoneDigits = String(client.phone || "").replace(/\D/g, "");
  const waPhone = phoneDigits.length === 10 || phoneDigits.length === 11 ? `55${phoneDigits}` : phoneDigits;
  const currentIndex = STATUS_ORDER.indexOf(order.status);

  page.innerHTML = `
    <div class="breadcrumb">
      <a href="index.html">${icon("arrow-left", 16)} Painel</a>
      <span>/</span>
      <span>${escapeHtml(order.number)}</span>
    </div>

    <section class="os-hero">
      <div class="os-hero-top">
        <div>
          <div class="os-title-row">
            <h2 class="os-title">${escapeHtml(order.number)}</h2>
            <span class="badge tone-${meta.tone} status-badge"><span class="dot"></span>${escapeHtml(meta.label)}</span>
          </div>
          <div class="os-subtitle">
            <strong>${escapeHtml(client.name || "Cliente não encontrado")}</strong>
            <span class="sep">·</span>
            <a href="tel:${escapeHtml(phoneDigits)}" class="link" style="font-weight:500">${escapeHtml(client.phone || "sem telefone")}</a>
            ${waPhone ? `<a class="icon-btn" style="width:28px;height:28px" href="https://wa.me/${waPhone}" target="_blank" rel="noopener" aria-label="WhatsApp do cliente">${whatsappIcon(15)}</a>` : ""}
          </div>
          <div class="os-subtitle">
            <span>${icon("car", 14)} ${escapeHtml(vehicleText || "Veículo não informado")}</span>
            ${vehicle.plate ? `<span class="plate">${escapeHtml(vehicle.plate)}</span>` : ""}
          </div>
        </div>
        <div class="os-hero-actions">
          <button class="btn btn-primary" type="button" id="pdfButton" data-icon="download">Baixar PDF</button>
          <button class="btn btn-soft" type="button" id="statusButton" data-icon="refresh">Status</button>
          <button class="btn btn-ghost" type="button" id="shareButton" aria-label="Compartilhar PDF">${icon("share", 17)}<span class="desktop-only">Compartilhar</span></button>
          <button class="icon-btn" type="button" id="moreButton" aria-label="Mais ações">${icon("more-vertical", 20)}</button>
        </div>
      </div>
      <div class="os-hero-meta">
        ${order.km ? `<span class="meta-pill">${icon("gauge", 14)} <strong>${Number(order.km).toLocaleString("pt-BR")} km</strong></span>` : ""}
        ${order.fuel_level ? `<span class="meta-pill">${icon("fuel", 14)} Combustível <strong>${escapeHtml(order.fuel_level)}</strong></span>` : ""}
        <span class="meta-pill">${icon("calendar", 14)} Aberta <strong>${escapeHtml(formatDateTime(order.created_at))}</strong></span>
        <span class="meta-pill">${icon("clock", 14)} Atualizada <strong>${escapeHtml(formatRelative(order.updated_at))}</strong></span>
        ${order.completed_at ? `<span class="meta-pill">${icon("check-circle", 14)} Concluída <strong>${escapeHtml(formatDateTime(order.completed_at))}</strong></span>` : ""}
        ${order.delivered_at ? `<span class="meta-pill">${icon("check", 14)} Entregue <strong>${escapeHtml(formatDateTime(order.delivered_at))}</strong></span>` : ""}
      </div>
      ${
        order.status === "cancelada"
          ? `<div class="banner" style="margin:16px 0 0">${icon("alert", 17)}<span><strong>OS cancelada.</strong> Esta ordem não está mais ativa.</span></div>`
          : `<div class="status-flow">${statusFlow(currentIndex)}</div>`
      }
    </section>

    <div class="os-layout">
      <div class="os-col">
        <section class="card">
          <div class="card-body">
            <div class="progress-card">
              <div class="progress-ring" style="--p:${totals.progress}">
                <strong>${totals.progress}%</strong>
                <small>concluído</small>
              </div>
              <div class="progress-info">
                <h3>${totals.doneCount} de ${totals.itemCount} ${totals.itemCount === 1 ? "item concluído" : "itens concluídos"}</h3>
                <p>${totals.doneValue > 0 ? `${formatMoney(totals.doneValue)} em serviços já concluídos` : "Marque os itens abaixo conforme o serviço avança."}</p>
                <div class="progress"><div class="progress-bar ${totals.progress === 100 ? "is-done" : ""}" style="width:${totals.progress}%"></div></div>
                <div class="progress-legend"><span><strong>${totals.doneCount}</strong> concluídos</span><span><strong>${totals.itemCount - totals.doneCount}</strong> pendentes</span></div>
              </div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h3>${icon("clipboard-check", 18)} Checklist de serviços</h3>
              <p>Toque no quadrado para marcar o que já foi feito.</p>
            </div>
            <button class="btn btn-soft btn-sm" type="button" id="addItemTop" data-icon="plus">Adicionar</button>
          </div>
          <div class="checklist">
            ${
              order.items.length
                ? order.items.map((item, index) => checkItem(item, index)).join("")
                : `<div class="items-empty" style="padding:26px 20px">${icon("wrench", 20)}<span>Nenhum item nesta OS. Adicione o primeiro serviço.</span></div>`
            }
          </div>
          <div class="add-item-bar">
            <button class="btn" type="button" id="addItemBottom">${icon("plus", 17)} Adicionar serviço ou peça</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div><h3>${icon("file-text", 18)} Pedido e diagnóstico</h3><p>O que o cliente relatou e o que foi identificado.</p></div>
            <button class="icon-btn" type="button" id="editOrderContent" aria-label="Editar dados">${icon("pencil", 17)}</button>
          </div>
          <div class="card-body">
            <div class="detail-list">
              <div class="detail-item">
                <span class="detail-label">Reclamação / solicitação</span>
                <span class="detail-value">${escapeHtml(order.complaint || "—")}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">Diagnóstico</span>
                <span class="detail-value">${escapeHtml(order.diagnosis || "Ainda não preenchido.")}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">Observações</span>
                <span class="detail-value">${escapeHtml(order.notes || "—")}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <aside class="os-col">
        <section class="card">
          <div class="card-head"><h3>${icon("credit-card", 18)} Resumo financeiro</h3></div>
          <div class="card-body">
            <div class="totals">
              <div class="total-row"><span>Subtotal</span><strong>${formatMoney(totals.subtotal)}</strong></div>
              <div class="total-row"><span>Desconto</span><strong class="discount-value">- ${formatMoney(totals.discount)}</strong></div>
              <div class="total-row"><span>Já concluído</span><strong class="done-value">${formatMoney(totals.doneValue)}</strong></div>
              <div class="total-row grand"><span>Total da OS</span><strong>${formatMoney(totals.total)}</strong></div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">
              <button class="btn btn-ghost btn-block" type="button" id="editOrderButton">${icon("pencil", 16)} Editar dados da OS</button>
              <button class="btn btn-ghost btn-block" type="button" id="whatsappOrder">${whatsappIcon(16)} Enviar resumo no WhatsApp</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h3>${icon("info", 18)} Situação da OS</h3></div>
          <div class="card-body">
            <div class="detail-list">
              <div class="detail-item">
                <span class="detail-label">Status atual</span>
                <span class="detail-value"><span class="badge tone-${meta.tone}"><span class="dot"></span>${escapeHtml(meta.label)}</span></span>
              </div>
              <div class="detail-item">
                <span class="detail-label">Criada em</span>
                <span class="detail-value">${escapeHtml(formatDateTime(order.created_at))}</span>
              </div>
              ${order.delivered_at ? `<div class="detail-item"><span class="detail-label">Entregue em</span><span class="detail-value">${escapeHtml(formatDateTime(order.delivered_at))}</span></div>` : ""}
              <div class="detail-item">
                <span class="detail-label">Última atualização</span>
                <span class="detail-value">${escapeHtml(formatDateTime(order.updated_at))}</span>
              </div>
            </div>
            <button class="btn btn-primary btn-block" type="button" id="statusButtonSide" style="margin-top:16px">${icon("refresh", 16)} Mudar status</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h3>${icon("user", 18)} Contato do cliente</h3></div>
          <div class="card-body">
            <div class="action-list">
              ${client.phone ? `<a class="btn btn-ghost" href="tel:${escapeHtml(phoneDigits)}">${icon("phone", 16)} ${escapeHtml(client.phone)}</a>` : ""}
              ${waPhone ? `<a class="btn btn-ghost" href="https://wa.me/${waPhone}" target="_blank" rel="noopener">${whatsappIcon(16)} Abrir WhatsApp</a>` : ""}
              <button class="btn btn-ghost" type="button" id="copyLinkButton">${icon("external", 16)} Copiar link da OS</button>
            </div>
          </div>
        </section>
      </aside>
    </div>`;

  hydrateIcons(page);
  bindActions();
}

function statusFlow(currentIndex) {
  if (currentIndex < 0) return "";
  const labels = {
    aberta: "Aberta",
    em_andamento: "Em andamento",
    aguardando_peca: "Aguardando peça",
    concluida: "Concluída",
    entregue: "Entregue",
  };
  return STATUS_ORDER.map((status, index) => {
    const cls = index < currentIndex ? "done" : index === currentIndex ? "current" : "";
    const dot = index < currentIndex ? icon("check", 10) : index + 1;
    const line =
      index < STATUS_ORDER.length - 1
        ? `<span class="flow-line ${index < currentIndex ? "done" : ""}" aria-hidden="true"></span>`
        : "";
    return `<span class="flow-step ${cls}"><span class="flow-dot">${dot}</span>${labels[status]}</span>${line}`;
  }).join("");
}

function checkItem(item, index) {
  const kind = kindMeta(item.kind);
  return `<div class="check-item ${item.done ? "is-done" : ""}" data-item="${item.id}">
    <button class="check-toggle" type="button" data-toggle="${item.id}" aria-pressed="${item.done}" aria-label="${item.done ? "Desmarcar" : "Marcar"} ${escapeHtml(item.description)}">
      ${icon("check", 15)}
    </button>
    <div class="check-content">
      <div class="check-title-row">
        <span class="check-title">${index + 1}. ${escapeHtml(item.description)}</span>
        <span class="check-price">${formatMoney(item.total)}<small>${Number(item.qty)} × ${formatMoney(item.unit_price)}</small></span>
      </div>
      <div class="check-meta">
        <span class="badge tone-${kind.tone}" style="font-size:9.5px;padding:2px 6px">${escapeHtml(kind.label)}</span>
        ${
          item.done
            ? `<span class="done-info">${icon("check-circle", 12)} ${escapeHtml(item.done_by_name || "Concluído")} · ${escapeHtml(formatRelative(item.done_at))}</span>`
            : `<span>Pendente</span>`
        }
      </div>
    </div>
    <div class="check-actions">
      <button class="icon-btn" type="button" data-edit-item="${item.id}" aria-label="Editar item">${icon("pencil", 15)}</button>
      <button class="icon-btn danger" type="button" data-delete-item="${item.id}" aria-label="Excluir item">${icon("trash", 15)}</button>
    </div>
  </div>`;
}

function bindActions() {
  document.getElementById("pdfButton")?.addEventListener("click", () => {
    try {
      downloadOrderPdf(state.order, state.settings);
      toast("PDF gerado. Confira a pasta de downloads.", "success");
    } catch (error) {
      console.error(error);
      toast(error.message || "Não foi possível gerar o PDF.", "error", 6000);
    }
  });

  document.getElementById("shareButton")?.addEventListener("click", async () => {
    try {
      await shareOrderPdf(state.order, state.settings);
    } catch (error) {
      console.error(error);
      toast(error.message || "Não foi possível compartilhar o PDF.", "error", 6000);
    }
  });

  document.getElementById("statusButton")?.addEventListener("click", openStatusModal);
  document.getElementById("statusButtonSide")?.addEventListener("click", openStatusModal);
  document.getElementById("moreButton")?.addEventListener("click", openMoreMenu);
  document.getElementById("addItemTop")?.addEventListener("click", () => openItemModal());
  document.getElementById("addItemBottom")?.addEventListener("click", () => openItemModal());
  document.getElementById("editOrderButton")?.addEventListener("click", openEditOrderModal);
  document.getElementById("editOrderContent")?.addEventListener("click", openEditOrderModal);
  document.getElementById("whatsappOrder")?.addEventListener("click", () => openWhatsApp(state.order, state.settings));
  document.getElementById("copyLinkButton")?.addEventListener("click", async () => {
    try {
      await copyText(location.href);
      toast("Link da OS copiado.", "success", 2500);
    } catch {
      toast("Não foi possível copiar o link.", "error");
    }
  });

  page.querySelectorAll("[data-toggle]").forEach((button) => {
    button.addEventListener("click", () => toggleItem(button.dataset.toggle));
  });
  page.querySelectorAll("[data-edit-item]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = state.order.items.find((i) => i.id === button.dataset.editItem);
      if (item) openItemModal(item);
    });
  });
  page.querySelectorAll("[data-delete-item]").forEach((button) => {
    button.addEventListener("click", async () => {
      const item = state.order.items.find((i) => i.id === button.dataset.deleteItem);
      if (!item) return;
      const ok = await confirmDialog({
        title: "Remover item?",
        message: `“${item.description}” será removido da OS. Essa ação não pode ser desfeita.`,
        confirmLabel: "Remover",
      });
      if (!ok) return;
      try {
        await Store.deleteItem(item.id);
        toast("Item removido.", "success");
        loadOrder({ silent: true });
      } catch (error) {
        toast(error.message || "Não foi possível remover o item.", "error");
      }
    });
  });
}

async function toggleItem(itemId) {
  if (state.busy) return;
  const item = state.order.items.find((i) => i.id === itemId);
  if (!item) return;
  const row = page.querySelector(`[data-item="${itemId}"]`);
  const nextDone = !item.done;
  state.busy = true;
  row?.classList.toggle("is-done", nextDone);
  try {
    await Store.updateItem(itemId, { done: nextDone });
    await loadOrder({ silent: true });
    if (nextDone && state.order.totals.doneCount === state.order.totals.itemCount && state.order.totals.itemCount > 0) {
      toast("Todos os itens foram concluídos. A OS já pode ser finalizada.", "success", 5000);
    }
  } catch (error) {
    row?.classList.toggle("is-done", item.done);
    toast(error.message || "Não foi possível atualizar o item.", "error");
  } finally {
    state.busy = false;
  }
}

function openItemModal(item = null) {
  const editing = Boolean(item);
  openModal({
    title: editing ? "Editar item" : "Adicionar item",
    subtitle: editing ? "Atualize a descrição ou os valores deste item." : "Adicione um serviço ou uma peça à ordem.",
    size: "md",
    body: `<form id="itemForm" class="form-grid" novalidate>
      <div class="field">
        <label for="itemKind">Tipo</label>
        <select class="select" id="itemKind" name="kind">
          <option value="servico" ${item?.kind !== "peca" ? "selected" : ""}>Serviço</option>
          <option value="peca" ${item?.kind === "peca" ? "selected" : ""}>Peça</option>
        </select>
      </div>
      <div class="field">
        <label for="itemQty">Quantidade</label>
        <input class="input" id="itemQty" name="qty" type="number" min="0.5" step="0.5" value="${Number(item?.qty || 1)}" />
      </div>
      <div class="field full">
        <label for="itemDescription">Descrição <span class="req">*</span></label>
        <input class="input" id="itemDescription" name="description" type="text" placeholder="Ex.: Troca de pastilhas de freio" value="${escapeHtml(item?.description || "")}" autofocus />
      </div>
      <div class="field full">
        <label for="itemPrice">Valor unitário</label>
        <div class="input-suffix">
          <input class="input" id="itemPrice" name="unit_price" type="number" min="0" step="0.01" value="${Number(item?.unit_price || 0)}" inputmode="decimal" />
          <span>R$</span>
        </div>
      </div>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>${icon("check", 17)} ${editing ? "Salvar item" : "Adicionar item"}</button>`,
    onMount(root, close) {
      const save = root.querySelector("[data-save]");
      const form = root.querySelector("#itemForm");
      const submit = async () => {
        const description = form.querySelector("#itemDescription").value.trim();
        if (!description) {
          showFieldError(form.querySelector("#itemDescription"), "Descreva o item.");
          return;
        }
        setBusy(save, true, "Salvando…");
        try {
          const payload = {
            kind: form.querySelector("#itemKind").value,
            description,
            qty: Number(form.querySelector("#itemQty").value || 1),
            unit_price: Number(form.querySelector("#itemPrice").value || 0),
          };
          if (editing) await Store.updateItem(item.id, payload);
          else await Store.addItem(state.order.id, payload);
          toast(editing ? "Item atualizado." : "Item adicionado.", "success");
          close();
          await loadOrder({ silent: true });
        } catch (error) {
          toast(error.message || "Não foi possível salvar o item.", "error");
          setBusy(save, false);
        }
      };
      root.querySelector("[data-cancel]").addEventListener("click", close);
      save.addEventListener("click", submit);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        submit();
      });
    },
  });
}

function openEditOrderModal() {
  const order = state.order;
  openModal({
    title: "Editar dados da OS",
    subtitle: "Você pode completar o diagnóstico e ajustar valores depois.",
    size: "lg",
    body: `<form id="editOrderForm" class="form-grid" novalidate>
      <div class="field full">
        <label for="editComplaint">Reclamação / solicitação <span class="req">*</span></label>
        <textarea class="textarea" id="editComplaint">${escapeHtml(order.complaint || "")}</textarea>
      </div>
      <div class="field full">
        <label for="editDiagnosis">Diagnóstico</label>
        <textarea class="textarea" id="editDiagnosis" rows="2">${escapeHtml(order.diagnosis || "")}</textarea>
      </div>
      <div class="field">
        <label for="editKm">Quilometragem</label>
        <div class="input-suffix"><input class="input" id="editKm" type="number" min="0" value="${order.km ?? ""}" /><span>km</span></div>
      </div>
      <div class="field">
        <label for="editFuel">Combustível</label>
        <select class="select" id="editFuel">
          ${["", "Reserva", "1/4", "1/2", "3/4", "Cheio"].map((f) => `<option value="${f}" ${(order.fuel_level || "") === f ? "selected" : ""}>${f || "Não informado"}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="editDiscount">Desconto</label>
        <div class="input-suffix"><input class="input" id="editDiscount" type="number" min="0" step="0.01" value="${Number(order.discount || 0)}" /><span>R$</span></div>
      </div>
      <div class="field full">
        <label for="editNotes">Observações</label>
        <input class="input" id="editNotes" type="text" value="${escapeHtml(order.notes || "")}" />
      </div>
    </form>`,
    footer: `<button class="btn btn-ghost" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-save>${icon("check", 17)} Salvar alterações</button>`,
    onMount(root, close) {
      const save = root.querySelector("[data-save]");
      root.querySelector("[data-cancel]").addEventListener("click", close);
      save.addEventListener("click", async () => {
        const complaint = root.querySelector("#editComplaint").value.trim();
        if (!complaint) {
          showFieldError(root.querySelector("#editComplaint"), "Descreva o que o cliente pediu.");
          return;
        }
        setBusy(save, true, "Salvando…");
        try {
          await Store.updateOrder(order.id, {
            complaint,
            diagnosis: root.querySelector("#editDiagnosis").value.trim(),
            km: root.querySelector("#editKm").value === "" ? null : Number(root.querySelector("#editKm").value),
            fuel_level: root.querySelector("#editFuel").value || null,
            discount: Number(root.querySelector("#editDiscount").value || 0),
            notes: root.querySelector("#editNotes").value.trim(),
          });
          toast("Ordem atualizada.", "success");
          close();
          await loadOrder({ silent: true });
        } catch (error) {
          toast(error.message || "Não foi possível salvar.", "error");
          setBusy(save, false);
        }
      });
    },
  });
}

function openStatusModal() {
  const current = state.order.status;
  const options = [...STATUS_ORDER, "cancelada"];
  openModal({
    title: "Mudar status da OS",
    subtitle: "A mudança aparece em todos os aparelhos conectados.",
    size: "sm",
    body: `<div class="status-menu">${options
      .map((status) => {
        const meta = statusMeta(status);
        return `<button class="status-option ${status === current ? "active" : ""}" type="button" data-status="${status}" ${status === current ? "disabled" : ""}>
          ${icon(meta.icon, 18)}
          <span style="flex:1"><strong style="display:block;font-size:12.5px">${escapeHtml(meta.label)}</strong><small style="color:var(--muted-2);font-size:10.5px">${escapeHtml(meta.hint)}</small></span>
          ${status === current ? `<span class="badge tone-${meta.tone}" style="font-size:9px">Atual</span>` : icon("chevron-right", 15)}
        </button>`;
      })
      .join("")}</div>`,
    onMount(root, close) {
      root.querySelectorAll("[data-status]").forEach((button) => {
        button.addEventListener("click", async () => {
          const status = button.dataset.status;
          if (status === current) return;
          if (status === "concluida" && state.order.items.some((item) => !item.done)) {
            const pending = state.order.items.filter((item) => !item.done).length;
            const ok = await confirmDialog({
              title: "Ainda há itens pendentes",
              message: `Existem ${pending} ${pending === 1 ? "item não concluído" : "itens não concluídos"} nesta OS. Deseja marcá-la como concluída mesmo assim?`,
              confirmLabel: "Marcar como concluída",
              tone: "primary",
            });
            if (!ok) return;
          }
          close();
          try {
            await Store.updateOrder(state.order.id, { status });
            toast(`Status alterado para “${statusMeta(status).label}”.`, "success");
            await loadOrder({ silent: true });
          } catch (error) {
            toast(error.message || "Não foi possível mudar o status.", "error");
          }
        });
      });
    },
  });
}

function openMoreMenu() {
  const isAdmin = user?.role === "admin";
  openModal({
    title: "Mais ações",
    subtitle: state.order.number,
    size: "sm",
    body: `<div class="action-list">
      <button class="btn btn-ghost" type="button" data-action="whatsapp">${whatsappIcon(17)} Enviar resumo no WhatsApp</button>
      <button class="btn btn-ghost" type="button" data-action="copy">${icon("external", 17)} Copiar link da OS</button>
      <button class="btn btn-ghost" type="button" data-action="edit">${icon("pencil", 17)} Editar dados da OS</button>
      ${isAdmin ? `<button class="btn btn-danger-ghost" type="button" data-action="delete">${icon("trash", 17)} Excluir ordem de serviço</button>` : ""}
    </div>`,
    onMount(root, close) {
      root.querySelector('[data-action="whatsapp"]').addEventListener("click", () => {
        close();
        openWhatsApp(state.order, state.settings);
      });
      root.querySelector('[data-action="copy"]').addEventListener("click", async () => {
        try {
          await copyText(location.href);
          toast("Link copiado.", "success", 2200);
          close();
        } catch {
          toast("Não foi possível copiar.", "error");
        }
      });
      root.querySelector('[data-action="edit"]').addEventListener("click", () => {
        close();
        openEditOrderModal();
      });
      root.querySelector('[data-action="delete"]')?.addEventListener("click", async () => {
        close();
        const ok = await confirmDialog({
          title: "Excluir esta OS?",
          message: `A ordem ${state.order.number} e todos os itens do checklist serão excluídos definitivamente.`,
          confirmLabel: "Excluir OS",
        });
        if (!ok) return;
        try {
          await Store.deleteOrder(state.order.id);
          toast("Ordem excluída.", "success");
          setTimeout(() => location.replace("index.html"), 400);
        } catch (error) {
          toast(error.message || "Não foi possível excluir a ordem.", "error");
        }
      });
    },
  });
}

