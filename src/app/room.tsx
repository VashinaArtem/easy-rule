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
  /** Extra content of the "Understand" tab (diagnostic layers). */
  understand: HTMLElement | null;
  /** Content of the "Explore" tab. */
  explore: HTMLElement | null;
  sheet: SheetTab | null;
  setSheet: (tab: SheetTab | null) => void;
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
}

export const RoomContext = createContext<RoomSlots | null>(null);

export function useRoom(): RoomSlots {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used inside a hall room');
  return ctx;
}

/** Renders children into one of the room's slots, if the room provides it. */
export function RoomSlot({ slot, children }: { slot: 'rule' | 'hint' | 'understand' | 'explore'; children: ReactNode }) {
  const ctx = useContext(RoomContext);
  const el = ctx?.[slot];
  return el ? createPortal(children, el) : null;
}
