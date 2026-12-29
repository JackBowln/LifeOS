# Integrações: matriz de estado

Implementados sem conta externa: arquivo ICS (Fase 3) consulta de livros pelo Open Library por ISBN (Fase 4) e letras de música pela LRCLIB (Fase 5, ADR-092). As duas consultas são feitas sem credencial, direto do navegador. Todas as outras integrações estão como "aguardando configuração" e aparecem assim em Configurações. Esta matriz é o contrato de honestidade do projeto: o app nunca deve afirmar que uma integração funciona sem teste real.

Colunas da matriz (conforme a especificação, seção 16):

- **Implementada**: código existe no repositório.
- **Testada com fixture/mock**: testes de contrato ou de adaptador com dados sanitizados.
- **Testada real**: smoke test com credencial real, executado pelo usuário.
- **Requer configuração**: o que o usuário precisa fazer, sem colar segredos no chat.
- **Limitação**: restrições conhecidas.

| Integração                           | Fase  | Implementada                                  | Fixture                                                      | Real | Requer configuração                                                            | Limitação conhecida                                                                                                                            |
| ------------------------------------ | ----- | --------------------------------------------- | ------------------------------------------------------------ | ---- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Firebase Auth (Google, e-mail)       | 1     | Sim (cliente e backend)                       | Sim (emulador)                                               | Não  | Projeto criado; provedores e domínio autorizado a confirmar                    | Google sem teste real; Blaze só com autorização                                                                                                |
| Sign in with Apple                   | 1     | Não (botão desativado)                        | Não                                                          | Não  | Apple Developer Program (pago) e configuração no console                       | Indisponível até configuração real; exibido como desativado                                                                                    |
| Firestore e Storage                  | 1 / 4 | Regras, backend de espaços e anexos (ADR-063) | Sim (emulador, 115 testes)                                   | Não  | Projeto Firebase e região europeia escolhida                                   | Região é difícil de alterar depois                                                                                                             |
| Arquivo ICS (exportar e importar)    | 3     | Sim (`core/calendar/ics`)                     | Sim (unitário, 7 testes)                                     | Não  | Nenhuma                                                                        | Importação só pré-visualiza, não grava; sem sincronização                                                                                      |
| Google Calendar                      | 3     | Sim (`syncGoogleCalendar`)                    | Sim (unitário e E2E, com resposta de exemplo)                | Não  | Cliente OAuth e dois segredos (passos abaixo)                                  | Só leitura da agenda principal; nunca testado no serviço real (ADR-142)                                                                        |
| iCloud Calendar (CalDAV)             | 3     | Sim (`syncICloudCalendar`)                    | Sim (unitário e E2E, com resposta de exemplo)                | Não  | Chave de cifra no Secret Manager (passos abaixo) e senha de app de cada pessoa | Só leitura; nunca testado no serviço real (ADR-143)                                                                                            |
| Gmail (leitura e rascunhos)          | 7     | Sim (`gmailMessages`, `createGmailDraft`)     | Sim (unitário e E2E, com resposta de exemplo)                | Não  | Cliente OAuth e três segredos (passos abaixo)                                  | O LifeOS não envia, mas a permissão do Google para rascunhos também permite enviar; escopos restritos; nunca testado no serviço real (ADR-147) |
| GitHub                               | 7     | Sim (`githubOverview`)                        | Sim (unitário e E2E, com resposta de exemplo)                | Não  | OAuth App e três segredos (passos abaixo)                                      | O LifeOS só lê, mas a permissão do GitHub também dá escrita; nunca testado no serviço real (ADR-146)                                           |
| Assistente (Gemini, Google Cloud)    | 7     | Sim (`askAssistant`, `searchByMeaning`)       | Sim (servidor nos emuladores e E2E, com resposta de exemplo) | Não  | API ativa, papel na conta de serviço e orçamento (passos abaixo)               | Até US$ 5 por mês e 30 usos por pessoa por dia; nunca testado no serviço real (ADR-150)                                                        |
| Servidor MCP                         | 7     | Sim (`mcp`, com acessos em Configurações)     | Sim (cliente MCP real nos emuladores e E2E)                  | Não  | Publicar quatro funções e ligar a tela (passos abaixo)                         | Sem OAuth nem limite de chamadas por acesso; nunca testado com o Claude (ADR-149)                                                              |
| Importação/exportação de coleções    | 4     | Sim (`core/organization`)                     | Sim (unitário: CSV, JSON, MD)                                | N/A  | Nenhuma                                                                        | CSV, JSON e Markdown; XLSX pendente (biblioteca não escolhida)                                                                                 |
| Discogs                              | 4     | Sim (`discogsSearch`)                         | Sim (unitário e E2E, com resposta de exemplo)                | Não  | Conta conectada em Configurações; chave do aplicativo no Secret Manager        | Atribuição com link em cada item; 60 consultas por minuto; nunca testado no serviço real (ADR-114)                                             |
| Open Library (ISBN)                  | 4     | Sim (`core/catalog`)                          | Sim (unitário e E2E)                                         | Não  | Nenhuma                                                                        | Cobertura irregular; sem teste contra o serviço real nesta versão                                                                              |
| LRCLIB (letras)                      | 5     | Sim (`core/music/lrclib`)                     | Sim (unitário e E2E)                                         | Não  | Nenhuma                                                                        | Não informa a licença das letras: o texto não é gravado. Lido uma vez no serviço real, fora do app                                             |
| Leitor de código de barras (câmera)  | 4     | Sim (`BarcodeScanner`)                        | Sim (validação GS1)                                          | Não  | Nenhuma; depende de `BarcodeDetector` no navegador                             | Não testada com câmera real; digitação manual sempre disponível                                                                                |
| Open Library                         | 4     | Não                                           | Não                                                          | Não  | Nenhuma                                                                        | Cobertura variável                                                                                                                             |
| Spotify                              | 5     | Não                                           | Não                                                          | Não  | Elegibilidade e app em modo de desenvolvimento                                 | Desde fev/2026, a conta dona do app precisa de Premium; até 5 usuários autorizados (ADR-049)                                                   |
| ListenBrainz                         | 5     | Não                                           | Sim (contratos e funções)                                    | Não  | Nenhuma: só o nome de usuário público (sem chave)                              | Escutas públicas por padrão (CC0); histórico por páginas (ADR-052)                                                                             |
| Mapas (OpenStreetMap, tiles)         | 3     | Sim (`core/maps/PlacesMap.vue`)               | Sim (E2E, com quadros simulados)                             | Não  | Nenhuma além da chave de rotas, que liga a tela                                | Atribuição sempre visível; a política proíbe baixar mapas para uso sem internet (ADR-144)                                                      |
| Endereços e rotas (openrouteservice) | 3     | Sim (`searchPlaces`, `travelTime`)            | Sim (unitário e E2E, com resposta de exemplo)                | Não  | Chave gratuita no Secret Manager (passos abaixo)                               | Sem trânsito nem transporte público; 2.000 rotas e 3.000 buscas por dia, somando todas as pessoas (ADR-144)                                    |
| Extensão do Chrome (captura)         | 7     | Sim (`extension/`)                            | Sim (unitário e E2E, com a extensão carregada)               | Não  | Gerar o pacote e carregar no Chrome (passos abaixo)                            | Instalação local, sem atualização automática; login só com e-mail e senha (ADR-148)                                                            |
| E-mail (Resend)                      | 3     | Sim (cardápio, convites e resumo diário)      | Sim (unitário, regras e E2E, sem envio real)                 | Não  | Domínio verificado no Resend (passos abaixo)                                   | 100 e-mails por dia no plano gratuito, somando todas as pessoas (ADR-145)                                                                      |
| Firebase Cloud Messaging (push)      | 3     | Não                                           | Não                                                          | Não  | VAPID key e permissão do navegador                                             | iOS exige PWA instalado; fallback in-app e e-mail (LIFE-113)                                                                                   |

