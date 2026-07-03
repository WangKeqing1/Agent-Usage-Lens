import { responseJson, hashPassword, signJwt } from "../_utils";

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

    if (!email || !password) {
      return responseJson({ error: "Missing email or password" }, 400);
    }

    const user = await db.prepare("SELECT * FROM users WHERE email = ?").bind(email.toLowerCase()).first();
    if (!user) {
      return responseJson({ error: "Invalid email or password" }, 401);
    }

    const inputHash = await hashPassword(password, user.salt);
    if (inputHash !== user.password_hash) {
      return responseJson({ error: "Invalid email or password" }, 401);
    }

    const jwtSecret = env.JWT_SECRET || "default_jwt_secret_key_1234567890";
    const payload = {
      userId: user.id,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60) // 7 days expiration
    };
    const token = await signJwt(payload, jwtSecret);

    return responseJson({
      success: true,
      token,
      email: user.email
    });
  } catch (err) {
    return responseJson({ error: err.message }, 500);
  }
}
