# Status de implementação

Documento para retomar o trabalho sem refazer nada. Atualize a cada entrega.

**Última atualização:** 2026-12-18 · **Fase atual:** 6 (família e planejamento), parcial: finanças pessoais (ADR-054). Fase 5 (evolução e carreira) parcial: hábitos (ADR-045), foco (ADR-046), rotas de retorno das conexões (ADR-047), candidaturas (ADR-048), histórico de escuta pelo ListenBrainz (ADR-050), prática de leitura e violão (ADR-051) e página de Música com histórico por páginas (ADR-052) e entrevistas de candidaturas (ADR-053). Fase 4 parcial (ADR-041 a ADR-044 e anexos em coleções, ADR-063) · **Próximo passo:** continuar a seção 4 (cadastro por foto, lista e galeria), ou divisão de despesas em espaços compartilhados (Fase 6). Habilitar o Storage e escolher a biblioteca de XLSX dependem de decisão do usuário. Site publicado em https://life-os-c856a.web.app (2026-12-18), com as funções e as regras atuais.

## O que existe hoje

Aplicação web com contas, em modo de desenvolvimento sobre os emuladores do Firebase. Você consegue:

- **Entrar ou criar conta** com e-mail e senha (confirmação e recuperação de senha) ou Google (popup). Apple aparece desativado, com explicação. Rotas da área logada redirecionam para `/entrar` e voltam ao destino após o login.
- **Espaço pessoal**: criado no primeiro login. Só você vê.
- **Espaços compartilhados**: criar um espaço, trocar o espaço ativo (seletor na sidebar), ver a lista de pessoas e seus papéis (dono, editor, leitor).
- **Convites**: o dono cria um convite por e-mail com papel editor ou leitor; o link é mostrado uma vez e pode ser revogado. O destinatário abre `/convite/<token>` depois de entrar com o mesmo e-mail e confirmado.
- **Conta** (em Configurações): vê o e-mail e o status de confirmação, reenvia a confirmação, liga o Google, define senha (se a conta foi criada só com Google), sai da conta e pode encerrar as sessões em todos os dispositivos. Contas nunca são fundidas automaticamente.
- Tudo que existia na Fase 0 segue igual: Hoje, navegação, paleta com Ctrl/Cmd+K, tema, preferências, PWA.

Preferências são salvas no `localStorage` e, com conta, em `users/{uid}/preferences/current`.

Sem Firebase configurado (`VITE_USE_FIREBASE_EMULATORS=false` e sem `VITE_FIREBASE_*`), o app abre sem login e mostra o aviso de contas indisponíveis (ADR-023).

## Fase 2 — o que existe agora

