import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve('next/package.json'));
const { loadEnvConfig } = nextRequire('@next/env');
loadEnvConfig(fileURLToPath(new URL('../', import.meta.url)));

// Consulta somente leitura. Nunca imprime credenciais nem dados das vendas.
const key = process.env.PERFECTPAY_API_KEY?.trim();
if (!key || !key.startsWith('ppk_')) {
  console.error('Pendente: configure PERFECTPAY_API_KEY em .env.local com a chave ppk_ do painel. O token de webhook é outra credencial.');
  process.exitCode = 1;
} else {
  try {
    const response = await fetch('https://app.perfectpay.com.br/api/v1/products?per_page=1', {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      console.error(`A consulta à Perfect Pay retornou HTTP ${response.status}. Verifique a chave e as permissões no painel.`);
      process.exitCode = 1;
    } else if (!response.headers.get('content-type')?.includes('application/json')) {
      console.error('Resposta inesperada: a API não retornou JSON. Conexão não confirmada.');
      process.exitCode = 1;
    } else {
      await response.json();
      console.log('Autenticação e consulta de produtos confirmadas. Isso não confirma checkout, webhook ou recebimento real.');
    }
  } catch {
    console.error('Não foi possível concluir a consulta à Perfect Pay. Verifique a conexão e tente novamente.');
    process.exitCode = 1;
  }
}
