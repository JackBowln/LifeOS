---
id: LIFE-113
title: Enviar notificações push no celular e no computador
status: To Do
assignee: []
created_date: '2026-12-28T16:14:55Z'
labels:
  - conexoes
milestone: m-2
dependencies:
  - LIFE-65
priority: low
type: feature
ordinal: 113000
workflow_history:
  - at: '2026-12-28T16:14:55Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Separada da LIFE-65 pelo dono em 2026-12-28. Avisar com o app fechado, por exemplo no horário de um hábito. No iPhone e iPad exige o app instalado na tela inicial. Falta decidir quais avisos vão por push.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A notificação só sai depois que a pessoa liga aquele tipo e permite no navegador
- [ ] #2 A notificação chega com o app fechado, em celular e computador
- [ ] #3 Desligar o tipo ou sair da conta interrompe o envio naquele aparelho
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
