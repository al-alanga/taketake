# Estado de implementação — TakeTake

Atualizado: 2026-11-28

## Regras permanentes de desenvolvimento
- O site de referência https://moz-empresas.vercel.app/ continua a nortear a experiência visual e estrutural até ao fecho da plataforma; manter fundo branco, hierarquia clara, navegação simples e adaptação específica à restauração.
- No fim de cada intervenção, reportar percentual global de fecho com base no trabalho implementado e validado; distinguir sempre estimativa de validação comprovada.
- Alterações directas em `main`, sem PRs, salvo pedido explícito. Não declarar módulos concluídos sem evidência.

## Em main
- [x] Landing page responsiva, fundo branco, demonstração ilustrativa e formulário de interesse.
- [x] CTA de contratação directa nos planos Commerce/Growth; formulário recolhe plano, intenção de contratação e modalidade de pagamento: M-Pesa por API online, M-Pesa por carteira manual, e-Mola por carteira manual ou transferência bancária com comprovativo.
- [ ] Activar checkout de subscrição e cobrança M-Pesa recorrente apenas após integração oficial, credenciais de produção, confirmação de pagamento por callback e testes de reconciliação. O formulário actual regista um pedido, não cobra nem activa automaticamente o serviço.
- [x] O acesso interno no cabeçalho da landing page aponta para `/admin/acesso` e está identificado como “Acesso de gestão”.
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
- [x] Primeiro super administrador `al.andrelangaa@gmail.com` provisionado em `platform_admins` por UUID após verificação da conta em `auth.users`.
- [x] Build de produção, lint e validação de tipos confirmados no deployment `dpl_DBN9s7v4mVyMQA91szQhj5iP8ezY` (commit `aca061b`); compilação concluída, 11 páginas geradas, deployment READY.
- [x] Deployment do acesso da equipa no cabeçalho `dpl_DKDx4dPVVetH734hb7F3EmqTNqrD` confirmado READY.
- [ ] Confirmar build após o commit `f58e1c9` que restringe o link da landing page ao acesso de gestão; novo deployment a criar.
- [x] Políticas públicas de leitura aplicadas no Supabase: apenas estabelecimentos trial/active, categorias activas e produtos publicados.
- [ ] Testar isolamento de tenants e permissões com contas distintas, incluindo as acções do catálogo.
- [ ] Confirmar build/publicação da storefront e do backoffice de catálogo; deployment anterior READY não contém os commits actuais.

## Blocos seguintes
- [x] Implementadas páginas e acções server-side para pedir recuperação de palavra-passe e definir nova palavra-passe após callback autenticado.
- [ ] Fechar B0: validar recuperação de palavra-passe, convites, provisionamento inicial de administrador e testes de segurança.
- [x] B1 inicial: storefront público multi-tenant por slug, identidade visual básica, categorias e produtos publicados com preços em MZN.
- [x] B1 parcial: gestão do catálogo no backoffice com criação de categorias, criação de produtos, preços em MZN, URLs HTTPS de imagem, publicação/rascunho/arquivo e activação de categorias.
- [ ] B1: upload/gestão de imagens, horários/disponibilidade, edição completa de dados existentes e revisão completa da identidade white-label.
- [ ] B2: checkout transaccional, recálculo de preços no servidor, prevenção de duplicados e tracking com token seguro.
- [ ] B3: workspace do comerciante e painel de cozinha com transições autorizadas de estado.
- [ ] B4: planos, billing e integrações de pagamento; pedido comercial directo e preferência M-Pesa já recolhidos na landing page, mas sem cobrança real até integração do operador.
- [ ] B5: clientes, fidelização e promoções.
- [ ] B6: analytics.
- [ ] B7: administração completa da plataforma.
- [ ] B8: testes automatizados, acessibilidade, monitorização e validação de produção.

## Gate de segurança para checkout
Antes do checkout público, implementar endpoint/RPC validado que identifique tenant por slug, aceite apenas produtos publicados desse tenant, recalcule preços no servidor, valide entrega e campos obrigatórios, grave pedido e linhas atomicamente, devolva token de tracking uma única vez e guarde apenas o hash, limite abuso e não exponha dados pessoais ou hashes.

## Estado de validação
As tabelas centrais e as funções de provisionamento foram verificadas no Supabase após aplicação das migrações. A implantação `dpl_DBN9s7v4mVyMQA91szQhj5iP8ezY` ficou READY para o commit `aca061b`; os logs confirmam compilação, lint e verificação de tipos concluídos. Foram feitos commits posteriores para reforçar o redireccionamento de login, adicionar recuperação de palavra-passe e ajustar a documentação. O deployment `dpl_9TCEiSnyns1vYRoDftNomTjfKrDw` ficou READY para o commit `a8803b0`, confirmando a recuperação de palavra-passe nesse build. Depois foi iniciado o deployment `dpl_DKDx4dPVVetH734hb7F3EmqTNqrD` para o commit `d5684d1`, que inclui o acesso da equipa no cabeçalho; no momento da actualização continua QUEUED. O envio real de convites depende de `SUPABASE_SERVICE_ROLE_KEY` e da configuração de email do Supabase. A política de leitura pública do catálogo foi aplicada no Supabase. Foram adicionadas páginas e acções de gestão do catálogo, mas storefront e backoffice ainda requerem build e validação após os commits actuais. Os testes de isolamento continuam pendentes. Não considerar B0 fechado até existir evidência desses passos.


## Contratação directa e M-Pesa (intervenção 2026-11-28)
- Landing page: botões dos planos levam ao formulário de contratação com plano pré-seleccionado.
- O cliente pode indicar M-Pesa mensal, transferência bancária ou outra carteira móvel.
- A API valida plano, preferência de pagamento e intenção; grava os campos em `leads` (requer migração `0006_lead_contract_preferences.sql`).
- Limite explícito: ainda não há cobrança, débito recorrente, subscrição activa nem confirmação automática de pagamento. Implementar integração oficial do operador e webhook idempotente antes de cobrar.


## Modalidades de pagamento (2026-11-28)
- Landing page distingue M-Pesa por API online de M-Pesa/e-Mola como carteiras móveis manuais.
- M-Pesa API: futuro fluxo de cobrança online, só considerar pago após confirmação autenticada do operador.
- M-Pesa carteira, e-Mola e transferência bancária: fluxo manual com referência e comprovativo, revisão administrativa e registo do resultado.
- Não activar plano nem renovar período apenas com base no upload do comprovativo. Validar valor, destinatário, referência e transacção antes de activar.
- Ainda não há integração de API, armazenamento de comprovativos nem painel de revisão implementados nesta alteração; esses são os próximos blocos.


