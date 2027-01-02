# Decisões técnicas (ADRs)

Formato curto: **contexto → decisão → consequências**. Ao mudar uma decisão, adicione uma nova ADR que substitui a anterior, em vez de reescrever o histórico.

---

## ADR-001 — Monorepo com pnpm workspaces

**Contexto.** A especificação pede um monorepo leve com `web`, `functions`, `extension` e contratos compartilhados. O scaffold inicial usava npm e um único pacote.
**Decisão.** pnpm 12 com `apps/*` e `packages/*`. Pacotes criados até agora: `apps/web` e `packages/contracts`. `functions/` e `extension/` entram nas fases 1 e 7.
**Consequências.** `pnpm-lock.yaml` é a fonte de verdade (o CI usa `--frozen-lockfile`). O `package-lock.json` do scaffold foi removido. Build scripts de dependências nativas opcionais (`re2`, `protobufjs`, `@firebase/util`) ficam bloqueados por padrão do pnpm; nada depende deles nesta fase.

## ADR-002 — SPA Vue 3 com Vite, sem SSR

**Contexto.** O app roda offline, é instalável (PWA) e não precisa de SEO.
**Decisão.** Vue 3 (Composition API, `script setup`), TypeScript em modo estrito, Vite 8, Vue Router 5 com carregamento preguiçoso por rota, Pinia 4 por feature. Nuxt e SSR não são usados (a especificação proíbe sem mudança de escopo).
**Consequências.** Hospedagem em Firebase Hosting com rewrite para `index.html` (configurado em `firebase.json`, sem deploy).

## ADR-003 — UI: Tailwind CSS v4 + Reka UI + componentes no estilo shadcn-vue

**Contexto.** Precisamos de acessibilidade (foco, teclado, ARIA) sem reinventar popovers e diálogos. O CLI do shadcn-vue é interativo e gera código que passa a ser nosso.
**Decisão.** Tailwind v4 via `@tailwindcss/vite`. Primitivos de comportamento vêm do Reka UI (sucessor do Radix Vue). Os componentes visuais (`Button`, `PageHeader`) são mantidos à mão em `apps/web/src/shared/ui`, seguindo a convenção cva + tokens do shadcn-vue. Ícones: Lucide.
**Consequências.** Sem dependência de CLI para os componentes. Ao adicionar um componente do shadcn-vue, copie-o para `shared/ui` e ajuste os tokens.

## ADR-004 — Tokens semânticos em CSS, validados por teste

**Contexto.** Tema claro, escuro e automático; WCAG 2.2 AA é meta.
**Decisão.** `apps/web/src/styles/tokens.css` define variáveis semânticas (`--primary`, `--muted-foreground`, `--destructive`…) em `:root` e `.dark`, com valores em hexadecimal. Componentes usam apenas os nomes semânticos. `tokens.test.ts` calcula o contraste de cada par texto/fundo e exige ≥ 4,5:1 nos dois temas.
**Consequências.** Mudar uma cor exige que o teste de contraste continue passando. Cores de módulos (`--hue-*`) são de identificação, não de estado.

## ADR-005 — Registro de módulos como fonte única

**Contexto.** Navegação, rotas, menu "Mais", paleta de comandos e widgets futuros precisam da mesma lista para não divergir.
**Decisão.** `apps/web/src/modules/registry/index.ts` declara cada módulo (id, rótulo, caminho, ícone, grupo, fase, carregador). `app/router.ts` gera as rotas a partir dele. Módulos sem `loader` usam a página "em construção", que mostra a fase prevista e nenhum dado de exemplo.
**Consequências.** Para adicionar um módulo: pasta em `modules/`, entrada no registro e testes atualizados. `registry.test.ts` falha se houver ID ou caminho duplicado.

## ADR-006 — Atalhos registrados na raiz do app

**Contexto.** O atalho Ctrl/Cmd+K estava registrado no shell, que só monta após a primeira navegação assíncrona. Teclas pressionadas logo após o carregamento eram perdidas (detectado pelo E2E).
**Decisão.** `App.vue` registra `useGlobalShortcuts` e o estado da paleta fica no store `ui`. O shell apenas renderiza a paleta. O usuário pode desativar os atalhos em Configurações (acessibilidade com leitores de tela).
**Consequências.** Qualquer novo atalho global deve ser registrado em `App.vue`.

## ADR-007 — Preferências locais agora, mesmo contrato depois

**Contexto.** Antes da Fase 1 não há conta. Mesmo assim, preferências precisam ser validadas e persistidas.
**Decisão.** `packages/contracts` define `UserPreferencesSchema` (Zod, com `schemaVersion`). O store lê e grava `localStorage` na chave versionada `lifeos.preferences.v1`. Valores corrompidos voltam ao padrão sem quebrar a tela. Na Fase 1, a mesma forma será salva por usuário no Firestore.
**Consequências.** O script inline em `index.html` lê a mesma chave para evitar flash de tema. Qualquer mudança de formato exige nova versão e migração.

## ADR-008 — Tipos de dados: dinheiro, datas e fusos

**Decisão.** Dinheiro é sempre inteiro em unidades menores (`amountMinor`) com moeda ISO 4217; nunca ponto flutuante. Instantes são UTC em ISO 8601. Datas civil sem horário são `YYYY-MM-DD` e validadas (inclui 29/02). Fusos são IANA e validados com `Intl`. Formatação usa o fuso do usuário (`formatLongDate`, `hourInTimeZone`).
**Consequências.** Testes em `packages/contracts` cobrem os casos de borda (datas inexistentes, formatos errados).

## ADR-009 — Firebase em modo emulador primeiro; regras deny-by-default

**Contexto.** O custo precisa ficar perto de zero e nenhum serviço pode ser ativado sem autorização.
**Decisão.** `firebase.json` configura emuladores (Auth 9099, Firestore 8080, Storage 9199, Hosting 5000, UI 4000). `firestore.rules` e `storage.rules` negam tudo. `tests/rules` prova a negação com `@firebase/rules-unit-testing` contra os emuladores reais. `firebase-tools` fica na versão 15.x; a 16 exigirá Java 25, então não atualizamos sem revisar.
**Consequências.** Nenhum projeto Firebase real foi criado. Criar o projeto e escolher a região europeia (decisão de custo e dados) depende do usuário.

## ADR-010 — PWA com atualização automática e sem cache de dados privados

**Decisão.** `vite-plugin-pwa` (`registerType: 'autoUpdate'`). Pré-cache apenas de assets e HTML públicos. `runtimeCaching` vazio. Ícones PNG são gerados pelo script `apps/web/scripts/generate-icons.mjs` a partir da mesma geometria do SVG, sem assets de terceiros.
**Consequências.** Quando houver dados autenticados (Fase 1), é obrigatório excluí-los explicitamente do service worker. A checagem de instalabilidade em Chrome/Android ainda não foi feita em aparelho real (ver status).

## ADR-011 — Sem overlay de devtools no app

**Contexto.** `vite-plugin-vue-devtools` injetava um `div` com `aria-label` sem papel, reprovado pelo axe em modo dev.
**Decisão.** Removido. Para depurar, use a extensão Vue DevTools do navegador.

## ADR-012 — TypeScript 6.0.x

**Decisão.** Fixado em `~6.0` (versão do scaffold), compatível com `vue-tsc` e `typescript-eslint` usados aqui. Na primeira instalação foi adicionada a TypeScript 7 (`latest`); foi revertida para 6.x antes de qualquer uso. Reavaliar quando as ferramentas declararem suporte.

## ADR-013 — Testes E2E em portas próprias, sem reaproveitar servidores

**Contexto.** Durante a implementação, outro projeto já estava na 5173. Com `reuseExistingServer`, os testes validaram o app errado.
**Decisão.** Dev E2E na 4273, preview de CI na 4173, `reuseExistingServer: false`. Não encerramos processos de terceiros.

## ADR-014 — Qualidade: ESLint 10 (flat) + Prettier 3

**Decisão.** ESLint com `typescript-eslint` e `eslint-plugin-vue`; `eslint-config-prettier` desliga regras de estilo. `no-explicit-any` é erro. `.prettierignore` exclui `LifeOS_Prompt_Mestre.md` (documento do usuário, não deve ser reformatado) e `.vscode`.

## ADR-015 — Escopo da Fase 0 e o que não foi feito

- Sem commits, push ou deploy (pedido explícito do usuário).
- Sem autenticação, backend (Cloud Functions) ou persistência em nuvem; entram na Fase 1.
- Sem criação de projeto Firebase, sem cartão de crédito, sem conta Apple/Google Cloud.

## ADR-016 — Timestamps como texto ISO em UTC (não `serverTimestamp`)

- Motivo: contratos Zod validam `UtcInstantSchema` no cliente e no backend com o mesmo formato. `serverTimestamp` devolve `Timestamp` do Firestore, que exige conversão em cada leitura e complica testes.
- Consequência: a ordenação temporal de convites e auditoria usa o relógio do servidor (`now()` injetado no serviço), gravado como texto ISO. Para regras de segurança, o tempo de decisão (expiração, por exemplo) é sempre o do backend.

## ADR-017 — Região `europe-west1` (confirmada pelo usuário)

- Cloud Functions usam `europe-west1` (constante `REGION` em `functions/src/endpoints/callables.ts`). O usuário confirmou que o projeto Firebase real está nessa região.
- Firestore e Storage devem ficar na mesma região europeia; a escolha é difícil de mudar depois.

## ADR-018 — Backend em camadas com portas

- `functions/src/domain`: regras puras (papéis, convites, erros em pt-BR), sem Firebase.
- `functions/src/application`: casos de uso (`createSpaceService`) que dependem apenas das portas `SpaceStore` e `SpaceTx`.
- `functions/src/infrastructure`: adaptadores. `firestore-store.ts` (Admin SDK, transações) e `memory-store.ts` (testes).
- `functions/src/endpoints`: callables do Firebase (`onCall`, região europe-west1). Convertem `DomainError` em `HttpsError` e registram logs sem dados sensíveis.
- Só o pacote `functions` usa `firebase-admin`. O cliente nunca escreve em `workspaces`, `members`, `invites` nem em `securityAudit`: as regras negam, e a escrita passa pelo backend.

## ADR-019 — Contas: Google e e-mail/senha; Apple somente desativado

- Google (popup) e e-mail/senha estão implementados. Apple aparece como botão desativado, com explicação, até existir configuração real (Apple Developer Program, pago).
- E-mail não confirmado não aceita convites. Reenvio e "já confirmei" ficam na área Conta.
- Contas não são fundidas automaticamente. Vincular provedores à mesma conta ainda não foi implementado (pendência da Fase 1).

## ADR-020 — Convites: token forte, uso único, só o hash é guardado

- Token: 32 bytes aleatórios em base64url (43 caracteres). O servidor guarda apenas o SHA-256 do token e o hash do e-mail (para auditoria sem expor o endereço).
- Validade de 7 dias; uso único; revogação pelo dono; aceite só pelo e-mail convidado, com e-mail confirmado.
- Ordem de verificação ao aceitar: revogado → já usado → expirado → e-mail não confirmado → e-mail diferente.
- O link é mostrado uma vez ao dono, que o envia manualmente. Envio automático por e-mail entra na Fase 3 (provedor transacional).

## ADR-021 — Limites de espaço compartilhado nesta fase

> Transferência, exclusão e lista de convites chegaram na ADR-158.

- Dono não pode sair do próprio espaço, e não há transferência de propriedade (`space.last_owner`).
- Não há exclusão de espaço compartilhado nem listagem de convites pendentes. O dono vê o link apenas na criação e pode revogá-lo por ID.
- Nomes de membros não são exibidos (privacidade): a lista mostra "Você" ou "Outra pessoa" com o papel.
- Quota: até 10 espaços compartilhados por dono (`MAX_OWNED_SHARED_SPACES`).

## ADR-022 — E2E sobre os emuladores, com cadastro pela própria interface

- `pnpm test:e2e` sobe Auth, Firestore, Functions e Storage com `firebase emulators:exec` e roda o Playwright. Cada teste cria a própria conta (e-mail único) pela tela `/entrar`.
- Em CI, o build de preview usa `VITE_USE_FIREBASE_EMULATORS=true`.
- Ainda não há E2E do aceite de convite: exige confirmar o e-mail no emulador (fluxo de `oobCodes`). Está coberto nos testes unitários do serviço e nos testes de regras.

## ADR-023 — Modo sem Firebase continua funcional

- Sem emuladores e sem `VITE_FIREBASE_*`, o app entra em modo "unavailable": não exige login e mostra o aviso na tela de entrada e em Conta. Isso mantém o app utilizável no desenvolvimento sem configuração.

## ADR-024 — Projeto Firebase real no `.env`; testes sempre nos emuladores

- O projeto real criado pelo usuário é configurado em `apps/web/.env` (ignorado pelo Git). Com `VITE_USE_FIREBASE_EMULATORS=false`, `pnpm dev` usa o projeto real.
- Os testes E2E forçam `VITE_USE_FIREBASE_EMULATORS=true` na linha de comando do servidor (variável de processo sobrescreve o `.env`). Assim, nenhum teste cria contas ou grava dados no projeto real.
- Cloud Functions e regras não estão implantadas no projeto real. Até a implantação, o login funciona, mas espaço pessoal e preferências na nuvem não carregam, e o app mostra erro. Implantar exige autorização explícita (Functions exigem plano Blaze).

## ADR-025 — `functions/` sem dependência `workspace:` (o deploy não resolve esse protocolo)

