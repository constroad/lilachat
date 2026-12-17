import { useCallback, useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { answersAfterSubmit, formSubmitOutcome, isOfflineRun, openedFormAfter, refreshedForm, replaceAnswer, stampFieldsOf, type CommandScope, type EphemeralAnswer, type FormPhotoStamp, type FormSubmitOutcome, type FormValues, type GeoPoint, type PreviewReply } from '@lilachat/shared';
import { previewAppForm, readFormPlace, readPhotoOfForm, refreshAppForm, submitAppForm, uploadFormPhoto } from './commandsApi';
import { formDesk } from './offline/formDeskStore';

type Place = { jwt: string; scope: MutableRefObject<CommandScope | null>; setAnswers: Dispatch<SetStateAction<EphemeralAnswer[]>>; setOpenFormId: Dispatch<SetStateAction<string | null>> };

/** What an app's open form asks the server: its place, its photos, its preview, a fresh copy and sending it. */
export function useAppFormCalls({ jwt, scope, setAnswers, setOpenFormId }: Place) {
  const placeOf = useCallback(
    (commandId: string, point: GeoPoint) => (scope.current && !isOfflineRun(commandId) ? readFormPlace(jwt, scope.current, commandId, point) : Promise.resolve(null)),
    [jwt, scope]
  );
  const uploadPhoto = useCallback(
    (commandId: string, photo: { uri: string; mime: string }, stamp?: FormPhotoStamp) => formDesk.handles(commandId) ? formDesk.keepPhoto(commandId, photo, stampFieldsOf(stamp)) : (scope.current ? uploadFormPhoto(jwt, scope.current, commandId, photo, stamp) : Promise.resolve({ ok: false as const, message: 'Sin sesión.' })),
    [jwt, scope]
  );
  /** Done: the app's answer takes the form's place and the sheet closes; otherwise what to fix. */
  const submitForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<FormSubmitOutcome> => {
      const direct = async () => (scope.current ? formSubmitOutcome(await submitAppForm(jwt, scope.current, answer.commandId, values), answer.command) : { done: false as const, errors: {}, message: 'Sin sesión.' });
      const outcome = formDesk.handles(answer.commandId) ? await formDesk.submit(answer, values) : await direct();
      setAnswers((list) => answersAfterSubmit(list, answer, outcome));
      if (outcome.done) setOpenFormId(openedFormAfter(outcome, answer));
      return outcome;
    },
    [jwt, scope, setAnswers, setOpenFormId]
  );

  /** A new period: the form the app sends back takes the open one's place; a late one comes by the socket the same way. */
  const refreshForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<void> => {
      const direct = async () => {
        const result = scope.current ? await refreshAppForm(jwt, scope.current, answer.commandId, values) : null;
        return result?.ok ? result.data : null;
      };
      const outcome = formDesk.handles(answer.commandId) ? await formDesk.refresh(answer, values) : await direct();
      const next = outcome ? refreshedForm(answer, outcome) : null;
      if (next) setAnswers((list) => replaceAnswer(list, answer.commandId, next));
    },
    [jwt, scope, setAnswers]
  );

  /** A proposal for what the photo says; nothing when it cannot be read. */
  const readPhoto = useCallback(async (commandId: string, fileId: string) => {
    const uploaded = await formDesk.uploadedId(commandId, fileId);
    return uploaded && scope.current ? readPhotoOfForm(jwt, scope.current, commandId, uploaded) : null;
  }, [jwt, scope]);

  const previewForm = useCallback(
    async (answer: EphemeralAnswer, values: FormValues): Promise<PreviewReply> => {
      const result = scope.current && !isOfflineRun(answer.commandId) ? await previewAppForm(jwt, scope.current, answer.commandId, values) : null;
      return result?.ok ? result.data : { blocks: [], errors: {} };
    },
    [jwt, scope]
  );
  return useMemo(() => ({ placeOf, uploadPhoto, readPhoto, submitForm, refreshForm, previewForm }), [placeOf, uploadPhoto, readPhoto, submitForm, refreshForm, previewForm]);
}
