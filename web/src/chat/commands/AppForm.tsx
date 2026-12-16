import type { ComponentProps } from 'react';
import { isStepForm } from '@lilachat/shared';
import { AppFormDialog } from './AppFormDialog';
import { StepFormDialog, type StepFormProps } from './steps/StepFormDialog';

type AppFormProps = ComponentProps<typeof AppFormDialog> & Pick<StepFormProps, 'onReadPhoto' | 'onRepeat'>;

/** The four forms José approved (16/12) go one question per screen; every other one keeps its dialog. */
export function AppForm({ onReadPhoto, onRepeat, ...dialog }: AppFormProps) {
  return isStepForm(dialog.answer.response?.form) ? <StepFormDialog {...dialog} onReadPhoto={onReadPhoto} onRepeat={onRepeat} /> : <AppFormDialog {...dialog} />;
}
