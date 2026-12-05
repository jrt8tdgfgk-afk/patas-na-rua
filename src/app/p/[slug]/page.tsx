import { Landing } from '@/components/landing';
import { projectBySlug } from '@/lib/database';
import { maxAmount } from '@/lib/config';
import { notFound } from 'next/navigation';
export const dynamic='force-dynamic';
export default async function ProjectPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params,project=await projectBySlug(slug);if(!project)notFound();return <Landing project={project} max={maxAmount()}/>;}
