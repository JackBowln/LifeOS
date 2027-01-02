---
id: LIFE-127
title: Salvar formulários com data ou hora vazia no Safari
status: Done
assignee:
  - '@claude'
created_date: '2027-01-02T10:33:32Z'
updated_date: '2027-01-02T10:45:48Z'
field_updated_at:
  status: '2027-01-02T10:45:48.826Z'
  content: '2027-01-02T10:45:48.826Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
priority: high
type: bug
ordinal: 127000
workflow_history:
  - at: '2027-01-02T10:33:33Z'
    status: In Progress
  - at: '2027-01-02T10:45:48Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
No WebKit (Safari), esvaziar um campo de data ou hora por código deixa o formulário inválido e o navegador bloqueia o envio, sem mensagem do app. Em Casa > Estoque, depois de salvar um produto com validade, o próximo não é salvo. Achado pelo CI de 2027-01-02.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 No WebKit, cadastrar um produto logo depois de salvar outro com validade funciona
- [x] #2 No WebKit, cancelar a edição de um produto com validade não trava o próximo cadastro
- [x] #3 No WebKit, tirar a validade de um produto e salvar funciona
- [x] #4 A correção vale para todos os formulários com campo de data ou hora
- [x] #5 Data digitada pela metade continua barrada pelo navegador
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Antes de o navegador validar um formulário, o app esvazia de novo os campos de data e hora já vazios, o que destrava o envio no WebKit (ADR-179). Verificado nos quatro navegadores dos testes; não no Safari real. Ainda não publicada.
<!-- SECTION:FINAL_SUMMARY:END -->
