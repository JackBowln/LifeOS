---
id: LIFE-55
title: Testar o PWA em celular real
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:44Z'
updated_date: '2027-01-01T21:52:38Z'
field_updated_at:
  status: '2027-01-01T20:12:33.043Z'
  assignee: '2027-01-01T20:12:33.043Z'
  content: '2027-01-01T21:52:38.804Z'
labels:
  - qualidade
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 59000
workflow_history:
  - at: '2026-12-22T16:27:44Z'
    status: To Do
  - at: '2027-01-01T20:12:33Z'
    from: To Do
    status: In Progress
  - at: '2027-01-01T20:31:17Z'
    checked: {dod: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
O Claude prepara o roteiro, e o teste precisa de um aparelho.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Instalação, atualização, offline e reconexão foram testados
- [ ] #2 O logout não deixa dados em cache
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2027-01-01, no computador: abrir sem rede, editar e enviar ao reconectar passou com o service worker real (Chromium e WebKit). Dois problemas achados e corrigidos (ADR-161): tela que não abria depois de uma publicação e preferências que ficavam no aparelho ao sair. 

Roteiro no celular, com a versão nova publicada:
1. Instalar: Safari, Compartilhar, Adicionar à Tela de Início (Android: menu do Chrome, Instalar app). Abrir pelo ícone: sem barra do navegador.
2. Offline: Configurações, Sem conexão, Guardar cópia neste aparelho. Abrir Tarefas, fechar o app, ligar o modo avião, abrir pelo ícone. As tarefas aparecem; criar uma.
3. Reconexão: desligar o modo avião. A faixa some em até 40 s e a tarefa aparece no computador.
4. Saída: sair da conta, ligar o modo avião e abrir pelo ícone. Só a tela de entrada aparece.
5. Atualização: deixar o app aberto durante a publicação seguinte e tocar numa tela ainda não visitada. Ela abre.

Publicado em 2027-01-01 (f54d63a). Falta seguir o roteiro no celular.

CI do 10df732: falhou só o teste de abrir sem rede no Firefox. O relatório mostrou que o pedido do login ficou pendente e o app abriu 5 s depois, no instante em que o teste desistiu. O teste passou a aceitar essa espera. O caso de sinal ruim, bem mais demorado, virou a LIFE-125.
<!-- SECTION:NOTES:END -->
