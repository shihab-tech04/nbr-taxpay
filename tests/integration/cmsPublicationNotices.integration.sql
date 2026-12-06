\set ON_ERROR_STOP on

-- Reuse the disposable CMS bridge and logo fixtures from this workflow.
insert into public.taxpay_site_logo (id) values ('primary');
create publication supabase_realtime;
\i supabase/migrations/20261206150000_taxpay_cms_publication_notices.sql

insert into public.taxpay_site_banners (
  id, heading_en, heading_bn, description_en, description_bn,
  mobile_heading_en, mobile_heading_bn, mobile_description_en, mobile_description_bn,
  action_en, action_bn, published, sort_order
) values ('draft', 'Draft', 'খসড়া', 'Draft', 'খসড়া', 'Draft', 'খসড়া', 'Draft', 'খসড়া',
  'See', 'দেখুন', false, 10);
update public.taxpay_site_banners set heading_en = 'Edited draft' where id = 'draft';
update public.taxpay_site_banners set sort_order = sort_order + 5;

begin;
update public.taxpay_site_banners set heading_en = 'Rolled back' where id = 'return';
rollback;

do $$
begin
  if exists (select from public.taxpay_cms_publication_notices where revision <> 0) then
    raise exception 'Draft edits, rolled back changes, and unchanged public order must not emit notices';
  end if;
  if has_table_privilege('anon', 'public.taxpay_cms_publication_notices', 'UPDATE')
     or has_table_privilege('authenticated', 'public.taxpay_cms_publication_notices', 'INSERT')
     or has_table_privilege('service_role', 'public.taxpay_cms_publication_notices', 'UPDATE') then
    raise exception 'Publication notices must be written exclusively by the database trigger';
  end if;
end;
$$;

begin;
update public.taxpay_site_banners set heading_en = heading_en || ' new' where published;
update public.taxpay_site_banners set published = true where id = 'draft';
commit;

set role anon;
do $$
begin
  if (select revision from public.taxpay_cms_publication_notices where resource = 'banner') is distinct from 1
     or (select revision from public.taxpay_cms_publication_notices where resource = 'logo') is distinct from 0 then
    raise exception 'One committed banner publication must advance only its own counter';
  end if;
end;
$$;
reset role;

update public.taxpay_site_logo set image_path = 'logos/00000000-0000-0000-0000-000000000001.png',
  image_width = 1469, image_height = 496 where id = 'primary';
update public.taxpay_site_logo set image_path = null, image_width = null, image_height = null where id = 'primary';
delete from public.taxpay_site_banners where id = 'draft';

do $$
begin
  if (select revision from public.taxpay_cms_publication_notices where resource = 'banner') <> 2
     or (select revision from public.taxpay_cms_publication_notices where resource = 'logo') <> 2 then
    raise exception 'Banner deletion and logo replacement/restoration must advance their own counters';
  end if;
end;
$$;
