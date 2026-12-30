export type OpeningStyle = 'wax' | 'trifold' | 'scroll' | 'modern';
export type LetterStatus = 'draft' | 'published' | 'revoked' | 'archived';

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  username: string | null;
  bio: string | null;
  visibility: 'public' | 'private';
  allow_direct_letters: boolean;
  allow_anonymous_direct: boolean;
  direct_from: string;
  created_at?: string;
  last_active_at?: string | null;
}

export interface Letter {
  id: string;
  owner_id: string;
  recipient_name: string;
  message: string;
  opening_style: OpeningStyle;
  status: LetterStatus;
  is_business: boolean;
  template_key: string | null;
  opened_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LetterLink {
  id: string;
  letter_id: string;
  token_hash: string;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface LetterPhoto {
  id: string;
  letter_id: string;
  storage_path: string | null;
  caption: string | null;
  note: string | null;
  sort_order: number;
  erased_at: string | null;
  created_at?: string;
  /** Signed/public URL when the server (open_letter RPC) provides one. */
  url?: string | null;
  signed_url?: string | null;
}

export interface DirectDelivery {
  id: string;
  letter_id: string;
  recipient_id: string;
  anonymous: boolean;
  state: 'pending' | 'accepted' | 'blocked' | 'opened';
  sent_at: string;
  opened_at: string | null;
  letters?: Letter | null;
}

export interface Reply {
  id: string;
  letter_id: string;
  sender_name: string | null;
  message: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  kind: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}
