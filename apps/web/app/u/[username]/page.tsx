'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AtSign, PenLine } from 'lucide-react';
import { Card, LinkButton, Notice, PageShell, Spinner } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';
import { findProfileByUsername } from '@/lib/letters';
import { friendlyError, isSetupError } from '@/lib/helpers';
import type { Profile } from '@/lib/types';

export default function PublicProfilePage() {
  const params = useParams();
  const username = String(params?.username && params.username !== '_' ? params.username : (typeof window !== 'undefined' ? window.location.pathname.split('/').filter(Boolean).pop() || '' : ''));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const found = await findProfileByUsername(createClient(), username);
        setProfile(found);
      } catch (e) {
        if (isSetupError(e)) setSetup(true);
        else setError(friendlyError(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [username]);

  if (loading) return <Spinner label="Finding this profile…" />;

  return (
    <PageShell size="narrow">
      {setup ? (
        <Notice kind="warn">
          Profiles cannot load yet — the new Letters database migration is still pending.
        </Notice>
      ) : error ? (
        <Notice kind="error">{error}</Notice>
      ) : !profile ? (
        <Card className="py-10 text-center">
          <AtSign className="mx-auto text-stone-400" size={32} />
          <h1 className="mt-3 font-serif text-2xl font-bold text-burgundy-dark">
            @{username} is not here
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-stone-600">
            This username does not exist, or the profile is private. Check the spelling, or
            claim it yourself before someone else does.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <LinkButton href="/signup?next=/profile">Claim a username</LinkButton>
            <LinkButton href="/write" variant="secondary">Write a letter by link</LinkButton>
          </div>
        </Card>
      ) : (
        <Card className="py-10 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-burgundy font-serif text-3xl font-bold text-cream ring-4 ring-gold/50">
            {(profile.display_name || profile.username || 'L').charAt(0).toUpperCase()}
          </div>
          <h1 className="mt-4 font-serif text-3xl font-bold text-burgundy-dark">
            {profile.display_name || 'Letters user'}
          </h1>
          <p className="mt-1 font-medium text-stone-500">@{profile.username}</p>
          {profile.bio ? (
            <p className="mx-auto mt-3 max-w-md text-stone-600">{profile.bio}</p>
          ) : null}
          {profile.allow_direct_letters === false ? (
            <p className="mx-auto mt-5 max-w-sm text-sm text-stone-500">
              {profile.display_name || 'This user'} is not accepting direct letters right now.
              You can still write them a letter and share the link yourself.
            </p>
          ) : (
            <p className="mx-auto mt-5 max-w-sm text-sm text-stone-500">
              Send a sealed letter straight to their inbox
              {profile.allow_anonymous_direct === false
                ? ' — signed with your name (they do not accept anonymous letters).'
                : ', named or anonymous.'}
            </p>
          )}
          <div className="mt-6">
            <LinkButton href={`/write?to=${encodeURIComponent(profile.username || username)}`} className="px-7 py-3">
              <PenLine size={17} /> Send @{profile.username} a letter
            </LinkButton>
          </div>
        </Card>
      )}
    </PageShell>
  );
}
