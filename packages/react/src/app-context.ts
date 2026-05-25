import React from 'react';
import type { AppEngine } from 'mythik';
import type { MythikInstance } from 'mythik';
import type { SpecStore } from 'mythik';
import type { SpecRuntime } from 'mythik';
import type { ReactRevealConfig } from './reveal/types.js';

export interface AppContextValue {
  appEngine: AppEngine;
  svc: MythikInstance;
  specStore: SpecStore;
  fetcher?: (url: string, options?: RequestInit) => Promise<Response>;
  urlResolver?: (url: string) => string;
  onSpecRuntimeMount?: (runtime: SpecRuntime | null) => void;
  reveal?: ReactRevealConfig;
}

export const AppContext = React.createContext<AppContextValue | null>(null);

export function useAppContext(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside <MythikApp>');
  return ctx;
}
