/**
 * Configuração do Santana OS.
 *
 * O app inicia em MODO DEMONSTRAÇÃO (dados salvos apenas neste aparelho).
 * Para usar na nuvem, preencha abaixo OU conecte pelo próprio app em
 * Configurações > Nuvem. A chave usada é a "anon/public key" do Supabase,
 * nunca a service_role.
 */

export const APP_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: "",
  demo: true,
  version: "1.0.1",
  workshop: {
    name: "Mecânica Santana",
    city: "Jundiaí – SP",
  },
};

export const STORAGE_KEYS = {
  demoDb: "santana.demo.v1",
  demoSession: "santana.demo.session.v1",
  cloud: "santana.cloud.v1",
};

export const DEFAULT_SETTINGS = {
  workshop_name: "Mecânica Santana",
  phone: "(11) 4533-3415",
  whatsapp: "(11) 97511-6140",
  email: "contato@mecanicasantana.com.br",
  address: "R. Névio Borgonovi, 785",
  district: "Jd. Pacaembu",
  city: "Jundiaí",
  state: "SP",
  cnpj: "",
  notes: "Tradição desde 1989. Cuidando do seu carro com transparência.",
};

export const DEFAULT_CATALOG = [
  { name: "Revisão de freios", default_price: 220, estimated_minutes: 90, position: 1 },
  { name: "Diagnóstico de motor com scanner", default_price: 180, estimated_minutes: 60, position: 2 },
  { name: "Elétrica automotiva", default_price: 160, estimated_minutes: 90, position: 3 },
  { name: "Manutenção de câmbio", default_price: 450, estimated_minutes: 120, position: 4 },
  { name: "Suspensão e direção", default_price: 280, estimated_minutes: 120, position: 5 },
  { name: "Troca de óleo e filtros", default_price: 190, estimated_minutes: 40, position: 6 },
];

/** Lê a conexão com a nuvem salva no aparelho, se existir. */
export function readCloudConfig() {
  const base = {
    url: String(APP_CONFIG.supabaseUrl || "").trim(),
    anonKey: String(APP_CONFIG.supabaseAnonKey || "").trim(),
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.cloud);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && typeof saved === "object") {
        if (saved.url) base.url = String(saved.url).trim();
        if (saved.anonKey) base.anonKey = String(saved.anonKey).trim();
      }
    }
  } catch {
    /* armazenamento indisponível */
  }
  return base;
}

export function isCloudConfigured() {
  const { url, anonKey } = readCloudConfig();
  return Boolean(url && anonKey && /^https?:\/\//i.test(url));
}

export function saveCloudConfig(url, anonKey) {
  const clean = { url: String(url || "").trim().replace(/\/+$/, ""), anonKey: String(anonKey || "").trim() };
  localStorage.setItem(STORAGE_KEYS.cloud, JSON.stringify(clean));
  return clean;
}

export function clearCloudConfig() {
  localStorage.removeItem(STORAGE_KEYS.cloud);
}
