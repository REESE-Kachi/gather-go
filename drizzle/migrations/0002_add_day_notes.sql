CREATE TABLE public.day_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  day date NOT NULL,
  body text NOT NULL,
  shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX day_notes_day_idx ON public.day_notes (day, created_at);
CREATE INDEX day_notes_user_idx ON public.day_notes (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.day_notes TO authenticated;
GRANT ALL ON public.day_notes TO service_role;
ALTER TABLE public.day_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own or shared day notes" ON public.day_notes FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR shared);
CREATE POLICY "Authors add day notes" ON public.day_notes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Authors edit day notes" ON public.day_notes FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Authors delete day notes" ON public.day_notes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));