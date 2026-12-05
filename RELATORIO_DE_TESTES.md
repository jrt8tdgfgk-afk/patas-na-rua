# Relatório de entrega e verificação

Data: 20/11/2026. Ambiente local Windows, Node.js 24.22.1. Nenhum deploy ou recebimento real foi realizado.

## Resultado executado

| Verificação | Resultado |
|---|---|
| TypeScript estrito (`tsc --noEmit`) | Aprovado |
| Build Next.js 16.4.6 com Webpack | Aprovado, todas as rotas geradas |
| Vitest: regras de domínio, pagamentos e PostgreSQL local | 16 testes aprovados |
| Playwright: desktop Chromium e emulação móvel iPhone 13 em Chromium | 8 testes aprovados |
| Inspeção visual das capturas completas | Desktop e celular revisados, sem transbordamento horizontal |
| Trava de produção sem configuração | Bloqueio esperado, código de saída 1 e lista de pendências |

Os comandos equivalentes estão no README. O build Turbopack encontrou falha de subprocesso neste Windows; o projeto foi configurado com Webpack e o build final passou. Um seletor de teste inicialmente encontrou dois elementos `role=alert` (o aviso da aplicação e o anunciador do Next); o teste foi corrigido para consultar o aviso dentro do modal e toda a rodada final passou.

## Cobertura realizada

- Download do **PDF real existente**, sem pagamento e sem cadastro: resposta 200, tipo PDF e assinatura `%PDF-` conferidos no navegador de testes.
- Seleção exclusiva de valor, valor personalizado válido, bloqueio de R$ 0,50 e exibição do total.
- Checkout sem credenciais: mensagem de indisponibilidade, guia acessível e nenhum QR inventado.
- Modal com contrato HTTP controlado pelo teste: imagem QR, código copia e cola, acionamento da API de clipboard, prazo, estado pendente e confirmação somente após retorno PAID do status.
- Expiração: QR oculto, mensagem de expiração e consulta disponível.
- Webhook sem autenticação recusado pelo endpoint; requisição externa ao checkout recusada; rotina de manutenção sem segredo recusada.
- HMAC válido do corpo bruto aceito; assinatura inválida, corpo alterado e segredo incorreto rejeitados nos testes de segurança.
- Criação única mesmo após repetição em PENDING, PAID e EXPIRED; alteração de valor na mesma tentativa rejeitada.
- Falha de comunicação preserva a tentativa em estado incerto e não dispara nova criação.
- Valor/ambiente divergente e estado não corroborado pelo gateway não confirmam pagamento.
- Migração SQL aplicada a PostgreSQL local PGlite; confirmação transacional, ID duplicado, reenvio com novo ID, devolução seguida de confirmação atrasada, confirmação após expiração e limite de tentativas verificados.
- Dashboard SQL atualizado após confirmação, isolado por projeto e excluindo cobrança de teste dos totais reais.
- Permissões de banco: anônimo não lê contribuições nem executa função de confirmação.
- Interface administrativa de login visível; API administrativa recusa acesso sem configuração/sessão.
- Capturas: `tests/e2e/screenshots/desktop.png` e `mobile.png`.

Os códigos e a pequena imagem QR presentes nos testes são fixtures identificadas nos arquivos de teste, não dados de produção nem códigos pagáveis. O código público da aplicação não possui resposta simulada de sucesso. A emulação móvel não substitui teste em aparelho físico e aplicativo bancário.

## Implementado, mas ainda sem validação integrada externa

| Fluxo | Pendência exata |
|---|---|
| Gerar cobrança AbacatePay de teste | Chave `abc_dev_` com permissões TRANSPARENT:CREATE e TRANSPARENT:READ |
| Receber webhook real e confirmar cobrança de teste | URL HTTPS pública de homologação, segredo cadastrado, eventos v2 corretos e simulação pelo provedor |
| Persistência Supabase hospedada | URL, chave anon, service role e aplicação das duas migrações no projeto real |
| Login administrativo bem-sucedido e gestão real | Usuário Supabase Auth autorizado na tabela administrators |
| Upload real para Storage e edição persistente | Bucket/migração e credenciais do Supabase; assinatura e validação implementadas, não exercitadas contra conta real |
| Dashboard e CSV com dados externos | Credenciais e cobranças do ambiente correspondente; lógica SQL testada localmente |
| Meta Pixel/CAPI e deduplicação no Events Manager | Pixel, token, versão Graph confirmada, código de teste e consentimento |
| Cron em hospedagem | Projeto de homologação/produção autorizado, CRON_SECRET e monitoramento de execução |
| Recebimentos reais/publicação comercial | Autorização expressa, conta aprovada, CNPJ/endereço/identificação regularizados e revisão legal |

Não foi criada conta AbacatePay ou Supabase, nem inserida chave privada. Nenhuma contribuição foi processada no provedor nesta entrega. Os testes de confirmação cobrem o serviço com gateway controlado e a função SQL real local; o teste de ponta a ponta **AbacatePay → webhook público → Supabase hospedado → navegador** permanece pendente das configurações acima.

## Decisões e limites operacionais

- Nome público e contato configuráveis: Projeto Patas na Rua / patasnarua9@gmail.com. Sem CNPJ inventado e sem CPF público. Rodapé e documentos sinalizam a identificação pendente.
- Produção permanece bloqueada. Esta implementação exige CNPJ de 14 dígitos, endereço, HTTPS, chave adequada e habilitações explícitas; não libera produção apenas com o nome do projeto.
- Não há conciliação automática de criação ambígua: os estados CREATING/CREATION_UNKNOWN requerem verificação operacional do `external_id`, valor e ambiente no provedor antes de associação e reenvio do webhook. Isso evita duplicar cobrança após timeout.
- As métricas são registros e requisições, não pessoas únicas; sem inferência de cidade. Origens e campanhas dependem de consentimento.
- A retenção depende da rotina agendada. Documentos legais são uma base de implementação, com pendências explícitas; não constituem certificação de conformidade ou identificação empresarial completa.
- O servidor local usado pelos testes foi encerrado ao final. Para visualizar novamente, execute os comandos do README.

## Conteúdo da entrega

Código Next.js, rotas servidor, integração REST v2, checkout/modal, páginas legais, painel, migrações SQL/RLS/Storage, variáveis de exemplo, scripts de simulação e validação, testes, capturas de tela e materiais públicos existentes. O pacote ZIP exclui 
ode_modules`, `.next`, arquivos de segredos e resultados temporários.

## Ajustes solicitados na revisão visual
Removido o tópico sobre atendimento a animais. O botão da apresentação agora diz “Baixar e-book” e navega para a contribuição. Um único botão branco e discreto nessa seção realiza o download; o modal oferece retorno a esse botão. TypeScript e verificação no navegador passaram: destino da âncora, remoção do tópico, unicidade do download, fundo branco e transferência do PDF.
