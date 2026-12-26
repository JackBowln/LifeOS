---
id: LIFE-107
title: Mostrar feriados no Calendário e em Folgas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-25T22:38:30Z'
updated_date: '2026-12-26T18:14:22Z'
field_updated_at:
  status: '2026-12-26T18:14:22.929Z'
  assignee: '2026-12-26T18:00:08.800Z'
  content: '2026-12-26T18:14:22.929Z'
labels:
  - pedido
  - agenda
milestone: m-1
dependencies:
  - LIFE-100
priority: medium
type: feature
ordinal: 107000
workflow_history:
  - at: '2026-12-25T22:38:30Z'
    status: To Do
  - at: '2026-12-26T18:00:08Z'
    from: To Do
    status: In Progress
  - at: '2026-12-26T18:14:22Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5, 6, 7, 8], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O Calendário marca os feriados nacionais de Portugal e do Brasil, e tocar no dia mostra o nome. Folgas mostra o feriado ao lado da data. Países e feriados municipais são escolhidos em Configurações e ficam na conta. Publicar as regras do Firestore depende de autorização.

Pedido do dono em 2026-12-25. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Com Portugal ligado, o Calendário marca os 13 feriados nacionais do ano, e tocar no dia mostra o nome e o país
- [x] #2 Com o Brasil ligado, os 10 feriados nacionais também aparecem, e uma data comum aos dois países aparece uma vez com os dois nomes de país
- [x] #3 Carnaval nos dois países e, no Brasil, Cinzas e Corpus Christi aparecem como ponto facultativo, nunca como feriado
- [x] #4 Um feriado municipal com dia, mês e nome pode ser adicionado e removido e repete todo ano; data inexistente, nome vazio ou item repetido são recusados com mensagem
- [x] #5 Folgas mostra o feriado ao lado do dia, mesmo sem ninguém registrado
- [x] #6 A escolha fica na conta e vale em outro aparelho; quem nunca escolheu começa só com Portugal
- [x] #7 Desligar todos os países e remover os municipais tira as marcas, e isso continua após recarregar
- [x] #8 O leitor de tela anuncia o feriado no dia, e a marca não depende só da cor
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Calendário marca os feriados de Portugal e do Brasil com uma bandeira e mostra o nome no dia; Folgas mostra o texto junto da data; Configurações, em Feriados, guarda países e até 5 municipais na conta (ADR-140). Verificado: pnpm check, regras, E2E em desktop e celular, e o fluxo novo em Firefox e WebKit. Não testado em celular físico. A publicação exige as regras do Firestore antes do site.
<!-- SECTION:FINAL_SUMMARY:END -->