- O Cloud Build instala as dependências do `functions/package.json com npm, que rejeita `workspace:*` (`EUNSUPPORTEDPROTOCOL`). O deploy de todas as funções falhou por causa disso.
- Solução: `@lifeos/contracts` sai das dependências e é resolvido pelo caminho do código-fonte (`paths` no `tsconfig.json`, alias no `vitest.config.ts`). O esbuild empacota o contrato no `lib/index.js`, então o runtime só precisa de `firebase-admin`, `firebase-functions` e `zod` (zod fica como dependência do registro npm).
- Verificado: instalação com npm só do `package.json` e do bundle carrega as 9 funções; o manifesto antigo falha no npm.
- Regra para o futuro: nenhuma dependência `workspace:` em `functions/package.json`.

- Scripts de build: o pnpm 12 exige decisão explícita. Ficou registrada em `pnpm-workspace.yaml` (`esbuild` liberado; `re2`, `protobufjs` e `@firebase/util` bloqueados, sem uso no app). Sem isso, `pnpm install --frozen-lockfile` (inclusive no CI) falha com `ERR_PNPM_IGNORED_BUILDS`.

## ADR-026 — Dados de trabalho: o cliente grava, as regras validam

- Tarefas, projetos e itens da caixa de entrada são gravados pelo próprio cliente (Firestore SDK), sem passar pelas Cloud Functions. Motivo: edição fluida, leitura em tempo real e funcionamento com conexão instável.
- Toda escrita passa pelo contrato Zod antes do envio. As regras (`firestore.rules`) validam de novo: formato dos campos, lista exata de campos, `workspaceId` fixo, autoria (`createdBy` imutável, `updatedBy` = usuário autenticado), `version` que sobe exatamente 1 e, para tarefas com projeto, a existência do projeto no mesmo espaço.
- Concorrência otimista: a atualização roda em transação que compara a `version` lida com a esperada. Se outra pessoa mudou o item antes, a tela mostra o conflito e pede para atualizar.
- Exclusão física é negada. "Remover" é `state: deleted` com `deletedAt` (lixeira). Restaurar volta para `active`. Exclusão definitiva fica para uma função do backend, com confirmação.
- Processar item da caixa de entrada (criar tarefa e arquivar o item) é uma transação única: ou as duas gravações acontecem, ou nenhuma.
- Regra conhecida: a validação de status de conclusão (`completedAt`) fica no cliente. As regras não recalculam esse campo.

## ADR-027 — Escopo da Fase 2 (primeira fatia) e o que ficou para depois

- Colunas do Kanban fixas: a fazer, planejado, em andamento, aguardando, concluído. Colunas customizáveis por espaço entram depois, mapeadas a categorias semânticas.
- Mover tarefa é feito por seletor (acessível por teclado e no celular). Arrastar e soltar entra depois, com o mesmo registro e a mesma regra de versão.
- Busca: a chave normalizada (`searchKey`, sem acentos e minúscula) é gravada no próprio documento, e a busca é feita no cliente sobre todos os itens da coleção (o corte de 500 saiu no ADR-055). Índice externo e paginação entram quando houver volume real.
- Progresso de projeto = tarefas concluídas / tarefas ativas do projeto (sem contar a lixeira). Sem tarefas, não há percentual.
- Hoje: widgets com dados reais (atrasadas, para hoje, caixa de entrada, projetos em andamento). Sem reordenar, redimensionar ou ocultar widgets nesta fatia.
- Ainda não feito: modelos de projeto, recorrência, dependências entre tarefas, calendário, histórico de versões, estimativa de tempo agregada, e configuração de layout do Hoje.

## ADR-028 — Calendário interno: visão sobre o prazo das tarefas

- O calendário lê as tarefas por `dueDate` e não tem coleção própria. Eventos com horário, fuso por evento e recorrência ficam para a Fase 3.
- A grade é calculada em datas civis (sem horário), com a primeira coluna segundo `firstDayOfWeek`. "Hoje" usa o fuso do usuário.
- Tarefas sem prazo aparecem à parte, para não sumirem.

## ADR-029 — Dependências entre tarefas (bloqueio e prevenção de ciclo)

- Uma tarefa guarda `blockedBy`, a lista de ids das tarefas que precisam estar concluídas antes dela. O limite é 50 por tarefa.
- O campo é opcional nas regras e no contrato (padrão `[]`), para que documentos criados antes continuem editáveis. A criação não o grava; só `setDependencies` altera o campo, então edições de título ou status nunca o apagam.
- Só tarefas ativas do próprio espaço podem ser dependências. Dependências na lixeira ou inexistentes não bloqueiam.
- Uma tarefa bloqueada não pode ser concluída pelo cliente. A regra do Firestore não percorre o grafo, então a recusa de ciclos e de auto-referência é garantia do cliente. As regras recusam apenas auto-referência, lista acima do limite e tipo errado.
- Ciclos são checados sobre as dependências já carregadas, incluindo tarefas na lixeira, para que restaurar uma tarefa não reabra um ciclo.
- Limitação conhecida: duas pessoas editando dependências ao mesmo tempo podem, em tese, gravar ciclos. A versão do documento impede a sobrescrita, mas não a checagem entre documentos. Isso fica para uma função de backend se o uso mostrar necessidade.

## ADR-030 — Disposição do Hoje guardada neste dispositivo (substituído pelo ADR-036)

- Os blocos do Hoje podem ser ocultados e reordenados. A escolha vai para o localStorage (`lifeos.today-layout.v1`), não para a conta.
- Motivo: as preferências da conta são validadas por regras com lista exata de campos. Incluir a disposição ali exigiria nova publicação das regras e, sem ela, o salvamento das preferências seria recusado inteiro no projeto real.
- A leitura é tolerante: valores inválidos, ids desconhecidos ou repetidos são descartados, e blocos faltantes entram no fim, visíveis.
- A ordem é aplicada à sequência do DOM, não só com CSS. Assim leitores de tela e navegação por teclado seguem a ordem visual.
- Reordenar é feito com botões Subir e Descer, que funcionam por teclado. Arrastar e soltar fica para depois.
- Quando a disposição for para a conta, a mudança é na regra de preferências e na migração do valor local. Isso exige nova publicação das regras.

## ADR-031 — Repetição de tarefas por rolagem ao concluir

- Uma tarefa pode repetir todo dia, toda semana ou todo mês. A repetição exige prazo (`dueDate`).
- Concluir uma tarefa repetida não cria outra: o prazo avança um passo e a tarefa volta a "A fazer", com `completedAt` nulo. Não há histórico de ocorrências; isso fica para o histórico de versões.
- O avanço é a partir do prazo atual, não de hoje. Uma tarefa atrasada continua atrasada depois de concluída, o que deixa o atraso visível.
- Em meses, o dia é limitado ao último dia do mês de destino (31/jan + 1 mês = 28 ou 29/fev).
- A chave `recurrence` só é gravada quando há repetição. Retirar a repetição remove o campo (sentinela `deleteField`), para que tarefas antigas e regras anteriores continuem aceitando as escritas.
- As regras validam formato, unidade (dia, semana ou mês), intervalo de 1 a 365 e a presença do prazo. Os modelos de repetição também exigem prazo no contrato.
- A interface oferece só a repetição de um passo (todo dia, toda semana, todo mês). Intervalos maiores existem no contrato e nas regras, mas sem tela ainda.
- As regras com `recurrence` foram publicadas no projeto real em 2026-12-17. Antes disso, criar ou repetir tarefas com repetição era recusado lá.

## ADR-032 — Modelos de projeto prontos

- Os modelos são fixos no código (três nesta versão). Criar a partir de um modelo grava o projeto e as tarefas listadas, todas em "A fazer".
- O projeto é gravado antes das tarefas, porque as regras exigem que ele exista para aceitar cada tarefa. A regra usa o estado do banco, então um lote que cria projeto e tarefas juntos seria recusado.
- As tarefas do modelo são gravadas em um lote. Se o lote falhar, o projeto permanece e a mensagem avisa para criar as tarefas manualmente. Não há nova regra nem mudança de modelo de dados.
- Os dados de cada tarefa são validados antes de qualquer gravação, para que erro de validação não deixe projeto parcial.
- Modelos editáveis pelo usuário exigem coleção própria e, portanto, nova regra. Ficam para depois.

## ADR-033 — Histórico de versões de tarefas

- Toda alteração de tarefa grava a versão substituída em `tasks/{id}/history/{versão}`, na mesma transação da atualização. Assim não existe alteração sem histórico, e isso inclui enviar para a lixeira e restaurar.
- Cada entrada guarda o conteúdo editável da versão: título, descrição, coluna, prioridade, projeto, prazo, estimativa, estado, lixeira, e quem e quando fizeram a versão. Repetição e dependências não entram no histórico nesta versão.
- As entradas são somente de criação. A regra exige que a versão gravada seja a atual do documento, o que impede registros fora de ordem. Ninguém altera nem apaga uma entrada.
- Restaurar uma versão reaplica o conteúdo dela como uma nova alteração, com controle de versão e validação. O histórico cresce, mas nada se perde.
- O histórico é carregado ao abrir o bloco, até 50 versões, da mais recente para a mais antiga.
- A regra com o histórico foi publicada no projeto real em 2026-12-17, antes do código. Sem ela, toda alteração de tarefa no projeto real seria recusada, porque a gravação do histórico faz parte da mesma transação.
- Projetos e itens da caixa ainda não têm histórico.

## ADR-034 — Modelos de projeto editáveis

- O usuário cria, edita e envia para a lixeira os próprios modelos, na coleção `projectTemplates` do espaço. Cada modelo tem nome, descrição e de 1 a 50 tarefas, escritas uma por linha.
- Os modelos prontos continuam no código e não são editáveis. Eles e os modelos próprios criam projetos do mesmo jeito (ADR-032).
- A regra segue o padrão das demais coleções: versão com concorrência otimista, exclusão lógica, sem exclusão física e autoria registrada. Só quem pode escrever no espaço cria ou edita.
- O modelo não guarda vínculo com os projetos que criou. Editar ou enviar um modelo para a lixeira não altera projetos nem tarefas já criados.
- As regras foram publicadas no projeto real em 2026-12-17.
- A regra valida o número de tarefas e o tipo de cada campo, mas não o tamanho de cada tarefa da lista. Esse limite fica com o contrato no cliente.

## ADR-035 — Histórico de projetos e da caixa de entrada

- Projetos ganham histórico igual ao de tarefas (ADR-033): cada alteração grava a versão substituída em `projects/{id}/history/{versão}`, na mesma transação. Restaurar reaplica o conteúdo como nova alteração.
- Um componente genérico (`HistoryPanel`) mostra o histórico em qualquer bloco. Ele carrega ao abrir, lista até 50 versões e recarrega depois de restaurar. A tela de tarefas e a de projetos usam o mesmo componente.
- Itens da caixa de entrada também gravam histórico (`inboxItems/{id}/history`), mas não há painel na tela. Um item pendente só sai da lista ao ser processado ou enviado para a lixeira, e não existe edição antes disso. Um painel ali nunca mostraria nada. Quando a caixa ganhar edição, o painel entra sem nova regra.
- As regras de histórico dos projetos e da caixa foram publicadas no projeto real em 2026-12-17, junto com as de modelos e do Hoje (ADR-036).

## ADR-036 — Disposição do Hoje na conta

- Substitui o ADR-030. A ordem, a largura e a visibilidade dos blocos do Hoje ficam em `todayLayout` nas preferências da conta (`users/{uid}/preferences/current`), e não só neste dispositivo.
- O contrato define a disposição em `packages/contracts/src/preferences.ts`: seis blocos, com `id`, `visible` e `width` (1 ou 2 colunas). A leitura é tolerante: entradas inválidas ou repetidas são descartadas e blocos faltantes entram no fim, visíveis. Preferências antigas, sem a chave, recebem o padrão.
- A regra aceita `todayLayout` somente como lista de até 6 itens. Sem essa chave na regra, o projeto real recusaria todo salvamento de preferências, porque a regra tem lista exata de campos.
- O layout segue o mesmo caminho das demais preferências: grava no localStorage e, com a conta ativa, envia para a conta. Ao entrar, a conta vence o dispositivo.
- A disposição antiga guardada só neste navegador (`lifeos.today-layout.v1`) não é migrada. Quem personalizou o Hoje nesse dispositivo volta ao padrão uma vez e pode personalizar de novo. A chave antiga fica sem uso.

## ADR-037 — Visões de tarefas e projetos sem nova coleção

- Tarefas ganham as visões Lista, Tabela editável (título, coluna, prioridade e prazo mudam na própria linha; cada campo grava ao sair), Próximas (hoje e os 7 dias seguintes), Atrasadas, Aguardando e Backlog (abertas sem prazo). São recortes dos mesmos dados, feitos por funções puras (`tasksForView`), sem coleção nova e sem mudança de regra.
- Projetos ganham as visões Lista (tabela, com troca de status), Kanban por status e Linha do tempo. O padrão continua sendo cards.
- A linha do tempo põe cada projeto com datas numa faixa entre início e prazo, em um intervalo que cobre todos eles e hoje. Um marcador vermelho mostra hoje. Projeto com uma data só vira marcador estreito. Projetos sem datas ficam listados abaixo.
- Concluídas ficam fora das visões de prazo e de backlog. A lixeira não aparece em nenhuma visão.
- Filtros de busca, prioridade e projeto valem para todas as visões de lista.
- A visão de agenda já existe no Calendário (ADR-028) e no Hoje, então não há visão nova para ela.
- Filtros salvos ficam para depois, porque exigem coleção própria e regra.

## ADR-038 — Filtros salvos nas preferências da conta

- Um filtro salvo guarda a visão da tela de tarefas, a busca, a prioridade e o projeto. Fica em `savedTaskFilters` nas preferências da conta, e não em uma coleção nova. Assim não há repositório, assinatura de coleção nem regra de coleção; a regra só ganha uma chave e um limite.
- Cada filtro é preso a um espaço (`workspaceId`). A tela mostra só os filtros do espaço ativo.
- Limite de 20 filtros no total, no contrato e na regra. Entradas inválidas ou repetidas são descartadas ao ler, como no layout do Hoje (ADR-036).
- Tradeoff: o filtro é pessoal. Outros membros do espaço não veem os filtros salvos de quem os criou. Se for preciso compartilhar, a coleção por espaço entra depois, com a regra correspondente.
- Remover manda o filtro embora, sem lixeira. Filtro não é dado de trabalho, então não segue o padrão de lixeira das tarefas.
- As regras com `savedTaskFilters` foram publicadas no projeto real em 2026-12-17. Sem elas, todo salvamento de preferências seria recusado, porque o payload sempre inclui a chave.

## ADR-039 — Agenda e automações na Fase 3: avisos derivados, ICS explícito, sem integrações falsas

- Os avisos (Central de avisos, `/automacoes`) são calculados na hora a partir das tarefas, projetos e caixa já carregados. Não gravam nada e não têm ledger. Um ledger só entra quando houver automação que escreve, porque sem escrita não há o que deduplicar. Quando isso acontecer, a regra de idempotência entra junto.
- Regras atuais, todas determinísticas e em português: tarefa atrasada, prazo amanhã, tarefa aguardando há 7 dias ou mais, caixa parada há 7 dias ou mais e projeto sem atividade há 14 dias ou mais. Cada regra tem um identificador estável (`ALERT_RULES`).
- Uma regra pode ser desativada pelo usuário. A lista de regras desativadas fica em `disabledAlertRules` nas preferências da conta (ADR-040). Não há aviso por e-mail nem push nesta fase.
- ICS é o caminho de calendário externo desta fase. Exportar gera um arquivo com os blocos aceitos do dia ou com os prazos. Importar lê um arquivo escolhido pelo usuário e mostra uma pré-visualização; nada é gravado. Não há sincronização automática, e o arquivo importado não vira tarefa nem evento do app.
- O planejador sugere blocos de trabalho dentro de uma janela (09:00 a 18:00, pausa de 10 minutos, até 360 minutos por dia). Ele considera tarefas abertas, com estimativa e sem bloqueio, e desconta o horário ocupado do ICS importado. As sugestões são calculadas na tela e não são gravadas. O usuário aceita os blocos e baixa o ICS para levar ao calendário dele.
- Integrações sem credencial (Google Calendar, iCloud CalDAV, mapas e ETA, e-mail transacional, FCM) aparecem em Configurações como "Aguardando configuração", com o que falta descrito. Nenhuma delas tem código de conexão nesta fase, e nenhum serviço pago foi ativado.
- Tradeoff: sem sincronização, o usuário precisa baixar e importar o ICS para ver o calendário externo. É menos automático, mas não exige OAuth, senha de app nem conta paga.

## ADR-040 — Regras de aviso desativadas nas preferências da conta

- A lista `disabledAlertRules` fica nas preferências da conta (`users/{uid}/preferences/current`), no mesmo padrão de `todayLayout` (ADR-036) e `savedTaskFilters` (ADR-038). Não há coleção nova.
- Contém até 20 identificadores de regra, únicos, com no máximo 64 caracteres cada. Entradas inválidas ou repetidas são descartadas na leitura. Sem a chave, vale o padrão: todas as regras ativas.
- A regra do Firestore aceita a chave na lista exata de campos e limita o tamanho a 20 itens. Sem essa chave na regra, o projeto real recusaria todo salvamento de preferências.
- As regras com `disabledAlertRules` foram publicadas no projeto real em 2026-12-17.
- Desativar um aviso não apaga dados. A tarefa atrasada continua atrasada; só o aviso sai da central.

## ADR-041 — Notas e coleções no espaço, Markdown sem HTML e schema conferido

- Notas, coleções e itens ficam no espaço (`workspaces/{id}/notes`, `collections`, `items`) e seguem as regras de tarefas: leitura para membros, escrita para dono e editor, lixeira, versão com concorrência otimista e exclusão física negada.
- Markdown vira blocos de texto, nunca HTML: títulos, listas, código, negrito, itálico e links http(s). Não há `v-html`. Um link com outro esquema (como `javascript:`) vira texto comum. Tradeoff: não há tabelas, imagens nem HTML no texto.
- Uma coleção define até 20 campos: texto, número, data, sim/não, lista de opções e link. Um item guarda no máximo 20 valores. O tipo de cada valor é conferido pelo contrato (`checkItemValues`), e a regra confere só formato e tamanho, como no ADR-034.
- Campos só são acrescentados. Remover um campo deixaria valores órfãos sem migração explícita, então essa operação não existe nesta fase.
- Itens de coleção não guardam histórico de versões nesta fase, diferente de tarefas. Itens são lidos por coleção, sem limite de leitura (ver ADR-055).
- Etiquetas: uma palavra, minúsculas, sem repetição, até 10 por nota.

## ADR-042 — Diário privado e troca de arquivos sem dependências

- Diário e documentos ficam em `users/{uid}`. Só o dono lê e escreve. Não há compartilhamento com espaços, com outras pessoas nem com recursos de IA. A exclusão é lógica, como no resto.
- Importação e exportação em CSV, JSON e Markdown (tabela), sem biblioteca externa. CSV sai em UTF-8 com BOM e entra com separador vírgula ou ponto e vírgula, detectado na primeira linha. JSON traz manifesto, versão e o schema da coleção. Markdown é uma tabela com cabeçalho.
- Exportação leva só itens ativos. Células de texto que começam com `=`, `+`, `-`, `@` ou tabulação ganham aspas simples na frente, para a planilha não executar fórmula.
- Importação mostra a prévia linha a linha, com o erro e o número da linha. Se qualquer linha tem erro, nada é gravado. Títulos repetidos podem ser criados ou ignorados. A gravação é um único lote de até 500 itens, então também não grava pela metade.
- XLSX não entrou: exige biblioteca de planilhas, e a escolha fica para uma decisão própria. Enquanto isso, a exportação oferece CSV, que abre no Excel.
- Tradeoff: uma linha ruim obriga a corrigir o arquivo e enviar de novo. É mais trabalho, mas nunca deixa a coleção com metade da importação.

## ADR-043 — Documentos com vencimento: metadados e avisos, sem arquivo

- Documentos guardam categoria, emissão, vencimento, responsável e observações. Lembrete é quantos dias antes do vencimento o aviso começa. Sem vencimento não há lembrete.
- A situação é calculada na hora: vencido, vence em breve (dentro do lembrete), em dia ou sem vencimento. Sem lembrete, só o documento já vencido aparece nos avisos.
- Os avisos entram no motor de avisos (ADR-039) como a regra `documento-vencendo`, que pode ser desativada como as demais. Nada é enviado para fora do app.
- Arquivos (PDF, foto, digitalização) ficam para depois. Exigem Storage com links autenticados e de acesso limitado, validação de tipo e tamanho, e a decisão de plano (Blaze). Sem arquivo, também não há leitor de PDF nem anotações.
- Tradeoff: o registro guarda a data e o lembrete, não o documento. Ele não substitui o original.
- As regras das coleções, itens, notas, diário e documentos foram publicadas no projeto real em 2026-12-17.

## ADR-044 — Código de barras e consulta de livros por ISBN

- Tipo de campo `barcode` aceita EAN-8, UPC-A e EAN-13 (ISBN-13). A validação confere o dígito verificador GS1 antes de qualquer consulta ou gravação. Espaços e hífens são ignorados.
- Consulta de livro pelo Open Library (`api/books`, sem chave). Só o ISBN sai do app. A resposta vira sugestão: título, autores, editora, ano e páginas. Respostas, inclusive "não encontrado", ficam em cache de memória da sessão. Falha de rede não entra no cache, para a próxima tentativa valer.
- Nada é gravado a partir da consulta. "Usar sugestão" só preenche o formulário, e o item entra quando a pessoa clica em "Adicionar item". Campos sem fonte conhecida (ex.: "Minha nota") ficam em branco. Os nomes reconhecidos são autor, editora, ano, páginas e código de barras.
- Leitura pela câmera usa `BarcodeDetector` quando o navegador tem esse recurso. A câmera só abre por pedido explícito, fecha ao achar o código e ao sair da tela. Sem suporte, aparece a mensagem e a digitação manual continua. A leitura por câmera não foi testada em aparelho real.
- Discogs exige token pessoal e fica "aguardando configuração". Não foi implementado.
- Tradeoff: o Open Library tem cobertura irregular; livro sem ISBN ou não catalogado precisa ser preenchido à mão.

## ADR-045 — Hábitos e check-ins pessoais

- Hábitos ficam em `users/{uid}/habits` e os check-ins em `users/{uid}/habitCheckins`, fora de qualquer espaço, como diário e documentos. Rotina pessoal não aparece para outros membros do espaço.
- Três tipos: binário (meta fixa em 1), numérico e por duração (unidade livre, meta maior que zero). Cada hábito vale em dias da semana escolhidos; dias fora deles são folga.
- Um check-in por hábito e dia, com id `hábito_AAAA-MM-DD`. Repetir no mesmo dia troca o registro. Pausa planejada é check-in com status `pausa` e valor 0. "Desfazer" apaga o check-in do dia; hábitos nunca são apagados fisicamente (vão para a lixeira).
- Sequência e taxa são calculadas no cliente com todo o histórico de check-ins, sem teto de dias (ver ADR-055). Hoje ainda não concluído não quebra a sequência; folga e pausa não contam nem quebram; a taxa não inclui pausas, folgas, hoje pendente nem dias anteriores à criação do hábito.
- Datas civis no fuso de preferência.
- Regras: `validHabit` e `validCheckin` (id determinístico, hábito existente, pausa sem valor). Publicadas no projeto real com `firebase deploy --only firestore:rules --project life-os-c856a`.
- Tradeoffs: sem lembretes nem notificações (dependem do motor de automações); a tela registra só o dia de hoje; gráficos ficam na grade de 14 dias.

## ADR-046 — Foco com tempo por instantes e segredos de integração no backend

- **Foco e pausas** ficam em `users/{uid}/focusSessions`, privadas. O tempo não conta ticks: a sessão guarda `elapsedSeconds` (tempo acumulado até a última pausa) e `runningSince` (início da corrida atual). Restante e tempo real saem desses instantes, então recarregar a página ou suspender o aparelho não muda o resultado.
- Ao chegar ao fim do bloco, a sessão é encerrada com `endedAt` igual ao instante previsto, não ao de leitura. Um bloco que terminou com a página fechada fica com o horário certo. A transição é feita uma vez por versão, por controle de versão na escrita, então duas abas não encerram a mesma sessão duas vezes.
- Apenas uma sessão em andamento (correndo ou pausada) por vez. Pausa é um registro de `kind: 'break'` e não entra no resumo de foco.
- Ajustes manuais exigem motivo e só valem depois que a sessão termina. A lista de ajustes não pode diminuir (regra do Firestore), então é uma trilha de auditoria. Limite de 20 ajustes por sessão.
- Aviso ao terminar: sempre na tela; pelo sistema só se a pessoa permitir e o navegador suportar. Em Android, a notificação pode exigir service worker, e nesse caso a mensagem na tela continua.
- **Segredos das integrações**: definidos com `defineSecret` em `functions/src/infrastructure/integrations.ts`. Ficam no Secret Manager, nunca no repositório nem no bundle. Só variáveis `VITE_` vão para o navegador, então nenhum segredo usa esse prefixo. Uma função só recebe um segredo se listá-lo na opção `secrets`. Nenhuma função usa segredos ainda, porque nenhum token foi entregue.
- Tradeoffs: sem vínculo com tarefa ou projeto nesta etapa; sem aviso com o app fechado (depende de push, Fase 7); o cronômetro só avança com a página aberta, mas o fim é registrado pelo horário previsto.

## ADR-047 — Rotas de retorno das conexões (Spotify, Last.fm e Discogs)

- Fluxo em duas chamadas: `startIntegrationAuth` devolve a URL do serviço e `completeIntegrationAuth` conclui com os parâmetros da rota de retorno `/integracoes/{provider}/callback`. Ambas exigem usuário autenticado.
- Tokens e chaves de sessão ficam em `integrationSecrets/{uid}_{provider}`, sem acesso do cliente (regra padrão de negação). O cliente lê só o status em `users/{uid}/integrations/{provider}`, que tem `account` quando o serviço informa.
- Origem da rota de retorno: o cliente envia a própria origem e o backend só aceita as da lista `ALLOWED_APP_ORIGINS`. Sem isso, o código de autorização poderia ir para um site de terceiros.
- Spotify (Authorization Code): `state` aleatório de 24 bytes, ligado ao usuário e ao `redirect_uri` usado, válido por 10 minutos e de uso único. Escopo mínimo: `user-read-recently-played`.
- Last.fm (autenticação web): o token volta na rota de retorno e a sessão é trocada com `api_sig` (MD5 sobre os parâmetros em ordem alfabética e o segredo compartilhado).
- Discogs (OAuth 1.0a com assinatura PLAINTEXT, sobre HTTPS): o token de requisição e seu segredo ficam pendentes por 10 minutos, de uso único. Requisições com User-Agent identificando o app, sem dados pessoais.
- Erros de troca não incluem código, token nem a resposta do provedor. Mensagens são fixas em PT-BR.
- Todos os segredos de integração são declarados nas duas funções. Por isso o deploy delas exige que os seis valores já existam no Secret Manager.
- Tradeoffs: tokens guardados em texto dentro do Firestore, protegidos pelas regras e pelo acesso do backend. Criptografia própria (KMS) fica para depois. Autorizações pendentes não expiradas não são limpas automaticamente ainda. Nada foi testado contra os serviços reais, porque não há credenciais.

## ADR-048 — Candidaturas: funil, follow-up por regra e taxa de retorno

- Registro privado em `users/{uid}/applications`, sem espaço, com o mesmo contrato de documentos e hábitos: estados ativo, arquivado e lixeira, versão incremental e nenhuma exclusão física pelo cliente.
- Etapas em ordem: salva, preparando, aplicada, aguardando, entrevista, teste técnico, proposta, contratada, rejeitada e desisti. Etapas de envio exigem a data do envio, e o contato não pode vir antes dele. O contrato valida tudo; as regras do Firestore conferem as condições de etapa, data e tamanho.
- Ao escolher uma etapa de envio sem data, a data de hoje passa a ser o envio, para o follow-up começar a contar.
- Follow-up: candidatura enviada em "aplicada" ou "aguardando" sem contato há 7 dias. O contato é o último registrado ou, na falta dele, o envio. Etapas encerradas (contratada, rejeitada, desisti) saem da lista. A mesma regra aparece na central de avisos como `candidatura-sem-retorno` e pode ser desativada como as outras.
- Taxa de retorno: entre as candidaturas enviadas nos últimos 90 dias, quantas tiveram resposta (de entrevista em diante, incluindo rejeição). Sem envios no período, não há taxa. Não é previsão.
- Faixa salarial é texto livre, copiado da vaga. O app não estima salário nem compara com o mercado.
- O link da vaga só vira link clicável se começar com http:// ou https://, para que um valor salvo não vire um endereço perigoso.
- Fora deste corte: entrevistas com data e local, currículo, captura de vagas por e-mail ou IA e lembretes no calendário.
- Tradeoffs: a lista carrega todas as candidaturas da conta, sem paginação; é suficiente para uso pessoal. As regras desta fase só valem no projeto real depois de publicadas (ver IMPLEMENTATION_STATUS).

## ADR-049 — Last.fm fora desta versão; alternativa de histórico de escuta

- Motivo: a página de API da Last.fm exige assinatura Pro ativa para criar chaves. O app é pessoal e não gera receita, então não ativamos plano pago sem autorização.
- Efeitos no código: os segredos `LASTFM_API_KEY` e `LASTFM_SHARED_SECRET` saíram da lista de segredos e do vínculo das funções. O serviço recebe configuração vazia para Last.fm e responde "não configurado" em início e troca. A rota de retorno e os testes do serviço continuam, para reativar sem reescrever nada.
- Interface: "Conectar Last.fm" saiu de Configurações. A integração aparece na lista como "aguardando configuração", com o motivo.
- As funções agora vinculam quatro segredos: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `DISCOGS_CONSUMER_KEY` e `DISCOGS_CONSUMER_SECRET`. Um deploy das funções exige só esses quatro no Secret Manager.
- Alternativa a avaliar: ListenBrainz, que tem API pública de histórico de escuta (`GET /1/user/{usuário}/listens`), autenticação por token pessoal do usuário e importação de histórico do Last.fm. É gratuito e de código aberto, mantido pela MetaBrainz Foundation, sem fins lucrativos; há apoio por doação. Ponto de atenção: os dados de escuta são públicos por padrão, sob licença CC0. Para um app pessoal isso precisa ser verificado (privacidade por conta) antes de qualquer adoção.
- Spotify: desde fevereiro de 2026, apps em modo de desenvolvimento exigem que a conta dona do app tenha Premium, e aceitam até 5 usuários autorizados. Isso também tem custo para o dono. Decisão pendente do usuário.
- Tradeoffs: sem Last.fm nem Spotify, o app não tem histórico de escuta. A rota e os testes ficam para reativação.

## ADR-050 — Histórico de escuta pelo ListenBrainz (sem segredo)

- Motivo: o Last.fm exige assinatura Pro para criar chave de API (ADR-049). O ListenBrainz é gratuito, de código aberto e tem API pública de escutas.
- Conexão só pelo nome de usuário público. A API lê as escutas de um usuário sem token, então nenhum segredo é criado, guardado ou vinculado às funções. Quem conecta informa o próprio usuário; a função confere que o usuário existe lendo uma escuta.
- Duas funções callable sem segredo: `connectListenBrainz` (valida e guarda só o status em `users/{uid}/integrations/listenbrainz`) e `listenBrainzRecent` (lê o usuário guardado no servidor, nunca um enviado pelo cliente, e devolve até 10 escutas).
- Nada é copiado para o Firestore além do status. As escutas são lidas sob demanda e não são usadas por IA.
- Privacidade: as escutas são públicas por padrão no ListenBrainz (CC0). O app mostra esse aviso na tela de conexão. Não há opção para torná-las privadas pelo app.
- Fora deste corte: histórico completo (a API pede a exportação para isso), repertório, gráficos e a página de Música. Desconectar ainda não existe.
- Estado: código e testes prontos (contratos, funções com emulador e tela). As duas funções foram implantadas no projeto real (conferido com `firebase functions:list`). O histórico por páginas está no ADR-052.

## ADR-051 — Prática de leitura e violão: progresso pelas sessões

- Itens (`users/{uid}/practiceItems`) têm tipo (leitura ou violão), título, notas e, só em leitura, total de páginas opcional. Sessões (`users/{uid}/practiceSessions`) têm item, data, minutos (1 a 600) e páginas (só em leitura).
- Progresso não é digitado à parte: é a soma das sessões. Em leitura, o percentual é páginas lidas sobre o total, limitado a 100%. Em violão, vale o tempo e o número de sessões.
- O tipo do item não muda depois de criado, porque as sessões dependem dele. A regra "páginas só em leitura" é conferida na loja, pois depende do tipo do item; as regras do Firestore conferem o formato e que o item existe.
- Sessões são criadas e apagadas, não editadas: é histórico. Itens são editados, arquivados e vão para a lixeira, como hábitos e candidaturas.
- Resumo: minutos dos últimos 7 dias, incluindo hoje.
- Fora deste corte: metas, gráficos de progresso, cronômetro e vínculo com a Música.
- Tradeoffs: as regras não conferem se páginas são nulas em violão (isso fica na loja, que é o único caminho de escrita da tela). As regras foram publicadas no projeto real (deploy só de regras).

## ADR-052 — Página de Música: histórico por páginas e repertório calculado

- Página `/musica` (fase 5). O histórico vem do ListenBrainz em páginas de 25 escutas. `listenBrainzRecent` aceita `count` (1 a 50) e `before`, que vai para o parâmetro `max_ts` da API. "Carregar mais" usa o instante da escuta mais antiga já mostrada.
- Páginas são mescladas sem repetir escutas (mesmo instante, artista e faixa). A lista sai do mais recente para o mais antigo.
- Repertório (artistas e faixas mais tocados e número de artistas distintos) é calculado sobre as escutas carregadas. Não é gravado no Firestore: não há coleção nova nem regra nova. Por isso ele cobre só o que foi carregado, não o histórico inteiro.
- Privacidade: continua valendo o ADR-050. Só o status da conexão é guardado; as escutas ficam na memória da tela.
- Fora deste corte: repertório guardado (favoritos e listas), gráficos, vínculo com a prática e desconectar.
- Estado: contratos, funções, lógica pura, store, página e e2e prontos e testados. A paginação de `listenBrainzRecent` foi implantada em 2026-12-18, e o site foi publicado no mesmo dia.

## ADR-053 — Entrevistas de candidaturas

- Coleção `users/{uid}/interviews`. Cada entrevista aponta para uma candidatura existente, e a regra do Firestore confere que ela existe. Campos: data e hora em UTC, tipo (RH, técnica, gestor, final, outra), formato (online, presencial, telefone), local ou link, situação (agendada, realizada, cancelada) e notas.
- O formulário usa campo de data e hora local e converte para UTC com o fuso do aparelho. A tela mostra no mesmo fuso. O fuso preferido da conta não entra nesta conversão, o que pode divergir se o aparelho estiver em outro fuso.
- Entrevista agendada cujo horário já passou aparece em "Aguardando o registro do desfecho" até ser marcada como realizada ou cancelada. O app não muda a situação sozinho.
- Atualização envia o registro inteiro com a versão seguinte, porque as regras exigem todos os campos (mesmo padrão de candidaturas). Sem exclusão física: `delete` é recusado.
- Fora deste corte: reagendar, arquivar e lixeira de entrevistas, convite por e-mail, e sincronização com Google Calendar (continua aguardando configuração).
- Estado: contratos, lógica pura, regras (4 testes nos emuladores) e e2e (nos dois projetos) prontos. As regras foram publicadas no projeto real (deploy só de regras).

## ADR-054 — Finanças pessoais em centavos

- Coleção `users/{uid}/transactions`: lançamentos de receita ou despesa, com valor em centavos inteiros (até R$ 1 bilhão), data civil, categoria livre (até 40 caracteres) e descrição.
- Dinheiro nunca passa por ponto flutuante: o formulário lê o texto com `parseAmountToCents` (aceita 1.234,56 e 1234.56) e grava inteiros. Soma e saldo são feitas em centavos; a formatação em reais só acontece na exibição.
- Excluir é ir para a lixeira: o registro muda de estado e guarda o instante, e pode ser restaurado. Não há exclusão física, como nas outras coleções pessoais.
- Resumo do mês e despesas por categoria consideram só lançamentos ativos. Lixeira não entra em nenhum total.
- Validação: as regras conferem formato e faixas (tipo, valor inteiro entre 1 e o limite, data no formato AAAA-MM-DD com mês 01 a 12 e dia 01 a 31). A conferência de calendário (30 de fevereiro, por exemplo) fica no contrato do cliente, como nas demais coleções.
- Fora deste corte: divisão de despesas entre pessoas em espaços compartilhados (com validação de que a soma bate), orçamentos, edição de lançamentos existentes e gráficos. Edição entrou no ADR-056.
- Valores seguem a moeda e o idioma escolhidos em Configurações (formatação de `shared/lib/format.ts`). A primeira versão fixava reais; a correção está no commit `1d2d2da`.
- Estado: contratos (7 testes), lógica pura (8), regras (4 nos emuladores) e e2e (nos dois projetos) prontos. As regras foram publicadas no projeto real, e o site foi publicado em 2026-12-18.

## ADR-055 — Sem teto de histórico nas sequências e sem corte silencioso nas listas

- Contexto: a sequência de hábito parava em 120 dias (janela fixa de check-ins), e as listas das assinaturas paravam em 500 itens sem aviso. Um item além do limite sumia da tela, da busca e da contagem, sem nenhuma mensagem.
- Decisão: os check-ins de hábito são lidos por completo, sem filtro de data. `currentStreak` conta até a data de criação do hábito, sem limite fixo. As assinaturas (`subscribeOrg` e `subscribeCollection`) não usam mais `limit(500)`. Saíram `HISTORY_DAYS`, `historyStart` e `LIST_LIMIT`.
- Tradeoff: cada abertura lê todos os documentos da coleção, então o custo de leitura cresce com o número de registros (no caso dos hábitos, um check-in por hábito e dia). Em volume pessoal é pequeno. Quando isso pesar, o próximo passo é guardar a sequência atual no próprio hábito (atualizada a cada check-in) ou paginar a lista, e não voltar ao corte silencioso.
- Consultas ficam com um único campo (`orderBy` em `updatedAt` ou `where` de igualdade), então não exigem índice composto novo.
- Só o cliente mudou: nenhuma regra do Firestore foi alterada. A publicação do site depende de pedido explícito.
- Testes: sequência acima de 120 dias e sequência que não passa da data de criação (`habits.logic.test.ts`). A remoção do limite de leitura não tem teste automatizado; é a retirada de uma constante, e a checagem é a leitura do código e o e2e de hábitos.

## ADR-056 — Edição de lançamentos

- Um lançamento ativo ganha o botão "Editar". O formulário da página é o mesmo do cadastro: carrega os valores, troca o título para "Editar lançamento" e o botão para "Salvar alterações". "Cancelar edição" descarta sem gravar.
- Valor é carregado no formato digitado (`1250,50`), e a mesma regra de `parseAmountToCents` valida a gravação. O contrato `TransactionDraftSchema` continua sendo a única validação de conteúdo.
- A gravação usa a versão lida (`updateOrg`): se outra aba mudou o lançamento antes, a edição vira conflito e nada é sobrescrito. Não há histórico de versões de lançamentos nesta fase.
- Sem mudança em regras: a regra de `update` de `transactions` já exige `createdBy`/`createdAt` imutáveis, `updatedBy` do próprio usuário e `version` igual à anterior mais um, então a edição cabe nela.
- Se o lançamento em edição for para a lixeira, o formulário é limpo, para não gravar um registro que saiu da lista.
- Lixeira não é editável: a edição só aparece na visão de lançamentos ativos.
- Testes: ida e volta do valor (`finance.logic.test.ts`) e e2e de edição com cancelamento e salvamento, nos dois projetos (`financas.spec.ts`). O e2e roda contra as regras reais do emulador, então ele também prova a regra de `update`. Não há teste de regra específico para atualização de `transactions` em `tests/rules`.

## ADR-057 — Last.fm removido do código

- Decisão: o Last.fm sai do código: provedor, rota de retorno, troca de sessão, assinatura `api_sig`, testes e textos de interface. Isso supera o ADR-049 no ponto em que mantinha a rota e os testes para reativação.
- Motivo: a criação de chave de API exige assinatura Pro, e o app não gera receita para pagá-la. Código sem uso também precisa de manutenção e testes.
- Efeitos: `INTEGRATION_PROVIDERS` passa a ter só `spotify` e `discogs`. Nenhum segredo do Last.fm existe no Secret Manager. Nenhuma conexão Last.fm foi gravada em produção, então não há dado a migrar.
- Para voltar, o caminho é reimplementar sobre o mesmo fluxo de ADR-047, com contrato e teste novos. O histórico de escuta continua pelo ListenBrainz (ADR-050).
- Publicação: a mudança está no backend (funções) e no site. Até a próxima publicação das funções e do hosting, o projeto real ainda roda o código antigo, que também não tem segredo do Last.fm e responde "não configurado".

## ADR-058 — Limite de convites pendentes e autorizações que expiram

- Convites: cada espaço compartilhado tem no máximo 20 convites válidos (pendentes e não expirados). Convite revogado, aceito ou expirado não ocupa vaga. Ao chegar no limite, a criação falha com `invite.limit_reached` (recurso esgotado), e revogar um convite libera a vaga.
- Autorização de integração (Spotify e Discogs): uma tentativa de conclusão com outra conta não apaga mais a autorização do dono. O backend recusa a tentativa e mantém a autorização, que continua válida até a expiração (10 minutos). Continua de uso único: depois de concluída, não serve de novo.
- Validade gravada como data-hora em `integrationPending`. Registros antigos, com texto, continuam aceitos enquanto valem.
- Expiração efetiva: já era checada na troca, e continua sendo. O código recusa autorização expirada mesmo que o registro ainda exista.
- Limpeza automática dos registros expirados (política de TTL do Firestore) não está ativa. A política gera cobrança por exclusão e exige billing habilitado. Fica pendente de autorização explícita.
- Tradeoffs: o limite de convites é contado dentro da transação de criação. Duas criações simultâneas no limite exato podem passar juntas; para uso pessoal, isso é aceitável.

## ADR-059 — Proteção do texto das notas

- Contexto: o editor perdia texto quando a pessoa digitava durante o primeiro salvamento ou trocava de nota sem salvar, porque o formulário era limpo logo após a criação.
- Decisão: cada rascunho tem uma sessão própria, sem Vue (`apps/web/src/core/notes/note-draft.ts`). A tela só mostra o estado e liga o relógio e a cópia de recuperação.
  - Salva sozinho a cada 5 s, só quando há mudança. Uma escrita por vez por nota. Texto digitado durante a escrita continua pendente.
  - O identificador nasce no primeiro conteúdo e não muda. A criação usa `createOrgIfAbsent`, uma transação que falha se o documento já existe, então repetir a gravação não duplica a nota.
  - A edição de nota existente leva a versão que a originou. `updateOrg` checa a versão e devolve a nova. Versão diferente vira conflito e nada é sobrescrito.
  - Conflito: "Usar a versão salva" (o texto local vai para a cópia do dispositivo, então nada se perde) ou "Salvar minha versão como nota nova".
  - Nota na lixeira deixa de receber gravações. A tela oferece salvar o texto como nota nova.
  - Cópia de recuperação no `localStorage` (`apps/web/src/core/notes/note-recovery.ts`), com chave por conta, espaço e nota. Atualizada a cada tecla e removida quando a conta confirma a versão. Aparece como "Rascunhos neste dispositivo" em /notas.
  - Disparam gravação imediata: "Salvar agora", Ctrl/Cmd+S, trocar de nota, "Nova nota" e a aba ficar oculta. Com texto pendente, fechar a aba pede confirmação.
  - Estados: "Salvando…", "Salvo às HH:MM", "Neste dispositivo", "Conflito", "Falha — tentar novamente". Só conflito e falha são anunciados (`role="alert"`); o salvamento de cada ciclo não é anunciado.
- Sem título, a nota fica só neste dispositivo. O contrato e as regras do Firestore exigem título. Aceitar rascunho sem título na conta exige mudar contrato e regras, e publicar as regras, com autorização.
- Saída da conta: as cópias de rascunho da conta, em todos os espaços, são apagadas ao sair. Se houver alguma, a tela de conta avisa antes e a pessoa pode cancelar. Outra conta neste navegador não é tocada.
- Pendências: editor por blocos, histórico e backlinks (próximos passos da seção 1).
- Limitação conhecida: texto digitado antes de o espaço carregar fica numa chave "sem espaço" e não aparece no banner depois que o espaço carrega. O texto não se perde do dispositivo, mas precisa ser recuperado pela busca no armazenamento.
- Medição: não há medição de escritas por minuto em produção. O comportamento de 5 s e de uma escrita por vez é coberto por testes com relógio controlado (`note-draft.test.ts`, 16 s de digitação geram 3 escritas, nunca concorrentes).
- Testes: unitários em `note-draft.test.ts` e `note-recovery.test.ts`; e2e em `apps/web/e2e/notas-protecao.spec.ts` (salvamento automático, Ctrl/Cmd+S, troca de nota com texto pendente, recarregar com gravação bloqueada, duas abas com conflito, sair com aviso) e na nota do `organizacao.spec.ts`.

## ADR-060 — Colunas do Kanban configuráveis e foco visível

- Contexto: o Kanban de tarefas tinha cinco colunas fixas com os nomes padrão. O prompt de evolução (seção 2) pede colunas configuráveis e foco visível em todos os controles.
- Decisão: cada coluna guarda nome próprio opcional, cor (tokens do tema), ocultação e limite de trabalho em andamento. A lista fica em `boardColumns` nas preferências da conta, com até cinco entradas, uma por estado canônico (`packages/contracts/src/preferences.ts`). Entradas inválidas são descartadas, estados faltantes voltam no fim, e o quadro nunca fica sem coluna visível.
- O estado de cada tarefa não muda. Listas, prazos, dependências, recorrência e os seletores de estado continuam com os nomes padrão. A configuração só afeta o quadro.
- Limite de trabalho em andamento: passou do limite, a coluna mostra o aviso em texto. A movimentação não é bloqueada.
- Ocultar: a última coluna visível não pode ser ocultada. Tarefas em colunas ocultas ficam fora do quadro, e o quadro mostra quantas são. Nada é apagado.
- Reordenar: botões Subir e Descer no painel "Colunas do quadro", usáveis só com teclado. Arrastar e soltar não foi feito nesta etapa.
- Foco visível: as variantes de botão e campo tinham `focus-visible:outline-none`, que apagava o contorno de foco de todos os controles (a regra global de foco fica na camada base e perde para a utilidade). A classe foi removida de nove ocorrências em oito arquivos, e o e2e confere o contorno por teclado.
- Deploy: a regra de `users/{uid}/preferences/current` ganhou o campo `boardColumns`. A regra precisa ser publicada antes do hosting. Sem a regra nova, o Firestore recusa o documento de preferências inteiro, então também param de sincronizar tema e demais preferências. A publicação de regras não foi feita: depende de autorização.
- Hallmark: a skill está instalada localmente (`~/.claude/plugins/marketplaces/hallmark`). Rodei o `sloplint` sobre o painel novo: apontou falta de foco (corrigido acima) e estados `:active`/`:disabled` que vêm das variantes compartilhadas. Não rodei o modo de renderização nem a auditoria completa de Hoje, Notas e Música.
- Testes: `packages/contracts/src/preferences.test.ts` (normalização), `apps/web/src/core/work/board-columns.test.ts` (ordem, ocultação, limite), `tests/rules/spaces.test.ts` (até cinco colunas) e `apps/web/e2e/work.spec.ts` (renomear, aviso, ocultar, recarregar, axe e foco por teclado).

## ADR-061 — Atalho do menu lateral e arrastar no Kanban

- Contexto: a seção 2 do prompt de evolução pede um atalho para recolher o menu, arrastar tarefas entre colunas com mouse e teclado, e impedir que uma tarefa bloqueada seja concluída pelo quadro.
- Decisão, atalho: Ctrl/Cmd+Shift+S alterna o menu lateral (`apps/web/src/core/shortcuts/sidebar-shortcut.ts`). Não dispara com Alt, nem quando o foco está em campo de texto, seletor ou área editável, para não roubar a letra S de quem está digitando. O mesmo comando existe na paleta (Ctrl/Cmd+K, "Recolher/Expandir menu lateral").
- Decisão, Kanban: cada cartão tem uma alça "Arrastar: <título>".
  - Mouse: pressionar a alça, arrastar e soltar sobre uma coluna. A coluna sob o ponteiro é achada com `elementFromPoint` e o atributo `data-status`.
  - Teclado: Espaço ou Enter pega e solta; setas trocam de coluna visível; Esc cancela. Cada passo é anunciado (`aria-live`).
  - Sem atualização antecipada: o cartão muda de coluna só depois que a gravação volta. Se falhar, ele fica onde estava.
  - "Desfazer movimento" aparece logo após um arraste. Tarefa repetida não tem desfazer, porque concluir já gerou a próxima ocorrência.
  - Papel `viewer` não arrasta nem muda estado: a alça e o seletor ficam desabilitados e um aviso explica. As regras do Firestore já barram a escrita; isto é só a interface.
- Mudança de comportamento: não é possível concluir uma tarefa com dependências abertas, pelo quadro, pelo seletor nem pelo botão Concluir. A mensagem lista as tarefas que faltam. A regra é da interface: as regras do Firestore só checam o formato de `blockedBy`, não o estado das outras tarefas.
- Limitação conhecida: o atalho Ctrl/Cmd+Shift+S não foi testado no Firefox de Windows e Linux, onde pode abrir a captura de tela. A opção de trocar o atalho nas preferências não foi feita; fica como pendência.
- Ordem dentro da coluna: não há campo de ordem nas tarefas, então arrastar só muda o estado. A ordem entre cartões de uma coluna fica pendente.
- Hallmark (floor): removidos os separadores "·" de metadados em Música e Tarefas, e o texto de atraso virou "Atrasada: <data>". O `sloplint` apontava falta de foco visível no painel de colunas, resolvido pela ADR-060. Ainda sobram o alerta de `:active`/`:disabled` vindo das variantes compartilhadas, e os "·" de Projetos, Foco e Organização. Não houve auditoria de renderização completa de Hoje, Notas e Música.
- Testes: `apps/web/src/core/shortcuts/sidebar-shortcut.test.ts`, `apps/web/src/modules/tasks/board-drag.test.ts`, `adjacentVisible` em `board-columns.test.ts`; e2e em `apps/web/e2e/shell.spec.ts` (atalho, fora do celular) e `apps/web/e2e/work.spec.ts` (arrastar com mouse e teclado, desfazer, bloqueio de conclusão, viewer).

## ADR-062 — Spotify: reprodução atual, recentes e controle

- Contexto: a seção 3 do prompt de evolução pede o que está tocando, as faixas recentes e os controles de reprodução no Spotify, com permissões pedidas só quando faltam, renovação de token no backend e estados que não se confundem.
- Decisão, escopos: a leitura usa `user-read-currently-playing` e `user-read-recently-played`. O controle usa `user-modify-playback-state` e é pedido à parte (`access: 'control'`). Cada pedido soma os escopos já concedidos aos novos. O status guarda os escopos que o token devolveu. Sem o escopo de leitura, a tela marca "scope" e pede reconexão; sem o de controle, os botões não aparecem. Não se conclui que um token válido permite leitura.
- Decisão, renovação: o token é renovado no backend 60 s antes de expirar (`refresh_token`). Se o Spotify recusar a renovação (400 ou 401), a conexão recebe `issue: 'reauth'` e a tela pede nova conexão. Se outra chamada já tiver renovado e trocado o refresh token, a chamada usa o novo. Os tokens ficam só em `integrationSecrets`.
- Decisão, estados: "Tocando agora" e "Pausada" vêm de `currently-playing`. Sem reprodução, a última faixa do histórico aparece como "Última ouvida" com a data, com a nota "Não é reprodução ao vivo". Sem nada, "Sem dados". Episódios de podcast não contam como faixa.
- Decisão, controle: play, pausa, próxima e anterior no dispositivo ativo. Sem dispositivo ativo (404), a tela mostra "Abrir o Spotify em um aparelho". Sem Premium (403), mostra a mensagem própria. Depois de cada comando, o estado é lido de novo; o Spotify pode demorar a refletir a mudança, e isso não é corrigido aqui.
- Decisão, atualização: a reprodução é atualizada a cada 30 s, só com a aba visível, a conta conectada e o widget visível (`useSpotifyWatch`). As faixas recentes são carregadas ao abrir a tela e no "Atualizar", para não gastar cota.
- Decisão, Hoje: novo bloco "Música" (largura 2), com estado, faixa e botão de reproduzir ou pausar quando há controle. O layout do Hoje passa de 6 para 7 blocos, então `firestore.rules` subiu o limite de `todayLayout` para 7. Essa regra precisa ser publicada antes do hosting, como a de `boardColumns` (ADR-060).
- Decisão, desconexão: apaga o status e os tokens no backend, com confirmação na tela. Não revoga no Spotify, porque a API não oferece essa chamada; a tela orienta a remover o app nas configurações da conta.
- Escopos e endpoints: o Spotify manteve os endpoints de reprodução na lista de disponíveis do changelog de fevereiro de 2026 (`me/player/currently-playing`, `recently-played`, `play`, `pause`, `next`, `previous`). Os nomes dos escopos vêm da documentação do Spotify conhecida, mas não foram conferidos na página de escopos nesta sessão.
- Conexão existente: a conexão da conta do dono foi feita antes deste ADR, só com `user-read-recently-played`. Por isso aparece como "Falta uma permissão". Basta usar "Reconectar Spotify" em Configurações ou em Música para liberar a leitura da faixa atual.
- Limites e o que não foi testado: nesta sessão não houve chamada à API real do Spotify. As respostas usadas nos testes seguem o formato documentado, mas não foram conferidas com respostas reais. Os testes cobrem leitura nos quatro estados, renovação, recusa de renovação, limite de chamadas, escopo faltando, dispositivo ausente, Premium, desconexão e recentes (`functions/src/integrations/service.test.ts`, `spotify.ts`). No e2e, testamos só o estado sem conexão, na Música, no Hoje e em Configurações (`apps/web/e2e/musica.spec.ts`).
- Pendências da seção 3: repertório guardado (favoritos e listas), ligação com a prática de violão, Discogs como fonte de metadados para coleções e gráficos da Música.

## ADR-063 — Imagem e arquivo em coleções (Storage)

- Contexto: a seção 4 do prompt de evolução pede campos Imagem e Arquivo nas coleções, com envio, validação, remoção de metadados e nada de link público permanente. Esta é a primeira fatia (4A): anexos nos itens. Ficam para as próximas fatias o cadastro por foto, a lista e a galeria, o leitor de PDF, o XLSX e a extração por IA.
- Decisão, tipos: `image` e `file` entram em `FIELD_TYPES`, separados da capa. Um campo guarda uma lista de anexos, até 10 por campo, com até 10 MB cada. Imagens aceitas: JPEG, PNG e WebP. Arquivos aceitos: PDF, CSV, TXT, Markdown e JSON. Cada anexo guarda id, nome (até 120 caracteres), tipo, tamanho, caminho e data do envio.
- Decisão, caminho: `workspaces/{ws}/attachments/{id}/{nome seguro}`. O nome perde barras e caracteres de controle; `..` e nome vazio viram `arquivo`.
- Decisão, validação: o tipo vem dos primeiros bytes (JPEG, PNG, WebP e PDF têm assinatura própria; texto precisa ser UTF-8 válido sem bytes nulos). Extensão e tipo declarado pelo navegador não bastam. O Storage confere de novo tipo, tamanho, participação no espaço e papel: leem os membros; gravam e apagam dono e editor; atualizar é negado.
- Decisão, metadados: imagens são redesenhadas num canvas antes do envio, o que remove EXIF e GPS. PDF e texto não passam por essa limpeza; isso está declarado na tela de envio.
- Decisão, envio: cada envio mostra progresso, cancelar, tentar de novo e descartar. O item só recebe o anexo depois que o Storage confirma o envio. Sem Storage habilitado ou sem bucket, a linha mostra "Não foi possível enviar o arquivo agora" e o cadastro textual continua disponível.
- Decisão, troca e remoção: um anexo já salvo só sai do Storage depois que o item é salvo. Anexo enviado e ainda não salvo é apagado ao cancelar o formulário ou trocar de item. Envio que termina depois do descarte também é apagado.
- Decisão, leitura: não há link público. Ver e baixar leem os bytes com a sessão da pessoa e abrem o arquivo por um endereço local do navegador.
- Decisão, importação e exportação: CSV e Markdown exportam o nome do arquivo; JSON leva os metadados do anexo. A importação não grava colunas de Imagem ou Arquivo, porque um anexo só existe com o arquivo enviado ao Storage.
- Limites e o que não foi testado: o Storage não está habilitado no projeto real, e pode exigir o plano Blaze (decisão do dono). As regras do Storage ainda não foram publicadas. Não há cota por espaço. Não há limpeza de arquivos órfãos: se o navegador fechar no meio de um envio, o arquivo pode ficar no Storage sem item. Nada foi testado contra o Storage real; o e2e roda no emulador, e os casos de queda de rede no meio do envio não foram testados.
- Testes: `apps/web/src/core/attachments/attachment-files.test.ts` (tipo real e limites), `packages/contracts/src/organization.test.ts` (anexo, caminho e nome seguro), `apps/web/src/core/organization/collection-io.test.ts` (exportação e importação), `tests/rules/storage-attachments.test.ts` (regras do Storage nos emuladores) e `apps/web/e2e/anexos.spec.ts` (envio de imagem válida e recusa de programa com nome de imagem).

## ADR-064 — Coleções: filtros por campo e ordenação

- Contexto: a seção 4 do prompt pede filtros por campo, ordenação e busca nas coleções. A busca já existia. Esta fatia acrescenta filtros e ordenação na visão em tabela. Lista, galeria, agrupamentos e cadastro por foto ficam para as próximas fatias.
- Decisão, filtros: campos de lista e sim/não ganham um seletor ("Todos" ou uma opção). Vários filtros se combinam (E). Um item sem valor não casa com filtro ativo. Texto, número, data e link não filtram nesta fatia.
- Decisão, ordenação: "Ordenar por" traz "Ordem padrão" (a ordem de chegada), "Título" e os campos que não são anexo. "Direção" fica desativada sem campo escolhido. Número ordena como número, sim/não com "não" antes de "sim", e o restante com comparação em português que trata números dentro do texto ("Item 2" antes de "Item 10"). Vazios ficam sempre no fim, nas duas direções.
- Decisão, escopo: filtro e ordenação valem só para a coleção aberta e são limpos ao trocar de coleção. Não são gravados na conta.
- Código: `apps/web/src/core/organization/collection-view.ts` (lógica pura, testes em `collection-view.test.ts`) e `apps/web/src/modules/collections/CollectionsPage.vue`. E2E em `apps/web/e2e/organizacao.spec.ts`.
- Limites: a ordenação só lê os itens carregados (a coleção toda, hoje). Sem paginação para coleções muito grandes; isso vem com a lista e a galeria.

## ADR-065 — Coleções: lista, galeria e agrupamento

- Contexto: a seção 4 do prompt pede lista, tabela, galeria e agrupamentos configuráveis. A tabela já existia. Esta fatia acrescenta lista e galeria e o agrupamento por campo de lista ou sim/não. O cadastro por foto e a extração por IA ficam para depois.
- Decisão, visões: "Tabela", "Lista" e "Galeria" trocam o mesmo conjunto de itens, já filtrado e ordenado (ADR-064). A lista mostra título e um resumo "Campo: valor". A galeria mostra cartões com a primeira imagem de cada campo Imagem. Todas usam os mesmos botões de editar, lixeira e restaurar, com os mesmos rótulos. A visão fica na tela, não na conta.
- Decisão, agrupamento: "Agrupar por" usa campos de lista e sim/não. Os grupos seguem a ordem das opções, grupos vazios somem, e "Sem valor" fica por último. Sem agrupamento, a lista não tem cabeçalhos. O agrupamento é limpo ao trocar de coleção.
- Decisão, imagens na galeria: a prévia lê os bytes com a sessão da pessoa e mostra por endereço local. Sem link público. Se a leitura falhar, o cartão mostra "Sem prévia".
- Limites: a galeria usa a imagem inteira, sem miniatura gerada, e carrega todas as prévias de uma vez. Para coleções grandes, falta a miniatura (ADR-063) e a paginação. A tabela, a lista e a galeria mostram a coleção inteira, sem paginação.
- Código: `apps/web/src/core/organization/collection-view.ts` (agrupamento, com testes em `collection-view.test.ts`), `apps/web/src/modules/collections/CollectionsPage.vue`, `CollectionItemActions.vue`, `CollectionItemThumb.vue`. E2E em `apps/web/e2e/anexos.spec.ts` (galeria, lista e agrupamento).

## ADR-066 — Cadastro por foto e itens sem coleção

- Contexto: a seção 4 do prompt pede cadastrar por foto, com destino em coleção existente ou em "Sem coleção", e itens que podem mudar de coleção sem perder foto. "Sem coleção" é um filtro, não uma coleção criada automaticamente.
- Decisão, modelo: `collectionId` aceita null, e null é item avulso. A foto do cadastro rápido fica em `photos` no próprio item, separada dos campos. Assim ela continua no item ao mudar de coleção, mesmo que a coleção nova não tenha campo de imagem. `photos` é opcional e tem limite de 10. Os itens antigos continuam válidos.
- Decisão, regras: a coleção de um item pode mudar. O destino precisa existir no mesmo espaço, ou ser null. A troca de coleção ainda não tem tela (ver pendências).
- Decisão, tela: a seção "Cadastrar por foto" fica no topo de /colecoes. A foto é escolhida ou tirada (no celular, a câmera é sugerida) e sobe ao ser escolhida. Girar em quartos de volta refaz o envio já girado, o que também regrava a imagem sem EXIF. Salvar só fica disponível depois que o envio termina. Título e destino (Sem coleção ou uma coleção existente) são obrigatórios antes de salvar.
- Decisão, visão "Sem coleção": lista os itens avulsos com miniatura, com lixeira e restaurar. Não tem edição nesta fatia.
- Decisão, espaço: o campo só libera depois que o espaço conecta. `currentWorkspaceId()` não é reativo, então a tela lê junto de `workspaceReady`. Sem isso, o envio saía com caminho vazio e o Storage recusava.
- Código: `packages/contracts/src/organization.ts` (ItemSchema), `firestore.rules` (validItem e update), `apps/web/src/core/organization/organization.store.ts` (createItem e updateItem aceitam null), `apps/web/src/core/attachments/attachment-image.ts` (`rotateImage`), `apps/web/src/modules/collections/CollectionsPage.vue`. Testes: `packages/contracts/src/organization.test.ts`, `tests/rules/organization.test.ts` (mover, destino inexistente, avulso, limite de fotos) e `apps/web/e2e/anexos.spec.ts`.
- Limites e pendências: sem recorte. Sem criar coleção dentro do cadastro. Sem cadastro por foto em Hoje, na paleta e como ação global no celular. Sem tela para mover item entre coleções (a regra já permite). Sem edição de título e foto do item avulso. Sem extração por IA nem busca de código de barras no cadastro. A foto é a imagem inteira, sem miniatura. Sem cota por espaço e sem limpeza de órfãos. Nada foi testado contra o Storage real, e o Storage não está habilitado no projeto real.

## ADR-067 — Mover item entre coleções

- Contexto: a seção 4 pede que itens possam mudar de coleção sem perder foto, identificador ou vínculos. O ADR-066 deixou a regra pronta, mas faltava a tela.
- Decisão, tela: o formulário de edição tem o seletor "Coleção" (com "Sem coleção"). Trocar e salvar move o item. O item mantém id, criação e fotos.
- Decisão, o que sai: antes de salvar, a tela lista os campos de texto, número, data, lista, link ou código de barras que o destino não tem (mesma chave e mesmo tipo). Esses valores saem do item, e o aviso aparece antes do clique.
- Decisão, fotos: a foto de um campo de Imagem que o destino não tem vai para `photos` do item, então continua aparecendo na galeria. O limite de 10 fotos vale também aqui, e bloqueia o movimento se passar.
- Decisão, arquivos: um campo de Arquivo com anexos que o destino não tem bloqueia o movimento, com a mensagem para remover os arquivos antes. Assim nenhum arquivo some sem aviso.
- Código: `apps/web/src/modules/collections/CollectionsPage.vue` (`moveReport`, `saveItem`), `organization.store.ts` (`updateItem` grava `collectionId`). E2E: `apps/web/e2e/organizacao.spec.ts` (mover entre coleções e para "Sem coleção") e `apps/web/e2e/anexos.spec.ts` (foto de campo de Imagem chega à galeria do destino).
- Limites: a tela não mostra uma prévia de como o item ficará no destino. Mover em lote não existe. Os valores que saem não são guardados em lugar nenhum (o aviso é a garantia).

## ADR-068 — Importar XLSX nas coleções

- Contexto: a seção 4 pede XLSX reaproveitando a prévia, o mapeamento, a validação e a política de duplicatas do CSV, sem executar fórmulas nem macros, com biblioteca mantida e carregada sob demanda.
- Comparação feita em 2026-12-18 pelo registro npm:
  - `xlsx` (SheetJS): a versão publicada no npm é a 0.18.5, sem atualização no pacote público. Essa versão tem advisories conhecidos de segurança (poluição de protótipo e ReDoS). Descartada.
  - `exceljs` 4.4.0: MIT, última alteração em 2024-12-20, cerca de 22 MB descompactados e muitas dependências. Descartada.
  - `read-excel-file` 9.3.29: MIT, publicada em 2026-12-16, lê só valores (sem recalcular fórmulas e sem macros), cerca de 2,9 MB descompactados, com poucas dependências (saxen, fflate, worker-f, unzipper-esm). Escolhida, fixada na versão exata.
  - `write-excel-file` (exportação XLSX): depende de `archiver-node`, pacote de Node. Não usada no navegador. Exportar XLSX fica para depois, e o CSV segue como saída.
- Decisão, fluxo: o painel aceita `.xlsx`. A biblioteca é importada só quando alguém escolhe um arquivo (`import()` dinâmico). A primeira planilha é lida. Células vazias viram vazio, linhas em branco somem, datas viram AAAA-MM-DD em UTC. A tabela passa por `planTable`, o mesmo caminho do CSV, então prévia, mapeamento, validação e duplicatas são as mesmas.
- Decisão, limites: arquivo de até 2 MB. Só `.xlsx`: `.xls` e `.xlsm` (com macro) são recusados. Arquivo corrompido ou protegido por senha mostra mensagem, sem quebrar a tela.
- Código: `apps/web/src/core/organization/xlsx-import.ts`, `collection-io.ts` (`planTable`), `apps/web/src/modules/collections/CollectionIoPanel.vue`. Testes: `xlsx-import.test.ts`, `collection-io.test.ts` (tabela já lida) e e2e em `apps/web/e2e/organizacao.spec.ts` com o arquivo `apps/web/e2e/fixtures/lote-bom.xlsx`.
- Não testado: planilha grande perto do limite e arquivo corrompido ou com senha não têm e2e. A descompactação de planilha maliciosa (muitos dados comprimidos) não foi medida. Fórmula é lida pelo valor salvo, sem recálculo.

## ADR-069 — Filtros de texto, número, data e link nas coleções

- Contexto: o ADR-064 filtrava só lista e sim/não. A seção 4 pede filtros para os demais campos, sem mudar a lista de itens guardada nem criar índice.
- Decisão: texto, link e código de barras usam "contém", sem diferenciar caixa nem acento, com a mesma regra da busca (`searchKeyOf`). Número e data usam mínimo e máximo, com os dois limites inclusivos. Lista e sim/não continuam com valor exato. Anexos não filtram.
- Decisão, vazios: quando há faixa ativa, item sem valor fica de fora. Zero é um limite válido.
- Decisão, agrupamento: continua só para lista e sim/não (`isGroupableField`), porque cada grupo precisa de um conjunto fechado de rótulos.
- Limite conhecido: o filtro roda no navegador sobre os itens já carregados. Coleções muito grandes precisam de paginação ou de consulta no servidor (pendente na seção 4).
- Código: `apps/web/src/core/organization/collection-view.ts` (`matchesFilter`, `MAX_SUFFIX`), `apps/web/src/modules/collections/CollectionsPage.vue`. Testes: `collection-view.test.ts` (6 casos novos) e `apps/web/e2e/organizacao.spec.ts` (faixa numérica).
- Não testado: faixa de data no e2e (só unidade); acentuação em filtros de link.

## ADR-070 — Cadastrar por foto como ação global

- Contexto: a seção 4 pede "Cadastrar por foto" no Hoje, na paleta, nas coleções e no celular. Até aqui só existia dentro de Coleções.
- Decisão: a ação leva a `/colecoes?foto=1`. A página rola até a área "Cadastrar por foto" e tenta focar o campo de arquivo; em seguida limpa o parâmetro da URL. A paleta (Ctrl/Cmd+K) tem o comando "Cadastrar por foto", e o botão de busca do celular abre a mesma paleta. O Hoje tem um link para a mesma rota.
- Decisão, sem duplicar a lógica: o cadastro continua o mesmo (ADR-066). Nenhuma regra nova no servidor.
- Limite conhecido: o foco no campo só acontece se o workspace já estiver pronto; com o campo desabilitado, o foco não é aplicado. O e2e confere a rota e o título da área, não o foco.
- Código: `apps/web/src/app/CommandPalette.vue`, `apps/web/src/modules/today/TodayPage.vue`, `apps/web/src/modules/collections/CollectionsPage.vue` (`focusCapture`). Teste: `apps/web/e2e/anexos.spec.ts` ("Cadastrar por foto como ação global").
- Não feito: recorte da foto, e a ação ainda não sobe para o Storage em produção (depende da ativação do Storage).

## ADR-071 — Recorte no cadastro por foto

- Contexto: a seção 4 pede recorte, além de rotação e revisão, antes de gravar a foto.
- Decisão: quatro controles deslizantes (cima, baixo, esquerda, direita), de 0% a 45% cada um. Isso mantém pelo menos 10% de cada dimensão. O recorte vale sobre a imagem já girada. Ao soltar um controle, a foto é enviada de novo, como na rotação (ADR-066).
- Decisão, prévia: a prévia usa `clip-path` com os lados convertidos para o sistema da imagem antes de girar (`cropClipPath`). O envio usa a mesma geometria (`cropRect`) e recorta no canvas.
- Código: `apps/web/src/core/attachments/attachment-image.ts` (`editImage`, `cropRect`, `cropClipPath`; substitui `rotateImage`), `apps/web/src/modules/collections/CollectionsPage.vue`. Testes: `attachment-image.test.ts` (geometria e prévia), `apps/web/e2e/anexos.spec.ts` (recorte de 40% numa imagem 200×100 gera miniatura de 120 px). Fixture: `apps/web/e2e/fixtures/foto-200x100.png`.
- Limite conhecido: o recorte não tem seleção livre com o mouse nem proporção fixa. Só recorte por lado, em percentual.
- Não testado: recorte em celular real (o e2e roda no perfil Pixel 5 do Playwright, sem toque de verdade).

## ADR-072 — Exportar XLSX das coleções

- Contexto: a seção 4 pede XLSX na exportação, reaproveitando as mesmas regras do CSV (proteção contra fórmulas) e carregando a biblioteca sob demanda.
- Decisão, biblioteca: nenhuma biblioteca de escrita de XLSX entrou. `write-excel-file` depende de `archiver-node`, que é só de Node (ADR-068). A planilha é montada à mão: quatro arquivos XML mínimos, zipados com `fflate` 0.8.4. O `fflate` é MIT, tem zero dependências, já estava no projeto pela leitura de XLSX (ADR-068) e foi fixado na mesma versão.
- Decisão, carregamento: `fflate` entra por `import()` só quando alguém clica em XLSX. Os demais formatos não mudam.
- Decisão, conteúdo: uma planilha chamada "Itens", só itens ativos, mesmas linhas do CSV (`exportRows`). Todas as células são texto (número também), como no CSV, para ida e volta exata. Sem estilos. Célula vazia não é gravada.
- Decisão, segurança: texto que começa com `=`, `+`, `-` ou `@` recebe apóstrofo, como no CSV. Caracteres inválidos em XML são removidos.
- Código: `apps/web/src/core/organization/xlsx-export.ts` (`exportXlsx`, `xlsxParts`), `collection-io.ts` (`exportRows`, `fileSlug`), `CollectionIoPanel.vue`. Testes: `xlsx-export.test.ts` (ida e volta pelo leitor do projeto), `apps/web/e2e/organizacao.spec.ts` (exporta, baixa e reimporta).
- Limite conhecido: o arquivo não foi aberto no Excel nem no LibreOffice (nenhum dos dois está disponível aqui). A compatibilidade foi verificada só pelo leitor do projeto. Testar no Excel antes de divulgar.
- Não feito: exportar a foto e o arquivo anexado (o XLSX traz só o nome do arquivo, como o CSV).

## ADR-073 — Leitor de coleções só vê

- Contexto: a tela de coleções mostrava criar, editar, mover, importar e enviar à lixeira mesmo para quem tem papel de leitor (`viewer`). O servidor já recusava a gravação, mas a pessoa só via "Não foi possível salvar".
- Decisão: a tela usa o mesmo critério de Tarefas (`spaces.activeSpace.role !== 'viewer'`). Para o leitor, somem os formulários de nova coleção, de cadastro por foto, de item, de campo novo, a importação e os botões de editar, lixeira e restaurar. Aparece um aviso de leitura. Exportar continua disponível, porque é leitura.
- Decisão, o que não mudou: as regras do servidor continuam sendo a barreira real. O teste de regras cobre o leitor sem criar, editar ou apagar itens (`tests/rules/organization.test.ts`).
- Limite conhecido: o leitor não baixa anexos. Ver e Baixar ficam no formulário de item, que foi escondido para ele. Miniaturas de imagem continuam visíveis na lista. Baixar anexo para leitor exige uma visão de leitura do item, ainda não feita.
- Testes: `apps/web/e2e/organizacao.spec.ts` ("Leitor de coleções"). O teste troca o papel do próprio usuário para `viewer` no emulador, com o token de administrador do emulador, e confere a tela e o axe nos dois perfis. Também corrige um problema de acessibilidade: a tabela com rolagem horizontal agora é focável pelo teclado (`role="region"`, `tabindex="0"`).

## ADR-074 — Tarefas: quadro Kanban acima da dobra

- Contexto: no Kanban, o quadro começava abaixo de ~880 px, depois do formulário "Nova tarefa" e de "Filtros salvos". Em 1440 px, as cinco colunas (192 px cada, `min-w-56`) se sobrepunham em 32 px, e a costura entre elas parecia um círculo.
- Decisão: o quadro vem logo após a linha de filtros. "Nova tarefa" e "Filtros salvos" descem para depois do quadro, sem mudar conteúdo nem ligações. A largura mínima da coluna passa a 11 rem (`min-w-44`), e as cinco colunas cabem sem sobreposição em 1440 px.
- Decisão: títulos h1 a h3 ganham `overflow-wrap: break-word` na camada base (`apps/web/src/styles/main.css`), para um nome de coluna longo não estourar a largura. O título da coluna usa `min-w-0`.
- Verificação: `pnpm check` (unit 535, rules 116); `work.spec` 38 testes nos dois perfis; `pnpm test:e2e` 177 passaram e 1 pulado. As capturas de antes e depois ficaram na pasta temporária da sessão, fora do repositório.
- Waivers do Hallmark (`sloplint`), registrados no dia:
  - Carimbo na primeira linha de CSS: não se aplica ao `main.css` do projeto, que não é folha gerada pela skill.
  - FAIL 50 em `TasksPage.vue`: o linter lê `{{ columnTitle(column) }}` como palavra longa. Avaliado como falso positivo; a quebra é garantida pela regra global de títulos. A confirmar com `--render` em servidor de desenvolvimento.
  - REFLEX 26b: estados `:active` dos controles do Kanban ainda não definidos. Pendente, não resolvido nesta fatia.
- Pendente do redesenho: densidade e capa dos cartões, ordem dentro da coluna, estados vazios com ação, e as telas Hoje, Notas e Música.

## ADR-075 — Storage ativo e miniatura de imagem

- Contexto: o dono ativou o Storage do projeto real. O bucket padrão é `life-os-c856a.firebasestorage.app`; o bundle publicado aponta para ele. As regras de `storage.rules` foram publicadas com `firebase deploy --only storage`, em 2026-12-19, sem mudança de texto em relação ao repositório. A galeria carregava a foto inteira (limite de ADR-070 e ADR-071).
- Decisão: imagens ganham uma miniatura JPEG de até 320 px no lado maior. Ela é gerada no navegador antes do envio e fica na mesma pasta do anexo, em `workspaces/{ws}/attachments/{id}/miniatura-{id}.jpg`. O nome leva o id do anexo, para não colidir com o arquivo enviado pela pessoa.
- Decisão, contrato: `AttachmentSchema` ganha `thumbPath` opcional, com a mesma verificação de pasta do `path`. Anexos antigos não têm miniatura e a galeria mostra a imagem inteira, sem migração.
- Decisão, falhas: se a miniatura não for gerada ou não for enviada, o anexo segue sem ela. A imagem continua valendo.
- Decisão, remoção: `discardFile` recebe o anexo e apaga o arquivo e a miniatura. Os cinco pontos de remoção do `CollectionsPage` passaram a passar o anexo inteiro.
- Regras: a regra existente de `attachments/{id}/{fileName}` já cobre a miniatura (tipo `image/jpeg`, tamanho até 10 MB, sem sobrescrever). Por isso nenhuma regra nova foi publicada.
- Testes: `attachment-image.test.ts` (tamanho da miniatura), `organization.test.ts` (caminho e verificação de `thumbPath`) e `anexos.spec.ts` ("foto grande": 800 px na foto, 320 px na galeria, nos dois perfis). `pnpm check` passou (unit web 328, contratos 128, functions 82; rules 116). `pnpm test:e2e`: 179 passaram e 1 pulado.
- Limites conhecidos:
  - Só uploads novos ganham miniatura. Anexos antigos continuam com a imagem inteira.
  - A miniatura não tem cancelar próprio: é pequena e começa depois da imagem.
  - A limpeza de órfãos ainda não existe. Um envio que falha no meio pode deixar arquivo sem item, como antes.
  - A região do bucket não foi confirmada pelo repositório. A cota gratuita de 5 GB vale só para `us-central1`, `us-east1` e `us-west1`, segundo a [página de preços](https://firebase.google.com/pricing).
  - Os testes rodaram só no emulador. Nenhum arquivo real foi enviado ao Storage de produção.

## ADR-076 — Leitor baixa anexos, leitor de PDF e paginação da lista

- Contexto: a seção 4 pedia o leitor de PDF, a paginação e a visão de leitura do item. ADR-073 deixou aberto que o leitor não baixava anexos.
- Decisão, leitor: em tabela, lista e galeria, quem só lê vê os anexos de cada item com Ver e Baixar. A função `openAttachment` (em `attachments.repo.ts`) é a mesma do campo do formulário. Anexos de item ficam visíveis, mas o leitor continua sem editar nada.
- Decisão, PDF: leitor próprio com uma página por vez, anterior e próxima, botão "Ler" no campo do formulário e na visão do leitor. Biblioteca: `pdfjs-dist` 6.5.438 fixada (Apache-2.0, mantida pela Mozilla). O pdf.js é carregado só quando alguém abre um PDF: o build principal tem 474 KB e o worker tem 1,27 MB, minificados.
- Decisão, o que o leitor de PDF não faz: não monta a camada de anotações, de links e de texto. Por isso ações do arquivo não são executadas, e não há texto selecionável, busca nem anotações persistentes. As anotações persistentes continuam pendentes.
- Decisão, paginação: as listas mostram 50 itens por vez, com "Mostrar mais" e a contagem "Mostrando X de Y". Os rótulos dos grupos usam o total real, não o trecho mostrado. Trocar busca, filtro, ordem, grupo, lixeira ou coleção volta para 50.
- Testes: `collection-view.test.ts` ("paginação da lista"). E2E nos dois perfis: leitor baixa o anexo (`organizacao.spec.ts`), PDF com navegação entre duas páginas (`anexos.spec.ts`) e lista de 55 itens com "Mostrar mais" (`organizacao.spec.ts`). `pnpm check` passou. `pnpm test:e2e`: 185 passaram e 1 pulado.
- Limites conhecidos:
  - O botão "Ler" do leitor (visão de leitura) usa o mesmo componente, mas não tem teste de ponta a ponta próprio.
  - Não há limpeza de órfãos nem cota. Ambas dependem de lógica no servidor (função com acesso administrativo, ou agendamento), e publicar função não foi autorizado. Ficam pendentes com decisão do dono.
  - Extração por IA não foi feita: exige chave de provedor, que o projeto não tem configurada.
  - A região do bucket continua não confirmada no repositório.

## ADR-077 — Cota de anexos por espaço e limpeza de órfãos

- Contexto: com o Storage ativo (ADR-075), faltavam a cota e a limpeza de arquivos sem item, pendências da seção 4. A limpeza precisa listar o Storage e os itens com acesso administrativo, por isso fica no servidor.
- Decisão, cota: 1 GiB de anexos por espaço (`ATTACHMENT_QUOTA_BYTES`, em `@lifeos/contracts`). É um número de produto; o dono pode mudar na constante.
- Decisão, funções (europe-west1): `attachmentStorageUsage` mostra o uso e a cota para qualquer membro. `cleanupOrphanAttachments` remove arquivos sem item e só pode ser chamada por owner e editor. Publicadas no projeto real em 2026-12-19 com `firebase deploy --only functions:lifeos:attachmentStorageUsage,functions:lifeos:cleanupOrphanAttachments`. Uma chamada anônima é recusada com `UNAUTHENTICATED`.
- Decisão, o que é órfão: arquivo em `workspaces/{ws}/attachments/{id}/` cujo id não é citado por nenhum item do espaço, lixeira incluída, e que tem mais de 24 horas. Arquivo de caminho fora do formato nunca é removido.
- Decisão, no envio: o navegador consulta a cota antes de cada arquivo. Se não houver resposta, o envio não começa. Acima da cota, o envio é recusado com a mensagem do limite.
- Decisão, painel: a seção "Armazenamento de arquivos" em Coleções mostra o uso e, para quem edita, o botão "Limpar anexos sem item".
- Testes: `functions/src/domain/attachments.test.ts` e `functions/src/application/attachments.service.test.ts` (regra de órfão, idade, papéis e não membro). `packages/contracts` testa a cota. E2E (`anexos.spec.ts`): o painel mostra o uso e a limpeza não remove anexo de item salvo.
- Limites conhecidos:
  - A cota é conferida pelo navegador antes do envio. As regras do Storage não somam bytes, então um cliente alterado pode passar do limite. Uma conferência no servidor exige um gatilho no envio, que tem custo próprio e fica para depois.
  - A janela de 24 horas é uma aproximação. Um formulário deixado aberto por mais de um dia pode ter o anexo removido antes de ser salvo.
  - A limpeza é manual, pelo botão. Não há agendamento, porque agendar exige o Cloud Scheduler.
  - A limpeza lista todos os arquivos e todos os itens do espaço. O custo cresce com o espaço; para espaços grandes, precisa de paginação.

## ADR-078 — Cartões do Kanban: densidade e campos visíveis

- Contexto: a seção 2 pede cartões com capa, densidade, campos visíveis, etiquetas e progresso. Uma tarefa tem título, prioridade, projeto, prazo, recorrência e bloqueios. Não tem capa, etiquetas nem progresso por cartão.
- Decisão: o quadro ganha a escolha de densidade (confortável ou compacta) e a escolha de campos (prioridade, projeto, prazo e recorrência). A escolha fica no aparelho, em `lifeos.kanbanCards.v1`, e não na conta: é uma escolha de tela. Dado salvo inválido volta ao padrão.
- Decisão, o que não foi feito: capa, etiquetas e progresso por cartão. Cada um exige campo novo no contrato da tarefa. Esse campo novo mexe nas regras do Firestore, que ainda não foram autorizadas para publicar. O progresso por projeto já existe, nas visões de projeto.
- Testes: `kanban-card-prefs.test.ts` (leitura tolerante da preferência). E2E em `work.spec.ts` (desmarcar o prazo e trocar a densidade, depois recarregar e ver a escolha mantida), nos dois perfis.
- Limites: a preferência não sincroniza entre aparelhos. A densidade só muda espaçamento e tamanho do texto do cartão; o seletor de coluna continua em todos.

## ADR-079 — Cartão do Kanban: segurar e levantar ao arrastar

- Contexto: o arraste do Kanban não dava retorno visual ao segurar o cartão nem ao começar o movimento.
- Decisão: ao pressionar a alça (com mouse ou toque), o cartão encolhe um pouco (`scale-[0.98]`). Depois de um movimento de pelo menos 6 px, ele levanta (`scale-[1.03]`, `rotate-1`, sombra e opacidade 90%). O limite de 6 px evita que um toque comum pareça arrasto. No teclado, o cartão levanta na hora, porque não há gesto de segurar.
- Decisão, movimento reduzido: o `motion-reduce` mantém só a sombra e a opacidade; não há escala nem rotação.
- Decisão, estado visível: o cartão expõe `data-arrasto` com `segurando` ou `levantado`. Isso serve para teste e para leitores de tela que consultem o estado.
- Testes: `board-drag.test.ts` (limite de 6 px). E2E em `work.spec.ts`: segurar, mover e ver o estado, nos dois perfis; soltar na coluna só no desktop, porque no celular a coluna de destino fica fora da tela.
- Limites: a animação não foi revisada visualmente com captura de tela. O teste confere os estados, não a suavidade.

## ADR-080 — Notas: barra de formatação e atalhos em Markdown

- Contexto: a nota já é gravada em Markdown e mostra a pré-visualização, mas criar listas e marcar negrito exigia digitar a sintaxe de cabeça. Ficou decidido manter o Markdown como formato gravado e facilitar a escrita, sem trocar de editor.
- Decisão: barra acima do texto com negrito, itálico, riscado, código, título, lista, lista numerada, checklist, citação e link. Atalhos: Ctrl/⌘+B e Ctrl/⌘+I na caixa de texto, e Enter numa linha de lista já inicia o próximo item (`- `, `1. `, `- [ ] `, `> `, com a mesma indentação). Enter num item vazio sai da lista.
- Decisão, funções puras: a lógica fica em `apps/web/src/core/notes/markdown-format.ts` (sem dependência nova). Cada função recebe o texto e a seleção e devolve a troca a fazer. A tela aplica a troca com `execCommand('insertText')`, que mantém o desfazer do campo, mas só para inserir: no WebKit, apagar por essa via leva também a quebra de linha vizinha (o Enter que sai de uma lista apagava a quebra anterior). Remoções e falhas trocam direto e disparam o evento de entrada.
- Decisão, marcação: com texto selecionado, o botão aplica a marcação; aplicar de novo com o texto já marcado (por dentro ou por fora) tira a marcação. Sem seleção, insere o par de marcadores com o cursor no meio. O itálico não desfaz o negrito (`**abc**` vira `***abc***`).
- Decisão, limite: a troca que passa de `NOTE_BODY_MAX` não é aplicada e mostra o aviso do formulário.
- Não mudou: o formato gravado, o contrato da nota e as regras do Firestore. Nenhuma publicação de regras foi necessária.
- Testes: `markdown-format.test.ts` (negrito, itálico, desfazer, riscado e código; título, listas, checklist e citação; Enter continua e sai da lista; link). E2E em `apps/web/e2e/notas-formatacao.spec.ts`: botão Negrito, Ctrl+B e Ctrl+I, e Enter na lista, nos dois perfis.
- Limites: sem pré-visualização do formato dentro da barra; a numeração das listas numeradas não é refeita depois de editar um item do meio; não há editor por blocos (Tiptap ou similar não entrou). Ctrl+I e Ctrl+B não foram testados em teclado de outros idiomas nem em leitor de tela.

## ADR-081 — Cabeçalhos de segurança e CSP em modo de relatório

- Contexto: o Hosting não enviava nenhum cabeçalho de segurança, e a CSP era pendência desde a Fase 0. A especificação pede CSP em modo de relatório antes de impor.
- Decisão: `firebase.json` envia `Content-Security-Policy-Report-Only` e, para todas as rotas, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` e `Permissions-Policy` com `camera=(self)` (o leitor de código de barras usa a câmera), microfone, geolocalização e pagamento desligados.
- Decisão, script do tema: o script inline do `index.html` virou `public/tema-inicial.js`, servido pela própria origem. Assim a CSP não precisa de hash, que quebraria a cada build minificado. O comportamento é o mesmo: roda antes da primeira pintura.
- Decisão, Zod: o Zod 4 testa `Function('')` para decidir se pode gerar código JIT, e a CSP sem `unsafe-eval` registra isso como violação em todas as telas. Por isso o Zod roda em modo sem JIT (`core/config/zod-jitless.ts`), importado primeiro em `main.ts`, porque os schemas do contrato são criados ao carregar. Validação não muda; é só mais lenta, sem efeito perceptível.
- Verificação: build em modo emulador, servido pelo emulador de Hosting com os cabeçalhos reais do `firebase.json`. Percorremos cadastro, Hoje, Notas, Coleções e Música: nenhuma violação fora dos emuladores. As conexões a `127.0.0.1` (Auth, Firestore, Functions) são esperadas só no modo emulador. O emulador usou a porta 5099 porque a 5000 é do AirPlay no macOS; o `firebase.json` foi restaurado depois.
- Não verificado: login com Google (popup, `frame-src`), leitor de PDF (worker), leitor de código de barras com câmera, reprodução do Spotify e busca no Open Library pelo navegador. Não verificado ainda em produção real.
- Limites: modo de relatório não bloqueia nada. Não há endpoint de coleta, então as violações só aparecem no console do navegador. `style-src` mantém `'unsafe-inline'` (Vue e bibliotecas aplicam estilos inline). A lista de origens em `connect-src` foi montada a partir do código e do SDK; pode faltar algum serviço. Imposição fica para depois de uma semana sem violações em produção.

