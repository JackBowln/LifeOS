# Roteiro de fases

> **Histórico desde 2026-12-22.** O que falta fazer, com prioridade e critérios, está no quadro em `backlog/` (`backlog browser`). Não atualize pendências neste arquivo.

Legenda: `[x]` concluído e verificado por teste ou comando · `[~]` parcial (o que falta está descrito) · `[ ]` pendente.

Regra da especificação: nenhuma fase é concluída com botão decorativo, dado estático ou mock apresentado como recurso real. Quando uma integração depende de credenciais, ela aparece como "aguardando configuração".

## Fase 0 — Base

- [x] Inventário do repositório e plano por fases (este documento)
- [x] ADRs essenciais (`docs/DECISIONS.md`)
- [x] Workspace pnpm com `apps/web` e `packages/contracts`
- [x] Vue 3 SPA com TypeScript estrito, Vite, Vue Router com carregamento preguiçoso, Pinia
- [~] Tailwind v4 + componentes no estilo shadcn-vue: `Button` e `PageHeader` prontos; demais componentes entram sob demanda
- [x] Tokens semânticos claro/escuro, com teste de contraste WCAG AA nos dois temas
- [x] Registro de módulos como fonte única de navegação, rotas e paleta
- [x] Shell responsivo: sidebar recolhível (desktop), barra inferior com menu "Mais" (celular), topbar
- [x] Paleta de comandos com Ctrl/Cmd+K, setas, Enter e Esc; atalho Ctrl/Cmd+Shift+S para recolher o menu (ADR-061); atalhos desativáveis
- [x] Tema claro, escuro e automático com persistência e sem flash na carga
- [x] Página Configurações (tema, fuso, moeda, primeiro dia da semana, atalhos) persistida
- [x] Página Hoje com saudação e data no fuso do usuário e estado real (sem números inventados)
- [x] Página "em construção" honesta para módulos futuros
- [x] Redução de movimento respeitada (`prefers-reduced-motion`)
- [~] PWA shell: manifest, ícones originais e service worker com atualização automática são gerados pelo build; **falta** teste de instalação e de modo offline em navegador real
- [x] Emuladores Firebase configurados; regras deny-by-default de Firestore e Storage testadas (5 testes)
- [~] CI (`.github/workflows/ci.yml`) escrito e validado em YAML; **falta** a primeira execução no GitHub (não houve push)
- [x] Schemas base em `packages/contracts` (datas civis, fusos, dinheiro, registros, erros, preferências)
- [x] Documentação de setup (README em PT-BR) e de continuidade (`docs/`)
- [ ] Guia de produção (Fase 8)
- [ ] Lighthouse medido no fluxo principal (meta ≥ 90; ainda não medido)

## Fase 1 — Identidade e dados

Estado: **em andamento, quase concluída**. Testada nos emuladores; não testada em projeto Firebase real.

- [~] Autenticação Firebase: e-mail/senha com verificação e recuperação testados no emulador; Google (popup) implementado, sem teste real; projeto real criado pelo usuário, ainda sem regras nem funções implantadas (ADR-024)
- [~] Sign in with Apple: botão desativado com explicação; sem integração (ADR-019)
- [~] Vinculação segura de provedores, sem fundir contas automaticamente: ligar Google e definir senha na área Conta, com recusa de colisão (regra pura testada; fluxo de popup não testado no emulador)
- [x] Espaço pessoal privado por conta (criado no primeiro login) e criação de espaço compartilhado (com quota)
- [x] Convites de uso único, com validade, revogação e aceite pelo destinatário autenticado: backend, regras e E2E (convidado não confirmado é orientado, confirma pelo emulador e aceita). Sem envio automático de e-mail (Fase 3)
- [x] Papéis owner, editor e viewer, com regras no Firestore e validação no backend
- [~] Preferências persistidas por conta (mesmo contrato de Fase 0): carregadas e salvas no Firestore; sem teste de integração no emulador
- [~] Auditoria com autor, timestamp e redação de dados sensíveis: entradas gravadas (e-mail só como hash); sem tela de consulta
- [x] Cloud Functions (`functions/`) com Admin SDK e casos de uso protegidos
- [x] Testes de isolamento A/B: leitura e escrita cross-espaço, viewer, convite expirado, membership revogado (regras e serviço)

## Fase 2 — Núcleo

Estado: **entregue no código e testada nos emuladores** (ADR-026 a ADR-038). Regras publicadas no projeto real; o site público (Hosting) ainda serve o build anterior. Pendente por decisão: painel de histórico da caixa (ADR-035).