## Checkout público B2 — intervenção 2026-11-28
- [x] Carrinho de visitante na página da loja, com quantidades e total indicativo.
- [x] Formulário de checkout sem conta global: nome, telefone, levantamento/entrega, endereço condicional e observações.
- [x] API server-side valida slug, campos, quantidades e IDs; não aceita preços enviados pelo browser.
- [x] RPC transaccional `create_public_order` aplicada no Supabase; confirma loja activa, valida produtos publicados do mesmo tenant, recalcula preços, grava encomenda e linhas atomicamente.
- [x] Token de acompanhamento aleatório gerado no servidor; a base guarda apenas SHA-256.
- [x] Implementada consulta de estado usando token privado e comparação do hash; ver secção “Acompanhamento privado de encomendas”. A validação end-to-end publicada continua pendente.
- [x] Implementado rate limiting central no checkout e tracking. Testes de duplicação/concorrência e validação HTTP no ambiente publicado continuam pendentes.
- [ ] Validar no deployment publicado: pedido válido, produto de outro tenant, produto não publicado, quantidade inválida, endereço de entrega em falta e falha transaccional.
- [ ] Cobrança online/M-Pesa e pagamentos manuais com comprovativo são fluxos separados e ainda não integrados no checkout de encomendas.


## Acompanhamento privado de encomendas B2 — 2026-11-28
- [x] API de tracking recebe token aleatório, calcula SHA-256 no servidor e consulta apenas o hash.
- [x] RPC SECURITY DEFINER sem acesso público; apenas service_role pode executar, com search_path vazio.
- [x] Página de tracking mostra referência, estado, modo de recepção, total e linhas da encomenda sem expor telefone/nome/endereço.
- [x] Migração 0009 aplicada ao Supabase.
- [ ] Validar em deployment publicado: token válido, token alterado, token inexistente, encomenda cancelada/actualizada.
- [x] Rate limiting por hash da origem no endpoint público; migração 0011 aplicada e tabela/função confirmadas na base de dados.
- [ ] Validar comportamento 429 sob carga e rever confiança no cabeçalho de origem atrás do proxy; definir limpeza periódica de registos antigos.
- [ ] Confirmar no deployment de marco que as variáveis de serviço necessárias estão configuradas e testar checkout real; não presumir funcionamento em produção com base apenas na CI.


## B3 — Operação de encomendas e cozinha (implementação inicial)
- [x] Página do comerciante lista encomendas da própria loja, itens, total, modo de recepção e estado.
- [x] Transições validadas no servidor e condicionadas ao estado actual; actualizações filtram por tenant_id.
- [x] Ecrã da cozinha apresenta encomendas activas por ordem de entrada e permite iniciar preparação/marcar pronta.
- [x] Reutiliza permissões e RLS de memberships/orders; acesso sem sessão é redireccionado para login.
- [ ] Confirmar tipos de enum e políticas RLS no deployment, executar testes de transição inválida e cross-tenant.
- [ ] Adicionar actualização em tempo real/refresh, sons configuráveis e alertas de novas encomendas.
- [ ] Rever associação de múltiplas lojas por utilizador: esta primeira versão selecciona uma membership elegível, não tem selector de loja.

## Política permanente de deployments por marcos (2026-11-28)
- Não criar deployments manualmente por cada intervenção/commit.
- O deployment será solicitado apenas em marcos explicitamente definidos: M1 fundação e auth; M2 catálogo/storefront; M3 checkout e tracking; M4 operação comerciante/cozinha; M5 pagamentos e subscrições; M6 validação final.
- Antes de cada marco, agrupar commits, rever diff, executar checks disponíveis e confirmar migrações; criar no máximo um deployment de validação por marco, salvo correcção crítica.
- A API de criação de deployments atingiu limite diário. O deployment manual fica suspenso até quota disponível; continuar desenvolvimento e validações de código sem novas chamadas de criação.


## Intervenção operacional adicional — 2026-11-28
- [x] Adicionado refresh periódico (20 segundos) às páginas de encomendas e cozinha, sem criar deployments adicionais.
- [x] A actualização de estado confirma que a linha foi efectivamente alterada; falhas concorrentes deixam de apresentar sucesso falso.
- [x] Migração 0010 aplicada: alterações de estado são registadas em `audit_logs` com estado anterior/novo, referência pública, loja e actor autenticado quando disponível.
- [ ] Testar refresh e transições com sessões de cada papel (owner, manager, staff, kitchen) no deployment do marco M4.
- [ ] Validar o trigger de auditoria e isolamento entre tenants em cenário real de teste.
- [ ] Confirmar que o comportamento de ignorar builds automáticos é correcto com commits normais e `[MILESTONE]`; ainda não testado por falta de quota.


## Protecção de tracking — actualização 2026-11-28
- [x] Migração 0011 aplicada no Supabase: tabela privada `public_endpoint_rate_limits`, RLS activo, sem privilégios directos para anon/authenticated.
- [x] Função `consume_public_rate_limit(text,integer,integer)` confirmada na base de dados; execução limitada ao papel `service_role`.
- [x] API de tracking consulta o limite antes de consultar o token privado e responde com 429 quando excedido.
- [ ] Teste de carga do limite (30 consultas por 60 segundos), resposta 429 e recuperação após janela.
- [ ] Adicionar rotina de limpeza dos registos antigos e validar a origem IP confiável no ambiente Vercel.
- [ ] Build/deployment desta revisão ainda pendente, respeitando a política de publicação por marcos.


## Checkout público — protecção adicional 2026-11-28
- [x] A API de criação de encomendas consulta a função central `consume_public_rate_limit` antes de criar a encomenda.
- [x] Limite configurado: 20 tentativas por origem a cada 60 segundos; excesso responde HTTP 429.
- [x] A chave usada para limite é hash SHA-256, não guarda o IP em texto simples na tabela de limites.
- [ ] Confirmar o comportamento com pedidos repetidos reais e validar os cabeçalhos de IP confiáveis no deployment Vercel.
- [x] Pipeline GitHub Actions executou testes, ESLint, TypeScript e build de produção com sucesso no commit c1129a760a06637453b83f269e06ad78f8b84b1d. Testes de integração publicados continuam pendentes.


## Revisão de protecção de endpoints — 2026-11-28
- [x] Checkout: rate limiting agora é executado antes da leitura/validação do corpo, reduzindo abuso também com payloads inválidos.
- [x] A implementação actual não confia em `x-real-ip`; deriva a chave a partir do último IP válido em `x-forwarded-for`, sujeito a validação da cadeia de confiança no ambiente Vercel.
- [ ] Validar no deployment Vercel quais cabeçalhos de origem são confiáveis; cabeçalhos encaminhados não devem ser assumidos como seguros fora do proxy controlado.
- [ ] Executar testes HTTP repetidos para confirmar HTTP 429, janela de 60 segundos e recuperação.
- [ ] Executar lint, typecheck e build no marco M4; não executados nesta intervenção.
- [ ] O deployment de produção ainda não contém necessariamente estes últimos commits; publicação continua agrupada por marco.