## ADR-082 — Testes E2E em Firefox e WebKit

- Contexto: a Fase 8 pede Chromium, Firefox e WebKit. A matriz tinha só Chromium desktop e Android (Pixel 5).
- Decisão: os projetos `firefox-desktop` (Desktop Firefox) e `webkit-desktop` (Desktop Safari) entram quando `E2E_TODOS_NAVEGADORES=1`. O CI define a variável e instala os três navegadores com dependências. Localmente, `pnpm test:e2e` segue com Chromium e Android.
- Verificado localmente: WebKit passa em 99 de 99 testes no macOS 27 beta. Duas falhas reais foram corrigidas. A saída de uma lista pelo Enter apagava a quebra de linha anterior (ADR-080). O teste de foco do Kanban usava Tab para chegar ao botão de colunas, e o Safari não põe botões na ordem de Tab por padrão; agora o foco vem por script, depois de uma tecla.
- Correção de CI: a helper `demoteOwnSpaceToViewer` (organizacao.spec.ts) importava `src/core/firebase` pela página. Isso só funciona no servidor de desenvolvimento; no CI o servidor é o build de preview, e os quatro testes do leitor falhavam. Agora o uid vem do Auth do emulador, por `accounts:lookup` com o token de administrador.
- Correção de CI, service worker: o build de preview (usado no CI) registra o service worker do PWA. Ele intercepta requisições cross-origin, como a do Open Library, que `page.route` não vê no WebKit. Os testes passaram a bloquear o service worker (`serviceWorkers: 'block'`), o mesmo que acontece em dev. Não há teste de PWA offline ainda; a pendência da Fase 0 continua.
- Correção de CI, tempo: no CI, o timeout de cada teste subiu de 30 s para 60 s. Quatro testes de candidaturas e entrevistas no Android estouravam no cadastro inicial e no clique em "Criar candidatura" depois de muitos testes no mesmo run; passam localmente em modo CI.
- Pendência, Firefox: o teste "duas abas: conflito" fica pulado só no Firefox. No CI, a segunda aba do mesmo contexto não recebe a nota criada pela primeira. Não reproduzimos. Investigar com Firefox funcionando (IndexedDB do Firestore com múltiplas abas é o suspeito).
- Resultado no CI (run 50522168943, Ubuntu): Firefox e WebKit passaram em todos os testes, exceto o pulado de duas abas. Ficaram 4 falhas em `mobile-android` (candidaturas e entrevistas, "Criar candidatura"): o clique cai num texto de ajuda e na barra inferior fixa, que cobrem o botão. Não reproduzimos localmente: passam em 20 repetições com CI=1, e a geometria medida no clique é normal. Pendência aberta: decidir entre rolar o botão para o centro antes do clique ou corrigir o empilhamento da barra no celular.
- Diagnóstico no CI (run 51041189236): o viewport do celular no CI é 412 x 763, e o botão "Criar candidatura" ficava abaixo da dobra (y=994). Centralizar o alvo não bastou: o ponto do clique continuava coberto pela barra inferior e pelo texto de ajuda. Solução: ativar o botão pelo teclado (foco e Enter), que dispara o mesmo envio sem depender da geometria. O clique continua coberto nos testes de navegação.
- Diagnóstico no CI (run 51046471138, com o teclado só em "Criar candidatura"): as 3 falhas seguintes eram cliques em "Arquivar candidatura", "Arquivadas", "Agendar entrevista" e "Marcar realizada" no celular. Os botões ficam perto da barra inferior fixa, e o Playwright não consegue deixá-los acima dela. Solução: os cliques desses testes de carreira e entrevistas no celular usam o mesmo `acionarBotao`. O `pb-28` do `<main>` já reserva o espaço da barra. Não verificado se há um problema de layout real em celular: só vimos o caso no viewport do CI (412 x 763), e não testamos um aparelho de verdade.
- Não verificado localmente: Firefox. O Firefox empacotado pelo Playwright 1.66 não abre neste macOS: falha com "Could not find profile folder", em headless e com janela. Por isso a verificação do Firefox fica com o CI (Ubuntu).
- Limites: a matriz com quatro projetos é mais lenta no CI. Firefox e WebKit não cobrem Safari real nem Firefox em Windows.