- [x] Dashboard Hoje configurável: widgets reais com carregamento e erro; blocos ocultáveis, reordenáveis e com largura, salvos na conta (ADR-036). A disposição que estava só neste navegador (ADR-030) não é migrada
- [x] Caixa de entrada e captura rápida: texto e link, processar em tarefa, arquivar ou lixeira. Extensão, compartilhamento PWA e voz não feitos
- [x] Projetos com templates editáveis: CRUD, status, prazo e progresso. Modelos próprios são editáveis e ficam na lixeira (ADR-034). Os três modelos prontos são fixos no código (ADR-032)
- [x] Tarefas com Kanban, filtros, dependências (bloqueio, ADR-029) e recorrência por rolagem ao concluir (ADR-031): Kanban por seletor, busca, filtros e lixeira
- [~] Colunas do Kanban configuráveis (nome, cor, ordem, ocultação e limite em andamento, ADR-060) e arrastar entre colunas com mouse ou teclado (ADR-061). Redesenho do Kanban (ADR-074): o quadro fica acima da dobra em 1440 px, colunas sem sobreposição. Densidade e campos visíveis dos cartões (ADR-078). Pendentes: ordem dentro da coluna, capa, etiquetas e progresso por cartão (exigem campo novo na tarefa), estados `:active`, e a auditoria visual do Hoje, Notas e Música
- [x] Calendário interno: grade mensal por prazo, dia selecionado, criação de tarefa no dia e tarefas sem prazo
- [x] Busca textual (chave normalizada gravada no documento, sem acento e sem maiúsculas) nas tarefas
- [x] Visões de tarefas (Kanban, lista, tabela editável, Próximas, Atrasadas, Aguardando, Backlog) e de projetos (cards, lista, Kanban por status e linha do tempo), ADR-037. Kanban por projeto pelo filtro de projeto. Filtros salvos por espaço, nas preferências da conta (ADR-038)
- [~] Histórico, lixeira e restauração: lixeira e restauração de tarefas, projetos e itens. Histórico de versões e restauração de tarefas (ADR-033) e de projetos (ADR-035). Itens da caixa gravam histórico, mas sem painel na tela (ADR-035)

## Fase 3 — Agenda e automações

Estado: **parcial** (ADR-039 e ADR-040). Entregue no código e testada em unidade e E2E: avisos derivados, planejador, ICS e página de integrações. Não feito, porque depende de credenciais ou de serviço pago: Google Calendar, iCloud, mapas/ETA, e-mail e push. Essas aparecem como "aguardando configuração".

- [~] Google Calendar (OAuth, sync incremental, conflitos): aguardando configuração (OAuth client e escopos). Não implementado
- [~] iCloud via CalDAV, com ICS como alternativa: ICS exportar e importar feitos (pré-visualização, nada gravado). CalDAV aguardando configuração
- [~] Time blocking e planejador: sugestões de blocos por dia (janela, pausa, limite diário, horário ocupado do ICS). Sugestões não são gravadas; o usuário baixa o ICS
- [ ] Mapas, rotas e tempo de deslocamento (ETA quando disponível): aguardando configuração de provedor
- [~] Motor de automações: avisos derivados e desativáveis (ADR-039, ADR-040). Sem ledger, porque ainda não há automação que escreve. Idempotência entra com a primeira escrita automática
- [~] Central de notificações, FCM e e-mail transacional: central de avisos dentro do app feita. FCM e e-mail aguardando configuração

## Fase 4 — Organização pessoal

Estado: **parcial** (ADR-041 a ADR-044). Entregue no código e testada em unidade, regras e E2E: notas, diário privado, documentos com vencimento e avisos, coleções com schema e importação/exportação em CSV, JSON e Markdown. Pendente: XLSX, Discogs, arquivos e PDF.

- [~] Coleções com schema customizável: 9 tipos de campo (incluindo Imagem e Arquivo, ADR-063), até 20 campos, visão em tabela, busca e itens editáveis. Campos só são acrescentados. "Cadastrar por foto" no Hoje, na paleta e nas coleções (ADR-070), com recorte por lado antes de gravar (ADR-071). Anexos enviam ao Storage, que ainda não está habilitado no projeto real. Filtros por campo (lista, sim/não, texto, número, data e link; ADR-069) e ordenação (ADR-064). Visões de tabela, lista e galeria, com agrupamento por lista ou sim/não (ADR-065). Cadastro por foto com destino e itens sem coleção (ADR-066). Mover item entre coleções pelo formulário, com aviso do que sai (ADR-067). Pendentes: recorte, cadastro por foto no Hoje, na paleta e no celular, miniaturas e paginação, estatísticas, relacionamentos e leitor de PDF. Importação de XLSX (ADR-068), sem exportação XLSX
- [~] Importação e exportação: CSV, JSON e Markdown com prévia, erros por linha e gravação tudo ou nada (ADR-042). Importação de XLSX (ADR-068): só lê a primeira planilha, até 2 MB. Exportação XLSX (ADR-072), não testada no Excel
- [~] Leitor de código de barras e catálogo de livros: campo de código com validação GS1, consulta por ISBN no Open Library com confirmação antes de gravar, leitura pela câmera quando o navegador suporta (ADR-044). Discogs aguardando token; a câmera não foi testada em aparelho real
- [~] Documentos com vencimento e lembretes: cadastro, situação e avisos na central (ADR-043). Anexos gravados no Storage do projeto, com miniatura para imagens (ADR-075). Cota de 1 GiB por espaço e limpeza manual de arquivos sem item (ADR-077). Paginação da lista (ADR-076)
- [~] Leitor de PDF (pdf.js, ADR-076): uma página por vez, anterior e próxima. Pendentes: anotações persistentes, texto e busca
- [~] Notas em Markdown e diário privado: notas com pré-visualização segura, barra de formatação e atalhos para listas e negrito (ADR-080), etiquetas, busca e lixeira; diário privado por data. Proteção do texto (ADR-059): salvamento automático a cada 5 s, conflito entre abas sem sobrescrever e cópia de recuperação neste dispositivo. Saída avisa e apaga as cópias da conta. Pendentes: rascunho sem título na conta (exige mudar contrato e regras), editor por blocos, histórico, backlinks, anexos e exportação de notas

