/** Camada de dados do Santana OS: modo demonstração (local) e Supabase. */

import {
  DEFAULT_CATALOG,
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  readCloudConfig,
} from "./config.js";
import {
  STATUS,
  downloadCsv,
  normalizeSearch,
  statusMeta,
  uid,
} from "./utils.js";

const DEMO_USER = {
  id: "demo-marcelo",
  email: "demo@mecanicasantana.com.br",
  name: "Marcelo Santana",
  role: "admin",
};

let mode = "demo";
let supabase = null;
let session = null;
let profile = null;
let cloudError = "";
let initPromise = null;
const demoListeners = new Set();
let demoChannel = null;

/* ------------------------------------------------------------------ */
/* Inicialização e autenticação                                        */
/* ------------------------------------------------------------------ */

export async function init() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const cloud = readCloudConfig();
    if (cloud.url && cloud.anonKey) {
      try {
        if (!window.supabase?.createClient) {
          throw new Error("Biblioteca do Supabase não carregou. Verifique a conexão e recarregue a página.");
        }
        supabase = window.supabase.createClient(cloud.url, cloud.anonKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
        });
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        session = data.session || null;
        if (session) await loadCloudProfile();
        mode = "cloud";
        supabase.auth.onAuthStateChange(async (_event, nextSession) => {
          session = nextSession || null;
          if (session) {
            try {
              await loadCloudProfile();
            } catch {
              profile = { id: session.user.id, full_name: session.user.email, role: "mechanic" };
            }
          } else {
            profile = null;
          }
          emitDemoChange();
        });
      } catch (error) {
        cloudError = friendlyCloudError(error);
        mode = "demo";
        supabase = null;
        session = null;
        profile = null;
      }
    } else {
      mode = "demo";
      session = readDemoSession();
      if (session) profile = session;
    }
    return { mode, user: getUser() };
  })();
  return initPromise;
}

function friendlyCloudError(error) {
  const msg = String(error?.message || error || "Erro desconhecido");
  if (/Failed to fetch|fetch/i.test(msg)) return "Não foi possível conectar ao Supabase. Confira a URL do projeto e a internet.";
  if (/Invalid API key|apikey/i.test(msg)) return "A chave do Supabase parece inválida. Use a chave anon/public.";
  return msg;
}

export function getMode() {
  return mode;
}

export function isDemo() {
  return mode === "demo";
}

export function getCloudError() {
  return cloudError;
}

export function getUser() {
  if (!profile) return null;
  return {
    id: profile.id || profile.user?.id || DEMO_USER.id,
    email: profile.email || session?.user?.email || DEMO_USER.email,
    name: profile.full_name || profile.name || DEMO_USER.name,
    role: profile.role || "mechanic",
  };
}

export function getSupabaseClient() {
  return supabase;
}

async function loadCloudProfile(strict = false) {
  if (!session?.user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error) {
    if (strict) {
      throw new Error(
        "Login realizado, mas não consegui carregar seu perfil. Verifique se o arquivo supabase/schema.sql foi executado no projeto.",
      );
    }
    cloudError = error.message;
    profile = { id: session.user.id, full_name: session.user.email, role: "mechanic" };
    return profile;
  }
  if (!data) {
    if (strict) {
      throw new Error("Seu usuário ainda não tem perfil no banco. Execute o schema do Supabase e tente novamente.");
    }
    profile = { id: session.user.id, full_name: session.user.email, role: "mechanic" };
    return profile;
  }
  if (data.active === false) {
    await supabase.auth.signOut();
    throw new Error("Este usuário está desativado. Fale com o administrador da oficina.");
  }
  profile = { ...data, email: session.user.email };
  return profile;
}

function readDemoSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.demoSession);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.id) return null;
    return { ...DEMO_USER, ...parsed };
  } catch {
    return null;
  }
}

export async function signIn(email, password) {
  await init();
  if (!email || !password) throw new Error("Preencha o e-mail e a senha.");
  if (mode === "demo") {
    if (password.length < 4) throw new Error("No modo demonstração, use uma senha com pelo menos 4 caracteres.");
    const name = email.toLowerCase().includes("demo") ? DEMO_USER.name : email.split("@")[0].replace(/[._-]+/g, " ");
    profile = {
      ...DEMO_USER,
      email,
      name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
    };
    session = { ...profile };
    localStorage.setItem(STORAGE_KEYS.demoSession, JSON.stringify(profile));
    emitDemoChange();
    return getUser();
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    const msg = String(error.message || "");
    if (/Invalid login credentials/i.test(msg)) throw new Error("E-mail ou senha incorretos.");
    if (/Email not confirmed/i.test(msg)) throw new Error("Confirme seu e-mail antes de entrar.");
    if (/Too many requests/i.test(msg)) throw new Error("Muitas tentativas. Aguarde um instante e tente de novo.");
    throw new Error(msg || "Não foi possível entrar.");
  }
  session = data.session;
  await loadCloudProfile(true);
  return getUser();
}

export async function signOut() {
  if (mode === "cloud" && supabase) {
    await supabase.auth.signOut();
  }
  session = null;
  profile = null;
  localStorage.removeItem(STORAGE_KEYS.demoSession);
  emitDemoChange();
}

export async function resetPassword(email) {
  if (mode === "demo") throw new Error("A recuperação de senha só existe no modo nuvem.");
  const redirectTo = new URL("login.html", location.href).href;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw new Error(error.message);
}

