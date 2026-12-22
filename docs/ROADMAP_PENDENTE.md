# Roadmap de funcionalidades pendentes

> **Histórico desde 2026-12-22.** O que falta fazer, com prioridade e critérios, está no quadro em `backlog/` (`backlog browser`). Não atualize pendências neste arquivo.

Atualizado em 2026-12-22. Complementa [ROADMAP.md](ROADMAP.md), que lista as fases, e [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md), que descreve o estado entregue. Este arquivo junta o que falta da especificação ([LifeOS_Prompt_Mestre.md](../LifeOS_Prompt_Mestre.md), via [PROMPT_EVOLUCAO_LIFEOS.md](PROMPT_EVOLUCAO_LIFEOS.md)) com os pedidos novos da lista de 2026-12-22.

Legenda: `[x]` entregue e verificado · `[~]` parcial (o que falta está escrito) · `[ ]` pendente · **Origem** indica de onde veio o item: "pedido" (lista de 2026-12-22), "spec §N" (seção da especificação) ou "fase N" (ROADMAP).

Regras que valem para todos os itens:

- Não publicar regras do Firestore sem autorização. Publicar Storage, funções e hospedagem só com a autorização que já foi dada, e não ativar serviço pago.
- Não usar dado inventado, imagem de mentira nem estado simulado apresentado como real (spec, regra geral).
- Cada item entra com testes unitários, de regras quando há dados, e E2E em desktop e celular. Antes de marcar `[x]`, rodar `pnpm check` e `pnpm test:e2e`.
- Design: o plugin Hallmark só conta como usado quando for de fato executado. Nenhum documento deve afirmar o contrário.

---

## 0. Já existe (conferido no código, não refazer)

Estes itens da lista de 2026-12-22 já estão entregues, ou entregues em parte. Só falta o que está indicado.

- [x] **Salvar notas a cada 5 segundos** (pedido; ADR-059). Salvamento automático, cópia de recuperação neste dispositivo e conflito entre abas sem sobrescrever.
- [x] **Campo customizado de arquivo ou imagem** (pedido; ADR-063). Campos Imagem e Arquivo com até 10 anexos por campo, envio com progresso, cancelar, tentar de novo, ver, baixar, trocar e remover.
- [x] **Atalho para abrir e fechar a sidebar** (pedido). Ctrl/Cmd+Shift+S (ADR-061), em `apps/web/src/core/shortcuts/sidebar-shortcut.ts`, com botão visível no topo da barra lateral. Falta só conferir se a paleta de comandos lista o comando e se há dica visível do atalho (spec §2).
- [~] **Cadastrar por foto** (pedido; spec §4). Existe no Hoje, na paleta e nas coleções, com giro e destino (ADR-066, ADR-070). **Conflito de documentação:** o status diz "sem recorte (ADR-066)", mas o ROADMAP cita recorte por lado (ADR-071). Conferir no código e corrigir o documento que estiver errado.
- [~] **Música tocando no Hoje e na aba Música** (pedido; ADR-062). Hoje mostra faixa, artista, estado e reproduzir/pausar. Falta o que está na seção 3 abaixo.
- [~] **Kanban com cartões configuráveis** (pedido; ADR-060, ADR-061, ADR-074, ADR-078). Colunas, densidade e campos visíveis existem. Faltam os itens da seção 4.
- [~] **Design com Hallmark** (pedido). Não há registro de execução do Hallmark nas telas. Ver seção 2.

---

## 1. Notas: editor de estilo Notion, Word e Obsidian

Origem: pedido ("parecer com o Notion, MS Word ou Obsidian") e spec §1, passo 33.

