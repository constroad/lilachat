import { unitsSectionOf, reportViewOf, type ChannelLinks, type FieldDocument, type RepeatSection, type SpaceClientService } from '@lilachat/shared';
import { Overlay } from '../../../ui/Overlay';
import type { ServiceAskTarget } from '../useServiceAsk';
import { DraftFailure } from './ReportDocumentWeb';
import { QueueCard } from './ReportSectionsWeb';
import { useFieldDocument } from './useFieldDocument';
import { ReportSectionFormWeb, ReportUnitsLive, useUnitsFlow, type FieldDocumentState } from './useUnitsFlow';

const PANEL_TITLE = 'Unidades';
const NO_UNITS = 'Este informe no tiene unidades.';

type PanelBodyProps = { document: FieldDocumentState; report: FieldDocument | null; units: RepeatSection | undefined; flow: ReturnType<typeof useUnitsFlow> };

/** The loading block, the failure with «Reintentar», a report without units, or the unloading queue. */
function PanelBody({ document, report, units, flow }: PanelBodyProps) {
  const { draft, actions } = document;
  if (draft === null) return <div data-testid="unidades-panel-cargando" className="h-40 animate-pulse rounded-xl bg-background" />;
  if (!draft.ok || !report) return <DraftFailure message={draft.ok ? 'No se pudo abrir el informe' : draft.message} onRetry={actions.refresh} />;
  if (!units) return <p className="py-6 text-center text-sm text-on-surface-variant">{NO_UNITS}</p>;
  return <ReportUnitsLive section={units} report={report} flow={flow} onOpen={actions.openSection} />;
}

type Props = { target: ServiceAskTarget; chatId: string; service: SpaceClientService; /** The row's type code (`reportTypeCodeOf`). */ type: string; reportId: string; links?: ChannelLinks; onClose: () => void };

/**
 * The units panel beside Portal's editor on the wide web (José 30/11: the album is sent from the web
 * too): the report's units read by the same door as the form view, with finishing a unit and sending
 * or resending its photos to the group, for every member. The editor stays open underneath.
 */
export function ReportUnitsPanelWeb({ target, chatId, service, type, reportId, links, onClose }: Props) {
  const document = useFieldDocument(target.jwt, { spaceId: target.spaceId, clientId: target.clientId, chatId, serviceId: service.id, type, reportId });
  const { actions } = document;
  const { report } = reportViewOf(document.draft, null);
  const units = unitsSectionOf(report);
  const flow = useUnitsFlow(report, units, actions, { target, chatId, serviceId: service.id });
  return (
    <Overlay title={`${PANEL_TITLE} · ${report?.title ?? service.name}`} onClose={onClose} wide>
      <div data-testid="unidades-panel" className="flex flex-col gap-3">
        <QueueCard saves={document.saves} offline={document.offline} onFix={(save) => actions.openSection(save.path)} onDiscard={(save) => void actions.discard(save.clientKey)} />
        <PanelBody document={document} report={report} units={units} flow={flow} />
      </div>
      {flow.layer}
      <ReportSectionFormWeb document={document} target={target} serviceId={service.id} links={links} />
    </Overlay>
  );
}
