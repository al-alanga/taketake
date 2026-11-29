# Tekateka — Plataforma White-Label de Encomendas

Plataforma SaaS white-label para restaurantes, take-aways, pastelarias e outros negócios de alimentação, com mercado inicial em Maputo, Moçambique.

## Produto

Cada estabelecimento terá uma loja digital própria, com marca e catálogo independentes, enquanto gere encomendas, cozinha, clientes e operação num espaço de gestão autenticado. O consumidor encomenda sem criar conta; checkout pede apenas nome e telefone.

### Interfaces previstas
- **Customer Storefront** — loja pública mobile-first, catálogo, carrinho, checkout e acompanhamento.
- **Merchant Workspace** — gestão do estabelecimento, produtos, encomendas e operação.
- **Kitchen Display** — painel de produção em ecrã completo.
- **Platform Admin** — gestão central de estabelecimentos, planos, subscrições e segurança.

### Princípios
- Multi-tenancy com isolamento rigoroso dos dados.
- Português e moeda MZN no lançamento.
- Pagamentos integrados são opcionais e independentes do plano.
- Planos públicos: Commerce (referência 1.990 MZN/mês) e Growth (3.490 MZN/mês); valores comerciais ainda sujeitos a validação.
- Não é um marketplace e não exige instalação de aplicação pelo consumidor.

## Stack de referência
Next.js, React, TypeScript, PostgreSQL, Supabase Auth/Realtime/Storage e Vercel. Segurança, permissões e regras financeiras devem ser verificadas no servidor.

## Estado atual
Fundação inicial em construção. As páginas de interface nesta fase são scaffolding e não devem ser consideradas prontas para produção. Autenticação, persistência, isolamento RLS, pagamentos e fluxos operacionais terão de ser implementados e testados antes do lançamento.

## Desenvolvimento local
```bash
npm install
npm run dev
```

## Plano de execução
1. B0 — Fundação, arquitetura, segurança e administração mínima.
2. B1 — White-label, catálogo e loja digital.
3. B2 — Carrinho, checkout e motor de encomendas.
4. B3 — Operação do estabelecimento e cozinha.
5. B4 — Pagamentos, subscrições e monetização.
6. B5 — Clientes, fidelização e promoções.
7. B6 — Analytics.
8. B7 — Platform Admin completo.
9. B8 — Qualidade, segurança e produção.

A ordem prioriza primeiro a fundação multi-tenant e o Platform Admin mínimo, conforme o Documento Mestre do produto.