// On Netlify, this does the job of the Vercel Cron in vercel.json: one hit a day keeps the free Supabase project awake.
export default async function keepAlive() {
  const res = await fetch(`${process.env.URL}/api/keep-alive`);
  console.log("keep-alive", res.status);
}

export const config = { schedule: "30 3 * * *" };
