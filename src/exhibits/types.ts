import type { ComponentType } from 'react';
import type { Text } from '../i18n/lang';

export type HallId = 'infinity' | 'chaos' | 'harmony' | 'space' | 'flows';

export interface Hall {
  id: HallId;
  numeral: string;
  title: Text;
  lead: Text;
}

export interface ArtworkProps {
  reducedMotion: boolean;
}

interface ExhibitBase {
  id: string;
  hall: HallId;
  title: Text;
  /** Short line shown in lists and on cards. */
  gist: Text;
}

export interface OpenExhibit extends ExhibitBase {
  status: 'open';
  author: Text;
  year: string;
  /** The rule itself, typeset as a formula on the wall label. Works with a live formula render their own. */
  rule: string;
  note: Text[];
  howTo: Text;
  load: () => Promise<{ default: ComponentType<ArtworkProps> }>;
}

export interface UpcomingExhibit extends ExhibitBase {
  status: 'soon';
}

export type Exhibit = OpenExhibit | UpcomingExhibit;
