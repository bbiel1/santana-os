// Edge Function: consulta de placa (Consulta de Placa API).
//
// Deploy: supabase functions deploy consulta-placa
// Segredo: supabase secrets set CDP_API_KEY=cdp_live_...
//
// A chave da API fica só no servidor. O app chama esta função com a sessão do
// usuário; a função valida o login, consulta o provedor e guarda o resultado
// em cache na tabela public.plate_lookups.

import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PROVIDER = "consultadeplaca";
const CDP_BASE = Deno.env.get("CDP_API_BASE") || "https://consultadeplaca.net/api/v1";
const CACHE_FOUND_DAYS = 30;
const CACHE_NOT_FOUND_DAYS = 1;

type PlateInfo = {
  placa: string;
  marca: string;
  modelo: string;
  versao: string;
  ano: number | null;
  anoModelo: number | null;
  cor: string;
  combustivel: string;
  tipo: string;
  municipio: string;
  uf: string;
  roubo: boolean;
  fipe: { codigo: string; valor: string } | null;
  consultadoEm: string;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function normalizePlate(value: unknown) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);
}

function isValidPlate(plate: string) {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate);
}

function toYear(value: unknown): number | null {
  const year = Number(value);
  return Number.isFinite(year) && year > 0 ? year : null;
}

function normalizeVehicle(plate: string, vehicle: any): PlateInfo {
  const fipe =
    vehicle?.fipe && (vehicle.fipe.code || vehicle.fipe.amount)
      ? { codigo: String(vehicle.fipe.code || ""), valor: String(vehicle.fipe.amount || "") }
      : null;

  return {
    placa: String(vehicle?.plate || plate),
    marca: String(vehicle?.brand || ""),
    modelo: String(vehicle?.model || vehicle?.version || ""),
    versao: String(vehicle?.version || ""),
    ano: toYear(vehicle?.manufacture_year),
    anoModelo: toYear(vehicle?.model_year),
    cor: String(vehicle?.color || ""),
    combustivel: String(vehicle?.fuel || ""),
    tipo: String(vehicle?.type || ""),
    municipio: String(vehicle?.city || ""),
    uf: String(vehicle?.state || ""),
    roubo: Boolean(vehicle?.theft),
    fipe,
    consultadoEm: new Date().toISOString(),
  };
}