- [~] Formatação Markdown com barra, atalhos Ctrl/⌘+B e I e continuação de listas (ADR-080). Falta o resto abaixo.
- [ ] Editor visual por blocos: títulos, listas, checklists, tabelas, links, código, citações e imagens. O Markdown gravado continua o mesmo formato (migração reversível, com teste de ida e volta).
- [ ] Comandos por barra (`/`) para inserir blocos.
- [ ] Índice gerado pelos títulos e modo foco.
- [ ] Histórico de versões com restauração.
- [ ] Links internos (`[[nota]]`) e backlinks.
- [ ] Pesquisa dentro da nota.
- [ ] Colagem sanitizada, URLs sanitizadas e exportação Markdown, HTML e PDF sem scripts.
- [ ] Diário continua privado e separado (já é assim; manter).
- [ ] Rascunho sem título (spec §1, ainda não entregue como edição de título).
- Critério de aceite: os 9 cenários de teste com relógio controlado da spec §1, passo 34, passam, incluindo medição de escritas por minuto.

## 2. Design premium com Hallmark

Origem: pedido ("melhorar design para parecer premium e exclusivo usando o plugin Hallmark") e spec §2.

- [ ] Procurar o plugin Hallmark no ambiente de implementação. Se não existir, registrar a limitação e seguir com os componentes atuais.
- [ ] Definir identidade própria: hierarquia tipográfica, espaçamento, contraste e ícones sempre com rótulo. Começar por Hoje, Notas, Música e Kanban.
- [ ] Aplicar o padrão aos demais módulos.
- [ ] Manter Vue, Tailwind, tokens semânticos, temas claro e escuro e pt-BR.
- [ ] Auditoria visual com capturas em desktop (1280×800) e celular (412×763), registrada no ADR.
- [ ] Medir contraste de cada tema depois da mudança (teste WCAG AA já existe e deve continuar passando).

## 3. Conexões e Música

Origem: pedido ("sinalizar a conexão com Spotify ou Discogs", "imagem do artista e da música", "mostre a música tocada") e spec §3.

**Sinalizar conexões**

- [ ] Em Configurações, separar "provedor disponível" de "conta conectada" (spec §3, passo 44).
- [ ] Mostrar estado persistente após recarregar: conta, última atualização bem-sucedida e erro com ação.
- [ ] Botões conectar, atualizar, reconectar e desconectar, com confirmação e revogação quando o serviço permitir.
- [ ] Nunca exibir token.
- [ ] Testar troca de conta, consentimento negado, expiração e revogação.
- [ ] Aplicar o mesmo padrão a Discogs e ListenBrainz e aos conectores futuros. Last.fm fica fora.

**Spotify**

- [~] Faixa atual, recentes e controles de reprodução (ADR-062). Falta: conta real testada (o dono precisa refazer a conexão).
- [ ] Controles avançar e voltar. Hoje só existe reproduzir e pausar, na tela Hoje.
- [ ] Mostrar capa, álbum, origem do dado, horário no fuso escolhido e link para o Spotify.
- [ ] Diferenciar "Tocando agora", "Pausada", "Última ouvida" e "Sem dados". Histórico nunca aparece como reprodução ao vivo.
- [ ] Sem conexão, oferecer configuração ou repertório manual.
- [ ] Atualizar só enquanto a tela estiver visível, com cache por usuário, Retry-After e direitos sobre as imagens.
- [ ] Não misturar o perfil público do ListenBrainz com a conta Spotify sem identificar a origem.

**Visual da Música**

- [ ] Foto do artista (quando permitida) e capa do álbum em cada faixa e no destaque da página Música.
- [ ] Alternativa acessível quando não houver imagem.
- [ ] Ícones acompanhados de rótulo nas ações da página.

**Discogs**

- [ ] Discogs como fonte opcional de metadados para coleções, nunca como reprodutor. Aguarda token.

## 4. Kanban e tarefas

Origem: pedido ("melhorar a parte de Kanban com mais customizações e animações", "adicionar descrição às tarefas") e spec §2, passo 40.

**Descrição de tarefas**

- [~] O contrato já tem o campo `description` (`packages/contracts/src/work.ts`). A tela de tarefas grava `description: ''` e não tem campo para editar a descrição.
- [ ] Campo de descrição no formulário de tarefa e no painel de detalhe, com contagem de caracteres, edição e exibição no cartão (uma linha truncada).
- [ ] Teste E2E desktop e celular e teste de regras para o campo.

**Cartões**

