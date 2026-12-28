---
id: LIFE-46
title: Mostrar issues e PRs do GitHub
status: Done
assignee:
  - '@claude'
created_date: '2026-12-22T16:27:43Z'
updated_date: '2026-12-28T17:09:32Z'
field_updated_at:
  status: '2026-12-28T17:09:32.915Z'
  assignee: '2026-12-28T16:51:30.200Z'
  content: '2026-12-28T17:09:32.916Z'
labels:
  - conexoes
milestone: m-2
dependencies: []
references:
  - docs/ROADMAP_PENDENTE.md
priority: low
type: feature
ordinal: 50000
workflow_history:
  - at: '2026-12-22T16:27:43Z'
    status: To Do
  - at: '2026-12-28T16:51:30Z'
    from: To Do
    status: In Progress
  - at: '2026-12-28T17:09:32Z'
    from: In Progress
    status: Done
    checked: {ac: [1, 2, 3, 4, 5], dod: [1, 2, 3]}
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Issues e PRs aparecem sem escrita automática
- [x] #2 A pessoa escolhe quais repositórios aparecem
- [x] #3 A página GitHub lista as issues e os PRs abertos dos repositórios escolhidos
- [x] #4 O cartão do GitHub no Hoje é opcional e vem desligado
- [x] #5 Desconectar revoga o acesso no GitHub e apaga o token e a escolha
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 pnpm check passa
- [x] #2 Fluxo com tela coberto por E2E em desktop e celular
- [x] #3 docs/IMPLEMENTATION_STATUS.md atualizado
<!-- DOD:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Não iniciada: o dono pediu para esperar LIFE-65 e LIFE-45, que mexem nos mesmos arquivos.
1. Ao começar: conferir git status e o que as duas entregaram, marcar em andamento e acrescentar os critérios vindos das respostas (escolher repositórios, página própria, cartão opcional no Hoje).
2. Contratos: provedor github no fluxo OAuth, lista de repositórios escolhidos e itens lidos (título, número, repositório, link, autor, data, issue ou PR).
3. Servidor: OAuth App com escopo repo, state e PKCE S256. Token cifrado, com chave própria. Renovar o token de 8 horas e gravar o novo token de renovação, que substitui o anterior; proteger contra duas renovações simultâneas.
4. Leituras: GET /user/repos para a escolha e GET /repos/{dono}/{repo}/issues?state=open, que traz issues e PRs juntos (PR tem a chave pull_request). Só GET na API de dados. Nada da lista é gravado.
5. Funções próprias para o GitHub. Desconectar revoga a autorização no GitHub e apaga conexão e token.
6. App: cartão em Conexões, atrás de VITE_GITHUB; página GitHub no menu com repositórios, issues e PRs; cartão do Hoje fora do padrão, em Adicionar cartões.
7. Testes unitários, de regras e E2E em desktop e celular, com respostas de exemplo. Um teste garante que a API de dados só recebe GET.
8. ADR, INTEGRATIONS (com o passo a passo do OAuth App), IMPLEMENTATION_STATUS e linha da planilha.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Conferido na documentação do GitHub em 2026-12-28:
- OAuth App não tem escopo só de leitura para issues de repositório privado; repo também dá escrita.
- Apps registrados a partir de 2027-01-05 só emitem tokens que expiram: 8 horas, com renovação válida por 6 meses sem uso.
- Organizações novas bloqueiam OAuth Apps por padrão; um dono precisa aprovar.
- Limite de 5.000 chamadas por hora por usuário, somadas às de outros apps.

Mudanças em relação ao plano: o limite de cartões do Hoje nas regras do Firestore passou de 10 para 20, e o cartão escondido não é enviado à conta, para as preferências gravarem também com as regras antigas (ADR-146).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Página GitHub com as issues e os PRs abertos dos repositórios escolhidos, conexão por OAuth App em Configurações e cartão opcional no Hoje, desligado por padrão. O LifeOS só faz leituras; a lista não é gravada. Verificado: pnpm check completo; E2E completo com 488 aprovados, 3 pulados e 3 falhas em Discogs, Finanças e Foco, que passaram ao repetir os três arquivos; E2E do GitHub em desktop e celular, com respostas de exemplo. Não verificado: conta real do GitHub e publicação. Falta o dono criar o OAuth App e os três segredos, publicar regras, funções e site, nessa ordem, com VITE_GITHUB=true (docs/INTEGRATIONS.md).
<!-- SECTION:FINAL_SUMMARY:END -->

## Questions & answers

<!-- SECTION:QUESTIONS:BEGIN -->
### Q1

Asked 2026-12-28T16:16:11Z by @claude

> GitHub App ou OAuth App?

Answered 2026-12-28T16:25:14Z by @dono

> OAuth App. Ciente de que ler repositórios privados exige o escopo repo, que também permite escrever; o LifeOS só faz leituras.

### Q2

Asked 2026-12-28T16:16:11Z by @claude

> Quais issues e PRs aparecem?

Answered 2026-12-28T16:25:14Z by @dono

> Todas as issues e PRs abertos dos repositórios escolhidos, mesmo sem relação com a pessoa.

### Q3

Asked 2026-12-28T16:16:11Z by @claude

> Em que tela aparecem?

Answered 2026-12-28T16:25:14Z by @dono

> Página própria, com a opção de adicionar um cartão ao Hoje. A lista é lida na hora e não fica gravada.
<!-- SECTION:QUESTIONS:END -->
