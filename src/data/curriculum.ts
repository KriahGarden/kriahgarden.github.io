export interface CurriculumItem {
  id: string;
  text: string;
  label: string;
  emoji?: string;
}

export interface CurriculumStage {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  items: CurriculumItem[];
}

const letters: CurriculumItem[] = [
  ["alef", "א", "Aleph"], ["beis", "ב", "Beis"], ["gimel", "ג", "Gimel"],
  ["daled", "ד", "Daled"], ["hei", "ה", "Hei"], ["vav", "ו", "Vav"],
  ["zayin", "ז", "Zayin"], ["ches", "ח", "Ches"], ["tes", "ט", "Tes"],
  ["yud", "י", "Yud"], ["kaf", "כ", "Kaf"], ["lamed", "ל", "Lamed"],
  ["mem", "מ", "Mem"], ["nun", "נ", "Nun"], ["samech", "ס", "Samech"],
  ["ayin", "ע", "Ayin"], ["pei", "פ", "Pei"], ["tzadik", "צ", "Tzadik"],
  ["kuf", "ק", "Kuf"], ["reish", "ר", "Reish"], ["shin", "ש", "Shin"],
  ["tav", "ת", "Tav"],
].map(([id, text, label]) => ({ id, text, label }));

const nekudos: CurriculumItem[] = [
  ["kamatz", "אָ", "Kamatz"], ["patach", "אַ", "Patach"], ["tzere", "אֵ", "Tzere"],
  ["segol", "אֶ", "Segol"], ["chirik", "אִ", "Chirik"], ["cholam", "אֹ", "Cholam"],
  ["kubutz", "אֻ", "Kubutz"], ["shuruk", "אוּ", "Shuruk"], ["shva", "אְ", "Shva"],
  ["dagesh", "בּ", "Dagesh"],
].map(([id, text, label]) => ({ id, text, label }));

const consonants = [
  ["b", "ב"], ["m", "מ"], ["l", "ל"], ["sh", "ש"], ["r", "ר"],
  ["n", "נ"], ["d", "ד"], ["k", "כ"], ["t", "ת"], ["s", "ס"],
];
const vowels = [
  ["a", "ַ"], ["ah", "ָ"], ["e", "ֶ"], ["ee", "ִ"], ["o", "ֹ"], ["u", "ֻ"],
];
const syllables: CurriculumItem[] = consonants.flatMap(([consonant, letter], index) =>
  vowels.slice(0, index % 2 === 0 ? 3 : 2).map(([vowel, mark]) => ({
    id: `syllable-${consonant}-${vowel}`,
    text: `${letter}${mark}`,
    label: `${consonant.toUpperCase()} + ${vowel.toUpperCase()}`,
  })),
);

const words: CurriculumItem[] = [
  ["abba", "אַבָּא", "Abba", "👨"], ["ima", "אִמָּא", "Ima", "👩"],
  ["bayit", "בַּיִת", "Bayit", "🏠"], ["sefer", "סֵפֶר", "Sefer", "📕"],
  ["sus", "סוּס", "Sus", "🐴"], ["kelev", "כֶּלֶב", "Kelev", "🐶"],
  ["dag", "דָּג", "Dag", "🐟"], ["etz", "עֵץ", "Etz", "🌳"],
  ["yad", "יָד", "Yad", "✋"], ["regel", "רֶגֶל", "Regel", "🦶"],
  ["ner", "נֵר", "Ner", "🕯️"], ["tapuch", "תַּפּוּחַ", "Tapuach", "🍎"],
  ["mayim", "מַיִם", "Mayim", "💧"], ["lechem", "לֶחֶם", "Lechem", "🍞"],
  ["yayin", "יַיִן", "Yayin", "🍇"], ["simcha", "שִׂמְחָה", "Simcha", "🎉"],
  ["shalom", "שָׁלוֹם", "Shalom", "🕊️"], ["kippah", "כִּפָּה", "Kippah", "🧢"],
  ["matanah", "מַתָּנָה", "Matanah", "🎁"], ["yom", "יוֹם", "Yom", "☀️"],
  ["laylah", "לַיְלָה", "Laylah", "🌙"], ["kol", "קוֹל", "Kol", "🔊"],
  ["lev", "לֵב", "Lev", "❤️"], ["tov", "טוֹב", "Tov", "👍"],
  ["sifriya", "סִפְרִיָּה", "Sifriya", "📚"], ["chaver", "חָבֵר", "Chaver", "🧑‍🤝‍🧑"],
  ["kelev-katan", "כֶּלֶב קָטָן", "Kelev katan", "🐕"], ["tapuach-adom", "תַּפּוּחַ אָדֹם", "Tapuach adom", "🍎"],
  ["bayit-gadol", "בַּיִת גָּדוֹל", "Bayit gadol", "🏡"], ["sefer-katan", "סֵפֶר קָטָן", "Sefer katan", "📗"],
].map(([id, text, label, emoji]) => ({ id: `word-${id}`, text, label, emoji }));

