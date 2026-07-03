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

  // Verify authentication
  const userId = await getUserIdFromRequest(request, env);
  if (!userId) {
    return responseJson({ error: "Unauthorized" }, 401);
  }

  // GET /api/reports - List all reports for logged-in user or retrieve a specific report data
  if (request.method === "GET") {
    try {
      const reportId = url.searchParams.get("id");
      if (reportId) {
        const report = await db
          .prepare("SELECT r2_key FROM reports WHERE id = ? AND user_id = ?")
          .bind(reportId, userId)
          .first();

        if (!report) {
          return responseJson({ error: "Report not found or permission denied" }, 404);
        }

        const obj = await bucket.get(report.r2_key);
        if (!obj) {
          return responseJson({ error: "Report file not found in storage" }, 404);
        }

        const reportData = await obj.json();
        return responseJson({ success: true, data: reportData });
      } else {
        const { results } = await db
          .prepare("SELECT id, name, event_count, token_count, created_at FROM reports WHERE user_id = ? ORDER BY created_at DESC")
          .bind(userId)
          .all();
        return responseJson({ success: true, reports: results });
      }
    } catch (err) {
      return responseJson({ error: err.message }, 500);
    }
  }

  // POST /api/reports - Upload a new report
  if (request.method === "POST") {
    try {
      const { name, reportData } = await request.json();

      if (!name || !reportData) {
        return responseJson({ error: "Missing name or reportData" }, 400);
      }

      const eventCount = reportData.summary?.eventCount || 0;
      const tokenCount = reportData.summary?.totalTokens || 0;

      const reportId = crypto.randomUUID();
      const r2Key = `users/${userId}/reports/${reportId}.json`;

      // Upload JSON content to R2
      await bucket.put(r2Key, JSON.stringify(reportData), {
        customMetadata: {
          name,
          userId: String(userId),
          reportId
        }
      });

      // Save metadata in D1
      await db
        .prepare("INSERT INTO reports (id, user_id, name, r2_key, event_count, token_count) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(reportId, userId, name, r2Key, eventCount, tokenCount)
        .run();

      return responseJson({ success: true, id: reportId }, 201);
    } catch (err) {
      return responseJson({ error: err.message }, 500);
    }
  }

  // DELETE /api/reports - Delete a report
  if (request.method === "DELETE") {
    try {
      const reportId = url.searchParams.get("id");
      if (!reportId) {
        return responseJson({ error: "Missing report id" }, 400);
      }

      // Check if report belongs to user
      const report = await db
        .prepare("SELECT r2_key FROM reports WHERE id = ? AND user_id = ?")
        .bind(reportId, userId)
        .first();

      if (!report) {
        return responseJson({ error: "Report not found or permission denied" }, 404);
      }

      // Delete from D1 database
      await db
        .prepare("DELETE FROM reports WHERE id = ? AND user_id = ?")
        .bind(reportId, userId)
        .run();

      // Delete from R2 bucket
      await bucket.delete(report.r2_key);

      return responseJson({ success: true, message: "Report deleted successfully" });
    } catch (err) {
      return responseJson({ error: err.message }, 500);
    }
  }

  return responseJson({ error: "Method Not Allowed" }, 405);
}