## Marco M4 — consolidação de testes automatizados (2026-11-28)
- [x] Adicionado conjunto de testes de regressão com o runner nativo `node:test`, sem nova dependência, para contratos críticos do checkout, tracking e função SQL de rate limiting.
- [x] Os testes verificam a ordem rate-limit/parse, limites configurados (checkout 20/60s; tracking 30/60s), validação de quantidades, ausência de confiança em preço enviado pelo browser, token de tracking com hash, bloqueio por HTTP 429 e restrições SQL para `service_role`.
- [ ] Estes testes são verificações estáticas de contrato do código; não substituem testes HTTP de integração nem comprovam execução concorrente da função SQL.
- [ ] Executar `npm test`, `npm run lint`, `npm run typecheck` e `npm run build` num checkout local do commit consolidado; os conectores GitHub usados nesta intervenção não executam estes comandos.
- [ ] Rever cabeçalhos de origem atrás do proxy Vercel e confirmar que a chave de rate limit não pode ser manipulada pelo cliente.
- [ ] Testes de integração ainda necessários: checkout válido/inválido, produto não publicado e de outro tenant, concorrência e rollback transaccional; tracking válido/inválido e HTTP 429; transições de estado autorizadas e negadas por papel/tenant.
- [ ] Só solicitar deployment `[MILESTONE]` depois de todos os checks locais passarem e do diff/migrações serem revistos. Nenhum deployment foi solicitado nesta intervenção.


### Actualização M4 — origem do rate limit (2026-11-28)
- [x] Checkout e tracking deixaram de preferir o cabeçalho `x-real-ip`, que não deve ser tratado como confiável por si só.
- [x] A extração actual percorre `x-forwarded-for` da direita para a esquerda e escolhe o primeiro valor que seja um IP válido; se não existir, usa `unknown`.
- [ ] Confirmar em runtime, no ambiente Vercel real, a semântica e a cadeia de confiança dos cabeçalhos encaminhados. A validação de formato IP não prova a autenticidade do cabeçalho.
- [x] Pipeline GitHub Actions adicionada em `.github/workflows/m4-checks.yml` para testes, lint, TypeScript e build.
- [ ] O check Vercel consultado no commit da pipeline reportou falha de limite de builds do plano. Isto não é resultado de falha do código nem substitui os resultados da pipeline GitHub Actions.
- [ ] Não solicitar deployment `[MILESTONE]` até obter resultados verificáveis da CI e executar testes de integração.


### Evidência de CI M4 — 28/11/2026
- [x] GitHub Actions executou com sucesso o workflow `M4 technical checks` no commit `8887de08f2016b1755b459ba8da92e4d26171cdf`.
- [x] Passaram as etapas: instalação de dependências, `npm test`, ESLint, TypeScript e build de produção.
- Evidência: https://github.com/al-alanga/taketake/actions/runs/46149596646
- [ ] A CI verde confirma os checks automatizados no repositório; não confirma a integração contra a instância real Supabase, testes de concorrência/isolamento multi-tenant, nem validação visual e funcional no deployment publicado.
- [ ] Antes do deployment `[MILESTONE]`, concluir os testes integrados no ambiente adequado e rever as migrações pendentes no Supabase.


### Verificação Supabase após CI verde — 28/11/2026
- [x] Confirmado projecto `taketake` activo no Supabase.
- [x] Confirmadas as tabelas base de multi-tenancy, catálogo, encomendas, itens, memberships, auditoria e rate limit; RLS aparece activo nas tabelas inspeccionadas.
- [x] Confirmada migração `0012_restrict_audit_trigger_exec` no histórico de migrações.
- [x] Advisor de segurança consultado. `leads` e `public_endpoint_rate_limits` têm RLS activo sem políticas; isso mantém o acesso negado por defeito e é compatível com o uso via service role, mas deve ser confirmado com testes de permissão.
- [ ] Cinco funções `SECURITY DEFINER` aparecem como executáveis por `authenticated`. Antes de alterar permissões, rever os corpos e dependências em políticas RLS; revogar indiscriminadamente pode quebrar autorização legítima.
- [ ] Protecção contra palavras-passe comprometidas está desactivada no Supabase Auth; requer decisão/configuração no painel de Auth.
- [ ] Não foi ainda executado teste end-to-end de checkout/tracking com dados de teste, nem teste de isolamento entre dois tenants.
- [ ] Deployment `[MILESTONE]` permanece bloqueado até terminar os testes integrados e a revisão de segurança.


### CI M4 — permissões de rate limit e provisionamento (2026-11-28)
- [x] A execução do workflow M4 technical checks passou no commit 848aa3ee34f8e9685c040cb2913563ffa9235ee5.
- [x] Passaram instalação de dependências, testes automatizados, ESLint, TypeScript e build de produção.
- Evidência: https://github.com/al-alanga/taketake/actions/runs/46152219363
- [x] Os testes de contrato cobrem privilégios da tabela public_endpoint_rate_limits, execução da RPC limitada a service_role, e verificações de admin/search_path nas funções de provisionamento.
- [ ] Estes são testes estáticos de migrações; não substituem verificações efectivas com papéis anon, authenticated e service_role na base de dados.
- [ ] Próximo bloco: testar autorização de transições de encomendas por papel e tenant; validar checkout e tracking end-to-end; rever as cinco funções SECURITY DEFINER antes de qualquer alteração de grants.
- [ ] Deployment [MILESTONE] não solicitado. Continuar a agrupar alterações e preservar a quota de builds Vercel.


### Auditoria de privilégios no Supabase real (2026-11-28)
- [x] Confirmado no projecto `taketake` que `leads` e `public_endpoint_rate_limits` têm RLS activo e não têm políticas RLS definidas.
- [x] A consulta de ACL não encontrou privilégios de tabela para `anon` ou `authenticated`; os acessos observados são de proprietário `postgres` e privilégios operacionais de `service_role`.
- [x] Confirmado que `consume_public_rate_limit`, `create_public_order` e `get_public_order_status` são executáveis por `service_role`, sem EXECUTE para `anon`/`authenticated`.
- [x] `audit_order_status_change` não tem EXECUTE para papéis de API; permanece propriedade de `postgres`.
- [!] `admin_create_tenant` e `create_tenant_for_current_user` são executáveis por `authenticated`, mas os corpos verificados exigem `auth.uid()` e `is_platform_admin()`; manter testes negativos reais como critério de fecho.
- [ ] Não foram executados testes end-to-end com tokens reais de utilizadores nem testes cruzados com duas lojas de teste. A auditoria de ACL não substitui esses testes.
- [ ] CI aprovada no commit `848aa3ee`; novos commits devem ser revalidados antes do deployment.
- [ ] Deployment `[MILESTONE]` continua por solicitar.

### Continuação M4 — correcção do formulário e CI (2026-11-28)
- [x] Corrigido o valor de reinicialização do formulário de leads: após envio, a preferência volta para `M-Pesa — API online`, opção aceite pela API, em vez do valor inválido `M-Pesa mensal`.
- [x] Acrescentado teste de regressão para confirmar que a preferência usada no reset do formulário está entre as opções aceites pelo endpoint `/api/leads`.
- [x] CI verde no commit `af4e51efd6678433db7116c4400d7f13cd4f396c`: testes automatizados, ESLint, TypeScript e build de produção concluídos com sucesso. Evidência: https://github.com/al-alanga/taketake/actions/runs/46153219529
- [ ] A CI é validação automatizada do código, não prova envio real de leads no deployment nem pagamentos/subscrições reais.
- [ ] Permanecem pendentes testes de integração com sessões reais, isolamento entre dois tenants, validação do tracking no ambiente publicado, configuração de email e integração oficial de cobrança M-Pesa.
- [ ] Nenhum deployment `[MILESTONE]` foi solicitado nesta intervenção; preservar a quota Vercel até ao fecho do marco.



