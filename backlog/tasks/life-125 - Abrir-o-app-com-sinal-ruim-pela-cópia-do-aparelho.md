---
id: LIFE-125
title: Abrir o app com sinal ruim pela cópia do aparelho
status: Done
assignee:
  - '@claude'
created_date: '2027-01-01T21:52:38Z'
updated_date: '2027-01-01T22:39:45Z'
field_updated_at:
  status: '2027-01-01T22:21:57.096Z'
  assignee: '2027-01-01T22:06:17.925Z'
  content: '2027-01-01T22:39:45.693Z'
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
  - at: '2027-01-01T22:06:17Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T22:21:57Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3], dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Quando o aparelho acha que tem internet, mas o servidor não responde (metrô, elevador, Wi-Fi sem saída), o app fica em Abrindo o LifeOS. Nos testes não abriu em 90 s, mesmo com a cópia neste aparelho ligada. Com a rede desligada de fato, abre. Achado na LIFE-55: o login e a preparação da conta esperam o servidor antes de mostrar os dados guardados.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Com a cópia ligada e o servidor sem responder, as tarefas guardadas aparecem em até 10 segundos
- [x] #2 Quando o servidor volta a responder, os dados atualizam e a fila é enviada sem recarregar
- [x] #3 Uma sessão encerrada em outro aparelho continua sendo encerrada neste quando há resposta do servidor
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Publicado em 2027-01-01 (1515e56).

Volta da rede sem o aviso do navegador: publicada em 2027-01-01 (b4d49b5). Verificado: E2E 588, regras 235, unitários 787, app instalado 28 (Android e WebKit). Falta o CI confirmar no Firefox.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Com a cópia no aparelho ligada, o app abre pelos dados guardados quando o servidor não responde: o login desiste em 3 s, espaços e dados não esperam mais o servidor, e a conta é confirmada em segundo plano (ADR-162). Verificado: dois testes E2E novos em desktop e celular, com os pedidos presos; suíte completa (586), regras (235), unitários (786) e build; testes do build também em WebKit. A saída da conta foi testada com conta bloqueada; sessão encerrada em outro aparelho usa o mesmo trecho do Firebase e não foi testada à parte. Não testado: aparelho físico e Firefox. Falta publicar.
<!-- SECTION:FINAL_SUMMARY:END -->
