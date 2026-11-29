# Tekateka — integração M-Pesa C2B (Sandbox)

## Âmbito e estado

Este documento adapta os parâmetros fornecidos para o produto **Tekateka**, a plataforma SaaS de encomendas para restaurantes, take-aways e pastelarias em Moçambique. A integração serve inicialmente para pagamentos de subscrições/planos da plataforma; não deve ser confundida com pagamentos de encomendas dos clientes dos restaurantes, que são um fluxo de produto separado.

**Estado: integração futura, removida do produto activo.** O ecrã de configuração, as rotas de API e o teste de sessão foram removidos. Este documento fica apenas como referência histórica para uma futura intervenção explicitamente autorizada; nenhum parâmetro aqui descrito está activo ou deve ser usado para iniciar pagamentos.

## Parâmetros de Sandbox fornecidos

| Campo | Valor / decisão |
|---|---|
| Provedor | Vodacom M-Pesa Moçambique |
| Ambiente | Sandbox |
| Host base | `https://api.sandbox.vm.co.mz` |
| Protocolo | HTTPS |
| Modelo indicado | C2B Single Stage |
| Porta indicada para C2B | `18352` |
| Porta indicada para consulta de estado | `18353` — path ainda por confirmar |
| Service Provider Code | `902809` |
| Formato | JSON |
| Autenticação indicada | Bearer token, segundo o mecanismo oficial da conta |
| Número pagador | MSISDN introduzido no checkout de pagamento |
| Valor de referência de teste | 500 MZN; não executar sem autorização e MSISDN Sandbox válido |

### Endpoint C2B registado para validação

`POST https://api.sandbox.vm.co.mz:18352/ipg/v1x/c2bPayment/singleStage/`

Este endpoint foi fornecido como referência técnica e ainda precisa de ser validado contra o pacote/API habilitado para a conta Vodacom. Não é usado pelo teste de ligação existente: esse teste apenas solicita uma sessão e **não inicia um pagamento**.

### Origin

Não pré-preencher nem assumir `developer.mpesa.vm.co.mz` como Origin válido. O Origin autorizado deve ser obtido da configuração oficial da aplicação no portal/conta Vodacom. Guardar apenas o valor confirmado em `M5_MPESA_API_ORIGIN` para o gate de staging e na configuração protegida do Supabase.

### Credenciais

- `MPESA_API_KEY`: segredo da API, apenas no backend / GitHub Actions Secrets.
- `MPESA_PUBLIC_KEY`: chave pública fornecida para o mecanismo de autenticação.
- `MPESA_SERVICE_PROVIDER_CODE=902809`: confirmar que é válido para a conta Sandbox atribuída.

Nunca colocar credenciais no frontend, no repositório, nos logs ou em variáveis `NEXT_PUBLIC_*`. A configuração administrativa existente guarda credenciais no Supabase Vault. O segredo nunca deve ser devolvido por endpoints de leitura.

## Payload C2B de referência

```json
{
  "input_TransactionReference": "TEKATEKA-TEST-UNIQUE-001",
  "input_CustomerMSISDN": "25884XXXXXXXX",
  "input_Amount": "500",
  "input_ThirdPartyReference": "TEKATEKA-TEST-ORDER-001",
  "input_ServiceProviderCode": "902809"
}
```

Os identificadores e MSISDN acima são exemplos ilustrativos, não credenciais nem uma transacção executada. A referência deve ser gerada pelo servidor e ser única; o montante deve vir do preço da subscrição/pedido persistido no servidor, nunca do browser. Confirmar com a documentação da conta os tipos exactos, campos obrigatórios, formato de montante e resposta esperada.

## Fluxo alvo no Tekateka

1. Utilizador autenticado escolhe um plano ou compra créditos, quando esse produto estiver implementado.
2. Checkout recolhe o MSISDN que será usado para a transacção; não reutiliza silenciosamente um número guardado na conta.
3. Backend cria registo pendente com tenant, plano, montante MZN, referência interna e chave de idempotência.
4. Backend chama a API do operador com credenciais do lado servidor.
5. A interface mostra apenas estado pendente enquanto a resposta não provar pagamento concluído.
6. Backend reconcilia a resposta síncrona e/ou callback com a consulta de estado oficial.
7. Só depois de validar sucesso, referência, montante, moeda, conta/merchant e ID único do operador, uma operação transaccional idempotente actualiza o ledger e activa a subscrição/créditos.
8. Repetições, eventos atrasados e callbacks duplicados não podem creditar duas vezes.

Estados de domínio sugeridos: `PAYMENT_PENDING`, `PROCESSING`, `PAID`, `FAILED`, `EXPIRED`, `CANCELLED`. Mapear códigos do operador para estes estados apenas depois de confirmar o contrato oficial.

## Callback e reconciliação

Não remover o webhook por suposição nem implementar um HMAC/segredo inventado como se fosse fornecido pelo operador. O contrato de callback, autenticação, códigos de sucesso/falha, retries, IDs de transacção e consulta de estado deve ser obtido no portal oficial/através da Vodacom. A notificação recebida não deve, isoladamente, activar uma subscrição: validar o evento e reconciliar com a transacção no operador sempre que o contrato o permita.

## Variáveis de configuração (nomes propostos, não todas confirmadas no código)

```env
MPESA_ENV=sandbox
MPESA_BASE_URL=https://api.sandbox.vm.co.mz
MPESA_C2B_PORT=18352
MPESA_STATUS_PORT=18353
MPESA_SERVICE_PROVIDER_CODE=902809
MPESA_API_KEY=
MPESA_PUBLIC_KEY=
# Definir só após confirmar o Origin autorizado da aplicação
M5_MPESA_API_ORIGIN=
```

As variáveis abaixo são apenas referências históricas para uma possível integração futura. O gate actual de release já não solicita credenciais M-Pesa API nem executa teste de sessão.

## Segurança e critérios de aceitação

- Credenciais só no servidor e no Vault/Secrets.
- RLS e autorização por tenant para pagamentos e histórico.
- Validar referência, valor exacto, moeda MZN, estado e identificador único do operador.
- Idempotência no pedido e na aplicação de crédito/activação.
- Ledger auditável; MSISDN privado e visível apenas quando necessário.
- Testes de isolamento entre tenants, retries, eventos duplicados, pagamentos atrasados e divergências de montante.
- Gate apenas num projecto Supabase descartável, nunca em `actxchdqfecwxmpsdkao`.
- Não efectuar deploy no Vercel nesta fase; respeitar o gate de release `[MILESTONE]`.

## Estado final deste documento

A integração M-Pesa C2B foi removida do produto activo por decisão de âmbito. Este ficheiro é apenas uma referência histórica para uma eventual integração futura autorizada. Os parâmetros, payloads, endpoints, variáveis e passos descritos acima não representam uma implementação existente nem uma configuração activa.

Não há pendências de implementação M-Pesa API dentro de M5. Se a integração for retomada no futuro, deverá ter um novo escopo/milestone, documentação oficial confirmada, credenciais seguras, reconciliação idempotente e testes em ambiente isolado antes de qualquer deployment.
