// Sends notifications that are due from push_queue. Called every couple of seconds by pg_cron (see supabase/push.sql).
// Secrets it needs (Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
webpush.setVapidDetails('https://aarishschool5-tech.github.io/lockedin/', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)

interface Job { id: string; user_id: string; kind: 'rest' | 'battles' | 'streak'; tag: string; title: string; body: string }
interface Sub { endpoint: string; user_id: string; sub: webpush.PushSubscription; prefs: Record<string, boolean> }

Deno.serve(async (req) => {
  if (req.headers.get('authorization') !== `Bearer ${Deno.env.get('CRON_SECRET')}`) return new Response('no', { status: 401 })

  // take everything that's due (deleting it means two runs can never send the same one)
  const { data: due, error } = await sb.from('push_queue').delete().lte('send_at', new Date().toISOString()).select('id, user_id, kind, tag, title, body')
  if (error) return new Response(error.message, { status: 500 })
  const jobs = (due ?? []) as Job[]
  if (!jobs.length) return new Response('0')

  const { data: subsData } = await sb.from('push_subscriptions').select('endpoint, user_id, sub, prefs').in('user_id', [...new Set(jobs.map((j) => j.user_id))])
  const subs = (subsData ?? []) as Sub[]
  const gone: string[] = []
  let sent = 0

  await Promise.all(
    jobs.flatMap((j) =>
      subs
        .filter((s) => s.user_id === j.user_id && s.prefs?.on !== false && s.prefs?.[j.kind] !== false)
        .map(async (s) => {
          try {
            await webpush.sendNotification(s.sub, JSON.stringify({ title: j.title, body: j.body, tag: j.tag }), { TTL: j.kind === 'rest' ? 120 : 3600, urgency: 'high' })
            sent++
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode
            if (code === 404 || code === 410) gone.push(s.endpoint) // device unsubscribed
            else console.error('push failed', code, (e as Error).message)
          }
        }),
    ),
  )
  if (gone.length) await sb.from('push_subscriptions').delete().in('endpoint', gone)
  return new Response(String(sent))
})
