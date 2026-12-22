---
id: LIFE-58
title: Autorizar a publicação das regras do Firestore
status: To Do
assignee:
  - '@dono'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2026-12-22T22:15:09Z'
field_updated_at:
  content: '2026-12-22T22:15:09.095Z'
labels:
  - acao-do-dono
  - casa
milestone: m-0
dependencies: []
references:
  - docs/DECISIONS.md
  - firestore.rules
priority: high
type: task
ordinal: 62000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2026-12-22T22:15:09Z'
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Segundo o ADR-084, sem as regras a Casa recusa pessoas e lista em produção. O Claude pode publicar após autorização explícita. As regras no repositório já aceitam os novos blocos do Hoje (LIFE-3, até 9). Publicar as regras antes do hosting: com as regras antigas, o site novo não salva nenhuma preferência na conta (ADR-086).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 O dono autorizou a publicação
- [ ] #2 Regras e hosting foram publicados e a Casa grava em produção
<!-- AC:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
LIFE-8 (ADR-093): os cartões do Kanban têm campos novos. Publicar regras e funções antes do hosting; com a função antiga, a limpeza de anexos apagaria as capas.

LIFE-9 (ADR-094): o arraste no Kanban grava a posição do cartão. Com as regras antigas, arrastar para outra coluna é recusado: publicar as regras antes do hosting.

LIFE-10 (ADR-095): as notas guardam imagens enviadas. Publicar as funções antes do hosting; com a função antiga, a limpeza de anexos apagaria essas imagens.

2026-12-22: regras, 24 funções e site publicados na versão c5935e9, após CI verde e backup. Falta o dono gravar algo na Casa com a própria conta para concluir o critério 2.
<!-- SECTION:NOTES:END -->