- **Caixa de entrada** (`/caixa-de-entrada`): captura de texto e link, processar em tarefa, arquivar, lixeira.
- **Tarefas** (`/tarefas`): Kanban com colunas configuráveis (nome, cor, ordem, ocultação e limite em andamento, ADR-060), arrastar entre colunas com mouse ou teclado e desfazer (ADR-061), mover por seletor, concluir/reabrir, busca sem acento, filtros de prioridade e projeto, prazo e estimativa, lixeira com restauração.
- **Cadastro por foto com sugestão** (LIFE-26, ADR-112): sugere a coleção de destino, com o motivo, e avisa quando o código de barras ou a foto já está em outro item. Nada é mesclado. Só o site muda. Fotos antigas só são comparadas pelo código. **Ainda não publicado.**
- **Busca em tudo** (LIFE-25, ADR-111): Ctrl/Cmd+K acha notas, tarefas, arquivos, documentos e itens do espaço ativo, com filtro por tipo, e abre o registro na tela dele. Só o site muda: não exige regras nem funções. **Ainda não publicado.**
- **Clique no editor de notas** (LIFE-87): apertar o botão do mouse logo abaixo da barra não rola mais a página, então o link `[[nota]]` abre no primeiro clique. **Ainda não publicado.**
- **Hábitos no Hoje** (LIFE-3, ADR-086): bloco "Hábitos de hoje" com check-in, valor e desfazer; pode ser ocultado, movido e alargado. Pausar continua em Hábitos. As regras passam a aceitar 9 blocos em `todayLayout`. **Publicar `firestore.rules` antes do hosting:** com as regras antigas, o site novo não consegue salvar nenhuma preferência na conta.
- **Capa, etiquetas e progresso nos cartões** (LIFE-8, ADR-093): cada tarefa aceita uma imagem de capa, até 5 etiquetas com nome e cor, e progresso por checklist ou porcentagem. Cada campo pode ser ocultado no quadro. A limpeza de anexos passa a poupar as capas. **Publicar regras e funções antes do hosting**: com a função antiga, a limpeza apagaria as capas.
- **Ordem dos cartões** (LIFE-9, ADR-094): o cartão é posto em qualquer lugar da coluna por mouse, toque, teclado ou pelo menu "Mover", com prévia do destino e desfazer. **Publicar as regras antes do hosting**: com as regras antigas, o arraste entre colunas é recusado.
- **Cifras e letras** (LIFE-76, ADR-092): em Música, "Minhas músicas" guarda cada música com a cifra colada pela pessoa (com origem, licença e troca de tom) e a letra escolhida na LRCLIB, que é buscada na hora e não fica gravada. Com o Spotify conectado e com controle, toca a faixa ligada à música. **Exige publicar regras e funções antes do hosting.** Reprodução não testada com conta real.
- **Editor visual de notas** (LIFE-10, ADR-095): títulos, listas, checklists, tabelas, links, código, citações e imagens, com o menu `/`. A nota continua em Markdown, e o que não foi editado volta igual. Modo Markdown a um clique. Limites: imagem enviada depende do Storage em produção; não testado em celular físico.
- **Novo design** (LIFE-7, ADR-091): Hoje, Notas e diário, Música e Tarefas seguem a folha pautada, com fonte de títulos própria, ícones com rótulo e contraste AA nos dois temas. No Kanban, o quadro sobe e as opções de exibição descem. A LIFE-23 (ADR-109) levou a mesma composição a todos os outros módulos; ela ainda **não foi publicada**.
- **Capas e foto do artista** (LIFE-6, ADR-090): na Música, os recentes do Spotify e o histórico e as faixas mais tocadas do ListenBrainz mostram a capa. A faixa atual mostra também a foto do artista. Sem imagem, aparece um símbolo com nome acessível, e cada parte diz a origem. **Exige publicar as funções**; com as antigas, o site funciona sem as imagens novas.
- **Morador vinculado à conta** (LIFE-73, ADR-089): na Casa, o dono marca "Sou eu" e convida os demais, já escolhendo quem são. Quem aceita o convite fica vinculado. A própria pessoa ou o dono desfaz, sem mudar compras, saldos nem acertos. **Exige publicar regras e funções antes do hosting.**
- **Espaço ativo no Hoje** (LIFE-22): a linha só aparece quando o seletor da barra lateral não está na tela (celular ou barra recolhida).
- **Contas conectadas** (LIFE-5, ADR-088): Configurações separa "Contas conectadas" de "Serviços disponíveis". Spotify, ListenBrainz e Discogs usam o mesmo cartão, com conta, última atualização e erro com a ação que resolve, também depois de recarregar. A lista de escutas saiu de Configurações: fica em Música. **Exige publicar as funções.** Em 2026-12-22, `firebase functions:list` não mostrava `spotifyPlayback`, `spotifyRecent`, `spotifyControl` nem `disconnectIntegration`: sem elas, o Spotify não lê e nenhuma conta desconecta em produção.
- **Despesas no Hoje** (LIFE-4, ADR-087): total do mês e três maiores categorias. Em espaço compartilhado, os valores ficam ocultos até "Mostrar valores"; trocar de espaço ou sair do Hoje oculta de novo. Usa o limite de 9 blocos da LIFE-3, sem outra mudança nas regras.
- **Preferências ao abrir a página** (corrigido na LIFE-3): mudanças feitas enquanto a conta carrega não se perdem mais nem apagam as outras preferências da conta.
- **Carregamento** (LIFE-2): `Skeleton.vue` em Hoje, Tarefas, Notas, Diário, Coleções, Documentos e Música, com rótulo para leitor de tela e sem animação em movimento reduzido. Listas só dizem que estão vazias depois da primeira resposta (`organization.loaded`). `Button` aceita `busy`: desabilita e mostra o indicador só no botão acionado. Caixa de entrada, Projetos, Calendário, Automações e Casa ainda mostram texto.
- **Descrição das tarefas** (LIFE-1): campo na criação e no cartão ou na lista (bloco "Descrição"), até 5000 caracteres com contagem, e uma linha truncada à vista. A chave de busca é cortada em 5000 caracteres, o limite das regras: texto além disso é salvo, mas não entra na busca. Código: `apps/web/src/modules/tasks/TaskDescription.vue`. Não precisou de regra nova.
- **Projetos** (`/projetos`): criar, status, prazo, progresso pelas tarefas concluídas, lixeira.
- **Calendário** (`/calendario`): grade mensal pelo prazo (segunda ou domingo, conforme a preferência), dia selecionado, criação de tarefa no dia e lista de tarefas sem prazo.
- **Tarefas**: Kanban com o quadro acima da dobra e colunas sem sobreposição em 1440 px (ADR-074). Além do Kanban, visões Lista, Tabela editável (título, coluna, prioridade e prazo na própria linha), Próximas (7 dias), Atrasadas, Aguardando e Backlog (ADR-037) Filtros salvos por espaço (ADR-038).
- **Projetos**: visões cards, lista, Kanban por status e linha do tempo (ADR-037).
- **Hoje**: widgets reais (atrasadas, para hoje, caixa de entrada, projetos em andamento), com ordem, largura e ocultação salvas na conta (ADR-036).
- Todas as escritas passam pelo contrato e pelas regras, com versão otimista (ADR-026).

