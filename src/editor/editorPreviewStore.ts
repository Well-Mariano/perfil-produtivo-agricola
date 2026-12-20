import { useSyncExternalStore } from 'react';
import type { DashboardTab } from '../components/dashboard/CultureDashboardCore';

interface EditorPreviewState {
  tab: DashboardTab;
  cropId: string;
}

let state: EditorPreviewState = {
  tab: 'visao-geral',
  cropId: '',
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setEditorPreviewTab(tab: DashboardTab): void {
  if (state.tab === tab) return;
  state = { ...state, tab };
  emit();
}

export function setEditorPreviewCropId(cropId: string): void {
  if (state.cropId === cropId) return;
  state = { ...state, cropId };
  emit();
}

export function useEditorPreviewState(): EditorPreviewState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state
  );
}