- [ ] Capa opcional no cartão.
- [ ] Etiquetas (com cor e nome).
- [ ] Progresso por cartão (checklist ou porcentagem).
- [ ] Ordem dentro da coluna persistida sem regravar o quadro inteiro.

**Colunas**

- [x] Criar, renomear, ocultar, cor, ordem e limite de trabalho em andamento (ADR-060).
- [ ] Mapear cada coluna a um estado canônico, e exigir destino para os cartões antes de remover uma coluna ocupada (spec §Decisões aprovadas, Kanban).
- [ ] Filtros salvos aplicados ao quadro.

**Interação e animação**

- [x] Arrastar entre colunas com mouse ou teclado e desfazer (ADR-061).
- [~] Animação de arrasto: ao segurar e começar a arrastar, o cartão levanta (ADR-079). Falta a verificação visual.
- [ ] Reordenar por toque e teclado, com alternativa por menu.
- [ ] Prévia do destino e transição curta.
- [ ] Reversão automática em falha do envio.
- [ ] Respeitar movimento reduzido.
- [ ] Não depender só de cor ou de animação para indicar o estado.
- [ ] Papéis do espaço: leitor não arrasta e não edita.

## 5. Hoje

Origem: pedido ("mostre a música tocada") e spec §Melhorias transversais, passo 22.

- [x] Blocos ocultáveis, reordenáveis e com largura, salvos na conta (ADR-036).
- [~] Widget de música (seção 3 acima).
- [ ] Widget de despesas, com o resumo do mês (dados já existem: finanças, ADR-054).
- [ ] Widget de hábitos, com os check-ins do dia (dados já existem: hábitos, ADR-045). Não precisa de regra nova.
- [ ] Ocultar valores privados em espaços compartilhados: despesas e saldos ficam mascarados até o usuário pedir para mostrar.
- [ ] Remover a repetição de "Espaço ativo" (aparece na barra lateral e no topo da página).

## 6. Carregamento: loaders e skeletons

Origem: pedido ("adicionar loaders e skeletons").

- [ ] Não existe componente de skeleton no projeto. Os carregamentos mostram só o texto "Carregando…" (12 ocorrências).
- [ ] Criar um componente de skeleton nos tokens do projeto, com movimento reduzido respeitado.
- [ ] Aplicar a Hoje, Tarefas, Notas, Coleções e Música.
- [ ] Loader pequeno nas ações (salvar, enviar, conectar) com o botão desabilitado e rótulo de estado para leitores de tela.
- [ ] Teste de que o skeleton some ao carregar e de que tem rótulo acessível.

## 7. Cadastro de itens por foto com IA

Origem: pedido ("cadastrar um item de uma coleção ou sem coleção por foto, com dados extraídos por IA") e spec §4, passos 52 e 53.

- [~] Captura por foto, giro e destino (ADR-066). Ver conflito de documentação na seção 0.
- [~] Leitura de texto de recibos com Cloud Vision (ADR-083): função `readReceipt` ativa, com analisador e teto mensal. Falta a interface de revisão no módulo Casa e o teste com uma nota real.
- [ ] Priorizar código de barras, ISBN e catálogos existentes antes de IA.
- [ ] Extração por IA pelo backend, com provedor configurável. Trocar de provedor não altera o cadastro.
- [ ] Nunca enviar a mesma imagem a mais de um serviço.
- [ ] Enviar a imagem só com consentimento explícito.
- [ ] Saída validada pelo contrato da coleção: tipo, nome, marca, modelo, autor ou artista, código e atributos do esquema.
- [ ] Não inventar dado ausente, preço nem nível de confiança.
- [ ] Origem e incerteza por campo. Comparar com duplicatas e permitir corrigir, rejeitar ou confirmar antes de gravar.
- [ ] Texto na foto é dado, nunca instrução para a IA.
- [ ] Sem chave, orçamento ou rede: edição manual, e nova tentativa só quando o usuário pedir.
- [ ] Foto principal e miniatura preservadas.
- [ ] Confirmar espaço antes de gravar.
- [ ] Testes com foto de código, livro e objeto sem código, com resposta simulada da IA.

