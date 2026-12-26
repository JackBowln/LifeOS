---
id: LIFE-107
title: Mostrar feriados no Calendário e em Folgas
status: To Do
assignee: []
created_date: '2026-12-25T22:38:30Z'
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
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O Calendário marca os feriados nacionais de Portugal e do Brasil, e tocar no dia mostra o nome. Folgas mostra o feriado ao lado da data. Países e feriados municipais são escolhidos em Configurações e ficam na conta. Publicar as regras do Firestore depende de autorização.

Pedido do dono em 2026-12-25. Especificação técnica completa na planilha.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Com Portugal ligado, o Calendário marca os 13 feriados nacionais do ano, e tocar no dia mostra o nome e o país
- [ ] #2 Com o Brasil ligado, os 10 feriados nacionais também aparecem, e uma data comum aos dois países aparece uma vez com os dois nomes de país
- [ ] #3 Carnaval nos dois países e, no Brasil, Cinzas e Corpus Christi aparecem como ponto facultativo, nunca como feriado
- [ ] #4 Um feriado municipal com dia, mês e nome pode ser adicionado e removido e repete todo ano; data inexistente, nome vazio ou item repetido são recusados com mensagem
- [ ] #5 Folgas mostra o feriado ao lado do dia, mesmo sem ninguém registrado
- [ ] #6 A escolha fica na conta e vale em outro aparelho; quem nunca escolheu começa só com Portugal
- [ ] #7 Desligar todos os países e remover os municipais tira as marcas, e isso continua após recarregar
- [ ] #8 O leitor de tela anuncia o feriado no dia, e a marca não depende só da cor
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 pnpm check passa
- [ ] #2 Fluxo com tela coberto por E2E em desktop e celular
- [ ] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->
