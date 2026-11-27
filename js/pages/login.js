import * as Store from "../store.js";
import { clearCloudConfig, isCloudConfigured, readCloudConfig, saveCloudConfig } from "../config.js";
import {
  escapeHtml,
  icon,
  openModal,
  safeNextUrl,
  setBusy,
  showFieldError,
  toast,
} from "../utils.js";

const DEMO_EMAIL = "demo@mecanicasantana.com.br";
const DEMO_PASSWORD = "santana123";

// O link de recuperação do Supabase chega no hash da URL. Precisamos ler
// antes do Store.init(), porque o cliente remove o token da URL ao iniciar.
const recoveryLink = readRecoveryLink();

function readRecoveryLink() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const query = new URLSearchParams(location.search);
  const error = hash.get("error_description") || query.get("error_description") || hash.get("error") || "";
  const type = hash.get("type") || query.get("type") || "";
  return {
    present: type === "recovery" || Boolean(error),
    active: type === "recovery" && !error,
    error,
  };
}

function recoveryErrorMessage(raw) {
  if (/expired|invalid|otp|access_denied/i.test(raw)) {
    return "O link de recuperação expirou ou já foi usado. Peça um novo link em “Esqueci minha senha”.";
  }
  return "Não foi possível abrir o link de recuperação. Peça um novo link.";
}

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const form = document.getElementById("loginForm");
const submit = document.getElementById("loginSubmit");
const errorBox = document.getElementById("loginError");
const demoNote = document.getElementById("demoNote");
const demoBox = document.getElementById("demoBox");
const demoButton = document.getElementById("demoButton");
const help = document.getElementById("loginHelp");

function hydrateIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    const name = el.dataset.icon;
    const hasText = el.textContent.trim().length > 0 || el.querySelector("svg");
    if (hasText) el.insertAdjacentHTML("afterbegin", icon(name, 18));
    else el.innerHTML = icon(name, 18);
  });
}

function showError(message) {
  errorBox.innerHTML = `${icon("alert-circle", 16)}<span>${escapeHtml(message)}</span>`;
  errorBox.classList.add("is-visible");
}

function clearError() {
  errorBox.classList.remove("is-visible");
  errorBox.innerHTML = "";
}

function redirectAfterLogin() {
  location.replace(safeNextUrl("index.html"));
}

async function boot() {
  hydrateIcons();
  try {
    await Store.init();
  } catch (error) {
    if (recoveryLink.present) history.replaceState(null, "", location.pathname);
    showError(error.message || "Não foi possível iniciar o app.");
    return;
  }

  // O token de recuperação já foi consumido pelo Supabase; limpa a URL.
  if (recoveryLink.present) history.replaceState(null, "", location.pathname);

  if (Store.getUser() && !recoveryLink.active) {
    redirectAfterLogin();
    return;
  }

  const mode = Store.getMode();
  const cloudError = Store.getCloudError();
  document.body.classList.toggle("is-demo", mode === "demo");
  document.body.classList.toggle("is-cloud", mode === "cloud");

  if (mode === "demo") {
    demoNote.classList.remove("hidden");
    demoBox.classList.remove("hidden");
    if (!emailInput.value) emailInput.value = DEMO_EMAIL;
    if (!passwordInput.value) passwordInput.value = DEMO_PASSWORD;
  } else {
    demoNote.classList.add("hidden");
    demoBox.classList.add("hidden");
    emailInput.value = "";
    passwordInput.value = "";
  }

  if (cloudError) {
    showError(cloudError);
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "btn btn-ghost btn-sm";
    reset.innerHTML = `${icon("cloud-off", 15)} Voltar ao modo demonstração`;
    reset.style.marginTop = "4px";
    reset.addEventListener("click", () => {
      clearCloudConfig();
      location.reload();
    });
    errorBox.appendChild(reset);
  }

  if (recoveryLink.error) {
    showError(recoveryErrorMessage(recoveryLink.error));
  }

  if (mode === "cloud") {
    help.innerHTML = `<button type="button" id="forgotButton">Esqueci minha senha</button><span aria-hidden="true"> · </span><button type="button" id="connectButton">Configurar nuvem</button>`;
    bindHelpButtons();
  }

  if (recoveryLink.active) {
    if (mode === "cloud" && Store.getUser()) {
      openPasswordRecovery();
      return;
    }
    showError(
      mode === "cloud"
        ? "Não consegui validar o link de recuperação. Ele pode ter expirado; peça um novo link."
        : "Este link de recuperação precisa ser aberto no endereço do app que está conectado à nuvem. Configure a nuvem neste navegador e peça um novo link.",
    );
  }
}