### Continuação M4 — classificação de falhas no checkout e tracking (2026-11-28)
- [x] Checkout distingue erros esperados de validação (HTTP 400), recurso/loja não encontrado (HTTP 404) e falhas inesperadas do serviço (HTTP 503).
- [x] Tracking devolve HTTP 503 quando a RPC de consulta ou a RPC de rate limit falha, em vez de atribuir a falha ao pedido do cliente ou a um erro genérico 500.
- [x] Acrescentados testes de regressão de contrato para os dois comportamentos.
- [x] GitHub Actions M4 technical checks passou no commit c1129a760a06637453b83f269e06ad78f8b84b1d: testes, ESLint, TypeScript e build de produção. Evidência: https://github.com/al-alanga/taketake/actions/runs/46154311030
- [ ] Os testes são maioritariamente verificações estáticas de contrato; ainda não substituem testes HTTP end-to-end contra Supabase nem testes de isolamento com dois tenants e sessões reais.
- [ ] A integração oficial de cobrança M-Pesa e o ciclo de subscrição continuam por implementar/validar.
- [ ] Nenhum deployment [MILESTONE] foi solicitado; manter publicações agrupadas até existir evidência suficiente para fechar M4.


## M4 — segurança de IP e CI confirmada (2026-11-28)
- [x] Testes de contrato confirmam que checkout e tracking não consultam directamente `x-real-ip` e aplicam validação sintáctica de endereços IPv4/IPv6 antes de derivar a chave do rate limit.
- [x] Commit `06a099dcfe930617ef8a9a64aa7ebfd700ae2e3b` passou nos testes automatizados, ESLint, TypeScript e build de produção no GitHub Actions: https://github.com/al-alanga/taketake/actions/runs/46155392672
- [ ] A selecção do último IP válido de `x-forwarded-for` não prova por si só a confiança na cadeia de proxies. Confirmar a semântica dos cabeçalhos no Vercel e preferir um cabeçalho definido pelo runtime/plataforma quando disponível.
- [ ] Fazer testes HTTP end-to-end e de isolamento entre dois tenants com sessões/credenciais de teste; testes estáticos de contrato não substituem esta validação.
- [ ] O status de deployment do Vercel indicou rate limit de builds em 24 horas; não solicitar publicação até a janela passar e os testes de integração estarem prontos.

### Auditoria M4 — políticas RLS e privilégios efectivos (2026-11-28)
- [x] Consultadas directamente as políticas RLS actuais no Supabase para `orders`, `order_items`, `memberships`, `tenants`, `products`, `categories`, `locations` e `audit_logs`.
- [x] Confirmado isolamento por `tenant_id` nas políticas de leitura de encomendas/itens e nas operações de catálogo; as leituras públicas de catálogo estão limitadas a produtos publicados, categorias activas e lojas em estado `trial` ou `active`.
- [x] Confirmado que a política `orders_update_operations` permite, ao nível da RLS, UPDATE por membros com papéis operacionais; porém a consulta actual de privilégios efectivos não mostrou concessão de UPDATE/INSERT/DELETE a `authenticated` nas tabelas inspeccionadas. A política, por si só, não concede privilégios SQL.
- [!] Não alterar grants nem políticas com base apenas nesta revisão: as páginas de operação usam o cliente Supabase autenticado e as actualizações devem continuar a passar pela acção de servidor que valida transições, papel e `tenant_id`. Fazer teste negativo com sessão real antes de qualquer alteração.
- [ ] Executar testes integrados de dois tenants e papéis owner/manager/staff/kitchen; verificar tentativa de acesso cruzado e tentativa de UPDATE directo pela API Supabase.
- [ ] A auditoria de políticas/grants é somente leitura e não altera dados ou permissões. Não foi solicitado deployment `[MILESTONE]`.

### M4 — achado de privilégios e migração correctiva proposta (2026-11-28)
- [!] A consulta efectiva `has_table_privilege` no Supabase mostrou `TRUNCATE=true` para `anon`, `authenticated` e `service_role` nas tabelas centrais inspeccionadas. O ACL também contém privilégios `REFERENCES` e `TRIGGER` desnecessários para os papéis de API. Este achado exige validação e remoção dos privilégios excessivos.
- [!] A mesma consulta mostrou ausência de privilégios efectivos `SELECT` para `authenticated` em `orders`, `order_items`, `memberships` e `locations`, e ausência de `UPDATE` em `orders`; isso pode impedir operações do backoffice mesmo quando as políticas RLS existem. As políticas RLS não substituem os privilégios SQL.
- [x] Criada a migração `0013_api_table_grants.sql`: revoga `TRUNCATE/REFERENCES/TRIGGER` dos papéis de API, concede leituras necessárias e operações limitadas às tabelas de gestão, mantendo RLS como limite por tenant/role.
- [x] Adicionado teste de contrato para a intenção de least privilege na migração.
- [ ] Migração `0013` ainda não aplicada à base de dados real. Antes de aplicar, confirmar a revisão SQL, executar CI e planear verificação pós-migração de privilégios efectivos e operações com sessões de teste. Não declarar o backoffice validado até esses testes passarem.
- [ ] Nenhum deployment `[MILESTONE]` solicitado; esta intervenção não altera o ambiente publicado.

### M4 — refinamento least-privilege da migração (2026-11-28)
- [x] Revisto o fluxo real `updateOrderStatus`: a acção autenticada lê a encomenda no tenant escolhido, valida a transição, limita o papel kitchen e faz compare-and-set por estado actual.
- [x] Refinada a migração `0013_api_table_grants.sql` para revogar privilégios de tabela herdados por `PUBLIC`, `anon` e `authenticated` antes de conceder permissões específicas; `orders` permite apenas UPDATE nas colunas `status` e `updated_at`, não INSERT/DELETE nem alteração de totais/tenant_id.
- [x] Gestão de catálogo/localização e memberships usa grants por operação/coluna e continua subordinada às políticas RLS existentes.
- [x] Testes de contrato actualizados para verificar a revogação de privilégios herdados e o acesso limitado às colunas.
- [ ] CI dos últimos commits em execução; confirmar o resultado consolidado antes de aplicar a migração.
- [ ] Migração ainda não aplicada no Supabase. Depois da CI, rever os grants efectivos e executar testes com utilizadores de teste de duas lojas antes de considerar a autorização multi-tenant validada.