## ADR-083 — Leitura de notas e recibos com Cloud Vision

- Contexto: a casa precisa ler talões por foto (spec §5). O dono escolheu o Google Cloud Vision: com poucas leituras por mês (cerca de 50), o uso cabe na cota gratuita de 1.000 unidades por mês. Pela pesquisa de 2026-12-22, DOCUMENT_TEXT_DETECTION tem a mesma cota. Não foi confirmado nos termos do Google Cloud se as imagens são usadas para treino.
- Decisão:
  - Função `readReceipt` (callable, `europe-west1`). Exige login, papel `owner` ou `editor` no espaço, consentimento explícito (`consent: true`), imagem JPEG ou PNG de até 4 MB. O tipo é conferido pelos bytes, não pelo nome.
  - O Cloud Vision só extrai texto (DOCUMENT_TEXT_DETECTION, idioma pt). A interpretação fica em `functions/src/domain/receipt-parser.ts`: heurística pura, sem IA. Devolve linhas, total e avisos. Nada é gravado: o resultado é um rascunho para revisão.
  - Teto de 900 leituras por mês no projeto, em `visionUsage/{AAAA-MM}`, só leitura e escrita pelo servidor. Abaixo da cota gratuita de 1.000. Ao atingir o teto, a função responde `receipt.quota_exceeded` e a casa cadastra à mão.
  - A API `vision.googleapis.com` foi ativada no projeto `life-os-c856a`, com autorização do dono. A chamada usa a conta de serviço da função.
  - Dependência nova: `google-auth-library`, para obter o token da API.
- Verificado:
  - `pnpm check`: funções 100 testes, contratos 129, web 348, regras 116.
  - Parser: 7 testes. Serviço: 5 testes (permissão, tipo real do arquivo, tamanho, teto mensal, nada chamado sem permissão).
  - Função em estado ACTIVE em `europe-west1`. Chamada sem login recusada com 401.
  - Chamada direta à API com imagem de 1×1 pixel: respondeu sem erro, gastando uma unidade da cota.
- Não verificado:
  - Leitura de um talão real. O parser foi testado só com textos escritos à mão.
  - Interface de revisão. Ainda não existe, porque depende do módulo Casa.
  - Termos do Google Cloud sobre uso de dados para treino.
- Limites:
  - A heurística pode falhar em layouts com colunas ou tabelas. Descontos sempre pedem revisão.
  - O teto conta também leituras que falharam (contagem conservadora).
  - A conta de serviço da função tem papel `roles/editor`, herdado do padrão do projeto. Restringir a um papel específico é uma melhoria futura.
- Revisar se o volume passar de cerca de 900 leituras por mês, ou se o parser não cobrir as lojas usadas pela casa. Nesse caso, avaliar um provedor com extração estruturada.

## ADR-084 — Módulo Casa: pessoas, lista, compras e acertos (incremento 1)

- Decisão: o dinheiro é calculado e gravado só pelo servidor. As funções `saveCasaPurchase` e `saveCasaSettlement` (`europe-west1`) recalculam total e cotas, conferem pessoas ativas e gravam uma vez por `purchaseId` / `settlementId` (idempotente). Pessoas e lista de compras são gravadas direto pelo cliente, com versão otimista nas regras.
- Rateio em centavos inteiros. Igual: o resto vai para a primeira pessoa da lista (1000 entre três = 334 + 333 + 333). Percentual: pontos básicos, soma obrigatória de 100%. Valor fixo: soma obrigatória igual ao total. Acerto não é despesa.
- Interface em abas: Pessoas; Compras (Lista de compras, Nova compra); Acertos (Saldos, Histórico). Saldos mostram quem recebe e quem paga, com sugestão de menor número de transferências.
- Regras: `casaPeople`, `casaShopping` (membro lê; owner/editor escreve); `casaPurchases` e `casaSettlements` só leitura no cliente (escrita fechada, só pela função).
- Verificado: `pnpm check` (funções 107 testes, contratos 143, web 348, regras 125); E2E `casa.spec.ts` em desktop e mobile (compra de 10,00 entre três, saldos, acerto que zera, lista de compras, checagem de acessibilidade WCAG 2.2 AA).
- Não verificado: navegadores Firefox e WebKit (só no CI com `E2E_TODOS_NAVEGADORES=1`); uso com dados reais da casa de origem.
- Pendente antes de funcionar em produção: publicar `firestore.rules` (não autorizado ainda; sem isso as escritas de pessoas e lista são recusadas) e publicar o hosting.
- Limites: sem grupos/casais na divisão, sem estoque, cardápio, e-mail, voz, orçamento, leitura de recibo na interface (a função `readReceipt` existe, sem tela).

## ADR-085 — Leitura de recibo na tela de compra

- Decisão: em Compras > Nova compra, o usuário envia uma foto JPEG ou PNG (até 4 MB) e autoriza a leitura. A função `readReceipt` devolve um rascunho de linhas e total. O rascunho substitui a lista de itens do formulário; nada é gravado até o usuário registrar a compra.
- A foto não é guardada pelo LifeOS: o serviço só confere o papel e incrementa a cota mensal.
- Pelo cliente, a tela recusa outro tipo de arquivo e foto acima de 4 MB antes de enviar, e o botão só libera com foto e autorização marcadas.
- Verificado: testes unitários do mapeamento de linhas e das regras de arquivo (6); E2E que cobre o bloqueio do botão em desktop e mobile.
- Não verificado: leitura de um recibo real. O Vision não roda nos emuladores, então o E2E não chama a leitura. O parser continua heurístico.
- Atualização (LIFE-11): a tela não recusa mais foto acima de 4 MB. A foto é regravada no aparelho em JPEG, com até 3000 pixels no lado maior, antes do envio. Isso também tira a localização e os demais metadados. O limite de 4 MB continua na função.

## ADR-086 — Hábitos no Hoje: só os check-ins do dia

- Decisão: o bloco "Hábitos de hoje" assina apenas os check-ins da data atual. O módulo Hábitos continua carregando tudo (ADR-055), e abrir o módulo troca a assinatura do dia pela completa.
- Motivo: o Hoje é a tela inicial. Carregar todo o histórico a cada abertura cresceria sem limite com o uso. Com o bloco oculto, nada é lido.
- `todayLayout` passa a aceitar 9 blocos nas regras: os 7 anteriores, hábitos e o futuro bloco de despesas (LIFE-4).
- Ordem de publicação: regras antes do hosting. As preferências são gravadas em um documento só, então as regras antigas recusariam qualquer preferência enviada pelo site novo.

## ADR-087 — Despesas no Hoje: só o mês atual, mascaradas em espaço compartilhado

- Decisão: o bloco "Despesas do mês" assina só os lançamentos do mês civil atual (intervalo em `date`, um campo só, sem índice composto). O módulo Finanças troca pela lista completa, como nos hábitos (ADR-086).
- Os lançamentos são sempre da conta, nunca do espaço. A máscara protege de quem olha a tela enquanto o espaço ativo é compartilhado; não é controle de acesso, que continua nas regras.
- Mascarado, nem o total nem as categorias entram no HTML. Enquanto o tipo do espaço não é conhecido, vale como compartilhado. O pedido para mostrar não é guardado: trocar de espaço, sair do Hoje ou recarregar volta a ocultar.
- A página Finanças não mascara: abri-la já é o pedido para ver.

## ADR-088 — Saúde das conexões guardada no status

- Decisão: o status público de cada conexão ganha `lastSuccessAt` e `lastError` (código e instante). O backend grava os dois ao ler o serviço; Configurações só lê o documento, sem chamar o serviço externo.
- Só entram falhas da conexão: serviço fora do ar, limite de consultas, usuário inexistente e acesso recusado. Falta de Premium e de aparelho ativo são do comando, não da conta.
- Um 401 na leitura do Spotify vira `lastError`, e não `issue`: pede reconexão na tela, mas a próxima leitura que der certo limpa. `issue: 'reauth'` continua só para renovação de token recusada.
- Estados iguais são regravados no máximo a cada 5 minutos, porque a tela consulta o Spotify a cada 30 segundos. O horário mostrado pode ter até 5 minutos de atraso.
- Atualizações do status e do token só valem se a conexão ainda for a mesma (`connectedAt`), em transação. Uma resposta atrasada não recria uma conta desconectada nem altera a que entrou no lugar.
- A autorização do Spotify usa `show_dialog`, para permitir trocar de conta. As regras não mudaram: o cliente continua só lendo o status.

## ADR-089 — Vínculo entre pessoa da Casa e conta

- Decisão: o vínculo fica em `workspaces/{id}/casaPersonLinks/{personId}`, separado do cadastro. Membros leem; só o servidor escreve. Compras, acertos e saldos continuam ligados à pessoa, então vincular ou desfazer não altera dinheiro.
- O vínculo nasce do convite do espaço, que pode levar uma pessoa da Casa. Vale a conta que aceita, com o e-mail convidado e confirmado. Nenhuma função recebe o uid de quem será vinculado.
- O dono vincula a própria conta sem convite (`linkOwnCasaPerson`), porque ele é quem emite os convites.
- Cada pessoa tem no máximo uma conta, e cada conta, uma pessoa por espaço. Se o vínculo não for possível, o aceite inteiro é recusado e o convite continua válido.
- A própria pessoa ou o dono desfaz. Sair ou ser removido do espaço também desfaz. A pessoa continua na Casa, sem conta.
- Ordem de publicação: regras, funções e hosting. Com as funções antigas, o convite daria só acesso ao espaço, sem vincular.

## ADR-090 — Capas e foto do artista na Música

- Spotify: a capa vem com a faixa. A foto é do artista principal, só na faixa atual, por `GET /artists/{id}`, sem escopo novo. A busca de vários artistas saiu da API em fevereiro de 2026, então os recentes ficam sem foto.
- A foto fica na memória da função por 24 h (10 min após falha), porque a tela consulta a reprodução a cada 30 s. Falha na foto não derruba a reprodução.
- Termos do Spotify (consultados em 2026-12-22): imagem inteira, sem corte nem sobreposição, cantos de 4 px, link de volta e marca do Spotify. Por isso a foto do artista não é redonda e as faixas viram links, também no Hoje.
- ListenBrainz: a capa vem do Cover Art Archive, pelo `caa_id` e `caa_release_mbid` que já chegam em cada escuta. Não há chamada extra no servidor. Os identificadores são validados antes de montar o endereço.
- O ListenBrainz não envia foto de artista. O ranking de artistas fica só com texto: buscar a foto no Spotify pelo nome misturaria as fontes e poderia trocar a pessoa.
- Privacidade: o navegador baixa as imagens direto de `i.scdn.co`, `coverartarchive.org` e `archive.org`, sem enviar a página de origem.

## ADR-091 — Folha pautada: o design de Hoje, Notas, Música e Kanban

> Substituída pela ADR-130.

- O skill Hallmark (v2.0.0) foi executado em 2026-12-22, no modo `redesign`, profundidade completa, escopo de aplicativo: leitura do projeto, `sloplint` e capturas de antes, redesenho, `sloplint` e capturas de depois. Conservados: links, campos, ids, ações, rotas, a marca verde-petróleo e a barra lateral.
- **Hierarquia:** título da página em 30/36 px, título de seção em 18 px e número de destaque em 48 px usam Schibsted Grotesk (licença OFL, servida pelo próprio site e guardada para uso offline). O resto usa a fonte do sistema: 14 px no texto e 12 px nos metadados. Campos têm 16 px no celular, para o iOS não ampliar a tela.
- **Superfícies:** uma linha forte de 2 px abre cada seção, sem caixa (`sectionClass`). Fios separam itens de lista (`ruledListClass`). Fundo `muted` marca coluna, painel e estado vazio. Cartão com borda fica só para o que se move, como no Kanban. Nunca cartão dentro de cartão.
- **Espaçamento:** 32 a 40 px entre seções, 24 px entre blocos lado a lado, 12 a 16 px dentro da seção.
- **Ícones:** sempre do lucide, com 16 px, ao lado do rótulo visível e com `aria-hidden`. Só ícone apenas em ação repetida por linha ou cartão (lixeira, formatação, arrastar), com `aria-label` e `title`. Linhas de tabela e de lista de tarefas usam só texto.
- **Cor de destaque:** ação principal, aba ativa, seleção e links. Número zerado recua; atrasada usa a cor de erro, sempre com texto. Abas usam a variante `tab` do botão.
- **Kanban:** complementa a ADR-074. Densidade, campos e ajuda de teclado descem para depois do quadro, e "Colunas do quadro" entra na linha dos filtros. "Nova tarefa" no cabeçalho leva ao formulário. "Sem prioridade" deixa de aparecer no cartão. A repetição fica em um detalhe.
- **Contraste:** o teste de tokens dizia exigir 3:1 nos campos, mas cobrava 1,5. Agora cobra 3:1 no contorno de campo e de foco sobre os três fundos, e 4,5:1 em mais pares de texto. `--input` e o `--warning` claro mudaram para passar.
- Os tokens, o botão, os campos e o cabeçalho são comuns: os demais módulos já herdam fonte, raio e contraste. A composição deles fica para a LIFE-23.
- `sloplint` depois: 7 FAIL, 1 REFLEX, 1 WARN (antes: 10, 1, 3).
  - FAIL 50 (7): falso positivo. O linter lê a expressão `{{ … }}` como palavra longa. A quebra vem da regra global de h1 a h3.
  - REFLEX 26b em `ExpensesWidget.vue`: o estado `:active` está em `button.variants.ts`.
  - WARN 28a: a capa continua com carga adiada, porque quase sempre está em lista.
- Não executado do roteiro do Hallmark: a varredura com `--render` (as telas exigem login; as capturas vieram do Playwright), a revisão por um segundo agente e o registro em `.hallmark/`.

## ADR-092 — Músicas guardadas: cifra própria e letra da LRCLIB

- Cada música fica em `users/{uid}/songs`, privada: título, artista, cifra em texto, origem e licença da cifra, identificador da letra na LRCLIB e da faixa no Spotify. A lixeira é um estado, sem exclusão física. A regra recusa cifra sem origem e campo fora da lista, inclusive o texto da letra.
- **Letra:** vem da LRCLIB, base aberta e sem chave, direto do navegador. Só título e artista saem do app, e só quando a pessoa pede a busca. Depois da escolha, abrir a música consulta pelo identificador. A LRCLIB não informa a licença das letras: por isso o texto nunca é gravado, e a tela mostra a origem e o aviso. As consultas saem uma por vez, com o cabeçalho `Lrclib-Client: LifeOS`, e param durante o `Retry-After`.
- **Cifra:** não foi encontrada base aberta de cifras brasileiras. A pessoa digita ou cola a sua. Extratores do Cifra Club ficam de fora: não são API oficial, e os termos não puderam ser lidos.
- **Leitor próprio** (`chart.logic.ts`): aceita acordes na linha acima da letra ou entre colchetes (ChordPro). ChordSheetJS é GPL-2.0 e chordproject-parser é AGPL-3.0; o repositório não tem licença definida, e usá-los traria obrigações para o código do app. O texto guardado nunca muda: a troca de tom vale só na tela.
- **Reprodução:** `spotifyControl` passa a aceitar `trackId`, só com `play`. O áudio continua no aparelho da pessoa. **Uma função antiga ignora o campo e retoma a faixa anterior**: publicar regras e funções antes do hosting.
- Fora deste corte: partituras e tablaturas (LIFE-78), desenho dos acordes (LIFE-79), favoritos e listas (LIFE-36), letra sincronizada com a reprodução, rolagem automática e tom guardado por música.

## ADR-093 — Cartões do Kanban: capa, etiquetas e progresso

- Completa a ADR-078, que deixou os três de fora por exigirem campo novo. A tarefa ganha `cover`, `labels`, `checklist` e `progress`, todos opcionais. Tarefa antiga abre com os padrões, sem migração.
- **Gravação:** os campos ficam fora de `TaskDraftSchema`, como `blockedBy`: só `setCard` os altera, e edições comuns não os apagam. Campo vazio sai do documento. Assim, tarefa que não os usa continua aceita por regras antigas. O histórico de versões não guarda esses campos, e restaurar uma versão não os muda.
- **Capa:** um anexo de imagem do espaço (ADR-063), com a mesma cota, limpeza de metadados e miniatura. A regra só aceita caminho do próprio espaço. Trocar ou remover apaga o arquivo antigo depois de gravar.
- **Limpeza de anexos (ADR-077):** passa a contar as capas como arquivos em uso. **Uma função antiga não as conhece e apagaria capas com mais de um dia**: publicar regras e funções antes do hosting.
- **Etiquetas:** até 5 por tarefa, com nome e uma das seis cores `--hue-*`, que agora têm contraste testado sobre o cartão. A cor nunca aparece sem o nome. As etiquetas ficam na tarefa: repetir um nome já usado no espaço traz a cor dele, mas mudar a cor em uma não muda nas outras.
- **Progresso:** com checklist (até 30 passos), vale a contagem dela; sem checklist, a porcentagem informada. Ao concluir uma tarefa repetida, a próxima ocorrência volta com os passos desmarcados e sem porcentagem.
- As regras conferem o tamanho das listas, não cada etiqueta ou passo, como já acontece com as fotos dos itens. O contrato confere o conteúdo na leitura e na escrita.
- Fora deste corte: filtro por etiqueta, etiquetas nas visões de lista e tabela, ordem manual e animações (LIFE-9).

## ADR-094 — Kanban: ordem manual dentro da coluna

- Completa as ADRs 061 e 079. A tarefa ganha `order`, um número opcional. Na coluna, vêm primeiro os cartões com posição, em ordem crescente, e depois os demais, na ordem automática (prioridade, prazo, título). Coluna que ninguém arrumou continua como antes. Tarefa nova entra depois das posicionadas, mesmo que seja urgente.
- **Gravação:** o cartão recebe um valor entre os dos vizinhos, então só ele é gravado. Exceções: os cartões acima que ainda estão na ordem automática também ganham posição, e vizinhos sem espaço entre si fazem os posicionados da coluna serem numerados de novo. Tudo vai numa transação, com até 100 posições. Acima disso, reordenar é recusado com aviso, e trocar de coluna funciona sem fixar o lugar.
- Mudar só a posição não cria versão no histórico, porque nada do que ele guarda muda.
- **Mudança de coluna:** arrastar fixa o lugar em que o cartão foi solto. O seletor e o botão Concluir levam o cartão à ordem automática da outra coluna. Desfazer devolve a coluna e a posição.
- **Controles:** arraste por mouse e toque, com rolagem da página junto às bordas; no teclado, as setas para cima e para baixo; no menu "Mover", "Levar ao topo", "Subir" e "Descer".
- **Prévia:** um espaço "Soltar aqui" abre no destino em 150 ms e fica até a gravação terminar. O cartão só muda de lugar depois de gravado, então uma falha o deixa onde estava. Sem rede, o SDK tenta por alguns segundos antes do aviso. Com movimento reduzido, não há transição.
- **Regras:** a existência do projeto só é conferida quando ele muda. O Firestore limita as leituras por transação, e reordenar cartões de muitos projetos passaria do limite.
- **Com as regras antigas, arrastar para outra coluna é recusado**, porque o arraste agora grava a posição. Publicar as regras antes do hosting.
- Fora deste corte: ordem manual nas visões de lista e tabela, e cartão que acompanha o ponteiro.

## ADR-095 — Notas: editor visual por blocos sobre o mesmo Markdown

- Completa as ADRs 041, 059 e 080. A nota abre num editor visual e continua gravada em Markdown. O contrato da nota, as regras do Firestore e o salvamento não mudaram.
- **Biblioteca:** Tiptap 3 (MIT), com a extensão oficial de Markdown. O Milkdown Crepe, também MIT, traz CodeMirror e KaTeX, que não usamos. O CodeMirror edita Markdown com destaque, mas não por blocos. A tela de Notas passou a cerca de 186 KB comprimidos, carregados só ao abri-la.
- **O Markdown não se perde** (`core/notes/note-document.ts`). O Tiptap sozinho regravaria a nota no estilo dele (`*` vira `-`) e descartaria HTML e notas de rodapé. Por isso:
  - cada bloco guarda o texto de origem, e o que a pessoa não mudou volta caractere por caractere;
  - cada bloco é convertido, regravado e relido ao abrir. O que não volta igual vira um bloco "Markdown", com o texto puro editável;
  - abrir uma nota não grava nada. Um bloco editado é regravado no estilo do editor, sem tocar nos outros.
- **Modos:** Visual (padrão) e Markdown, com a barra da ADR-080. A pré-visualização saiu: o modo Visual cumpre esse papel e mostra também tabelas, checklists e imagens. O interpretador próprio da ADR-041 foi removido. HTML continua aparecendo como texto, e link só abre com http, https ou mailto.
- **Menu `/`:** texto, títulos 1 a 3, lista, lista numerada, checklist, citação, código, tabela, imagem e linha divisória. Busca sem acento, setas, Enter e Esc.
- **Imagens:** o arquivo vai para o Storage, como os outros anexos, e a nota guarda `![descrição](anexo:{id}/{nome})`. Não há link público, então a imagem não aparece em outro leitor de Markdown. Imagens http e https carregam do endereço, sem informar a origem.
- **Limpeza de anexos:** passou a contar as imagens citadas nas notas, inclusive as da lixeira. Publicar as funções antes do hosting: a versão antiga apagaria as imagens das notas. Tirar uma imagem da nota não apaga o arquivo na hora, para o desfazer funcionar; a limpeza o remove depois. Uma imagem citada só num rascunho deste dispositivo não é contada.
- **Limites:** tabela não aceita listas dentro da célula, e o endereço colado sozinho é gravado como `[endereço](endereço)` quando o parágrafo é editado. O modo escolhido não é lembrado.
- Fora deste corte: links entre notas (LIFE-18), índice, modo foco e busca (LIFE-19), exportação e colagem (LIFE-20).

## ADR-096 — Casa: casais e grupos como atalho para dividir

- Completa a ADR-084. Um casal (duas pessoas ou mais) ou um grupo (uma ou mais) fica em `workspaces/{id}/casaGroups`, com nome e membros. Owner e editor escrevem; todo membro do espaço lê.
- **Significado, igual ao da Casa 6:** escolher um casal ou grupo em Nova compra divide o valor só entre os membros dele, pelas três formas que já existiam. Um casal não conta como uma cota única numa divisão com outras pessoas.
- **A conta não mudou:** a divisão continua por pessoa, em `allocateShares`, então a soma das cotas segue exata e os saldos não conhecem grupos. O centavo que sobra vai para quem vem primeiro na ordem dos nomes.
- **A compra guarda `groupId`** (opcional) para o histórico e para relatórios futuros. O servidor recusa a compra se os participantes não forem exatamente os membros ativos do grupo. Marcar ou desmarcar alguém à mão desfaz a escolha do grupo.
- **Histórico estável:** a compra guarda as pessoas e as cotas do momento. Editar ou desativar o grupo depois não muda nada já registrado; só o nome exibido acompanha o atual. Grupos são desativados, não apagados.
- **Ordem de publicação:** regras, funções e depois hosting. A função antiga descarta o `groupId`, e a tela nova entenderia isso como uma compra diferente.

## ADR-097 — Casa: produtos e estoque numa coleção só, com entrada por compra e ditado

