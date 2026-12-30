import { useState } from 'react';
import { Check, ChevronDown, MapPinOff, Pencil, Plus } from 'lucide-react';
import { stageChipsOf, stageEmptyNoteOf, tramoChoicesOf, workMapStageFilter, workMapTramoFilter, ALL_TRAMOS, TRAMO_TEXTS, type WorkMap, type WorkMapFilter } from '@lilachat/shared';
import { useDismiss } from './MapMoreMenu';

type PickerProps = { map: WorkMap; filter: WorkMapFilter; onFilter: (filter: WorkMapFilter) => void };

const PILL = 'pointer-events-auto flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold shadow-md';

/** Whether the map has a stage chip or a tramo select to show (Portal: 2 stages, or 2 tramos, or more). */
export const hasStagePickers = (map: WorkMap, filter: WorkMapFilter): boolean => stageChipsOf(map, filter).length > 0 || tramoChoicesOf(map, filter).length > 0;
/** On a phone the chips and the select do not fit one row beside «Capas»: the select goes down a row. */
export const splitsStagePickers = (map: WorkMap, filter: WorkMapFilter): boolean => stageChipsOf(map, filter).length > 0 && tramoChoicesOf(map, filter).length > 0;

/** José 30/12: «Editar» the picked tramo beside the select, «+ Nuevo tramo» last in its list. */
export type TramoTools = { onEdit?: (streetId: string) => void; onAdd?: () => void };

/** «Todos los tramos ▾»: the tramos of the stage in focus, in a list that opens (Portal's `MapTramoSelect`). */
export function MapTramoSelect(props: PickerProps & TramoTools) {
  const [open, setOpen] = useState(false);
  const holder = useDismiss(open, () => setOpen(false));
  const choices = tramoChoicesOf(props.map, props.filter);
  if (!choices.length) return null;
  const picked = choices.find((choice) => choice.selected && choice.id);
  const pick = (id: string) => {
    setOpen(false);
    props.onFilter(workMapTramoFilter(props.filter, id));
  };
  return (
    <div ref={holder} className="pointer-events-auto relative flex shrink-0 items-center gap-2">
      <button type="button" data-testid="mapa-tramo" aria-haspopup="listbox" aria-expanded={open} aria-label={`Tramo: ${picked?.label ?? ALL_TRAMOS}`} onClick={() => setOpen((shown) => !shown)} className={`${PILL} w-40 justify-between bg-surface hover:bg-background ${picked ? 'border-primary/50 text-primary' : 'border-outline/15 text-on-surface'}`}>
        <span className="min-w-0 truncate">{picked?.label ?? ALL_TRAMOS}</span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul role="listbox" data-testid="mapa-tramo-lista" className="absolute left-0 top-full z-30 mt-1 max-h-72 w-max min-w-full max-w-[300px] overflow-y-auto rounded-xl border border-outline/15 bg-surface p-1.5 shadow-lg">
          {choices.map((choice) => (
            <li key={choice.id || 'todos'} role="option" aria-selected={choice.selected}>
              <button type="button" data-testid={`mapa-tramo-${choice.id || 'todos'}`} onClick={() => pick(choice.id)} className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-semibold hover:bg-background ${choice.selected ? 'text-primary' : 'text-on-surface'}`}>
                <span className="min-w-0 flex-1">{choice.label}</span>
                {choice.selected ? <Check size={14} className="shrink-0" /> : null}
              </button>
            </li>
          ))}
          {props.onAdd ? (
            <li>
              <button type="button" data-testid="mapa-tramo-nuevo" onClick={() => { setOpen(false); props.onAdd?.(); }} className="flex min-h-10 w-full items-center gap-2 rounded-lg border-t border-outline/15 px-3 py-2 text-left text-[13px] font-semibold text-primary hover:bg-background"><Plus size={14} className="shrink-0" />{TRAMO_TEXTS.add}</button>
            </li>
          ) : null}
        </ul>
      ) : null}
      {picked && props.onEdit ? (
        <button type="button" data-testid="mapa-tramo-editar" aria-label={`${TRAMO_TEXTS.edit} ${picked.label}`} onClick={() => props.onEdit?.(picked.id)} className={`${PILL} border-outline/15 bg-surface text-on-surface hover:bg-background`}><Pencil size={14} className="text-primary" />{TRAMO_TEXTS.edit}</button>
      ) : null}
    </div>
  );
}

/**
 * The stage chips and the tramo select over the map (José 30/12, as Portal's client link): «Todas» and each
 * stage in a radio group, the picked one in the brand colour; the row slides sideways on a phone.
 */
export function MapStagePickers(props: PickerProps & TramoTools & { /** False on a phone with chips: the select goes down a row. */ withTramo?: boolean; /** «+ Etapa» (José 30/12): the stages' panel, to create, rename or delete one. */ onAddStage?: () => void }) {
  const chips = stageChipsOf(props.map, props.filter);
  return (
    // The chips slide; the tramo list hangs outside the sliding row, or the row would clip it.
    <div className="pointer-events-none flex min-w-0 items-center gap-2">
      {chips.length ? (
        <div role="radiogroup" aria-label="Etapas" className="pointer-events-auto flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {chips.map((chip) => (
            <button key={chip.id || 'todas'} type="button" role="radio" aria-checked={chip.selected} data-testid={`capas-etapa-${chip.id || 'todas'}`} onClick={() => props.onFilter(workMapStageFilter(props.map, props.filter, chip.id))} className={`${PILL} ${chip.selected ? 'border-primary bg-primary text-on-primary' : 'border-outline/15 bg-surface text-on-surface hover:bg-background'}`}>{chip.label}</button>
          ))}
        </div>
      ) : null}
      {props.onAddStage ? <button type="button" data-testid="mapa-etapa-nueva" aria-label="Etapas: nueva, renombrar o borrar" onClick={props.onAddStage} className={`${PILL} border-dashed border-primary/50 bg-surface text-primary hover:bg-background`}><Plus size={15} />{TRAMO_TEXTS.addStage}</button> : null}
      {props.withTramo === false ? null : <MapTramoSelect map={props.map} filter={props.filter} onFilter={props.onFilter} onEdit={props.onEdit} onAdd={props.onAdd} />}
    </div>
  );
}

/** Portal's `MapStageEmptyNote`: the picked stage has no tramo on the map yet. */
export function MapStageEmptyNote(props: { map: WorkMap; filter: WorkMapFilter }) {
  const note = stageEmptyNoteOf(props.map, props.filter);
  if (!note) return null;
  return (
    <p data-testid="mapa-etapa-vacia" className="pointer-events-auto flex w-fit items-center gap-2 rounded-xl border border-outline/15 bg-surface px-3 py-2 text-[13px] font-medium text-on-surface shadow-md">
      <MapPinOff size={15} className="shrink-0 text-on-surface-variant" />{note}
    </p>
  );
}
