import webpush from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { accesTtlAccorde } from "@/lib/ttl-access";

function getWebPush() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const email = process.env.VAPID_EMAIL;

  if (!publicKey || !privateKey || !email) {
    return null;
  }

  try {
    webpush.setVapidDetails(`mailto:${email}`, publicKey, privateKey);
    return webpush;
  } catch {
    return null;
  }
}

interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

export async function sendPushToUser(userId: string, payload: PushPayload) {
  const wp = getWebPush();
  if (!wp) return;

  const admin = createSupabaseAdminClient();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, subscription")
    .eq("user_id", userId);

  if (!subs?.length) return;

  const message = JSON.stringify(payload);
  const expired: string[] = [];

  await Promise.allSettled(
    subs.map(async (row) => {
      try {
        await wp.sendNotification(row.subscription, message);
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410 || status === 404) expired.push(row.id);
      }
    })
  );

  if (expired.length) {
    await admin.from("push_subscriptions").delete().in("id", expired);
  }
}

/** Les clientes dont l'accès TTL est ouvert aujourd'hui. */
export async function clientesTtlActives(): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  const { data: offres } = await admin
    .from("offres_clientes")
    .select("*")
    .eq("offre", "TTL");
  if (!offres?.length) return [];

  // Même règle d'accès que l'app : une cliente dont l'accès TTL est fermé
  // (abonnement résilié, paiement jamais activé) ne reçoit plus rien.
  const { data: abonnements } = await admin
    .from("ttl_subscriptions")
    .select("*")
    .in("user_id", offres.map((o) => o.user_id));
  const abonnementDe = new Map((abonnements ?? []).map((a) => [a.user_id, a]));
  return offres
    .filter((o) => accesTtlAccorde(o, abonnementDe.get(o.user_id) ?? null))
    .map((o) => o.user_id);
}

export async function sendPushToAllTtl(payload: PushPayload) {
  const wp = getWebPush();
  if (!wp) return;

  const admin = createSupabaseAdminClient();
  const ttlUserIds = await clientesTtlActives();
  if (!ttlUserIds.length) return;

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, subscription")
    .in("user_id", ttlUserIds);

  if (!subs?.length) return;

  const message = JSON.stringify(payload);
  const expired: string[] = [];

  await Promise.allSettled(
    subs.map(async (row) => {
      try {
        await wp.sendNotification(row.subscription, message);
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410 || status === 404) expired.push(row.id);
      }
    })
  );

  if (expired.length) {
    await admin.from("push_subscriptions").delete().in("id", expired);
  }
}

export async function sendPushToAll(payload: PushPayload) {
  const wp = getWebPush();
  if (!wp) return;

  const admin = createSupabaseAdminClient();
  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, subscription");

  if (!subs?.length) return;

  const message = JSON.stringify(payload);
  const expired: string[] = [];

  await Promise.allSettled(
    subs.map(async (row) => {
      try {
        await wp.sendNotification(row.subscription, message);
      } catch (err: unknown) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 410 || status === 404) expired.push(row.id);
      }
    })
  );

  if (expired.length) {
    await admin.from("push_subscriptions").delete().in("id", expired);
  }
}
