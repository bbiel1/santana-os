# Santana OS

Aplicativo web (PWA) para a **Mecânica Santana** registrar ordens de serviço, acompanhar o checklist de serviços/peças e gerar a OS em PDF para baixar ou enviar ao cliente.

Feito para usar no celular e no tablet do pai, com a mesma conta sincronizada pelo Supabase. Também funciona em **modo demonstração**, sem criar conta nenhuma, com dados de exemplo salvos no próprio navegador.

---

## 1. Como testar agora (modo demonstração)

O app usa módulos JavaScript, então **não funciona abrindo o arquivo HTML com dois cliques**: o navegador bloqueia esse tipo de arquivo em `file://`. Use o atalho da pasta ou um servidor local.

### No Windows

1. Dê dois cliques em **`iniciar-local.bat`**.
2. O navegador abre em `http://localhost:8765/login.html`.
3. Clique em **Entrar na demonstração**.
4. Navegue pelo painel, abra uma OS, marque itens do checklist, crie uma OS nova, cadastre um cliente e gere o PDF.

Mantenha a janela preta do servidor aberta enquanto estiver testando; feche-a para encerrar.

### Manualmente

```powershell
cd "C:\Users\Gabriel\OneDrive\Desktop\site pai oficina"
python -m http.server 8765
```

Depois abra `http://localhost:8765/login.html`.

Também é possível entrar digitando qualquer e-mail e uma senha com 4 ou mais caracteres. Os dados de demonstração ficam em `localStorage` e não vão para a nuvem. Depois do deploy, o acesso normal passa a ser pelo endereço do Netlify.

---

## 2. O que já está pronto

- Login compartilhado (modo demonstração ou Supabase Auth).
- Painel com busca, filtros e progresso de cada OS.
- Criação de OS com cliente existente ou novo, veículo, pedido, diagnóstico, km, combustível, desconto e itens.
- Catálogo de serviços com preço sugerido e tempo estimado.
- Checklist com marcação de item feito, quem marcou e quando.
- Alteração de status: aberta, em andamento, aguardando peça, concluída, entregue e cancelada.
- PDF A4 com logo, dados da oficina, cliente, veículo, checklist, totais, observações e assinaturas.
- Compartilhamento do PDF pelo menu nativo do celular (quando suportado) ou download.
- Resumo da OS para enviar no WhatsApp.
- Cadastro de clientes e veículos com histórico de ordens.
- Consulta de placa opcional: preenche marca, modelo, ano e cor a partir da placa (precisa da nuvem e de uma chave do provedor).
- Configurações da oficina, catálogo, conta, conexão com a nuvem e exportação CSV.
- PWA instalável com ícone próprio e página de “sem conexão”.

---

## 3. Configurar o Supabase (nuvem)

O plano gratuito do Supabase é suficiente para a oficina. O projeto pode ser pausado após alguns dias sem uso; basta reativar no painel.

### 3.1 Criar o projeto

