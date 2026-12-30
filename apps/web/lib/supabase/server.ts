import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function createClient(): Promise<any> {
  const c = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder-publishable-key',
    {
      cookies: {
        getAll: () => c.getAll(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setAll: (xs: any[]) => {
          try {
            xs.forEach(({ name, value, options }) => c.set(name, value, options));
          } catch {
            /* called from a Server Component render; middleware refreshes instead */
          }
        },
      },
    },
  );
}
