export type Priority = "urgent" | "medium" | "normal";
export type Vocabulary = {
  id: string;
  word: string;
  pronunciation: string;
  pos: string;
  translation: string;
  context: string;
  priority: Priority;
  date: string;
  favorite: boolean;
  /** Page the word was captured from, when it came from the content script. */
  sourceUrl?: string;
};

/** Captured words start with an empty translation until the user fills it in. */
export function needsTranslation(word: Vocabulary): boolean {
  return word.translation.trim().length === 0;
}
export const priorities: { value: Priority; label: string; english: string }[] = [
  { value: "urgent", label: "حیاتی", english: "Urgent" },
  { value: "medium", label: "متوسط", english: "Medium" },
  { value: "normal", label: "عادی", english: "Normal" },
];
export const sampleWords: Vocabulary[] = [
  {
    id: "1",
    word: "Serendipity",
    pronunciation: "/ˌser.ənˈdɪp.ə.ti/",
    pos: "noun",
    translation: "اتفاق خوشایند، خوش‌شانسی",
    context: "Finding that little bookshop was a moment of pure serendipity.",
    priority: "medium",
    date: "2026-12-06",
    favorite: true,
  },
  {
    id: "2",
    word: "Resilience",
    pronunciation: "/rɪˈzɪl.i.əns/",
    pos: "noun",
    translation: "تاب‌آوری، انعطاف‌پذیری",
    context: "Her resilience helped her overcome even the toughest challenges.",
    priority: "urgent",
    date: "2026-12-06",
    favorite: false,
  },
  {
    id: "3",
    word: "Ephemeral",
    pronunciation: "/ɪˈfem.ər.əl/",
    pos: "adj.",
    translation: "زودگذر، ناپایدار",
    context: "The beauty of cherry blossoms is wonderfully ephemeral.",
    priority: "normal",
    date: "2026-12-06",
    favorite: false,
  },
  {
    id: "4",
    word: "Eloquent",
    pronunciation: "/ˈel.ə.kwənt/",
    pos: "adj.",
    translation: "شیوا، فصیح",
    context: "She gave an eloquent speech about the importance of education.",
    priority: "medium",
    date: "2026-12-05",
    favorite: true,
  },
  {
    id: "5",
    word: "Pragmatic",
    pronunciation: "/præɡˈmæt.ɪk/",
    pos: "adj.",
    translation: "عمل‌گرا، واقع‌بین",
    context: "We need a pragmatic approach to solving this problem.",
    priority: "urgent",
    date: "2026-12-05",
    favorite: false,
  },
  {
    id: "6",
    word: "Wanderlust",
    pronunciation: "/ˈwɒn.də.lʌst/",
    pos: "noun",
    translation: "اشتیاق به سفر، سفرخواهی",
    context: "The photographs awakened a sense of wanderlust in him.",
    priority: "normal",
    date: "2026-12-04",
    favorite: false,
  },
];
export const selectedWord: Vocabulary = {
  id: "ubiquitous",
  word: "Ubiquitous",
  pronunciation: "/juːˈbɪk.wɪ.təs/",
  pos: "adj.",
  translation: "همه‌جا حاضر، فراگیر",
  context: "Technology has become ubiquitous in our everyday lives.",
  priority: "medium",
  date: "2026-12-06",
  favorite: false,
};
export function filterWords(
  words: Vocabulary[],
  query: string,
  tags: Priority[],
  favorites = false,
  sort = "newest",
) {
  const q = query.trim().toLowerCase();
  return words
    .filter(
      (w) =>
        (!q || `${w.word} ${w.translation} ${w.context}`.toLowerCase().includes(q)) &&
        (!tags.length || tags.includes(w.priority)) &&
        (!favorites || w.favorite),
    )
    .sort((a, b) =>
      sort === "alphabetical"
        ? a.word.localeCompare(b.word)
        : sort === "oldest"
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date),
    );
}
export function exportVocabulary(words: Vocabulary[], format: "tsv" | "csv" | "json") {
  if (format === "json") return JSON.stringify(words, null, 2);
  if (format === "tsv")
    return (
      "#separator:Tab\n#html:true\n" +
      words
        .map((w) =>
          [`${w.word}<br>${w.context}`, `${w.translation}<br>(${w.pos})`]
            .map((field) => field.replace(/[\t\n\r]/g, " "))
            .join("\t"),
        )
        .join("\n")
    );
  const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
  return (
    "\uFEFF" +
    [
      ["Word", "Translation", "Context Sentence", "Part of Speech", "Priority", "Date Added"],
      ...words.map((w) => [
        w.word,
        w.translation,
        w.context,
        w.pos,
        priorities.find((p) => p.value === w.priority)?.label ?? w.priority,
        w.date,
      ]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n")
  );
}
