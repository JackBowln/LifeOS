---
id: LIFE-125
title: Abrir o app com sinal ruim pela cópia do aparelho
status: To Do
assignee: []
created_date: '2027-01-01T21:52:38Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
references:
  - docs/DECISIONS.md
priority: low
type: bug
ordinal: 125000
workflow_history:
  - at: '2027-01-01T21:52:38Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Quando o aparelho acha que tem internet, mas o servidor não responde (metrô, elevador, Wi-Fi sem saída), o app fica em Abrindo o LifeOS. Nos testes não abriu em 90 s, mesmo com a cópia neste aparelho ligada. Com a rede desligada de fato, abre. Achado na LIFE-55: o login e a preparação da conta esperam o servidor antes de mostrar os dados guardados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Com a cópia ligada e o servidor sem responder, as tarefas guardadas aparecem em até 10 segundos
- [ ] #2 Quando o servidor volta a responder, os dados atualizam e a fila é enviada sem recarregar
- [ ] #3 Uma sessão encerrada em outro aparelho continua sendo encerrada neste quando há resposta do servidor
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
