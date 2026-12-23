---
id: LIFE-92
title: Importar folgas de uma planilha ou de um texto
status: Done
assignee:
  - '@claude'
created_date: '2026-12-23T15:27:46Z'
updated_date: '2026-12-23T17:23:40Z'
field_updated_at:
  status: '2026-12-23T17:23:40.211Z'
  assignee: '2026-12-23T17:16:32.706Z'
  content: '2026-12-23T17:23:40.211Z'
labels:
  - espacos
milestone: m-1
dependencies:
  - LIFE-90
priority: medium
type: feature
ordinal: 92000
workflow_history:
  - at: '2026-12-23T15:27:46Z'
    status: To Do
  - at: '2026-12-23T17:16:32Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T17:23:40Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pedido do dono: em vez de digitar cada folga, colar um texto ou enviar uma planilha com as folgas e ver o que foi entendido antes de salvar. Depende da LIFE-90, que define onde as folgas ficam. Pode reaproveitar o caminho de importação da LIFE-82 (cardápio a partir de texto). Ainda não está decidido se a leitura do texto é feita por regras fixas ou por IA; a escolha depende da LIFE-59.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A pessoa pode colar um texto ou enviar uma planilha com folgas, com data inicial e final
- [x] #2 Antes de salvar, a tela mostra cada folga entendida, com as linhas que não foram reconhecidas
- [x] #3 Nada é salvo até a pessoa confirmar; cancelar não grava nenhuma folga
- [x] #4 Folgas de outra pessoa só entram se ela estiver no espaço escolhido e a pessoa que importa puder editar
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Colar um texto ou enviar XLSX, CSV ou TXT na página Folgas. A leitura usa regras fixas, no aparelho, sem IA. A prévia mostra cada período entendido e as linhas não reconhecidas com o motivo; só grava depois de confirmar, tudo ou nada. Só entram períodos de quem importa, porque pela LIFE-90 ninguém edita os de outra pessoa: linhas com outro nome vêm desmarcadas. ADR-123. Verificado: verificação geral, 368 E2E em desktop e celular, e os de folgas repetidos também no WebKit. Não verificado: suíte completa do WebKit depois desta tarefa, Firefox, celular real, planilha real do dono e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
