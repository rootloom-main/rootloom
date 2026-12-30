import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
export { createAdminClient };

export async function createSSRClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing user sessions.
          }
        },
      },
    }
  );
}

export async function getCurrentUser() {
  try {
    const supabase = await createSSRClient();
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error) {
      if (error.name !== 'AuthSessionMissingError') console.warn({ event: 'auth.user_lookup_failed', status: error.status });
      return null;
    }

    return user;
  } catch {
    console.error({ event: 'auth.user_lookup_exception' });
    return null;
  }
}

export async function getUserProfile() {
  const user = await getCurrentUser();

  if (!user) return null;

  const supabase = createAdminClient() as any;
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  return profile;
}

export async function isAdmin() {
  const profile = await getUserProfile();
  return profile?.role === 'admin' || profile?.role === 'superadmin';
}

export async function isSuperAdmin() {
  const profile = await getUserProfile();
  return profile?.role === 'superadmin';
}
