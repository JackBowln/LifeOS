---
id: LIFE-90
title: Organizar folgas e escalas de pessoas próximas
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T14:52:19Z'
updated_date: '2026-12-23T17:16:07Z'
field_updated_at:
  status: '2026-12-23T17:16:07.511Z'
  assignee: '2026-12-23T17:03:26.602Z'
  content: '2026-12-23T17:16:07.511Z'
labels:
  - espacos
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 90000
workflow_history:
  - at: '2026-12-23T14:52:19Z'
    status: To Do
  - at: '2026-12-23T17:03:26Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T17:16:07Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono: registrar as folgas do dono, do namorado e de familiares num só lugar, para ver quem está livre em cada dia. Não existe hoje nenhuma tarefa sobre folgas ou agenda de pessoas próximas. Dados de outras pessoas ficam só no espaço que elas aceitarem.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma pessoa pode registrar folgas e dias de trabalho com data inicial e final
- [x] #2 A tela mostra, por dia, quem está de folga entre as pessoas do espaço escolhido
- [x] #3 Cada pessoa só edita as próprias folgas; quem tem papel de leitor só vê
- [x] #4 Folgas aparecem no Hoje quando o bloco estiver visível
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Página Folgas: cada membro do espaço registra folgas e dias de trabalho com primeiro e último dia, e a tela mostra por dia quem está de folga. Cada um só edita e apaga os próprios períodos, garantido nas regras; leitor só vê. O Hoje ganha um bloco. ADR-122. Regras do Firestore mudam: publicar antes do site. Verificado: verificação geral, 172 testes de regras, 366 E2E em desktop e celular e 183 no WebKit, com três contas no mesmo espaço. Não verificado: Firefox, celular real e produção. Apagar os períodos de quem sai do espaço ficou na LIFE-93.
<!-- SECTION:FINAL_SUMMARY:END -->