async function doLogin(email, password) {
  clearError();
  if (!email || !email.includes("@")) {
    showFieldError(emailInput, "Informe um e-mail válido.");
    emailInput.focus();
    return;
  }
  if (!password) {
    showFieldError(passwordInput, "Informe a senha.");
    passwordInput.focus();
    return;
  }
  setBusy(submit, true, "Entrando…");
  try {
    await Store.signIn(email, password);
    redirectAfterLogin();
  } catch (error) {
    showError(error.message || "Não foi possível entrar.");
    setBusy(submit, false);
  }
}

function openPasswordRecovery() {
  const accountEmail = Store.getUser()?.email || "";

  openModal({
    title: "Criar nova senha",
    subtitle: accountEmail ? `Link confirmado para ${accountEmail}.` : "Link de recuperação confirmado.",
    size: "sm",
    closable: false,
    body: `
      <form class="form-grid" id="recoveryForm" novalidate>
        <div class="field full">
          <label for="recoveryPassword">Nova senha</label>
          <div class="password-wrap">
            <input class="input" id="recoveryPassword" type="password" autocomplete="new-password" minlength="6" placeholder="Mínimo de 6 caracteres" required />
            <button class="password-toggle" id="recoveryToggle" type="button" aria-label="Mostrar senha">${icon("eye", 18)}</button>
          </div>
        </div>
        <div class="field full">
          <label for="recoveryConfirm">Repita a nova senha</label>
          <input class="input" id="recoveryConfirm" type="password" autocomplete="new-password" minlength="6" placeholder="Repita a nova senha" required />
        </div>
        <div class="login-error" id="recoveryError" role="alert"></div>
      </form>
      <p class="field-hint" style="margin-top:10px">Depois de salvar, entre novamente com a nova senha. Ela vale para todos os aparelhos.</p>`,
    footer: `
      <button class="btn btn-ghost" type="button" data-later>Agora não</button>
      <button class="btn btn-primary" type="button" data-save>${icon("check", 17)} Salvar nova senha</button>`,
    onMount(root, close) {
      const password = root.querySelector("#recoveryPassword");
      const confirmation = root.querySelector("#recoveryConfirm");
      const error = root.querySelector("#recoveryError");
      const save = root.querySelector("[data-save]");
      const later = root.querySelector("[data-later]");
      const toggle = root.querySelector("#recoveryToggle");

      const showRecoveryError = (message) => {
        error.innerHTML = `${icon("alert-circle", 16)}<span>${escapeHtml(message)}</span>`;
        error.classList.add("is-visible");
      };
      const clearRecoveryError = () => {
        error.classList.remove("is-visible");
        error.innerHTML = "";
      };

      toggle.addEventListener("click", () => {
        const showing = password.type === "text";
        password.type = showing ? "password" : "text";
        toggle.innerHTML = icon(showing ? "eye" : "eye-off", 18);
        toggle.setAttribute("aria-label", showing ? "Mostrar senha" : "Ocultar senha");
      });

      const submitRecovery = async () => {
        clearRecoveryError();
        if (password.value.length < 6) {
          showRecoveryError("A senha precisa ter pelo menos 6 caracteres.");
          password.focus();
          return;
        }
        if (password.value !== confirmation.value) {
          showRecoveryError("As duas senhas precisam ser iguais.");
          confirmation.focus();
          return;
        }
        setBusy(save, true, "Salvando…");
        later.disabled = true;
        try {
          await Store.changePassword(password.value);
          await Store.signOut();
          close();
          clearError();
          emailInput.value = accountEmail;
          passwordInput.value = "";
          toast("Senha atualizada. Entre com a nova senha.", "success", 7000);
          setTimeout(() => passwordInput.focus(), 260);
        } catch (err) {
          setBusy(save, false);
          later.disabled = false;
          showRecoveryError(err.message || "Não foi possível salvar a nova senha.");
        }
      };

      save.addEventListener("click", submitRecovery);
      root.querySelector("#recoveryForm").addEventListener("submit", (event) => {
        event.preventDefault();
        submitRecovery();
      });
      later.addEventListener("click", async () => {
        await Store.signOut();
        close();
        clearError();
        toast("Você saiu. Entre com sua senha ou peça um novo link.", "info");
      });
    },
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  doLogin(emailInput.value.trim(), passwordInput.value);
});

demoButton.addEventListener("click", async () => {
  emailInput.value = DEMO_EMAIL;
  passwordInput.value = DEMO_PASSWORD;
  await doLogin(DEMO_EMAIL, DEMO_PASSWORD);
});

document.getElementById("passwordToggle").addEventListener("click", (event) => {
  const button = event.currentTarget;
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  button.innerHTML = icon(showing ? "eye" : "eye-off", 18);
  button.setAttribute("aria-label", showing ? "Mostrar senha" : "Ocultar senha");
});

function bindHelpButtons() {
  document.getElementById("forgotButton")?.addEventListener("click", () => {
    if (Store.getMode() === "demo") {
      toast("No modo demonstração a senha é livre. Use o botão “Entrar na demonstração”.", "info");
      return;
    }
    const email = emailInput.value.trim();
    if (!email.includes("@")) {
      showFieldError(emailInput, "Digite seu e-mail para receber o link de recuperação.");
      emailInput.focus();
      return;
    }
    Store.resetPassword(email)
      .then(() => toast("Enviamos um link de recuperação para o seu e-mail.", "success", 6000))
      .catch((error) => showError(error.message));
  });

  document.getElementById("connectButton")?.addEventListener("click", openCloudSetup);
}

function openCloudSetup() {
  const current = readCloudConfig();
  const isCloud = isCloudConfigured();
  openModal({
    title: isCloud ? "Conexão com a nuvem" : "Conectar ao Supabase",
    subtitle: "A mesma conta no celular, tablet e computador",
    size: "md",
    body: `
      <div class="cloud-status ${isCloud ? "cloud" : ""}">
        <span class="cloud-icon">${icon(isCloud ? "cloud" : "database", 20)}</span>
        <div>
          <strong>${isCloud ? "Nuvem configurada" : "Modo demonstração ativo"}</strong>
          <p>${isCloud ? "O app está usando o projeto Supabase abaixo." : "Sem a nuvem, os dados ficam apenas neste navegador. É ótimo para testar, mas não sincroniza entre aparelhos."}</p>
        </div>
      </div>
      <form id="cloudForm" class="form-grid" novalidate>
        <div class="field full">
          <label for="cloudUrl">URL do projeto</label>
          <input class="input" id="cloudUrl" name="url" type="url" placeholder="https://seu-projeto.supabase.co" value="${escapeHtml(current.url)}" />
          <small class="field-hint">Project Settings → API → Project URL</small>
        </div>
        <div class="field full">
          <label for="cloudKey">Chave anon / public</label>
          <input class="input" id="cloudKey" name="anonKey" type="text" placeholder="eyJhbGciOi…" value="${escapeHtml(current.anonKey)}" autocomplete="off" spellcheck="false" />
          <small class="field-hint">Use somente a chave pública (anon). Nunca a service_role.</small>
        </div>
      </form>
      <ol class="cloud-steps">
        <li>Crie um projeto grátis em <strong>supabase.com</strong>.</li>
        <li>Abra o <strong>SQL Editor</strong> e execute o arquivo <code>supabase/schema.sql</code> do projeto.</li>
        <li>Crie seu usuário em <strong>Authentication → Users</strong> (o cadastro público deve ficar desativado).</li>
        <li>Cole a URL e a chave anon acima e entre com esse usuário.</li>
      </ol>`,
    footer: `
      ${isCloud ? `<button class="btn btn-danger-ghost" type="button" data-disconnect>${icon("cloud-off", 17)} Desconectar</button>` : ""}
      <button class="btn btn-ghost" type="button" data-cancel>Cancelar</button>
      <button class="btn btn-primary" type="button" data-save>${icon("cloud", 17)} Salvar conexão</button>`,
    onMount(root, close) {
      root.querySelector("[data-cancel]").addEventListener("click", close);
      root.querySelector("[data-disconnect]")?.addEventListener("click", () => {
        clearCloudConfig();
        location.reload();
      });
      root.querySelector("[data-save]").addEventListener("click", () => {
        const url = root.querySelector("#cloudUrl").value.trim().replace(/\/+$/, "");
        const anonKey = root.querySelector("#cloudKey").value.trim();
        if (!/^https:\/\/.+\.supabase\.co$/i.test(url)) {
          showFieldError(root.querySelector("#cloudUrl"), "Use a URL do projeto, no formato https://xxxx.supabase.co.");
          return;
        }
        if (anonKey.length < 40) {
          showFieldError(root.querySelector("#cloudKey"), "Cole a chave anon/public completa.");
          return;
        }
        saveCloudConfig(url, anonKey);
        localStorage.removeItem("santana.demo.session.v1");
        location.reload();
      });
    },
  });
}

bindHelpButtons();
boot();