const phrases: CurriculumItem[] = [
  ["ani-roeh", "אֲנִי רוֹאֶה", "Ani roeh"], ["ani-roah", "אֲנִי רוֹאָה", "Ani roah"],
  ["zeh-sefer", "זֶה סֵפֶר", "Zeh sefer"], ["zeh-bayit", "זֶה בַּיִת", "Zeh bayit"],
  ["ima-baah", "אִמָּא בָּאָה", "Ima baah"], ["abba-kore", "אַבָּא קוֹרֵא", "Abba kore"],
  ["yeled-sameach", "יֶלֶד שָׂמֵחַ", "Yeled sameach"], ["yalda-smecha", "יַלְדָּה שְׂמֵחָה", "Yalda smecha"],
  ["sus-dal", "הַסּוּס גָּדוֹל", "Hasus gadol"], ["dag-katan", "דָּג קָטָן", "Dag katan"],
  ["ani-otev", "אֲנִי אוֹהֵב", "Ani ohev"], ["ani-otevet", "אֲנִי אוֹהֶבֶת", "Ani ohevet"],
  ["shalom-chaver", "שָׁלוֹם חָבֵר", "Shalom chaver"], ["todah-rabah", "תּוֹדָה רַבָּה", "Todah rabah"],
  ["yom-tov", "יוֹם טוֹב", "Yom tov"], ["laylah-tov", "לַיְלָה טוֹב", "Laylah tov"],
  ["hinei-tapuach", "הִנֵּה תַּפּוּחַ", "Hinei tapuach"], ["hinei-kelev", "הִנֵּה כֶּלֶב", "Hinei kelev"],
].map(([id, text, label]) => ({ id: `phrase-${id}`, text, label }));

const dikduk: CurriculumItem[] = [
  ["singular", "סוּס", "One horse"], ["plural", "סוּסִים", "Many horses"],
  ["feminine", "יַלְדָּה", "A girl"], ["masculine", "יֶלֶד", "A boy"],
  ["past", "כָּתַב", "He wrote"], ["present", "כּוֹתֵב", "He writes"],
  ["future", "יִכְתֹּב", "He will write"], ["plural-verb", "כּוֹתְבִים", "They write"],
  ["feminine-plural", "כּוֹתְבוֹת", "They (f.) write"], ["article", "הַסֵּפֶר", "The book"],
  ["construct", "בֵּית סֵפֶר", "School"], ["possessive", "סִפְרִי", "My book"],
  ["question", "מִי?", "Who?"], ["where", "אֵיפֹה?", "Where?"],
  ["why", "לָמָּה?", "Why?"], ["this-m", "זֶה", "This (m.)"],
  ["this-f", "זֹאת", "This (f.)"], ["these", "אֵלֶּה", "These"],
  ["to-be-m", "הוּא", "He"], ["to-be-f", "הִיא", "She"],
].map(([id, text, label]) => ({ id: `dikduk-${id}`, text, label }));

export const curriculum: CurriculumStage[] = [
  {
    id: "letters",
    title: "Aleph Beis Garden",
    shortTitle: "Letters",
    description: "Meet the letters hiding around the garden.",
    items: letters,
  },
  {
    id: "nekudos",
    title: "Nekudah Pond",
    shortTitle: "Nekudos",
    description: "Give every letter its little singing mark.",
    items: nekudos,
  },
  {
    id: "syllables",
    title: "Syllable Sillylands",
    shortTitle: "Syllables",
    description: "Put sounds together and make them boing.",
    items: syllables,
  },
  {
    id: "words",
    title: "Word Woods",
    shortTitle: "Words",
    description: "Read real words from the world around you.",
    items: words,
  },
  {
    id: "phrases",
    title: "Phrase Parade",
    shortTitle: "Phrases",
    description: "Read little phrases all the way to the end.",
    items: phrases,
  },
  {
    id: "dikduk",
    title: "Dikduk Mountain",
    shortTitle: "Dikduk",
    description: "Spot how Hebrew words change and grow.",
    items: dikduk,
  },
];

export const avatars = ["🦊", "🐸", "🦄", "🐼", "🦁", "🐙", "🐝", "🐢"];
export const stageForItem = (itemId: string): number =>
  Math.max(0, curriculum.findIndex((stage) => stage.items.some((item) => item.id === itemId)));
