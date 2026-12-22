# Fase 3: Frontend Angular

> **Execução:** na sessão principal, sem subagentes. Commits e instalações só com confirmação.

**Goal:** fluxo completo do organizador, do login ao relatório, sem expor pares.

**Spec:** `docs/superpowers/specs/2026-12-21-plataforma-web-design.md`

## Global Constraints

- Angular 22: standalone, signals, Reactive Forms, `strict`.
- No navegador só vão a URL e a chave **publicável** do Supabase. Nunca `service_role`.
- Eventos e participantes: `supabase-js` direto (RLS). Ações (validar, prévia, teste, sorteio, envio, status, relatório): `/api`.
- Sem biblioteca de UI; SCSS próprio.
- Projeto Supabase: `wyeuqikjddbjwrqncsbl` (cadastro já fechado).

## Dependência nova

`npm --prefix web install --save-exact @supabase/supabase-js@2.121.0` (mesma versão da raiz).

## Telas

| Rota | Conteúdo |
|---|---|
| `/login` | e-mail e senha; sem tela de cadastro (organizadores são criados no painel do Supabase) |
| `/events` | lista, criar, excluir |
| `/events/:id` | configurações e stepper com 5 etapas |

Etapas: 1. Participantes (CSV com prévia, edição manual, restrições, validar + MX) · 2. Mensagem e teste (`iframe sandbox` com `srcdoc`) · 3. Sorteio (modo, auditoria, "sortear de novo" com confirmação) · 4. Simulação e envio (confirmação explícita, barra por lote, repetindo `since`) · 5. Relatório (filtro por status, reenviar pendentes e falhas).

## Tasks

1. **Base:** `web/src/environments/environment.ts`, cliente Supabase, `AuthService` (signal de sessão), `authGuard`, interceptor que anexa o JWT só em `/api/`, `ApiService` tipado, `proxy` de desenvolvimento via `vercel dev`. Testes: guard redireciona sem sessão; interceptor não anexa o token fora de `/api/`.
2. **Login e eventos.**
3. **Etapa 1.** A web importa `src/csv.js` e `src/validation.js` (com `.d.ts`), o mesmo parser da API. Importar substitui a lista, após confirmação. Teste: CSV com BOM e `;` gera a prévia correta.
4. **Etapas 2 e 3.**
5. **Etapas 4 e 5.** Teste: o laço de envio para em `done` e interrompe em erro.
6. **Aceite:** `npm --prefix web run build`, lint, testes e percurso no navegador com `vercel dev`, conferindo no Network que nenhuma resposta traz o par.

## Review Focus

- CSV com erro: nada é gravado e os erros aparecem por linha.
- Aba fechada no meio do envio: ao voltar, "enviar" retoma só os pendentes.
- Sessão expirada durante o envio: o laço para e leva ao login.
- Lista alterada depois do sorteio: a tela mostra quem entrou e quem saiu.
- Clique duplo em sortear ou enviar: botão desabilitado enquanto há pedido em curso.

## O que você precisa fazer para o aceite

Criar `.env.local` na raiz com `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (e `BREVO_API_KEY` para envio real) e criar seu usuário em Authentication → Users. A chave não deve ser colada no chat.
