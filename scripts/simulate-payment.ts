import {existsSync} from 'node:fs';
import {gateway} from '../src/lib/gateway';
import {paymentConfig} from '../src/lib/config';
if(existsSync('.env.local'))process.loadEnvFile('.env.local');
async function main(){const config=paymentConfig(),id=process.argv[2];if(!config.test||!config.key.startsWith('abc_dev_'))throw new Error('Somente ambiente de teste.');if(!/^pix_char_[\w-]+$/.test(id||''))throw new Error('Informe o ID pix_char_ da cobrança de teste.');await gateway(config.key).simulate(id);console.log('Simulação solicitada. Aguarde o webhook autenticado: o comando não altera o banco nem força a tela de sucesso.');}
main().catch(()=>{console.error('Simulação não concluída. Verifique configuração de teste, ID e permissões da chave.');process.exitCode=1;});