## 8. Pesquisa, captura e edição offline

Origem: spec §Melhorias transversais, passos 20, 21 e 23.

- [ ] Pesquisa universal na paleta: notas, tarefas, arquivos, documentos e objetos, com filtros e verificação de acesso por resultado.
- [ ] Captura inteligente com sugestão de destino e aviso de possível duplicata por imagem ou código. Nunca mesclar automaticamente.
- [ ] Fila de sincronização por conta e espaço, recuperação após reinício e resolução de conflitos.
- [ ] Informar quais operações exigem rede.

## 9. Integração com o House Management (Casa 6)

Origem: pedido ("tenho um app chamado house management na pasta pai, quero integrá-lo aqui, ajude a reunir os requisitos") e spec §5.

**Progresso (ADR-084):** incremento 1 feito: pessoas, lista de compras, compras com três formas de rateio, saldos e acertos, em abas. Falta publicar as regras do Firestore e o hosting; grupos/casais, estoque, cardápio, e-mail, voz, orçamento e migração seguem pendentes.

### 9.1 Decisões já aprovadas (não reabrir)

- Migrar o House Management por completo para o módulo Casa do LifeOS, com todo o histórico. Não manter dois sistemas sincronizados.
- Validar a paridade por morador e por período antes da transição.
- Esta decisão não autoriza a migração de produção nem a exclusão da origem.
- Não copiar credenciais, dados reais, dependências do ambiente Claude nem estado global.
- Não alterar o projeto de origem.

### 9.2 O que existe hoje no projeto de origem

Fonte: `house-management-app/README.md` e `CONTEXT.md`, lidos sem alteração.

| Módulo           | Funcionalidade                                                                                                                                                            | Observação                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Início           | Saldo por pessoa, total do mês, sugestões de acerto, último cardápio, prévia da lista, últimas compras                                                                    | Só leitura                            |
| Lista de compras | Itens com estados (sugerido, pendente de aprovação, a comprar, no carrinho, comprado, indisponível, cancelado, adiado), aprovação em lote e arquivados                    | Estados em `constants.js`             |
| Produtos         | Catálogo de produtos                                                                                                                                                      | CRUD                                  |
| Compras          | Rascunho com vários itens e vários pagadores, divisão por casa, andar, casal, pessoa ou grupo personalizado, e "como foi calculado" por pessoa e item                     | Página mais complexa do projeto       |
| Rateio           | Igualitário, percentual, por quantidade, por peso, valores fixos e fixo mais proporcional                                                                                 | `src/lib/finance.js`                  |
| Talão por foto   | Leitura de talão com IA, preenche um rascunho de compra                                                                                                                   | Só existe dentro do Claude            |
| Despesas         | Relatório por casa, andar, casal e pessoa                                                                                                                                 | Só leitura                            |
| Acertos          | Registro de acertos e simplificação de dívidas                                                                                                                            | Lógica em `finance.js`                |
| Cardápio semanal | Importa o e-mail do cardápio, revisa, edita, reenvia por e-mail e cria itens na lista                                                                                     | Reenvio exige Gmail ou Cloud Function |
| Inventário       | Cadastro e ditado por voz                                                                                                                                                 | Ditado só dentro do Claude            |
| Acordos          | Regras e combinados da casa                                                                                                                                               |                                       |
| Configuração     | Nome da casa, pessoas, casais, grupos personalizados, vínculo de contas, destinatários de e-mail, exportar e importar backup em JSON, acessos e convites (admin e membro) | Só admin altera a estrutura           |
| Preços           | Rotina de preços (agendada no Claude, grava em `priceWatch/latest`)                                                                                                       |                                       |
| Notificações     | Firebase Cloud Messaging (PWA)                                                                                                                                            |                                       |

### 9.3 Pontos fracos do projeto de origem

