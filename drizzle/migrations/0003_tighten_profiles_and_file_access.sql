DROP POLICY "Signed-in people can read profiles" ON public.profiles;
CREATE POLICY "Read own profile or profiles of people who share" ON public.profiles FOR SELECT TO authenticated
  USING (
    id = (select auth.uid())
    OR id IN (SELECT user_id FROM public.events WHERE shared)
    OR id IN (SELECT user_id FROM public.files WHERE shared)
    OR id IN (SELECT user_id FROM public.contacts WHERE shared)
    OR id IN (SELECT user_id FROM public.contact_groups WHERE shared)
    OR id IN (SELECT user_id FROM public.day_notes WHERE shared)
  );

DROP POLICY "user-files read own or shared" ON storage.objects;
CREATE POLICY "user-files read own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'user-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);