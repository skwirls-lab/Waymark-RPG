import { useEffect, useState } from 'react';
import { call, watchDoc } from './campaigns';

/** A roll the game is waiting on a player for. */
export interface PendingRoll {
  kind: 'save' | 'strength-save' | 'damage' | 'initiative' | 'ability' | 'corruption';
  characterId: string;
  sides: 4 | 6 | 8 | 10 | 12 | 20;
  label: string;
}

export interface PlayState {
  pending: PendingRoll | null;
  suggestions: string[];
}
const IDLE: PlayState = { pending: null, suggestions: [] };

export function usePlayState(campaignId: string): PlayState {
  const [state, setState] = useState<PlayState>(IDLE);
  useEffect(
    () =>
      watchDoc<Partial<PlayState>>(`campaigns/${campaignId}/shared/play`, (found) =>
        setState({ ...IDLE, ...found }),
      ),
    [campaignId],
  );
  return state;
}

export const sayToWarden = (campaignId: string, text: string) =>
  call<{ ok: true }>('wardenTurn', { campaignId, text });
/** Asks the Warden to open the scene, before anyone has said anything. */
export const openScene = (campaignId: string) =>
  call<{ ok: true }>('wardenTurn', { campaignId, open: true });
export const rollForWarden = (campaignId: string, roll: number) =>
  call<{ ok: true }>('wardenTurn', { campaignId, roll });
export const setAiWarden = (campaignId: string, on: boolean) =>
  call<{ aiWarden: boolean }>('setAiWarden', { campaignId, on });
