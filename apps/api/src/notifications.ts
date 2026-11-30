import * as webpush from "web-push";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { pool } from "./db.js";
import { HttpError } from "./operations.js";
const subscriptionSchema = z.object({
  endpoint: z
    .url()
    .max(4096)
    .refine((value) => {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        (!u.port || u.port === "443") &&
        ([
          "fcm.googleapis.com",
          "updates.push.services.mozilla.com",
          "web.push.apple.com",
        ].includes(u.hostname) ||
          u.hostname.endsWith(".notify.windows.com"))
      );
    }, "Proveedor push no permitido"),
  keys: z.object({
    p256dh: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/)
      .max(256),
    auth: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/)
      .max(128),
  }),
});
function vapidDetails() {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  return publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : null;
}
export function registerNotifications(app: FastifyInstance) {
  app.get("/api/notifications/key", async () => ({
    publicKey: vapidDetails()?.publicKey ?? null,
  }));
  app.post("/api/notifications/subscribe", async (req) => {
    const subscription = subscriptionSchema.parse(req.body);
    const id = createHash("sha256").update(subscription.endpoint).digest("hex");
    await pool.query(
      "INSERT INTO push_subscriptions(id,owner_id,subscription) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET owner_id=EXCLUDED.owner_id,subscription=EXCLUDED.subscription",
      [id, req.user!.id, subscription],
    );
    return { ok: true };
  });
  app.post(
    "/api/notifications/test",
    {
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    },
    async (req) => {
      const { endpoint } = z
        .object({ endpoint: z.string().min(1).max(4096) })
        .parse(req.body);
      const id = createHash("sha256").update(endpoint).digest("hex");
      const { rows } = await pool.query(
        "SELECT subscription FROM push_subscriptions WHERE owner_id=$1 AND id=$2",
        [req.user!.id, id],
      );
      if (!rows[0])
        throw new HttpError(
          404,
          "Activa los avisos en este dispositivo antes de probarlos.",
        );
      const vapid = vapidDetails();
      if (!vapid)
        throw new HttpError(
          503,
          "El servidor necesita las tres variables VAPID para enviar avisos.",
        );
      try {
        await webpush.sendNotification(
          subscriptionSchema.parse(rows[0].subscription),
          JSON.stringify({
            title: "Pulso · Un pendiente para ti",
            body: "Este es un recordatorio de prueba.",
            taskId: "pulso-test",
          }),
          { vapidDetails: vapid, TTL: 60, timeout: 8000, urgency: "high" },
        );
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410)
          throw new HttpError(
            410,
            "La suscripción venció. Desactiva y vuelve a activar los avisos.",
          );
        throw new HttpError(
          502,
          "El servicio push no aceptó la prueba. Revisa la configuración VAPID.",
        );
      }
      return { ok: true };
    },
  );
  app.post("/api/notifications/unsubscribe", async (req) => {
    const { endpoint } = z
      .object({ endpoint: z.string().max(4096) })
      .parse(req.body);
    await pool.query(
      "DELETE FROM push_subscriptions WHERE owner_id=$1 AND id=$2",
      [req.user!.id, createHash("sha256").update(endpoint).digest("hex")],
    );
    return { ok: true };
  });
}
export function startReminders(app: FastifyInstance) {
  const vapid = vapidDetails();
  if (!vapid) return () => {};
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    const c = await pool.connect().catch(() => null);
    if (!c) {
      running = false;
      return;
    }
    try {
      await c.query("BEGIN");
      const lock = await c.query(
        "SELECT pg_try_advisory_xact_lock(771290) AS locked",
      );
      if (!lock.rows[0].locked) {
        await c.query("ROLLBACK");
        return;
      }
      // Only valid ISO reminder timestamps can be written through the shared task schema.
      const { rows } =
        await c.query(`SELECT e.id AS task_id,e.data,s.id AS subscription_id,s.subscription FROM entities e
        JOIN push_subscriptions s ON s.owner_id=e.owner_id
        LEFT JOIN reminder_deliveries d ON d.task_id=e.id AND d.reminder_at=e.data->>'reminderAt' AND d.subscription_id=s.id
        WHERE e.type='task' AND e.deleted_at IS NULL AND e.data->>'completedAt' IS NULL
          AND e.data->>'reminderAt' IS NOT NULL AND (e.data->>'reminderAt')::timestamptz<=now()
          AND (e.data->>'reminderAt')::timestamptz>now()-interval '7 days' AND d.task_id IS NULL LIMIT 50`);
      for (const row of rows) {
        try {
          await webpush.sendNotification(
            row.subscription,
            JSON.stringify({
              title: "Pulso · Un pendiente para ti",
              body: row.data.title,
              taskId: row.task_id,
            }),
            { vapidDetails: vapid, TTL: 3600, timeout: 10000 },
          );
          await c.query(
            "INSERT INTO reminder_deliveries(task_id,reminder_at,subscription_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
            [row.task_id, row.data.reminderAt, row.subscription_id],
          );
        } catch (e) {
          if (
            [404, 410].includes((e as { statusCode?: number }).statusCode ?? 0)
          )
            await c.query("DELETE FROM push_subscriptions WHERE id=$1", [
              row.subscription_id,
            ]);
          else
            app.log.warn(
              { taskId: row.task_id },
              "No se pudo entregar un recordatorio; se reintentará",
            );
        }
      }
      await c.query(
        "DELETE FROM push_events WHERE created_at < now()-interval '1 hour'",
      );
      const events = await c.query(
        `SELECT e.*, s.subscription FROM push_events e
         JOIN push_subscriptions s ON s.id=e.subscription_id AND s.owner_id=e.owner_id
         ORDER BY e.created_at LIMIT 20`,
      );
      for (const event of events.rows) {
        try {
          await webpush.sendNotification(
            event.subscription,
            JSON.stringify({
              title: event.title,
              body: event.body,
              taskId: event.id,
            }),
            { vapidDetails: vapid, TTL: 3600, timeout: 8000 },
          );
          await c.query(
            "DELETE FROM push_events WHERE id=$1 AND subscription_id=$2",
            [event.id, event.subscription_id],
          );
        } catch (error) {
          if (
            [404, 410].includes(
              (error as { statusCode?: number }).statusCode ?? 0,
            )
          )
            await c.query("DELETE FROM push_subscriptions WHERE id=$1", [
              event.subscription_id,
            ]);
          else
            app.log.warn({ eventId: event.id }, "Se reintentará el aviso push");
        }
      }
      await c.query("COMMIT");
    } catch {
      await c.query("ROLLBACK");
      app.log.warn("Falló el ciclo de recordatorios");
    } finally {
      c.release();
      running = false;
    }
  }, 30000);
  timer.unref();
  return () => clearInterval(timer);
}
