export interface LeaderQuoteCard {
  id: string;
  imageUrl: string;
  quote: string;
  attribution: string;
  dateLabel?: string;
}

/**
 * Official photo quote cards for "Quotes by Joel Mugalya".
 * Populate with uploaded image paths and captions as cards are added.
 */
export const LEADER_QUOTES: LeaderQuoteCard[] = [];