**Publicação de 2026-12-22:** regras do Firestore, as 24 funções e o site estão na versão `c5935e9` (até a LIFE-53), após CI verde. Vale sobre as notas mais antigas deste documento que dizem "não publicado", exceto LIFE-13, LIFE-81, LIFE-63, LIFE-15, LIFE-85, LIFE-16, LIFE-17, LIFE-18, LIFE-19, LIFE-20, LIFE-21, LIFE-23 e LIFE-24, que vieram depois. As regras do Storage não foram republicadas. Conferido sem login: site igual ao build testado, modo offline ativo e funções recusando chamada anônima. Falta o dono conferir com a própria conta (LIFE-58).

**Backup (LIFE-53, ADR-098):** `tools/backup.mjs` salva Firestore, contas e arquivos e restaura em destino vazio. O ciclo completo foi ensaiado nos emuladores, pelo app, em desktop e celular. Backup do projeto real feito em 2026-12-22; a restauração num projeto novo ainda não foi ensaiada. Procedimento em [BACKUP.md](BACKUP.md).

**Storage:** ativado pelo dono no projeto real (bucket `life-os-c856a.firebasestorage.app`), com `storage.rules` publicadas em 2026-12-19 (ADR-075). A região do bucket não foi confirmada no repositório. As regras do Firestore foram publicadas de novo em 2026-12-18 (`firebase deploy --only firestore:rules`), com a mudança de itens sem coleção e fotos (ADR-066), e o hosting foi publicado no mesmo dia. Antes disso, as regras publicadas (2026-12-17) eram as de `firestore.rules` do repositório: `blockedBy` (ADR-029), `recurrence` (ADR-031), o histórico de tarefas, de projetos e da caixa (ADR-033 e ADR-035), os modelos próprios de projeto (ADR-034) e `todayLayout` nas preferências (ADR-036) `savedTaskFilters` (ADR-038) e `disabledAlertRules` (ADR-040). `boardColumns` (ADR-060) e o limite de 7 blocos de `todayLayout` (ADR-062) ainda não foram publicados: publicar as regras antes do hosting, senão as preferências deixam de sincronizar. O site público (Hosting) foi publicado em 2026-12-18 com este código.

## Fase 3 — o que existe agora

- **Avisos** (`/automacoes`): central com tarefas atrasadas, prazo amanhã, tarefas aguardando há 7 dias, caixa parada há 7 dias e projeto sem atividade há 14 dias. Calculados na hora; nada é gravado. Cada regra pode ser desativada e a escolha fica salva na conta (ADR-039, ADR-040).
- **Planejador** (Calendário, "Planejar o dia"): sugere blocos de trabalho para um dia dentro de 09:00 a 18:00, com pausa de 10 minutos e até 6 horas por dia, sem gravar nada. O usuário aceita os blocos e baixa um arquivo `.ics`.
- **ICS**: exporta os blocos aceitos ou os prazos. Importa um arquivo escolhido pelo usuário, com pré-visualização. O horário ocupado importado é descontado do planejador.
- **Integrações** (Configurações): lista o estado real de cada integração. Só o ICS está disponível. As demais aparecem como "Aguardando configuração", com o que falta.
- Não existe Google Calendar, iCloud, mapas, ETA, e-mail nem push. Nenhum serviço pago foi ativado.

**Atenção (Fase 3):** a regra publicada no projeto real em 2026-12-17 inclui `disabledAlertRules` (ADR-040), além das regras da Fase 2 já listadas abaixo. Os commits da Fase 3 estão locais, sem envio ao remoto.

## Fase 4 — o que existe agora

