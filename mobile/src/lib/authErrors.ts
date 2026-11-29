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

  if (msg.includes('err_account_disabled')) {
    return 'auth.accountDisabled';
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
    return 'auth.invalidCredentials';
  }
  if (msg.includes('already registered') || msg.includes('user already exists')) {
    return 'auth.emailAlreadyRegistered';
  }
  if (msg.includes('same password') || msg.includes('different from the old password')) {
    return 'auth.passwordSameAsOld';
  }
  if (msg.includes('password') && (msg.includes('at least') || msg.includes('weak') || msg.includes('short'))) {
    return 'auth.passwordWeak';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'auth.rateLimited';
  }
  if (msg.includes('fetch') || msg.includes('network') || msg.includes('network request failed')) {
    return 'auth.networkError';
  }
  return 'auth.unknownError';
}
