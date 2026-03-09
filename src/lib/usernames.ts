// ── Username Generation, Validation & Bad Word Filter ──

const ADJECTIVES = [
  "Cool", "Fast", "Happy", "Lucky", "Swift", "Bold", "Sharp", "Brave",
  "Crispy", "Spicy", "Fresh", "Tangy", "Zesty", "Sweet", "Salty",
  "Crunchy", "Juicy", "Tasty", "Golden", "Mighty", "Super", "Mega",
  "Quick", "Wild", "Epic", "Cosmic", "Turbo", "Ninja", "Royal", "Funky",
];

const NOUNS = [
  "Tomato", "Banana", "Mango", "Avocado", "Pickle", "Pretzel", "Cookie",
  "Waffle", "Noodle", "Pepper", "Carrot", "Lemon", "Melon", "Cherry",
  "Olive", "Donut", "Bagel", "Taco", "Nacho", "Falafel", "Hummus",
  "Pita", "Tahini", "Shawarma", "Schnitzel", "Challah", "Bamba",
  "Bisli", "Sabich", "Jachnun",
];

const BAD_WORDS = [
  "fuck", "shit", "ass", "damn", "bitch", "dick", "cock", "pussy",
  "cunt", "nigger", "nigga", "fag", "slut", "whore", "porn", "sex",
  "penis", "vagina", "anus", "rape", "nazi", "hitler", "retard",
  "spic", "kike", "chink", "gook", "twat", "wank", "prick",
];

function containsBadWord(text: string): boolean {
  const lower = text.toLowerCase();
  return BAD_WORDS.some((word) => lower.includes(word));
}

export type UsernameValidation =
  | { valid: true }
  | { valid: false; reason: string };

export function validateUsername(username: string): UsernameValidation {
  if (username.length < 3) {
    return { valid: false, reason: "שם המשתמש חייב להכיל לפחות 3 תווים" };
  }
  if (username.length > 20) {
    return { valid: false, reason: "שם המשתמש יכול להכיל עד 20 תווים" };
  }
  if (!/^[A-Za-z0-9]+$/.test(username)) {
    return { valid: false, reason: "רק אותיות באנגלית ומספרים מותרים" };
  }
  if (containsBadWord(username)) {
    return { valid: false, reason: "שם המשתמש מכיל מילה לא הולמת" };
  }
  return { valid: true };
}

export async function isUsernameTaken(
  db: D1Database,
  username: string,
): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)")
    .bind(username)
    .first();
  return !!row;
}

export async function generateUsername(db: D1Database): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const num = Math.floor(Math.random() * 90) + 10;
    const username = `${adj}${noun}${num}`;
    if (!(await isUsernameTaken(db, username))) {
      return username;
    }
  }
  // Fallback: use a longer random suffix
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${adj}${noun}${Math.floor(Math.random() * 9000) + 1000}`;
}
