# Estado de implementação — TakeTake

Atualizado: 2026-11-28

## Em main

- [x] Inicialização Next.js / React / TypeScript.
- [x] Landing page responsiva com demonstração ilustrativa e formulário de interesse.
- [x] Documento de arquitetura e ordem B0–B8.
- [x] Exemplo de configuração de ambiente sem segredos.
- [x] Schema inicial multi-tenant com tenants, memberships, locais, catálogo, encomendas, itens e auditoria, com RLS inicial.
- [x] Migração para guardar manifestações de interesse da landing.
- [x] Ecrã de acesso com login e registo via Supabase Auth.
- [x] Callback de confirmação de email.
- [x] Primeiro onboarding de estabelecimento, com RPC que associa o utilizador autenticado como owner dentro de uma transacção.
- [x] Área de trabalho autenticada mínima para mostrar o estabelecimento e o papel do utilizador.
- [x] .gitignore para segredos e artefactos locais.

## B0 — implementado no código, ainda não validado

- [x] Percurso inicial: criar conta → confirmar email/iniciar sessão → criar estabelecimento → abrir área de trabalho.
- [x] Validação de nome e slug no servidor; slug único imposto pela base de dados.
- [x] Provisionamento usa `auth.uid()`, não aceita owner ID do cliente, cria tenant e membership na mesma função e regista evento de auditoria.
- [ ] Aplicar migrações `0001`, `0002` e `0003` no projecto Supabase de desenvolvimento.
- [ ] Confirmar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `NEXT_PUBLIC_APP_URL` na Vercel.
- [ ] Executar instalação de dependências, lint, typecheck e build reais.
- [ ] Testar registo, confirmação de email, login, logout e recuperação de sessão.
- [ ] Testar provisionamento com dois utilizadores e colisão de slug.
- [ ] Testes negativos de isolamento: membro do tenant A não pode ler nem alterar dados do tenant B.
- [ ] Rever o comportamento das constraints compostas, políticas RLS e registo de auditoria na versão PostgreSQL/Supabase usada.

## Blocos seguintes

- [ ] B0: recuperação de palavra-passe, gestão de sessões, convite de equipa e Platform Admin mínimo.
- [ ] B1: storefront multi-tenant, identidade white-label, categorias, produtos e publicação por endpoints seguros.
- [ ] B2: checkout transaccional, recálculo de preços no servidor, prevenção de duplicados e tracking com token seguro.
- [ ] B3: workspace do comerciante e painel de cozinha com transições autorizadas de estado.
- [ ] B4: planos, billing e integrações de pagamento.
- [ ] B5: clientes, fidelização e promoções.
- [ ] B6: analytics.
- [ ] B7: Platform Admin completo.
- [ ] B8: testes automatizados, acessibilidade, monitorização e validação de produção.

## Gate de segurança para checkout

A migração não concede acesso anónimo directo a encomendas nem permite ao cliente inserir encomendas directamente nas tabelas. Antes de disponibilizar checkout público, implementar um endpoint/RPC validado que:
1. identifique o tenant por slug público validado;
2. aceite apenas produtos publicados pertencentes ao mesmo tenant;
3. recalcule preços e totais no servidor;
4. valide modalidade de entrega e campos obrigatórios;
5. grave encomenda e linhas numa transacção;
6. devolva o token de tracking apenas uma vez e guarde somente o hash;
7. limite abuso e não exponha dados pessoais nem hashes de tracking.

A primeira migração deve ser aplicada e testada num projecto de desenvolvimento antes de produção. Rever o comportamento das constraints compostas e políticas RLS na versão PostgreSQL/Supabase usada.

## Forma de trabalho

As alterações são feitas directamente em `main`, conforme instrução do proprietário do repositório. Não abrir novos pull requests sem pedido explícito. Commits pequenos e verificações documentadas; não declarar validação sem execução efectiva.
