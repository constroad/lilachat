import { cancelStickerLinkFlow, closeStickerLinkFlow, cutAndOpenEditor, hideStickerLinkSheet, useStickerLinkFlow } from './stickerLinkStore';
import { LinkPreparingSheet } from './LinkPreparingSheet';
import { LinkTrimScreen } from './LinkTrimScreen';

/**
 * Mounted once at the root, next to the GIF editor's host: the sticker from a
 * link (José 06/12) over any screen. «Preparando» (sl-04) while the server
 * works, «Recortar» (sl-07) when the preview is ready.
 */
export function StickerLinkHost() {
  const flow = useStickerLinkFlow();
  if (flow.kind === 'idle') return null;
  if (flow.kind === 'trimming') return <LinkTrimScreen key={flow.job.id} preview={flow.job.preview!} startHintMs={flow.ask.source.startHintMs} onBack={closeStickerLinkFlow} onNext={cutAndOpenEditor} />;
  const visible = flow.kind === 'failed' || !flow.hidden;
  return <LinkPreparingSheet visible={visible} label={flow.ask.source.label} job={flow.job} error={flow.kind === 'failed' ? flow.message : null} onHide={hideStickerLinkSheet} onCancel={cancelStickerLinkFlow} />;
}
