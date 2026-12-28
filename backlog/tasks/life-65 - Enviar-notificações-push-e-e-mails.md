---
id: LIFE-65
title: Enviar notificações push e e-mails
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-28T16:31:43Z'
field_updated_at:
  status: '2026-12-28T16:31:43.437Z'
  assignee: '2026-12-28T16:14:10.117Z'
  content: '2026-12-28T16:31:43.437Z'
labels:
  - conexoes
milestone: m-2
dependencies:
  - LIFE-62
references:
  - docs/ROADMAP_PENDENTE.md
modified_files:
  - apps/web/.env.example
  - apps/web/e2e/shell.spec.ts
  - apps/web/src/core/config/env.ts
  - apps/web/src/core/integrations/status.test.ts
  - apps/web/src/core/integrations/status.ts
  - apps/web/src/core/spaces/spaces.api.ts
  - apps/web/src/modules/automations/AutomationsPage.vue
  - apps/web/src/modules/casa/CasaMenu.vue
  - apps/web/src/modules/settings/SettingsPage.vue
  - apps/web/src/modules/spaces/SpacesPage.vue
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - firestore.rules
  - functions/src/application/casa-menu.service.ts
  - functions/src/domain/errors.ts
  - functions/src/endpoints/callables.ts
  - functions/src/index.ts
  - functions/src/infrastructure/casa-menu-store.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/spaces.ts
  - tests/rules/vitest.config.ts
  - apps/web/e2e/emails.spec.ts
  - apps/web/src/core/preferences/email-preferences.ts
  - apps/web/src/modules/settings/EmailsSection.vue
  - functions/src/application/emails.service.test.ts
  - functions/src/application/emails.service.ts
  - functions/src/endpoints/emails.ts
  - functions/src/infrastructure/email-store.test.ts
  - functions/src/infrastructure/email-store.ts
  - packages/contracts/src/emails.ts
  - tests/rules/emails.test.ts
priority: low
type: feature
ordinal: 48000
workflow_history:
  - at: '2026-12-22T16:27:45Z'
    status: To Do
  - at: '2026-12-28T16:14:10Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T16:31:43Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O envio só ocorre com consentimento e preferências por tipo
- [x] #2 Convites e verificações podem ir por e-mail
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Preferências de e-mail por conta (emailPreferences/{uid}): resumo diário com horário e cardápio, tudo desligado até a pessoa ligar
2. sendInviteEmail: o dono envia o link de um convite já criado; texto fixo, limite por dia
3. sendDailyDigests: rotina de hora em hora, com contagens de tarefas e documentos no fuso da pessoa, uma vez por dia
4. sendCasaMenu passa a respeitar a preferência de cada membro
5. Telas: Configurações > E-mails e botão no convite; VITE_EMAIL desliga em produção até o dono configurar
6. Testes (unitário, regras, armazenamento no emulador, E2E), ADR-145 e documentos
Fora: push (LIFE-113). A confirmação de conta continua pelo Firebase.
<!-- SECTION:PLAN:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Convites e resumo diário por e-mail pelo Resend, com consentimento por tipo em Configurações > E-mails (ADR-145). O cardápio da Casa agora só vai a quem o ligou. A confirmação de conta continua pelo Firebase. Push ficou para a LIFE-113, por decisão do dono. Verificado: lint, formatação, tipos, unitários, 199 testes com emulador do Firestore, build e E2E em desktop e celular. Na suíte E2E completa, 474 passaram e 5 falharam: duas pela contagem de grupos em Configurações, corrigida, e três em telas não alteradas, só no desktop; os arquivos passaram duas vezes na repetição. Não verificado: envio real, domínio no Resend e a rotina rodando no Cloud Scheduler. Nada foi publicado; VITE_EMAIL fica desligado até o dono configurar.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T16:12:13Z by @claude

> Quais avisos vão por push no celular e no computador?

Answered 2026-12-28T16:14:09Z by @dono

> Nenhum push agora. O push vira outra tarefa.

### Q2

Asked 2026-12-28T16:12:13Z by @claude

> O que vai por e-mail, além da confirmação de conta que o Firebase já envia?

Answered 2026-12-28T16:14:09Z by @dono

> Convites e resumo diário. A confirmação de conta continua pelo Firebase.

### Q3

Asked 2026-12-28T16:12:13Z by @claude

> Há um domínio próprio para verificar no Resend? Sem ele, o remetente de teste só entrega ao dono da conta.

Answered 2026-12-28T16:14:09Z by @dono

> Há um domínio próprio. Fica o passo a passo para verificá-lo e definir MAIL_FROM.

### Q4

Asked 2026-12-28T16:12:14Z by @claude

> Em que horário sai o resumo diário, se houver?

Answered 2026-12-28T16:14:09Z by @dono

> Cada pessoa escolhe, com 08:00 já preenchido.
<!-- SECTION:QUESTIONS:END -->