export async function changePassword(newPassword) {
  if (mode === "demo") throw new Error("No modo demonstração não há senha para alterar.");
  if (String(newPassword).length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
}

export async function updateProfileName(name) {
  const clean = String(name || "").trim();
  if (!clean) throw new Error("Informe seu nome.");
  if (mode === "demo") {
    profile = { ...(profile || DEMO_USER), name: clean, full_name: clean };
    session = { ...profile };
    localStorage.setItem(STORAGE_KEYS.demoSession, JSON.stringify(profile));
    return getUser();
  }
  const { error } = await supabase.from("profiles").update({ full_name: clean }).eq("id", session.user.id);
  if (error) throw new Error(error.message);
  profile.full_name = clean;
  return getUser();
}

/* ------------------------------------------------------------------ */
/* Banco local de demonstração                                         */
/* ------------------------------------------------------------------ */

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.demoDb);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.version === 1 && Array.isArray(parsed.orders)) return parsed;
    }
  } catch {
    /* recria abaixo */
  }
  const fresh = seedDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db) {
  db.updated_at = new Date().toISOString();
  localStorage.setItem(STORAGE_KEYS.demoDb, JSON.stringify(db));
}

function seedDb() {
  const now = Date.now();
  const year = new Date(now).getFullYear();
  const iso = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();
  const day = 1440;

  const catalog = DEFAULT_CATALOG.map((item, index) => ({
    id: `cat-${index + 1}`,
    name: item.name,
    default_price: item.default_price,
    estimated_minutes: item.estimated_minutes,
    active: true,
    position: index + 1,
    created_at: iso(60 * 24 * 120),
  }));

  const clients = [
    { id: "cli-1", name: "Carlos Eduardo Oliveira", phone: "(11) 98765-4321", notes: "Prefere contato por WhatsApp no fim da tarde.", created_at: iso(day * 210), updated_at: iso(day * 3) },
    { id: "cli-2", name: "Fernanda Souza Lima", phone: "(11) 97654-3210", notes: "", created_at: iso(day * 160), updated_at: iso(day * 1) },
    { id: "cli-3", name: "Roberto Pereira", phone: "(11) 96543-2109", notes: "Viaja a trabalho; costuma deixar o carro de manhã.", created_at: iso(day * 95), updated_at: iso(day * 30) },
    { id: "cli-4", name: "Ana Paula Rodrigues", phone: "(11) 93210-9876", notes: "", created_at: iso(day * 70), updated_at: iso(day * 2) },
    { id: "cli-5", name: "Maria Aparecida Santos", phone: "(11) 95432-1098", notes: "", created_at: iso(day * 300), updated_at: iso(day * 4) },
    { id: "cli-6", name: "José Antônio Ferreira", phone: "(11) 94321-0987", notes: "Cliente desde 2016.", created_at: iso(day * 420), updated_at: iso(day * 6) },
    { id: "cli-7", name: "Lucas Martins Alves", phone: "(11) 99887-6655", notes: "", created_at: iso(day * 45), updated_at: iso(day * 9) },
  ];

  const vehicles = [
    { id: "veh-1", client_id: "cli-1", plate: "FQR-2A18", make: "Volkswagen", model: "Gol 1.6", year: 2014, color: "Prata", notes: "", created_at: iso(day * 210) },
    { id: "veh-2", client_id: "cli-2", plate: "GHT-7C42", make: "Hyundai", model: "HB20 Comfort", year: 2018, color: "Branco", notes: "", created_at: iso(day * 160) },
    { id: "veh-3", client_id: "cli-3", plate: "DKL-9B77", make: "Fiat", model: "Uno Vivace", year: 2012, color: "Vermelho", notes: "", created_at: iso(day * 95) },
    { id: "veh-4", client_id: "cli-4", plate: "RTV-4D31", make: "Jeep", model: "Renegade Longitude", year: 2021, color: "Cinza", notes: "", created_at: iso(day * 70) },
    { id: "veh-5", client_id: "cli-5", plate: "GSN-1E90", make: "Toyota", model: "Corolla XEi", year: 2020, color: "Preto", notes: "", created_at: iso(day * 300) },
    { id: "veh-6", client_id: "cli-6", plate: "FBY-6G25", make: "Chevrolet", model: "Onix LT", year: 2019, color: "Azul", notes: "", created_at: iso(day * 420) },
    { id: "veh-7", client_id: "cli-7", plate: "FQZ-8H14", make: "Chevrolet", model: "Celta Life", year: 2011, color: "Prata", notes: "", created_at: iso(day * 45) },
  ];

  const orders = [];
  const items = [];

  const addOrder = (order, orderItems) => {
    orders.push(order);
    orderItems.forEach((item, index) => {
      items.push({
        id: `${order.id}-item-${index + 1}`,
        order_id: order.id,
        kind: item.kind || "servico",
        description: item.description,
        qty: item.qty ?? 1,
        unit_price: item.unit_price ?? 0,
        done: Boolean(item.done),
        done_by: item.done ? "demo-marcelo" : null,
        done_by_name: item.done ? "Marcelo Santana" : null,
        done_at: item.done ? item.done_at || order.updated_at : null,
        position: index + 1,
        created_at: order.created_at,
      });
    });
  };

  addOrder(
    {
      id: "os-7",
      number: `OS-${year}-0007`,
      client_id: "cli-1",
      vehicle_id: "veh-1",
      status: "em_andamento",
      complaint: "Barulho forte ao frear e o volante treme acima de 80 km/h.",
      diagnosis: "Pastilhas gastas e discos dianteiros empenados.",
      km: 128450,
      fuel_level: "1/2",
      discount: 0,
      notes: "Cliente autorizou a usinagem dos discos por WhatsApp.",
      created_at: iso(160),
      updated_at: iso(18),
      completed_at: null,
      delivered_at: null,
      created_by: "demo-marcelo",
    },
    [
      { description: "Pastilhas de freio dianteiras (par)", kind: "peca", unit_price: 220, done: true, done_at: iso(120) },
      { description: "Usinagem dos discos dianteiros", unit_price: 160, done: true, done_at: iso(95) },
      { description: "Alinhamento de direção", unit_price: 120, done: false },
      { description: "Balanceamento das rodas", unit_price: 80, done: false },
    ],
  );

  addOrder(
    {
      id: "os-6",
      number: `OS-${year}-0006`,
      client_id: "cli-2",
      vehicle_id: "veh-2",
      status: "aguardando_peca",
      complaint: "Ar-condicionado não gela e faz ruído quando liga.",
      diagnosis: "Compressor com folga no eixo. Peça encomendada com previsão para amanhã.",
      km: 86400,
      fuel_level: "3/4",
      discount: 0,
      notes: "Ligar para a cliente quando a peça chegar.",
      created_at: iso(day * 1 + 300),
      updated_at: iso(200),
      completed_at: null,
      delivered_at: null,
      created_by: "demo-marcelo",
    },
    [
      { description: "Diagnóstico do sistema de ar-condicionado", unit_price: 120, done: true, done_at: iso(day * 1 + 200) },
      { description: "Compressor do ar-condicionado", kind: "peca", unit_price: 980, done: false },
      { description: "Carga de gás R134a", unit_price: 180, done: false },
    ],
  );

  addOrder(
    {
      id: "os-5",
      number: `OS-${year}-0005`,
      client_id: "cli-3",
      vehicle_id: "veh-3",
      status: "aberta",
      complaint: "Vai viajar no fim de semana e quer uma revisão geral antes.",
      diagnosis: "",
      km: 210300,
      fuel_level: "Reserva",
      discount: 20,
      notes: "Cliente deixou o carro às 8h e busca às 17h.",
      created_at: iso(45),
      updated_at: iso(45),
      completed_at: null,
      delivered_at: null,
      created_by: "demo-marcelo",
    },
    [
      { description: "Revisão geral de viagem (24 pontos)", unit_price: 250, done: false },
      { description: "Troca de óleo e filtro", unit_price: 190, done: false },
    ],
  );

  addOrder(
    {
      id: "os-4",
      number: `OS-${year}-0004`,
      client_id: "cli-4",
      vehicle_id: "veh-4",
      status: "em_andamento",
      complaint: "Luz de injeção acesa e falha na aceleração em subidas.",
      diagnosis: "Sensor MAP com leitura instável. Limpeza de bicos recomendada.",
      km: 54210,
      fuel_level: "1/2",
      discount: 0,
      notes: "",
      created_at: iso(day * 2 + 240),
      updated_at: iso(day * 1 + 40),
      completed_at: null,
      delivered_at: null,
      created_by: "demo-marcelo",
    },
    [
      { description: "Diagnóstico com scanner e osciloscópio", unit_price: 180, done: true, done_at: iso(day * 2 + 180) },
      { description: "Sensor MAP", kind: "peca", unit_price: 340, done: true, done_at: iso(day * 1 + 80) },
      { description: "Limpeza de bicos injetores", unit_price: 220, done: true, done_at: iso(day * 1 + 50) },
      { description: "Teste de rodagem e releitura", unit_price: 0, done: false },
    ],
  );

  addOrder(
    {
      id: "os-3",
      number: `OS-${year}-0003`,
      client_id: "cli-5",
      vehicle_id: "veh-5",
      status: "concluida",
      complaint: "Revisão dos 40 mil km.",
      diagnosis: "Itens de manutenção preventiva concluídos sem anomalias.",
      km: 40120,
      fuel_level: "Cheio",
      discount: 30,
      notes: "Cliente avisada por WhatsApp; retira hoje às 18h.",
      created_at: iso(day * 3 + 300),
      updated_at: iso(day * 1 + 120),
      completed_at: iso(day * 1 + 120),
      delivered_at: null,
      created_by: "demo-marcelo",
    },
    [
      { description: "Troca de óleo e filtro", unit_price: 190, done: true, done_at: iso(day * 3 + 200) },
      { description: "Filtro de ar do motor", kind: "peca", unit_price: 85, done: true, done_at: iso(day * 2 + 200) },
      { description: "Revisão geral de 24 pontos", unit_price: 250, done: true, done_at: iso(day * 1 + 150) },
    ],
  );

  addOrder(
    {
      id: "os-2",
      number: `OS-${year}-0002`,
      client_id: "cli-6",
      vehicle_id: "veh-6",
      status: "entregue",
      complaint: "Carro não liga de manhã; precisa de bateria nova.",
      diagnosis: "Bateria com célula fraca. Alternador testado e aprovado.",
      km: 68900,
      fuel_level: "1/4",
      discount: 0,
      notes: "Nota emitida e veículo entregue.",
      created_at: iso(day * 6),
      updated_at: iso(day * 4),
      completed_at: iso(day * 5),
      delivered_at: iso(day * 4),
      created_by: "demo-marcelo",
    },
    [
      { description: "Bateria 60Ah com instalação", kind: "peca", unit_price: 480, done: true, done_at: iso(day * 5) },
      { description: "Teste do sistema de carga", unit_price: 90, done: true, done_at: iso(day * 5) },
    ],
  );

  addOrder(
    {
      id: "os-1",
      number: `OS-${year}-0001`,
      client_id: "cli-7",
      vehicle_id: "veh-7",
      status: "entregue",
      complaint: "Pedal de embreagem baixo e cheiro de queimado.",
      diagnosis: "Kit de embreagem desgastado. Substituído completo.",
      km: 152800,
      fuel_level: "1/2",
      discount: 50,
      notes: "",
      created_at: iso(day * 12),
      updated_at: iso(day * 9),
      completed_at: iso(day * 10),
      delivered_at: iso(day * 9),
      created_by: "demo-marcelo",
    },
    [
      { description: "Kit de embreagem completo", kind: "peca", unit_price: 780, done: true, done_at: iso(day * 10) },
      { description: "Mão de obra de troca de embreagem", unit_price: 350, done: true, done_at: iso(day * 10) },
    ],
  );

  return {
    version: 1,
    created_at: new Date(now).toISOString(),
    updated_at: new Date(now).toISOString(),
    settings: { ...DEFAULT_SETTINGS },
    catalog,
    clients,
    vehicles,
    orders,
    items,
  };
}

