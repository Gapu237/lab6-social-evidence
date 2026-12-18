import Pusher from 'pusher';

type PublicPost = { _id: string; mediaUrl: string; caption: string; contentType: string; mediaSize: number; createdAt: string };

export async function publishPostDelta(post: PublicPost): Promise<boolean> {
  const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } = process.env;
  if (!PUSHER_APP_ID || !PUSHER_KEY || !PUSHER_SECRET || !PUSHER_CLUSTER) return false;
  const client = new Pusher({ appId: PUSHER_APP_ID, key: PUSHER_KEY, secret: PUSHER_SECRET, cluster: PUSHER_CLUSTER, useTLS: true });
  await client.trigger(process.env.PUSHER_CHANNEL || 'social-evidence', 'post-created', post);
  return true;
}
