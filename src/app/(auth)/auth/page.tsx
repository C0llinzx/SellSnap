import { Suspense } from 'react';
import { AuthForm } from './AuthForm';

export default function AuthPage() {
  return (
    <main>
      <Suspense fallback={null}>
        <AuthForm />
      </Suspense>
    </main>
  );
}