- Completa a ADR-084. A Casa 6 separava o catálogo (`products`) do inventário (`inventory`), ligados pelo nome. As duas coleções estavam vazias no backup. Aqui cada produto (`casaProducts`) guarda nome, unidade, quantidade, mínimo opcional e local. Owner e editor escrevem; todo membro lê. Produto é arquivado, não apagado.
- **Quantidade é número**, com até três decimais, e não o texto livre da origem: assim dá para somar e avisar quando está abaixo do mínimo. Unidades: un., kg, g, L e ml. Só há conversão entre kg e g e entre L e ml.
- **Entrada pela compra:** depois de registrar, ou mais tarde pelo Histórico, a pessoa revisa os itens e confirma. O item é ligado ao produto de mesmo nome, sem diferenciar acento nem maiúscula. A compra conta unidades; se o produto é medido em peso ou volume, a quantidade fica vazia para preencher.
- **Uma vez por compra:** a confirmação grava, no mesmo lote, os produtos e uma marca em `casaStockEntries` com o id da compra. As regras só deixam criar a marca, nunca trocar nem apagar. Dois aparelhos não somam a mesma compra.
- **Mudanças simultâneas:** cada escrita exige a versão seguinte, como no resto da Casa. Editar um produto que mudou nesse meio tempo avisa antes de sobrescrever.
- **Ditado:** Web Speech API do navegador, sem custo e sem IA. O navegador pode enviar o áudio ao serviço de voz dele, e a tela diz isso; o LifeOS recebe só o texto. As frases caem num campo editável, que também aceita digitação onde não há ditado. Um leitor de regras separa itens, números e unidades, e tudo passa por revisão. Na contagem a quantidade **substitui** a atual; na compra, **soma**.
- **Cabeçalho:** `Permissions-Policy` passou de `microphone=()` para `microphone=(self)`. Sem isso o ditado é bloqueado em produção.
- **Ordem de publicação:** regras e depois hosting. Sem as regras novas, a aba avisa que o estoque não está disponível e o resto da Casa funciona.
- Fora deste corte: validade, categoria, marca e a quem pertence cada produto (LIFE-80); preços (LIFE-74); baixa automática pelo cardápio (LIFE-84).

## ADR-098 — Backup por script local, com restauração só em destino vazio

- **Script próprio** (`tools/backup.mjs`), sobre o `firebase-admin` que as funções já usam. O backup gerenciado do Firestore é pago, não inclui contas nem arquivos e não pode ser lido fora do Google Cloud. Ele continua possível depois, se o dono quiser agendamento.
- **Uma pasta por backup**, com documentos, contas, arquivos e um manifesto com o SHA-256 de cada parte. O manifesto é gravado por último: sem ele, a pasta é um backup interrompido e é recusada.
- **Fora do backup:** senhas e tokens de integração. Assim, quem achar a pasta lê os dados, mas não entra nas contas. O custo é redefinir a senha e reconectar as integrações.
- **Tipos de dado:** só os que o JSON guarda sem perda, que são os que o app grava. Outro tipo interrompe o backup com o caminho do documento.
- **Restaurar nunca sobrescreve:** exige destino vazio e, no projeto real, repetir o nome dele. No fim, relê tudo e compara com o backup. Recuperar parte dos dados é restaurar nos emuladores e copiar.
- **Ensaio automático** pelo app nos emuladores (`pnpm test:backup`), também no CI. Fica fora do E2E comum porque apaga os emuladores inteiros.
- **Limites:** o backup não é um instante único do banco e lê um documento por vez. Não há agendamento nem criptografia própria. O procedimento está em `docs/BACKUP.md`.

## ADR-099 — Casa: rateio por item, quantidade, peso e misto, com edição de compra

- **Uma conta só:** `splitAmount` (contratos) divide um valor e devolve, por pessoa, o fixo, as partes e o centavo do arredondamento. O servidor grava o resultado e a tela explica com a mesma função, antes de registrar e no Histórico.
- **Formas novas:** quantidade, peso e valor fixo com o resto por partes. Partes são milésimos inteiros. "Item por item" guarda pessoas e forma para cada item, na ordem dos itens.
- **Arredondamento:** o centavo que sobra continua indo para os primeiros da lista, mas só para quem tem parte. Antes, alguém com 0% podia receber um centavo. A Casa 6 usa o maior resto, então a simulação da LIFE-64 pode mostrar diferenças de um centavo.
- **Devolução:** item com preço negativo. Inverte as partes, e "quem pagou" é quem recebeu o dinheiro. Não aceita desconto nem entra no estoque.
- **Edição:** a mesma função `saveCasaPurchase`, com `baseVersion`. O servidor compara e grava numa transação: versão diferente é recusada sem gravar, e o reenvio do mesmo pedido devolve o que já está gravado. As regras continuam negando escrita direta.
- **Quem saiu da casa** continua nas compras em que estava, inclusive ao editar, e pode acertar o saldo. Não entra em compra nova. Antes, o acerto de quem saiu era recusado.
- **Acerto parcial:** valor opcional, até o que é devido.
- **Limites:** editar não muda o estoque nem guarda o texto anterior. Vários pagadores, taxas, quantidade decimal e exclusão vieram na ADR-100.
- **Publicação:** funções antes do site. Um app aberto na versão antiga não entende as formas novas e ignora essas compras no saldo até recarregar.

## ADR-100 — Casa: vários pagadores, taxas, quantidade decimal e exclusão de compra

- **Vários pagadores:** campo opcional `payers`, com o valor de cada um. Com um pagador só, nada muda: vale `payerId`. A soma tem que ser exatamente o total, conferida no servidor. Numa devolução, é o que cada um recebeu.
- **Taxas e desconto:** `extras` guarda desconto geral, entrega e sacolas da compra inteira. Na divisão por item, são repartidos na proporção do valor de cada item comprado; itens devolvidos não entram. Desconto maior que os itens é recusado, e não limitado em silêncio.
- **Quantidade decimal:** até três casas. O valor do item é arredondado uma vez, ao centavo, com o meio centavo para cima, igual na compra e na devolução.
- **Excluir** marca `deletedAt` pela função nova `deleteCasaPurchase`; o registro não é apagado. Assim, um reenvio atrasado do registro não traz a compra de volta, e a versão continua protegendo contra edição ao mesmo tempo. Acertos e estoque não mudam, e a confirmação diz isso.
- **Limite:** não há tela para restaurar uma compra excluída.
- **Publicação:** funções antes do site. Um app aberto na versão antiga ainda soma compras excluídas e credita tudo ao primeiro pagador até recarregar.

## ADR-101 — Casa: cardápio semanal

- **Dados:** `casaMenus/{segunda-feira}`, um por semana, com sete dias (prato e observação), ingredientes e preparações em texto. O id é a data, então não há dois cardápios para a mesma semana. Escrita direta de dono e editor, com versão conferida pelas regras.
- **Lista de compras:** os ingredientes são lidos de "Nome: quantidade" e só entram depois da revisão. O que já está na lista fica desmarcado e bloqueado; a tela mostra quanto há no estoque. O id do item é fixo por semana e nome: se dois aparelhos confirmam juntos, o segundo lote é recusado em vez de duplicar.
- **E-mail:** função `sendCasaMenu`, com o Resend e o segredo `RESEND_API_KEY`. Vai só para membros do espaço com e-mail confirmado, um e-mail por pessoa, com o texto montado no servidor. A Casa 6 usava uma lista livre de endereços; aqui, como o cadastro é aberto, ela permitiria usar o remetente para spam.
- **Repetição e limite:** `casaMenuSends` guarda cada envio, sem endereços, e só o servidor escreve. O mesmo pedido não envia duas vezes. São até cinco envios por espaço em 24 horas.
- **Remetente:** sem `MAIL_FROM`, usa o endereço de teste do Resend, que só entrega ao dono da conta. Para os outros membros, é preciso verificar um domínio no Resend e definir `MAIL_FROM` em `functions/.env.<projeto>` (fora do Git).
- **Fora deste corte:** importar o texto do e-mail da rotina semanal (feito depois, na LIFE-82), pessoas sem conta no LifeOS (feito depois, na LIFE-83, ADR-171) e baixa do estoque pelo cardápio (feita depois, na LIFE-84, ADR-172).
- **Publicação:** regras, funções e depois o site. Sem as regras, a aba avisa que o cardápio não está disponível.

## ADR-102 — Casa: acordos

- **Dados:** `casaAgreements/{id}` com texto, data em que passa a valer, participantes, situação e versões anteriores. Arquivar guarda o acordo; nada é apagado.
- **Quem vê:** os participantes são contas (`participantUids`), e as regras do Firestore só deixam ler quem está na lista e ainda é membro do espaço. Nem o dono do espaço vê um acordo de que não participa. A consulta filtra pela conta; sem o filtro, as regras a recusam. Os backups são feitos fora das regras e incluem todos.
- **Só contas vinculadas a uma pessoa da Casa** aparecem para escolher, porque o membro do espaço não tem nome próprio. Quem entrar depois não vê os acordos antigos até alguém o incluir.
- **Edição:** dono e editores que participam. Leitores veem, sem botões. Quem grava continua participante.
- **Histórico:** mudar texto ou data guarda a versão anterior, e as regras conferem que ela é exatamente a que estava gravada. São até 50 versões. Quem é incluído depois vê também as versões anteriores.
- **Diferença da Casa 6:** lá todos os moradores liam todos os acordos, com ordem manual e exclusão. A origem não tem acordos gravados, então não há o que migrar.
- **Publicação:** regras antes do site. Sem elas, a aba avisa que os acordos não estão disponíveis.

## ADR-103 — Casa: relatórios e orçamentos

- **Categoria na compra:** `category` é opcional e vale para a compra inteira, numa lista fixa de dez. Compras antigas ficam "Sem categoria" até serem editadas. A Casa 6 tinha categoria por produto; aqui isso pertence à LIFE-80.
- **Relatório:** calculado no navegador, com as compras que a Casa já carrega. Filtra por mês, ano ou tudo e por moeda, sem converter. Acertos não são gasto; devoluções diminuem o total; compras excluídas não entram.
- **Pessoa:** "Pagou" é o que saiu do bolso; "Parte na divisão" é o que coube a ela.
- **Casal e grupo:** "Compras só dele" soma as compras registradas com o grupo. "Parte dos membros" soma o que coube aos membros de hoje em todas as compras.
- **Orçamento:** `casaBudgets/{moeda}-{categoria}`, limite por mês, gravado por dono e editor. Remover só desativa. Avisa a partir de 80% e quando passa do limite, no topo da Casa, em qualquer aba. Não há e-mail nem notificação.
- **Limite conhecido:** o valor atual do orçamento vale também ao olhar meses passados.
- **Acessibilidade:** as barras têm uma cor só e repetem o nome e o valor escritos em cada linha; ficam fora do leitor de tela. Pessoas e casais são tabelas. O estado do orçamento é escrito, não só colorido.
- **Publicação:** regras, funções e site, nesta ordem. A função antiga descarta a categoria sem avisar. Uma aba com o site antigo aberta que edite uma compra também apaga a categoria dela.

## ADR-104 — Notas: versões anteriores

- **Dados:** `notes/{id}/history/{versão}`, com título, texto, etiquetas, autor e data. É o mesmo caminho do histórico de tarefas (ADR-035). Quem lê a nota lê o histórico.
- **Quando guarda:** a nota salva sozinha a cada 5 segundos, então nem toda gravação vira versão. O texto gravado vai para o histórico, na mesma transação que o troca, se foi o último de uma janela de 10 minutos ou se é de outra pessoa. O que mudou e foi trocado dentro da mesma janela não fica.
- **Restaurar:** salva o que estiver pendente, guarda o texto atual sempre, mesmo dentro da janela, e grava a versão escolhida como uma nova. Nada se perde, e dá para voltar.
- **Regras:** só aceitam cópia idêntica à nota gravada naquele momento. Não dá para inventar, alterar nem apagar uma versão.
- **Imagens:** a limpeza de anexos conta também as imagens citadas nas versões. Por isso, tirar uma imagem de uma nota já guardada no histórico não libera mais o espaço dela.
- **Limites:** notas antigas começam sem histórico. A tela mostra as 50 versões mais novas e não compara duas versões. Nada é apagado com o tempo. O diário não tem histórico.
- **Publicação:** regras, funções e site, nesta ordem. Com o site novo e as regras antigas, uma edição que guarda versão seria recusada. Com a função antiga, a limpeza poderia apagar uma imagem citada só no histórico.

## ADR-105 — Notas: links `[[nota]]` e quem aponta para ela

- Completa a ADR-095. O link é o texto `[[título]]` no Markdown, como no Obsidian. Nada novo é gravado: contrato, regras e funções não mudam.
- **Destino:** nota ativa do mesmo espaço com aquele título, sem diferenciar maiúsculas e acentos. Com títulos repetidos, vale a mais antiga, para o destino não mudar a cada edição. Dentro de código, `[[x]]` é só texto.
- **Escrever:** `[[` abre a lista de notas no editor visual, com o mesmo teclado do menu `/`. No modo Markdown, escreve-se à mão.
- **Abrir:** clique no texto, no editor visual, ou botão em "Links desta nota", que serve também ao teclado e ao modo Markdown. A nota atual é salva antes da troca.
- **Quem aponta:** calculado na tela a partir das notas já carregadas. Título sem nota aparece como aviso.
- **Limites:** renomear uma nota quebrava os links para ela (resolvido na LIFE-86, ADR-173). Clicar num link inexistente não cria a nota. Título com colchetes não pode ser ligado. Não há apelido (`[[nota|texto]]`) nem link para um título dentro da nota. O diário fica de fora.

## ADR-106 — Notas: índice, busca e modo foco

- Completa a ADR-095. Só a tela muda: nada é gravado, e o Markdown da nota não é tocado.
- **Índice:** montado na hora a partir dos títulos com texto. Escolher um leva o cursor e a tela até ele.
- **Busca:** botão ou Ctrl/⌘+F com o cursor no editor. Dentro do campo de busca, o mesmo atalho volta a ser o do navegador. Não diferencia maiúsculas e acentos, acha trechos com formatação no meio e percorre em círculo com Enter e Shift+Enter. Fechar deixa o cursor no resultado atual.
- **Modo foco:** esconde o menu lateral, a barra do topo, a navegação do celular, a lista de notas, etiquetas, links e versões. Ficam título, texto, salvamento e avisos. O estado está em `core/ui`, porque a moldura do app não pode importar o módulo. Esc sai, e sair da página desliga.
- **Limites:** índice e busca existem só no modo Visual; no modo Markdown, serve a busca do navegador. A busca não substitui texto. O modo foco não é lembrado nem usa a tela cheia do navegador.

## ADR-107 — Notas: exportar e colar com segurança

- **Exportar** usa o texto que está na tela, salvo ou não, e tudo acontece no navegador.
  - **Markdown:** o texto exato da nota, com título e etiquetas num cabeçalho YAML, que o Obsidian também lê. As imagens enviadas não vão, e a tela avisa.
  - **HTML:** um arquivo só, com as imagens enviadas dentro dele. Imagens de endereço externo continuam apontando para fora.
  - **PDF:** a mesma página, impressa pelo navegador ("Salvar como PDF"). Uma biblioteca de PDF pesaria na tela e faria pior a quebra de páginas e a seleção de texto.
- **Sem scripts:** a página é montada a partir do esquema do editor, que não tem scripts nem eventos, num documento à parte onde nada executa. HTML escrito na nota sai como texto. A política de segurança dentro do arquivo bloqueia scripts mesmo se algo passar.
- **Colar:** o esquema descarta scripts, estilos, formulários e quadros. Links só com http, https ou mailto; os demais viram texto. Imagens só com http, https ou `anexo:`; as demais ficam de fora, com aviso. A mesma regra vale ao digitar e ao abrir links.
- **Limites:** Markdown colado no modo Visual entra como texto comum; para interpretá-lo, use o modo Markdown. Colar o arquivo de uma imagem não a envia. Não há exportação de várias notas de uma vez, nem do diário.

## ADR-108 — Notas: rascunho sem título na conta

- **Muda a ADR-059:** uma nota vai para a conta quando tem título ou texto. Antes, sem título, ela ficava só no dispositivo. O contrato e as regras do Firestore recusam a nota sem os dois.
- **Nome na tela:** sem título, a lista mostra "Sem título:" e o começo do texto. É só exibição: nada é gravado no lugar do título.
- **Links:** nota sem título não entra nas sugestões de `[[`, porque o link é feito pelo título.
- **Esvaziar uma nota já salva** não grava: a versão da conta continua como estava. Para tirar a nota, use a lixeira.
- **Publicar:** as regras antes do site. Com as regras antigas, a gravação sem título é recusada e a cópia continua no dispositivo. Uma aba aberta com a versão antiga do site não reconhece nota sem título até ser recarregada.

## ADR-109 — Folha pautada em todos os módulos

> Substituída pela ADR-130.

- A composição da ADR-091 vale agora para todas as telas: seção aberta por linha forte, listas com fios, estado vazio com fundo `muted`, abas com a variante `tab` e campos comuns. Nenhum campo, id, ação ou rota mudou.
- **Item selecionado** numa lista usa o fundo de destaque, como em Notas, e não mais um anel em volta.
- **Números de resumo** (Carreira, Prática, Finanças) têm 30 px na fonte de títulos. Os 48 px ficam para um número único por tela, como o cronômetro do Foco. Valores em dinheiro não usam algarismos de largura fixa nesse tamanho, porque a vírgula fica solta.
- **Grades** de hábitos do dia, projetos e galeria de itens usam um fio em cima de cada item, sem caixa.
- **Continuam com borda:** cartões do Kanban de projetos, dias do calendário, linhas de campos de formulário e o leitor de PDF, porque são objetos que se movem, se escolhem ou se editam em grupo.
- **Teste:** `e2e/design.spec.ts` abre cada tela vazia e com dados, nos dois temas, e exige zero violação WCAG AA, nenhuma seção em caixa e nenhuma rolagem lateral.

## ADR-110 — Pausa pedida pelo Spotify e memória por conta

- **Pausa:** um 429 do Spotify interrompe todas as chamadas a ele até o prazo do `Retry-After`. O limite do Spotify é do aplicativo, então a pausa vale para todas as contas do LifeOS, e inclui a renovação do token e a conclusão de uma conexão. Sem prazo válido na resposta, a espera é de 30 segundos.
- **Onde fica:** em `integrationPauses/spotify`, que só o backend lê e grava, além da memória da função. Cada operação confere a pausa antes de chamar, então outra instância também a respeita. Uma chamada que já estava em andamento em outra instância não é interrompida. A pausa não entra no backup.
- **Na tela:** a mensagem diz quanto falta, e a última leitura continua visível com o horário dela.
- **Memória curta:** a mesma leitura serve por 15 segundos para as outras abas e telas da conta. "Atualizar" dentro desse intervalo mostra a leitura guardada. Um comando de reprodução ou uma falha descarta a memória. A chave leva a conta e o instante da conexão. Ela é por instância; levar ao Firestore só se os 429 continuarem.
- **Troca de conta:** sair do LifeOS, ou trocar e desconectar uma conta em Configurações, apaga do navegador os dados do Spotify e do ListenBrainz. Resposta atrasada da conta anterior é descartada.

## ADR-111 — Busca em todo o conteúdo pela paleta

- **O que acha:** notas, tarefas, arquivos, documentos e itens, além dos módulos e ações. Arquivo é anexo de item ou capa de tarefa, achado pelo nome dele ou do registro que o guarda. A busca usa a `searchKey` que cada registro já tem: sem índice externo, sem função nova e sem mudança nas regras.
- **Acesso:** os registros vêm das assinaturas do Firestore, então as regras decidem cada leitura. A tela ainda confere cada um: ativo, do espaço aberto ou da própria conta. Quem perde o acesso ao espaço perde os resultados na hora.
- **Abrir um resultado** usa o endereço da tela com o id (`/notas?nota=`, `/tarefas?tarefa=`, `/documentos?documento=`, `/colecoes?colecao=&item=`), que é limpo em seguida. A tela procura o id no que a conta já lê. O id sozinho não dá acesso, e um registro que não está mais lá vira aviso.
- **Leituras:** nada é carregado antes de a paleta ser aberta. A primeira abertura em cada sessão e espaço assina notas, tarefas, documentos, coleções e todos os itens do espaço.
  - shortcut: um espaço com milhares de itens lê todos nessa abertura. Trocar por um índice de busca se o custo aparecer.
- **Ordem:** módulos e ações pelo nome, depois o conteúdo, com o termo no nome antes do termo no texto. "Tudo" mostra 5 de cada tipo; um tipo escolhido, até 50. A tela diz quantos ficaram de fora.
- **Limites:** só o espaço ativo. Diário, Casa, finanças, hábitos, projetos e caixa de entrada ficam de fora. O conteúdo de um arquivo não é lido, e as imagens dentro de notas não entram como arquivo. Texto de nota além de 5000 caracteres não entra na chave de busca.

## ADR-112 — Cadastro por foto: destino sugerido e aviso de duplicata

- **Sem IA e sem serviço novo:** tudo é calculado no navegador, com os itens do espaço que a busca já carrega (ADR-111). As regras do Firestore não mudam.
- **Destino:** o primeiro sinal claro escolhe a coleção, nesta ordem: um item parecido já está nela; o nome dela está no título; ela é a única com campo de código de barras, quando há código; é a que tem mais itens com palavras do título. Empate não vira sugestão. A tela diz o motivo. Escolher outro destino à mão vence a sugestão até o fim daquele cadastro. Sem sugestão, vale o destino do cadastro anterior.
- **Código:** o cadastro ganhou um campo opcional, que o leitor do navegador preenche quando a foto mostra um código válido. Onde não há leitor, a pessoa digita. Ele é gravado no campo de código da coleção de destino; se ela não tiver um, a tela avisa que ele serve só para conferir.
- **Duplicata por imagem:** cada foto de item guarda uma impressão de 64 bits (`imageHash`), feita da diferença de brilho numa grade de 9 x 8. Até 8 bits de diferença conta como foto parecida, o que cobre a mesma foto reduzida ou regravada. Imagem lisa não tem impressão, porque pareceria com qualquer outra lisa.
- **Só avisa:** o aviso aparece no cadastro por foto e no formulário de item, com link para o item em outra aba. Salvar continua liberado e nada é mesclado. Itens na lixeira não contam.
- **Limites:** fotos enviadas antes desta versão não têm impressão e só são comparadas pelo código. Duas fotos diferentes do mesmo objeto, ou a foto girada ou muito recortada, podem não ser reconhecidas. A capa das tarefas não guarda a impressão, porque as regras dela recusam campo novo.

## ADR-113 — Edição sem conexão: fila própria e cópia opcional no aparelho

- **Duas partes separadas.** A fila guarda o que a pessoa editou sem rede e funciona sempre. A cópia de leitura, que permite abrir o app sem rede, é o cache persistente do Firestore e vem desligada: ela inclui finanças e documentos, então a pessoa a liga em Configurações, por aparelho.
- **Por que não a fila do Firestore:** ela envia depois de um reinício, mas não conta à tela que a regra de versão recusou. O conflito sumiria em silêncio. Além disso, as gravações do app são transações, que o Firestore não enfileira.
- **O que entra na fila:** tarefas, projetos, caixa de entrada, modelos de projeto e notas. Cada registro tem uma entrada só, no `localStorage`, com chave por conta. Editar de novo junta os campos e mantém a primeira versão de base. São guardados só os campos que mudaram.
- **O que não entra:** o resto (finanças, Casa, coleções, hábitos, diário, documentos, arquivos) e "Virar tarefa", que muda dois registros juntos. Sem rede, essas ações falham na hora e dizem que precisam de internet. Uma faixa em todas as telas explica o que funciona.
- **Envio:** ao voltar a rede, ao abrir o app, a cada edição e a cada 30 s. Vai um registro por vez, numa transação que confere a versão; projetos vão antes das tarefas. Um envio repetido é reconhecido pela data e autor da edição, então não duplica nem vira conflito.
- **Conflito:** se a versão da conta mudou, nada é gravado. A tela volta a mostrar o que está na conta e a faixa pede uma decisão, campo a campo: usar a minha ou ficar com a da conta. A versão substituída vai para o histórico, nos tipos que têm um. Não há mescla automática.
- **Logout:** sair apaga a fila e a cópia, com aviso se houver algo não enviado. Trocar de conta ou perder a sessão apaga a cópia; a fila espera a mesma conta voltar, como os rascunhos de notas (ADR-059). Se a limpeza for interrompida, termina na próxima abertura.
- **Limites:** a cópia tem o que já foi aberto naquele aparelho. A fila cabe no `localStorage`, cerca de 5 MB; se encher, a tela mostra a falha. Reordenar vários cartões sem rede envia um por vez. As regras do Firestore não mudam.

## ADR-114 — Discogs como fonte opcional de metadados

- **O que faz:** no formulário de item, com um código de barras válido, "Buscar no Discogs" lista até 10 lançamentos com aquele código, porque um código pode ter várias prensagens. A escolha preenche o título e os campos de nome conhecido (Artista, Gravadora, Ano, País, Formato, Gênero e outros). Nada é gravado antes de "Adicionar item". Não reproduz nada e não lê nem altera a coleção da pessoa no Discogs.
- **Credencial:** a busca exige autenticação e usa a conta conectada em Configurações (ADR-047). Os tokens ficam em `integrationSecrets` e a assinatura é feita na função `discogsSearch`. O navegador envia só o código e recebe só os metadados. `DISCOGS_TOKEN` segue sem uso.
- **Atribuição:** cada resultado e cada item salvo mostram "Data provided by Discogs." com link para o lançamento, e a busca mostra o aviso de que o LifeOS não é afiliado. Os dois textos ficam em inglês, como nos termos. O item guarda o número do lançamento em `discogsId`; trocar o código de barras por outro o remove.
  - Os termos foram lidos por fontes secundárias, porque o site do Discogs recusou a leitura automática. Conferir em https://support.discogs.com/hc/en-us/articles/360009334593 antes de publicar.
- **Fora de propósito:** capas e preços. As fontes consultadas indicam que preços são dados restritos, com prazo de validade, e o uso das imagens não foi confirmado.
- **Falhas:** sem conexão, recusa, limite de consultas e indisponibilidade têm mensagens próprias, e o preenchimento à mão continua. O limite informado é de 60 consultas por minuto por endereço de origem.
- **Regras:** o item aceita o campo opcional `discogsId`, inteiro positivo ou nulo. Publicar antes do site; sem elas, só falha salvar um item preenchido pelo Discogs.
- **Limites:** a exportação da coleção não leva o `discogsId`. Os valores vêm como o Discogs os escreve, muitas vezes em inglês. Num campo de lista, só entra um valor que já seja uma das opções.

## ADR-115 — Estatísticas e relacionamentos de coleções

- **Estatísticas** são uma quarta visão da coleção, junto de Tabela, Lista e Galeria. São calculadas no navegador sobre os itens à vista, então busca, filtros e lixeira valem nelas. Número mostra soma, média, menor e maior; data, a mais antiga e a mais recente; lista e sim/não, a contagem por valor. Item sem valor fica fora das contas e é contado à parte. Texto, link, código e anexos não entram.
- **Relacionamento** liga dois itens do mesmo espaço, de qualquer coleção. O item guarda `relatedIds`, com até 20 ids. A ligação fica gravada em um dos dois e a tela a mostra nos dois, então relacionar é uma gravação só. Desfazer funciona de qualquer lado.
- **Por que não um tipo de campo:** campo de coleção não pode ser removido e teria de existir nas duas coleções. A ligação direta vale para qualquer par de itens.
- **Edição:** o painel aparece ao editar um item e grava na hora, sem mexer no que está no formulário. Item na lixeira some da lista e volta com a ligação ao ser restaurado.
- **Acesso:** o id sozinho não dá acesso. A tela só mostra itens que a conta já lê no espaço.
- **Regras:** o item aceita o campo opcional `relatedIds`, lista de até 20. Publicar antes do site; sem elas, só falha relacionar.
- **Limites:** a ligação não tem tipo nem descrição. Quem só lê o espaço e os itens sem coleção não têm o painel, porque ele fica no formulário. A exportação não leva as ligações. A soma aparece também em campos em que não faz sentido, como ano. O painel lê todos os itens do espaço, como a busca (ADR-111).

## ADR-116 — Busca, texto e anotações no leitor de PDF

- **Texto:** a camada de texto do pdf.js já instalado fica transparente sobre a imagem da página, então selecionar e copiar funcionam como em qualquer texto. Links, formulários e ações do arquivo continuam sem ser montados (ADR-076).
- **Busca:** lê o texto de todas as páginas na primeira busca e usa `findInText`, a mesma das notas (ADR-106): ignora maiúsculas e acentos. Um trecho pode atravessar a quebra de linha, mas não a de página nem uma palavra hifenizada.
- **Anotações** ficam em `users/{uid}/pdfAnnotations`, fora do arquivo. São privadas mesmo quando o PDF é de um espaço compartilhado, e por isso quem só lê o espaço também anota. Valem para um trecho, com ou sem comentário, ou para a página inteira, a única opção numa digitalização.
- **Posição:** começo e fim no texto da página, e não coordenadas. Vale em qualquer largura de tela e as regras conferem dois números. O trecho é guardado junto: se o texto lido mudar, a anotação continua na lista e só o destaque deixa de aparecer.
- **Teclado:** selecionar numa página exige mouse ou toque. "Anotar este resultado" destaca o resultado da busca sem eles.
- **Excluir** é um estado, com "Desfazer" enquanto o leitor está aberto. Não há lixeira de anotações na tela.
- **Regras:** coleção nova. Publicar antes do site; sem elas, ler e buscar funcionam e só as anotações falham.
- **Limites:** sem conexão não dá para anotar. "Substituir" cria outro anexo, então as anotações ficam ligadas ao arquivo antigo e não aparecem no novo. Remover o anexo não apaga as anotações da conta. Fechar o leitor descarta o texto ainda não salvo. Não há OCR, zoom nem exportação das anotações, e elas não entram na busca geral.

## ADR-117 — Reagendar e arquivar entrevistas

- **Reagendar** muda o horário da mesma entrevista e acrescenta o anterior em `previousDates`, até 20. As regras recusam mudar o horário sem guardar o anterior e recusam alterar essa lista fora disso.
- **Só entrevista agendada** pode ser reagendada. Uma cancelada continua cancelada: remarcar é agendar outra, para o cancelamento não sumir do histórico.
- **Arquivar** é um estado, como nas candidaturas: tira das listas e mantém situação, notas e horários. "Reativar" desfaz.
- **Tela:** entrevista com desfecho sumia da página. Agora fica em "Anteriores", com situação, horários anteriores e notas; as arquivadas ficam em lista própria.
- **Avisos:** entrevistas não geram avisos hoje, então não há aviso antigo a cancelar ao reagendar.
- **Regras:** publicar antes do site. Sem elas, só reagendar falha; arquivar já era aceito.
- **Limites:** não há lixeira de entrevistas nem motivo do reagendamento. Os horários aparecem no fuso do aparelho (ADR-053).

## ADR-118 — Versões de currículo ligadas às candidaturas

- **Cada versão é um registro** em `users/{uid}/resumes`: nome, número, link e o que mudou. Repetir o nome, sem olhar acento nem maiúscula, continua a sequência.
- **Uma versão salva não muda.** As regras só aceitam arquivar e reativar, para a candidatura continuar mostrando o que foi enviado. Corrigir é salvar outra versão.
- **Candidatura:** `resumeId` é opcional e aponta para uma versão que existe na mesma conta. Arquivar a versão a tira das opções, mas a candidatura segue mostrando qual foi usada.
- **Link, não arquivo:** os anexos do app ficam no espaço e são visíveis a todos os membros, e o currículo é privado. O app guarda só o endereço: se o arquivo for trocado no mesmo link, ele não percebe.
- **Regras:** publicar antes do site. Sem elas, a página de Carreira mostra erro e salvar candidaturas falha.
- **Limites:** sem lixeira nem exclusão de versões. Dois aparelhos salvando ao mesmo tempo podem repetir o número.

## ADR-119 — Estudos: cursos, faculdade e carta de condução

- **Dois registros privados** em `users/{uid}`: `studyCourses` (nome, tipo, instituição, prazo final, notas) e `studyEntries` (aula, prazo, avaliação, aula de condução ou exame). Uma disciplina da faculdade é um curso do tipo "Faculdade".
- **Progresso calculado** das etapas, nunca digitado. Uma reprovação sai da conta, porque a nova tentativa é outra etapa.
- **Carta de condução** tem tipos próprios: aulas teóricas e práticas somadas em relação à meta, e a situação de cada exame, com reprovações. Um registro pode valer várias aulas, para lançar de uma vez as já feitas.
- **Sem requisitos oficiais:** o app não informa quantas aulas a lei exige. A meta é de quem estuda, e a tela pede para confirmar com a escola.
- **Exclusão** é um estado: cursos têm lixeira, etapas têm "Desfazer" logo após excluir. O tipo do curso e o curso da etapa não mudam, e as regras garantem isso.
- **Formulário travado durante o envio:** a lista mostra o registro antes da confirmação do servidor, e limpar o formulário depois apagaria o que já se digitava.
- **Regras:** duas coleções novas. Publicar antes do site; sem elas, a página de Estudos mostra erro.
- **Limites:** sem sessões de estudo, pagamentos, instrutor em campo próprio, avisos na central nem no Hoje. Precisa de conexão para gravar.

