import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'Projeto Patas na Rua | Pequenas atitudes, grandes mudanças',description:'Um guia gratuito para ajudar cães em situação de rua com responsabilidade. Contribuir é opcional.'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="pt-BR"><body><a className="skip" href="#conteudo">Pular para o conteúdo</a>{children}</body></html>;}
