import {test,expect} from '@playwright/test';

test('três ofertas, mensal pendente pré-selecionado e transparência sem números inventados',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();
 const offers=page.locator('.support-option');await expect(offers).toHaveCount(3);await expect(offers.nth(1).getByRole('radio')).toBeChecked();await expect(page.getByRole('button',{name:'Apoio mensal em preparação'})).toBeDisabled();
 await expect(offers.nth(0)).toContainText('19,90');await expect(offers.nth(1)).toContainText('29,90/mês');await expect(offers.nth(2)).toContainText('49,90');await expect(offers.nth(2)).toContainText('único');
 await expect(page.locator('#contribuir')).not.toContainText('69,90');await expect(page.locator('#contribuir')).not.toContainText('99,90');await expect(page.locator('#destinacao')).toContainText('intenção de destinação futura');
 await page.getByRole('link',{name:'Ver prestação de contas mensal'}).click();await expect(page.getByRole('heading',{name:'Transparência',exact:true})).toBeVisible();await expect(page.getByText('Nenhum demonstrativo mensal publicado.',{exact:false})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('download sem cadastro continua gratuito e obrigado não confirma pagamento',async({page,request})=>{
 await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();await page.getByRole('button',{name:'Baixar e-book',exact:true}).click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByRole('checkbox').nth(0)).not.toBeChecked();
 const download=page.waitForEvent('download');await dialog.getByRole('button',{name:'Baixar sem cadastro'}).click();await expect(page).toHaveURL(/\/obrigado/);await download;
 await expect(page.getByText('Esta página não confirma pagamento nem inicia uma assinatura.',{exact:false})).toBeVisible();
 const pdf=await request.get('/api/downloads/patas-na-rua');expect(pdf.status()).toBe(200);expect((await pdf.body()).subarray(0,5).toString()).toBe('%PDF-');
});

test('contato só é enviado com consentimento explícito e novidades são opcionais',async({page})=>{
 let lead:any;await page.route('**/api/support/leads',async route=>{lead=route.request().postDataJSON();await route.fulfill({json:{ok:true}});});
 await page.goto('/');await page.getByRole('button',{name:'Recusar opcionais'}).click();await page.getByRole('button',{name:'Baixar e-book',exact:true}).click();const dialog=page.getByRole('dialog');
 await dialog.getByLabel('Nome',{exact:true}).fill('Pessoa de teste');await dialog.getByLabel('E-mail',{exact:true}).fill('pessoa@example.org');
 await expect(dialog.getByRole('checkbox').nth(0)).not.toBeChecked();await expect(dialog.getByRole('checkbox').nth(1)).not.toBeChecked();
 await dialog.getByRole('button',{name:'Receber o PDF'}).click();expect(lead).toBeUndefined();await dialog.getByRole('checkbox').nth(0).check();await dialog.getByRole('button',{name:'Receber o PDF'}).click();await expect(page).toHaveURL(/\/obrigado/);expect(lead.consent).toBe(true);expect(lead.updatesConsent).toBe(false);expect(lead.contact).toBe('pessoa@example.org');expect(page.url()).not.toContain('example');
});

test('Pixel só carrega após consentimento; PageView compartilha event_id com o servidor',async({page})=>{
 let scripts=0;const serverEvents:any[]=[];await page.route('**/connect.facebook.net/**',async route=>{scripts++;await route.fulfill({contentType:'application/javascript',body:'window.__pixelCalls=window.fbq.queue.slice();window.fbq.callMethod=function(){window.__pixelCalls.push(Array.from(arguments))};'});});
 await page.route('**/api/support/consent',r=>r.fulfill({json:{ok:true}}));await page.route('**/api/support/events',r=>{serverEvents.push(r.request().postDataJSON());return r.fulfill({json:{recorded:true}});});
 await page.goto('/');await expect(page.getByRole('button',{name:'Aceitar publicidade'})).toBeVisible();expect(scripts).toBe(0);expect(serverEvents).toHaveLength(0);await page.getByRole('button',{name:'Aceitar publicidade'}).click();
 await expect.poll(()=>scripts).toBe(1);await expect.poll(()=>serverEvents.length).toBe(1);await expect.poll(()=>page.evaluate(()=>((window as any).__pixelCalls||[]).some((c:any[])=>c[1]==='PageView'))).toBe(true);
 const calls=await page.evaluate(()=>(window as any).__pixelCalls);expect(calls.find((c:any[])=>c[1]==='PageView')[3].eventID).toBe(serverEvents[0].eventId);
 await page.getByRole('button',{name:'Preferências de privacidade',exact:true}).click();await page.getByRole('button',{name:'Recusar opcionais'}).click();expect(await page.evaluate(()=>localStorage.getItem('patas-marketing-choice'))).toBe('no');
});

test('endpoints recusam confirmação forjada, origem externa e admin anônimo',async({request})=>{
 const webhook=await request.post('/api/webhooks/perfectpay',{data:{token:'public',sale_status_enum:2}});expect(webhook.status()).toBe(503);
 const spoof=await request.post('/api/support/events',{headers:{Origin:'http://127.0.0.1:3000'},data:{event:'Purchase'}});expect(spoof.status()).toBe(400);
 const external=await request.post('/api/support/leads',{headers:{Origin:'https://externo.invalid'},data:{}});expect(external.status()).toBe(403);
 const admin=await request.post('/api/admin/support/receipts',{headers:{Origin:'http://127.0.0.1:3000'},data:{}});expect([401,503]).toContain(admin.status());
});