1. Acesse [supabase.com](https://supabase.com) e crie uma conta.
2. Crie um projeto novo (região **South America (São Paulo)** se estiver disponível).
3. Guarde a senha do banco que o Supabase pedir.

### 3.2 Criar as tabelas

1. No painel do Supabase, abra **SQL Editor**.
2. Copie todo o conteúdo de `supabase/schema.sql` e execute.
3. (Opcional) Execute `supabase/seed.sql` para recriar configurações e catálogo iniciais.
4. Se precisar reaplicar apenas as permissões, execute `supabase/policies.sql`.
5. Se você já tinha o schema antes da consulta de placa, execute também `supabase/plate_cache.sql`.

O schema cria:

- `profiles` — usuários e permissões (admin/mecânico).
- `clients`, `vehicles` — clientes e veículos.
- `service_orders`, `service_order_items` — ordens e checklist.
- `service_catalog` — catálogo de serviços.
- `settings` — dados da oficina usados no PDF.
- `os_counters` — numeração `OS-2026-0001`.
- Políticas de RLS, triggers e realtime.

### 3.3 Criar o usuário do seu pai

1. Abra **Authentication → Users → Add user**.
2. Cadastre o e-mail e a senha dele. **Não** use “convidar por e-mail” se a oficina não tiver e-mail configurado; crie o usuário direto com senha.
3. O primeiro usuário criado vira **admin** automaticamente.
4. Em **Authentication → Providers → Email**, desative **Enable sign ups** para ninguém criar conta sozinho.
5. Depois do primeiro login, ajuste o nome exibido no PDF em **Configurações → Conta → Seu nome**.

> **Importante:** mantenha o cadastro público desativado. Todo usuário autenticado com perfil ativo entra como membro da oficina e consegue ver os dados. O app não tem tela de “criar conta”; novos usuários devem ser criados por você em **Authentication → Users**.

> Para criar um segundo usuário (você, por exemplo), repita o processo. Ele entra como **mecânico**. Se precisar torná-lo admin, altere o campo `role` na tabela `profiles` pelo Table Editor.

### 3.4 Conectar o app

1. No Supabase, abra **Project Settings → API**.
2. Copie a **Project URL** e a chave **anon / public**.
3. No app, abra `login.html` e clique em **Conectar à nuvem**.
4. Cole a URL e a chave anon. **Nunca** use a chave `service_role`.
5. Salve, faça login com o usuário criado e pronto: os dados agora sincronizam.
6. Depois do deploy, volte em **Authentication → URL Configuration** e ajuste **Site URL** e **Redirect URLs** para o endereço do Netlify (ex.: `https://santana-os.netlify.app` e `https://santana-os.netlify.app/login.html`). Sem isso, o link de recuperação de senha pode abrir o endereço errado.

A conexão fica salva no navegador. Para trocar de projeto, use **Configurações → Nuvem**.

> A chave anon é pública por natureza. A proteção real vem das políticas de RLS do arquivo `policies.sql`/`schema.sql`.

---

## 4. Publicar de graça no Netlify

O app é 100% estático (HTML, CSS e JavaScript), sem build.

### Opção A — arrastar a pasta

1. Acesse [app.netlify.com](https://app.netlify.com).
2. Arraste a pasta do projeto para a área de deploy.
3. O Netlify gera um endereço `https://algum-nome.netlify.app`.
4. Abra o endereço, conecte o Supabase e faça login.

### Opção B — conectar um repositório

1. Suba a pasta para um repositório no GitHub (não é necessário build).
2. No Netlify: **Add new site → Import an existing project**.
3. Build command: vazio. Publish directory: `.` (raiz).
4. Faça o deploy.

### Domínio próprio (opcional)

Se a oficina já tem domínio, é possível apontar um subdomínio (ex.: `os.mecanicasantana.com.br`) para o Netlify em **Domain settings**. O HTTPS é automático.

### Alternativa já publicada — GitHub Pages

O projeto também está publicado em **https://bbiel1.github.io/santana-os/** usando o repositório [bbiel1/santana-os](https://github.com/bbiel1/santana-os). Para atualizar:

1. Faça as alterações na pasta local.
2. Rode `git add -A`, `git commit -m "descrição"` e `git push`.
3. O GitHub Pages reconstrua o site automaticamente em alguns minutos.

---

## 5. Instalar no celular/tablet

1. Abra o endereço publicado no **Chrome** (Android) ou **Safari** (iPhone/iPad).
2. Android: menu **⋮ → Instalar aplicativo** (ou “Adicionar à tela inicial”).
3. iPhone/iPad: botão **Compartilhar → Adicionar à Tela de Início**.
4. O app abre em tela cheia, com ícone próprio.

O service worker guarda o app no aparelho. Em modo nuvem, as ordens precisam de internet para sincronizar. Em modo demonstração, os dados locais continuam funcionando offline.

---

## 6. Estrutura do projeto

```text
site pai oficina/
├─ iniciar-local.bat        Atalho para testar no Windows
├─ index.html              Painel
├─ login.html              Entrada / conexão com a nuvem
├─ nova-os.html            Criação de OS
├─ os.html                 Detalhe da OS (checklist, PDF, status)
├─ clientes.html           Clientes e veículos
├─ config.html             Configurações
├─ offline.html            Página de fallback offline
├─ manifest.webmanifest    Manifesto PWA
├─ sw.js                   Service worker
├─ netlify.toml            Configuração de deploy e cabeçalhos
├─ css/styles.css          Design system completo
├─ js/
│  ├─ config.js            Credenciais e padrões
│  ├─ utils.js             Ícones, formatação, modais, toasts
│  ├─ store.js             Camada de dados (demo + Supabase)
│  ├─ app.js               Shell, sessão e navegação
│  ├─ plate.js             Consulta de placa pela Edge Function
│  ├─ pdf.js               Geração e compartilhamento do PDF
│  ├─ logo-data.js         Logo embutida no PDF
│  ├─ pages/               Módulos de cada página
│  └─ vendor/              jsPDF e Supabase (locais)
├─ assets/                 Logo e ícones
└─ supabase/
   ├─ schema.sql           Instalação completa
   ├─ policies.sql         Apenas RLS/permissões
   ├─ seed.sql             Dados iniciais de produção
   ├─ plate_cache.sql      Cache da consulta de placa (migração)
   └─ functions/
      └─ consulta-placa/
         └─ index.ts      Edge Function da consulta de placa
```

Bibliotecas locais em `js/vendor/`: jsPDF 2.x e Supabase JS 2.x. A fonte Inter é carregada do Google Fonts; offline o app usa a fonte do sistema.

---

## 7. Rotina de uso sugerida

1. **Cadastrar o cliente e o veículo** na primeira visita.
2. **Criar a OS** com o pedido do cliente e os itens previstos.
3. Durante o serviço, **marcar cada item** conforme for concluído.
4. Se faltar peça, mudar o status para **Aguardando peça**.
5. Ao terminar, mudar para **Concluída** e gerar o **PDF**.
6. Enviar o PDF ou o resumo no **WhatsApp** do cliente.
7. Na entrega, mudar para **Entregue**.

O app mostra no painel quantas OS estão em andamento, aguardando peça, prontas e entregues no mês.

---

## 8. Cuidados e limitações

- **Não há edição offline com sincronização posterior.** Em modo nuvem, é preciso internet para salvar. O modo demonstração é local.
- **PDF:** no Android/Chrome o botão “Compartilhar” abre o menu nativo. No iPhone/iPad, dependendo da versão do Safari, o PDF pode ser baixado em vez de compartilhado.
- **Exclusões:** só o usuário **admin** pode excluir clientes, veículos, ordens e serviços do catálogo. Cliente ou veículo com OS vinculada não é excluído, para não perder o histórico; exclua as OS antes.
- **Permissões:** os dados da oficina e o catálogo só podem ser alterados pelo **admin**. Mecânicos veem essas telas em modo somente leitura.
- **Senhas:** a recuperação de senha usa o e-mail configurado no Supabase. Se o pai não usar e-mail, o admin pode redefinir a senha pelo painel do Supabase.
- **Projeto gratuito do Supabase:** pode pausar após dias sem uso. Reative no painel e o app volta a sincronizar.
- **Backup:** use **Configurações → Dados** para exportar clientes e ordens em CSV. Guarde uma cópia de vez em quando.
- **Preços do catálogo:** começam zerados em produção. Abra **Configurações → Catálogo** e preencha os valores da oficina.
- **Consulta de placa:** é opcional e usa créditos pagos do provedor (as primeiras consultas são grátis). Se a API falhar, estiver sem saldo ou a função não estiver publicada, o cadastro manual do veículo continua funcionando normalmente. A chave fica só no segredo da Edge Function, nunca no navegador.

---

## 9. Problemas comuns

**“E-mail ou senha incorretos”**
Confira se o usuário foi criado em **Authentication → Users** e se a senha está correta. O cadastro público fica desativado, então não existe “criar conta” na tela de login em modo nuvem.

**“Não consegui carregar seu perfil”**
O `supabase/schema.sql` não foi executado ou o trigger de criação de perfil não rodou. Execute o schema novamente e crie o usuário depois dele.

**A nuvem não conecta**
Confira a URL (deve terminar em `.supabase.co`) e a chave **anon/public**. Teste a internet. Em Configurações → Nuvem é possível desconectar e voltar ao modo demonstração.

**O app abre desatualizado**
O service worker pode estar servindo uma versão antiga. Recarregue com `Ctrl + F5` ou limpe os dados do site. Em produção, ao publicar uma versão nova, altere a constante `VERSION` em `sw.js`.

**O PDF não gera**
Verifique se `js/vendor/jspdf.umd.min.js` foi publicado junto com o site. A página `os.html` carrega essa biblioteca antes do módulo da página.

**O PDF fica sem a logo**
Confirme que `js/logo-data.js` e `assets/logo.png` estão no deploy. A logo do PDF é embutida em base64 justamente para funcionar offline.

---

## 10. Dados de demonstração

- E-mail: `demo@mecanicasantana.com.br`
- Senha: `santana123`
- Chave local: `santana.demo.v1`
- Sessão demo: `santana.demo.session.v1`
- Configuração da nuvem: `santana.cloud.v1`

Em **Configurações → Dados** há botões para restaurar os exemplos ou limpar todas as movimentações do modo demonstração.

---

## 11. Consulta de placa (opcional)

Quando o app está conectado à nuvem, aparece o botão **Buscar dados pela placa** no cadastro de veículo (em **Nova OS** e em **Clientes → Adicionar veículo**). Ele preenche marca, modelo, ano e cor — e mostra FIPE, município/UF e indício de roubo quando o provedor retorna esses dados.

A consulta passa por uma **Edge Function do Supabase**, então a chave do provedor não fica exposta no site. O resultado fica em cache por 30 dias (placa não encontrada: 1 dia), para não cobrar a mesma placa de novo.

### 11.1 Criar a conta no provedor

1. Crie uma conta em [consultadeplaca.net](https://consultadeplaca.net/desenvolvedores).
2. Ative a API e gere uma chave `cdp_live_...` com o escopo `lookups`.
3. As primeiras 20 consultas são grátis; depois, R$ 0,07 por placa nova e R$ 0,05 para repetir a mesma placa em até 30 dias.
4. Para testar sem gastar, use a placa `TST0001` (funciona com chave de teste `cdp_test_...` ou de produção).

> O provedor só devolve dados do veículo. Nome, CPF e endereço do proprietário não são retornados.

### 11.2 Criar o cache no banco

Se você já tinha rodado o `schema.sql` antes desta versão, execute `supabase/plate_cache.sql` no **SQL Editor**. Em uma instalação nova, o `schema.sql` já cria a tabela `plate_lookups`.

### 11.3 Publicar a Edge Function

**Opção A — pelo painel do Supabase**

1. Abra **Edge Functions → Deploy a new function**.
2. Nome: `consulta-placa`.
3. Cole o conteúdo de `supabase/functions/consulta-placa/index.ts`.
4. Faça o deploy (a verificação de JWT deve ficar ligada, que é o padrão).
5. Em **Edge Functions → Secrets**, adicione `CDP_API_KEY` com a chave `cdp_live_...`.

**Opção B — pela CLI**

```powershell
supabase login
supabase link --project-ref SEU_PROJECT_REF
supabase secrets set CDP_API_KEY=cdp_live_sua_chave
supabase functions deploy consulta-placa
```

### 11.4 Testar

1. Abra o app publicado e entre com a conta da oficina.
2. Vá em **Nova OS → Novo veículo** ou **Clientes → Adicionar veículo**.
3. Digite `TST0001` e toque em **Buscar dados pela placa**.
4. Confira se os campos foram preenchidos. Depois teste uma placa real.
5. Repetir a mesma placa dentro do cache não faz nova consulta.

### 11.5 Problemas comuns

- **“Consulta de placa não configurada”** — falta o segredo `CDP_API_KEY` na Edge Function.
- **“A chave da API de placa está inválida/expirada”** — gere outra chave no painel do provedor e atualize o segredo.
- **“Sem saldo”** — recarregue o saldo no painel do provedor.
- **“Serviço indisponível”** — o provedor pode estar fora do ar; tente de novo. Consulta que falha não é cobrada.
- **Erro de região/IP** — o provedor pode bloquear o IP da função. Confira as regiões e IPs permitidos no painel do provedor.
- **A função não foi encontrada** — confira se o nome é exatamente `consulta-placa` e se o deploy terminou.
