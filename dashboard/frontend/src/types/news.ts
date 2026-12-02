export type NewsTopic =
  | 'peru'
  | 'markets'
  | 'industrial-metals'
  | 'precious-metals'
  | 'energy'
  | 'agriculture-fishing';

export interface NewsArticle {
  title: string;
  url: string;
  domain: string;
  published_at?: string | null;
  language?: string | null;
  source_country?: string | null;
}

export interface NewsResponse {
  topic: NewsTopic;
  articles: NewsArticle[];
  fetched_at: string;
  stale: boolean;
}
