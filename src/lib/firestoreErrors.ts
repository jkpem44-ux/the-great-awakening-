import { auth } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  let extracted = raw;

  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed?.error === 'string') {
      extracted = parsed.error;
    }
  } catch {
    // Plain error string
  }

  const lower = extracted.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Daily database limit reached. Please try again tomorrow after the quota resets (midnight Pacific).';
  }
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'You do not have permission to perform this action.';
  }
  if (
    lower.includes('the client is offline') ||
    lower.includes('unavailable') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('network')
  ) {
    return 'Unable to reach the server right now. Please check your internet connection and try again.';
  }
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return 'Sign-in window was closed before finishing.';
  }
  if (lower.includes('popup-blocked')) {
    return 'Your browser blocked the sign-in window. Please allow popups for this site and try again.';
  }
  if (
    lower.includes('operation-not-supported-in-this-environment') ||
    lower.includes('web-storage-unsupported') ||
    lower.includes('requested action is invalid')
  ) {
    return 'Google sign-in is not yet enabled inside the standalone Android app. Please continue as a guest or sign in from your browser.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'Sign-in is not yet enabled for this web address.';
  }

  return extracted || 'Something went wrong. Please try again.';
}

export function isQuotaExceededError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.toLowerCase().includes('quota exceeded');
}