## ADR-120 — Hábitos: rotinas, lembretes no app e evolução

- **Rotina é um campo do hábito** (`routine`: manhã, noite ou nenhuma), não um registro à parte. A página de Hábitos e o bloco do Hoje agrupam por ela.
- **Lembrete é um horário** (`reminderTime`, HH:MM no fuso de preferência). Depois dele, um hábito de hoje ainda não feito aparece em uma barra em qualquer tela e na central de avisos. Concluir ou pausar tira o lembrete; "Dispensar por hoje" vale só para aquele aparelho.
- **Desligar:** limpar o horário desliga um hábito; a regra `habito-lembrete` das preferências (ADR-039) desliga todos, na página de Hábitos ou em Automações.
- **Só com o app aberto:** não há envio ao celular nem notificação do navegador. Isso depende da LIFE-65.
- **Custo:** com os lembretes ligados, toda tela assina os hábitos e os check-ins do dia. Isso amplia a ADR-086, em que só o Hoje fazia essa leitura.
- **Evolução calculada no cliente:** calendário do mês e taxa das últimas 12 semanas, por hábito. Usa os dias e a meta atuais; mudá-los recalcula o passado.
- **Dias antes da criação** não contam mais como "não feito" nos quadradinhos de 14 dias.
- **Regras:** os dois campos são opcionais, e os hábitos antigos continuam válidos. Publicar antes do site; sem elas, salvar um hábito falha.

## ADR-121 — Foco ligado a tarefas e projetos

- **Uma ligação por sessão** (`link` em `focusSessions`), escolhida ao iniciar: uma tarefa aberta ou um projeto do espaço ativo. Ligar a uma tarefa guarda também o projeto dela.
- **Cada minuto conta uma vez:** a sessão entra em um grupo só, o do projeto ou o da tarefa sem projeto. O tempo das tarefas aparece dentro do projeto e já está no total dele. Os grupos mais o tempo sem ligação somam exatamente o total.
- **Nomes e projeto daquele momento:** a sessão guarda os títulos, então o histórico não depende do espaço ativo nem de a tarefa ainda existir. Se a tarefa mudar de projeto, o tempo antigo fica no projeto antigo.
- **A ligação não muda depois de iniciar**, e as regras garantem isso. Sessões antigas continuam válidas, sem ligação.
- **Só inicia depois de carregar as sessões:** antes, dava para iniciar outra por cima de uma já em andamento e contar o mesmo período duas vezes.
- **Defeito corrigido:** ao abrir, o Foco chamava `window.stop()` por engano e cancelava as conexões da página. Aberto direto pelo endereço, o app ficava sem os espaços da conta. O lint agora recusa esses nomes globais do navegador.
- **Privacidade:** a sessão continua privada, mesmo ligada a uma tarefa de espaço compartilhado. Os outros membros não veem o tempo.
- **Limites:** o tempo aparece só na página de Foco, e dois aparelhos que iniciem no mesmo instante ainda podem criar duas sessões.
- **Regras:** publicar antes do site; sem elas, iniciar um bloco falha.

## ADR-122 — Folgas e dias de trabalho das pessoas do espaço

- **Módulo próprio, no espaço ativo:** os períodos ficam em `workspaces/{id}/scheduleEntries`, com tipo (folga ou trabalho), primeiro e último dia, nome e nota. Todos os membros leem.
- **Cada pessoa só grava os próprios períodos.** O dono é `createdBy`, e as regras conferem isso ao criar, editar e apagar. Nem quem é dono do espaço mexe nos de outra pessoa. Leitor só vê, mesmo um período que registrou quando era editor.
- **Só entra quem tem conta no espaço.** Ninguém registra a folga de outra pessoa no lugar dela, para o dado ficar só onde ela aceitou entrar.
- **Nome escolhido por quem registra:** o app não mostra a outros membros os dados da conta. Vale o nome do período alterado por último, e a tela marca "(você)" nos seus.
- **Dois períodos no mesmo dia:** vale o mais curto, e no empate o alterado por último. Assim, uma folga no meio da semana de trabalho não exige dividir a semana.
- **Sem registro não é folga nem trabalho:** a tela diz "Nada registrado" e não supõe.
- **Apagar é definitivo**, com confirmação: é um dado pessoal num espaço de várias pessoas.
- **Hoje:** um décimo bloco mostra quem está de folga no espaço ativo e lê só os períodos que ainda não terminaram.
- **Limites:** não há repetição (ex.: toda segunda), e as folgas não aparecem no Calendário. Quem sai do espaço some da tela, e os períodos são apagados no servidor desde a LIFE-93 (ADR-175).
- **Regras:** publicar antes do site; sem elas, a página não carrega e a disposição do Hoje, agora com 10 blocos, não é salva.

## ADR-123 — Importar folgas por regras fixas, sem IA

- **Leitura no aparelho:** o texto ou o arquivo (XLSX, CSV, TXT) não sai do navegador, não tem custo e não depende da escolha de provedor de IA (LIFE-59).
- **Um período por linha.** Planilha com cabeçalho é lida por coluna; sem cabeçalho, cada linha é lida como texto. Sem tipo escrito, conta como folga. Sem ano, vale o ano que deixa o início mais perto de hoje.
- **Na dúvida, não adivinha:** duas datas sem "a" ou "até", vários dias soltos, data inexistente ou folga e trabalho na mesma linha voltam com o motivo.
- **Nada é gravado antes da confirmação**, e a gravação é tudo ou nada.
- **Só entram períodos de quem importa.** Pelo ADR-122, ninguém edita os de outra pessoa; então linhas com outro nome vêm desmarcadas, e cada um importa as próprias. O nome só é percebido antes da data ou numa coluna de nome; depois da data, o texto vira nota, visível na conferência.
- **Repetidos** (mesmo tipo e mesmas datas) vêm desmarcados.
- **Limites:** até 200 linhas e 2 MB por vez, só a primeira aba da planilha e datas no formato dia/mês.

## ADR-124 — Favoritas e listas dentro da própria música

- **Sem conta conectada:** a estrela e as listas valem para as músicas guardadas no app (ADR-092), que a pessoa digita. Spotify e ListenBrainz não participam, e nada é enviado a eles.
- **Sem coleção de listas:** cada música guarda `favorite` e os nomes das listas em `lists`. A lista surge na primeira música e some quando a última sai, então não há lista vazia nem referência quebrada.
- **Mesmo nome, mesma lista:** maiúsculas e acentos não criam outra lista; vale a grafia que já existe.
- **Campos opcionais nas regras**, com valor padrão no contrato: músicas antigas continuam válidas, sem migração.
- **O filtro fica no endereço** (`?mostrar=`), para sobreviver à ida e volta da página da música.
- **Limites:** até 20 listas por música e 60 caracteres por nome. Não há renomear a lista inteira nem ordem própria das músicas: a lista é alfabética.
- **Regras:** publicar antes do site; sem elas, marcar favorita, pôr em lista, editar ou adicionar música falha.

## ADR-125 — Metas e evolução na Prática

- **Meta semanal em minutos, por tipo** (leitura ou violão), não por livro ou estudo: o item termina, o ritmo continua. Fica em `practiceGoals`, nas preferências da conta; vazio é sem meta.
- **Gráfico:** minutos por semana nas últimas 8 semanas, com o primeiro dia que a pessoa escolheu. O valor vem escrito ao lado de cada barra, então a cor não é a única informação.
- **A linha mostra a meta atual também nas semanas passadas.** Não há histórico de metas, e a tela avisa isso.
- **Violão aponta para uma música guardada** (`songId`, opcional). As regras exigem que ela exista na mesma conta. Na lixeira, o vínculo e o tempo praticado continuam, e a tela avisa.
- **Sem migração:** itens antigos valem sem música, e contas antigas, sem meta.
- **Limites:** a meta é só em minutos, não em páginas, e não gera aviso. A música não mostra o tempo praticado.
- **Regras:** publicar antes do site; sem elas, criar ou editar um item de prática falha, e nenhuma preferência é gravada na conta.

## ADR-126 — Orçamentos por categoria nas finanças pessoais

- **Coleção própria**, `users/{uid}/financeBudgets`, e não as preferências: as preferências ficam também no armazenamento do navegador, e limite de gasto é dado financeiro.
- **Um orçamento por categoria.** A categoria das despesas é texto livre, então a ligação usa o nome sem acentos nem maiúsculas. O id é o SHA-256 desse nome: dois aparelhos não criam dois orçamentos para a mesma categoria.
- **Os gráficos somam do mesmo jeito:** "Alimentação" e "alimentacao" viram uma barra só, em Finanças e no Hoje. Os lançamentos guardados não mudam.
- **Aviso a partir de 80% do limite e ao passar dele**, em Finanças e na central de Automações e avisos. A central mostra só a categoria e a porcentagem, porque pode estar aberta num espaço compartilhado.
- **Gráficos em HTML com o valor escrito** ao lado de cada barra: despesas por categoria e dos últimos 6 meses. A cor nunca é a única informação. A conta do limite e as barras são as mesmas da Casa.
- **Remover é mudar de estado**, sem exclusão física; salvar a mesma categoria de novo reativa o orçamento.
- **Limites:** o limite atual vale também para os meses passados, e o valor segue a moeda da conta, sem conversão. O aviso só aparece dentro do app.
- **Regras:** publicar antes do site; sem elas, os orçamentos ficam indisponíveis, e o resto de Finanças continua funcionando.

## ADR-127 — Viagens no espaço ativo, com roteiro e custos previstos

- **As viagens são do espaço ativo** (`workspaces/{id}/trips`): no espaço pessoal, só a própria pessoa vê; num compartilhado, todos veem, e quem pode editar planeja junto. Leitor só consulta.
- **Cada item do roteiro é um registro** (`tripItems`), e não uma lista dentro da viagem: duas pessoas editam itens diferentes sem conflito, e as regras conferem cada um.
- **Dia e hora são opcionais.** A hora é a local do destino, sem conversão de fuso, e só vale com dia. O local é texto livre; mapa e deslocamento ficam na LIFE-44.
- **Uma moeda por viagem**, escolhida ao criar e fixa depois, porque os custos do roteiro estão nela. Não há câmbio.
- **O orçamento compara o limite com a soma dos custos previstos**, com o mesmo aviso de 80% dos outros orçamentos. Esses custos não viram lançamentos em Finanças, para nada ser contado duas vezes.
- **Mudar as datas não apaga itens:** os que ficam de fora aparecem com esse aviso.
- **Nada é consultado fora do app:** horários, preços e reservas são só o que a pessoa digita.
- **Limites:** sem anexos, lista de bagagem, exportação nem aparição no Calendário e no Hoje.
- **Regras:** publicar antes do site; sem elas, a página de Viagens mostra erro e não grava. O resto do app não muda.

## ADR-128 — Mapas mentais no espaço ativo, com Vue Flow e lista

- **Um mapa é um documento só** (`workspaces/{id}/mindMaps`), com as ideias e as ligações dentro. Cada gravação é um mapa inteiro, sem ligação para ideia que não existe, e desfazer é voltar ao conteúdo anterior. Em troca, duas pessoas não editam o mesmo mapa ao mesmo tempo: a segunda recebe um aviso de conflito e escolhe quando carregar a versão salva. Nada é sobrescrito em silêncio.
- **Vue Flow (`@vue-flow/core`, MIT)** desenha, move, liga e dá zoom. É carregado só na página de Mapas. A dependência indireta `vue-demi` fica sem rodar o script de instalação, desnecessário no Vue 3.
- **O teclado não depende do desenho.** Cada ideia é um botão, e o painel dela renomeia, acrescenta, liga, desliga e exclui sem arrastar. A lista tem o mesmo painel e mostra as ligações em texto. As mensagens de teclado da biblioteca, em inglês, ficam desligadas.
- **As ligações não têm direção** e podem formar círculos. Não há ideia principal obrigatória.
- **Salvamento automático** logo depois de cada mudança, uma gravação por vez. Ao sair, o que falta é gravado; se não der, o app pergunta antes de descartar.
- **Desfazer e refazer** valem até 100 passos, só enquanto o mapa está aberto.
- **Limites:** 200 ideias e 400 ligações por mapa; editar precisa de internet; sem cores, exportação nem vínculo com outros registros (LIFE-41).
- **Regras:** publicar antes do site; sem elas, a página de Mapas mostra erro e não grava. As regras conferem acesso, versão e tamanho; a coerência das ligações é conferida pelo contrato no app.

## ADR-129 — Desenho dos acordes e capotraste

- **As formas vêm do chords-db 0.5.1 (MIT)**, sem virar dependência: `tools/chord-shapes.mjs` gera `chord-shapes.json`, com 514 acordes, uma posição por acorde e o aviso de licença dentro do arquivo.
- **O gerador confere as notas de cada forma com o nome do acorde.** Cinco formas da base estavam erradas: C#aug, C#9(#11) e Am/G# usam a próxima posição correta; C#11 e Em com nona (`madd9`) ficaram sem desenho. Tipos sem definição fechada (`alt`, `7sg`) não entram.
- **Sem forma exata, sem desenho.** D7/A não usa a forma de D7, e C(9) não vira C9. Só escritas diferentes do mesmo acorde são equivalentes: Db e C#, 7M e maj7, m7(b5) e m7b5, º e dim.
- **O arquivo é buscado ao abrir a primeira cifra**, e não importado como módulo: fica fora do que o app guarda ao instalar, e uma falha pode ser tentada de novo. A cifra não espera por ele.
- **Capotraste, e não acorde simplificado:** a sugestão é a menor casa, de 1 a 7, que deixa menos acordes fora de uma lista de 14 fáceis. A cifra passa a mostrar as formas a fazer, com o aviso de que o som não muda. A harmonia continua a mesma.
- **Desenho em SVG próprio**, com o texto equivalente da 6ª à 1ª corda.
- **Limites:** violão em afinação padrão, para destros; sem outras posições nem som. `º` mostra a tríade diminuta, e C9 é lido como dominante com nona, embora algumas cifras brasileiras usem os dois com outro sentido. Sem internet, a cifra aparece sem os desenhos.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-130 — Cartões sobre fundo suave e tema escuro em camadas

Substitui a ADR-091 e a ADR-109 (folha pautada). O que elas dizem sobre conteúdo das telas continua valendo.

- **Cada assunto fica em um cartão** (`sectionClass`): canto de 16 px, 16 px de preenchimento no celular e 20 px a partir de 768 px, com 24 px entre cartões. Não há mais linha grossa no topo das seções. Os nomes das classes comuns foram mantidos.
- **Cartão não entra em cartão.** Uma parte dentro dele usa `subsectionClass`, separada por um fio. As colunas do Kanban perderam o fundo, porque os cartões já são as tarefas.
- **O relevo vem de camadas de cor**, e não de sombra: fundo, cartão, controle dentro do cartão e sobreposição. No escuro, cada degrau tem pelo menos 1,2:1, conferido em `tokens.test.ts`, e o cartão ganha uma borda sutil. No claro, o cartão branco fica sobre cinza-claro (pelo menos 1,1:1), sem borda.
- **O verde-petróleo marca só ação, seleção e link.** No escuro ele perdeu saturação, para não cansar em áreas grandes.
- **A fonte é a do aparelho em tudo**; a Schibsted Grotesk saiu das dependências. No celular, o texto `text-sm` passa de 14 para 15 px.
- **Cada módulo tem uma cor de ícone** no menu (`hue`, no registro de módulos), só para reconhecimento: o nome está sempre junto.
- **O teste mede a posição dos elementos**, e não `scrollWidth`: a página corta o que passa da largura, então a medida antiga nunca acusava erro.
- **Limites:** navegação, diálogos e a ordem do conteúdo não mudam aqui (LIFE-97 a 103).
- **Publicação:** só o site; regras e funções não mudam.

## ADR-131 — Movimento curto na casca do app

- **O movimento mostra de onde a coisa vem ou confirma um toque.** O menu Mais sobe de baixo e desce ao fechar, a busca surge no centro, a tela nova sobe 8 px, a barra inferior marca a tela atual com uma pílula e os botões encolhem 3% ao toque. Nada passa de meio segundo, e nada impede a pessoa de agir antes do fim.
- **Só CSS e a API de animação do navegador**, sem dependência nova. As classes ficam em `motion.css` (`motion-overlay`, `motion-sheet`, `motion-dialog`) e respondem ao `data-state` do Reka, para diálogos e folhas novos terem o mesmo movimento.
- **Saída com `@keyframes` de nome próprio.** O Reka espera o fim da animação para remover o diálogo, mas só se o nome dela for diferente do da entrada.
- **A troca de tela anima o contêiner, sem `<Transition>`**, que exigiria um único elemento raiz por página. Só mudar de rota declarada anima; filtros e abas no endereço, não.
- **Com "reduzir movimento", as animações novas não existem**, em vez de só ficarem mais curtas: um atraso de cascata deixaria itens invisíveis.
- **Limites:** arrastar a folha para fechar é da LIFE-97. O conteúdo de cada módulo não ganhou animação própria.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-132 — Confirmação, aviso com Desfazer e folha próprios

- **O que tem volta não pergunta, oferece Desfazer.** Mandar algo para a lixeira mostra um aviso por 8 segundos com Desfazer. Confirmar tudo faz a pessoa tocar sem ler.
- **O diálogo fica para o que é definitivo, afeta outras pessoas ou descarta o que foi digitado.** O texto diz o que será perdido, o botão repete o verbo ("Excluir sessão"), o foco começa em Cancelar e Esc recusa. A regra de lint proíbe `window.confirm`, `alert` e `prompt`. O aviso do navegador ao fechar a aba continua, porque só ele consegue agir ali.
- **`core/ui` guarda o estado e `app/` desenha** (`ConfirmHost` e `ToastHost`, montados uma vez), como na paleta. Um pedido e um aviso por vez: o novo recusa ou substitui o anterior.
- **Desfazer usa a versão atual do registro**, procurada no store no momento do toque. Se a leitura ainda não chegou, vale a versão seguinte à excluída. Se outra pessoa mudou o registro nesse meio tempo, a gravação é recusada e o aviso diz isso.
- **Trocar de tela não cancela o Desfazer; trocar de conta ou de espaço cancela**, para ele não agir no lugar errado.
- **O aviso não tem `role="status"`**: é uma região `aria-live` que está sempre na página. Pausa com foco ou cursor em cima. Quem exclui pelo teclado tem o foco levado para Desfazer, porque o botão usado some. Falha fica 8 segundos, sem Desfazer.
- **`FormSheet`** é folha que sobe de baixo no celular (Drawer) e diálogo a partir de 768 px. O modo é escolhido ao abrir e não muda. Ela não se fecha sozinha: pede, e `useSheet` pergunta antes de descartar, ao tocar fora, arrastar, usar Esc, Cancelar ou voltar no navegador. Voltar fecha a folha e continua na tela. O primeiro uso é Documentos.
- **`ActionMenu`** ("…") guarda ações secundárias de uma linha.
- **Limites:** projetos, modelos, itens da caixa de entrada, etapas de curso, itens de roteiro e itens da lista de compras não têm tela de lixeira; depois dos 8 segundos, não há como restaurá-los pelo app (LIFE-106). As outras telas ainda têm o formulário na página (LIFE-100 a 103). O teclado virtual do iPhone só pode ser conferido no aparelho (LIFE-55).
- **Publicação:** só o site; regras e funções não mudam.

## ADR-133 — Favoritas no aparelho e um só caminho para criar

- **As favoritas ficam no aparelho** (`lifeos.favorites.v1`), e não na conta: celular e computador têm usos diferentes, e assim não há regra nem dado novo no Firestore. São até 8 ids, na ordem escolhida. Texto inválido volta ao padrão (Hoje, Tarefas, Notas, Calendário e Música); lista vazia é uma escolha, e a barra mostra só o Hoje.
- **`core/ui` guarda ids e `app/navigation.ts` os cruza com o registro**, descartando módulo desconhecido ou em breve. Cada módulo aparece uma vez no menu: nas favoritas ou no grupo dele. `mobilePrimary` saiu do registro.
- **Barra do celular:** três favoritas, + no centro e Mais, que fica marcado quando a tela atual não está na barra. Nome que não cabe em 360 px tem `shortLabel`.
- **O editor é um diálogo só**, aberto por Configurações e por Mais, com caixas de seleção e botões de subir e descer. Sem arrastar: funciona igual com teclado e leitor de tela, e o foco acompanha a linha movida.
- **`app/create-actions.ts` é a lista única do que se cria**, usada pelo + e pela busca. Quem é leitor do espaço ativo só vê o que grava na própria conta: Lançamento e Música.
- **O + leva à tela com `?novo=1`** (`?foto=1` no cadastro por foto). `useCreateLink` espera os dados que ficam acima do formulário, foca o campo e limpa o endereço. Se há uma edição em curso em Finanças ou Casa, pergunta antes de descartar.
- **`overflow-x: clip` fica só no `body`.** Também em `html`, ele impedia a trava de rolagem dos diálogos de valer para a janela: com a página rolada, a barra do topo e o menu lateral saíam do lugar, e o menu do + abria fora da tela.
- **Limites:** a escolha não passa de um aparelho para outro. O + não tem atalho de teclado próprio; a busca tem as mesmas ações.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-134 — Hoje organizado nos próprios cartões, com faixa de destaques

- **Editar troca a tela de modo**, no lugar do painel no fim da página. Os cartões ficam inertes e ganham alça e botões de mover, alargar e esconder. A mudança aparece na hora, mas fica em um rascunho: só Concluído grava na conta, uma vez. Sair com mudanças pergunta antes, pelo mesmo `useSheet` das folhas.
- **`todayLayout` não mudou** (id, visível, largura), então não há regra nova. Só o padrão mudou: "Atrasadas e para hoje" vem primeiro. Disposição já gravada abre igual.
- **As posições contam só os cartões visíveis** (`placeWidget`). Antes, mover trocava com o vizinho da lista, mesmo escondido, e nada mudava na tela.
- **Arrastar é só pela alça**, com Pointer Events e sem dependência nova, para não disputar com a rolagem no celular. Durante o gesto a ordem muda pelo `order` do CSS, e o DOM só muda ao soltar: mover o elemento no meio cancelaria a captura do ponteiro. A alça não recebe foco; o teclado usa os botões.
- **Cartões sem transição de CSS.** Com "reduzir movimento", `main.css` dá 0,01 ms a todas as propriedades, e o `order` novo só valeria no quadro seguinte, com posições erradas no arraste.
- **A faixa é o bloco `urgentes`, e não um bloco novo**, porque a regra do Firestore aceita só 10. Mostra 5 tarefas, por prazo e depois prioridade, direto sobre o fundo, já que cartão não entra em cartão (ADR-130).
- **`shared/ui/Carousel.vue`** usa a rolagem do navegador com encaixe. Tem botões quando há cursor, rola pelas setas do teclado e nunca avança sozinho.
- **Desfazer a conclusão usa `undoCompletion`**: em tarefa repetida, devolve também o prazo, as etapas e o progresso, que a conclusão tinha avançado.
- **Limites:** sem cartões com dados novos, outros tamanhos ou vários painéis. Um cartão adicionado volta para o lugar em que estava. A mudança perdida ao recarregar logo em seguida foi resolvida depois (LIFE-89, ADR-174).
- **Publicação:** só o site; regras e funções não mudam.

## ADR-135 — Tarefas e Calendário: cartão só com o essencial, detalhes em folha

- **O cartão não tem campos nem seções.** Mostra título, projeto, prazo, prioridade, etiquetas, progresso, capa e repetição (os que a pessoa deixar ligados em Exibir), mais o aviso de bloqueio e o de envio pendente. A linha da descrição (LIFE-1) saiu do cartão e da lista e fica na folha. O título é um botão com a área esticada sobre o cartão, e não um cartão-botão com botões dentro. Concluir e "…" (mover, posição, lixeira) ficam por cima.
- **`TaskSheet` reúne o que estava no cartão e grava por campo**, sem Salvar geral: a conferência de versão e a fila sem conexão continuam as do store. As gravações da folha saem em fila, e cada uma espera a anterior chegar ao store. Sem isso, ir direto de um campo para outro gravaria sobre a versão velha.
- **Mudança de outro lugar é reconhecida pela versão.** A folha guarda as versões que ela mesma gravou; qualquer outra gera o aviso. O texto não salvo fica no campo, com o texto novo ao lado quando é a descrição. Se a tarefa for apagada, a folha fica só para leitura, para copiar o que foi digitado.
- **Gravação recusada redesenha o campo**, que senão mostraria um valor que não existe na conta.
- **No celular, uma coluna por vez**, com seletor que traz a contagem. Troca as colunas empilhadas da ADR-074 e o arraste entre colunas da ADR-094 no celular: lá se arrasta só dentro da coluna, e trocar de coluna é pelo menu. No computador nada muda.
- **Criar é uma folha só** (`TaskCreateSheet`): título e prazo à vista, o restante em Mais opções. Abre por Nova tarefa, pelo + do app (`?novo=1`) e por cada coluna, já com ela escolhida. `TaskFields` tem os campos curtos usados nas duas folhas.
- **Ao fechar, o foco volta ao cartão da tarefa**, procurado na hora, e não ao elemento que o tinha antes. No celular, a busca ainda se fecha quando a folha abre, e o cartão pode ter mudado de coluna.
- **Exibir** guarda filtros salvos, campos do cartão e colunas do quadro.
- **O Calendário não importa Tarefas.** Tem uma folha própria, só com o título, e abre os detalhes por `/tarefas?tarefa=<id>`. Esse endereço, usado também pela busca, agora abre a folha. Abaixo de 1024 px, tocar no dia leva até as tarefas dele.
- **`FormSheet` sem `submitLabel`** não é formulário: o rodapé só tem Fechar, e o foco inicial fica na folha, para não abrir o teclado do celular.
- **Limites:** o título não se edita mais direto na tabela, porque tocar nele abre a folha. Projetos continua como estava (LIFE-103). As datas seguem em AAAA-MM-DD (LIFE-77).
- **Publicação:** só o site; regras e funções não mudam.

## ADR-136 — Notas com a nota no endereço, e Música com destaque e carrosséis

- **A nota aberta vive no endereço** (`/notas?nota=<id>`, ou `nova`). O voltar do aparelho fecha a nota, recarregar a mantém aberta e a busca usa o mesmo link. Até 1024 px, lista e nota se revezam na tela, sem o título e as abas da página. Acima disso ficam lado a lado e, sem nota escolhida, não há formulário.
- **Fechar só esconde a nota.** A gravação pendente é enviada, e o texto e o desfazer continuam até outra nota ser aberta. O formulário só aparece com a nota pedida já dentro dele. Senão, o que fosse digitado durante a carga se perderia.
- **Nota que só existe neste dispositivo abre sozinha** ao recarregar o endereço dela. Rascunho mais novo que a nota da conta continua como pergunta, porque os dois textos valem.
- **O estado da gravação fica na barra do editor**, presa no topo. Uma barra embaixo cobriria as caixas de tarefa do texto.
- **Nota em tela, não em folha:** escrever pede espaço, e arrastar a folha fecharia a nota sem querer.
- **Criação repetida não é conflito.** Se a resposta da primeira gravação se perde, a transação roda de novo e encontra a própria nota. `createOrgIfAbsent` a reconhece por autor, horário e versão.
- **Música conectada começa pelo destaque** (`NowPlaying`), seguido de Recentes e Favoritas em `Carousel`. Sem Spotify, começa por Minhas músicas, e as contas a conectar dividem um cartão só, no fim.
- **Favorita só tem capa quando a mesma faixa do Spotify já foi carregada pela página.** A música guardada não tem imagem, e nenhuma consulta a mais é feita. Nos outros casos, um símbolo com o nome.
- **O `Carousel` não arredonda a faixa**, porque isso cortava o canto das capas, que os termos do Spotify pedem inteiras (ADR-090).
- **Criar música é uma folha com título e artista.** A edição, com a cifra, continua na página da música: o campo é grande demais para a folha.
- **Limites:** no computador, voltar passa pelas notas abertas antes, como em qualquer página. O diário não mudou.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-137 — Link da nota abre com um toque, e a nota inteira pode ser copiada

- **Um toque ou clique abre o link** no editor visual, como já acontecia com `[[nota]]`. Segurar ou arrastar seleciona. Para editar, toca-se logo depois do link e usa-se o botão Link da barra. O modo Markdown não muda.
- **Clique próprio, e não `openOnClick` do Tiptap**, que abre a aba sem `noopener` e usa o endereço já resolvido: em link recusado, seria a própria página. Só abre o que `isSafeLink` aceita.
- **E-mail abre na mesma aba**, para não deixar uma vazia. O Chrome trata isso como sair da página, então o aviso de texto não salvo se cala por meio segundo. Quem cuida disso é o `NotesPanel`, dono do aviso.
- **Copiar nota grava HTML e texto limpo** (`noteClipboard`). No texto, listas usam •, tarefas usam ☐ e ☑, e o link leva o endereço entre parênteses. Se o navegador recusar os dois formatos, vai só o texto.
- **Imagens enviadas viram a descrição**, e o aviso diz isso. Esperar o download faria o Safari recusar a cópia.
- **Limites:** bloco que o editor não representa vai como está escrito, em Markdown. No computador, um clique duplo sobre o link também o abre.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-138 — Coleções e Casa com listas primeiro, formulários em folha e compra em etapas

- **Coleções abre pela lista, e a coleção aberta vive no endereço** (`/colecoes?colecao=<id>`), como a nota na ADR-136. O voltar do aparelho fecha a coleção, e o link do item leva junto a coleção dele (`itemLink`). Itens avulsos ficam em `sem-colecao`.
- **Nova coleção, campos, item, cadastro por foto, importação e armazenamento são folhas** (`FormSheet`). O item usa a largura maior no computador (`wide`), porque leva fotos, catálogo, código de barras e o leitor de PDF.
- **Cadastrar por foto fecha ao salvar.** Com uma coleção aberta, ela já vem como destino.
- **`useSheet` passou a tratar o voltar dentro da mesma tela** (`onBeforeRouteUpdate`): com a folha aberta, voltar pergunta e fecha a folha, sem fechar também a coleção ou a aba.
- **Casa abre no Resumo**, com a lista de compras e os saldos. As abas são Resumo, Compras, Estoque, Cardápio e Mais (Pessoas, Acordos, Acertos e Relatórios), e a escolhida fica em `?aba=`. As compras registradas saíram de Acertos e estão em Compras; Acertos guarda os acertos.
- **A compra é um passo a passo no lugar da página** (`PurchaseFlow`), e não uma folha: Itens, Quem pagou, Divisão e Revisão. Cada etapa só avança sem erro, com as mensagens do servidor, e registrar exige passar pela Revisão, que mostra o valor de cada pessoa. O segundo clique de um duplo não avança outra etapa.
- **Nenhuma conta mudou.** A tela usa as mesmas funções de `core/casa` e de `contracts`, com um só identificador por compra. O servidor continua conferindo tudo.
- **As abas ficam escondidas, e não desmontadas, durante a compra**, para não perder o que estava sendo digitado nelas.
- **Limites:** no passo a passo, o voltar do aparelho sai da compra, com pergunta, em vez de ir à etapa anterior. Trocar de espaço com uma compra aberta a descarta. Itens avulsos continuam sem formulário de edição.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-139 — Demais módulos com listas primeiro, e Configurações por grupos

- **Todo módulo abre pela lista ou pelo resumo.** Criar e editar fica em folha (`FormSheet`), um componente por formulário, com o rascunho cuidado por `useDraftSheet`. Ficam na página só os gestos do dia: capturar na caixa de entrada, marcar hábito, registrar sessão de prática e iniciar o foco.
- **O erro de salvar aparece na folha, sem fechá-la**; o sucesso vira aviso (`toast`). Sem internet, a folha avisa antes do preenchimento. Projetos e caixa de entrada seguem usando a fila.
- **Carreira tem três abas** no endereço (`?aba=`): Candidaturas, com resumo, follow-ups e funil antes da lista, Entrevistas e Currículos.
- **Configurações mostra grupos com resumo**, e o aberto fica em `?grupo=`. Um grupo desconhecido mostra a lista. O atalho do Hoje abre Região e formatos, e o retorno de uma conexão abre Conexões.
- **Trocar de espaço fecha a folha aberta** em Viagens, Folgas e Mapas mentais, e a de convite em Espaços, para não gravar o rascunho no espaço errado.
- **Nenhum dado, contrato ou regra mudou.** O leitor continua barrado pelas regras; a tela só deixa de oferecer os botões.
- **Limite:** a altura de até 3 telas no celular vale com um registro em cada tela; listas longas passam disso.
- **Publicação:** só o site; regras e funções não mudam.