- As regras do Firestore são permissivas: qualquer conta autenticada tem acesso total. Não migrar esse modelo.
- Três recursos não têm alternativa fora do Claude: reenvio do cardápio por Gmail, ditado por voz e leitura de talão por IA.
- A tela de configuração tem um texto de permissões que ficou desatualizado.
- A tabela de contas vinculadas mostra o uid em vez do nome no modo Firebase.
- Há um seletor de grupo duplicado em `Compras.jsx`, em vez de reutilizar `GroupPicker.jsx`.
- O número de moradores é fixo em seis no documento de contexto. A spec pede para não fixar seis.
- Os testes cobrem só ingestão e regras (`tests/ingest`, `tests/rules`). Não há teste da lógica de rateio, de acerto nem de centavos. Antes da migração, escrever esses testes no LifeOS, com os exemplos reais.
- O dinheiro é guardado em centavos inteiros, o que é coerente com a spec. Mas a quantidade é um número decimal convertido com `parseFloat`, e o arredondamento usa `Math.round` em mais de um lugar. A regra de arredondamento precisa ser escrita antes de copiar.

### 9.4 Requisitos da migração (spec §5)

- [ ] **Mapeamento:** casa vira espaço compartilhado. Distinguir morador, grupo, convidado e conta autenticada. Não fixar seis moradores.
- [ ] **Matriz de paridade:** para cada recurso, origem → destino → responsável → regra de acesso → teste de paridade. Escrever antes de migrar.
- [ ] **Histórico:** preservar entradas e saídas de moradores e todo o histórico de compras, acertos e acordos.
- [ ] **Acesso:** acertos e acordos visíveis só para quem participa. Finanças pessoais nunca expostas.
- [ ] **Dinheiro:** unidades mínimas inteiras, moeda por lançamento. Não converter ao trocar a preferência de moeda.
- [ ] **Rateio:** igual, por item, percentual ou valores fixos, com arredondamento determinístico. A soma é validada exata no backend.
- [ ] **Teste obrigatório:** 10,00 € divididos entre três pessoas (3,33 + 3,33 + 3,34, com a regra de arredondamento escolhida e documentada).
- [ ] **Casos de teste:** descontos, devoluções, pagamentos parciais, saída de morador, ajustes concorrentes.
- [ ] **Fluxo de aceite:** lista → compra com talão → itens e descontos revisados → estoque → uma única despesa → divisão por participantes → saldos → acerto.
- [ ] **Sem duplicar:** reenvio da mesma compra não cria segunda despesa.
- [ ] **Acerto não é despesa:** transferência de acerto não conta como nova despesa.
- [ ] **Migração:** simulação primeiro, backup e restauração verificados, mapeamento de IDs e moradores, importação idempotente, relatório de diferenças, reconciliação de saldos e plano de reversão.
- [ ] **Sem escrita na origem** e sem sincronização bidirecional por padrão.
- [ ] **Orçamentos por categoria**, alertas e gráficos acessíveis (fase 6).
- [ ] **Sugestão de lista** pelas faltas do cardápio e do estoque, só efetivada após revisão, sem duplicar produtos já incluídos.
- [ ] **Talão, voz, e-mail do cardápio:** reutilizar a captura por foto e os anexos do LifeOS. Os provedores de IA e de e-mail seguem a regra de provedor configurável da spec.
- [ ] **Preços:** rotina de preços com fonte e frequência decididas.

### 9.5 Decisões do dono (respondidas em 2026-12-22)

1. **Projeto de origem:** `house-management-app-bbb50` (Firebase). A leitura é só de leitura; nada é escrito nem apagado lá.
2. **Acesso dos moradores:** cada um entra pelo método que preferir (Google ou link por e-mail). O LifeOS aceita os dois.
3. **Cardápio por e-mail:** reenvio pelo Resend. Chave em `RESEND_API_KEY` (Secret Manager). Ver [CASA_PARIDADE.md](CASA_PARIDADE.md), seção 5.
4. **IA para talão e foto:** Gemini ou outro provedor de fácil configuração. **Pendente de você:** a camada gratuita do Gemini usa o conteúdo para melhorar produtos do Google, e talões têm dados financeiros. Escolha entre camada paga com cobrança ativada, outro provedor, ou sem IA (edição manual).
5. **Preços e migração:** a migração passa para o LifeOS somente nos casos sem custo. O Resend cabe na cota gratuita; a IA depende da escolha do item 4; a rotina de preços fica pendente até confirmar onde roda (ver matriz, linha 13).

