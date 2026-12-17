import { useEffect, useMemo, useState } from 'react';
import { Camera, HandCoins, NotebookPen, Plus, UserRound, Users } from 'lucide-react';
import { api } from '../api';
import { ContactPicker } from '../contacts/ContactPicker';
import { FieldError, Overlay, PrimaryButton } from '../ui/Overlay';
import { usePhoneContacts } from '../contacts/usePhoneContacts';
import { mergeContactGroups } from '../contacts/mergeContacts';
import { uploadGroupPhoto } from '../chat/info/groupPhoto';
import { useContacts, usePickedContacts } from './targetChat';

/** Nuevo chat (uno a uno) o nuevo grupo, según `kind`. */
export function NewChatOverlay({
  jwt,
  kind,
  onClose,
  onCreated,
  others,
}: {
  jwt: string;
  kind: 'direct' | 'group';
  onClose: () => void;
  onCreated: (chatId: string) => void;
  /** What else is made from here, as in the APK's «Nuevo chat». */
  others?: { onGroup: () => void; onDraft: () => void; onDebt: () => void };
}) {
  const mine = useContacts(jwt, true);
  // The phone's contacts on Lilachat join them (pending 20), like WhatsApp Web.
  const phone = usePhoneContacts(jwt);
  const groups = useMemo(() => (mine ? mergeContactGroups(mine, phone.contacts) : null), [mine, phone.contacts]);
  const { selected, toggle } = usePickedContacts(kind === 'group');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  /** The group's photo at creation (design `nuevo-grupo-info`, pending 7). */
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const crear = async () => {
    if (guardando) return;
    if (selected.length === 0) return setError('Elige con quién quieres hablar.');
    if (kind === 'group' && !name.trim()) return setError('Ponle un nombre al grupo.');

    setGuardando(true);
    setError('');
    const resultado = await api<{ chatId: string }>('/chats', {
      jwt,
      body: {
        kind,
        memberIds: selected.map((contacto) => contacto.id),
        ...(kind === 'group' ? { name: name.trim() } : {}),
      },
    });
    if (!resultado.ok) {
      setGuardando(false);
      return setError(resultado.message);
    }
    // Once the group exists; if the photo fails, the group is still made and it can be set from its info.
    if (kind === 'group' && photo) {
      const subida = await uploadGroupPhoto(jwt, resultado.data.chatId, photo);
      if (!subida.ok) console.warn('[grupo] no se pudo poner la foto:', subida.message);
    }
    setGuardando(false);
    onCreated(resultado.data.chatId);
  };

  return (
    <Overlay
      title={kind === 'group' ? 'Nuevo grupo' : 'Nuevo chat'}
      onClose={onClose}
      footer={
        <>
          <PrimaryButton testId="btn-crear-chat" onClick={() => void crear()} disabled={guardando}>
            {kind === 'group' ? (guardando && photo ? 'Creando y subiendo la foto…' : 'Crear grupo') : 'Empezar a chatear'}
          </PrimaryButton>
          <FieldError>{error}</FieldError>
        </>
      }
    >
      {kind === 'direct' ? (
        // «Tú · Envíate un mensaje» (José, 20/10), como WhatsApp: siempre el mismo chat contigo.
        <button
          type="button"
          data-testid="btn-chat-contigo"
          disabled={guardando}
          onClick={async () => {
            setGuardando(true);
            const resultado = await api<{ chatId: string }>('/chats', { jwt, body: { kind: 'yo' } });
            setGuardando(false);
            if (!resultado.ok) return setError(resultado.message);
            onCreated(resultado.data.chatId);
          }}
          className="-mx-4 mb-2 flex min-h-[56px] w-[calc(100%+2rem)] items-center gap-3 px-4 text-left hover:bg-background"
        >
          <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary">
            <UserRound size={18} />
          </span>
          <span>
            <span className="block text-sm font-semibold">Tú</span>
            <span className="block text-[12px] text-on-surface-variant">Envíate un mensaje: lo que quieras guardar, solo para ti.</span>
          </span>
        </button>
      ) : null}
      {kind === 'direct' && others ? (
        <div className="-mx-4 mb-2">
          {[
            { id: 'nuevo-grupo', label: 'Nuevo grupo', Icon: Users, run: others.onGroup },
            { id: 'nuevo-borrador', label: 'Nuevo borrador', Icon: NotebookPen, run: others.onDraft },
            { id: 'nueva-deuda', label: 'Nueva deuda', Icon: HandCoins, run: others.onDebt },
          ].map(({ id, label, Icon, run }) => (
            <button key={id} type="button" data-testid={`btn-${id}`} onClick={run} className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left text-sm font-semibold hover:bg-background">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary"><Icon size={18} /></span>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {kind === 'group' ? (
        <label className="mx-auto mb-4 flex w-fit cursor-pointer flex-col items-center gap-2">
          <span className="relative grid h-24 w-24 place-items-center overflow-hidden rounded-full bg-surface-variant text-on-surface-variant">
            {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <Camera size={30} />}
          </span>
          <span className="absolute ml-16 mt-16 grid h-8 w-8 place-items-center rounded-full border-2 border-surface bg-primary text-background"><Plus size={16} /></span>
          <span className="text-[13px] text-on-surface-variant">{photo ? 'Cambiar foto' : 'Foto del grupo'}</span>
          <input data-testid="foto-grupo-nuevo" type="file" accept="image/*" className="sr-only" onChange={(evento) => setPhoto(evento.target.files?.[0] ?? null)} />
        </label>
      ) : null}
      {kind === 'group' ? (
        <label className="mb-3 block">
          <span className="text-[12px] font-semibold text-on-surface-variant">
            Nombre del grupo <span className="text-error">*</span>
          </span>
          <input
            data-testid="nombre-grupo"
            value={name}
            onChange={(evento) => {
              setName(evento.target.value);
              setError('');
            }}
            placeholder="Familia, Viaje a Cusco…"
            aria-invalid={Boolean(error) && !name.trim()}
            className="mt-1 h-11 w-full rounded-xl border border-outline/25 bg-background px-3 text-sm outline-none focus:border-primary aria-[invalid=true]:border-error"
          />
        </label>
      ) : null}

      <ContactPicker
        groups={groups ?? []}
        selected={selected}
        onToggle={(contacto) => {
          toggle(contacto);
          setError('');
        }}
        loading={groups === null}
        multiple={kind === 'group'}
      />
      {phone.state === 'loading' ? <p data-testid="agenda-cargando" className="mt-3 text-center text-[12px] text-on-surface-variant">Buscando los contactos de tu teléfono…</p> : null}
      {phone.state === 'no-phone' ? <p data-testid="agenda-sin-telefono" className="mt-3 text-center text-[12px] text-on-surface-variant">Abre Obrix en tu teléfono para ver aquí sus contactos.</p> : null}
    </Overlay>
  );
}
