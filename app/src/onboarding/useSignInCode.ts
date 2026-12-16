import { useState } from 'react';
import { typedCode } from '@lilachat/shared';
import type { ApiResult } from '../api/client';
import { saveCredential, type Credential } from '../auth/credentialStore';
import { obtenerDeviceIdEstable } from '../auth/deviceId';
import { tellIfDeletionCancelled } from './deletionCancelledNotice';
import { canRetryCode, credentialOfSignIn, isCompleteOtp, mapVerifyFailure, shouldAutoSubmitOtp, type SignedIn } from './machine';

/** `retryable`: the code was not judged (no signal, the service down), so it can be sent again as it is. */
export type CodeProblem = { text: string; retryable: boolean };

/**
 * The six digits of the email and of the phone: the sixth one sends them. The device id is born here and
 * is only kept with its secret when the exchange goes well.
 */
export function useSignInCode(options: { verify: (code: string, deviceId: string) => Promise<ApiResult<SignedIn>>; onDone: (credential: Credential) => void }) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [problem, setProblem] = useState<CodeProblem | null>(null);
  const refused = problem !== null && !problem.retryable;

  const verify = async (candidate: string) => {
    if (!isCompleteOtp(candidate) || verifying) return;
    setVerifying(true);
    setProblem(null);
    const deviceId = await obtenerDeviceIdEstable();
    const result = await options.verify(candidate, deviceId);
    if (!result.ok) {
      setVerifying(false);
      return setProblem({ text: mapVerifyFailure(result.status, result.message), retryable: canRetryCode(result.status) });
    }
    tellIfDeletionCancelled(result.data);
    const credential = credentialOfSignIn(result.data, deviceId);
    await saveCredential(credential);
    setVerifying(false);
    options.onDone(credential);
  };

  const change = (typed: string) => {
    if (verifying) return;
    const next = typedCode({ previous: code, typed, refused });
    const before = refused ? '' : code;
    setCode(next);
    if (next !== code) setProblem(null);
    if (shouldAutoSubmitOtp(before, next) && next !== code) void verify(next);
  };

  return { code, verifying, problem, refused, change, retry: () => void verify(code) };
}

export type SignInCode = ReturnType<typeof useSignInCode>;