function nextOsNumber(db) {
  const year = new Date().getFullYear();
  const prefix = `OS-${year}-`;
  let max = 0;
  for (const order of db.orders) {
    if (String(order.number || "").startsWith(prefix)) {
      const n = Number(String(order.number).slice(prefix.length));
      if (Number.isFinite(n)) max = Math.max(max, n);
    }
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

function sumItems(items) {
  return items.reduce((total, item) => total + Number(item.qty || 0) * Number(item.unit_price || 0), 0);
}

function decorateDemoOrder(db, order) {
  const client = db.clients.find((c) => c.id === order.client_id) || null;
  const vehicle = db.vehicles.find((v) => v.id === order.vehicle_id) || null;
  const items = db.items
    .filter((item) => item.order_id === order.id)
    .sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.created_at).localeCompare(String(b.created_at)))
    .map((item) => ({ ...item, qty: Number(item.qty || 0), unit_price: Number(item.unit_price || 0), total: Number(item.qty || 0) * Number(item.unit_price || 0) }));
  const subtotal = sumItems(items);
  const discount = Number(order.discount || 0);
  const done = items.filter((i) => i.done);
  return {
    ...order,
    discount,
    client,
    vehicle,
    items,
    totals: {
      subtotal,
      discount,
      total: Math.max(0, subtotal - discount),
      itemCount: items.length,
      doneCount: done.length,
      doneValue: sumItems(done),
      progress: items.length ? Math.round((done.length / items.length) * 100) : 0,
    },
  };
}

