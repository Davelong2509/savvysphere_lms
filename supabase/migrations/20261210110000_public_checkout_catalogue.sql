begin;

-- Only the published public catalogue and a quote for an explicitly supplied
-- discount code are exposed. Guest orders and fulfilment remain service only.
alter function public.lms_guest_catalogue() security definer;
grant execute on function public.lms_guest_catalogue(), public.lms_guest_quote(uuid,uuid,text,uuid)
  to anon, authenticated;

commit;