### M4 — transição de estado protegida na base de dados (2026-11-28)
- [x] A auditoria confirmou que as políticas RLS permitem UPDATE de encomendas a membros operacionais do tenant, mas o fluxo anterior aplicava a máquina de estados sobretudo na Server Action.
- [x] A Server Action foi alterada para chamar `transition_order_status`, em vez de executar UPDATE directo.
- [x] Criada a migração `0014_guard_order_status_transition.sql`: valida sessão autenticada, membership no tenant, restrições do papel kitchen e transições permitidas; remove o privilégio de UPDATE directo nas colunas de estado e limita EXECUTE da função aos utilizadores autenticados.
- [x] Adicionado teste de contrato para a acção e para a função SQL.
- [ ] CI após os últimos commits ainda precisa de confirmação.
- [ ] Migrações `0013` e `0014` não foram aplicadas ao Supabase; verificar sequência e resultado de privilégios depois de aplicação controlada.
- [ ] Continuam pendentes testes integrados com duas lojas e sessões autenticadas reais; os testes de contrato não substituem essa validação.
- [ ] Sem deployment `[MILESTONE]` solicitado.

### CI — correcção dos contratos após mover a transição para RPC (2026-11-28)
- [!] A primeira execução após introduzir `transition_order_status` falhou porque três testes antigos continuavam a exigir a implementação anterior (validação/UPDATE directamente na Server Action). O erro foi de contrato de teste desactualizado, não uma confirmação de falha do build.
- [x] Actualizados os testes para verificar a máquina de estados na migração SQL, o limite específico do papel kitchen e o tenant enviado à RPC.
- [ ] A nova execução CI para o commit `edcb46d` está em curso; aguardar resultado antes de considerar os testes consolidados.

### M4 — migrações aplicadas e verificação de privilégios (2026-11-28)
- [x] A execução CI do commit `edcb46d` passou: testes de regressão, ESLint, TypeScript e build de produção. Ver: https://github.com/al-alanga/taketake/actions/runs/46156690730
- [x] Aplicadas ao Supabase as migrações `0013_api_table_grants.sql` e `0014_guard_order_status_transition.sql`; o registo de migrações confirma ambas.
- [x] A verificação efectiva confirmou que `anon` não tem SELECT/INSERT/UPDATE/DELETE/TRUNCATE em encomendas; `authenticated` tem leitura das encomendas, mas não pode escrever directamente nelas; `transition_order_status(uuid,uuid,text)` é SECURITY DEFINER com `search_path` vazio, EXECUTE apenas para `authenticated` entre os papéis de API verificados.
- [x] A auditoria detectou que a revogação inicial também retirou os privilégios de tabela do `service_role`, necessários aos fluxos de servidor que usam a chave de serviço. Aplicada uma migração correctiva e versionada em `0015_service_role_backend_grants.sql`; verificação posterior confirmou SELECT/INSERT/UPDATE/DELETE para `service_role` nas tabelas operacionais e leads, sem TRUNCATE.
- [x] Removida do repositório a migração alternativa duplicada `0014_secure_order_status_transition.sql`, evitando duas migrações com o mesmo prefixo e definições divergentes.
- [ ] A CI precisa de nova confirmação após os commits mais recentes que versionam a migração `0015` e removem a migração duplicada.
- [ ] Ainda faltam testes de integração com sessões autenticadas reais de duas lojas, incluindo tentativas negativas por papel; privilégios/RLS verificados por SQL não substituem esses testes.
- [ ] Não foi solicitado deployment `[MILESTONE]`.


### M4 — nova verificação de ACL e RLS (2026-11-28, execução directa)
- [x] A execução mais recente do workflow **M4 technical checks** passou no commit `c99aca1`: https://github.com/al-alanga/taketake/actions/runs/46156946052
- [x] Consulta directa a `pg_proc` confirmou que `transition_order_status`, `create_public_order`, `get_public_order_status`, `admin_create_tenant` e `create_tenant_for_current_user` usam `SECURITY DEFINER` e `search_path = ''`.
- [x] ACL observada: `transition_order_status`, `admin_create_tenant` e `create_tenant_for_current_user` têm EXECUTE para `authenticated`; as funções públicas de encomendas têm EXECUTE para `service_role`, não para `anon`.
- [x] As políticas RLS inspeccionadas limitam leitura operacional de encomendas, artigos e memberships a membros do tenant; gestão de produtos/categorias exige `owner` ou `manager`; a montra pública só lê produtos publicados/categorias activas em lojas `trial` ou `active`.
- [!] A política `orders_update_operations` existe para papéis operacionais, mas o UPDATE directo continua revogado por ACL. O fluxo de mudança de estado deve permanecer via RPC protegida.
- [ ] A auditoria SQL não substitui testes com JWTs/sessões reais para duas lojas; ainda faltam testes negativos de tenant cruzado e verificação dos papéis em execução.
- [ ] Não foi solicitado deployment `[MILESTONE]`.


