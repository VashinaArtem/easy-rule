import type { ButtonHTMLAttributes } from 'react';
import { useRoom } from '../app/room';

const play = 'M7 4 20 12 7 20Z';
const pause = 'M8 5v14M16 5v14';
const next = 'M4 5l8 7-8 7M13 5l8 7-8 7';
const paths: Record<string, string> = {
  growth: 'M4 4v6h6M4 10a8.3 8.3 0 1 1 1 8',
  newton: 'M12 4v16M4 12h16',
  lorenz: 'M12 12C-1 -5 -1 15 7 14c-6 7 3 8 5-2Zm0 0C25 -5 25 15 17 14c6 7-3 8-5-2Z',
  caustics: 'M8 3Q1 12 3 15a5.5 5.5 0 0 0 10-1Q13 10 8 3ZM16 8q9 10 1 12l-2-.5',
  penrose: 'M3 12 12 3l9 9-9 9ZM3 12h18M12 3v18',
  fluid: 'M3 5h18v4H3ZM4 9v10m4-10v10m4-10v10m4-10v10m4-10v10',
  e8: 'M12 2l9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10',
  gyroid: 'M2 9l10-6 10 6-10 6ZM3 15l9 6 9-6',
  fourier: 'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1ZM14 6l4 4',
};

export function WorkAction({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { children: string }) {
  const { exhibit } = useRoom();
  const pressed = props['aria-pressed'];
  const toggle = ['boy', 'julia', 'lissajous', 'modular', 'slices-4d'].includes(exhibit.id);
  const path = toggle ? (pressed ? pause : play)
    : exhibit.id === 'fourier' && pressed ? 'M5 5l14 14M19 5 5 19' : paths[exhibit.id] ?? next;
  return (
    <button type="button" className="hbtn hbtn--primary" {...props} aria-label={children} title={children}>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  );
}
