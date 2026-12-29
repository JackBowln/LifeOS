---
id: LIFE-49
title: Adicionar chat com IA e busca semântica
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-29T12:43:09Z'
field_updated_at:
  status: '2026-12-29T12:43:09.431Z'
  assignee: '2026-12-29T12:18:34.025Z'
  content: '2026-12-29T12:43:09.431Z'
labels:
  - ia
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/.env.example
  - apps/web/e2e/auth.spec.ts
  - apps/web/e2e/favoritas.spec.ts
  - apps/web/e2e/shell.spec.ts
  - apps/web/src/app/AppShell.vue
  - apps/web/src/app/navigation.test.ts
  - apps/web/src/core/config/env.ts
  - apps/web/src/core/spaces/spaces.api.ts
  - apps/web/src/core/spaces/spaces.store.ts
  - apps/web/src/modules/registry/index.ts
  - apps/web/src/modules/registry/registry.test.ts
  - apps/web/src/modules/spaces/SpacesPage.vue
  - docs/ARCHITECTURE.md
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - functions/src/application/mcp.service.ts
  - functions/src/domain/errors.ts
  - functions/src/endpoints/callables.ts
  - functions/src/index.ts
  - functions/src/infrastructure/mcp-store.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/spaces.ts
  - tests/rules/deny-by-default.test.ts
  - tests/rules/vitest.config.ts
  - apps/web/e2e/assistente.spec.ts
  - apps/web/src/app/AssistantNoticeBar.vue
  - apps/web/src/app/PlannedModulePage.test.ts
  - apps/web/src/modules/assistant/AssistantPage.vue
  - apps/web/src/modules/assistant/AssistantSettingsPanel.vue
  - apps/web/src/modules/assistant/SourceList.vue
  - apps/web/src/modules/assistant/assistant.api.ts
  - functions/src/application/assistant-provider.ts
  - functions/src/application/assistant.service.ts
  - functions/src/application/records.ts
  - functions/src/endpoints/assistant.ts
  - functions/src/infrastructure/assistant-store.test.ts
  - functions/src/infrastructure/assistant-store.ts
  - functions/src/infrastructure/gemini.test.ts
  - functions/src/infrastructure/gemini.ts
  - functions/src/infrastructure/record-reader.ts
  - packages/contracts/src/assistant.ts
priority: low
type: feature
ordinal: 53000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-29T12:18:34Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T12:43:09Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Chat com IA e busca por significado na página do Assistente. Lê tarefas, projetos, caixa de entrada, notas e itens das coleções, e propõe capturas que a pessoa confirma. Importar conversas exportadas ficou em tarefa própria.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sem chave e orçamento o recurso fica desativado
- [x] #2 A busca semântica é opcional e confere o acesso antes de buscar
- [x] #3 O servidor confere espaço, papel e autorização do espaço a cada leitura; espaço compartilhado só entra com autorização do dono dele e aviso aos membros
- [x] #4 O servidor impõe o teto de US$ 5 por mês no app e 30 perguntas por pessoa por dia, e a tela avisa quando um deles é atingido
- [x] #5 As respostas mostram os registros de origem, e o app diz quando não encontrou nada
- [x] #6 Uma captura proposta só é criada depois que a pessoa confirma
- [x] #7 As conversas ficam privadas na conta e podem ser apagadas
- [x] #8 Texto malicioso em um registro não grava nada nem alcança outro espaço
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Começa depois do commit da LIFE-48, porque reaproveita a leitura dela.
1. Contratos em packages/contracts/src/assistant.ts: pergunta, resposta com fontes, captura proposta, conversa e autorização do espaço.
2. Leitura: extrair de mcp.service.ts a parte que confere papel e filtra campos, e acrescentar os itens das coleções. O MCP não ganha as coleções.
3. Provedor em functions/src/infrastructure, com a conta de serviço, como em vision.ts: sem chave. Modelos gemini-3.5-flash-lite e gemini-embedding-2: o gemini-embedding-001 não atende no endpoint da UE. O português consta na documentação; a qualidade não foi medida.
4. Serviço: reserva do custo máximo antes de cada chamada e acerto depois, limite diário por pessoa, ferramentas só de leitura e fontes conferidas pelo servidor.
5. Busca por significado opcional: vetores guardados só no servidor, refeitos quando o registro muda e comparados em memória, até 500 registros por tipo. Sem índice vetorial.
6. Conversas gravadas e lidas só por funções, sem mudar as regras do Firestore. Apagar remove de vez.
7. Tela em modules/assistant, ligada por VITE_ASSISTANT; no servidor, recurso desativado sem configuração e orçamento.
8. Testes: falha do provedor, limites, espaço de outra pessoa, espaço sem autorização, texto malicioso e E2E em desktop e celular com respostas de exemplo.
9. ADR, INTEGRATIONS.md, IMPLEMENTATION_STATUS.md, tarefa e linha da planilha.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Chat e busca por significado em /assistente, com Gemini no Google Cloud (ADR-150). As respostas citam os registros de origem ou dizem que não encontraram. Capturas só nascem após confirmação. O servidor confere espaço, papel e autorização a cada leitura e para em US$ 5 por mês e 30 usos por pessoa por dia.