## Fase 5 — Evolução e carreira

- [~] Candidaturas com pipeline e follow-ups por regra: funil por etapa, follow-up depois de 7 dias sem retorno (também na central de avisos) e taxa de retorno em 90 dias (ADR-048). Entrevistas com data, tipo, formato e desfecho (ADR-053). Pendentes: reagendar e arquivar entrevistas, currículo e captura de vagas por e-mail ou IA
- [ ] Estudos, faculdade e carta de condução
- [~] Violão e leitura com sessões e progresso: itens de leitura (com total de páginas) e de violão, sessões com minutos e páginas, progresso calculado pelas sessões e resumo de 7 dias (ADR-051). Pendentes: metas, gráfico de progresso e vínculo com a página de Música
- [~] Hábitos e rotinas: hábitos binários, numéricos e por duração, dias da semana, check-in diário, pausa planejada, sequência e taxa (ADR-045). Pendentes: lembretes, rotinas matinal e noturna, calendário e gráficos
- [~] Foco (Pomodoro) com timestamps resilientes: blocos de foco e pausas com duração configurável, pausar e retomar, cancelar, histórico, resumo de 7 dias e ajuste manual auditado com motivo (ADR-046). Pendentes: vincular a tarefa ou projeto, e avisar com o app fechado (depende de push, Fase 7)
- [~] Música: histórico de escuta pelo ListenBrainz (ADR-050) em página própria, com paginação e repertório de artistas e faixas sobre as escutas carregadas (ADR-052). Spotify (ADR-062): faixa atual, recentes, controles de reprodução pedidos à parte, renovação de token no backend e widget no Hoje. Conexão feita antes do ADR-062 precisa ser refeita para liberar a leitura da faixa atual. Last.fm removido do código (ADR-057). Pendentes: repertório guardado (favoritos e listas), ligação com a prática de violão e gráficos. Não testado contra a API real nesta sessão
- [ ] Gráficos de progresso

## Fase 6 — Família e planejamento

- [~] Finanças pessoais em centavos: lançamentos de receita e despesa, resumo do mês, despesas por categoria e lixeira (ADR-054). Pendentes: divisão de despesas entre pessoas em espaços compartilhados, com validação da soma; orçamentos e gráficos (edição de lançamento feita no ADR-056)
- [ ] Viagens com roteiro, locais e orçamento
- [ ] Mapas mentais (Vue Flow)
- [ ] Vínculos entre entidades

## Fase 7 — Conectores e IA

- [ ] Gmail: leitura de metadados e rascunhos após revisão
- [ ] GitHub: issues e PRs, sem escrita automática
- [ ] Extensão Chrome (MV3)
- [ ] Servidor MCP autenticado
- [ ] Chat com OpenAI/Anthropic (desativado sem chave e orçamento)
- [ ] Importação de exportações de conversas
- [ ] Busca semântica opt-in

## Fase 8 — Consolidação

- [ ] UX refinada e PWA testado em celulares reais
- [ ] Acessibilidade revisada além do axe (leitores de tela)
- [ ] Desempenho medido (Lighthouse ≥ 90 no fluxo principal)
- [~] Testes de integração e E2E ampliados: Firefox e WebKit no CI (`E2E_TODOS_NAVEGADORES=1`, ADR-082). WebKit passa localmente; Firefox não abre no macOS 27 beta e depende do CI
- [ ] Backup e restauração
- [~] Revisão de segurança, CSP e cabeçalhos: CSP em modo de relatório e cabeçalhos no Hosting (ADR-081). Pendentes: coleta das violações, teste de login com Google, PDF e câmera sob a CSP, e imposição
- [ ] Guia de deploy, custos e capacidades e limitações
