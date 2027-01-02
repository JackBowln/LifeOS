# Arquitetura

Estado: **Fase 0** implementada. As seções marcadas como _alvo_ descrevem o desenho acordado com a especificação e ainda não existem no código.

## Visão geral

```
Navegador (Vue SPA + PWA)                      Firebase (emulado localmente)
┌──────────────────────────────────┐           ┌────────────────────────────┐
│ app/        shell, rotas, paleta │           │ Auth         (Fase 1)      │
│ core/       env, tema, prefs, ui │  ───────► │ Firestore    regras: negar │
│ modules/    registro + módulos   │           │ Storage      regras: negar │
│ shared/     UI, utilitários      │           │ Hosting      (sem deploy)  │
└──────────────┬───────────────────┘           └────────────────────────────┘
               │ importa tipos e schemas
┌──────────────▼───────────────────┐
│ packages/contracts (Zod)         │  preferências, datas, dinheiro, erros
└──────────────────────────────────┘
```

## Pacotes

| Caminho                       | Papel                                                                                              | Depende de                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `apps/web`                    | SPA Vue 3 + PWA                                                                                    | `packages/contracts`                                                              |
| `packages/contracts`          | Schemas Zod e tipos compartilhados. **Não contém regra de autorização**: contrato não é confiança. | `zod`                                                                             |
| `tests/rules`                 | Testes das regras Firestore/Storage nos emuladores                                                 | `@firebase/rules-unit-testing`                                                    |
| `functions/` _(alvo, Fase 1)_ | Casos de uso protegidos, Admin SDK, jobs                                                           | `packages/contracts`                                                              |
| `extension/`                  | Extensão Chrome MV3: captura da página (ADR-148)                                                   | `packages/contracts`; de `apps/web`, só estilos, `shared/ui` e mensagens de login |

## Estrutura do app (`apps/web/src`)

```
main.ts                 criação do app: Pinia, roteador, estilos
app/                    shell e navegação
  App.vue               raiz: atalhos globais e sincronização de tema do sistema
  AppShell.vue          layout: sidebar (desktop), topbar, barra inferior (celular), paleta
  router.ts             rotas geradas a partir do registro; título da aba
  commands.ts           busca da paleta (função pura, testada)
core/                   infraestrutura sem visual
  config/env.ts         variáveis VITE_* validadas (Zod); padrões se inválidas
  theme/theme.ts        tema efetivo (claro/escuro/automático) e aplicação na <html>
  preferences/          store Pinia de preferências (persistência validada)
  shortcuts/            atalhos globais (Ctrl/Cmd+K), respeitam a preferência
  ui/ui.store.ts        estado de interface compartilhado (paleta aberta)
modules/                uma pasta por módulo de negócio
  registry/index.ts     FONTE ÚNICA: id, rótulo, caminho, ícone, grupo, fase, carregador
  today/                Hoje (painel)
  settings/             Configurações
shared/
  ui/                   Button, PageHeader, variantes (cva)
  lib/                  cn (classes), format (datas, saudação, moeda)
styles/
  tokens.css            tokens semânticos claro/escuro (hex, testados)
  main.css              Tailwind v4, mapeamento de tokens, base, reduzir movimento
```

Regras de dependência (a serem verificadas por lint nas próximas fases):

- `modules/*` podem importar `core/`, `shared/` e `packages/contracts`, mas não uns aos outros.
- `core/` não importa de `modules/` nem de `app/`.
- Componentes visuais não contêm regra de negócio.
- Cliente nunca importa `firebase-admin` nem código de `functions/`.

## Fluxos

**Navegação.** `MODULES` (registro) → `buildRoutes()` gera rotas filhas de `AppShell` → cada rota carrega a página sob demanda (`loader`). Sidebar, barra inferior, menu "Mais" e paleta leem o mesmo registro.

**Tema.** `preferences.theme` → `resolveTheme` (com `matchMedia` para o modo automático) → `applyTheme` põe `.dark` em `<html>`. O script inline de `index.html` aplica o mesmo tema antes da primeira pintura, lendo a mesma chave do `localStorage`.

**Preferências.** Ação do usuário → `preferences.update(patch)` valida com `UserPreferencesSchema` → grava em `localStorage` (`lifeos.preferences.v1`). Leitura: valores inválidos caem no padrão.

**Atalho Ctrl/Cmd+K.** `App.vue` escuta `keydown` na janela (se a preferência estiver ativa) → `ui.openPalette()` → `CommandPalette` abre (Reka UI `Dialog`, foco no campo, setas, Enter, Esc).

**Modo degradado.** Módulos sem `loader` exibem a fase prevista. Nenhum dado de exemplo é renderizado em lugar de dado real.

## Como adicionar um módulo