Nota (Fase 3): o planejador e os avisos rodam no navegador, sobre os dados já carregados. Não chamam serviço externo.

Nota: Cloud Functions (`functions/`) de espaços e convites estão implementadas e testadas no emulador. Não estão implantadas no projeto real (exige plano Blaze, decisão do usuário).

Nota: a confirmação de conta e a troca de senha saem pelo próprio Firebase. O convite pode ser copiado ou, com o e-mail ligado, enviado pelo Resend.

Nota: a integração de Firebase Hosting está configurada em `firebase.json` apenas para desenvolvimento; nenhum deploy foi feito.

## Segredos do backend (ADR-046)

- Tokens e chaves de integração ficam no Secret Manager do projeto (declarados em `functions/src/infrastructure/integrations.ts`): `DISCOGS_TOKEN`, `DISCOGS_CONSUMER_KEY`, `DISCOGS_CONSUMER_SECRET`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `ICLOUD_CREDENTIAL_KEY`, `OPENROUTESERVICE_API_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CREDENTIAL_KEY`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_CREDENTIAL_KEY` e `RESEND_API_KEY`. Last.fm está fora (ADR-049).
- As funções de conexão recebem só os quatro segredos de Spotify e Discogs (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `DISCOGS_CONSUMER_KEY`, `DISCOGS_CONSUMER_SECRET`). `RESEND_API_KEY` é usado por `sendCasaMenu` (ADR-101), `sendInviteEmail` e `sendDailyDigests` (ADR-145). `DISCOGS_TOKEN` está declarado, mas nenhuma função o usa ainda.
- Para criar um valor: `firebase functions:secrets:set NOME`. Espaços e quebras de linha nas pontas são ignorados (LIFE-115). Nunca colocar o valor em arquivo versionado nem em variável `VITE_`.
- Uma função só recebe um segredo se listá-lo na opção `secrets`. Enquanto o valor não existir, a função que o usa não é publicada; as outras são, se publicadas pelo nome (ADR-151).
- Os nomes ficam documentados como comentário em `apps/web/.env.example`. Um teste confere que a lista e o arquivo batem e que nenhum nome começa com `VITE_`.
- Spotify (ADR-062), ListenBrainz e Discogs (ADR-114) chamam o serviço. O Discogs usa o token da conta conectada, não o `DISCOGS_TOKEN`.
- Spotify: leitura da faixa atual e dos recentes, controles de reprodução (pedidos à parte) e renovação de token no backend. Escopos: `user-read-currently-playing`, `user-read-recently-played` e, para controle, `user-modify-playback-state`. Conexões feitas antes do ADR-062 têm só o escopo de histórico: reconectar para liberar a leitura da faixa atual. Não testado contra a API real nesta sessão.

## Conexões por conta: rotas de retorno (ADR-047)

- ListenBrainz (ADR-050) não tem rota de retorno: a conexão é pelo nome de usuário público, sem OAuth. Funções `connectListenBrainz` e `listenBrainzRecent`, sem segredo.
- Spotify, Discogs, Google Calendar, GitHub e Gmail têm rota de retorno em `/integracoes/{provider}/callback`. A conexão começa em Configurações, em "Contas conectadas".
- Retornos cobertos por teste: origem fora da lista (recusada), estado de outro usuário, autorização expirada, reutilização, troca que falha, retorno incompleto e recusa do usuário.
- **Estado real:** nada foi testado contra os serviços, porque não há credenciais. Antes de liberar, é preciso criar os apps nos três serviços, cadastrar as rotas de retorno, criar os segredos e fazer uma conexão real em cada um.
- Enquanto os segredos não existirem, o botão responde que a integração não está configurada, e nada é gravado.
- Rotas de retorno cadastradas: `http://127.0.0.1:5173/integracoes/{provider}/callback` (desenvolvimento) e `https://life-os-c856a.web.app/integracoes/{provider}/callback` (produção). Spotify não aceita `localhost`.

