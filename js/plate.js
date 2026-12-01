/** Consulta de placa pela Edge Function do Supabase. */

import * as Store from "./store.js";
import { formatMoney, setBusy } from "./utils.js";

export function normalizePlate(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);
}

export function isValidPlate(value) {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizePlate(value));
}

export function isPlateLookupAvailable() {
  return Boolean(Store.getSupabaseClient());
}

export function plateHintText(info) {
  const parts = [];
  if (info?.versao && info.versao !== info.modelo) parts.push(info.versao);
  if (info?.fipe?.valor) {
    const value = Number(info.fipe.valor);
    if (Number.isFinite(value) && value > 0) parts.push(`FIPE ${formatMoney(value)}`);
  }
  const city = [info?.municipio, info?.uf].filter(Boolean).join("/");
  if (city) parts.push(city);
  if (info?.roubo) parts.push("atenção: consta indício de roubo/furto");
  return parts.join(" · ");
}

export async function lookupPlate(plate) {
  const client = Store.getSupabaseClient();
  if (!client) {
    throw new Error("A consulta de placa só funciona com a nuvem conectada.");
  }

  const normalized = normalizePlate(plate);
  if (!isValidPlate(normalized)) {
    throw new Error("Informe uma placa válida (ABC-1234 ou ABC-1D23).");
  }

  const { data, error } = await client.functions.invoke("consulta-placa", {
    body: { placa: normalized },
  });

  if (error) {
    let message = "";
    try {
      const payload = await error.context?.json?.();
      message = payload?.error || payload?.message || "";
    } catch {
      /* corpo de erro indisponível */
    }
    throw new Error(message || error.message || "Não foi possível consultar a placa.");
  }

  if (!data?.ok) {
    throw new Error(data?.error || "Não foi possível consultar a placa.");
  }

  return data.data;
}

/**
 * Consulta a placa e preenche os campos do veículo.
 * Lança erro com uma mensagem pronta para o toast.
 */
export async function lookupAndFill({
  plateInput,
  makeInput,
  modelInput,
  yearInput,
  colorInput,
  button,
  hint,
}) {
  const plate = normalizePlate(plateInput?.value);
  if (!isValidPlate(plate)) {
    plateInput?.focus();
    throw new Error("Informe uma placa válida (ABC-1234 ou ABC-1D23).");
  }

  setBusy(button, true, "Consultando…");
  if (hint) {
    hint.textContent = "";
    hint.classList.remove("is-warning");
  }

  try {
    const info = await lookupPlate(plate);

    if (plateInput) plateInput.value = info.placa || plate;
    if (makeInput && info.marca) makeInput.value = info.marca;

    const model = info.modelo || info.versao;
    if (modelInput && model) modelInput.value = model;

    const year = info.anoModelo || info.ano;
    if (yearInput && year) yearInput.value = year;
    if (colorInput && info.cor) colorInput.value = info.cor;

    if (hint) {
      hint.textContent = plateHintText(info);
      hint.classList.toggle("is-warning", Boolean(info.roubo));
    }

    return info;
  } finally {
    setBusy(button, false);
  }
}
