import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.ADMIN_EMAIL || 'patasnarua9@gmail.com';
  if (!url || !key) throw new Error('Preencha NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em .env.local. Nenhuma conta foi criada.');
  if (new URL(url).protocol !== 'https:') throw new Error('Use a URL HTTPS do projeto Supabase.');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const preflight = await client.from('administrators').select('user_id').limit(1);
  if (preflight.error) throw new Error('Aplique as migrações SQL e confira a chave service role antes de criar o administrador.');
  // Não redefine senha nem altera uma conta já existente.
  for (let page = 1; ; page++) {
    const result = await client.auth.admin.listUsers({ page, perPage: 100 });
    if (result.error) throw new Error('Não foi possível verificar as contas existentes. Confira a configuração do Supabase.');
    if (result.data.users.some(user => user.email?.toLowerCase() === email.toLowerCase())) {
      throw new Error('Esse e-mail já existe no Supabase. Nenhuma senha foi alterada. Use a senha existente e confira a autorização em administrators.');
    }
    if (result.data.users.length < 100) break;
  }
  const password = 'PnR!' + randomBytes(24).toString('base64url') + '9aA';
  await mkdir('work', { recursive: true });
  // Grava primeiro para não perder a senha caso o provedor aceite a criação e a conexão caia.
  const file = 'work/acesso-administrador.txt';
  if (existsSync(file)) throw new Error('Já existe work/acesso-administrador.txt. Confira a tentativa anterior antes de criar outra conta.');
  await writeFile(file, `STATUS: PREPARADO, CONTA AINDA NÃO CONFIRMADA\nE-mail: ${email}\nSenha: ${password}\n`, { flag: 'wx', mode: 0o600 });
  const created = await client.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error('A criação não foi confirmada. Verifique o Supabase antes de repetir. A senha preparada está no arquivo local, mas não significa que o acesso esteja ativo.');
  const id = created.data.user.id;
  await writeFile(file, `STATUS: CONTA CRIADA; AUTORIZAÇÃO ADMINISTRATIVA PENDENTE\nUUID: ${id}\nE-mail: ${email}\nSenha: ${password}\n`, { mode: 0o600 });
  const membership = await client.from('administrators').insert({ user_id: id });
  if (membership.error) throw new Error('Conta criada, mas autorização administrativa falhou. Use o UUID do arquivo local para concluir a inclusão em administrators; não repita a criação.');
  await writeFile(file, `STATUS: ADMINISTRADOR CRIADO E AUTORIZADO\nE-mail: ${email}\nSenha: ${password}\nAcesso: ${(process.env.APP_URL || 'http://127.0.0.1:3001').replace(/\/$/, '')}/admin\n\nGuarde a senha em um gerenciador e remova este arquivo após a transferência. Não compartilhe nem publique este arquivo.\n`, { mode: 0o600 });
  console.log('Administrador criado e autorizado. E-mail e senha estão em work/acesso-administrador.txt (arquivo local excluído do Git e do pacote de entrega).');
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'Não foi possível concluir a criação.'); process.exitCode = 1; });