- **Notas** (`/notas`, aba Notas): editor visual ou Markdown (ADR-095), etiquetas, busca sem acento e lixeira com restauração (ADR-041). Salvamento automático a cada 5 s, cópia de recuperação neste dispositivo e conflito entre abas sem sobrescrever (ADR-059). Nota sem título também vai para a conta, desde que tenha texto (ADR-108). Barra de formatação (negrito, itálico, riscado, código, título, listas, checklist, citação e link) e atalhos Ctrl/⌘+B, Ctrl/⌘+I e Enter continua listas, sem mudar o formato gravado (ADR-080). Código: `apps/web/src/core/notes/markdown-format.ts`, `apps/web/src/modules/notes/NotesPanel.vue`.
- **Diário privado** (`/notas`, aba Diário): entradas por data, busca e lixeira. Só a conta que escreveu lê (ADR-042).
- **Documentos** (`/documentos`): categoria, emissão, vencimento, responsável e lembrete em dias. A situação é vencido, vence em breve, em dia ou sem vencimento. Avisos na central, como a regra `documento-vencendo`. Sem arquivo anexado (ADR-043).
- **Armazenamento de arquivos** (ADR-077): cota de 1 GiB por espaço, conferida antes de cada envio. Limpeza manual de arquivos sem item (mais de um dia), pelas funções `attachmentStorageUsage` e `cleanupOrphanAttachments`, publicadas em 2026-12-19. Limite: a cota no servidor depende do navegador.
- **Coleções** (`/colecoes`): leitor (viewer) vê coleções e itens, sem criar, editar, importar ou mover (ADR-073). Leitor vê e baixa os anexos de cada item, e lê PDFs com anterior e próxima (ADR-076). Limite: sem anotações nem busca no PDF.
- **Coleções** (`/colecoes`): campos de 9 tipos (texto, número, data, sim/não, lista, link, código de barras, Imagem e Arquivo), até 20 por coleção. Itens editáveis, lixeira, busca e acréscimo de campo (ADR-041). Filtros por campo (lista, sim/não, texto, número, data e link; ADR-069) e ordenação por título ou campo, com vazios no fim (ADR-064). Visões de tabela, lista e galeria, com agrupamento por lista ou sim/não (ADR-065); a galeria mostra a imagem inteira, sem miniatura. Cadastro por foto com giro, destino em coleção ou "Sem coleção" e visão dos itens avulsos (ADR-066); sem recorte. Mover item entre coleções pelo formulário, com aviso do que sai (ADR-067). Imagem e Arquivo (ADR-063): até 10 anexos por campo, envio com progresso, cancelar e tentar de novo, ver, baixar, trocar e remover. Validação pelo conteúdo real do arquivo; imagens perdem EXIF e GPS. **Atenção:** o Storage não está habilitado no projeto real; sem ele o envio mostra indisponibilidade e o cadastro textual continua. Código: `packages/contracts/src/organization.ts`, `apps/web/src/core/attachments/`, `apps/web/src/modules/collections/AttachmentField.vue`, `storage.rules`, testes em `tests/rules/storage-attachments.test.ts` e `apps/web/e2e/anexos.spec.ts`.
- **Importação e exportação** de coleções: CSV, JSON e Markdown. Prévia com erros por linha; se houver erro, nada é gravado. Exportação com proteção contra fórmulas (ADR-042).
- **Código de barras e livros** (ADR-044): campo do tipo código de barras (EAN-8, UPC-A, EAN-13) com validação GS1; consulta por ISBN no Open Library, com sugestão que só entra ao clicar em Adicionar item; leitura pela câmera quando o navegador suporta.
- Importação de XLSX (ADR-068): primeira planilha, até 2 MB, `.xls` e `.xlsm` recusados. Exportação XLSX (ADR-072) ainda não foi aberta no Excel. Não existe ainda: Discogs, leitor de PDF.

**Atenção (Fase 4):** o tipo de campo código de barras não mudou as regras. As regras de `notes`, `collections`, `items`, `users/{uid}/journalEntries` e `users/{uid}/documents` foram publicadas no projeto real em 2026-12-17. O site público (Hosting) continua com o build anterior.

## Fase 5 — o que existe agora

