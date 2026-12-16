import { createRoot } from 'react-dom/client';
import { QuestionCard } from './ConfirmDialog';

/** Something could not be done, said in the app's card instead of the browser's `alert` (José 16/12). For code with no screen of its own. */
export function showNotice(text: string): void {
  const root = createRoot(document.createElement('div'));
  const close = () => root.unmount();
  root.render(
    <QuestionCard title={text} onDismiss={close}>
      <button type="button" autoFocus onClick={close} className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary">
        Entendido
      </button>
    </QuestionCard>,
  );
}
