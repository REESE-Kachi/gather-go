import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const BUCKET = "user-files";

/**
 * Short-lived link to a file someone else shared. Storage itself only lets owners read their
 * files, so this checks the caller can see the file's row (own or shared, via RLS) and that the
 * stored path really belongs to the row's owner before signing with the admin client.
 * Returns a path; the browser prefixes it with its own backend URL.
 */
export const getSharedFileLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ fileId: z.string().uuid(), download: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<{ path: string | null }> => {
    const { data: file, error } = await context.supabase
      .from("files")
      .select("name, storage_path, user_id")
      .eq("id", data.fileId)
      .maybeSingle();
    if (error || !file) return { path: null };
    if (!file.storage_path.startsWith(`${file.user_id}/`)) return { path: null };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(file.storage_path, 300, data.download ? { download: file.name } : {});
    if (signError || !signed) {
      console.error("Signing a shared file failed", signError?.message);
      return { path: null };
    }
    const url = new URL(signed.signedUrl);
    return { path: url.pathname + url.search };
  });