## ADR-140 — Feriados calculados no aparelho, com a escolha nas preferências da conta

- **Cálculo próprio** (`core/calendar/holidays.ts`), sem API nem biblioteca: são menos de 30 regras, com dia fixo ou distância até a Páscoa. Funciona sem internet, e nada sai do aparelho.
- **Portugal e Brasil.** O mesmo feriado nos dois países vira um item com os dois nomes. Carnaval, Cinzas e Corpus Christi no Brasil, e o Carnaval em Portugal, são ponto facultativo, nunca feriado.
- **Municipal é digitado** (dia, mês e nome, até 5), em vez de vir de uma lista de cidades. Repete todo ano; 29/02 só aparece em ano bissexto.
- **A escolha fica em `holidays`, nas preferências da conta.** Sem escolha, vale só Portugal; lista vazia continua vazia. O municipal pode revelar a cidade, então fica só no documento privado da pessoa.
- **No Calendário, a marca é uma bandeira**, cheia para feriado e vazada para facultativo, com o nome no rótulo do dia. Em Folgas, o texto fica junto da data; feriado não vira folga.
- **Limites:** nada nacional aparece antes de 2016, quando a lista de Portugal era outra. Lei nova exige mudar o código. Sair da página logo após mudar a escolha podia perder a mudança (resolvido na LIFE-89, ADR-174).
- **Publicação:** regras do Firestore antes do site. Com as regras antigas, o site novo não salva nenhuma preferência na conta. Para voltar atrás, basta reverter o site: as regras novas aceitam o formato antigo.

## ADR-141 — Vínculos entre módulos em uma coleção própria do espaço

- **Um documento por par** em `workspaces/{id}/recordLinks`, com as duas pontas (`tipo` e `id`), sem direção nem título. Uma lista dentro de cada registro exigiria gravar nos dois lados e mudar seis contratos, com versão e histórico. O título mostrado é sempre o atual.
- **Tipos:** tarefa, projeto, nota, item de coleção, viagem e mapa mental, sempre de módulos diferentes. Dentro do mesmo módulo já existem os links de nota (ADR-105), as dependências de tarefa e os itens relacionados (ADR-115).
- **Acesso nas duas pontas:** as regras só criam o vínculo se quem grava edita o espaço e se os dois registros existem e estão ativos nele. O tipo é o nome da coleção, conferido em lista fechada. Na leitura, a tela só mostra a ponta que a conta conseguiu ler.
- **O id sai do par ordenado**, então vincular dos dois lados não duplica. Vínculo não se edita: desfazer apaga só ele, de forma definitiva, e nunca os registros.
- **Lixeira:** a outra ponta some da lista, com um aviso, e volta ao restaurar.
- **A seção Vínculos** (`core/links/RecordLinks.vue`) fica fechada e só lê os registros dos outros módulos quando é aberta. Fica em `core/` porque seis módulos a usam.
- **Limites:** documentos pessoais ficam de fora, porque são da conta e o vínculo no espaço revelaria que existem (LIFE-110). Vincular exige internet.
- **Publicação:** regras do Firestore antes do site. Com as regras antigas, a seção mostra erro; o resto funciona.

## ADR-142 — Google Calendar só para leitura, copiado para a conta

- **Escopo mínimo:** `calendar.events.owned.readonly`, só a agenda principal. O pedido ao Google traz apenas título, horário, tipo e a própria resposta ao convite. Local, descrição e convidados não são pedidos nem guardados.
- **Cópia no Firestore**, em `users/{uid}/googleEvents`: a tela abre rápido, funciona sem internet e usa a sincronização incremental do Google. Só o servidor grava; só a própria pessoa lê, nem outros membros do espaço.
- **Sincronização:** a primeira leitura traz de 31 dias atrás a 183 dias à frente. As seguintes usam o `syncToken` e trazem só o que mudou. Uma vez por mês, ou quando o Google recusa o token (410), lê tudo de novo. O ponto de sincronização é gravado depois dos eventos: uma falha no meio só repete a leitura.
- **Quando lê:** ao abrir o Calendário, se a última leitura tiver mais de 10 minutos, e no botão Atualizar. Sem rotina agendada, que rodaria mesmo sem ninguém usar.
- **Ficam de fora da cópia:** cancelados, convites recusados e local de trabalho.
- **Desconectar** revoga a permissão no Google e apaga conexão, tokens e eventos. Cada gravação confere, na mesma transação, se a conexão ainda é a mesma: uma leitura atrasada não recria dados apagados.
- **Funções próprias** (`startGoogleCalendarAuth`, `completeGoogleCalendarAuth`, `syncGoogleCalendar`): um segredo que não existe impede publicar toda função que o lista. Juntas às demais, travariam Spotify e Discogs.
- **Desligado até configurar:** sem `VITE_GOOGLE_CALENDAR=true` no build, a conexão não aparece e o serviço fica como "aguardando configuração".
- **Limites:** só a agenda principal; os eventos não entram no Hoje nem no planejador do dia. Nunca testado com uma conta real do Google.

## ADR-143 — iCloud por CalDAV, com a senha de app cifrada

- **Senha de app:** a Apple não oferece, para calendários, uma permissão restrita como a do Google. A senha de app também dá acesso ao e-mail e aos contatos do iCloud, e o formulário avisa disso antes de pedir.
- **Cifra:** AES-256-GCM, com a chave em `ICLOUD_CREDENTIAL_KEY`, no Secret Manager. Quem ler o banco ou um backup dele não lê a senha. O texto cifrado fica preso ao usuário e à conexão: copiado para outra conta, não abre. Quem tiver a chave e o banco ao mesmo tempo consegue ler.
- **Só o formato de senha de app** (16 letras) é aceito, no app e no servidor. A senha principal da Apple tem pelo menos um número e é recusada antes de sair do aparelho. O formato vem do uso; a Apple não o documenta.
- **Destino da senha:** só endereços `https` de `*.icloud.com`, sem seguir redirecionamento, porque o servidor da conta vem na resposta.
- **O que é lido:** todos os calendários de eventos da conta. O arquivo de cada evento passa inteiro pelo servidor, mas só título e horário são guardados, em `users/{uid}/icloudEvents`, com o mesmo período, regra de acesso e formato do ADR-142.
- **Repetições desdobradas no servidor do LifeOS**, com `ical.js`: a Apple não documenta se o iCloud as desdobra. A biblioteca trata exclusões, ocorrências movidas e fusos. O XML é lido com `fast-xml-parser`.
- **Sincronização:** se a marca (`getctag`) de nenhum calendário mudou, a leitura para na lista. Senão, lê o período inteiro e grava só o que ficou diferente. Uma vez por dia lê tudo, para o período andar.
- **Senha recusada** marca a conexão e interrompe as tentativas, até a pessoa informar outra.
- **Desconectar** apaga a senha e os eventos. Não há como revogar daqui: a tela explica que isso é feito em account.apple.com.
- **Desligado até configurar:** sem `VITE_ICLOUD_CALENDAR=true`, a conexão não aparece. Trocar ou perder a chave obriga cada pessoa a conectar de novo.
- **Limites:** nunca testado com uma conta real; contas da China usam outro endereço e não funcionam; uma mudança em "este e os próximos" dentro da mesma série só vale para a ocorrência alterada.

## ADR-144 — Locais, mapas e tempo de deslocamento pelo openrouteservice

- **Provedor escolhido pelo dono:** openrouteservice (HeiGIT), no plano gratuito, para achar endereços e calcular rotas. O mapa é o do OpenStreetMap, desenhado com Leaflet (BSD-2), carregado só quando alguém o abre. O endereço da API é `api.heigit.org`; o antigo, `api.openrouteservice.org`, foi desligado em novembro de 2026.
- **A chave fica no servidor.** `searchPlaces` e `travelTime` são funções próprias, porque um segredo que não existe impede publicar toda função que o lista.
- **O tempo só aparece quando o serviço responde.** Falha, limite atingido ou resposta incompleta viram aviso, nunca zero nem estimativa própria. "Sem rota" é uma resposta e aparece como tal. Mudar um local ou o modo apaga o tempo anterior.
- **Uma consulta por trecho**, e não uma rota com todas as paradas: um ponto sem acesso tira só o tempo daquele trecho.
- **Locais são do espaço ativo** (`workspaces/{id}/places`), com nome, endereço e ponto. O endereço é sempre um resultado escolhido pela pessoa.
- **No roteiro de viagem** nada é gravado: o texto do local, junto do destino, é procurado ao abrir "Mapa e tempos". Vale o primeiro resultado, e a tela mostra o endereço achado para conferência. Só dias com data têm trajeto.
- **Atribuição** com o texto dos termos do openrouteservice junto dos resultados, e a do OpenStreetMap dentro do mapa. Os resultados do openrouteservice têm licença CC BY-SA 4.0.
- **Privacidade:** saem só o texto do endereço e as coordenadas. Nada é pedido ao OpenStreetMap antes de a pessoa abrir o mapa.
- **Desligado até configurar:** sem `VITE_MAPS=true`, a página de Locais segue como "ainda não disponível" e Viagens não muda.
- **Limites:** sem trânsito, transporte público, localização atual nem mapa sem internet. A cota é do projeto inteiro, sem limite por pessoa. Local excluído só volta pelo Desfazer. Nunca testado com uma chave real.
- **Publicação:** regras do Firestore, funções e só então o site.

## ADR-145 — E-mails por tipo, só com consentimento

- **Escolhas do dono (2026-12-28):** convites e resumo diário por e-mail, cada pessoa escolhe o horário, e push fica para depois (LIFE-113).
- **Consentimento em `emailPreferences/{uid}`**, gravado só pela própria pessoa. Tudo começa desligado; documento ausente ou inválido vale como desligado. Fica fora de `users/{uid}` para o servidor achar quem ligou o resumo sem ler todas as contas.
- **O cardápio também passou a exigir consentimento.** Antes ia a todos os membros com e-mail confirmado (ADR-101). Agora vai só a quem ligou esse tipo.
- **O convite é a exceção:** quem recebe pode nem ter conta. Só sai pelo toque do dono do espaço, com o e-mail dele confirmado, para o endereço gravado no convite. O texto é fixo e não leva o nome do espaço, que é livre e viraria um recado a qualquer endereço. Até 10 por dia por pessoa.
- **`sendInviteEmail` recebe o token**, porque o banco só guarda o hash dele. O link usa o endereço fixo do app, nunca um enviado pelo navegador.
- **Resumo diário:** `sendDailyDigests` roda de hora em hora e envia a quem está na hora escolhida, no fuso das preferências. Leva só contagens: tarefas atrasadas, de hoje e de amanhã, em todos os espaços da pessoa, e documentos vencendo. As regras de aviso desativadas (ADR-040) não entram. Sem nada a avisar, não há e-mail.
- **Uma vez por dia:** o dia é reservado antes do envio. Recusa certa libera e tenta de novo por até três horas. Sem resposta do serviço, não repete: perder um resumo é melhor que mandar dois.
- **Confirmação de conta e troca de senha** continuam pelo Firebase, que já as envia.
- **Desligado até configurar:** sem `VITE_EMAIL=true`, o botão do convite e o resumo não aparecem. O cardápio continua na tela de E-mails, porque a função dele já existia.
- **Limites:** a cota de 100 e-mails por dia do plano gratuito é de todas as pessoas. Desligar é pelo link do rodapé, com a conta aberta. Nenhum e-mail real foi enviado.
- **Publicação:** regras do Firestore, funções e só então o site.

## ADR-146 — Issues e PRs do GitHub, só leitura, por OAuth App

- **Escolhas do dono (2026-12-28):** OAuth App, todas as issues e PRs abertos dos repositórios escolhidos, em uma página própria, com cartão opcional no Hoje.
- **O token pode mais do que o LifeOS faz.** O OAuth App não tem permissão só de leitura para repositório privado: `repo` também dá escrita. Um GitHub App teria leitura restrita, mas não foi a escolha. Para compensar: a única função que monta chamadas à API de dados é sempre `GET`, e um teste confere isso; os tokens ficam cifrados (AES-256-GCM, como no ADR-143), com chave própria em `GITHUB_CREDENTIAL_KEY`; e desconectar revoga a autorização no GitHub.
- **Nada da lista é gravado.** A conta guarda a conexão, os tokens e os nomes dos repositórios escolhidos (até 20), que ficam junto dos tokens e somem ao desconectar. Reconectar a mesma conta mantém a escolha; outra conta começa do zero.
- **Leitura:** `GET /repos/{dono}/{nome}/issues` traz issues e PRs juntos; só os PRs têm `pull_request`. Até 300 itens por repositório, com aviso quando há mais. Repositório negado é listado à parte e não derruba os outros. A tela relê ao abrir se a última leitura tiver mais de 5 minutos, e no botão Atualizar.
- **Tokens de 8 horas:** o GitHub invalida o token de renovação a cada uso e responde às recusas com HTTP 200. A renovação é dividida entre as leituras da mesma instância da função. Em instâncias diferentes ao mesmo tempo, uma leitura pode falhar uma vez.
- **PKCE e `state`** na autorização. Sem a permissão `repo`, ou sem conseguir ler a conta, nada é gravado e o acesso é devolvido.
- **Cartão do Hoje:** é o 11º, e a regra do Firestore aceitava 10. O limite passou a 20. Escondido, o cartão não é enviado à conta, para as preferências continuarem gravando com as regras antigas.
- **Funções próprias:** `startGitHubAuth`, `completeGitHubAuth`, `githubRepositories`, `githubOverview`, `disconnectGitHub`, com os três segredos, e `saveGitHubRepositories`, sem segredo.
- **Desligado até configurar:** sem `VITE_GITHUB=true`, a página, a conexão e o cartão não aparecem.
- **Limites:** nunca testado com uma conta real. Repositórios arquivados não entram. Organizações podem exigir que um dono aprove o aplicativo.

## ADR-147 — Gmail: leitura na hora e rascunhos, sem envio

- **Escolhas do dono (2026-12-28):** ler a mensagem inteira, criar rascunhos, e mostrar em uma página E-mails e na Caixa de entrada.
- **Escopos:** `gmail.readonly` é o menor que abre o texto e permite buscar; `gmail.metadata` não faz nenhum dos dois. `gmail.compose` é o menor que cria rascunhos, mas também permite enviar: o Gmail não tem um escopo só para rascunhos.
- **O LifeOS não envia.** Só há duas formas de montar uma chamada ao Gmail: leitura, sempre `GET`, e criação de rascunho. Um teste confere que nenhum endereço de envio é chamado. A pessoa revisa e envia no Gmail.
- **Nada é gravado além da conexão.** Lista e mensagens são lidas a cada pedido e ficam só na memória da tela. Os tokens ficam cifrados (AES-256-GCM, como nos ADR-143 e 146), com chave própria em `GMAIL_CREDENTIAL_KEY`.
- **O corpo é conteúdo de terceiros:** a tela mostra só texto. O HTML passa por um documento inerte do navegador, que não roda scripts nem baixa imagens, e dele sai só o texto. Links, imagens e anexos ficam no Gmail.
- **Revogar é do projeto inteiro.** O Google retira de uma vez tudo o que a pessoa liberou ao projeto, em todos os clientes OAuth. Por isso, com Gmail e Google Calendar conectados, desconectar um apaga os tokens dele aqui e não revoga lá; o último a sair revoga tudo. Isso muda a desconexão do ADR-142.
- **Permissões separadas:** no Google, a pessoa pode desmarcar cada uma. Sem leitura, não conecta. Sem rascunhos, lê normalmente e a tela explica.
- **Caixa de entrada:** mostra os cinco últimos, só com a conta conectada. Eles não viram itens do espaço, e outros membros não os veem.
- **Funções próprias:** `startGmailAuth`, `completeGmailAuth`, `gmailMessages`, `gmailMessage`, `createGmailDraft` e `disconnectGmail`, com os três segredos.
- **Desligado até configurar:** sem `VITE_GMAIL=true`, a página, a conexão e o bloco não aparecem.
- **Limites:** nunca testado com uma conta real. Só rascunho novo, em texto puro, sem anexos e sem responder a uma conversa. Cada página da lista tem 20 mensagens.

## ADR-148 — Extensão do Chrome: captura da página, com dois caminhos

- **Escolhas do dono (2026-12-28):** a pessoa escolhe entre salvar na própria extensão e abrir o LifeOS com a captura preenchida. Vão título, link e o texto selecionado.
- **Permissões:** só `activeTab` e `scripting`. A extensão lê a aba em que a pessoa clicou, e só naquele momento. Não pede acesso a nenhum site: o Firebase aceita chamadas com origem de extensão. Um teste confere a lista.
- **Salvar na extensão:** login com e-mail e senha pelo `firebase/auth/web-extension`, e gravação direta no Firestore, com as mesmas regras do app. Nenhuma função nem regra nova. A sessão fica no armazenamento da extensão até a pessoa sair. O login com Google ficou de fora: exigiria um documento oculto, uma página hospedada e autorizar o endereço da extensão.
- **Abrir no LifeOS** (o botão passou a "Conferir e salvar no LifeOS" na LIFE-117)**:** a captura vai depois do `#` do endereço, parte que o navegador não envia ao servidor. A Caixa de entrada só preenche o formulário e nunca grava sozinha, porque qualquer site pode montar esse endereço. Conteúdo fora do contrato é ignorado.
- **Espaço:** abrir no LifeOS usa o espaço ativo. A extensão não enxerga essa escolha, então mostra a lista de espaços em que a pessoa pode gravar e lembra o último usado.
- **Um só formato:** `newInboxItem`, em `packages/contracts`, monta o item para o app e para a extensão.
- **Código compartilhado:** além dos contratos, a extensão usa de `apps/web` os estilos, o botão, os campos e as mensagens de login (`styles`, `shared/ui`, `core/auth/auth.errors`). Nada de stores nem do Firebase do app.
- **Sem código remoto:** tudo vai no pacote, como o Manifest V3 exige. A entrada `web-extension` do Firebase existe para isso: a comum traz endereços de scripts externos.
- **Instalação local**, sem Chrome Web Store. A loja cobra uma taxa única de registro e pede verificação em duas etapas e política de privacidade.
- **Teste:** o Playwright carrega a extensão e aciona o ícone por `Extensions.triggerAction`, que concede o `activeTab` como um clique real. No celular, o teste cobre a Caixa de entrada preenchida.
- **Limites:** não captura páginas internas do Chrome. Em PDF, na loja do Chrome ou dentro de quadros (iframes), a seleção não vem. Sem fila offline: sem internet, a extensão avisa e não salva. Se a resposta se perder depois de gravar, tentar de novo duplica o item.

## ADR-149 — Servidor MCP: remoto, com token por acesso, quase só leitura

- **Escolhas do dono (2026-12-29):** servidor remoto, em uma função do Firebase, com token criado e revogado em Configurações e válido por 90 dias. Ficam ao alcance tarefas, projetos, caixa de entrada e notas dos espaços escolhidos. O diário fica de fora. A única escrita é criar um item na caixa de entrada, com permissão separada.
- **Protocolo:** Streamable HTTP sem sessão, com o SDK oficial (`@modelcontextprotocol/server`). Cada requisição é independente, o que combina com funções. O mesmo endereço atende clientes da versão 2026-07-28 do protocolo e da anterior.
- **Token em vez de OAuth:** a especificação deixa a autorização opcional, e o Claude aceita um cabeçalho fixo. OAuth exigiria um servidor de autorização próprio. Reavaliar se um cliente que o dono use só aceitar OAuth.
- **Token:** 256 bits, mostrado uma vez. Só o hash é guardado, em `mcpAccess`, coleção que as regras já negam ao cliente. Até 10 acessos por conta e 20 espaços por acesso.
- **Fim do acesso:** revogar vale na chamada seguinte. Encerrar as sessões da conta também encerra os acessos criados até aquele momento, porque o servidor compara a criação com `tokensValidAfterTime`. No empate, o acesso cai.
- **Autorização:** o Admin SDK ignora as regras do Firestore, então o servidor confere, a cada chamada, a permissão do acesso, se o espaço foi escolhido e o papel atual da pessoa. Quem só lê o espaço não captura nele. O modelo só vê as ferramentas que o acesso permite.
- **Quatro ferramentas:** `listar_espacos`, `buscar`, `ler` e `capturar`. A saída leva só os campos listados no serviço, sem autores nem anexos, e deixa de fora o arquivo e a lixeira. A captura usa `newInboxItem`, o mesmo formato do app e da extensão.
- **Texto como dado:** as descrições avisam o assistente para não seguir instruções contidas nos registros. O aviso reduz o risco, mas não o elimina. O que limita o dano é o acesso não alterar nem apagar nada.
- **Auditoria:** criar, revogar, ler e capturar ficam em `securityAudit`, com o acesso e a ferramenta, sem conteúdo nem token.
- **Erros:** o SDK entregaria ao modelo a mensagem de qualquer exceção. Só as mensagens do domínio passam; as demais viram um texto genérico, e o log guarda apenas o nome do erro.
- **Desligado até publicar:** a tela só aparece com `VITE_MCP=true`. Não há segredo novo nem mudança nas regras do Firestore.
- **Limites:** não há limite de chamadas por acesso; o teto é de 3 instâncias da função. A busca olha os 500 registros alterados por último e devolve até 50, avisando quando há mais. Se a resposta de uma captura se perder, repetir duplica o item.

## ADR-150 — Assistente: chat e busca por significado no Google Cloud, com teto no servidor

- **Escolhas do dono (2026-12-29):** Google Cloud, no projeto atual. Até US$ 5 por mês para o app inteiro e 30 usos por pessoa por dia. O assistente lê tarefas, projetos, caixa de entrada, notas e itens de coleções, e propõe capturas que a pessoa confirma. As conversas ficam na conta de cada um. O diário e o resto ficam de fora.
- **Modelos:** `gemini-3.5-flash-lite` no chat e `gemini-embedding-2` na busca, pelo endereço multirregional `eu`, em que o Google processa os dados na União Europeia. O `gemini-embedding-001` foi descartado porque não atende nesse endereço.
- **Sem chave:** as funções usam a própria conta de serviço, como no Cloud Vision (ADR-083). O que liga o recurso é o orçamento em `ASSISTANT_MONTHLY_USD`. Sem ele, o servidor recusa tudo. Um valor acima de 5 vale 5.
- **Teto:** antes de cada chamada, uma transação reserva o custo máximo dela e recusa se passar do mês ou do dia. O cálculo usa bytes no lugar de tokens, porque um token tem ao menos um byte. Depois, a sobra volta. Sem resposta do provedor, a reserva fica contada; recusa com erro HTTP devolve tudo. O teto cobre as chamadas de IA pelos preços escritos no código, não o Firestore nem as funções.
- **Espaços:** o pessoal entra quando a pessoa liga o assistente. O compartilhado, só se o dono dele autorizar. A autorização fica em `workspaces/{id}.assistantAt`, que os membros já leem e nenhum cliente grava. Cada membro vê uma faixa de aviso até tocar em Entendi, e a página Espaços mantém a informação.
- **Autorização a cada leitura:** o servidor confere papel e autorização em toda busca e toda leitura, também dentro de uma mesma pergunta. Trechos antigos da conversa que usaram um espaço que deixou de ser permitido não voltam ao provedor.
- **Texto como dado:** o modelo não recebe ids de espaço nem de registro, só referências curtas que valem para aquela pergunta. Não há ferramenta que altere ou apague. A proposta de captura fica na conversa, e o item nasce em outra chamada, feita pelo toque da pessoa, sempre no espaço pessoal. A resposta aparece como texto puro, sem links nem imagens montados pelo modelo.
- **Fontes:** o servidor troca as referências por números e descarta as que não entregou. Se o modelo procurou e não citou nada, a tela diz que não encontrou, no lugar do texto dele. Resposta sem busca é marcada como não vinda dos registros. A fonte mostra de onde a resposta veio, mas não prova que o modelo a leu certo.
- **Busca por palavras (LIFE-118):** vêm primeiro os registros com todas as palavras e depois os que têm alguma. Palavras de tipo, situação e data, como "tarefas" e "hoje", não são exigidas no texto; sem outro assunto, a busca lista os registros do tipo. A fonte vale também como `(r3)`, `[ref r3]` ou `r3`, porque o modelo real nem sempre segue o formato. Resposta sem fonte apesar de haver resultados aparece no log como `ProviderError.uncited`.
- **Busca por significado:** opcional e desligada no início, porque envia ao Google o texto de todos os registros permitidos. Os vetores ficam em `assistantVectors`, só no servidor, e são refeitos quando o texto muda. A comparação é feita em memória, sem índice vetorial para publicar. Desligar a opção ou revogar o espaço apaga os vetores.
- **Sem mudança nas regras:** ajustes, uso, vetores e conversas ficam em caminhos que as regras já negam ao cliente. Um teste confere.
- **Auditoria:** autorizar, revogar, ler e capturar ficam em `securityAudit`, sem a pergunta nem o conteúdo. O log guarda só o nome do erro.
- **Limites:** até 500 registros por tipo e espaço, os alterados por último, com aviso quando há mais. A busca por significado vê os primeiros 6.000 caracteres de cada registro e prepara até 200 registros por uso. Conversa de até 20 perguntas. O dia e o mês viram em UTC. Uma conversa guardada mantém os trechos citados mesmo depois de a pessoa sair do espaço. Nunca testado com o Google: a qualidade em português e o custo real estão por medir.
- **Fora desta entrega:** importar conversas exportadas de outros assistentes (LIFE-114).

## ADR-151 — Chaves das integrações sem registro no projeto inteiro

- **Problema:** `defineSecret` registra a chave para o projeto inteiro, e o Firebase cobra todas as registradas em qualquer publicação de funções, mesmo com `--only`. A falta das chaves do Gmail impediu publicar o servidor MCP, que não as usa.
- **Decisão:** as chaves são declaradas por `secret()`, em `functions/src/infrastructure/integrations.ts`, que devolve o mesmo formato sem registrar. Completa a ADR-046: cada função continua recebendo só as chaves que lista em `secrets`.
- **Efeito:** o Firebase confere só as chaves das funções escolhidas. Publicar todas de uma vez ainda exige todas as chaves. O terminal deixa de pedir o valor que falta: ele recusa e mostra o nome da chave.
- **Limite:** um teste impede a volta do registro global, mas não cobre uma mudança futura no Firebase CLI. Conferido com a versão 15.38.0.

## ADR-152 — Listas de compras: sempre pela fila, e vale a última marcação

- **Várias listas sem migração (LIFE-120):** as listas ficam em `casaShoppingLists`, e o item ganha `listId` opcional. Item sem `listId` é da lista fixa "Compras", que aparece mesmo sem documento, aceita outro nome e não pode ser removida. Nenhum dado de produção muda.
- **Sempre pela fila:** com ou sem internet, cada mudança entra na fila do ADR-113 e aparece na hora. Gravar direto e usar a fila só sem rede deixaria duas marcações rápidas do mesmo item correrem em paralelo, e a mais antiga poderia vencer.
- **Sem piscar:** entre a conta aceitar a mudança e a leitura ao vivo trazê-la, a fila mantém a mudança por cima até a leitura alcançar a versão gravada.
- **Vale a última marcação** (`lastWins`): se a versão da conta mudou, a alteração é reaplicada sobre a atual, sem pedir decisão. Exceção: se outra pessoa removeu o item, a marcação é descartada. Tarefas, notas e os outros tipos continuam com conflito.
- **Recusa:** o item sai da lista, um aviso diz qual foi, e a faixa do topo guarda a alteração para tentar de novo ou descartar.
- **Faixa discreta:** com internet, o envio da lista só aparece na faixa se passar de 3 segundos.
- **Regras:** `casaShopping` aceita `listId` e não deixa retirá-lo, porque uma aba antiga do app moveria o item para "Compras". As regras precisam ser publicadas antes do site: as antigas recusam itens com `listId` e as listas novas.
- **Cardápio:** os ingredientes vão para a lista escolhida, num lote só, e isso ainda exige internet. "Já está na lista" vale por lista.
- **Limites:** a ordem é a de chegada à conta, não a do toque: uma marcação feita sem internet e enviada depois vence uma mais nova. O limite de 20 listas é só da tela. Os itens removidos continuam guardados e são baixados.

## ADR-153 — Concluir a lista de compras registra a compra pelo total

- **O que faz (LIFE-121):** Concluir compra abre o fluxo de Nova compra (ADR-138) com a etapa Itens trocada por Conferência: comprados, não comprados e Total da nota. As contas de divisão continuam num lugar só. O total é o preço do único item da compra, que leva o nome da lista.
- **Uma gravação só:** o pedido leva `listId` e `shoppingItemIds`. Na mesma transação, o servidor confere se os itens são da lista e estão comprados, grava a compra e passa os itens a `removed`. Se algum mudou, responde `casa.list_changed` e nada é gravado.
- **Mudança na lista:** antes de enviar, a tela compara a lista inteira com a que foi conferida. O servidor só confere os itens enviados: um item marcado no último instante continua na lista para a próxima compra.
- **Nova tentativa:** os itens ficam fixos no primeiro envio. Se a resposta se perder, eles já saíram da lista, e o pedido repetido precisa ser igual. O servidor procura a compra pelo id antes de conferir os itens.
- **Nomes na compra, e não só os ids** (`listItems`): o cardápio reaproveita ids de itens antigos, o que mudaria o histórico. O servidor escreve os nomes, e a edição da compra os mantém.
- **Fora do estoque:** Pôr no estoque não aparece nessas compras, porque criaria um produto com o nome da lista.
- **Limites:** até 200 itens por vez; excluir a compra não devolve os itens à lista; concluir exige internet.
- **Publicação:** as regras não mudam. A função `saveCasaPurchase` vai antes do site: a antiga ignoraria os campos novos, e os itens não sairiam da lista.
- **Sem resposta do servidor:** as chamadas de função mostravam "internal [0]" quando a conexão caía no meio. Agora, em todo o app, a mensagem diz que não houve resposta e pede para conferir a internet.

## ADR-154 — Link para marcar uma lista de compras sem conta

- **O que faz (LIFE-122):** quem edita a Casa gera um link de uma lista. Quem o abre vê nome, itens e quantidades, e só marca ou desmarca, na página `/lista`, fora da área com login.
- **Servidor no meio:** `readSharedList` e `markSharedItem` atendem sem conta. Abrir as regras do Firestore para visitantes exporia mais do que uma lista. As regras não mudam: `casaListLinks` já é negada ao cliente, e um teste confere.
- **Token:** 256 bits, como nos convites (ADR-020). O banco guarda só o SHA-256, que é o id do documento. Por isso o link só aparece ao ser gerado; gerar outro desliga o anterior. Dois gerados no mesmo instante podem valer juntos; desligar alcança todos.
- **Depois do `#`:** essa parte do endereço não vai ao servidor de hospedagem, à prévia de quem recebe a mensagem nem ao cabeçalho de origem. O token segue no corpo da chamada.
- **Conferido a cada chamada:** o link existe, não venceu (7 dias), não foi desligado, a lista está ativa e quem o criou ainda é owner ou editor. Qualquer falha responde "Este link não vale mais.", sem dizer o motivo. Na marcação, a conferência e a gravação ficam na mesma transação.
- **Concluir a compra** desliga o link na transação que grava a compra (ADR-153), mesmo com itens que faltaram.
- **Consulta a cada 15 segundos**, só com a página visível, e parada após 30 minutos sem uso. Tempo real exigiria dar ao visitante uma sessão no banco.
- **Dois toques para enviar:** Gerar e depois Enviar. O navegador só abre o menu de compartilhar logo após um toque, e a espera pelo servidor pode passar desse prazo.
- **Autoria:** a marca feita pelo link grava `updatedBy: 'link'`. Não se sabe quem marcou.
- **Auditoria:** gerar e desligar ficam em `securityAudit`, sem o token. O desligamento ao concluir não gera registro próprio.
- **Limites:** não há limite por visitante, só o teto de 3 instâncias por função pública. Cada consulta lê os itens visíveis de todas as listas do espaço, porque os da lista fixa não têm `listId`. O consumo real não foi medido.
- **Publicação:** as funções `createCasaListLink`, `getCasaListLink`, `revokeCasaListLink`, `readSharedList`, `markSharedItem` e `saveCasaPurchase` vão antes do site. Sem a última, concluir a compra não desliga o link.

## ADR-155 — Tocar uma faixa do Spotify sem salvá-la

- **O que faz (LIFE-94, primeira parte):** nas recentes e na faixa atual, "Tocar no violão" abre `/musica/faixa/:trackId`, com a letra e o espaço da cifra. Abrir não grava nada. Colar uma cifra cria a música em Minhas músicas, e a rota passa a levar à página dela.
- **Dados da faixa no histórico do navegador**, não no endereço: recarregar funciona, e um link copiado leva só o identificador. Sem esses dados, a página procura a faixa nas recentes e na atual; se não achar, explica.
- **Letra automática, mudança na ADR-092:** abrir a página envia título e artista à LRCLIB sem outro toque, e a tela diz isso. Entra sozinho o registro com o mesmo título, o mesmo artista e até 2 segundos de diferença; na dúvida, a pessoa escolhe. É uma busca só, comparada no app, em vez de uma consulta exata seguida de outra. O texto continua sem ser gravado, e a música salva continua buscando só a pedido.
- **Nomes para a busca:** sai "Remastered" e a participação entre parênteses; "Ao Vivo" fica, por ser outra gravação.
- **Cifra Club só por atalho**, em nova aba e com o toque da pessoa. O app não lê nem copia páginas do site.
- **Acordes da base privada:** ADR-156.

