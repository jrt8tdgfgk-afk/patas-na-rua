'use client';

import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { money, type Project } from '@/lib/domain';
import { perfectPayLink, perfectPayPlans } from '@/lib/perfectpay-plans';

export function Checkout({ project, max, enabled }: { project: Project; max: number; enabled: boolean }) {
  const plans = perfectPayPlans.filter(plan => plan.amount <= max);
  const [selected, setSelected] = useState<number>(plans.find(plan => plan.amount === 2990)?.amount ?? plans[0]?.amount ?? 0);
  const link = plans.some(plan => plan.amount === selected) ? perfectPayLink(selected, enabled) : null;
  return <div className="checkout card">
    <div className="checkout-label"><LockKeyhole size={18}/><span>Contribuição voluntária via Pix</span></div>
    <h3>Escolha como apoiar</h3>
    <fieldset className="amounts">
      <legend className="sr-only">Valor da contribuição</legend>
      {plans.map(plan => <label className={selected === plan.amount ? 'chosen' : ''} key={plan.amount}>
        <input type="radio" name="amount" checked={selected === plan.amount} onChange={() => setSelected(plan.amount)}/>{money(plan.amount)}
      </label>)}
    </fieldset>
    <div className="total"><span>Sua contribuição</span><strong>{selected ? money(selected) : '—'}</strong></div>
    {link ? <a className="button wide" href={link} rel="noreferrer">Continuar para o Pix</a>
      : <button className="button wide" disabled>Contribuições em breve</button>}
    <p className="fineprint">{enabled ? 'Você será encaminhado à Perfect Pay para gerar o Pix e acompanhar o pagamento. Confira o valor antes de confirmar.' : 'Estamos finalizando a liberação dos pagamentos. O e-book já pode ser baixado abaixo.'}</p>
    <a id="baixar-ebook" className="button download-button wide" href={'/api/downloads/' + project.slug}>Baixar e-book</a>
    <p className="fineprint">O guia é gratuito. A contribuição é opcional e não é necessária para baixar o PDF.</p>
  </div>;
}
