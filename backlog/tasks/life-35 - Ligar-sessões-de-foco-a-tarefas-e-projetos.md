---
id: LIFE-35
title: Ligar sessões de foco a tarefas e projetos
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:42Z'
updated_date: '2026-12-23T16:57:07Z'
field_updated_at:
  status: '2026-12-23T16:57:07.406Z'
  assignee: '2026-12-23T16:41:21.742Z'
  content: '2026-12-23T16:57:07.406Z'
labels:
  - evolucao
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 38000
workflow_history:
  - at: '2026-12-22T16:27:42Z'
    status: To Do
  - at: '2026-12-23T16:41:21Z'
    from: To Do
    status: In Progress
  - at: '2026-12-23T16:57:07Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma sessão pode apontar para uma tarefa ou projeto
- [x] #2 Os minutos não são contados duas vezes
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Uma sessão de foco pode apontar para uma tarefa ou um projeto do espaço ativo. A página soma o tempo por projeto e tarefa, com cada sessão em um grupo só. Só inicia depois de carregar as sessões, para não sobrepor blocos. Corrige um defeito já em produção: o Foco chamava window.stop() ao abrir e cancelava as conexões da página; o lint agora recusa esses nomes. ADR-121. Regras do Firestore mudam: publicar antes do site. Verificado: verificação geral, 168 testes de regras, 362 E2E em desktop e celular e WebKit completo (uma falha do teste novo, por não esperar a gravação; corrigida e repetida 108 vezes em três navegadores). Não verificado: Firefox, celular real e produção.
<!-- SECTION:FINAL_SUMMARY:END -->
