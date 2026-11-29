const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): 'auth.emailRequired' | 'auth.emailInvalid' | null {
  const trimmed = email.trim();
  if (!trimmed) return 'auth.emailRequired';
  if (!EMAIL_REGEX.test(trimmed)) return 'auth.emailInvalid';
  return null;
}

export function mapAuthError(error: { message?: string; status?: number } | null | undefined): string {
  if (!error) return 'auth.unknownError';
  const msg = (error.message ?? '').toLowerCase();

  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'auth.invalidCredentials';
  }
  if (msg.includes('already registered') || msg.includes('user already exists')) {
    return 'auth.emailAlreadyRegistered';
  }
  if (msg.includes('password') && (msg.includes('at least') || msg.includes('weak') || msg.includes('short'))) {
    return 'auth.passwordWeak';
  }
  if (msg.includes('disabled') || msg.includes('banned')) {
    return 'auth.accountDisabled';
  }
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed to fetch')) {
    return 'auth.networkError';
  }
  return 'auth.unknownError';
}