### M4 — harness de integração multi-tenant (2026-11-28)
- [x] Criado `tests/m4-tenant-isolation.integration.test.mjs`, com autenticação real via Supabase Auth (chave anon + email/password, sem service-role) para dois utilizadores de teste de tenants distintos.
- [x] O teste verifica memberships próprias, ausência de leitura de memberships/encomendas/produtos/categorias do tenant alheio e bloqueio de UPDATE directo do estado de encomendas.
- [x] Adicionado comando `npm run test:integration`. O teste é opt-in: quando faltam variáveis de ambiente, fica explicitamente skipped; isso não conta como validação real de isolamento.
- [~] Os testes com sessões reais de duas lojas ficam planeados para uma fase posterior e **não bloqueiam** o avanço do desenvolvimento actual. O teste é opt-in e pode ser executado quando houver contas de teste dedicadas.
- [x] CI do commit `c12054a` passou: https://github.com/al-alanga/taketake/actions/runs/46158310648. Esta execução confirma os testes automatizados disponíveis, lint, typecheck e build; não equivale à execução do teste de integração com sessões reais.
- [ ] Na fase posterior, configurar num ambiente seguro `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `M4_TENANT_A_ID`, `M4_TENANT_B_ID`, `M4_TENANT_A_EMAIL`, `M4_TENANT_A_PASSWORD`, `M4_TENANT_B_EMAIL`, `M4_TENANT_B_PASSWORD`. Usar contas dedicadas; nunca guardar credenciais no repositório nem usar a chave service-role neste teste.
- [ ] Não foi solicitado deployment `[MILESTONE]`.


### M4 — cobertura automatizada dos guardrails operacionais (2026-11-28)
- [x] Adicionado `tests/m4-operational-guardrails.test.mjs` para cobrir por testes de contrato: transição de estado apenas via RPC protegida e com tenant explícito; restrição de gestão de catálogo a owner/manager; provisionamento/convites apenas por administrador da plataforma; fila da cozinha limitada ao tenant e aos estados activos.
- [x] Esta cobertura faz parte de `npm test` e não depende de credenciais, sessões reais ou dados de produção.
- [x] A integração com duas lojas continua como teste opt-in para uma fase posterior, sem bloquear o desenvolvimento corrente.
- [ ] Confirmar CI deste commit antes de considerar a nova cobertura consolidada.
- [ ] Nenhum deployment `[MILESTONE]` solicitado.


### M4 — reforço da regressão de permissões (2026-11-28)
- [x] A CI dos commits `ac1d1c9` e `41032a1` passou, incluindo testes automatizados, ESLint, TypeScript e build de produção: https://github.com/al-alanga/taketake/actions/runs/46159289102.
- [x] A suite `m4-operational-guardrails` foi ampliada para verificar validação de papel, UUID de tenant e email antes do convite, bem como verificação da identidade do administrador antes da operação privilegiada.
- [ ] A CI da última ampliação (`b3bc409`) está pendente; aguardar resultado antes de considerar esta alteração consolidada.
- [x] A política de marcos mantém-se: alterações normais em `main` não são um pedido de deployment; deployments manuais apenas em marcos identificados com `[MILESTONE]`, depois de validação técnica e funcional suficiente.
- [ ] Integração com sessões reais multi-tenant permanece planeada para fase posterior, sem bloquear o desenvolvimento actual.


### M4 — regressão adicional de catálogo e convites (2026-11-28)
- [x] Suite de contratos ampliada para verificar a aceitação apenas de URLs HTTPS para imagens, limites de preço, estados permitidos e scoping por tenant nas mutações de produtos/categorias.
- [x] Suite ampliada para verificar uso server-side da chave service-role e fluxo de convite/associação a membership, sem expor a chave em variáveis `NEXT_PUBLIC_*`.
- [x] CI das suites anteriores passou em testes, lint, typecheck e build: https://github.com/al-alanga/taketake/actions/runs/46159562217.
- [ ] A nova execução após o commit `2176b5b` está pendente: https://github.com/al-alanga/taketake/actions/runs/46159655720.
- [x] Política de deployments mantida: sem deployment nesta intervenção; deployment manual apenas num marco identificado com `[MILESTONE]`, depois de consolidação do conjunto de alterações.


### Correcção da regressão automatizada — 2026-11-28
- [x] Identificada falha nas novas asserções de contrato de catálogo: a expressão regular para URL HTTPS estava demasiado escapada e falhava no teste, antes de lint/typecheck/build.
- [x] Simplificada a asserção para verificar directamente o contrato existente no código, sem alterar o comportamento de produção.
- [ ] CI da correcção `587f1f3` em fila: https://github.com/al-alanga/taketake/actions/runs/46160048850.
- [x] Sem deployment solicitado; o M4 só avança para um deployment manual num marco `[MILESTONE]` depois de a CI voltar a passar.


### M4 — consistência da máquina de estados das encomendas (2026-11-28)
- [x] Adicionado teste de regressão que compara a máquina de estados na Server Action com a RPC SQL `transition_order_status`, incluindo transições permitidas, SECURITY DEFINER, `search_path` vazio, revogação de UPDATE directo e scoping por tenant/estado actual.
- [x] A CI da correcção das asserções anteriores passou: https://github.com/al-alanga/taketake/actions/runs/46160048850 e https://github.com/al-alanga/taketake/actions/runs/46160062959.
- [ ] A nova suite de paridade app/base de dados ainda aguarda CI após o commit `d240075`.
- [x] Testes de sessões reais multi-tenant continuam adiados e não bloqueiam este bloco.
- [x] Nenhum deployment solicitado; manter deployment manual exclusivamente para marcos `[MILESTONE]` após validação agrupada.


### M4 — verificação directa na base de dados activa (2026-11-28)
- [x] Confirmado no projecto Supabase `actxchdqfecwxmpsdkao` que as migrações `0013_api_table_grants`, `0014_guard_order_status_transition` e `0015_service_role_backend_grants` estão registadas como aplicadas.
- [x] Consultadas as políticas efectivas em `pg_policies`: as sete tabelas operacionais verificadas (`tenants`, `memberships`, `orders`, `order_items`, `products`, `categories`, `platform_admins`) têm RLS activo.
- [x] Verificados privilégios efectivos da RPC: `anon` não pode executar `transition_order_status`; `authenticated` pode; `authenticated` não tem privilégio de UPDATE directo na coluna `orders.status`.
- [x] Invocação de guarda com argumentos nulos rejeitada pela função; verificados os cinco RPCs privilegiados quanto a `SECURITY DEFINER`, `search_path` vazio e privilégios de execução.
- [x] A base de dados está vazia neste momento (0 tenants, memberships, encomendas, produtos e categorias); por isso, não existem dados de produção que pudessem ser reutilizados como fixtures de teste.
- [ ] A autenticação real de dois utilizadores distintos e a prova de isolamento por JWT continuam pendentes, porque não existem contas/memberships de teste configuradas. Isto fica como complemento futuro, não bloqueia o desenvolvimento corrente.
- [x] Adicionados contratos automatizados para privilégios SQL e políticas RLS em `tests/m4-security-contract.test.mjs`.
- [ ] CI do commit `7882ddf` ainda em fila: https://github.com/al-alanga/taketake/actions/runs/46160680458.
- [x] Nenhum deployment solicitado; manter deployments manuais agrupados em marcos identificados com `[MILESTONE]`.

### Evidências consolidadas M4 — CI do commit 5df37d6 (2026-11-28)
- [x] GitHub Actions **M4 technical checks** concluído com sucesso no commit `5df37d6dc3d0fde61a86c16f8edba0ce8152b87`: https://github.com/al-alanga/taketake/actions/runs/46161278827
- [x] O job `quality` concluiu com `success`; os passos Install dependencies, Automated regression tests (`npm test`), ESLint (`npm run lint`), TypeScript (`npm run typecheck`) e Production build (`npm run build`) passaram.
- [x] O build Next.js compilou e gerou 16/16 páginas estáticas/prerenderizadas, com rotas dinâmicas para acesso, API, cozinha, loja e painel.
- [x] Corrigidos os contratos RLS que estavam a falhar devido a expressões regulares com escaping incorrecto; as verificações agora correspondem aos nomes e às migrações reais: políticas de membros em `0001_core_multitenant.sql` e políticas da montra pública em `0005_public_storefront_read.sql`.
- [!] A CI passou com avisos não bloqueantes: 7 avisos ESLint (incluindo variável `money` não usada e uso de `<img>` em vez de `next/image`), aviso Autoprefixer em `globals.css` e aviso de depreciação de `punycode`/ações GitHub Node.js 20. Registar e tratar numa intervenção de qualidade separada.
- [x] A suite de regressão foi executada na CI sem falha. A prova aqui é a execução automatizada do pipeline; não se afirma um número de testes porque o resumo numérico não foi extraído do log.
- [ ] Teste de isolamento multi-tenant com dois JWTs/sessões reais continua opt-in e pendente; o teste é ignorado quando faltam credenciais de teste, pelo que esta CI não comprova o isolamento runtime entre duas lojas.
- [ ] Testes HTTP no deployment (checkout, tracking, HTTP 429, concorrência/rollback e transições por papel) continuam pendentes.
- [x] Nenhum deployment foi criado ou solicitado nesta intervenção; manter deployments manuais agrupados em marcos `[MILESTONE]`.
- [x] A execução anterior `46161266872` falhou por contrato de teste ainda mal escapado; a execução posterior `46161278827` é a evidência consolidada e passou.

### Intervenção de fecho dos pontos técnicos disponíveis — 2026-11-28
- [x] Pipeline CI actualizado para executar `npm run test:integration` quando forem configurados os secrets dedicados `M4_SUPABASE_URL`, `M4_SUPABASE_ANON_KEY`, `M4_TENANT_A_ID`, `M4_TENANT_B_ID`, `M4_TENANT_A_EMAIL`, `M4_TENANT_A_PASSWORD`, `M4_TENANT_B_EMAIL` e `M4_TENANT_B_PASSWORD`. Sem estes secrets, o teste mantém-se explicitamente opt-in; não confundir skip com aprovação de isolamento real.
- [x] O teste multi-tenant passou a exigir fixtures próprias de memberships, encomendas, produtos e categorias em ambos os tenants; evita concluir isolamento com consultas vazias.
- [x] O teste de UPDATE directo de estado passou a seleccionar uma encomenda real do tenant A e tentar alterá-la por ID, evitando um falso positivo causado por UPDATE a zero linhas.
- [x] Removido o formatador monetário não utilizado do ecrã da cozinha.
- [x] Corrigido o valor CSS `align-items:end` para `align-items:flex-end`, eliminando o aviso Autoprefixer correspondente.
- [x] Nomeada a variável da configuração ESLint para eliminar o aviso `import/no-anonymous-default-export`.
- [x] Os avisos de `<img>` nas páginas de demonstração, montra e catálogo foram tratados com `next/image`, dimensões e `sizes` explícitos. Foi mantido `unoptimized` para preservar URLs externas arbitrárias fornecidas pelos restaurantes sem exigir allowlist de hosts; a optimização por servidor fica pendente até existir política de domínios de imagem.
- [ ] O teste JWT real continua dependente de contas de teste e fixtures dedicadas, guardadas como secrets no GitHub Actions. Não criar utilizadores nem dados de teste na base de produção sem ambiente/contas dedicadas.
- [ ] Os testes HTTP de checkout/tracking, 429, rollback e transições por papel precisam de deployment do código actual. Não executados contra deployments antigos, pois isso não validaria os commits actuais; respeitar o deployment agrupado de marco `[MILESTONE]`.
- [ ] Não activar cobrança M-Pesa/subscrições nem convites reais neste bloco: continuam dependentes de credenciais oficiais, configuração SMTP e validação operacional.
- [ ] A CI final dos commits desta intervenção ainda precisa de confirmação antes de declarar estes ajustes tecnicamente consolidados.

### Continuação — imagens e validação CI (2026-11-28)
- [x] Substituídos os elementos `img` da landing page, storefront pública e gestão de catálogo por `next/image`, com dimensões/sizes adequados para reduzir avisos e preservar o layout.
- [x] URLs externos continuam sem restrição a uma lista de domínios, usando `unoptimized` por segurança de compatibilidade; isto remove os avisos de lint de `<img>`, mas não afirma optimização de transferência no servidor.
- [x] Execuções CI após alterações: [c3a06d5](https://github.com/al-alanga/taketake/actions/runs/46162043545), [950776a](https://github.com/al-alanga/taketake/actions/runs/46162046141), [9a385ee](https://github.com/al-alanga/taketake/actions/runs/46162048937). À hora desta anotação, as três estavam ainda em execução, sem conclusão publicada.
- [ ] Validar o resultado final do CI no commit mais recente antes de declarar o bloco fechado.

### Continuação de 2026-11-28 — CI confirmado e correcção de imagem residual
- [x] CI aprovado nos commits `c3a06d5`, `950776a`, `9a385ee` e documentação `af12817`: regressão, ESLint, TypeScript e build de produção passaram.
- [x] O log da suite mostra 36 testes aprovados, zero falhas e 2 ignorados na suite de regressão; o teste de isolamento multi-tenant foi ignorado porque faltam os secrets/fixtures dedicados. O comando de integração também foi ignorado (1 teste) por falta de credenciais.
- [x] Identificado e corrigido o último `<img>` remanescente na secção “Outras opções” da storefront, que não tinha sido coberto pela substituição inicial.
- [ ] A nova CI para `35c8faf` ainda está pendente. Não declarar o commit mais recente validado até a execução terminar.
- [ ] Não foram fornecidas credenciais de duas lojas dedicadas; não criar contas/fixtures na base de produção. A validação JWT real permanece pendente de um ambiente seguro de teste.
- [ ] Testes HTTP contra o código actualmente publicado dependem do deployment de marco; não foram executados nesta intervenção.

### Verificação adicional e actualização do workflow — 2026-11-28
- [x] CI do commit `35c8faf` concluído com sucesso: https://github.com/al-alanga/taketake/actions/runs/46162347854
- [x] Resultado de regressão extraído do log: 36 aprovados, 0 falhas, 2 ignorados. Os dois ignorados são os testes de isolamento com sessões reais, por falta de variáveis/secrets e fixtures; não são considerados aprovados.
- [x] ESLint, TypeScript e build de produção passaram no commit `35c8faf`; build gerou 16/16 páginas estáticas/prerenderizadas.
- [x] Actualizado o workflow para `actions/checkout@v5` e `actions/setup-node@v5` para reduzir avisos de compatibilidade com Node.js 20 nos runners actuais.
- [ ] CI do commit que actualiza o workflow ainda deve ser confirmada após esta alteração.
- [ ] O aviso de depreciação do módulo `punycode` vem da árvore de dependências/ferramentas e permanece registado; não afecta a aprovação do build.
- [ ] Testes multi-tenant reais e testes HTTP no deployment continuam pendentes por dependerem de ambiente de teste com contas/fixtures e publicação do código actual. Não são marcados como concluídos.


---

## B8 — Consolidação de segurança e prontidão (actualização 2026-11-29)

Esta secção é a referência corrente para o estado dos milestones. As listas históricas acima registam o progresso à data em que foram escritas; os itens B6, B7 e M6 assinalados como pendentes nesses registos foram entretanto fechados e não devem ser reabertos sem regressão concreta.

### Estado confirmado dos marcos
- [x] M4 — gates técnicos automatizados aprovados na main.
- [x] M5 — aceite para progressão por decisão de gestão; a cobrança C2B M-Pesa real permanece explicitamente adiada e não é declarada testada.
- [x] M6 — fechado em CI: testes PostgreSQL transaccionais e de resgate concorrente de cupões aprovados; gate principal de regressão, ESLint, TypeScript e build aprovados no registo de fecho.
- [x] B6 — analytics fechado por CI.
- [x] B7 — administração da plataforma fechada por testes transaccionais e gates técnicos.
- [ ] B8 — prontidão de produção: consolidar documentação, rever avisos de segurança Supabase, verificar permissões de runtime, confirmar gates na revisão corrente e validar o deployment apenas após autorização explícita [MILESTONE].

### Evidência observada nesta revisão
- Commit principal observado antes desta actualização: ed2dc54c380804aee221bbd723f344098de8f2a5.
- GitHub Actions no commit observado: Main quality gates (no deployment), M4 technical checks, M5 billing/application checks e B6 Analytics Quality Gates com conclusão success.
- O projecto Vercel tekateka reporta live=false; os 10 deployments recentes consultados estavam CANCELED. Não considerar a versão corrente publicada.
- A base Supabase tem RLS activo nas tabelas públicas inspeccionadas. As tabelas sem políticas explícitas (incluindo leads, billing_payments, billing_webhook_events, mpesa_configuration, public_endpoint_rate_limits, subscription_plans e tenant_subscriptions) também não concedem privilégios directos a anon/authenticated nas verificações SQL; manter este acesso negado por defeito.
- As funções administrativas SECURITY DEFINER que aceitam authenticated incluem verificações de auth.uid() e associação em platform_admins no corpo inspeccionado. As funções de analytics e transição de encomendas verificam a associação/role de tenant no servidor. A existência de EXECUTE para authenticated, por si só, não demonstra autorização incorrecta; continuar a validar chamadas negadas e privilégios mínimos.
- O advisor de segurança continua a assinalar a protecção de palavras-passe comprometidas desactivada, RLS sem políticas explícitas em tabelas de acesso indirecto/servidor, e funções SECURITY DEFINER expostas a authenticated. Avaliar e corrigir apenas após confirmar o contrato de cada função; não retirar grants indiscriminadamente porque pode quebrar políticas RLS e operações legítimas.
- O advisor de performance sinaliza múltiplas políticas permissivas SELECT na tabela promotions. É uma oportunidade de optimização, não evidência de falha funcional.
- O advisor de segurança foi consultado em 2026-11-29; as verificações SQL de privilégios e definições foram somente de leitura. Nenhuma tabela de negócio foi alterada nesta revisão.
- Não foram efectuados deployment, activação de pagamento, alteração de credenciais, alteração destrutiva de permissões ou mudança de dados de clientes.

### Próximas acções B8 — sem repetir validações históricas aprovadas
1. Não repetir os testes de analytics B6, os testes transaccionais M6 de isolamento/concorrência/fidelização/promoções, nem os cenários B7/M5 que já foram executados e aprovados e cujo código de negócio não foi alterado nesta intervenção. A evidência histórica mantém-se válida para esses mesmos commits/caminhos; só reabrir se uma alteração concreta os afectar.
2. Corrigir e executar a suite automatizada uma vez na ponta actual da `main`, porque foram alterados testes de contrato após remoção de ficheiros/índices M-Pesa. O run de 2026-11-29 às 19:01 identificou cinco falhas de teste por expectativas obsoletas: a UI de billing, a verificação do painel, o teste de auditoria e duas referências à rota M-Pesa apagada. As referências obsoletas foram corrigidas; não há ainda evidência de um novo run de GitHub Actions concluído.
3. Se a suite identificar uma falha de implementação (não apenas teste obsoleto), executar somente o cenário funcional afectado, reutilizando as fixtures/identidades já aprovadas.
4. Rever a protecção de palavras-passe comprometidas no Supabase Auth; o aviso foi observado, mas não foi alterada a configuração Auth nesta intervenção.
5. Reconciliar os avisos `SECURITY DEFINER` com os contratos de autorização. Não revogar grants em massa: a consulta confirmou verificações internas nas funções inspeccionadas, e as tabelas server-only mantêm privilégios directos negados.
6. O estado de Vercel para os commits de documentação/testes aponta para `build-rate-limit`; não há novo deployment confirmado. Não promover deployment sem o gate e a autorização explícita [MILESTONE].
7. Manter C2B M-Pesa real fora do âmbito activo de M5.


## Segurança e coerência funcional — revisão após remoção da API M-Pesa (2026-11-29)

### Decisões de âmbito
- M4, M5, M6, B6 e B7 mantêm-se fechados historicamente, mas isso não equivale à aprovação da versão corrente após a intervenção. Não reabrir um milestone por conveniência de checklist; reabrir apenas perante regressão funcional concreta.
- A integração M-Pesa API foi retirada do produto activo e fica fora do âmbito pendente. Permanecem pagamentos manuais por M-Pesa/e-Mola e transferência bancária, com comprovativo privado e revisão humana.
- B8 é o único bloco aberto de consolidação transversal: segurança efectiva, coerência entre código/migrações/testes, regressão integral e validação da versão publicada. A gestão de milestone não substitui os gates técnicos.

### Implementação e evidência
- [x] Removidas a página de configuração API, as rotas de configuração/teste de sessão, e os RPCs/tabela específicos da integração activa.
- [x] Migração `20261129210000_remove_mpesa_api_integration.sql` aplicada no Supabase activo; consultas SQL confirmaram que a tabela `mpesa_configuration` e os três RPCs de API já não existem.
- [x] Landing page e intake de leads limitados a modalidades manuais; o backoffice mantém revisão de comprovativos.
- [x] CI da revisão anterior executou ESLint e TypeScript com sucesso; regressão falhou em cinco verificações que ainda assumiam a antiga API ou as antigas regras de pagamento automático.
- [x] Corrigidos os testes obsoletos em `tests/b7-admin-surface-security.test.mjs`, `tests/m5-billing-admin.test.mjs`, `tests/m5-billing-workflows.test.mjs` e `tests/m5-billing-audit.test.mjs` para verificar o fluxo manual activo e a remoção da API, em vez de exigir ficheiros/RPCs apagados.
- [ ] Executar/confirmar a CI da ponta actual de `main`: suite integral, ESLint, TypeScript e build de produção. Não declarar aprovação antes do resultado do pipeline; não repetir separadamente testes funcionais históricos não afectados.
- [ ] Fazer revisão de autorização negativa das funções privilegiadas, RLS e privilégios efectivos, sem remover grants necessários sem validar o contrato de cada função.
- [ ] Validar o fluxo manual completo com utilizador autorizado: submissão, comprovativo privado, revisão, activação apenas após confirmação e rejeição sem activar subscrição.
- [ ] Rever configuração Supabase Auth para protecção contra palavras-passe comprometidas; confirmar compatibilidade e efeito antes de alterar.
- [ ] Reutilizar a evidência de isolamento multi-tenant previamente aprovada; só repetir o teste com JWTs se a CI mostrar regressão ou se o código de autorização afectado mudar. Testes ignorados não contam como prova nova.
- [ ] Validar endpoints HTTP no deployment do código actual, incluindo checkout, tracking, rate limit 429, concorrência/rollback e transições por papel/tenant.
- [ ] Verificar estado do deployment Vercel depois dos gates. Não criar nem promover deployment sem autorização explícita `[MILESTONE]`.

### Critério real de fecho de B8
B8 só fecha com: (1) regressão, ESLint, TypeScript e build aprovados no mesmo commit; (2) testes transaccionais PostgreSQL aplicados e aprovados; (3) autorização negativa e isolamento multi-tenant com identidade real ou evidência equivalente robusta; (4) fluxo manual de billing comprovado sem activação antecipada; (5) verificação do deployment correspondente após autorização. Um item ignorado, um teste estático de contrato, uma aprovação histórica ou um estado de gestão não substitui estes critérios.

### Regra de reporte
Reportar separadamente: implementação no repositório, testes automatizados, testes reais com identidade/dados, estado de Supabase e estado de publicação. Não usar percentagens de gestão como prova de segurança. A integração M-Pesa API não é pendência de M5; é trabalho futuro fora do âmbito corrente.