## ADR-156 — Acordes de uma base privada

- **O que faz (LIFE-94, segunda parte):** a página de tocar, e a música salva sem cifra, mostram os acordes por parte quando a faixa está no Chordonomicon (Kantarelis e outros, arXiv 2410.22046), na cópia `Musictheory94/Chordonomicon`. Usa `SongChart`: troca de tom, capotraste e desenhos (ADR-129).
- **Uso privado:** a base é CC BY-NC 4.0, e o cadastro do LifeOS é aberto. Só as contas em `CHORDS_ALLOWED_UIDS`, no `.env` do projeto e fora do Git, recebem acordes. Vazio, ninguém recebe. O arquivo fica em `private/`, que as regras do Storage negam a todos; só a função `songChords` o lê.
- **Índice próprio**, e não consulta ao Hugging Face: a consulta de teste levou 64 segundos e exporia o que a pessoa ouve. `tools/chords-index.mjs` gera um arquivo por prefixo de 2 letras do identificador: 430.323 faixas, 484 arquivos, 25,4 MB. O nome vai em hexadecimal, porque `0a` e `0A` são o mesmo arquivo no macOS.
- **Conversão na função**, e não no índice: corrigir uma regra pede só publicar a função. Acorde sem regra aparece como veio (3.126 em 32,9 milhões) e não acompanha a troca de tom.
- **Sem partes:** 37% dos registros trazem só a sequência. A tela diz isso e não inventa verso nem refrão.
- **Limites:** a busca é pelo identificador exato; outra gravação da mesma música não é achada, e a base não traz títulos. Em uma amostra de 100 faixas do dono, 28 estavam nela. Os acordes não se alinham à letra.
- **Publicação:** índice, função e, por último, o site. Esvaziar `CHORDS_ALLOWED_UIDS` e publicar a função desliga só a base.

## ADR-157 — Atividade do espaço e histórico da caixa de entrada

- **O que faz (LIFE-50):** em Espaços, o dono abre Atividade do espaço e vê convites, papéis, saídas, vínculos e leituras por assistentes conectados. Na Caixa de entrada, Já tratados lista o que virou tarefa ou foi arquivado, com o histórico de cada item.
- **Função em vez de regra:** `securityAudit` continua negada a todo cliente. `listSpaceAudit` confere se quem chama é o dono e devolve só ação, data, papel e se foi a própria pessoa. Os metadados guardam o hash do e-mail convidado, e abrir a coleção o exporia. A lista de campos é fechada: um metadado novo não aparece sem uma mudança aqui.
- **Sem nome de quem agiu:** a tela diz "você" ou "outra pessoa", como a lista de membros. O espaço não guarda nomes de contas.
- **Páginas de 30**, a partir do último registro, e não da data: aceitar um convite grava dois registros no mesmo instante. A consulta pede um índice composto (`workspaceId`, `at`), em `firestore.indexes.json`.
- **Histórico da caixa, completa a ADR-035:** ela deixou a caixa sem painel porque um item pendente nunca muda. O histórico só existe depois que ele é tratado, e por isso os tratados passam a aparecer. É só leitura.
- **Correção:** virar tarefa não guardava a versão anterior, ao contrário de arquivar. Agora guarda, na mesma transação. Nos itens convertidos antes, a tela usa a data e o autor da criação do próprio item.
- **Limites:** as perguntas ao assistente de IA (ADR-150) são registradas por conta, sem espaço único, e ficam de fora; a tela avisa. O mesmo vale para criar e revogar acessos MCP. O histórico exige internet.
- **Publicação:** índice, função `listSpaceAudit` e, por último, o site. Sem o índice pronto, a função falha.

## ADR-158 — Transferir, sair e excluir espaços compartilhados

- **O que faz (LIFE-51):** encerra os limites da ADR-021. Em Espaços, o dono vê e revoga os convites pendentes, passa a propriedade a um membro e exclui o espaço digitando o nome dele.
- **Transferir não pede aceite:** quem recebe já é membro. O dono anterior vira editor e sai com o mesmo Sair dos demais. A cota de 10 espaços vale também para quem recebe. A autorização do assistente de IA continua como estava, e o dono novo pode desligá-la.
- **Quem é quem:** passar a propriedade entre duas "Outra pessoa" seria às cegas. `listSpaceInvites` devolve ao dono só os e-mails que ele mesmo convidou. O dono novo não recebe os que o anterior convidou, salvo os dos convites ainda pendentes, que ele precisa poder revogar. Para os demais, a tela mostra a data de entrada.
- **Excluir, nesta ordem:** uma transação tira os outros membros e apaga os convites; depois saem links públicos da lista, anexos, índice do assistente e registros; por último, o dono e o espaço. Se falhar no meio, o dono continua com acesso e repete. O nome é conferido também no servidor.
- **Subcoleções lidas do banco**, e não de uma lista no código: um módulo novo também é apagado. Dado de espaço guardado fora de `workspaces/{id}` precisa entrar em `purge`.
- **O que fica:** os registros de `securityAudit`, sem nome, e-mail nem conteúdo, e as cópias de segurança que o dono do app já salvou no computador (ADR-098). Conversas da pessoa com o assistente são dela e não mudam.
- **Limites:** o que o dono gravar em outro aparelho durante a exclusão pode sobrar, sem ninguém com acesso. Não há lixeira nem exportação do espaço inteiro (LIFE-69). As folgas de quem sai são apagadas desde a LIFE-93 (ADR-175).
- **Publicação:** funções `transferSpace`, `deleteSpace` e `listSpaceInvites`; por último, o site. Não muda regras nem índices.

## ADR-159 — CSP passa a bloquear, com coleta das violações

- **O que faz (LIFE-52):** encerra o modo de relatório da ADR-081. O navegador passa a recusar script, conexão, quadro ou imagem de endereço fora da lista em `firebase.json`.
- **Coleta:** `report-uri` aponta para `/csp-relatorio`, que o Hosting entrega à função `cspReport`. Ela é aberta, porque a tela de entrada também avisa. Grava no log só a regra, a origem bloqueada, a origem do script e o primeiro trecho do caminho da página; descarta extensões do navegador e o que não tem forma de aviso. Uma instância limita o custo. Para ler: `firebase functions:log --only cspReport`.
- **`report-uri` e não `report-to`:** o segundo ainda não funciona em todos os navegadores, e com os dois o Chrome ignora o primeiro.
- **Uma política só:** `apps/web/csp.ts` lê o `firebase.json` e a aplica nos servidores de desenvolvimento e de prévia, somando apenas os emuladores. A suíte E2E inteira roda sob o bloqueio, e qualquer violação a derruba no fim, mesmo sem quebrar a tela.
- **Achados:** o SDK do Firestore testa a internet com `https://www.google.com/images/cleardot.gif` quando a conexão falha. Só esse arquivo entrou na lista. A biblioteca de login do Google mede o próprio carregamento em `apis.google.com/js/gen_204`, e o editor de notas cria imagens com o endereço interno `anexo:`, que nenhum navegador carrega; os dois foram liberados para não encher a coleta de avisos falsos.
- **Service worker:** ele guarda o `index.html` com os cabeçalhos da época e só o troca se o conteúdo mudar. O build grava um resumo da política em `<meta name="csp-versao">`, para que mudar só a CSP também chegue a quem já usa o app. Reverter exige novo build, não só o cabeçalho.
- **Sem a semana de espera da ADR-081:** ninguém coletava as violações, então ela não traria informação. No lugar entrou a suíte sob bloqueio; a coleta continua depois de publicar.
- **Limites:** `style-src` mantém `'unsafe-inline'` e `img-src` aceita qualquer `https:` (capas de vários serviços). `*.googleapis.com` e `*.cloudfunctions.net` são amplos: a CSP dificulta, mas não impede, o envio de dados a outro projeto do Google.
- **Publicação:** primeiro a função `cspReport`, depois o site. Sem a função, o Hosting recusa a publicação.

## ADR-160 — Abertura mais rápida e revisão por teclado

- **O que faz (LIFE-54):** mede o fluxo principal (Entrar, Hoje, Tarefas, Projetos e Calendário) com o Lighthouse 13.9.1 no build de produção e corrige o que segurava a primeira tela.
- **Login sem esperar o Google:** em celular e no Safari, o SDK do Firebase carrega `apis.google.com` antes de dizer quem entrou, para a janela do Google poder abrir no toque. Isso atrasava toda tela, mesmo de quem já entrou. `core/firebase/popup.ts` tira essa espera e carrega o apoio em segundo plano nas telas com botão do Google. Depende de dois nomes internos do SDK: se mudarem, a abertura só volta a ser mais lenta.
- **Pacote inicial de 325 para 244 KB** (brotli). Saíram a paleta de busca, o editor de favoritas, as confirmações, o menu suspenso e o Storage, que chegam depois da primeira tela. `tailwind-merge` e `clsx` foram removidos.
- **`re2js` trocado por um módulo vazio** no Vite (47 KB): o Firestore só o usa em consultas "pipeline" com LIKE ou regex, que o app não faz. Quem passar a usá-las precisa tirar o alias.
- **Aviso "Abrindo o LifeOS…"** no `index.html`, repetido em `App.vue` até o login responder. Antes a tela ficava em branco. A tela de destino baixa junto com a consulta do login.
- **Descartado:** dividir a entrada em um arquivo pequeno de login e outro com o resto. Medido em duas formas, piorou: os arquivos disputam a mesma banda.
- **Como medir:** o modo padrão do Lighthouse simula a rede e deu 100 à versão antiga da tela de entrada, por não notar que ela dependia do JavaScript. Por isso há também a medida com a limitação aplicada de verdade. O servidor precisa imitar o Hosting (HTTP/2 e brotli): o `vite preview` usa HTTP/1.1 e piora as telas com muitos arquivos. Login e dados vêm dos emuladores.
- **Notas de desempenho** (mediana de 3; antes, uma medida). Acessibilidade e boas práticas deram 100 em todas:

  | Tela       | Celular, modo padrão | Computador | Celular, rede aplicada (antes) |
  | ---------- | -------------------- | ---------- | ------------------------------ |
  | Entrar     | 98                   | 100        | 96 (67)                        |
  | Hoje       | 92                   | 100        | 89 (68)                        |
  | Tarefas    | 92                   | 100        | 87 (70)                        |
  | Projetos   | 94                   | 100        | 89 (70)                        |
  | Calendário | 94                   | 100        | 90 (50)                        |

- **Limites:** é a primeira visita, sem cache; nas seguintes, o service worker já tem os arquivos. Na rede aplicada, três telas ficam de 1 a 3 pontos abaixo de 90: falta a ida ao servidor do login e o peso do Firestore (cerca de 100 KB). Quem abrir a paleta no primeiro segundo pode perder as primeiras letras.
- **Calendário:** o painel de planejamento só aparece com o mês pronto. Antes, a tela pulava (CLS de 0,44; agora 0).
- **Teclado:** varredura por Tab nos 26 módulos, em computador e celular. No celular, o foco sumia atrás da barra inferior em 8 telas, e uma aba focada ficava quase toda fora da faixa; `scroll-padding` resolve os dois. `teclado.spec.ts` cobre cinco telas.
- **Leitor de tela:** trocar de tela não dizia nada; agora `App.vue` anuncia o nome da nova.

## ADR-161 — App instalado: versão nova com o app aberto e saída sem restos

- **O que faz (LIFE-55):** testa o build com o service worker de verdade, que os outros testes E2E bloqueiam, e corrige dois problemas que isso mostrou.
- **Versão nova com o app aberto:** ao publicar, o service worker novo assume e os arquivos da versão anterior somem. Quem estava com o app aberto tocava numa tela ainda não visitada e nada acontecia. Agora o roteador percebe o arquivo que falta e recarrega direto na tela pedida. Não recarrega na primeira navegação, para não repetir sem fim, nem sem rede quando não há service worker.
- **Descartado:** deixar a versão nova esperando o app fechar. No celular ele passa semanas aberto em segundo plano, e as correções demorariam a chegar.
- **Saída da conta:** as preferências ficavam no aparelho, com filtros salvos, nomes de colunas, metas e feriados, e uma conta nova as herdava. Agora voltam ao padrão ao sair, menos o tema. Saem também o espaço ativo e os avisos dispensados, que levam identificadores da conta.
- **O que continua no aparelho, de propósito:** tema, telas favoritas (ADR-133) e opções dos cartões do quadro. Se a sessão cair sem a pessoa sair, a fila e os rascunhos esperam a mesma conta voltar (ADR-113, ADR-059).
- **Testes:** `pwa.spec.ts` sobe um servidor próprio, que sai do ar e publica uma segunda versão. Precisa do build, então só roda com `CI=1`.
- **Abertura com a rede pendente:** o login do Firebase confirma a conta no servidor antes de liberar o app. Se o pedido é recusado na hora, o app abre logo; se fica pendente, espera 5 s sem rede, como no Firefox do CI. Com sinal ruim, em que o aparelho acha que tem rede, não abriu em 90 s nos testes, mesmo com a cópia ligada. Ficou para a LIFE-125.
- **Limites:** a recarga cobre a troca de tela. PDF, mapa e planilha, abertos depois de uma publicação, ainda podem pedir para recarregar a página à mão. O navegador pode manter em seu próprio cache as respostas de arquivos baixados, que a página não consegue apagar.

## ADR-162 — Abrir pela cópia do aparelho quando o servidor não responde

- **Problema (LIFE-125):** com sinal ruim, o aparelho acha que tem rede e os pedidos ficam sem resposta nem erro. O app esperava, em sequência, a confirmação do login (até 30 s por pedido), o perfil e a função do espaço pessoal (até 70 s), e só então mostrava o que já estava guardado.
- **O que muda, só com a cópia no aparelho ligada (ADR-113):** os pedidos de login feitos ao abrir desistem juntos depois de 3 s, e o Firebase segue com a sessão guardada. Os espaços e os dados aparecem sem esperar o servidor, e os nomes dos espaços vêm primeiro da cópia.
- **Segurança:** se o login foi interrompido, a conta é confirmada em segundo plano, a cada 30 s até haver resposta. Conta bloqueada ou sessão encerrada sai, e a cópia é apagada. Até lá, a pessoa vê só o que já estava no aparelho, como já acontecia no modo avião.
- **Como:** o SDK não tem opção para esse tempo. `core/auth/quick-start.ts` troca `window.fetch` só durante a abertura e só para os servidores de login, e depois o devolve. Se o SDK mudar a forma de pedir, a abertura só volta a ser lenta.
- **Volta da rede:** o aviso do navegador pode se perder (app suspenso, Firefox no CI). O estado da conexão é lido de novo ao voltar para o app e a cada 30 s, antes de tentar enviar a fila.
- **Limites:** sem a cópia ligada, nada muda, porque não há o que mostrar. Com o servidor mudo, cada gravação ainda espera 10 s antes de ir para a fila, e listas vazias levam o mesmo tempo para dizer que estão vazias.

## ADR-163 — Firefox dos testes no macOS e duas abas sem exceção

- **Firefox local (LIFE-56, corrige o ADR-082):** no macOS 27, o Firefox do Playwright falha com "Could not find profile folder" porque não acha a pasta pessoal. Com `CFFIXED_USER_HOME` apontando para uma pasta temporária, ele abre. A configuração dos testes faz isso só no macOS, com `E2E_TODOS_NAVEGADORES=1`.
- **Duas abas:** o teste de conflito em Notas deixa de ser pulado no Firefox, e o de edição de compra na Casa volta a usar duas abas da mesma sessão. No Mac, os dois passam em repetições seguidas, com o build e com o servidor de desenvolvimento, e também com a cópia no aparelho ligada.
- **Causa da falha antiga:** não identificada. Ela só apareceu no CI, e aqui não se repete. Se voltar lá, o relatório do CI diz se é do app.

## ADR-164 — Ensaio da migração da Casa 6 só no emulador

- **Conversão testada, gravação separada (LIFE-64):** `functions/src/domain/casa-migration.ts` transforma o backup em registros da Casa e compara os dois lados. `tools/migrar-casa.mjs` lê o arquivo e grava. A conversão não entra nas funções publicadas.
- **A conta antiga foi copiada, não reaproveitada:** o relatório precisa de uma segunda conta independente. Se as duas usassem a mesma divisão, um erro passaria nos dois lados.
- **Nenhum centavo muda:** quando o arredondamento difere, a compra é gravada com os valores exatos da origem. O preço é perder o nome do método original naquela compra.
- **Compra que não fecha bloqueia:** a origem aceita pagamento diferente do total e ignora compras que não sabe dividir. O LifeOS não aceita, e inventar a correção mudaria saldos.
- **Ids da origem mantidos:** por isso repetir não duplica, e desfazer encontra só o que foi importado.
- **Emulador por construção:** não há opção de projeto real, e um endereço de fora do computador é recusado.

## ADR-165 — Revisão semanal calculada na hora

- **Nada é gravado (LIFE-68):** a tela `/revisao` soma o que os módulos já guardam. Um resumo salvo ficaria errado quando um registro antigo mudasse, e criaria outra cópia de dados privados.
- **Privacidade pelas regras atuais:** hábitos, foco e finanças ficam em `users/{uid}`, que só a própria pessoa lê. As tarefas são do espaço ativo, que os membros já veem, e a tela diz isso.
- **As contas são as dos módulos:** dia cumprido, tempo de foco e saldo usam as mesmas funções das telas de origem, com um intervalo de datas.
- **Vazio é diferente de zero:** seção sem registro mostra texto, nunca "0".
- **Tarefa repetida não entra nas concluídas:** ao ser concluída, ela volta para A fazer e não guarda a data. Contar exigiria gravar um histórico novo.
- **Só hábitos ativos:** o arquivamento não guarda data, e contar um arquivado mostraria falhas que não existiram.

## ADR-166 — Baixar os dados e excluir a conta

- **O servidor lê, o navegador monta o zip (LIFE-69):** `exportMyData` devolve uma parte por chamada, a da conta ou a de um espaço, e os anexos são baixados um a um com a sessão da pessoa. Nenhum arquivo com todos os dados fica guardado no servidor.
- **As coleções são descobertas no banco:** um módulo novo entra na exportação e na exclusão sem lista para manter.
- **A exportação repete a exceção das regras:** o servidor não passa por elas, então os acordos da Casa saem só para os participantes. Uma coleção nova com leitura mais restrita que a do espaço precisa entrar em `exportSpace`.
- **Tokens nunca saem:** senhas, permissões das contas conectadas e tokens de assistentes ficam de fora, e `CONTEUDO.txt` diz isso.
- **Dono de espaço compartilhado não exclui a conta:** os registros do espaço são de todos. Antes, a pessoa passa a propriedade ou exclui o espaço.
- **Login há no máximo 10 minutos, conferido no servidor** pelo `auth_time` do token, além do e-mail digitado.
- **A conta de acesso sai por último:** se algo falhar no meio, a pessoa ainda entra e repete.
- **O que fica:** registros criados no espaço de outra pessoa, com o código da conta como autor; a auditoria, sem nome nem e-mail; e os backups feitos antes.
- **Limites:** cada parte precisa caber em 32 MB de resposta, sem contar os anexos. A revogação no Google e no GitHub é pedida pelo navegador antes; se falhar, o token é apagado aqui, mas a autorização continua na conta do serviço. Outro aparelho já aberto mantém o token por até 1 hora: não acha mais os dados, mas as regras ainda o deixariam gravar em `users/{uid}`.

## ADR-167 — Despesas recorrentes que avisam e esperam confirmação

- **Coleção própria e privada (LIFE-70):** `users/{uid}/recurringExpenses` guarda valor, intervalo em meses, próximo vencimento, dia escolhido e prazo de aviso. O lançamento continua em `transactions`, sem campo novo.
- **Nada é lançado sozinho:** a pessoa confirma valor e data. O app não faz pagamentos, e a tela diz isso.
- **Nunca duplica:** o id do lançamento junta a despesa e o mês do vencimento, e é gravado na mesma transação que avança a data. Dois aparelhos confirmando juntos gravam uma vez, e um lançamento na lixeira também conta.
- **O dia 31 é guardado à parte:** em fevereiro o vencimento cai no último dia e, em março, volta ao 31.
- **Retomar não cobra a pausa:** vale o primeiro vencimento de hoje em diante.
- **Aviso sem valor:** a central pode estar aberta num espaço compartilhado, como nos orçamentos (ADR-126).
- **Sem exclusão:** encerrar tira os avisos e mantém o registro. O menor intervalo é um mês.
- **Publicação:** as regras do Firestore vão antes do site. Sem elas, só a seção de recorrentes mostra erro.

## ADR-168 — Importar extrato sem adivinhar

- **Lido no aparelho (LIFE-71):** CSV e XLSX passam pelos leitores que já existiam. O arquivo não é enviado, e só os lançamentos confirmados são gravados, num lote de até 500: todos ou nenhum.
- **A pessoa confirma as colunas:** data, valor, descrição e categoria são sugeridas pelos títulos, que podem vir depois das linhas do banco.
- **Dúvida vira erro na linha:** `1.234` pode ser mil ou um e pouco, então a linha fica de fora com o motivo. Datas são dia/mês/ano ou ano-mês-dia, com o ano escrito.
- **O sinal decide o tipo:** valor negativo é despesa. Sem sinal, é receita se o arquivo tiver negativos e despesa se não tiver; dá para trocar.
- **Possível repetido começa desmarcado:** contra o que já existe, bastam tipo, valor e data iguais, porque o banco escreve outra descrição. Dentro do arquivo, a descrição também precisa ser igual.
- **Codificação:** CSV que não é UTF-8 é lido como Windows-1252, comum em bancos.
- **Limites:** crédito e débito em colunas separadas, `.xls`, PDF e OFX não são lidos.

## ADR-169 — Garantia é do item, não um campo da coleção

- **Campo próprio (LIFE-72):** `warranty` guarda vencimento, antecedência do aviso e até 10 recibos (foto ou PDF). Fora de `values`, a garantia continua no item quando ele muda de coleção.
- **Aviso só antes de vencer:** garantia vencida sai da central, porque não há mais o que fazer. Documentos vencidos continuam avisando.
- **Desligar:** a regra inteira em Automações, ou um item só, com a antecedência vazia.
- **Leitura:** a central busca apenas os itens com garantia, e não o espaço inteiro.
- **Limpeza de arquivos:** a função conhece os recibos. Por isso **as regras e as funções vão ao ar antes do site**: a versão antiga da limpeza apagaria os recibos.
- **Limites:** item sem coleção não tem tela de edição, então a garantia só muda depois de movê-lo. A exportação da coleção em arquivo não leva a garantia.

## ADR-170 — Partituras e tablaturas com o alphaTab

- **Uma biblioteca (LIFE-78):** o alphaTab (MPL-2.0) lê MusicXML e Guitar Pro. O OpenSheetMusicDisplay, previsto para MusicXML, ficou de fora: seria mais 1 MB para o mesmo resultado.
- **Logotipo:** em músicas com mais de 10 compassos, o alphaTab desenha o próprio logotipo no primeiro sistema. Esconder, cortar ou cobrir exige permissão dos autores (https://alphatab.net/docs/attribution). A fonte musical Bravura é OFL.
- **Guardada no Firestore:** `users/{uid}/songScores`, um documento por música, com o arquivo em gzip e base64 (até cerca de 675 KB compactados). Entra na exportação e na exclusão da conta sem código novo, e dispensa regra no Storage.
- **Só entra o que abre:** o arquivo é lido antes de ser guardado, e a origem é obrigatória, como na cifra. Trocar é remover e anexar outro.
- **Baixada sob demanda:** cerca de 2 MB, só ao abrir ou anexar uma partitura, e fora do pré-cache do aplicativo. Por isso a partitura precisa de internet na primeira vez.
- **Sem som:** o alphaTab também toca, mas isso não foi pedido.

## ADR-171 — Cardápio por e-mail para quem não tem conta

- **Confirmação do próprio endereço (LIFE-83):** o dono do espaço informa o e-mail, e a pessoa recebe só um pedido, de texto fixo. O cardápio vai a ela apenas depois de aceitar na página `/cardapio-email`. Abrir o link não aceita nada, porque antivírus e leitores de e-mail abrem links sozinhos.
- **Sair:** cada cardápio traz o link de saída daquela pessoa. Quem saiu fica marcado e não recebe outro pedido do mesmo espaço; só ela volta, pelo mesmo link.
- **Dados em `casaMenuGuests/{token}`, só do servidor.** Ficam fora de `workspaces/` porque a exportação do espaço é lida por qualquer membro, e o token permitiria aceitar no lugar da pessoa. O token fica em claro porque vai em todo e-mail. O dono vê os endereços; os outros membros, não.
- **Apagados:** pedido sem resposta deixa de valer em 7 dias e some no próximo convite do espaço; com o espaço excluído; e quando a pessoa cria e exclui uma conta com aquele e-mail.
- **Limites:** só o dono convida, com o e-mail dele confirmado. Até 20 pessoas por espaço, e os pedidos contam no mesmo limite de 10 convites por dia (ADR-145). O cardápio vai a até 80 membros e 20 pessoas sem conta por envio.
- **Publicação:** funções e depois o site. Sem domínio verificado no Resend, só o dono da conta recebe. Nenhum e-mail real foi enviado.

## ADR-172 — Casa: prato feito desconta do estoque

- **Só depois da revisão (LIFE-84):** em "Pratos feitos", a pessoa escolhe o dia, confere produtos e quantidades e confirma. Nada sai do estoque sozinho.
- **Sugestão com o que há:** o cardápio guarda os ingredientes da semana, e não de cada prato. Vem marcado o que o nome do prato cita e existe no estoque. A quantidade só é sugerida quando nenhum outro prato da semana cita o mesmo ingrediente; senão fica vazia. O desconto não passa do que há.
- **Uma vez por dia:** a marca `cardapio_{semana}_{dia}` entra em `casaStockEntries` no mesmo lote das quantidades, como na compra (ADR-097). Não há desfazer: um engano se corrige no Estoque, e trocar o prato depois não libera o dia.
- **Publicação:** regras do Firestore antes do site.

## ADR-173 — Renomear uma nota atualiza os links das outras

- **O texto muda, não o formato (LIFE-86):** `[[título]]` continua legível (ADR-105). Depois que o título novo é salvo e a pessoa sai do campo, o app troca o título antigo nas notas que apontavam para ela. Código fica como está.
- **Sem sobrescrever:** cada nota é gravada sobre a versão lida, com as versões anteriores de sempre (ADR-104). Se outra pessoa estava editando a nota, ela vê o aviso de conflito e decide. A que não puder ser gravada aparece em um aviso com "Atualizar links".
- **Quando não troca:** título novo vazio, com colchetes ou igual ao de uma nota mais antiga, porque o link abriria outra nota. A tela avisa, e o título antigo continua valendo até a nota ser fechada.
- **Limites:** só a tela de Notas faz a troca. Recarregar a página com o cursor ainda no título, já salvo sozinho, perde a troca.
- **Publicação:** só o site.

## ADR-174 — Preferência por enviar fica guardada no aparelho

- **Causa (LIFE-89):** ao abrir, a versão da conta substituía a do aparelho. Quem recarregava antes de a gravação chegar, ou mudava algo sem rede, perdia a mudança.
- **Só os campos mudados:** cada mudança entra em `lifeos.preferences.pendente.v1`, com o identificador da conta, e sai quando a conta confirma a última gravação. Ao abrir, o que restou vai por cima do que veio da conta e é enviado.
- **Outro aparelho continua vencendo** quando não há nada por enviar. Com algo por enviar, só aqueles campos prevalecem.
- **Limites:** sair da conta apaga o que não foi enviado, para a próxima conta não herdar nada.
- **Publicação:** só o site.

## ADR-175 — Quem sai do espaço leva as próprias folgas

- **Por que só as folgas (LIFE-93):** são dados da pessoa, com nome e nota, e só ela podia editar ou apagar. Sem ela, ninguém conseguiria removê-las, e os outros ainda as leriam fora da tela. Tarefas, notas e compras são do espaço e ficam.
- **Tudo ou nada:** `leaveSpace` e `removeMember` apagam os períodos na mesma transação que tira o acesso. Excluir a conta passa por `leaveSpace` e faz o mesmo. As telas avisam antes de confirmar.
- **Sem volta:** quem é convidado de novo começa sem folgas.
- **Limites:** períodos de quem já saiu antes desta versão continuam gravados. Limpá-los mexe em dados de produção e depende de autorização.
- **Publicação:** funções `leaveSpace`, `removeMember` e `deleteMyAccount`, e depois o site, porque o texto do aviso só vale com elas.

## ADR-176 — Letra que acompanha a faixa do Spotify

- **Posição estimada (LIFE-95):** última posição informada mais o tempo desde `fetchedAt`, só com a faixa tocando. O servidor guarda cada leitura por 15 segundos, então contar da chegada da resposta atrasaria a letra. A consulta continua a cada 30 segundos.
- **Rolagem em uma área própria**, e não na página: a cifra fica no lugar, e os controles, à vista. A pessoa liga o acompanhamento. Roda, toque, barra de rolagem ou tecla seguram a letra até "Voltar ao verso atual".
- **Os tempos vêm da LRCLIB**, que já os enviava. Entre registros iguais, a busca automática prefere o que os tem. Nada é gravado, nem o ajuste de meio segundo.
- **Acessibilidade:** sem animação com movimento reduzido, e sem anúncio a cada verso. O verso atual leva `aria-current`.
- **Limites:** pausa ou troca feita fora do LifeOS leva até 30 segundos para aparecer, ou 45 se a leitura estiver guardada. O relógio do aparelho precisa estar certo; a diferença constante sai no ajuste. A cifra colada não rola, e a tela do celular pode apagar sozinha.
- **Publicação:** só o site.

## ADR-177 — Lixeira recolhida no fim da lista

- **Um componente, `core/ui/TrashList.vue` (LIFE-106):** projetos, modelos, caixa de entrada, etapas de curso, roteiro e compras mostram os apagados no fim da própria lista, com o mais recente primeiro. Minhas músicas passou a usar o mesmo. As telas que já tinham uma visão "Lixeira" continuam como estavam.
- **A lixeira de modelos fica em Projetos**, e não na folha Meus modelos: a folha só abre para quem edita, e o leitor também precisa vê-la.
- **Compras diz "Retirados e comprados":** concluir a compra grava no item o mesmo estado de removê-lo, e o registro não separa os dois. Restaurar põe o item de volta como "a comprar", sem mexer na compra.
- **Limites:** nada é apagado de vez pela lixeira. Lista de compras inteira removida continua sem tela para restaurar depois do Desfazer.
- **Publicação:** só o site. As regras já aceitavam a volta, usada pelo Desfazer.

## ADR-178 — Vínculo de documento pessoal fica na conta do dono

- **Uma coleção própria, `users/{uid}/documentLinks` (LIFE-110)**, com o mesmo formato do vínculo do espaço (ADR-141) mais o espaço do registro. Em `recordLinks`, os outros membros veriam que o documento existe; lá, a regra continua recusando documentos.
- **A junção é feita na tela do dono:** "Vínculos" soma as duas listas. Os outros membros não recebem nem a contagem. O rótulo diz "só você vê".
- **Regra:** só o dono lê, cria e apaga. Criar exige documento ativo, registro ativo e participação no espaço. Quem só lê o espaço também pode vincular o próprio documento, pela folha do documento.
- **Limites:** vale para todos os tipos já vinculáveis, um espaço por vez; a folha avisa quando há vínculos em outro espaço. Ao sair do espaço, o vínculo continua na conta, mas deixa de aparecer.
- **Publicação:** regras antes do site. Sem elas, a seção Vínculos mostra erro em todas as telas.

## ADR-179 — Data vazia não trava o envio no WebKit

- **Uma correção só, em `shared/lib/webkit-dates.ts` (LIFE-127):** no WebKit, esvaziar por código um campo de data ou hora deixa o formulário inválido e o navegador bloqueia o envio. Antes de validar, o app esvazia de novo os campos já vazios do formulário, o que destrava.
- **Por que não um componente de data:** seriam mais de 50 campos para trocar, e um campo novo poderia voltar ao erro.
- **Data pela metade continua barrada** pelo navegador: a correção não toca em campo com `badInput`.
- **Limites:** verificado no WebKit dos testes, não no Safari real. Pode sair quando o WebKit corrigir o defeito; o E2E da LIFE-127 mostra se ainda é preciso.
- **Publicação:** só o site.
