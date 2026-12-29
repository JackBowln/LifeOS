---
id: LIFE-47
title: Criar extensão do Chrome para captura
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-29T10:35:19Z'
field_updated_at:
  status: '2026-12-29T10:35:19.018Z'
  assignee: '2026-12-28T18:42:03.699Z'
  content: '2026-12-29T10:35:19.018Z'
labels:
  - conexoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
documentation:
  - docs/INTEGRATIONS.md
modified_files:
  - README.md
  - apps/web/src/core/work/work.store.ts
  - apps/web/src/modules/inbox/InboxPage.vue
  - docs/ARCHITECTURE.md
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
  - docs/INTEGRATIONS.md
  - eslint.config.js
  - package.json
  - packages/contracts/src/work.test.ts
  - packages/contracts/src/work.ts
  - pnpm-lock.yaml
  - pnpm-workspace.yaml
  - apps/web/e2e/extensao.spec.ts
  - extension/package.json
  - extension/popup.html
  - extension/public/icon-128.png
  - extension/public/manifest.json
  - extension/src/PopupPage.vue
  - extension/src/chrome.d.ts
  - extension/src/firebase.ts
  - extension/src/main.ts
  - extension/src/manifest.test.ts
  - extension/src/popup.css
  - extension/tsconfig.json
  - extension/vite.config.ts
priority: low
type: feature
ordinal: 51000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T18:42:03Z'
    from: To Do
    status: In Progress
  - at: '2026-12-29T10:35:19Z'
    from: In Progress
    status: Done
    checked: {ac: [1], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A extensão MV3 envia a página atual para a caixa de entrada
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Contratos: montar o item da caixa em um só lugar (app e extensão), texto da captura e link de captura.
2. App: Caixa de entrada preenchida por #captura=, sem gravar sozinha.
3. Pacote extension/: Manifest V3 com activeTab e scripting, janela com Salvar e Abrir no LifeOS.
4. Testes: unitários, E2E com a extensão no Chromium e os emuladores, E2E da tela no celular.
5. ADR, INTEGRATIONS, IMPLEMENTATION_STATUS, ARCHITECTURE e planilha.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
E2E em celular: exceção aprovada pelo dono (pergunta 4). A extensão é testada no Chromium de desktop; no celular, a Caixa de entrada preenchida.
Na suíte completa, um teste do Gmail (desconectar) falhou uma vez por tempo e passou nas 24 repetições seguintes.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Extensão MV3 em extension/, com activeTab e scripting. Envia título, link e texto selecionado, salvando na própria extensão ou abrindo o LifeOS preenchido. Sem regra nem função nova (ADR-148).
Verificado: pnpm check; E2E com a extensão carregada no Chromium e os emuladores; E2E da Caixa de entrada em desktop e celular.
Não verificado: Chrome do dono, conta real e site publicado. Abrir no LifeOS depende de publicar o site.
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T18:42:03Z by @claude

> Como a extensão envia a página para a caixa de entrada?

Answered 2026-12-28T18:42:03Z by @dono

> As duas opções, e a pessoa escolhe: salvar na própria extensão ou abrir o LifeOS com a captura preenchida.

### Q2

Asked 2026-12-28T18:42:03Z by @claude

> O que capturar da página?

Answered 2026-12-28T18:42:03Z by @dono

> Título, link e o texto selecionado.

### Q3

Asked 2026-12-28T18:42:04Z by @claude

> Em qual espaço a captura cai?

Answered 2026-12-28T18:42:04Z by @dono

> No espaço ativo do app. Ao salvar pela extensão, ela mostra a lista de espaços e lembra a última escolha.

### Q4

Asked 2026-12-28T18:42:04Z by @claude

> Extensão do Chrome não roda no celular. Como tratar o item de E2E em desktop e celular?

Answered 2026-12-28T18:42:04Z by @dono

> A extensão é testada no desktop. No celular, o teste cobre a Caixa de entrada do app preenchida pela extensão.
<!-- SECTION:QUESTIONS:END -->