Verificação: pnpm check passou (224 testes de regras e servidor nos emuladores). E2E completo: 519 passaram e 1 falhou (casa.spec.ts, LIFE-81, fora desta mudança); repetido 8 vezes, passou em todas. Fluxo do assistente coberto em desktop e celular, com respostas de exemplo.

Riscos: nunca testado com o Google; qualidade em português e custo real por medir. Desligado em produção até o dono seguir os passos de docs/INTEGRATIONS.md. Importar conversas ficou na LIFE-114.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-29T12:13:55Z by @claude

> Qual provedor de IA o chat e a busca usam?

Answered 2026-12-29T12:13:55Z by @dono

> Google Cloud, no projeto atual: Gemini 3.5 Flash-Lite para o chat e o modelo de embeddings do Google para a busca. Estimativa de US$ 2 por mês com 300 perguntas.

### Q2

Asked 2026-12-29T12:13:55Z by @claude

> Qual teto de gasto o servidor impõe?

Answered 2026-12-29T12:13:56Z by @dono

> US$ 5 por mês para o app inteiro e até 30 perguntas por pessoa por dia. Ao atingir, o chat para e a tela avisa.

### Q3

Asked 2026-12-29T12:13:56Z by @claude

> Em quais espaços o chat pode ler, já que os compartilhados têm textos de outras pessoas?

Answered 2026-12-29T12:13:56Z by @dono

> No espaço pessoal, quando a própria pessoa liga o chat. Em um espaço compartilhado, só se o dono dele autorizar, com aviso a todos os membros.

### Q4

Asked 2026-12-29T12:13:56Z by @claude

> Que registros o chat e a busca usam?

Answered 2026-12-29T12:13:56Z by @dono

> Tarefas, projetos, caixa de entrada, notas e itens das coleções. O diário e o resto ficam de fora.

### Q5

Asked 2026-12-29T12:13:56Z by @claude

> O chat só lê ou também cria registros?

Answered 2026-12-29T12:13:56Z by @dono

> Lê e propõe capturas para a caixa de entrada. O item só é criado quando a pessoa confirma.

### Q6

Asked 2026-12-29T12:13:56Z by @claude

> As conversas ficam guardadas?

Answered 2026-12-29T12:13:56Z by @dono

> Sim, na conta de cada pessoa, privadas e com opção de apagar.

### Q7

Asked 2026-12-29T12:13:56Z by @claude

> Onde o chat aparece?

Answered 2026-12-29T12:13:56Z by @dono

> Na página do Assistente, em /assistente, com o chat e a busca por significado juntos.

### Q8

Asked 2026-12-29T12:13:56Z by @claude

> Como dividir a entrega e em que ordem fazer?

Answered 2026-12-29T12:13:56Z by @dono

> Primeiro o commit da LIFE-48; depois chat e busca na LIFE-49. Importar conversas exportadas vira tarefa nova.
<!-- SECTION:QUESTIONS:END -->
