import type { OpeningStyle } from './types';

export const OPENING_STYLES: { key: OpeningStyle; label: string; blurb: string }[] = [
  { key: 'wax', label: 'Wax seal', blurb: 'A sealed envelope they break open.' },
  { key: 'trifold', label: 'Trifold', blurb: 'Folded in three, unfolds panel by panel.' },
  { key: 'scroll', label: 'Scroll', blurb: 'Unrolls like an old parchment.' },
  { key: 'modern', label: 'Modern', blurb: 'Clean card, slides up.' },
];

/** 30 blendable AI tones — pick 1 to 4. */
export const TONES: string[] = [
  'Warm', 'Grateful', 'Playful', 'Romantic', 'Poetic', 'Formal', 'Funny',
  'Nostalgic', 'Hopeful', 'Encouraging', 'Apologetic', 'Celebratory',
  'Heartfelt', 'Gentle', 'Bold', 'Reassuring', 'Proud', 'Humble',
  'Excited', 'Calm', 'Sincere', 'Witty', 'Tender', 'Inspiring',
  'Reflective', 'Joyful', 'Respectful', 'Intimate', 'Optimistic', 'Farewell',
];

export const MAX_PHOTOS = 5;
export const BUSINESS_FREE_SENDS = 10;

export interface BusinessTemplate {
  key: string;
  label: string;
  blurb: string;
  body: string;
}

export const BUSINESS_TEMPLATES: BusinessTemplate[] = [
  {
    key: 'thank-you', label: 'Thank you', blurb: 'Thank a customer for choosing you.',
    body: 'Dear {{name}},\n\nThank you for choosing {{business}}. Your support means the world to our small team, and we do not take it for granted.\n\nWe hope what you received brings you real value. If there is ever anything we can do better, reply to this letter — we read every one.\n\nWith gratitude,\n{{business}}',
  },
  {
    key: 'welcome', label: 'Welcome aboard', blurb: 'Greet a new customer or client.',
    body: 'Dear {{name}},\n\nWelcome to {{business}} — we are glad you are here.\n\nOver the coming days we will make sure you get the most out of working with us. If you need anything at all, just reply to this letter.\n\nWarmly,\n{{business}}',
  },
  {
    key: 'apology', label: 'Service apology', blurb: 'Own a mistake and make it right.',
    body: 'Dear {{name}},\n\nWe owe you an apology. What you experienced with {{business}} was not the standard we hold ourselves to, and we are sorry.\n\nWe have looked into what went wrong and are putting it right. Please reply to this letter so we can make sure you are fully taken care of.\n\nSincerely,\n{{business}}',
  },
  {
    key: 'promo', label: 'Special offer', blurb: 'Share an offer with a loyal customer.',
    body: 'Dear {{name}},\n\nBecause you have supported {{business}}, we wanted you to hear this first: we have a special offer running for our loyal customers.\n\nReply to this letter and we will send you the details and help you claim it before it closes.\n\nBest,\n{{business}}',
  },
  {
    key: 'feedback', label: 'Ask for feedback', blurb: 'Invite honest feedback.',
    body: 'Dear {{name}},\n\nYou recently experienced {{business}}, and your honest feedback would help us improve more than anything else.\n\nWhat did we do well? What should we change? Reply to this letter — short or long, we read every word.\n\nThank you,\n{{business}}',
  },
  {
    key: 'review', label: 'Review request', blurb: 'Ask for a public review.',
    body: 'Dear {{name}},\n\nThank you for trusting {{business}}. If you were happy with your experience, a short review would mean a great deal to our team and help others find us.\n\nReply to this letter if you would like the review link, or if anything was less than perfect so we can fix it first.\n\nWith thanks,\n{{business}}',
  },
  {
    key: 'holiday', label: 'Season greetings', blurb: 'End-of-year / holiday greeting.',
    body: 'Dear {{name}},\n\nAs the year draws to a close, everyone at {{business}} wants to say thank you for being part of our story this year.\n\nWe wish you and your family a restful season and a strong start to the new year.\n\nWarm wishes,\n{{business}}',
  },
  {
    key: 'referral', label: 'Referral invite', blurb: 'Ask happy customers to refer others.',
    body: 'Dear {{name}},\n\nMost of our new customers at {{business}} arrive because someone like you recommended us — thank you.\n\nIf you know someone who could use what we do, feel free to forward this letter or reply and we will take great care of them.\n\nGratefully,\n{{business}}',
  },
  {
    key: 'winback', label: 'We miss you', blurb: 'Win back a quiet customer.',
    body: 'Dear {{name}},\n\nIt has been a while since we last served you at {{business}}, and we have been thinking of you.\n\nWe have improved a few things since then and would love another chance to earn your business. Reply to this letter and tell us what would bring you back.\n\nBest regards,\n{{business}}',
  },
  {
    key: 'event', label: 'Event invitation', blurb: 'Invite a customer to an event.',
    body: 'Dear {{name}},\n\nYou are warmly invited to an upcoming event hosted by {{business}}. We would love to see you there and thank you in person for your support.\n\nReply to this letter to confirm your place and we will send the full details.\n\nSee you soon,\n{{business}}',
  },
];

export const REPORT_REASONS = [
  'Spam or scam', 'Harassment or abuse', 'Impersonation',
  'Inappropriate content', 'I did not ask for this letter', 'Other',
];

export const DEVELOPER_EMAIL = 'husseinkuti2020@gmail.com';
export const INSTAGRAM_HANDLE = 'endofyearletters';