function decorateCloudOrder(row) {
  const items = [...(row.items || [])]
    .sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.created_at || "").localeCompare(String(b.created_at || "")))
    .map((item) => ({
      ...item,
      qty: Number(item.qty || 0),
      unit_price: Number(item.unit_price || 0),
      total: Number(item.qty || 0) * Number(item.unit_price || 0),
    }));
  const subtotal = sumItems(items);
  const discount = Number(row.discount || 0);
  const done = items.filter((i) => i.done);
  return {
    ...row,
    discount,
    client: row.client || null,
    vehicle: row.vehicle || null,
    items,
    totals: {
      subtotal,
      discount,
      total: Math.max(0, subtotal - discount),
      itemCount: items.length,
      doneCount: done.length,
      doneValue: sumItems(done),
      progress: items.length ? Math.round((done.length / items.length) * 100) : 0,
    },
  };
}

function matchesSearch(order, search) {
  if (!search) return true;
  const needle = normalizeSearch(search);
  const haystack = normalizeSearch(
    [
      order.number,
      order.client?.name,
      order.client?.phone,
      order.vehicle?.plate,
      order.vehicle?.make,
      order.vehicle?.model,
      order.complaint,
      order.diagnosis,
      ...(order.items || []).map((i) => i.description),
    ].join(" "),
  );
  return haystack.includes(needle);
}

function emitDemoChange() {
  try {
    demoChannel ||= new BroadcastChannel("santana-os-rt");
    demoChannel.postMessage({ at: Date.now() });
  } catch {
    /* sem BroadcastChannel */
  }
}

/* ------------------------------------------------------------------ */
/* Ordens de serviço                                                   */
/* ------------------------------------------------------------------ */

export async function listOrders({ search = "", status = "todas" } = {}) {
  await init();
  let orders;
  if (mode === "demo") {
    const db = loadDb();
    orders = [...db.orders].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).map((o) => decorateDemoOrder(db, o));
  } else {
    const { data, error } = await supabase
      .from("service_orders")
      .select("*, client:clients(*), vehicle:vehicles(*), items:service_order_items(*)")
      .order("updated_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    orders = (data || []).map(decorateCloudOrder);
  }
  if (status && status !== "todas") {
    if (status === "abertas") orders = orders.filter((o) => o.status === "aberta" || o.status === "em_andamento" || o.status === "aguardando_peca");
    else orders = orders.filter((o) => o.status === status);
  }
  return orders.filter((o) => matchesSearch(o, search));
}

