insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('project-assets','project-assets',true,20971520,array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict(id) do nothing;
-- Escrita apenas por URLs assinadas pelo backend após autenticação administrativa.
-- Bucket público porque contém exclusivamente banners e guias destinados à distribuição gratuita.
