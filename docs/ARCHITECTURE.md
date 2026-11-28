# TakeTake — arquitectura inicial

## Produto e mercado inicial

Plataforma SaaS white-label de encomendas para restaurantes, take-aways, pastelarias, snack-bars e cozinhas independentes. Mercado inicial: Maputo, Moçambique. Idioma: Português. Moeda: MZN.

A plataforma não é um marketplace. Cada estabelecimento (tenant) tem loja, marca, catálogo, equipa, clientes, encomendas e configurações próprios. O consumidor final não cria conta; o checkout recolhe nome e telefone e solicita endereço apenas quando a modalidade de entrega o exige.

## Interfaces

1. **Customer Storefront** — loja pública mobile-first, catálogo, produto, carrinho, checkout, confirmação e tracking.
2. **Merchant Workspace** — dashboard, centro de encomendas, catálogo, clientes, equipa, configurações e billing.
3. **Kitchen Display** — interface de produção fullscreen com as colunas Recebidos, Em preparação e Prontos.
4. **Platform Admin** — administração central, estabelecimentos, planos, subscrições, pagamentos, suporte, saúde e auditoria.

## Stack de referência do Documento Mestre

- Next.js, React, TypeScript e PWA.
- PostgreSQL com Row Level Security (RLS).
- Supabase Auth, Realtime e Storage.
- Vercel para hosting.
- Funções server/edge para operações seguras e webhooks.

A raiz atual contém apenas um scaffold Next.js inicial. A estrutura multi-app e os pacotes partilhados serão introduzidos de forma incremental sem declarar funcionalidades como prontas antes da implementação e validação.

## Domínio e segurança

- Tenant = empresa; Location = unidade física opcional.
- O tenant ID é determinado no servidor pela identidade e membership; não é confiado ao frontend.
- Dados comerciais têm tenant scope e políticas RLS.
- Permissões e funcionalidades de plano são verificadas no backend.
- Ações privilegiadas e eventos financeiros devem gerar audit logs.
- Tracking de encomenda usa token aleatório e imprevisível, nunca IDs sequenciais ou telefone.
- Segredos nunca são versionados. Configurações públicas e privadas devem ser separadas.

## Planos de referência

- Commerce: 1.990 MZN/mês.
- Growth: 3.490 MZN/mês.
- Pagamento integrado é opcional e independente do plano.
- Os valores são referências comerciais do Documento Mestre, sujeitos a validação.

## Ordem de execução

- **B0 — Fundação:** arquitetura reproduzível, autenticação, isolamento multi-tenant, permissões, base visual e Platform Admin mínimo.
- **B1 — Loja:** onboarding, identidade white-label, categorias, produtos, variantes e publicação.
- **B2 — Encomendas:** carrinho, checkout, validação no servidor, tracking e estados.
- **B3 — Operações:** Merchant Workspace, Kitchen Display, horários e fluxo de preparação.
- **B4 — Monetização:** estados de pagamento, subscrições, acordos comerciais, comissões e integrações opcionais.
- **B5 — Relacionamento:** clientes, campanhas, promoções e fidelização Growth.
- **B6 — Analytics:** indicadores e exportação conforme plano.
- **B7 — Platform Admin completo.**
- **B8 — Qualidade, segurança e produção.**

O Platform Admin mínimo é antecipado para B0 para que tenants e planos possam ser criados e testados antes dos módulos seguintes.

## Gates de qualidade

Nenhum bloco é considerado concluído só porque existe uma página visual. O fecho exige persistência real, autorização no servidor, isolamento por tenant, validação e tratamento de erros, testes automatizados relevantes e validação do fluxo completo. Build, lint e typecheck devem passar antes da publicação. Pagamentos reais exigem credenciais e testes de integração específicos; não usar dados ou chaves fictícias como prova de funcionamento.