- **Hábitos e check-ins** (ADR-045): hábitos binários, numéricos e por duração, com dias da semana, check-in do dia, pausa planejada, desfazer, arquivar e lixeira. Sequência e taxa de 14 dias sem penalizar folga nem pausa.
- Código: `packages/contracts/src/habits.ts`, `apps/web/src/core/habits/` (lógica pura, store e composable), `apps/web/src/modules/habits/HabitsPage.vue`, testes em `habits.test.ts`, `habits.logic.test.ts`, `tests/rules/organization.test.ts` e `e2e/habitos.spec.ts`.
- **Atenção (Fase 5):** as regras de `users/{uid}/habits` e `users/{uid}/habitCheckins` foram publicadas no projeto real em 2026-12-17 (só regras, sem Hosting).
- **Foco e pausas** (ADR-046): blocos de foco e pausas com cronômetro pelos instantes gravados, pausa e retomada, cancelamento, histórico, resumo de hoje e 7 dias, e ajuste manual com motivo que só se acumula. Aviso ao terminar pelo app e, se permitido, pelo sistema. Código: `packages/contracts/src/focus.ts`, `apps/web/src/core/focus/`, `apps/web/src/modules/focus/FocusPage.vue`, `e2e/foco.spec.ts`.
- **Atenção (foco):** as regras de `users/{uid}/focusSessions` foram publicadas no projeto real (só regras).
- **Conexões (ADR-047):** `startIntegrationAuth` e `completeIntegrationAuth` com rotas de retorno de Spotify e Discogs. Last.fm removido do código (ADR-057). Testadas com serviço simulado; não testadas contra os serviços reais (faltam credenciais). Código em `functions/src/integrations/`, `apps/web/src/modules/integrations/`.
- **Spotify (ADR-062):** faixa atual e recentes, controles de reprodução (play, pausa, próxima e anterior, com permissão à parte), renovação de token no backend, desconexão e widget "Música" no Hoje. Código: `functions/src/integrations/spotify.ts` e `service.ts`, funções `spotifyPlayback`, `spotifyRecent`, `spotifyControl` e `disconnectIntegration`, `apps/web/src/core/integrations/spotify.logic.ts`, `apps/web/src/core/music/spotify-watch.ts` e `apps/web/src/modules/music/MusicPage.vue`. Não testado contra a API real nesta sessão; conexões antigas precisam ser refeitas para liberar a leitura da faixa atual. Credencial real do Spotify criada pelo dono; o teste com conta real ainda está pendente.
- **Atenção (conexões):** as regras de `users/{uid}/integrations` (só leitura do status) foram publicadas no projeto real. O deploy das funções não foi feito: exige os seis segredos criados no Secret Manager.
- **Candidaturas** (ADR-048): cadastro com etapa, funil em aberto, follow-up depois de 7 dias sem retorno, contato registrado, taxa de retorno em 90 dias, arquivar e lixeira. Follow-up também aparece na central de avisos. Código: `packages/contracts/src/applications.ts`, `apps/web/src/core/career/` (lógica pura, store e composable), `apps/web/src/modules/career/CareerPage.vue`, testes em `applications.test.ts`, `applications.logic.test.ts`, `tests/rules/organization.test.ts`, `automations/alert-rules.test.ts` e `e2e/carreira.spec.ts`.
- **Entrevistas (ADR-053):** agendamento ligado a uma candidatura ativa, com data e hora, tipo, formato, local ou link e notas. Situação agendada, realizada ou cancelada; agendada com horário passado pede o desfecho. Código: `packages/contracts/src/interviews.ts`, `apps/web/src/core/career/interviews.logic.ts`, `interviews.store.ts`, `useInterviewsData.ts`, `apps/web/src/modules/career/InterviewsPanel.vue`, testes em `interviews.test.ts`, `interviews.logic.test.ts`, `tests/rules/organization.test.ts` e `e2e/entrevistas.spec.ts`. **Atenção:** as regras de `users/{uid}/interviews` foram validadas nos emuladores e publicadas no projeto real (deploy só de regras).
- **Finanças pessoais (ADR-054):** lançamentos de receita e despesa em centavos, resumo do mês, despesas por categoria e lixeira com restauração. Código: `packages/contracts/src/finance.ts`, `apps/web/src/core/finance/` (lógica pura, store e composable), `apps/web/src/modules/finance/FinancePage.vue`, testes em `finance.test.ts`, `finance.logic.test.ts`, `tests/rules/organization.test.ts` e `e2e/financas.spec.ts`. **Atenção:** as regras de `users/{uid}/transactions` foram validadas nos emuladores e publicadas no projeto real.
- **Atenção (candidaturas):** as regras de `users/{uid}/applications` foram validadas nos emuladores, mas **não publicadas** no projeto real. Até a publicação, a tela de carreira não grava no projeto real.
- **Histórico de escuta (ListenBrainz, ADR-050):** conexão pelo nome de usuário público, sem chave. Código em `functions/src/integrations/listenbrainz.ts` e `service.ts`, endpoints `connectListenBrainz` e `listenBrainzRecent`, e a conta em `apps/web/src/modules/settings/ConnectionCard.vue`. As duas funções estão implantadas no projeto real (conferido com `firebase functions:list`).
- **Prática de leitura e violão (ADR-051):** itens de leitura, com total de páginas opcional, e de violão. Sessões com minutos e, em leitura, páginas lidas. Progresso vem das sessões; resumo de 7 dias. Código: `packages/contracts/src/practice.ts`, `apps/web/src/core/practice/`, `apps/web/src/modules/practice/PracticePage.vue`, testes em `practice.test.ts`, `practice.logic.test.ts`, `tests/rules/organization.test.ts` e `e2e/pratica.spec.ts`. As regras de `users/{uid}/practiceItems` e `practiceSessions` foram publicadas no projeto real (deploy só de regras).
- **Música (ADR-052):** página `/musica` com histórico do ListenBrainz em páginas de 25 escutas ("Carregar mais"), artistas e faixas mais tocados calculados sobre as escutas carregadas (nada gravado no Firestore). Código: `apps/web/src/core/music/` (lógica pura, store e testes em `music.logic.test.ts`), `apps/web/src/modules/music/MusicPage.vue` e `apps/web/e2e/musica.spec.ts`. A paginação de `listenBrainzRecent` foi implantada em 2026-12-18.
- Pendente: lembretes, rotinas matinal e noturna, calendário, gráficos, reagendar e arquivar entrevistas, currículo, estudos, repertório guardado da Música e a ligação dele com a prática de violão. Spotify: validar com a conta do dono depois de reconectar.

