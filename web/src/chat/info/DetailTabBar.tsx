import { CHAT_DETAIL_TAB_LABEL, type ChatDetailTab } from '@lilachat/shared';
import { SegmentedTabs } from '../../ui/SegmentedTabs';

/**
 * The tabs under the chat's identity (pending 69, design `r151-detalle-grupo`), dressed as the prototype's `.seg`.
 * The app's detail uses them too (pending 99, design c-04), with its own labels.
 */
export function DetailTabBar<K extends string = ChatDetailTab>(props: { tabs: readonly K[]; active: K; onChange: (tab: K) => void; labelOf?: (tab: K) => string }) {
  return <SegmentedTabs testId="pestanas-detalle" segments={props.tabs.map((tab) => ({ key: tab, label: props.labelOf ? props.labelOf(tab) : CHAT_DETAIL_TAB_LABEL[tab as ChatDetailTab], testId: `pestana-detalle-${tab}` }))} active={props.active} onChange={props.onChange} />;
}
