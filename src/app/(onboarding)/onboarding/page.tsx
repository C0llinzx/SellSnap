import { getSession } from '@/lib/auth';
import { getOnboardingData } from '@/lib/actions/onboarding';
import { redirect } from 'next/navigation';
import OnboardingForm from './OnboardingForm';

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const data = await getOnboardingData();

  if (data.completed) {
    redirect('/dashboard');
  }

  return (
    <>
      <div style={{ position: 'absolute', top: '1rem', left: '1.25rem', zIndex: 10 }}>
        <a href="/" style={{ fontWeight: 900, fontSize: 'var(--typography-text-xl-font-size)', color: 'var(--color-primary)', textDecoration: 'none' }}>
          SellSnap
        </a>
      </div>
      <OnboardingForm initialData={data} />
    </>
  );
}