## Casa — o que existe agora

- **Leitura de recibo na compra (ADR-085):** Nova compra aceita foto de recibo com autorização; o rascunho preenche os itens para revisão. A foto é reduzida no aparelho e vai sem localização. Não testada com recibo real.
- **Limite do Spotify e troca de conta (LIFE-24, ADR-110):** depois de um 429, nenhuma chamada sai antes do prazo informado; leituras repetidas da mesma conta são reaproveitadas por 15 segundos; sair ou trocar de conta apaga os dados de música da memória. Muda funções e site, sem mudar regras. **Não publicado.** Testes unitários e E2E em desktop e celular.
- **Rascunho de nota sem título na conta (LIFE-21, ADR-108):** nota com texto e sem título é salva e aparece nos outros dispositivos. Muda contrato e regras do Firestore: publicar as regras antes do site. **Não publicado.** Testes de regras e E2E em desktop e celular.
- **Exportar notas e colar com segurança (LIFE-20, ADR-107):** Markdown, HTML e PDF sem scripts; links e imagens colados com endereço recusado são descartados. Só a tela muda. **Não publicado.** E2E em desktop e celular.
- **Índice, busca e modo foco nas notas (LIFE-19, ADR-106):** índice pelos títulos, busca com destaque e só a nota na tela. Só a tela muda. **Não publicado.** E2E em desktop e celular.
- **Links entre notas (LIFE-18, ADR-105):** `[[nota]]` abre a nota ligada, com lista ao digitar `[[`, e cada nota mostra quais apontam para ela. Só a tela muda. **Não publicado.** E2E em desktop e celular.
- **Versões anteriores das notas (LIFE-17, ADR-104):** ver e restaurar, com uma versão guardada a cada 10 minutos de edição ou quando outra pessoa edita. As regras só aceitam cópia fiel. Regras, função de limpeza e tela **não publicadas**. E2E em desktop e celular.
- **Relatórios e orçamentos da Casa (LIFE-16, ADR-103):** gastos por pessoa, casal, categoria e período; categoria opcional na compra; limite mensal por categoria com aviso a partir de 80%. Regras, função e tela **não publicadas**. E2E em desktop e celular.
- **Casa para leitores (LIFE-85):** quem entra como leitor vê pessoas, compras, estoque, cardápio, acordos e saldos sem formulários nem botões que o servidor recusaria. Só pode desfazer o próprio vínculo. **Não publicado.** E2E com duas contas, em desktop e celular.
- **Acordos da casa (LIFE-15, ADR-102):** criar, editar e arquivar acordos com data e versões anteriores. Só os participantes leem, garantido pelas regras. Regras e tela **não publicadas**. E2E com duas contas, em desktop e celular.
- **Cardápio semanal (LIFE-63, ADR-101):** aba Cardápio com os sete dias, ingredientes, preparações e semanas salvas. Ingredientes vão para a lista de compras após revisão, sem duplicar. Envio por e-mail aos membros do espaço, com confirmação. Regras, função e tela **não publicadas**. E2E em desktop e celular; nenhum e-mail real foi enviado.
- **Pagadores, taxas e exclusão de compra (LIFE-81, ADR-100):** mais de um pagador, desconto geral, entrega e sacolas, quantidade com até três casas e exclusão com confirmação. Funções e tela **não publicadas**. E2E em desktop e celular.
- **Rateio completo e edição de compra (LIFE-13, ADR-099):** divisão por item, quantidade, peso e valor fixo com o resto por partes; devolução; conta de cada pessoa antes de registrar e no Histórico; edição com recusa de versão desatualizada; acerto parcial, inclusive de quem saiu da casa. Funções e tela **não publicadas**. E2E em desktop e celular.
- **Produtos e estoque (LIFE-14, ADR-097):** aba Estoque na Casa com cadastro, quantidade, mínimo, local e arquivamento. Itens de uma compra entram no estoque após revisão, uma vez por compra. Contagem por texto ou ditado do navegador, também com revisão. Publicado em 2026-12-22. E2E em desktop e celular com ditado simulado; ditado real não testado.
- **Casais e grupos (LIFE-12, ADR-096):** cadastro, edição e desativação em Casa > Pessoas. Em Nova compra, "Dividir entre" escolhe um casal ou grupo e divide só entre os membros ativos; o histórico mostra por quem foi dividida. O servidor confere os membros. Publicado em 2026-12-22. E2E em desktop e celular.
- **Pessoas, lista, compras e acertos (ADR-084):** tela em abas (Pessoas; Compras: Lista e Nova compra; Acertos: Saldos e Histórico). Rateio igual, percentual ou valor fixo em centavos; cálculo e gravação de compra e acerto só no servidor (`saveCasaPurchase`, `saveCasaSettlement`, deployadas). Regras no repositório, **não publicadas**: em produção a escrita de pessoas e lista fica recusada até publicar. E2E em desktop e mobile.
- **Sem compra ou acerto duplicado (LIFE-75):** a tela usa um identificador por compra ou acerto, não por clique, e bloqueia o botão durante a gravação. Clique duplo e nova tentativa após resposta perdida gravam uma vez só. Se a compra mudou entre as tentativas, a tela avisa que a primeira versão já foi gravada. Recarregar a página ou sair da Casa entre as tentativas perde o identificador.
- **Leitura de notas e recibos (ADR-083):** função `readReceipt` (`europe-west1`) com Cloud Vision (texto) e um analisador de itens, total e avisos, sem IA. Só owner e editor, com consentimento, teto de 900 leituras por mês no projeto. Devolve rascunho; nada é gravado. A tela está em Compras > Nova compra (ADR-085). Não testada com nota real.