function providerMessage(code: string) {
  const messages: Record<string, string> = {
    insufficient_balance:
      "A consulta de placa está sem saldo no provedor. Recarregue o saldo e tente novamente.",
    daily_limit_exceeded:
      "O limite diário de consultas de placa foi atingido. Tente novamente amanhã.",
    rate_limited: "Muitas consultas em pouco tempo. Aguarde alguns segundos e tente novamente.",
    invalid_api_key: "A chave da API de placa está inválida. Confira o segredo CDP_API_KEY.",
    api_key_expired: "A chave da API de placa expirou. Gere uma nova no painel do provedor.",
    api_key_revoked: "A chave da API de placa foi revogada. Gere uma nova no painel do provedor.",
    api_not_enabled: "A API de consulta de placa não está ativada no painel do provedor.",
    email_not_verified: "Confirme o e-mail da conta do provedor de consulta de placa.",
    insufficient_scope: "A chave da API de placa não tem permissão para consultar placas.",
    validation_failed: "A placa enviada não é válida.",
    service_unavailable:
      "O serviço de consulta de placa está indisponível agora. Tente novamente em alguns minutos.",
    region_not_allowed:
      "O provedor bloqueou a região do servidor. Confira as regiões/IPs permitidos no painel do provedor.",
    ip_not_allowed: "O IP do servidor não está liberado na chave da API de placa.",
  };
  return messages[code] || "Não foi possível consultar a placa agora.";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== "POST") {
    return json({ ok: false, error: "Método não permitido." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const apiKey = Deno.env.get("CDP_API_KEY") || "";

  if (!supabaseUrl || !serviceKey) {
    return json(
      { ok: false, error: "A função não está configurada corretamente no Supabase." },
      500,
    );
  }
  if (!apiKey) {
    return json(
      {
        ok: false,
        error: "Consulta de placa não configurada. Adicione o segredo CDP_API_KEY no Supabase.",
      },
      503,
    );
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return json({ ok: false, error: "Entre na sua conta para consultar placas." }, 401);
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return json({ ok: false, error: "Sessão expirada. Saia e entre novamente." }, 401);
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError) console.error("plate profile read:", profileError.message);
  if (profile?.active === false) {
    return json({ ok: false, error: "Este usuário está desativado. Fale com o administrador." }, 403);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Envie a placa no corpo da requisição." }, 400);
  }

  const plate = normalizePlate(body?.placa ?? body?.plate);
  if (!isValidPlate(plate)) {
    return json(
      {
        ok: false,
        code: "validation_failed",
        error: "Informe uma placa válida (ABC-1234 ou ABC-1D23).",
      },
      422,
    );
  }

  // Cache local: evita cobrar de novo a mesma placa por 30 dias.
  const { data: cached, error: cacheReadError } = await admin
    .from("plate_lookups")
    .select("result, payload, expires_at")
    .eq("plate", plate)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (cacheReadError) console.error("plate cache read:", cacheReadError.message);

  if (cached) {
    if (cached.result === "found" && cached.payload) {
      return json({ ok: true, data: cached.payload, cached: true });
    }
    return json(
      {
        ok: false,
        code: "not_found",
        error: "Placa não encontrada na base de consulta.",
        cached: true,
      },
      404,
    );
  }

  const idempotencyKey = crypto.randomUUID();
  let providerRes: Response | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      providerRes = await fetch(`${CDP_BASE}/lookups`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ plate }),
        signal: AbortSignal.timeout(30_000),
      });
      break;
    } catch (error) {
      if (attempt === 1) {
        console.error(
          "plate provider fetch:",
          error instanceof Error ? error.message : String(error),
        );
        return json(
          {
            ok: false,
            code: "provider_unreachable",
            error: "Não foi possível falar com o serviço de consulta de placa. Tente novamente.",
          },
          502,
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
  }

  if (!providerRes) {
    return json(
      {
        ok: false,
        code: "provider_unreachable",
        error: "Não foi possível falar com o serviço de consulta de placa.",
      },
      502,
    );
  }

  let payload: any = null;
  try {
    payload = await providerRes.json();
  } catch {
    /* resposta sem JSON */
  }

  if (providerRes.status === 201 && payload?.result === "found" && payload?.vehicle) {
    const data = normalizeVehicle(plate, payload.vehicle);
    const expiresAt = new Date(
      Date.now() + CACHE_FOUND_DAYS * 86_400_000,
    ).toISOString();

    const { error: cacheWriteError } = await admin.from("plate_lookups").upsert(
      {
        plate,
        result: "found",
        payload: data,
        provider: PROVIDER,
        fetched_at: new Date().toISOString(),
        expires_at: expiresAt,
      },
      { onConflict: "plate" },
    );
    if (cacheWriteError) console.error("plate cache write:", cacheWriteError.message);

    return json({ ok: true, data, cached: false });
  }

  if (providerRes.status === 201 && payload?.result === "not_found") {
    const expiresAt = new Date(
      Date.now() + CACHE_NOT_FOUND_DAYS * 86_400_000,
    ).toISOString();

    const { error: cacheWriteError } = await admin.from("plate_lookups").upsert(
      {
        plate,
        result: "not_found",
        payload: null,
        provider: PROVIDER,
        fetched_at: new Date().toISOString(),
        expires_at: expiresAt,
      },
      { onConflict: "plate" },
    );
    if (cacheWriteError) console.error("plate cache write:", cacheWriteError.message);

    return json(
      {
        ok: false,
        code: "not_found",
        error: "Placa não encontrada na base de consulta. Confira se digitou corretamente.",
      },
      404,
    );
  }

  const code = String(payload?.code || "provider_error");
  console.error("plate provider error:", {
    status: providerRes.status,
    code,
    requestId: payload?.request_id || null,
  });

  let status = 502;
  if (providerRes.status === 402) status = 402;
  else if (providerRes.status === 422) status = 422;
  else if (providerRes.status === 429) status = 429;
  else if (providerRes.status === 503) status = 503;

  return json(
    {
      ok: false,
      code,
      error: providerMessage(code),
      providerStatus: providerRes.status,
      requestId: payload?.request_id || null,
    },
    status,
  );
});
