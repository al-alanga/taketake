# Estado de implementação — TakeTake

Atualizado: 2026-11-28

## Regras permanentes de desenvolvimento
- O site de referência https://moz-empresas.vercel.app/ continua a nortear a experiência visual e estrutural até ao fecho da plataforma; manter fundo branco, hierarquia clara, navegação simples e adaptação específica à restauração.
- No fim de cada intervenção, reportar percentual global de fecho com base no trabalho implementado e validado; distinguir sempre estimativa de validação comprovada.
- Alterações directas em `main`, sem PRs, salvo pedido explícito. Não declarar módulos concluídos sem evidência.

## Em main
- [x] Landing page responsiva, fundo branco, demonstração ilustrativa e formulário de interesse.
- [x] O acesso interno no cabeçalho da landing page aponta agora para `/admin/acesso` e está identificado como “Acesso de gestão”, reservando a entrada pública para administração/suporte do sistema, não para clientes de restaurantes.
- [x] Conta `al.andrelangaa@gmail.com` verificada em `auth.users` e adicionada a `public.platform_admins`; privilégios são atribuídos por UUID de utilizador e não apenas pelo email introduzido no formulário.
- [x] Página de login da equipa redesenhada com hierarquia clara, formulário responsivo, mostrar/ocultar palavra-passe, estado de submissão, recuperação e mensagens de erro acessíveis.
- [x] Base Next.js / React / TypeScript e documentação de arquitectura B0–B8.
- [x] Schema inicial multi-tenant, RLS inicial e migração de leads.
- [x] Login de equipa sem registo público.
- [x] Rota separada de acesso administrativo e verificação de papel platform admin.
- [x] Rota de configuração bloqueada para auto-provisionamento de lojas.
- [x] Migração de segurança com tabela `platform_admins`, função `is_platform_admin()` e bloqueio do RPC de onboarding para utilizadores não administradores.
- [x] Interface e acção server-side para provisionamento administrativo de lojas; exige proprietário já existente no Supabase Auth.
- [x] RPC `admin_create_tenant` com verificação SQL do papel de administrador, criação transaccional da loja/associação e registo de auditoria.
- [x] Fluxo administrativo de convite por email implementado no servidor; exige `SUPABASE_SERVICE_ROLE_KEY` apenas no ambiente server-side e nunca no browser.
- [ ] Confirmar envio real de convite com a chave de serviço e SMTP/Auth configurados no Supabase.
- [ ] Testar email de recuperação, URL de redireccionamento permitida e actualização de palavra-passe em produção.
- [x] Separar o redireccionamento pós-login entre administradores de plataforma e membros de lojas; contas sem associação são terminadas e não entram no painel.
- [x] Aplicadas no projecto Supabase `taketake` as migrações de base, leads, guardião de administradores e provisionamento administrativo.
- [ ] Criar o primeiro administrador por processo operacional autorizado; ainda não foi inserido nenhum utilizador em `platform_admins`.
- [x] Build de produção, lint e validação de tipos confirmados no deployment `dpl_DBN9s7v4mVyMQA91szQhj5iP8ezY` (commit `aca061b`); compilação concluída, 11 páginas geradas, deployment READY.
- [x] Deployment do acesso da equipa no cabeçalho `dpl_DKDx4dPVVetH734hb7F3EmqTNqrD` confirmado READY.
- [ ] Confirmar build após o commit `f58e1c9` que restringe o link da landing page ao acesso de gestão; novo deployment a criar.
- [ ] Testar isolamento de tenants e permissões com contas distintas.

## Blocos seguintes
- [x] Implementadas páginas e acções server-side para pedir recuperação de palavra-passe e definir nova palavra-passe após callback autenticado.
- [ ] Fechar B0: validar recuperação de palavra-passe, convites, provisionamento inicial de administrador e testes de segurança.
- [ ] B1: storefront multi-tenant, identidade white-label, categorias, produtos e publicação segura.
- [ ] B2: checkout transaccional, recálculo de preços no servidor, prevenção de duplicados e tracking com token seguro.
- [ ] B3: workspace do comerciante e painel de cozinha com transições autorizadas de estado.
- [ ] B4: planos, billing e integrações de pagamento.
- [ ] B5: clientes, fidelização e promoções.
- [ ] B6: analytics.
- [ ] B7: administração completa da plataforma.
- [ ] B8: testes automatizados, acessibilidade, monitorização e validação de produção.

## Gate de segurança para checkout
Antes do checkout público, implementar endpoint/RPC validado que identifique tenant por slug, aceite apenas produtos publicados desse tenant, recalcule preços no servidor, valide entrega e campos obrigatórios, grave pedido e linhas atomicamente, devolva token de tracking uma única vez e guarde apenas o hash, limite abuso e não exponha dados pessoais ou hashes.

## Estado de validação
As tabelas centrais e as funções de provisionamento foram verificadas no Supabase após aplicação das migrações. A implantação `dpl_DBN9s7v4mVyMQA91szQhj5iP8ezY` ficou READY para o commit `aca061b`; os logs confirmam compilação, lint e verificação de tipos concluídos. Foram feitos commits posteriores para reforçar o redireccionamento de login, adicionar recuperação de palavra-passe e ajustar a documentação. O deployment `dpl_9TCEiSnyns1vYRoDftNomTjfKrDw` ficou READY para o commit `a8803b0`, confirmando a recuperação de palavra-passe nesse build. Depois foi iniciado o deployment `dpl_DKDx4dPVVetH734hb7F3EmqTNqrD` para o commit `d5684d1`, que inclui o acesso da equipa no cabeçalho; no momento da actualização continua QUEUED. O envio real de convites depende de `SUPABASE_SERVICE_ROLE_KEY` e da configuração de email do Supabase; os testes de isolamento continuam pendentes. Não considerar B0 fechado até existir evidência desses passos.