## Arquivos principais

- `apps/web/src/core/auth/` — sessão (`auth.store.ts`), guarda de rotas (`guard.ts`), erros em pt-BR
- `apps/web/src/core/spaces/` — chamadas às callables (`spaces.api.ts`) e espaços do usuário (`spaces.store.ts`)
- `apps/web/src/modules/auth/LoginPage.vue`, `apps/web/src/modules/spaces/` (`SpacesPage.vue`, `AcceptInvitePage.vue`)
- `apps/web/src/modules/settings/AccountSection.vue` — área Conta
- `apps/web/src/app/router.ts` — rotas e guarda de autenticação
- `functions/src/` — backend: `domain/`, `application/spaces.service.ts`, `infrastructure/`, `endpoints/callables.ts`
- `packages/contracts/src/` — schemas Zod (espaços, convites, preferências, datas, dinheiro, erros)
- `firestore.rules`, `storage.rules`, `firebase.json` — regras e emuladores
- `tests/rules/` — testes de regras (isolamento A/B, papéis, convites, privacidade de membership)
- `apps/web/e2e/` — `fixtures.ts` (cadastro pela interface), `auth.spec.ts`, `shell.spec.ts`

## Comandos e resultados (última rodada)

Ambiente: macOS (darwin), Node 24.22.1, pnpm 12.15.0, Java 21, Playwright 1.66 com Chromium.

| Comando           | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`      | **Passou** (exit 0): lint, formatação, tipos, testes unitários, regras e build                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `pnpm test:unit`  | **565 testes passaram**: contratos 129, functions 88, web 348 (inclui Spotify, notas com proteção do texto e formatação Markdown, música, entrevistas, finanças e anexos de coleções)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm test:rules` | **116 testes passaram** nos emuladores (isolamento, papéis, versões, lixeira, histórico, modelos, Hoje, filtros, avisos, notas, coleções, itens, diário, documentos, hábitos, candidaturas e prática)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `pnpm test:e2e`   | **197 testes passaram** (1 pulado) na última execução completa (Chromium desktop e Pixel 5). Inclui a barra de formatação e os atalhos das notas (`notas-formatacao.spec.ts`), filtros e ordenação das coleções (`organizacao.spec.ts`) e `anexos.spec.ts` (envio de imagem, recusa de arquivo disfarçado e miniatura de foto grande, no emulador de Storage). Inclui o estado do Spotify sem conexão na Música, no Hoje e em Configurações, e a proteção do texto das notas, finanças, entrevistas, prática, candidaturas, foco, hábitos, avisos, planejador com ICS, integrações, notas, diário, documentos, coleções e catálogo de livros com Open Library interceptado; axe nas telas de trabalho. Em `auth.spec.ts`, os tempos de espera do convite subiram para 15 s, porque a suíte completa deixava a criação lenta demais para os 5 s padrão |
| `pnpm build`      | Gera `apps/web/dist` com PWA                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Problemas encontrados e corrigidos (para não repetir):

