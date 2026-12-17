import type { ReactNode } from 'react';
import { Cta } from '../ui/form/FormActions';
import { FormError, FormStack } from '../ui/form/FormCard';
import { Overlay } from '../ui/Overlay';
import { useAskToClose } from '../ui/useAskToClose';
import { useTopEscape } from './useTopEscape';

type Props = {
  title: string;
  subtitle?: string;
  /** Something written would be lost. */
  changed: boolean;
  saving: boolean;
  error: string;
  action: { testId: string; label: string; ready: boolean; onClick: () => void };
  onClose: () => void;
  children: ReactNode;
};

/** The page of a form of «Pendientes» (prototype `out_o9/v9`, 16/12): the big title, its cards and one button. Leaving with something written asks first. */
export function AgendaFormPage(props: Props) {
  const { action } = props;
  const { askToClose, dialog } = useAskToClose(props, props.onClose);
  // An event is edited over «Pendientes»: Escape leaves only this page.
  useTopEscape(askToClose);
  return (
    <Overlay
      look="page"
      title={props.title}
      heading=""
      onClose={askToClose}
      footer={
        <div className="flex flex-col gap-2 pt-2">
          <FormError testId="error-formulario" text={props.error} centered />
          <Cta testId={action.testId} disabled={!action.ready} busy={props.saving} onClick={action.onClick}>{action.label}</Cta>
        </div>
      }
    >
      <FormStack>
        <div className="px-2 pb-1">
          <h2 className="text-balance text-[30px] font-extrabold leading-[1.12] tracking-[-0.02em]">{props.title}</h2>
          {props.subtitle ? <p className="mt-2 text-[15px] leading-[1.45] text-on-surface-variant">{props.subtitle}</p> : null}
        </div>
        {props.children}
      </FormStack>
      {dialog}
    </Overlay>
  );
}
