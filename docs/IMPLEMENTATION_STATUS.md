# Estado de implementação — TakeTake

Atualizado: 2026-11-28

## Em main

- [x] Inicialização Next.js / React / TypeScript.
- [x] Landing page responsiva inicial.
- [x] Documento de arquitetura e ordem B0–B8.
- [x] Exemplo de configuração de ambiente sem segredos.
- [x] Primeira migração PostgreSQL para tenants, memberships, locais, catálogo, encomendas, itens e auditoria, com RLS e políticas iniciais.
- [x] .gitignore para segredos e artefactos locais.

## Não considerar concluído ainda

- [ ] Instalação de dependências e execução real de lint, typecheck e build.
- [ ] Aplicar e validar migrações numa instância Supabase de desenvolvimento.
- [ ] Testes negativos de isolamento: membro do tenant A não pode ler ou alterar dados do tenant B.
- [ ] Fluxo seguro de provisionamento de tenant e owner.
- [ ] Autenticação e recuperação de sessão.
- [ ] Storefront multi-tenant e catálogo público via endpoints seguros.
- [ ] Checkout transacional, recálculo de preços no servidor, prevenção de duplicados e tracking com token seguro.
- [ ] Workspace do comerciante e painel de cozinha.
- [ ] Planos, billing e integrações de pagamento.
- [ ] Testes automatizados, acessibilidade, monitorização e deployment de produção.

## Gate de segurança

A migração não concede acesso anónimo direto a encomendas nem permite ao cliente inserir encomendas diretamente nas tabelas. Antes de disponibilizar checkout público, implementar um endpoint/RPC validado que:
1. identifique o tenant por slug público validado;
2. aceite apenas produtos publicados pertencentes ao mesmo tenant;
3. recalcule preços e totais no servidor;
4. valida modalidade de entrega e campos obrigatórios;
5. grava a encomenda e linhas numa transação;
6. devolve o token de tracking apenas uma vez e guarda somente o hash;
7. limita abuso e não expõe PII nem hashes de tracking.

A primeira migração deve ser aplicada e testada num projeto de desenvolvimento antes de produção. Rever o comportamento de constraints compostas e políticas RLS na versão de PostgreSQL/Supabase usada.

## Forma de trabalho

As alterações são feitas diretamente em `main`, conforme instrução do proprietário do repositório. Não abrir novos pull requests sem pedido explícito. Commits pequenos e verificações documentadas; não declarar validação sem execução efetiva.