- `prettier --write .` reformatou a especificação `LifeOS_Prompt_Mestre.md`. Foi restaurada a partir do histórico do editor (idêntica ao original) e agora está em `.prettierignore`.
- Build do backend (`functions/lib/`, gerado) era analisado pelo ESLint e pelo Prettier. Foi excluído de ambos.
- E2E: o redirecionamento de retorno não sobrevivia a um `goto` extra no teste; o cadastro passou a preencher o formulário sem navegar.
- Um servidor de outro projeto ocupava a porta 5173 e os testes validaram o app errado. E2E usa portas próprias (4273 / 4173) e não reaproveita servidores (ADR-013). Esse outro servidor não foi encerrado.
- Rotas de convite e de espaços exigem as mesmas regras de autenticação do shell. Testes antigos foram atualizados para entrar primeiro.
- Aceite de convite falhava com token antigo: o backend lê `email_verified` do token, que só mudava depois de `getIdToken(true)`. A confirmação agora força um token novo, e o código de domínio chega ao cliente em `details`.
- `apps/web/.env` com `VITE_USE_FIREBASE_EMULATORS=false` faria o E2E usar o projeto real. Os servidores de teste agora forçam o emulador (ADR-024).
- O deploy das funções falhou: `functions/package.json` tinha `workspace:*` (ADR-025). Ao mesmo tempo, o pnpm 12 bloqueava a instalação por scripts de build não decididos; agora estão decididos em `pnpm-workspace.yaml`.
- E2E do planejador: o campo de estimativa (`type="number"`) entrega número ao `v-model`, e a criação de tarefa com estimativa falhava em silêncio por causa de `.trim()`. Corrigido na tela de tarefas.
- Registro criado antes de o espaço carregar: o botão de salvar ficava ativo e o E2E clicava antes da conexão. Corrigido com `workspaceReady` e `personalReady`, como o `ready` das tarefas.
- Um servidor Vite de outro terminal, para este mesmo projeto, bloqueava o servidor do E2E (trava de comando do Vite). O E2E usa `--bypass-lock`; o servidor do desenvolvedor não foi encerrado.

## Decisões

Veja `docs/DECISIONS.md` (ADR-001 a ADR-023). Destaques da Fase 1:

- timestamps como texto ISO em UTC (ADR-016); backend em camadas com portas (ADR-018);
- Google e e-mail agora, Apple desativado (ADR-019); convites com token de 256 bits, uso único e validade de 7 dias (ADR-020);
- limites conhecidos: dono não sai nem transfere propriedade, sem exclusão de espaço, sem listagem de convites pendentes (ADR-021);
- E2E sobre emuladores (ADR-022).

## Pendências da Fase 1 (honestas)

- [~] **Vinculação de provedores**: ligar Google e definir senha existem; a regra de quais formas faltam é testada, mas o popup do Google não foi testado no emulador nem no projeto real.
- [x] **E2E do aceite de convite** (convidado não confirmado é orientado, confirma pelo emulador e aceita).
- [x] **Deploy das funções no projeto real**: as nove funções estão ativas em `europe-west1` (nodejs22), verificadas com `firebase functions:list` em 2026-12-17.
- [ ] **Regras do Firestore e do Storage no projeto real**: não conferidas pelo CLI. O espaço pessoal e as preferências na nuvem dependem das regras publicadas, então confirmar que são as do repositório (`firestore.rules`).
- [ ] **Regras do projeto real desatualizadas** para as coleções de trabalho (ver Fase 2).
- [ ] **Preferências na nuvem** e **auditoria** sem teste de integração no emulador; auditoria sem tela de consulta.
- [ ] **Google** nunca foi testado com projeto real (popup e domínios autorizados).
- [ ] **Envio de e-mails** (convite e verificação) depende de provedor transacional (Fase 3). Hoje o convite é copiado manualmente.
- [ ] **Firebase real**: projeto criado pelo usuário e configurado em `apps/web/.env`. Ainda não validado com login real (Google nem e-mail).
- [x] **Região**: `europe-west1`, confirmada pelo usuário (ADR-017).
- [ ] **CI** executa `pnpm test:e2e` com os emuladores, mas **nunca rodou no GitHub** (sem push, por instrução).
- [ ] **Commits**: os da Fase 3 são locais e ainda não foram enviados ao remoto (envio depende de autorização).
- Pendências da Fase 0 seguem válidas: PWA offline não testado em aparelho; Lighthouse não medido; CSP em modo de relatório desde o ADR-081 (não imposta); Firefox e WebKit entram no CI desde o ADR-082 (WebKit passa localmente; Firefox não abre neste macOS).

## Decisões pendentes do usuário

Só você pode decidir, e cada uma tem custo ou impacto de dados:

1. **Criar o projeto Firebase** (console). Recomendo começar no plano gratuito (Spark) e só depois avaliar Blaze, que exige cartão e autorização explícita.
2. **Confirmar a região** do Firestore, do Storage e das funções (ADR-017). Recomendo `europe-west1`, porque a escolha é difícil de mudar depois.
3. **Sign in with Apple**: exige Apple Developer Program (pago). Até lá, o botão fica desativado.
4. **Domínio do app** e URLs de redirecionamento de OAuth (quando chegarmos a esses fluxos).

Não preciso de nenhum segredo no chat. Quando for o momento, descrevo os passos exatos no console e você cola apenas identificadores públicos, que vão para `apps/web/.env.local`.

## Próximos passos

Estão no quadro em `backlog/` (`backlog browser`), com prioridade e critérios de aceite.
