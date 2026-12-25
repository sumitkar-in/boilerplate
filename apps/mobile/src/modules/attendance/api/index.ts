import { apiFetch } from '../../../core/api-client';

export type Punch = { id: string; punchedAt: string };

export const myPunches = () => apiFetch<Punch[]>('/attendance/me/punches');
/** The server takes the time; a door code is only needed where the company asks for one. */
export const punch = (code: string) =>
  apiFetch<Punch>('/attendance/me/punches', {
    method: 'POST',
    body: code ? { source: 'qr', code } : { source: 'mobile' },
  });
