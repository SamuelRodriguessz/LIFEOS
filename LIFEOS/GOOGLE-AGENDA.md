# Conectar o LifeOS ao Google Agenda

Leva uns 15 minutos e só precisa ser feito uma vez. Você cria uma "credencial" na sua própria conta Google que autoriza o LifeOS a criar e ler eventos da sua agenda. Nenhum dado passa por servidores de terceiros: o navegador fala direto com o Google.

## O que a sincronização faz

Vale para as tarefas de **hoje e dos próximos 7 dias** (dá pra mudar em `daysAhead`, no `js/gcal-config.js`):

| Você faz | Acontece |
| --- | --- |
| Cria uma tarefa com horário no LifeOS | Vira um evento de 30 min na agenda, com a cor da prioridade |
| Conclui a tarefa | O evento ganha "✓" no título e fica cinza |
| Exclui a tarefa | O evento é apagado |
| Muda o horário ou o título do evento no Google | A tarefa é atualizada |
| Apaga o evento no Google | A tarefa é apagada |
| Já tem compromissos nesses dias na agenda | Eles aparecem nas Tarefas com a etiqueta **Agenda** |
| Conclui ou exclui um compromisso da Agenda no LifeOS | Só muda no LifeOS: o evento original não é alterado |

A sincronização roda ao abrir a página, a cada mudança e a cada 5 minutos enquanto o LifeOS estiver aberto. Tarefas sem horário (como as criadas pelo atalho do Dashboard) não vão para a agenda.

## Passo 1 · Criar o projeto no Google Cloud

1. Acesse **https://console.cloud.google.com** com a conta Google da sua agenda.
2. No topo, clique no seletor de projetos e depois em **Novo projeto**. Dê o nome **LifeOS** e clique em **Criar**. Confira se o projeto LifeOS ficou selecionado.

## Passo 2 · Ativar a API do Google Agenda

1. No menu, vá em **APIs e serviços → Biblioteca**.
2. Pesquise **Google Calendar API**, abra e clique em **Ativar**.

## Passo 3 · Configurar a tela de permissão

1. Vá em **APIs e serviços → Tela de permissão OAuth** (em algumas contas aparece como **Google Auth Platform**) e clique em **Começar**.
2. Nome do app: **LifeOS**. E-mail de suporte: o seu. Avance.
3. Público: **Externo**. Avance, informe seu e-mail de contato e conclua.
4. Em **Público** (ou **Usuários de teste**), clique em **Adicionar usuários** e adicione **o seu próprio Gmail**. Sem isso o Google bloqueia o login.

## Passo 4 · Criar o ID do cliente

1. Vá em **Clientes** (ou **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**).
2. Tipo de aplicativo: **Aplicativo da Web**. Nome: **LifeOS**.
3. Em **Origens JavaScript autorizadas**, clique em **Adicionar URI** e digite exatamente:
   ```
   http://localhost:8080
   ```
   Sem barra no final. Deixe "URIs de redirecionamento" em branco.
4. Clique em **Criar** e copie o **ID do cliente**. Ele termina em `.apps.googleusercontent.com`.

## Passo 5 · Colar o ID no LifeOS

1. Abra o arquivo `js/gcal-config.js` com o Bloco de Notas.
2. Cole o ID entre as aspas:
   ```js
   clientId: '1234567890-abc123.apps.googleusercontent.com',
   ```
3. Salve.

## Passo 6 · Conectar

1. Dê dois cliques em **`iniciar.bat`**. Uma janela preta abre (deixe-a aberta) e o LifeOS abre no navegador em `http://localhost:8080`.
2. Vá em **Tarefas** e clique em **Conectar Google Agenda**.
3. Escolha sua conta. O Google vai avisar que **"o Google não verificou este app"**. É normal, porque o app é seu e está em modo de teste. Clique em **Avançado → Acessar LifeOS** e permita o acesso à agenda.

Pronto. A barra passa a mostrar "Sincronizado com o Google Agenda às 14:32".

## Bom saber

- **Sempre abra pelo `iniciar.bat`** quando quiser a sincronização. Com dois cliques no `index.html` o LifeOS funciona, mas o login do Google não.
- **Os dados ficam por endereço.** O LifeOS aberto em `http://localhost:8080` guarda as tarefas separado do LifeOS aberto direto pelo arquivo. Escolha um jeito e use sempre ele.
- **A conexão dura 1 hora.** Depois disso, o primeiro clique na página renova sozinho. Se o navegador bloquear a janelinha do Google, permita pop-ups para `localhost` ou clique em **Reconectar**.
- **Desconectar:** botão **Desconectar** na barra do Google Agenda. Para remover o acesso de vez, vá em https://myaccount.google.com/permissions e remova o LifeOS.
- Para usar outra agenda em vez da principal, troque `calendarId` em `js/gcal-config.js` pelo ID dela (fica em Configurações da agenda → Integrar agenda).

## Se der erro

| Mensagem | O que fazer |
| --- | --- |
| "Acesso bloqueado" ou `access_denied` | Adicione seu Gmail em Usuários de teste (Passo 3, item 4) |
| `origin_mismatch` ou "origem não autorizada" | Confira se a origem é exatamente `http://localhost:8080` e espere 5 minutos para o Google aplicar |
| "O login do Google foi fechado ou bloqueado" | Permita pop-ups para `localhost` no navegador e clique em Conectar de novo |
| "Não foi possível usar a porta 8080" | O LifeOS já está aberto em outra janela preta. Use aquela ou feche e abra de novo |
| A barra diz para abrir pelo `iniciar.bat` | Você abriu o `index.html` direto. Feche e use o `iniciar.bat` |
