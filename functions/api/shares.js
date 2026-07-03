import { responseJson, getUserIdFromRequest } from "./_utils";

export async function onRequest(context) {
  const { request, env } = context;

  // Handle CORS preflight
  if (request.method === "OPTIONS") {
    return responseJson({}, 200);
  }

  const url = new URL(request.url);
  const db = env.DB;
  const bucket = env.REPORTS_BUCKET;

  if (!db || !bucket) {
    return responseJson({ error: "Database or R2 bucket binding missing" }, 500);
  }

  // GET /api/shares - Retrieve share info and data (Public Endpoint!)
  if (request.method === "GET") {
    try {
      const shareId = url.searchParams.get("id");
      if (!shareId) {
        return responseJson({ error: "Missing share id" }, 400);
      }

      // Query share config
      const share = await db
        .prepare("SELECT * FROM shares WHERE id = ?")
        .bind(shareId)
        .first();

      if (!share) {
        return responseJson({ error: "Share link not found" }, 404);
      }

      const reportIds = JSON.parse(share.report_ids);
      if (!Array.isArray(reportIds) || reportIds.length === 0) {
        return responseJson({ error: "No reports associated with this share" }, 400);
      }

      // Fetch R2 keys for these reports from the reports table
      // Construct query: SELECT r2_key FROM reports WHERE id IN (?, ?, ...)
      const placeholders = reportIds.map(() => "?").join(",");
      const query = `SELECT id, name, r2_key FROM reports WHERE id IN (${placeholders})`;
      
      const { results } = await db
        .prepare(query)
        .bind(...reportIds)
        .all();

      if (!results || results.length === 0) {
        return responseJson({ error: "Associated report files not found" }, 404);
      }

      // Fetch actual data files from R2
      const reports = [];
      for (const report of results) {
        const obj = await bucket.get(report.r2_key);
        if (obj) {
          const reportData = await obj.json();
          reports.push({
            id: report.id,
            name: report.name,
            data: reportData
          });
        }
      }

      return responseJson({
        success: true,
        name: share.name,
        reports
      });
    } catch (err) {
      return responseJson({ error: err.message }, 500);
    }
  }

  // POST /api/shares - Create a sharing link
  if (request.method === "POST") {
    try {
      // Verify authentication
      const userId = await getUserIdFromRequest(request, env);
      if (!userId) {
        return responseJson({ error: "Unauthorized" }, 401);
      }

      const { name, reportIds } = await request.json();

      if (!name || !Array.isArray(reportIds) || reportIds.length === 0) {
        return responseJson({ error: "Invalid name or empty reportIds list" }, 400);
      }

      // Verify that all reportIds belong to this user
      const placeholders = reportIds.map(() => "?").join(",");
      const countQuery = `SELECT COUNT(id) as cnt FROM reports WHERE user_id = ? AND id IN (${placeholders})`;
      
      const check = await db
        .prepare(countQuery)
        .bind(userId, ...reportIds)
        .first();

      if (!check || check.cnt !== reportIds.length) {
        return responseJson({ error: "One or more reports do not belong to you or do not exist" }, 403);
      }

      // Generate a clean 12-character random alphanumeric string for share ID
      const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      const randomValues = new Uint8Array(12);
      crypto.getRandomValues(randomValues);
      const shareId = Array.from(randomValues)
        .map(x => chars[x % chars.length])
        .join('');

      // Save share in D1
      await db
        .prepare("INSERT INTO shares (id, owner_id, name, report_ids) VALUES (?, ?, ?, ?)")
        .bind(shareId, userId, name, JSON.stringify(reportIds))
        .run();

      return responseJson({ success: true, shareId }, 201);
    } catch (err) {
      return responseJson({ error: err.message }, 500);
    }
  }

  return responseJson({ error: "Method Not Allowed" }, 405);
}
