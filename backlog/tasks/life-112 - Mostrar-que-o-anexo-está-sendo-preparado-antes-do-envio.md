---
id: LIFE-112
title: Mostrar que o anexo está sendo preparado antes do envio
status: To Do
assignee: []
created_date: '2026-12-28T10:36:09Z'
labels:
  - colecoes
milestone: m-2
dependencies: []
priority: low
type: enhancement
ordinal: 112000
workflow_history:
  - at: '2026-12-28T10:36:09Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ao escolher um arquivo, o app confere a cota numa função do servidor antes de mostrar o progresso. Na primeira chamada isso pode levar alguns segundos, e a tela continua dizendo Nenhum arquivo, como se a escolha não tivesse funcionado. Visto em um E2E da LIFE-42 em 2026-12-28.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Logo após escolher o arquivo, o campo mostra que ele está sendo preparado, até o progresso ou um erro aparecer
- [ ] #2 Escolher o arquivo de novo durante a preparação não cria um anexo repetido
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
