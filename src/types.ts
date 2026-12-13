export type Shelf = 'want' | 'reading' | 'finished';

export interface Quote {
  id: string;
  text: string;
  page?: string;
  createdAt: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverUrl?: string;
  shelf: Shelf;
  /** 1 to 5 pink stars */
  rating?: number;
  currentPage?: number;
  totalPages?: number;
  /** YYYY-MM-DD */
  finishedAt?: string;
  notes?: string;
  quotes: Quote[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface YearlyGoal {
  year: number;
  target: number;
  updatedAt: number;
}

export interface LibraryState {
  books: Book[];
  goals: Record<number, YearlyGoal>;
  updatedAt: number;
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface BookSearchResult {
  key: string;
  title: string;
  author: string;
  coverUrl?: string;
  totalPages?: number;
  publishedYear?: string;
  source: 'google' | 'openlibrary';
}
