import { responseJson, hashPassword } from "../_utils";

export async function onRequest(context) {
  const { request, env } = context;

  // Handle CORS preflight
  if (request.method === "OPTIONS") {
    return responseJson({}, 200);
  }

  if (request.method !== "POST") {
    return responseJson({ error: "Method Not Allowed" }, 405);
  }

  const db = env.DB;
  if (!db) {
    return responseJson({ error: "Database binding missing" }, 500);
  }

  try {
    const { email, password } = await request.json();

    if (!email || !password || email.length < 3 || password.length < 6) {
      return responseJson({ error: "Invalid email (min 3 chars) or password (min 6 chars)" }, 400);
    }

    // Check if user already exists
    const existingUser = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email.toLowerCase()).first();
    if (existingUser) {
      return responseJson({ error: "Email already registered" }, 409);
    }

    // Create new user
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const passwordHash = await hashPassword(password, salt);

    await db.prepare("INSERT INTO users (email, password_hash, salt) VALUES (?, ?, ?)")
      .bind(email.toLowerCase(), passwordHash, salt)
      .run();

    return responseJson({ success: true, message: "User registered successfully" }, 201);
  } catch (err) {
    return responseJson({ error: err.message }, 500);
  }
}
