import { useRef, useState } from 'react';
import { Camera, Check, Pencil, X } from 'lucide-react';
import { MAX_NOMBRE_DE_GRUPO } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { ChannelTile } from '../../ui/ChannelTile';
import type { ChatSummary } from '../types';

/** The prototype's `info` head; the channel's tile (`ChannelTile`, `info`) is as big. */
const PICTURE_PX = 92;

/** Foto grande, nombre (editable si se puede) y la línea de abajo (W3b). */
export function IdentidadDelChat(props: {
  chat: ChatSummary;
  nombre: string;
  foto?: string;
  subtitulo: string;
  puedeEditar: boolean;
  onRenombrar: (nombre: string) => Promise<boolean>;
  onCambiarFoto: (archivo: File) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState(props.nombre);
  const archivo = useRef<HTMLInputElement>(null);
  const guardar = async () => {
    if (await props.onRenombrar(borrador)) setEditando(false);
  };
  return (
    <section className="flex flex-col items-center pb-2.5 pt-5">
      <div className="relative">
        {props.chat.channel && !props.foto ? <ChannelTile name={props.nombre} isPrivate={props.chat.channel.visibility === 'private'} size="info" /> : <Avatar name={props.nombre} kind={props.chat.kind} foto={props.foto} size={PICTURE_PX} />}
        {props.puedeEditar ? (
          <>
            <button type="button" data-testid="btn-cambiar-foto" aria-label="Cambiar la foto" onClick={() => archivo.current?.click()} className="absolute -bottom-1.5 -right-1.5 grid h-9 w-9 place-items-center rounded-full bg-badge text-on-badge ring-[3px] ring-list before:absolute before:-inset-1 before:content-['']">
              <Camera size={17} />
            </button>
            <input
              ref={archivo}
              type="file"
              accept="image/*"
              hidden
              data-testid="input-foto-del-chat"
              onChange={(evento) => {
                const elegido = evento.target.files?.[0];
                if (elegido) props.onCambiarFoto(elegido);
                evento.target.value = '';
              }}
            />
          </>
        ) : null}
      </div>
      {editando ? (
        <div className="mt-3.5 flex w-full items-center gap-1">
          <input
            data-testid="input-nombre-del-chat"
            autoFocus
            value={borrador}
            maxLength={MAX_NOMBRE_DE_GRUPO}
            onChange={(evento) => setBorrador(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter') void guardar();
              if (evento.key === 'Escape') setEditando(false);
            }}
            className="h-12 min-w-0 flex-1 rounded-3xl border border-primary bg-surface px-4 text-base outline-none"
          />
          <button type="button" data-testid="btn-guardar-nombre" aria-label="Guardar el nombre" onClick={() => void guardar()} className="grid h-11 w-11 place-items-center rounded-full text-primary hover:bg-primary/10">
            <Check size={20} />
          </button>
          <button type="button" aria-label="Cancelar" onClick={() => setEditando(false)} className="grid h-11 w-11 place-items-center rounded-full text-on-surface-variant hover:bg-surface">
            <X size={20} />
          </button>
        </div>
      ) : (
        <div className="mt-3.5 flex max-w-full items-center gap-1">
          {props.puedeEditar ? <span aria-hidden className="w-11 shrink-0" /> : null}
          <h3 data-testid="nombre-en-info" className="min-w-0 break-words text-center text-2xl font-extrabold tracking-tight">
            {props.nombre}
          </h3>
          {props.puedeEditar ? (
            <button
              type="button"
              data-testid="btn-editar-nombre"
              aria-label="Cambiar el nombre"
              onClick={() => {
                setBorrador(props.nombre);
                setEditando(true);
              }}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface"
            >
              <Pencil size={18} />
            </button>
          ) : null}
        </div>
      )}
      <p className="mt-0.5 text-center text-[15px] text-on-surface-variant">{props.subtitulo}</p>
    </section>
  );
}
