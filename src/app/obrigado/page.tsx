import { Header,Footer } from '@/components/site';
import { ThankYouDownload } from '@/components/guide-download';
import { Checkout } from '@/components/perfectpay-checkout';
import { projectBySlug } from '@/lib/database';
import { supportOffers } from '@/lib/support-offers';
import { notFound } from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Thanks({searchParams}:{searchParams:Promise<{projeto?:string}>}){const q=await searchParams;const slug=q.projeto||'patas-na-rua';if(!/^[a-z0-9-]{1,60}$/.test(slug))notFound();const project=await projectBySlug(slug);if(!project)notFound();return <><Header/><main id="conteudo" className="wrap section"><span className="eyebrow">Conhecimento para compartilhar</span><h1>Obrigado por conhecer o Patas na Rua</h1><ThankYouDownload slug={project.slug}/><section className="section contribution-grid"><div><h2>Que tal apoiar todos os meses?</h2><p>O apoio recorrente pode ajudar a planejar a continuidade do projeto. A opção de R$ 29,90/mês será liberada somente quando houver uma assinatura oficial disponível.</p><p>Seu guia continua gratuito. Esta página não confirma pagamento nem inicia uma assinatura.</p><a href="/transparencia">Veja a intenção de destinação e a prestação de contas</a></div><Checkout project={project} offers={supportOffers()}/></section></main><Footer/></>;}