## Google Calendar: como ligar (ADR-142)

Passos do dono do projeto. Nenhum valor vai para o repositório nem para o chat.

1. No [Google Cloud Console](https://console.cloud.google.com/), no projeto `life-os-c856a`, ative a **Google Calendar API**.
2. Em **Google Auth Platform**, configure a tela de consentimento como **Externo** e adicione só o escopo `https://www.googleapis.com/auth/calendar.events.owned.readonly`.
3. Mude o estado de publicação para **Em produção**. Em **Teste**, o Google encerra o acesso a cada 7 dias, e seria preciso reconectar toda semana. Sem a verificação do Google, aparece um aviso de app não verificado ao conectar.
4. Crie um cliente OAuth do tipo **Aplicativo da Web** com estes URIs de redirecionamento:
   - `https://life-os-c856a.web.app/integracoes/google-calendar/callback`
   - `https://life-os-c856a.firebaseapp.com/integracoes/google-calendar/callback`
   - `http://127.0.0.1:5173/integracoes/google-calendar/callback`, para desenvolvimento
5. Guarde os dois valores com `firebase functions:secrets:set GOOGLE_CALENDAR_CLIENT_ID` e `firebase functions:secrets:set GOOGLE_CALENDAR_CLIENT_SECRET`.
6. Publique as regras do Firestore, depois as funções `startGoogleCalendarAuth`, `completeGoogleCalendarAuth`, `syncGoogleCalendar` e `disconnectIntegration`.
7. Por último, gere o site com `VITE_GOOGLE_CALENDAR=true` e publique.

Até o passo 5, um `firebase deploy --only functions` sem nomes falha por falta dos segredos: publique as funções pelo nome.

## iCloud: como ligar (ADR-143)

Passos do dono do projeto.

1. Crie a chave de cifra. O comando a gera e guarda sem mostrar o valor: `openssl rand -base64 32 | firebase functions:secrets:set ICLOUD_CREDENTIAL_KEY --data-file -`
2. Publique as regras do Firestore, depois as funções `connectICloud`, `syncICloudCalendar` e `disconnectIntegration`.
3. Por último, gere o site com `VITE_ICLOUD_CALENDAR=true` e publique.

Não troque a chave sem necessidade: quem já conectou terá de informar a senha de app outra vez.

Cada pessoa cria a própria senha de app em [account.apple.com](https://account.apple.com), em "Início de sessão e segurança", e a digita em Configurações, Conexões. É preciso ter a autenticação de dois fatores ativa. Trocar a senha principal da Apple revoga todas as senhas de app.

## Mapas e tempo de deslocamento: como ligar (ADR-144)

Passos do dono do projeto. O plano Standard do openrouteservice é gratuito.

1. Crie uma conta em [account.heigit.org](https://account.heigit.org/signup) e copie a chave. Os termos permitem uma conta por pessoa.
2. Guarde a chave: `firebase functions:secrets:set OPENROUTESERVICE_API_KEY`
3. Publique as regras do Firestore, depois as funções `searchPlaces` e `travelTime`.
4. Por último, gere o site com `VITE_MAPS=true` e publique.
5. Confira com um endereço real: salve dois locais, calcule o tempo e abra o mapa.

**Privacidade:** o openrouteservice recebe o texto do endereço e as coordenadas, a partir do servidor, sem o nome do local nem a conta. Os [termos](https://account.heigit.org/info/tos) proíbem transmitir dados pessoais. Um endereço residencial sozinho não diz de quem é, mas a decisão de buscá-lo é de quem usa. O OpenStreetMap recebe o IP e a região de quem abre o mapa, só depois do toque em "Ver no mapa" ou "Mapa e tempos".

## E-mails: como ligar (ADR-145)

Passos do dono do projeto. O segredo `RESEND_API_KEY` já existe.

1. No [Resend](https://resend.com/domains), adicione o seu domínio e crie no provedor de DNS os registros que ele mostrar. Espere o estado "Verified".
2. Crie `functions/.env.life-os-c856a` (fora do Git) com `MAIL_FROM=LifeOS <avisos@seu-dominio>`. Sem isso, o Resend só entrega ao dono da conta.
3. Publique as regras do Firestore.
4. Publique as funções `sendCasaMenu`, `sendInviteEmail` e `sendDailyDigests`. A última cria uma rotina no Cloud Scheduler. O Google dá 3 grátis por conta de faturamento e cobra US$ 0,10 por mês por rotina a mais.
5. Por último, gere o site com `VITE_EMAIL=true` e publique.
6. Confira com contas reais: envie um convite, ligue o resumo em Configurações, em E-mails, e veja se chega na hora escolhida.

**Atenção:** ao publicar `sendCasaMenu`, o cardápio deixa de ir a todos os membros e passa a ir só a quem o ligou em Configurações, em E-mails. Publique o site junto, para que as pessoas possam ligar.

**Privacidade:** o Resend recebe o endereço de quem recebe e o texto. O resumo leva só contagens, sem títulos. O convite leva o e-mail de quem convidou, o papel e o link.

## GitHub: como ligar (ADR-146)

Passos do dono do projeto. Não há custo.

1. No GitHub, abra Settings, Developer settings, OAuth apps e [New OAuth App](https://github.com/settings/applications/new). Não crie um **GitHub App**: ele não tem a permissão `repo`, e o LifeOS recusa a conexão.
2. Em "Homepage URL", use `https://life-os-c856a.web.app`. Em "Authorization callback URL", cadastre os três endereços:
   - `https://life-os-c856a.web.app/integracoes/github/callback`
   - `https://life-os-c856a.firebaseapp.com/integracoes/github/callback`
   - `http://127.0.0.1:5173/integracoes/github/callback`, para desenvolvimento
3. Deixe "Expire user access tokens" ligado e "Enable Device Flow" desligado. Registre o aplicativo e gere um "client secret".
4. Guarde os dois valores com `firebase functions:secrets:set GITHUB_CLIENT_ID` e `firebase functions:secrets:set GITHUB_CLIENT_SECRET`.
5. Crie a chave de cifra. O comando a gera e guarda sem mostrar o valor: `openssl rand -base64 32 | firebase functions:secrets:set GITHUB_CREDENTIAL_KEY --data-file -`
6. Publique as regras do Firestore. Sem elas, quem adicionar o cartão do GitHub ao Hoje não consegue mais gravar preferências.
7. Publique as funções `startGitHubAuth`, `completeGitHubAuth`, `githubRepositories`, `saveGitHubRepositories`, `githubOverview` e `disconnectGitHub`.
8. Por último, gere o site com `VITE_GITHUB=true` e publique.
9. Confira com uma conta real: conecte, escolha um repositório, compare a lista com a do GitHub, desconecte e veja se o LifeOS saiu de [Authorized OAuth Apps](https://github.com/settings/applications).

**Atenção:** a permissão pedida (`repo`) também permite escrever nos repositórios. O LifeOS só lê, mas quem obtivesse o token e a chave de cifra poderia escrever. Não troque a chave sem necessidade: quem já conectou terá de conectar de novo.

**Organizações:** as novas bloqueiam OAuth Apps por padrão. Para ver repositórios privados delas, um dono da organização precisa aprovar o LifeOS.

## Gmail: como ligar (ADR-147)

Passos do dono do projeto. Não há custo para uso pessoal. Nenhum valor vai para o repositório nem para o chat.

1. No [Google Cloud Console](https://console.cloud.google.com/), no projeto `life-os-c856a`, ative a **Gmail API**.
2. Em **Google Auth Platform**, com a tela de consentimento como **Externo**, adicione os escopos `https://www.googleapis.com/auth/gmail.readonly` e `https://www.googleapis.com/auth/gmail.compose`.
3. Mantenha o estado de publicação **Em produção**. Em **Teste**, o Google encerra o acesso a cada 7 dias.
4. Crie um cliente OAuth do tipo **Aplicativo da Web** com estes URIs de redirecionamento:
   - `https://life-os-c856a.web.app/integracoes/gmail/callback`
   - `https://life-os-c856a.firebaseapp.com/integracoes/gmail/callback`
   - `http://127.0.0.1:5173/integracoes/gmail/callback`, para desenvolvimento
5. Guarde os dois valores com `firebase functions:secrets:set GMAIL_CLIENT_ID` e `firebase functions:secrets:set GMAIL_CLIENT_SECRET`.
6. Crie a chave de cifra. O comando a gera e guarda sem mostrar o valor: `openssl rand -base64 32 | firebase functions:secrets:set GMAIL_CREDENTIAL_KEY --data-file -`
7. Publique as funções `startGmailAuth`, `completeGmailAuth`, `gmailMessages`, `gmailMessage`, `createGmailDraft` e `disconnectGmail`. Publique junto `disconnectIntegration`: sem a versão nova, desconectar o Google Calendar também derruba o Gmail.
8. Por último, gere o site com `VITE_GMAIL=true` e publique. As regras do Firestore não mudam.
9. Confira com uma conta real: conecte, abra uma mensagem, crie um rascunho, veja se ele está em Rascunhos e não em Enviados, e desconecte.

**Escopos restritos:** o Google classifica os dois como restritos. Uso pessoal, com poucas pessoas que o dono conhece, dispensa a [verificação](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification), mas mostra o aviso de app não verificado e aceita até 100 usuários em toda a vida do projeto. Abrir a outras pessoas exige verificação e uma avaliação de segurança a cada 12 meses.

**Privacidade:** as mensagens passam pelo servidor a cada leitura e não são guardadas. Nenhuma IA as recebe.

## Extensão do Chrome: como instalar (ADR-148)

Passos para cada computador. Não há custo, segredo nem publicação na loja.

1. Confira se `apps/web/.env` tem os valores `VITE_FIREBASE_*` do projeto real e `VITE_USE_FIREBASE_EMULATORS=false`.
2. Gere o pacote com `pnpm build:extension`. Ele fica em `extension/dist`.
3. No Chrome, abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e escolha a pasta `extension/dist`. Não mova nem apague essa pasta: o Chrome lê a extensão dali, e mudar o caminho desfaz o login.
5. No menu de extensões da barra, fixe **LifeOS: capturar página**.

**Usar:** em qualquer site, selecione um trecho se quiser e clique no ícone.

- **Conferir e salvar no LifeOS** abre a Caixa de entrada preenchida. Para guardar, toque em Capturar ou aperte Enter. Usa a conta aberta no site, inclusive com Google. Só funciona depois de publicar o site com esta versão.
- **Salvar** grava sem sair da página. Antes, entre na extensão com e-mail e senha. Quem só usa o Google define uma senha em Configurações, no LifeOS.

**Atualizar:** gere o pacote de novo e clique em recarregar no cartão da extensão, em `chrome://extensions`.

**Privacidade:** a extensão só lê a página quando você clica nela. **Sair** encerra a sessão guardada na extensão.

## Servidor MCP: como ligar (ADR-149)

Passos do dono do projeto. Não há segredo novo, e as regras do Firestore não mudam. As funções usam a cota do plano Blaze já ativo.

1. Publique as funções: `firebase deploy --only functions:lifeos:mcp,functions:lifeos:createMcpAccess,functions:lifeos:listMcpAccess,functions:lifeos:revokeMcpAccess`
2. Por último, gere o site com `VITE_MCP=true` e publique.
3. No LifeOS, abra Configurações, em **Assistentes de IA**, e toque em **Novo acesso**. Escolha um nome, os espaços e só as permissões necessárias. Copie o token: ele aparece uma vez.
4. Conecte o assistente:
   - **Claude Code:** rode no terminal o comando que a tela mostra. O token fica no histórico do terminal e na configuração do Claude Code.
   - **claude.ai e app do Claude:** em Customize, Connectors, escolha **Add custom connector**, cole o endereço, escolha chave de API no cabeçalho `Authorization` e cole o token.
5. Confira: peça "liste meus espaços do LifeOS" e veja se o **Último uso** do acesso mudou em Configurações. Depois, revogue um acesso de teste e veja se o assistente deixa de responder.

**Atenção:** quem tiver o token usa o acesso até ele ser revogado ou vencer. Se ele vazar, revogue e crie outro.

**Privacidade:** o que o assistente lê sai do LifeOS e vai para a empresa dele. Em espaços compartilhados, isso inclui o que outras pessoas escreveram. Um registro pode trazer texto que tente dar ordens ao assistente: mantenha a confirmação de ferramentas ligada nos assistentes que também acessam outros serviços.

## Assistente: como ligar (ADR-150)

Passos do dono do projeto. Não há chave para criar, e as regras do Firestore não mudam. **A API é paga por uso**: o servidor para de chamar a IA ao chegar ao teto do mês.

1. Ative a API: abra <https://console.cloud.google.com/apis/library/aiplatform.googleapis.com?project=life-os-c856a> e toque em **Ativar**. Deu certo quando a página mostrar a API como ativada.
2. Dê acesso às funções: em <https://console.cloud.google.com/iam-admin/iam?project=life-os-c856a>, edite a conta que termina em `-compute@developer.gserviceaccount.com` e adicione o papel **Agent Platform User** (`roles/aiplatform.user`). Deu certo quando o papel aparecer na linha dela.
3. Defina o orçamento: no arquivo `functions/.env.life-os-c856a` (fora do Git; crie se não existir), acrescente a linha `ASSISTANT_MONTHLY_USD=5`. Um valor menor vale; acima de 5, o servidor usa 5.
4. Publique as funções: `firebase deploy --only functions:lifeos:assistantOverview,functions:lifeos:saveAssistantSettings,functions:lifeos:authorizeAssistantSpace,functions:lifeos:askAssistant,functions:lifeos:searchByMeaning,functions:lifeos:assistantConversation,functions:lifeos:deleteAssistantConversation,functions:lifeos:resolveAssistantCapture`
5. Por último, gere o site com `VITE_ASSISTANT=true` e publique. Repita no mesmo comando as variáveis dos recursos que já estão ligados (`VITE_GITHUB`, `VITE_MAPS` e outras): sem elas, o site novo sai com esses recursos desligados.
6. Confira: abra **Assistente de IA**, toque em **Ligar o assistente** e pergunte sobre uma tarefa que existe. A resposta deve mostrar a tarefa em **De onde veio**. Se aparecer "O serviço de IA não respondeu", reveja os passos 1 e 2: o papel pode levar alguns minutos para valer.

**Espaço compartilhado:** só o dono dele autoriza, na página do Assistente, em **Dados e permissões**. Combine antes com os outros membros: o que eles escreveram ali poderá ir para o Google.

**Desligar:** apague a linha do passo 3 e repita o passo 4. O servidor recusa toda pergunta sem orçamento.

**Privacidade:** a pergunta, a conversa e os registros que servem para responder vão para o Google, processados na União Europeia. Com a busca por significado ligada, vai o texto de todos os registros permitidos. O Google não treina modelos com eles, mas pode guardar pedidos para detectar abuso, por prazo que a documentação não informa.
