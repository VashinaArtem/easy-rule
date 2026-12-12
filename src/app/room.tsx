import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { OpenExhibit } from '../exhibits/types';

export type SheetTab = 'understand' | 'explore';

export interface RoomSlots {
  exhibit: OpenExhibit;
  /** Where the live formula goes on the wall label. */
  rule: HTMLElement | null;
  /** One-line hint under the formula. */
  hint: HTMLElement | null;
  /** Extra diagnostic info inside the "About" sheet. */
  understand: HTMLElement | null;
  /** Interactive controls rendered inside the collapsible right-side Controls dock. */
  explore: HTMLElement | null;
  /** Primary interactive widget rendered at the top of the right-side Controls dock. */
  dock: HTMLElement | null;
  sheet: SheetTab | null;
  setSheet: (tab: SheetTab | null) => void;
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
  dockOpen: boolean;
  setDockOpen: (open: boolean) => void;
}

export const RoomContext = createContext<RoomSlots | null>(null);

export function useRoom(): RoomSlots {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used inside a hall room');
  return ctx;
}

/** Renders children into one of the room's slots, if the room provides it. */
export function RoomSlot({
  slot,
  children,
}: {
  slot: 'rule' | 'hint' | 'understand' | 'explore' | 'dock';
  children: ReactNode;
}) {
  const ctx = useContext(RoomContext);
  const el = ctx?.[slot];
  return el ? createPortal(children, el) : null;
}
