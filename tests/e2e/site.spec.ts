import {test,expect} from '@playwright/test';
test('endpoints recusam webhook não autenticado, origem externa e acesso a cron',async({request})=>{
 const hook=await request.post('/api/webhooks/abacatepay',{data:{event:'transparent.completed'}});expect(hook.status()).toBe(401);
 const external=await request.post('/api/contributions',{headers:{Origin:'https://externo.invalid'},data:{amount:2990}});expect(external.status()).toBe(403);
 const cron=await request.get('/api/jobs/maintenance');expect(cron.status()).toBe(401);
});
test('guia gratuito, seleção, valor personalizado, falha segura e layout',async({page,request},info)=>{
 await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();
 await expect(page.getByRole('heading',{name:'Projeto Patas na Rua',exact:true})).toBeAttached();
 const pdf=await request.get('/api/downloads/patas-na-rua');expect(pdf.status()).toBe(200);expect(pdf.headers()['content-type']).toBe('application/pdf');expect((await pdf.body()).subarray(0,5).toString()).toBe('%PDF-');
 await page.getByText('R$ 9,90',{exact:true}).click();await expect(page.locator('.total strong')).toContainText('9,90');
 await page.getByRole('button',{name:'Quero contribuir com outro valor'}).click();await page.getByLabel('Valor em reais').fill('0,50');await expect(page.getByRole('button',{name:'Contribuir com Pix',exact:true})).toBeDisabled();await page.getByLabel('Valor em reais').fill('15,00');await expect(page.locator('.total strong')).toContainText('15,00');
 await page.getByRole('button',{name:'Contribuir com Pix',exact:true}).click();await expect(page.getByRole('dialog').getByRole('alert')).toContainText('temporariamente indisponíveis');await expect(page.locator('.qr')).toHaveCount(0);await page.getByRole('button',{name:'Fechar pagamento'}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`tests/e2e/screenshots/${info.project.name}.png`,fullPage:true});
});
test('Pix apresenta QR e copia e cola; sucesso somente após consulta confirmada (contrato simulado)',async({page})=>{
 const pix={id:'c343e709-5327-4c33-b6cb-ea0f86b71711',amount:2990,status:'PENDING',brCode:'000201-CODIGO-EXCLUSIVO-DO-TESTE',qrCode:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQAAAABJRU5ErkJggg==',expiresAt:new Date(Date.now()+900000).toISOString(),devMode:true,eventId:'purchase-test'};let paid=false;
 await page.route('**/api/contributions',route=>route.fulfill({json:pix}));await page.route('**/api/contributions/*/status',route=>route.fulfill({json:{...pix,status:paid?'PAID':'PENDING'}}));
 await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async(text:string)=>{(window as any).__copied=text;}}});});
 await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();await page.getByRole('button',{name:'Contribuir com Pix',exact:true}).click();await expect(page.locator('.qr')).toBeVisible();await expect(page.getByText('Contribuição recebida com sucesso!')).toHaveCount(0);await page.getByRole('button',{name:'Copiar código Pix'}).click();await expect(page.getByRole('button',{name:'Código copiado!'})).toBeVisible();expect(await page.evaluate(()=>(window as any).__copied)).toBe(pix.brCode);paid=true;await expect(page.getByRole('heading',{name:'Contribuição recebida com sucesso!'})).toBeVisible({timeout:10000});
});
test('cobrança expirada não exibe QR e administrador sem sessão é recusado',async({page,request})=>{
 await page.route('**/api/contributions',route=>route.fulfill({json:{id:'test',amount:2990,status:'EXPIRED',brCode:'expired',qrCode:null,expiresAt:'2020-01-01T00:00:00Z',devMode:true,eventId:'test'}}));await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();await page.getByRole('button',{name:'Contribuir com Pix',exact:true}).click();await expect(page.getByRole('heading',{name:'Cobrança expirada'})).toBeVisible();await expect(page.locator('.qr')).toHaveCount(0);const admin=await request.get('/api/admin/projects');expect([401,503]).toContain(admin.status());await page.goto('/admin');await expect(page.getByLabel('Senha',{exact:true})).toBeVisible();
});

