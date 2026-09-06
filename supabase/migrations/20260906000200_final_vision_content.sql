begin;

-- Publish the approved community vision when the row still contains the
-- original seed value; custom content edited by an administrator is preserved.
update public.community_profile
set vision = 'Menjadikan Blok D Nirwana Residence sebagai lingkungan yang rukun, peduli, transparan, dan maju melalui kolaborasi serta gotong royong seluruh warga.'
where singleton = true
  and vision = 'Mewujudkan lingkungan Blok D yang aman, harmonis, transparan, aktif, dan terhubung melalui pemanfaatan teknologi.';

notify pgrst, 'reload schema';
commit;
