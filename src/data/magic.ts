export interface MotivationalPhrase {
  text: string;
  tag: string;
}

export type ProgressTier = 'zero' | 'early' | 'quarter' | 'half' | 'almost' | 'done';

const PHRASES_BY_TIER: Record<ProgressTier, MotivationalPhrase[]> = {
  zero: [
    {
      text: 'Każda wielka przygoda zaczyna się na Peronie 9¾ — wybierz pierwszą książkę i wsiadaj do Ekspresu Hogwart!',
      tag: 'Peron 9¾',
    },
    {
      text: 'List z Hogwartu właśnie wylądował na Twoim biurku. Czas otworzyć pierwszy rozdział, Agatko!',
      tag: 'Początek roku',
    },
    {
      text: 'Różdżka gotowa, różowa zakładka czeka — wypowiedz „Lumos” i rozświetl pierwszą stronę!',
      tag: 'Zaklęcie Lumos',
    },
  ],
  early: [
    {
      text: '„W razie wątpliwości idź do biblioteki” — Hermiona Granger byłaby z Ciebie dumna za ten piękny start!',
      tag: 'Rada Hermiony',
    },
    {
      text: 'Pierwsze zaklęcia już opanowane! Jeszcze kilka stron, a zaczarujesz cały ten rok.',
      tag: 'Pierwsze strony',
    },
    {
      text: 'Ekspres do Hogwartu nabiera rozpędu. Z każdą przeczytaną książką magia rośnie w siłę!',
      tag: 'W drodze',
    },
  ],
  quarter: [
    {
      text: 'Płynne Szczęście (Felix Felicis) sprzyja czytelniczkom — masz już za sobą solidny kawałek rocznego celu!',
      tag: 'Felix Felicis',
    },
    {
      text: 'Świetne tempo! Nawet Madame Pince uśmiechnęłaby się na widok Twojej półki.',
      tag: 'Biblioteka Hogwartu',
    },
    {
      text: 'Kolejne punkty dla Twojego domu! Z każdym rozdziałem jesteś coraz bliżej połowy wyzwania.',
      tag: 'Puchar Domów',
    },
  ],
  half: [
    {
      text: 'Połowa drogi za Tobą! Gdyby czytanie było quidditchem, właśnie zauważyłaś Złoty Znicz.',
      tag: 'Połowa celu',
    },
    {
      text: '„To nie nasze umiejętności pokazują, kim jesteśmy, lecz nasze wybory” — a Ty wybierasz wspaniałe historie!',
      tag: 'Mądrość Dumbledore’a',
    },
    {
      text: 'Masz już połowę zaklęć w małym palcu! Różowy blask Twojej biblioteczki widać aż z Wieży Astronomicznej.',
      tag: 'Półmetek',
    },
  ],
  almost: [
    {
      text: 'Złoty Znicz jest na wyciągnięcie ręki! Jeszcze tylko odrobina magii do pełnego triumfu.',
      tag: 'Finisz',
    },
    {
      text: '„Expecto Patronum!” — Twoja miłość do książek świeci dziś najjaśniejszym różowym światłem.',
      tag: 'Patronus',
    },
    {
      text: 'Ostatnia prosta w Turnieju Trójmagicznym czytania! Cały Hogwart trzyma za Ciebie kciuki.',
      tag: 'Ostatnia prosta',
    },
  ],
  done: [
    {
      text: '„Koniec psot!” — Roczny cel zdobyty! Puchar Domów i tytuł Mistrzyni Czytania wędrują do Agaty!',
      tag: 'Koniec psot!',
    },
    {
      text: 'Udało się! Gdyby istniała Nagroda Specjalna za Zasługi dla Biblioteki, byłaby cała różowa i Twoja.',
      tag: 'Cel osiągnięty!',
    },
    {
      text: 'Więcej niż magia! Cel osiągnięty, ale w Pokoju Życzeń zawsze znajdzie się miejsce na kolejną piękną historię.',
      tag: 'Pokój Życzeń',
    },
  ],
};

export function getProgressTier(readCount: number, target: number): ProgressTier {
  if (readCount <= 0) return 'zero';
  if (target <= 0) return 'done';
  const ratio = readCount / target;
  if (ratio >= 1) return 'done';
  if (ratio >= 0.75) return 'almost';
  if (ratio >= 0.5) return 'half';
  if (ratio >= 0.25) return 'quarter';
  return 'early';
}

export function getMotivationalPhrases(readCount: number, target: number): MotivationalPhrase[] {
  return PHRASES_BY_TIER[getProgressTier(readCount, target)];
}

export interface HogwartsRank {
  title: string;
  minBooks: number;
  emoji: string;
  description: string;
}

export const HOGWARTS_RANKS: HogwartsRank[] = [
  {
    title: 'List z Hogwartu w drodze',
    minBooks: 0,
    emoji: '✉️',
    description: 'Sowa już leci z zaproszeniem do świata pierwszych stron.',
  },
  {
    title: 'Pierwszoroczna w Hogwarcie',
    minBooks: 1,
    emoji: '🪄',
    description: 'Pierwsze książki przeczytane — magia już działa!',
  },
  {
    title: 'Stała bywalczyni Biblioteki',
    minBooks: 4,
    emoji: '📚',
    description: 'Znasz już najprzytulniejsze kąciki między regałami.',
  },
  {
    title: 'Prefekt Czytelnictwa',
    minBooks: 8,
    emoji: '🎀',
    description: 'Twój różowy dziennik lektur inspiruje cały zamek.',
  },
  {
    title: 'Mistrzyni Zaklęć Literackich',
    minBooks: 15,
    emoji: '✨',
    description: 'Każda historia zamienia się w Twoje własne czary.',
  },
  {
    title: 'Aurorka Słowa Pisanego',
    minBooks: 25,
    emoji: '🦉',
    description: 'Niesamowita kolekcja przeczytanych historii i cytatów.',
  },
  {
    title: 'Dyrektorka Biblioteki Hogwartu',
    minBooks: 40,
    emoji: '👑',
    description: 'Najwyższy tytuł! Królowa różowej biblioteczki.',
  },
];

export function getHogwartsRank(totalFinishedBooks: number): {
  current: HogwartsRank;
  next: HogwartsRank | null;
  booksToNext: number;
} {
  let current = HOGWARTS_RANKS[0];
  let next: HogwartsRank | null = HOGWARTS_RANKS[1] ?? null;

  for (let i = 0; i < HOGWARTS_RANKS.length; i++) {
    if (totalFinishedBooks >= HOGWARTS_RANKS[i].minBooks) {
      current = HOGWARTS_RANKS[i];
      next = HOGWARTS_RANKS[i + 1] ?? null;
    }
  }

  return {
    current,
    next,
    booksToNext: next ? Math.max(0, next.minBooks - totalFinishedBooks) : 0,
  };
}
