ALTER TABLE public.events ADD COLUMN shared boolean NOT NULL DEFAULT false;
ALTER TABLE public.files ADD COLUMN shared boolean NOT NULL DEFAULT false;
ALTER TABLE public.contacts ADD COLUMN shared boolean NOT NULL DEFAULT false;
ALTER TABLE public.contact_groups ADD COLUMN shared boolean NOT NULL DEFAULT false;
CREATE INDEX files_storage_path_idx ON public.files (storage_path);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in people can read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "People create their own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (select auth.uid()));
CREATE POLICY "People update their own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

DROP POLICY "Owners manage their events" ON public.events;
CREATE POLICY "Read own or shared events" ON public.events FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR shared);
CREATE POLICY "Owners add events" ON public.events FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit events" ON public.events FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete events" ON public.events FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY "Owners manage their files" ON public.files;
CREATE POLICY "Read own or shared files" ON public.files FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR shared);
CREATE POLICY "Owners add files" ON public.files FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit files" ON public.files FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete files" ON public.files FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY "Owners manage their groups" ON public.contact_groups;
CREATE POLICY "Read own or shared groups" ON public.contact_groups FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR shared);
CREATE POLICY "Owners add groups" ON public.contact_groups FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit groups" ON public.contact_groups FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete groups" ON public.contact_groups FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY "Owners manage their group members" ON public.contact_group_members;
CREATE POLICY "Read own or shared group members" ON public.contact_group_members FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR group_id IN (SELECT id FROM public.contact_groups WHERE shared));
CREATE POLICY "Owners add group members" ON public.contact_group_members FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete group members" ON public.contact_group_members FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY "Owners manage their contacts" ON public.contacts;
CREATE POLICY "Read own or shared contacts" ON public.contacts FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR shared OR id IN (
    SELECT m.contact_id FROM public.contact_group_members m
    JOIN public.contact_groups g ON g.id = m.group_id WHERE g.shared));
CREATE POLICY "Owners add contacts" ON public.contacts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit contacts" ON public.contacts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete contacts" ON public.contacts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE POLICY "user-files read own or shared" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'user-files' AND ((storage.foldername(name))[1] = (select auth.uid())::text
    OR name IN (SELECT storage_path FROM public.files WHERE shared)));
CREATE POLICY "user-files upload own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'user-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "user-files update own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'user-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "user-files delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'user-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);