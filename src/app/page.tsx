import { Landing } from '@/components/landing';
import { projectBySlug } from '@/lib/database';
import { maxAmount } from '@/lib/config';
import { notFound } from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Home(){const project=await projectBySlug('patas-na-rua');if(!project)notFound();return <Landing project={project} max={maxAmount()}/>;}
