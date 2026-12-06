-- This migration is for Taxpayer 2. The public stream contains two counters and
-- their fingerprints. It never contains draft rows, actor IDs, or artwork.
create table public.taxpay_cms_publication_notices (
  resource text primary key check (resource in ('banner', 'logo')),
  revision bigint not null default 0 check (revision >= 0),
  fingerprint text not null
);

alter table public.taxpay_cms_publication_notices enable row level security;
revoke all on public.taxpay_cms_publication_notices from public, anon, authenticated, service_role;
grant select on public.taxpay_cms_publication_notices to anon, authenticated;
create policy "Visitors can read CMS publication revisions"
  on public.taxpay_cms_publication_notices for select to anon, authenticated using (true);

create function public.taxpay_cms_public_fingerprint(p_resource text)
returns text language sql volatile security invoker set search_path = '' as $$
  select case p_resource
    when 'banner' then (
      select md5(coalesce(jsonb_agg(
        to_jsonb(b) - array['sort_order', 'version', 'updated_at', 'updated_by']
        order by b.sort_order, b.id
      )::text, '[]'))
      from public.taxpay_site_banners b where b.published
    )
    when 'logo' then (
      select md5(coalesce(jsonb_build_array(l.image_path, l.image_width, l.image_height)::text, '[]'))
      from public.taxpay_site_logo l where l.id = 'primary'
    )
  end;
$$;

insert into public.taxpay_cms_publication_notices (resource, fingerprint)
select resource, coalesce(public.taxpay_cms_public_fingerprint(resource), md5('[]'))
from (values ('banner'), ('logo')) as resources(resource);

create function public.taxpay_write_cms_publication_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  kind text := tg_argv[0];
  previous_fingerprint text;
  next_fingerprint text;
begin
  -- Serialize revisions for this resource before reading the public snapshot.
  select n.fingerprint into strict previous_fingerprint
  from public.taxpay_cms_publication_notices n where n.resource = kind for update;
  next_fingerprint := coalesce(public.taxpay_cms_public_fingerprint(kind), md5('[]'));
  if next_fingerprint <> previous_fingerprint then
    update public.taxpay_cms_publication_notices
    set revision = revision + 1, fingerprint = next_fingerprint
    where resource = kind;
  end if;
  return null;
end;
$$;

revoke all on function public.taxpay_cms_public_fingerprint(text) from public, anon, authenticated, service_role;
revoke all on function public.taxpay_write_cms_publication_notice() from public, anon, authenticated, service_role;

-- Check the final snapshot, after the publisher finishes any temporary reordering.
-- A multi-row publication produces one notice. Draft-only edits and no-ops produce none.
create constraint trigger taxpay_banner_publication_notice
after insert or update or delete on public.taxpay_site_banners
deferrable initially deferred for each row
execute function public.taxpay_write_cms_publication_notice('banner');

create constraint trigger taxpay_logo_publication_notice
after insert or update or delete on public.taxpay_site_logo
deferrable initially deferred for each row
execute function public.taxpay_write_cms_publication_notice('logo');

alter publication supabase_realtime add table public.taxpay_cms_publication_notices;