export async function getOrder(id) {
  await init();
  if (!id) throw new Error("Ordem não informada.");
  if (mode === "demo") {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === id);
    if (!order) throw new Error("Ordem de serviço não encontrada.");
    return decorateDemoOrder(db, order);
  }
  const { data, error } = await supabase
    .from("service_orders")
    .select("*, client:clients(*), vehicle:vehicles(*), items:service_order_items(*)")
    .eq("id", id)
    .single();
  if (error) throw new Error(error.message);
  return decorateCloudOrder(data);
}

export async function createOrder(input) {
  await init();
  if (!input?.client_id) throw new Error("Selecione um cliente.");
  if (!input?.vehicle_id) throw new Error("Selecione um veículo.");
  if (!String(input.complaint || "").trim()) throw new Error("Descreva o que o cliente pediu.");
  const items = (input.items || [])
    .filter((item) => String(item.description || "").trim())
    .map((item) => ({
      kind: item.kind === "peca" ? "peca" : "servico",
      description: String(item.description).trim(),
      qty: Number(item.qty || 1),
      unit_price: Number(item.unit_price || 0),
    }));
  if (!items.length) throw new Error("Adicione pelo menos um serviço ou peça.");

  const now = new Date().toISOString();
  const base = {
    client_id: input.client_id,
    vehicle_id: input.vehicle_id,
    complaint: String(input.complaint || "").trim(),
    diagnosis: String(input.diagnosis || "").trim(),
    km: input.km === "" || input.km == null ? null : Number(input.km),
    fuel_level: input.fuel_level || null,
    discount: Number(input.discount || 0),
    notes: String(input.notes || "").trim(),
    status: "aberta",
    created_at: now,
    updated_at: now,
    completed_at: null,
    delivered_at: null,
    created_by: getUser()?.id || null,
  };

  if (mode === "demo") {
    const db = loadDb();
    const order = { id: uid(), number: nextOsNumber(db), ...base };
    db.orders.push(order);
    items.forEach((item, index) => {
      db.items.push({
        id: uid(),
        order_id: order.id,
        ...item,
        done: false,
        done_by: null,
        done_by_name: null,
        done_at: null,
        position: index + 1,
        created_at: now,
      });
    });
    saveDb(db);
    emitDemoChange();
    return getOrder(order.id);
  }

  const { data, error } = await supabase
    .from("service_orders")
    .insert({
      client_id: base.client_id,
      vehicle_id: base.vehicle_id,
      complaint: base.complaint,
      diagnosis: base.diagnosis,
      km: base.km,
      fuel_level: base.fuel_level,
      discount: base.discount,
      notes: base.notes,
      created_by: base.created_by,
    })
    .select("id, number")
    .single();
  if (error) throw new Error(error.message);
  const itemRows = items.map((item, index) => ({
    order_id: data.id,
    kind: item.kind,
    description: item.description,
    qty: item.qty,
    unit_price: item.unit_price,
    position: index + 1,
  }));
  const { error: itemError } = await supabase.from("service_order_items").insert(itemRows);
  if (itemError) {
    await supabase.from("service_orders").delete().eq("id", data.id);
    throw new Error(itemError.message);
  }
  return getOrder(data.id);
}

export async function updateOrder(id, patch) {
  await init();
  const now = new Date().toISOString();
  const clean = { ...patch, updated_at: now };
  if (patch.status && STATUS[patch.status]) {
    if (["concluida", "entregue"].includes(patch.status) && !patch.completed_at) clean.completed_at = now;
    if (patch.status === "entregue") {
      if (!patch.delivered_at) clean.delivered_at = now;
    } else if (patch.status === "concluida") {
      clean.delivered_at = null;
    } else if (["aberta", "em_andamento", "aguardando_peca", "cancelada"].includes(patch.status)) {
      clean.completed_at = null;
      clean.delivered_at = null;
    }
  }

  if (mode === "demo") {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === id);
    if (!order) throw new Error("Ordem não encontrada.");
    Object.assign(order, clean, { updated_at: now });
    saveDb(db);
    emitDemoChange();
    return getOrder(id);
  }

  const { error } = await supabase.from("service_orders").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
  return getOrder(id);
}

