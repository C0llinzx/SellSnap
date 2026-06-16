import { getSession } from '@/lib/auth';
import { redirect } from 'next/navigation';

export async function POST() {
  const session = await getSession();
  if (!session.userId) redirect('/auth');
  return new Response(null, { status: 200 });
}