Feito em 2026-12-22: o projeto de origem foi lido com a conta do dono, só em leitura. O backup ficou fora do repositório. Resultado: a casa tem 6 pessoas, 2 casais, 19 itens de lista e 1 cardápio; não há compras, acertos nem inventário reais (ver [CASA_PARIDADE.md](CASA_PARIDADE.md), seção 0). Próximo passo: criar o segredo `RESEND_API_KEY` no seu terminal (`firebase functions:secrets:set RESEND_API_KEY`) e decidir a IA (item 4). Nenhum valor de chave deve ser colado no chat.

Documento de paridade: [CASA_PARIDADE.md](CASA_PARIDADE.md) (rascunho, sem dado real ainda).

---

## 10. Demais fases da especificação

Estas entregas já estão nas fases do [ROADMAP.md](ROADMAP.md). Aqui está só o que falta, sem repetir o que já está marcado lá.

- [ ] **Fase 3:** Google Calendar com leitura primeiro, CalDAV, mapas e tempo de deslocamento, FCM e e-mail com consentimento e preferências. Depende de credenciais.
- [ ] **Fase 5:** reagendar e arquivar entrevistas preservando o histórico; currículo versionado ligado à candidatura; estudos, faculdade e carta de condução; metas e gráficos de leitura e violão; lembretes, rotinas matinal e noturna; foco ligado a tarefas e projetos sem duplicar minutos.
- [ ] **Fase 6:** viagens com roteiro, datas, locais e orçamento; mapas mentais com Vue Flow e alternativa em lista; vínculos entre entidades com navegação reversa e revalidação de acesso nas duas pontas.
- [ ] **Fase 7:** Gmail com leitura mínima e rascunhos revisáveis; GitHub com issues e PRs, sem escrita automática; extensão Chrome MV3 para captura; servidor MCP com escopos e auditoria; chat com IA opcional, importação de conversas e busca semântica opt-in, com autorização antes da busca.
- [ ] **Fase 8:** Lighthouse antes e depois em build de produção, alvo ≥ 90; WCAG 2.2 AA com axe, teclado e leitor de tela real; PWA em celular real, com instalação, atualização, offline, reconexão e logout sem vazar cache; imposição da CSP depois de coletar as violações; backup com restauração ensaiada; guia de deploy, rollback e custos.

## 11. Pendências de dados e de ambiente (ações suas)

- [ ] Recriar o bucket do Storage em `us-east1`. Depois, publicar as regras com `firebase deploy --only storage --project life-os-c856a`.
- [ ] Refazer a conexão do Spotify, para liberar a leitura da faixa atual.
- [ ] Validar o Spotify com a conta do dono.
- [ ] Publicar as regras do Firestore pendentes (notas com histórico, cartões com capa e etiquetas, rascunhos sem título). Só com a sua autorização.
- [ ] Firefox: o teste "duas abas" de `notas-protecao.spec.ts` continua pulado só no Firefox. Verificar pelo CI quando o Firefox estiver disponível.

---

## Ordem sugerida

Seguindo o que a spec pede (incrementos verticais, spec §7), e levando em conta o que já existe:

1. **Rápido e de alto valor:** descrição de tarefas (seção 4), skeletons e loaders (seção 6), widgets de hábitos e despesas no Hoje (seção 5). Não dependem de regra nova.
2. **Conexões e música:** sinalização de conexão e controles do Spotify (seção 3).
3. **Design e Kanban:** Hallmark nas quatro telas-chave, depois cartões com capa, etiquetas e progresso (seções 2 e 4).
4. **Notas no estilo editor:** blocos, comandos por barra e backlinks (seção 1).
5. **Captura por foto com IA** (seção 7), depois da decisão sobre o provedor.
6. **Casa 6:** matriz de paridade e testes de rateio primeiro; migração só depois das decisões da seção 9.5.
7. **Demais fases** (seção 10).