export async function deleteOrder(id) {
  await init();
  if (mode === "demo") {
    const db = loadDb();
    db.orders = db.orders.filter((o) => o.id !== id);
    db.items = db.items.filter((i) => i.order_id !== id);
    saveDb(db);
    emitDemoChange();
    return;
  }
  const { error } = await supabase.from("service_orders").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addItem(orderId, input) {
  await init();
  const description = String(input?.description || "").trim();
  if (!description) throw new Error("Descreva o item.");
  const item = {
    kind: input.kind === "peca" ? "peca" : "servico",
    description,
    qty: Number(input.qty || 1),
    unit_price: Number(input.unit_price || 0),
    position: Number(input.position || 0),
    done: false,
  };
  const now = new Date().toISOString();
  if (mode === "demo") {
    const db = loadDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error("Ordem não encontrada.");
    const maxPos = Math.max(0, ...db.items.filter((i) => i.order_id === orderId).map((i) => Number(i.position || 0)));
    const row = {
      id: uid(),
      order_id: orderId,
      ...item,
      position: item.position || maxPos + 1,
      done_by: null,
      done_by_name: null,
      done_at: null,
      created_at: now,
    };
    db.items.push(row);
    order.updated_at = now;
    saveDb(db);
    emitDemoChange();
    return row;
  }
  const { data: lastItem } = await supabase
    .from("service_order_items")
    .select("position")
    .eq("order_id", orderId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const position = item.position || Number(lastItem?.position || 0) + 1;
  const { data, error } = await supabase
    .from("service_order_items")
    .insert({
      order_id: orderId,
      kind: item.kind,
      description: item.description,
      qty: item.qty,
      unit_price: item.unit_price,
      position,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  await supabase.from("service_orders").update({ updated_at: now }).eq("id", orderId);
  return data;
}

export async function updateItem(itemId, patch) {
  await init();
  const now = new Date().toISOString();
  const clean = { ...patch };
  if (patch.done === true) {
    clean.done = true;
    clean.done_at = now;
    clean.done_by = getUser()?.id || null;
    clean.done_by_name = getUser()?.name || null;
  } else if (patch.done === false) {
    clean.done = false;
    clean.done_at = null;
    clean.done_by = null;
    clean.done_by_name = null;
  }
  if (patch.qty != null) clean.qty = Number(patch.qty);
  if (patch.unit_price != null) clean.unit_price = Number(patch.unit_price);
  if (patch.description != null) clean.description = String(patch.description).trim();

  if (mode === "demo") {
    const db = loadDb();
    const item = db.items.find((i) => i.id === itemId);
    if (!item) throw new Error("Item não encontrado.");
    Object.assign(item, clean);
    const order = db.orders.find((o) => o.id === item.order_id);
    if (order) order.updated_at = now;
    saveDb(db);
    emitDemoChange();
    return item;
  }

  const { error } = await supabase.from("service_order_items").update(clean).eq("id", itemId);
  if (error) throw new Error(error.message);
  const { data: item } = await supabase.from("service_order_items").select("order_id").eq("id", itemId).maybeSingle();
  if (item?.order_id) await supabase.from("service_orders").update({ updated_at: now }).eq("id", item.order_id);
}

export async function deleteItem(itemId) {
  await init();
  if (mode === "demo") {
    const db = loadDb();
    const item = db.items.find((i) => i.id === itemId);
    db.items = db.items.filter((i) => i.id !== itemId);
    if (item) {
      const order = db.orders.find((o) => o.id === item.order_id);
      if (order) order.updated_at = new Date().toISOString();
    }
    saveDb(db);
    emitDemoChange();
    return;
  }
  const now = new Date().toISOString();
  const { data: item } = await supabase
    .from("service_order_items")
    .select("order_id")
    .eq("id", itemId)
    .maybeSingle();
  const { error } = await supabase.from("service_order_items").delete().eq("id", itemId);
  if (error) throw new Error(error.message);
  if (item?.order_id) await supabase.from("service_orders").update({ updated_at: now }).eq("id", item.order_id);
}

/* ------------------------------------------------------------------ */
/* Clientes e veículos                                                 */
/* ------------------------------------------------------------------ */

export async function listClients({ search = "" } = {}) {
  await init();
  let clients;
  if (mode === "demo") {
    const db = loadDb();
    clients = [...db.clients]
      .sort((a, b) => String(a.name).localeCompare(String(b.name), "pt-BR"))
      .map((client) => {
        const vehicles = db.vehicles.filter((v) => v.client_id === client.id);
        const orders = db.orders
          .filter((o) => o.client_id === client.id)
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
          .map((o) => {
            const orderItems = db.items.filter((i) => i.order_id === o.id);
            return {
              id: o.id,
              number: o.number,
              status: o.status,
              created_at: o.created_at,
              complaint: o.complaint,
              total: Math.max(0, sumItems(orderItems) - Number(o.discount || 0)),
            };
          });
        return { ...client, vehicles, orders };
      });
  } else {
    const { data, error } = await supabase
      .from("clients")
      .select("*, vehicles(*), service_orders(id, number, status, created_at, complaint, discount, items:service_order_items(qty, unit_price))")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    clients = (data || []).map((client) => ({
      ...client,
      vehicles: client.vehicles || [],
      orders: [...(client.service_orders || [])]
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .map((order) => ({
          id: order.id,
          number: order.number,
          status: order.status,
          created_at: order.created_at,
          complaint: order.complaint,
          total: Math.max(0, sumItems(order.items || []) - Number(order.discount || 0)),
        })),
    }));
  }
  if (search) {
    const needle = normalizeSearch(search);
    clients = clients.filter((client) => {
      const haystack = normalizeSearch(
        [client.name, client.phone, client.notes, ...(client.vehicles || []).flatMap((v) => [v.plate, v.make, v.model, v.year])].join(" "),
      );
      return haystack.includes(needle);
    });
  }
  return clients;
}

export async function saveClient(input) {
  await init();
  const name = String(input?.name || "").trim();
  if (!name) throw new Error("Informe o nome do cliente.");
  const payload = {
    name,
    phone: String(input.phone || "").trim(),
    notes: String(input.notes || "").trim(),
  };

  if (mode === "demo") {
    const db = loadDb();
    const now = new Date().toISOString();
    if (input.id) {
      const client = db.clients.find((c) => c.id === input.id);
      if (!client) throw new Error("Cliente não encontrado.");
      Object.assign(client, payload, { updated_at: now });
      saveDb(db);
      emitDemoChange();
      return client;
    }
    const client = { id: uid(), ...payload, created_at: now, updated_at: now };
    db.clients.push(client);
    saveDb(db);
    emitDemoChange();
    return client;
  }

  if (input.id) {
    const { data, error } = await supabase.from("clients").update(payload).eq("id", input.id).select().single();
    if (error) throw new Error(error.message);
    return data;
  }
  const { data, error } = await supabase
    .from("clients")
    .insert({ ...payload, created_by: getUser()?.id || null })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function saveVehicle(input) {
  await init();
  if (!input?.client_id) throw new Error("Cliente do veículo não informado.");
  const plate = String(input.plate || "").trim().toUpperCase();
  const model = String(input.model || "").trim();
  if (!plate && !model) throw new Error("Informe pelo menos a placa ou o modelo do veículo.");
  const payload = {
    client_id: input.client_id,
    plate,
    make: String(input.make || "").trim(),
    model,
    year: input.year === "" || input.year == null ? null : Number(input.year),
    color: String(input.color || "").trim(),
    notes: String(input.notes || "").trim(),
  };

  if (mode === "demo") {
    const db = loadDb();
    const now = new Date().toISOString();
    if (input.id) {
      const vehicle = db.vehicles.find((v) => v.id === input.id);
      if (!vehicle) throw new Error("Veículo não encontrado.");
      Object.assign(vehicle, payload, { updated_at: now });
      saveDb(db);
      emitDemoChange();
      return vehicle;
    }
    const vehicle = { id: uid(), ...payload, created_at: now, updated_at: now };
    db.vehicles.push(vehicle);
    saveDb(db);
    emitDemoChange();
    return vehicle;
  }

  if (input.id) {
    const { data, error } = await supabase.from("vehicles").update(payload).eq("id", input.id).select().single();
    if (error) throw new Error(error.message);
    return data;
  }
  const { data, error } = await supabase.from("vehicles").insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteClient(id) {
  await init();
  if (!id) throw new Error("Cliente não informado.");

  if (mode === "demo") {
    const db = loadDb();
    const client = db.clients.find((c) => c.id === id);
    if (!client) throw new Error("Cliente não encontrado.");
    const orders = db.orders.filter((order) => order.client_id === id);
    if (orders.length) {
      throw new Error(
        `Este cliente tem ${orders.length} ${orders.length === 1 ? "ordem de serviço" : "ordens de serviço"} e não pode ser excluído. Exclua as OS primeiro.`,
      );
    }
    db.clients = db.clients.filter((c) => c.id !== id);
    db.vehicles = db.vehicles.filter((vehicle) => vehicle.client_id !== id);
    saveDb(db);
    emitDemoChange();
    return;
  }

  const { count, error: countError } = await supabase
    .from("service_orders")
    .select("id", { count: "exact", head: true })
    .eq("client_id", id);
  if (countError) throw new Error(countError.message);
  if (count) {
    throw new Error(
      `Este cliente tem ${count} ${count === 1 ? "ordem de serviço" : "ordens de serviço"} e não pode ser excluído. Exclua as OS primeiro.`,
    );
  }
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteVehicle(id) {
  await init();
  if (!id) throw new Error("Veículo não informado.");

  if (mode === "demo") {
    const db = loadDb();
    const vehicle = db.vehicles.find((v) => v.id === id);
    if (!vehicle) throw new Error("Veículo não encontrado.");
    const orders = db.orders.filter((order) => order.vehicle_id === id);
    if (orders.length) {
      throw new Error(
        `Este veículo está vinculado a ${orders.length} ${orders.length === 1 ? "ordem de serviço" : "ordens de serviço"} e não pode ser excluído.`,
      );
    }
    db.vehicles = db.vehicles.filter((v) => v.id !== id);
    saveDb(db);
    emitDemoChange();
    return;
  }

  const { count, error: countError } = await supabase
    .from("service_orders")
    .select("id", { count: "exact", head: true })
    .eq("vehicle_id", id);
  if (countError) throw new Error(countError.message);
  if (count) {
    throw new Error(
      `Este veículo está vinculado a ${count} ${count === 1 ? "ordem de serviço" : "ordens de serviço"} e não pode ser excluído.`,
    );
  }
  const { error } = await supabase.from("vehicles").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------------ */
/* Catálogo e configurações                                            */
/* ------------------------------------------------------------------ */

export async function listCatalog() {
  await init();
  if (mode === "demo") {
    const db = loadDb();
    return [...db.catalog].sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.name).localeCompare(String(b.name)));
  }
  const { data, error } = await supabase.from("service_catalog").select("*").order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function saveCatalogItem(input) {
  await init();
  const name = String(input?.name || "").trim();
  if (!name) throw new Error("Informe o nome do serviço.");
  const payload = {
    name,
    default_price: Number(input.default_price || 0),
    estimated_minutes: Number(input.estimated_minutes || 0),
    active: input.active !== false,
    position: Number(input.position || 0),
  };
  if (mode === "demo") {
    const db = loadDb();
    if (input.id) {
      const item = db.catalog.find((c) => c.id === input.id);
      if (!item) throw new Error("Serviço não encontrado.");
      Object.assign(item, payload);
      saveDb(db);
      emitDemoChange();
      return item;
    }
    const maxPos = Math.max(0, ...db.catalog.map((c) => Number(c.position || 0)));
    const item = { id: uid(), ...payload, position: payload.position || maxPos + 1, created_at: new Date().toISOString() };
    db.catalog.push(item);
    saveDb(db);
    emitDemoChange();
    return item;
  }
  if (input.id) {
    const { data, error } = await supabase.from("service_catalog").update(payload).eq("id", input.id).select().single();
    if (error) throw new Error(error.message);
    return data;
  }
  const { data, error } = await supabase.from("service_catalog").insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteCatalogItem(id) {
  await init();
  if (mode === "demo") {
    const db = loadDb();
    db.catalog = db.catalog.filter((c) => c.id !== id);
    saveDb(db);
    emitDemoChange();
    return;
  }
  const { error } = await supabase.from("service_catalog").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function getSettings() {
  await init();
  if (mode === "demo") {
    const db = loadDb();
    return { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
  }
  const { data, error } = await supabase.from("settings").select("*").eq("id", true).maybeSingle();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_SETTINGS, ...(data || {}) };
}

export async function saveSettings(input) {
  await init();
  const clean = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    clean[key] = String(input?.[key] ?? DEFAULT_SETTINGS[key] ?? "").trim();
  }
  if (mode === "demo") {
    const db = loadDb();
    db.settings = { ...(db.settings || {}), ...clean };
    saveDb(db);
    emitDemoChange();
    return db.settings;
  }
  const { data, error } = await supabase
    .from("settings")
    .upsert({ id: true, ...clean, updated_at: new Date().toISOString() })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { ...DEFAULT_SETTINGS, ...data };
}

export async function resetDemoData() {
  if (mode !== "demo") throw new Error("A restauração só existe no modo demonstração.");
  const current = loadDb();
  const seeded = seedDb();
  seeded.settings = { ...(current.settings || {}) };
  seeded.catalog = [...(current.catalog || [])];
  saveDb(seeded);
  emitDemoChange();
}

export async function wipeDemoData() {
  if (mode !== "demo") throw new Error("A limpeza só existe no modo demonstração.");
  const db = loadDb();
  db.clients = [];
  db.vehicles = [];
  db.orders = [];
  db.items = [];
  saveDb(db);
  emitDemoChange();
}

/* ------------------------------------------------------------------ */
/* Tempo real                                                          */
/* ------------------------------------------------------------------ */

export function subscribeRealtime(callback) {
  const cleanups = [];
  if (mode === "demo") {
    try {
      demoChannel ||= new BroadcastChannel("santana-os-rt");
      const handler = () => callback();
      demoChannel.addEventListener("message", handler);
      cleanups.push(() => demoChannel.removeEventListener("message", handler));
    } catch {
      /* sem BroadcastChannel */
    }
    const storageHandler = (event) => {
      if (!event.key || event.key.startsWith("santana.")) callback();
    };
    window.addEventListener("storage", storageHandler);
    cleanups.push(() => window.removeEventListener("storage", storageHandler));
  } else if (supabase) {
    const channel = supabase
      .channel(`santana-rt-${Math.random().toString(36).slice(2, 9)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "service_orders" }, () => callback())
      .on("postgres_changes", { event: "*", schema: "public", table: "service_order_items" }, () => callback())
      .on("postgres_changes", { event: "*", schema: "public", table: "clients" }, () => callback())
      .on("postgres_changes", { event: "*", schema: "public", table: "vehicles" }, () => callback())
      .subscribe();
    cleanups.push(() => supabase.removeChannel(channel));
  }
  return () => cleanups.forEach((fn) => fn());
}

/* ------------------------------------------------------------------ */
/* Exportação CSV                                                      */
/* ------------------------------------------------------------------ */

export async function exportClientsCsv() {
  const clients = await listClients();
  const rows = [
    ["Nome", "Telefone", "Observações", "Veículos", "Cadastrado em"],
    ...clients.map((client) => [
      client.name,
      client.phone,
      client.notes,
      (client.vehicles || []).map((v) => [v.plate, v.make, v.model, v.year].filter(Boolean).join(" ")).join(" | "),
      client.created_at ? new Date(client.created_at).toLocaleDateString("pt-BR") : "",
    ]),
  ];
  downloadCsv(`santana-clientes-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}

export async function exportOrdersCsv() {
  const orders = await listOrders();
  const rows = [
    ["Número", "Status", "Cliente", "Telefone", "Veículo", "Placa", "Reclamação", "Itens", "Subtotal", "Desconto", "Total", "Criada em", "Concluída em", "Entregue em"],
    ...orders.map((order) => [
      order.number,
      statusMeta(order.status).label,
      order.client?.name || "",
      order.client?.phone || "",
      [order.vehicle?.make, order.vehicle?.model, order.vehicle?.year].filter(Boolean).join(" "),
      order.vehicle?.plate || "",
      order.complaint || "",
      (order.items || []).map((item) => `${item.done ? "[x]" : "[ ]"} ${item.description}`).join(" | "),
      order.totals.subtotal.toFixed(2).replace(".", ","),
      order.totals.discount.toFixed(2).replace(".", ","),
      order.totals.total.toFixed(2).replace(".", ","),
      order.created_at ? new Date(order.created_at).toLocaleString("pt-BR") : "",
      order.completed_at ? new Date(order.completed_at).toLocaleString("pt-BR") : "",
      order.delivered_at ? new Date(order.delivered_at).toLocaleString("pt-BR") : "",
    ]),
  ];
  downloadCsv(`santana-ordens-${new Date().toISOString().slice(0, 10)}.csv`, rows);
}

export { sumItems };
