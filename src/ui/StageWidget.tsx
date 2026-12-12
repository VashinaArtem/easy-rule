import type { ReactNode } from 'react';
import { RoomSlot } from '../app/room';

interface StageWidgetProps {
  /** Section title inside the unified right-side Controls panel. */
  title: string;
  /** Optional subtle caption under the widget content. */
  caption?: ReactNode;
  children: ReactNode;
}

/**
 * Places an exhibit's primary interactive widget (map, pad, pigment swatches,
 * landmarks, 4D slice slider) at the top of the unified collapsible Controls panel.
 */
export function StageWidget({ title, caption, children }: StageWidgetProps) {
  return (
    <RoomSlot slot="dock">
      <div className="dock-section">
        <div className="dock-section__title">{title}</div>
        <div className="dock-section__body">{children}</div>
        {caption ? <div className="dock-section__caption">{caption}</div> : null}
      </div>
    </RoomSlot>
  );
}
