# LifeOS

Sistema pessoal e familiar para organizar projetos, tarefas, agenda, conhecimento, bens, carreira, finanças e rotinas. Feito para Vinicius e Rodrigo, em PT-BR, com fuso `Europe/Lisbon` e moeda EUR por padrão.

> **Estado atual: Fase 0 (base).** O shell do app, a navegação, temas, preferências, PWA e a infraestrutura de testes estão prontos. Contas, dados em nuvem e os módulos de negócio chegam nas fases seguintes. Veja [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md).

## Comece em 5 minutos (modo local)

Nenhuma conta, chave ou serviço pago é necessário.

**Pré-requisitos**

- Node.js 24 (ou 22.18+)
- pnpm 12 (o projeto fixa a versão em `packageManager`; com Corepack: `corepack enable`)
- Java 21 (apenas para os emuladores do Firebase e os testes de regras)

**Passos**

```sh
pnpm install
pnpm emulators                 # em outro terminal: Auth, Firestore, Functions, Storage (UI em :4000)
pnpm dev                       # http://localhost:5173 (usa os emuladores; ver "Configuração")
```

Para validar tudo de uma vez:

```sh
pnpm check                     # lint, formatação, tipos, testes unitários, regras e build
pnpm --filter @lifeos/web exec playwright install chromium   # uma vez
pnpm test:e2e                  # navegador: fluxos, responsividade e acessibilidade
```

Se a porta 5173 estiver ocupada por outro projeto, o Vite escolhe a próxima livre (veja o terminal). Os testes E2E usam portas próprias (4273 e 4173) e nunca reaproveitam um servidor já aberto.

## Scripts

| Comando                             | O que faz                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Servidor de desenvolvimento do app web                                                         |
| `pnpm build`                        | Checagem de tipos e build de produção (gera PWA e service worker)                              |
| `pnpm build:extension`              | Gera a extensão do Chrome em `extension/dist` (instalação em `docs/INTEGRATIONS.md`)           |
| `pnpm preview`                      | Serve o build gerado                                                                           |
| `pnpm lint`                         | ESLint (TypeScript + Vue)                                                                      |
| `pnpm format` / `pnpm format:check` | Prettier                                                                                       |
| `pnpm typecheck`                    | Tipos de todos os pacotes (`vue-tsc` no app)                                                   |
| `pnpm test:unit`                    | Vitest: domínio, contratos, tema, registro, rotas, contraste dos tokens                        |
| `pnpm test:rules`                   | Regras do Firestore e do Storage nos emuladores (`firebase emulators:exec`)                    |
| `pnpm test:e2e`                     | Sobe os emuladores e roda Playwright: Chromium desktop e Android, axe (WCAG 2.2 AA)            |
| `pnpm emulators`                    | Sobe os emuladores (Auth, Firestore, Functions, Storage, Hosting). UI em http://localhost:4000 |
| `pnpm check`                        | Tudo que roda sem navegador (usado no CI junto com o E2E)                                      |

## Configuração

Por padrão, `pnpm dev` e `pnpm test:e2e` usam os emuladores do Firebase (`VITE_USE_FIREBASE_EMULATORS=true`). Para rodar sem Firebase, defina `VITE_USE_FIREBASE_EMULATORS=false` em `apps/web/.env.local`: o app abre sem login e mostra o aviso de contas indisponíveis.

Antes de qualquer `pnpm test:e2e`, o pacote de funções precisa estar compilado. O script da raiz já faz isso (`pnpm --filter @lifeos/functions build`).

Copie `apps/web/.env.example` para `apps/web/.env.local` se quiser alterar padrões públicos. Variáveis `VITE_*` vão para o navegador, então **nunca** coloque segredos nelas. Segredos de servidor serão tratados no backend (Fase 1+), e nenhum arquivo `.env` real vai para o Git (`.gitignore` já cobre isso).

## Estrutura

```
apps/web/           Vue 3 + TypeScript + Vite (SPA com PWA)
packages/contracts/ Schemas Zod compartilhados (preferências, datas, dinheiro, erros)
tests/rules/        Testes das regras do Firestore e do Storage nos emuladores
firestore.rules     Regras (deny-by-default nesta fase)
storage.rules       Regras do Storage (deny-by-default nesta fase)
docs/               Arquitetura, decisões, roteiro, status e integrações
```

## Documentação para continuidade

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): arquitetura, fronteiras e como adicionar um módulo
- [docs/DECISIONS.md](docs/DECISIONS.md): decisões técnicas (ADRs)
- `backlog/`: quadro de tarefas e prioridades. Instale com `npm i -g backlog.md` e abra com `backlog browser`
- [docs/ROADMAP.md](docs/ROADMAP.md): histórico das fases
- [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md): o que foi feito, como foi validado e o próximo passo
- [docs/BACKUP.md](docs/BACKUP.md): como salvar e restaurar os dados
- [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md): matriz de integrações externas e credenciais necessárias

A especificação de produto é o arquivo `LifeOS_Prompt_Mestre.md`, na raiz do repositório.

## Guia de produção

Ainda não existe. Ele será escrito na Fase 8, separado deste guia de desenvolvimento, e incluirá custos, plano de cobrança e a checklist de consoles (Firebase, Google Cloud, Apple). Nenhum deploy é feito automaticamente.