1. Crie `apps/web/src/modules/<nome>/` com a página (`<Nome>Page.vue`).
2. No registro (`modules/registry/index.ts`), troque a entrada existente: defina `loader: () => import('@/modules/<nome>/<Nome>Page.vue').then((m) => m.default)`.
3. Se o módulo tiver dados, crie os schemas em `packages/contracts` (ou `functions/` quando houver backend) antes da tela.
4. Atualize `registry.test.ts` (módulos disponíveis) e adicione testes de unidade e um E2E de fluxo.
5. Atualize a tarefa no quadro (`backlog/`) e `docs/IMPLEMENTATION_STATUS.md`.

## Persistência e modelo de dados (alvo)

Preferências: local (`localStorage`) e, com conta, em `users/{uid}/preferences/current`. Espaços: `workspaces/{id}`, `workspaces/{id}/members/{uid}`, `users/{uid}/memberships/{wid}` e `invites/{id}`, todos escritos pelo backend (`functions/`). Registros de domínio (tarefas, finanças etc.) chegam nas fases seguintes com estes princípios em `packages/contracts`:

- Registros de espaço carregam `workspaceId`, autoria, `state`, `version` e `schemaVersion` (`RecordBaseSchema`).
- Timestamps em UTC; datas civis separadas; fusos IANA.
- Dinheiro em unidades menores inteiras com moeda ISO 4217.
- Erros padronizados (`AppErrorSchema`) com código estável, mensagem e `retryable`.

Firestore: regras deny-by-default. Leitura de espaço exige membership (`exists` sobre `members/{uid}`); escrita de registros exige papel owner ou editor e `workspaceId` coerente com o caminho. Coleções server-only (`invites`, `securityAudit`, `mcpAccess`) não aceitam leitura nem escrita do cliente.

## Backend (`functions/`)

Camadas, de dentro para fora (ADR-018):

```
domain/        regras puras: papéis, convites, erros em pt-BR
application/  casos de uso (createSpaceService) e portas (SpaceStore, SpaceTx)
infrastructure/ firestore-store (Admin SDK) e memory-store (testes)
endpoints/     callables onCall em europe-west1; traduz DomainError → HttpsError
```

Callables: `ensurePersonalSpace`, `createSharedSpace`, `createInvite`, `acceptInvite`, `revokeInvite`, `changeMemberRole`, `removeMember`, `leaveSpace`, `transferSpace`, `deleteSpace`, `listSpaceInvites` (ADR-158), `revokeMySessions`, `exportMyData`, `deleteMyAccount` (ADR-166). Todas exigem autenticação, validam entrada com os schemas de `@lifeos/contracts` e gravam auditoria sem dados sensíveis. `listSpaceAudit` mostra essa auditoria só ao dono do espaço (ADR-157).

Servidor MCP (ADR-149): a função HTTP `mcp` atende assistentes de IA com token próprio, criado por `createMcpAccess`, listado por `listMcpAccess` e encerrado por `revokeMcpAccess`. Como o Admin SDK ignora as regras, o serviço confere permissão, espaço e papel a cada chamada.

Assistente (ADR-150): a página `/assistente` fala só com funções. `askAssistant` responde com ferramentas de leitura e `searchByMeaning` compara vetores guardados no servidor. As duas chamam o Google pela conta de serviço, depois de reservar o custo máximo. A leitura e os campos permitidos vêm de `functions/src/application/records.ts`, dividido com o servidor MCP. Itens de coleções só entram no assistente.

Fluxo no cliente: `core/auth` (sessão e guarda de rotas) → `core/spaces/spaces.api.ts` (chamadas) → `core/spaces/spaces.store.ts` (espaços do usuário e espaço ativo, lidos por `onSnapshot` nas regras).

## Segurança (estado atual)

- Dados de usuário só saem por integrações que a pessoa liga; cada uma está em `docs/INTEGRATIONS.md`.
- Nenhum segredo no bundle: só `VITE_*` públicas, validadas em `core/config/env.ts`.
- Service worker pré-cacheia apenas assets públicos; `runtimeCaching` está vazio.
- Regras do Firestore e do Storage negam por padrão, com testes automatizados (115 testes de regras, inclusive isolamento A/B entre espaços e anexos de coleções).
- Tokens de convite: 256 bits, só o hash é guardado, uso único e validade de 7 dias (ADR-020).
- Revogação de sessões (`revokeMySessions`) invalida os refresh tokens do usuário.
- A CSP bloqueia o que não está na lista (ADR-159). A política fica só no `firebase.json`; `apps/web/csp.ts` a aplica também nos servidores locais. Serviço novo chamado pelo navegador precisa entrar nela, e a suíte E2E falha se faltar.

## Qualidade

- TypeScript estrito, `noUncheckedIndexedAccess`, `no-explicit-any` como erro.
- Testes: Vitest (unidade), `@firebase/rules-unit-testing` (regras), Playwright + axe (E2E e WCAG 2.2 AA).
- Contraste dos tokens validado por teste nos dois temas.
