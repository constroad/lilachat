import type { AlertButton, AlertOptions } from 'react-native';
import { questions } from './questions';

/** React Native's `Alert`, drawn by the app (`AskHost`): the same call, the prototype's card. */
export const Alert = {
  alert: (title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) => questions.ask({ title, message, buttons, options }),
};
