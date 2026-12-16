import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { formKeyOf, quickActionRows, type CommandGroup, type ShortcutRow } from '@lilachat/shared';
import { loadPerfil } from '../../api';
import { currentSocket } from '../../useSocket';
import { ListSkeleton } from '../../ui/ListCard';
import { Overlay } from '../../ui/Overlay';
import { AppActionList } from '../../chat/commands/AppActionList';
import { AppForm } from '../../chat/commands/AppForm';
import { EphemeralAnswers } from '../../chat/commands/EphemeralAnswers';
import { spaceCommands } from '../../chat/commands/commandsApi';
import { runVisitShortcut } from '../visits/visitShortcut';
import { useAppAnswers } from '../../chat/commands/useAppAnswers';
import { useSocketTurn } from '../../socketTurn';

/**
 * The space's ⚡ (R160, design e-30; José, 23/10: it belongs to the space,
 * not only to a channel): the actions of every installed app, without entering a
 * channel, like Slack's global shortcuts. What is registered lands in the
 * channel the admin picked for its topic; the answer only I see shows here.
 * A plain header icon, like its neighbours (One UI redesign, José 15/12).
 */
export function SpaceQuickActions(props: { jwt: string; spaceId: string; spaceName: string }) {
  const { jwt, spaceId } = props;
  const [open, setOpen] = useState(false);
  const [groups, setGroups] = useState<CommandGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const scope = useMemo(() => ({ workspaceId: spaceId }), [spaceId]);
  const answers = useAppAnswers({ jwt, scope, hold: 'space' });
  const rows = useMemo(() => quickActionRows(groups ?? []), [groups]);

  const load = useCallback(async () => {
    setFailed(false);
    const result = await spaceCommands(jwt, spaceId, 'space');
    if (result.ok) setGroups(result.data.groups);
    else setFailed(true);
  }, [jwt, spaceId]);
  useEffect(() => {
    setGroups(null);
  }, [spaceId]);
  const openRef = useRef(open);
  openRef.current = open;
  // A manifest changed: the list already read is stale. With the sheet open it is
  // read again at once (José, 23/10: skeletons that never loaded).
  const socketTurn = useSocketTurn();
  useEffect(() => {
    const socket = currentSocket();
    const onAppsChanged = (frame: { workspaceId?: string }) => {
      if (frame.workspaceId !== spaceId) return;
      setGroups(null);
      if (openRef.current) void load();
    };
    socket?.on('workspace.apps.changed', onAppsChanged);
    return () => {
      socket?.off('workspace.apps.changed', onAppsChanged);
    };
  }, [spaceId, load, socketTurn]);
  // A late answer reopens the sheet: it would be lost behind a closed one.
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const fresh = answers.answers.filter((answer) => answer.state === 'answered' && !seen.current.has(answer.commandId));
    fresh.forEach((answer) => seen.current.add(answer.commandId));
    if (fresh.length) setOpen(true);
  }, [answers.answers]);

  const show = () => {
    setOpen(true);
    if (!groups) void load();
  };
  const run = (row: ShortcutRow) => void (runVisitShortcut(row, { jwt, spaceId }, answers.track) ?? answers.runAction(row));
  return (
    <>
      <button type="button" data-testid="btn-acciones-espacio" aria-label="Acciones rápidas" title="Acciones rápidas" onClick={show} className="relative grid h-9 w-9 place-items-center rounded-full text-on-surface-variant before:absolute before:-inset-x-0.5 before:-inset-y-1 before:content-[''] hover:bg-surface">
        <Zap size={18} />
      </button>
      {open ? (
        <Overlay look="sheet" title="Acciones rápidas" heading={`Acciones rápidas · ${props.spaceName}`} onClose={() => setOpen(false)} footer={<p className="text-center text-xs text-on-surface-variant">También con / en cualquier canal</p>}>
          <div data-testid="hoja-acciones-espacio" className="space-y-3">
            <p className="px-2 text-[13px] text-on-surface-variant">Sin entrar a un canal. Lo que registres llega al canal que eligió el admin.</p>
            <EphemeralAnswers answers={answers.answers} onDismiss={answers.dismiss} onOpenForm={answers.showForm} chatId="" jwt={jwt} />
            {groups === null && !failed ? <ListSkeleton testId="acciones-cargando" /> : null}
            {failed ? <button type="button" onClick={() => void load()} className="w-full rounded-[22px] bg-error/10 px-4 py-3 text-left text-[13px] text-error">No se pudieron leer las acciones. Toca para reintentar.</button> : null}
            {groups && rows.length === 0 ? <p data-testid="acciones-vacias" className="rounded-[22px] bg-surface p-4 text-[13px] text-on-surface-variant">Las apps de {props.spaceName} todavía no tienen acciones aquí. Un admin las habilita en el detalle de cada app.</p> : null}
            {rows.length ? <AppActionList rows={rows} testPrefix="accion-espacio" onPick={run} /> : null}
          </div>
        </Overlay>
      ) : null}
      {answers.openForm ? (
        <AppForm key={formKeyOf(answers.openForm)} answer={answers.openForm} personName={loadPerfil()?.name} onReadPhoto={(fileId) => answers.readPhoto(answers.openForm!.commandId, fileId)} {...(answers.openForm.row ? { onRepeat: () => answers.runAction(answers.openForm!.row!) } : {})} onSubmit={(values) => answers.submitForm(answers.openForm!, values)} onUpload={(file, stamp) => answers.uploadPhoto(answers.openForm!.commandId, file, stamp)} onPlace={(point) => answers.placeOf(answers.openForm!.commandId, point)} onRefresh={(draft) => answers.refreshForm(answers.openForm!, draft)} onPreview={(draft) => answers.previewForm(answers.openForm!, draft)} onClose={() => { setOpen(false); answers.dismiss(answers.openForm!.commandId); }} />
      ) : null}
    </>
  );
}
