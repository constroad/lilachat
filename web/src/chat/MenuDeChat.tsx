import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Archive, ArchiveRestore, Bell, BellOff, ChevronDown, ListPlus, LogOut, MessageCircle, MessageSquareDot, Pin, PinOff, Trash2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { DEBT_DELETE_WARNING } from '@lilachat/shared';
import { Overlay } from '../ui/Overlay';
import { chatMenuOptions, type ChatAction } from './menuDelChat';
import type { ChatSummary } from './types';
import { MenuRoot } from '../ui/MenuRoot';

/**
 * El menú de una fila de la lista (W3a, diseño `w3-web-lista.png`): la flecha
 * aparece al pasar el mouse o con el foco, como en los mensajes. Eliminar y
 * salir se confirman: no se deshacen.
 */
const ICONOS: Record<ChatAction, LucideIcon> = {
  archivar: Archive,
  desarchivar: ArchiveRestore,
  silenciar: BellOff,
  reactivar: Bell,
  fijar: Pin,
  desfijar: PinOff,
  lista: ListPlus,
  leido: MessageCircle,
  'no-leido': MessageSquareDot,
  salir: LogOut,
  eliminar: Trash2,
};

export function MenuDeChat({ chat, onAccion }: { chat: ChatSummary; onAccion: (chat: ChatSummary, accion: ChatAction) => void }) {
  const [confirmando, setConfirmando] = useState<ChatAction | null>(null);
  const options = chatMenuOptions(chat);
  return (
    <>
      <MenuRoot modal={false}>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            data-testid={`menu-chat-${chat.id}`}
            aria-label="Opciones del chat"
            className="grid h-7 w-7 place-items-center rounded-full bg-surface/80 text-on-surface-variant opacity-0 transition-opacity hover:bg-background focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
          >
            <ChevronDown size={16} />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            onCloseAutoFocus={(evento) => evento.preventDefault()}
            className="z-40 min-w-[230px] rounded-xl border border-outline/15 bg-surface p-1 shadow-lg"
          >
            {options.map((option) => {
              const Icono = ICONOS[option.accion];
              return (
                <div key={option.accion}>
                  {option.peligro ? <DropdownMenu.Separator className="my-1 h-px bg-outline/15" /> : null}
                  <DropdownMenu.Item
                    data-testid={`accion-chat-${option.accion}`}
                    onSelect={() => (option.peligro ? setConfirmando(option.accion) : onAccion(chat, option.accion))}
                    className={`flex min-h-[40px] cursor-pointer select-none items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-background ${option.peligro ? 'text-error' : ''}`}
                  >
                    <Icono size={16} className="shrink-0" />
                    {option.etiqueta}
                  </DropdownMenu.Item>
                </div>
              );
            })}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </MenuRoot>
      {confirmando ? (
        <ConfirmChatAction
          chat={chat}
          accion={confirmando}
          onConfirmar={() => {
            setConfirmando(null);
            onAccion(chat, confirmando);
          }}
          onCerrar={() => setConfirmando(null)}
        />
      ) : null}
    </>
  );
}

/** What is deleted, in the words of each chat: a debt, my own notes or a conversation. */
function deleteWords(chat: ChatSummary, name: string): { title: string; text: string } {
  if (chat.debtId) return { title: `¿Eliminar «${name}»?`, text: DEBT_DELETE_WARNING };
  if (chat.kind === 'notas') return { title: `¿Eliminar el borrador ${name}?`, text: 'Sale de tu lista en este navegador y en tu teléfono, con lo que guardaste en él.' };
  return { title: `¿Eliminar el chat con ${name}?`, text: 'Sale de tu lista en este navegador y en tu teléfono. A la otra persona no le cambia nada; si vuelve a escribir, el chat reaparece.' };
}

/** Lo que no se deshace, dicho antes: qué pasa y qué no. */
export function ConfirmChatAction(props: { chat: ChatSummary; accion: ChatAction; onConfirmar: () => void; onCerrar: () => void }) {
  const nombre = props.chat.name ?? props.chat.phone ?? 'esta conversación';
  const salir = props.accion === 'salir';
  const words = salir ? { title: `¿Salir de ${nombre}?`, text: 'Dejas de recibir sus mensajes. El chat queda en tu lista y lo puedes eliminar después.' } : deleteWords(props.chat, nombre);
  return (
    <Overlay
      title={words.title}
      onClose={props.onCerrar}
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={props.onCerrar} className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-outline/25 text-sm font-semibold hover:bg-background">
            Cancelar
          </button>
          <button type="button" data-testid="btn-confirmar-accion-chat" onClick={props.onConfirmar} className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-error text-sm font-semibold text-white">
            {salir ? 'Salir' : 'Eliminar'}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-6 text-on-surface-variant">
        {words.text}
      </p>
    </Overlay>
  );
}
