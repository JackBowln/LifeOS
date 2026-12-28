---
id: LIFE-45
title: Integrar o Gmail com leitura mínima e rascunhos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-28T17:40:18Z'
field_updated_at:
  status: '2026-12-28T17:40:18.452Z'
  assignee: '2026-12-28T17:24:53.806Z'
  content: '2026-12-28T17:40:18.452Z'
labels:
  - conexoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/.env.example
  - apps/web/e2e/design.spec.ts
  - apps/web/e2e/emails.spec.ts
  - apps/web/src/core/config/env.ts
  - apps/web/src/core/integrations/connection.logic.ts
  - apps/web/src/core/integrations/integrations.api.ts
  - apps/web/src/core/integrations/status.test.ts
  - apps/web/src/core/integrations/status.ts
  - apps/web/src/modules/inbox/InboxPage.vue
  - apps/web/src/modules/registry/index.ts
  - apps/web/src/modules/registry/registry.test.ts
  - apps/web/src/modules/settings/ConnectionCard.vue
  - apps/web/src/modules/settings/IntegrationsSection.vue
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - functions/src/endpoints/integrations.ts
  - functions/src/index.ts
  - functions/src/infrastructure/integrations.ts
  - functions/src/integrations/google-calendar.ts
  - functions/src/integrations/service.test.ts
  - functions/src/integrations/service.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/integrations.ts
  - apps/web/e2e/gmail.spec.ts
  - apps/web/src/core/gmail/GmailList.vue
  - apps/web/src/core/gmail/gmail.store.ts
  - apps/web/src/core/gmail/html-text.test.ts
  - apps/web/src/core/gmail/html-text.ts
  - apps/web/src/modules/gmail/DraftSheet.vue
  - apps/web/src/modules/gmail/GmailPage.vue
  - apps/web/src/modules/gmail/MessageView.vue
  - apps/web/src/modules/inbox/GmailSection.vue
  - functions/src/integrations/gmail.test.ts
  - functions/src/integrations/gmail.ts
  - packages/contracts/src/gmail.test.ts
  - packages/contracts/src/gmail.ts
priority: low
type: feature
ordinal: 49000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T17:24:53Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T17:40:18Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A leitura usa escopo mínimo
- [x] #2 Nenhum rascunho é enviado sem revisão
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Contratos: provedor gmail, escopos gmail.readonly e gmail.compose, lista, mensagem e rascunho com limites
2. Funções próprias com três segredos GMAIL_*; tokens cifrados como no GitHub; API de dados só com leitura (GET) e criação de rascunho
3. Revogar um token do Google derruba todas as permissões do projeto: Gmail e Google Calendar só revogam no Google quando o outro não está conectado
4. App: VITE_GMAIL, cartão em Configurações, página E-mails com busca e leitura, bloco na Caixa de entrada
5. O corpo do e-mail aparece só como texto, sem HTML nem imagens remotas
6. Testes unitários e E2E em desktop e celular; ADR-147, INTEGRATIONS e IMPLEMENTATION_STATUS
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Escopos conferidos na documentação do Google em 2026-12-28. gmail.readonly é o menor que lê a mensagem inteira, como o dono pediu. Critério 2: um teste confere que só leituras e a criação de rascunho chegam ao Gmail. O item E-mails do menu deixou ambíguo um localizador do E2E da LIFE-65, que foi corrigido.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Página E-mails com lista, busca, leitura só em texto e criação de rascunhos; cinco últimos na Caixa de entrada; conexão em Configurações, com tokens cifrados. O LifeOS não envia nem guarda e-mails. Gmail e Google Calendar só revogam no Google quando o outro não está conectado. Verificado: lint, formatação, tipos, testes unitários (também com a configuração do CI), regras e build; E2E completo em desktop e celular com 504 passando e 1 falha de localizador, corrigida e repetida com sucesso. Não verificado: conta real do Gmail. Nada publicado; desligado até existirem os segredos GMAIL_* e VITE_GMAIL=true (ADR-147).
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T17:24:53Z by @claude

> O que o LifeOS pode ler no Gmail: só cabeçalhos (gmail.metadata) ou a mensagem inteira (gmail.readonly)?

Answered 2026-12-28T17:24:54Z by @dono

> Tudo: a mensagem inteira. Lida na hora, sem guardar mensagens no banco.

### Q2

Asked 2026-12-28T17:24:53Z by @claude

> O menor escopo para criar rascunhos (gmail.compose, restrito) também permite enviar. Aceita?

Answered 2026-12-28T17:24:54Z by @dono

> Aceito. O app só cria rascunhos, sem função de envio, e um teste confere isso.

### Q3

Asked 2026-12-28T17:24:53Z by @claude

> Onde os e-mails e o formulário de rascunho aparecem?

Answered 2026-12-28T17:24:54Z by @dono

> Página E-mails e também na Caixa de entrada.
<!-- SECTION:QUESTIONS:END -->
