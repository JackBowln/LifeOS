---
id: LIFE-118
title: Fazer o assistente encontrar registros em perguntas comuns
status: Done
assignee:
  - '@claude'
created_date: '2026-12-29T17:08:15Z'
updated_date: '2026-12-29T17:11:35Z'
field_updated_at:
  status: '2026-12-29T17:11:35.922Z'
  content: '2026-12-29T17:11:35.922Z'
labels:
  - ia
milestone: m-1
dependencies: []
modified_files:
  - functions/src/application/assistant.service.ts
  - functions/src/infrastructure/assistant-store.test.ts
  - docs/DECISIONS.md
  - docs/IMPLEMENTATION_STATUS.md
priority: high
type: bug
ordinal: 118000
workflow_history:
  - at: '2026-12-29T17:08:15Z'
    status: In Progress
  - at: '2026-12-29T17:11:35Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Em 2026-12-29, no primeiro uso real, o assistente respondeu sempre que não encontrou nada, sem erro do Google. Dois pontos do código levam a isso: a busca exige que todas as palavras estejam no registro, então procurar por tarefas não acha tarefa nenhuma, e só a citação no formato exato [r3] vale como fonte. O registro do servidor não diz qual deles ocorreu.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Uma pergunta geral, como quais são minhas tarefas, traz registros mesmo que o modelo procure por uma palavra genérica
- [x] #2 Quando só parte das palavras existe no registro, ele ainda é encontrado, depois dos que têm todas
- [x] #3 Uma fonte citada entre parênteses, com a palavra ref ou sem colchetes é reconhecida, e fonte que o servidor não entregou continua descartada
- [x] #4 O registro do servidor mostra quando houve resultados e nenhuma fonte, sem conteúdo da pessoa
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A busca do assistente traz primeiro os registros com todas as palavras e depois os que têm alguma, aceita plural e não exige no texto palavras de tipo, situação e data. A fonte vale também entre parênteses, com ref ou solta. Resultado sem fonte aparece no log como ProviderError.uncited, sem conteúdo.

Verificado em 2026-12-29: os testes novos falhavam antes da correção, com a mesma resposta vista em produção, e agora passam. Todas as etapas do pnpm check passaram, cada uma à parte, e o E2E do assistente e do MCP passou em computador e celular (14 testes).

Não verificado: o modelo real, porque os testes usam respostas de exemplo. Qual das duas causas ocorreu em produção não foi confirmado. A busca do servidor MCP não mudou. Não publicado.
<!-- SECTION:FINAL_SUMMARY:END -->
