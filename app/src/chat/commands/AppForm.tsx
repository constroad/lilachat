import type { ComponentProps } from 'react';
import { isStepForm } from '@lilachat/shared';
import { AppFormSheet } from './AppFormSheet';
import { StepFormSheet, type StepFormProps } from './steps/StepFormSheet';

type AppFormProps = ComponentProps<typeof AppFormSheet> & Pick<StepFormProps, 'onReadPhoto' | 'onRepeat'>;

/** The four forms José approved (16/12) go one question per screen; every other one keeps its sheet. */
export function AppForm({ onReadPhoto, onRepeat, ...sheet }: AppFormProps) {
  return isStepForm(sheet.answer.response?.form) ? <StepFormSheet {...sheet} onReadPhoto={onReadPhoto} onRepeat={onRepeat} /> : <AppFormSheet {...sheet} />;
}
