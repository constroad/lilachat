import { createContext, useContext } from 'react';
import type { CardContext } from '@lilachat/shared';
import type { ThreadLane } from '../hilos/threadLane';

/**
 * Runs a row's line, with the `seq` of its card when it is stored and what a form shows of that card (design gst-02);
 * `label`: the words of the button that ran it. `null` where its answer could not be shown (a secret or read-only chat).
 */
export type CardCommand = (line: string, seq?: number, context?: CardContext, label?: string) => void;

export const CardCommandContext = createContext<CardCommand | null>(null);

export const useCardCommand = () => useContext(CardCommandContext);

/** A row with a `lane` opens its card's thread in that lane (José 23/12); `null` where the card has no thread to open. */
export const CardLaneContext = createContext<((lane: ThreadLane) => void) | null>(null);

/** Opens the order of a card's message in «Servicios»; `null` outside a client's channel. */
export const OrderCardContext = createContext<((seq: number) => void) | null>(null);

/** An action's `open: { route: 'service' }` (agentes, 20/11): opens that service in «Servicios», no round trip to the bot. `null` outside a client's channel. */
/** `reportId`: an «INFORME» card (José 25/11) opens that report on the service's Informes. */
export const OpenServiceContext = createContext<((serviceId: string, reportId?: string) => void) | null>(null);
/** Whether I see money in this client's channel (a space admin): a money report's card opens only for them (José 25/11). */
export const SeesMoneyContext = createContext(false);
