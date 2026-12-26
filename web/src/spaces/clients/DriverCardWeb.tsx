import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageCircle, Phone, PhoneOff } from 'lucide-react';
import { NO_DRIVER_PHONE, type DriverContact } from '@lilachat/shared';
import { copiarTexto } from '../../chat/copiarTexto';

/** How long «copied» shows on the phone's button before it reads «copy» again. */
const COPIED_MS = 1500;
const FACT_ROW = 'flex min-h-[52px] items-center justify-between gap-3 border-t border-outline/15';
const BIG_BUTTON = 'inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-[16px] font-extrabold';

function CopyPhone({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => void copiarTexto(phone).then((done) => setCopied(done));
  return (
    <button type="button" data-testid="chofer-copiar" aria-label={copied ? 'Copiado' : 'Copiar el celular'} onClick={copy} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-variant text-on-surface-variant hover:text-on-surface">
      {copied ? <Check size={18} className="text-primary" /> : <Copy size={18} />}
    </button>
  );
}

/** «Llamar» filled, «WhatsApp» tonal: 56 px, side by side (pm-02). WhatsApp only when the number is a mobile. */
function ContactButtons({ contact }: { contact: DriverContact }) {
  return (
    <div className="flex gap-2.5 pt-3">
      {contact.callUrl ? <a data-testid="chofer-llamar" href={contact.callUrl} className={`${BIG_BUTTON} bg-primary text-on-primary`}><Phone size={20} /> Llamar</a> : null}
      {contact.whatsappUrl ? <a data-testid="chofer-whatsapp" href={contact.whatsappUrl} target="_blank" rel="noreferrer" className={`${BIG_BUTTON} bg-surface-variant text-on-surface hover:bg-outline/15`}><MessageCircle size={20} className="text-en-linea" /> WhatsApp</a> : null}
    </div>
  );
}

/** pm-03: no phone, so no buttons to fake; the notice and, when there is one, Portal's page. */
function NoPhone({ portalUrl }: { portalUrl?: string }) {
  return (
    <div className="flex flex-col gap-2.5 pt-3">
      <div data-testid="chofer-sin-telefono" className="flex min-h-[64px] items-center gap-3 rounded-[18px] bg-surface-variant px-4 py-3">
        <PhoneOff size={22} className="shrink-0 text-on-surface-variant" />
        <span className="min-w-0">
          <span className="block text-[15px] font-bold">{NO_DRIVER_PHONE.title}</span>
          <span className="block text-[13px] text-on-surface-variant">{NO_DRIVER_PHONE.hint}</span>
        </span>
      </div>
      {portalUrl ? <a data-testid="chofer-portal" href={portalUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full border border-primary px-4 text-[15px] font-bold text-primary hover:bg-primary/10"><ExternalLink size={18} /> Abrir en el Portal</a> : null}
    </div>
  );
}

/**
 * The dispatch's driver (José 26/12, designs pm-02 and pm-03): his initials, name and unit, the phone with copy, the
 * license, and «Llamar» and «WhatsApp»; without a phone, the notice instead of the buttons.
 */
export function DriverCardWeb({ contact, portalUrl }: { contact: DriverContact; portalUrl?: string }) {
  return (
    <section data-testid="ficha-chofer" aria-label="Chofer" className="rounded-[26px] bg-surface px-4 pb-4 pt-4">
      <div className="flex items-center gap-3 pb-3">
        <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary/15 text-[18px] font-extrabold text-primary">{contact.initials}</span>
        <span className="min-w-0">
          <span data-testid="chofer-nombre" className="block break-words text-[18px] font-extrabold leading-tight">{contact.name}</span>
          {contact.plate ? <span className="block truncate text-[13.5px] text-on-surface-variant">Unidad {contact.plate}</span> : null}
        </span>
      </div>
      {contact.phone ? (
        <div className={FACT_ROW}>
          <span className="text-[14.5px] text-on-surface-variant">Celular</span>
          <span className="flex min-w-0 items-center gap-2"><b data-testid="chofer-celular" className="truncate font-mono text-[15px]">{contact.phone}</b><CopyPhone phone={contact.phone} /></span>
        </div>
      ) : null}
      {contact.license ? (
        <div className={FACT_ROW}>
          <span className="text-[14.5px] text-on-surface-variant">Licencia</span>
          <b data-testid="chofer-licencia" className="min-w-0 break-words text-right font-mono text-[15px]">{contact.license}</b>
        </div>
      ) : null}
      {contact.callUrl ? <ContactButtons contact={contact} /> : <NoPhone portalUrl={portalUrl} />}
    </section>
  );
}
