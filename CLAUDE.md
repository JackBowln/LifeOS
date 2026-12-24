# LifeOS

Aplicação web pessoal e familiar: Vue 3, TypeScript estrito, Vite, Tailwind v4, Pinia e Firebase. Monorepo pnpm com `apps/web`, `functions` e `packages/contracts`. Interface, documentação e commits em pt-BR.

## Pedidos e prioridades

Duas fontes, com papéis fixos:

- `backlog/`: status, critérios de aceite, dependências e prioridade técnica. Só a CLI `backlog` altera.
- Planilha Google Sheets, aba "Funcionalidades": funcionalidade, marco, prioridade, área, tipo e responsável, para planejamento. A aba "Resumo" só tem fórmulas: confira as linhas antes de confiar nela. O link não fica no repositório, que é público; se não o tiver, peça ao usuário.

Se as duas divergirem em um mesmo ID (marco, prioridade, status ou descrição), não escolha: liste o ID e o valor em cada fonte, pergunte qual vale e só altere depois da resposta. Nunca sobrescreva a planilha inteira, só as linhas indicadas. Toda resposta sobre backlog devolve o link da planilha.

`docs/ROADMAP.md` e `docs/ROADMAP_PENDENTE.md` são histórico: não tire prioridades de lá.

- **Todo pedido novo vira tarefa antes do código**, com o que foi pedido e critérios de aceite verificáveis. Se a mensagem traz vários pedidos, crie uma tarefa para cada um e liste os IDs na resposta. Antes de criar, procure duplicata com `backlog search`.
- **Escolha do trabalho:** o que o usuário pedir na mensagem vem primeiro. Sem pedido específico, pegue a primeira tarefa pronta de prioridade mais alta (`backlog task list --ready --unassigned --sort priority --plain`). Não mude prioridade nem ordem sem o usuário pedir.
- Tarefas atribuídas a `@dono` dependem do usuário: lembre, mas não execute.
- Uma tarefa em andamento por vez. Confira no código o que já existe antes de implementar.
- Marque um critério só depois de verificá-lo. Nunca use `--force` para concluir. O que ficar de fora vira tarefa nova e é dito na resposta.
- Ao terminar, diga o ID, o que foi verificado e o que não foi.

## Comandos

- `pnpm dev`: servidor de desenvolvimento
- `pnpm check`: lint, formatação, tipos, testes unitários, regras e build
- `pnpm test:e2e`: E2E com emuladores (desktop e celular)
- `backlog browser`: abre o quadro

## Regras do projeto

- `modules/*` não importam uns aos outros. `core/` não importa de `modules/` nem de `app/`. Schemas ficam em `packages/contracts`.
- Nada de dado inventado, botão decorativo ou mock apresentado como real.
- Não publicar regras do Firestore, migrar dados de produção nem ativar serviço pago sem autorização explícita do usuário.
- O repositório é público: nenhum segredo ou dado pessoal em código, documentos ou tarefas.
- Decisão de arquitetura vira ADR no fim de `docs/DECISIONS.md`. O estado entregue fica em `docs/IMPLEMENTATION_STATUS.md`.

Detalhes, só quando precisar: `docs/ARCHITECTURE.md`, `docs/INTEGRATIONS.md`, `docs/CASA_PARIDADE.md`.

<!-- BACKLOG.MD GUIDELINES START -->
<!-- backlog.md-instructions-version: 2.0.0 -->
## Backlog.md

This project uses Backlog.md for tasks (plans, acceptance criteria, Q&A), drafts, milestones, docs and project decisions.

- `backlog agent-instructions` — Start here for Backlog work.
- `backlog <command> --help` — Commands and options (record changes via CLI only).
<!-- BACKLOG.MD GUIDELINES END -->
