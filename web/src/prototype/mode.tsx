import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isDemoMode } from '../api';

export type PrototypeMode = 'demo' | 'live';

interface ModeValue {
  mode: PrototypeMode;
  canLive: boolean;
  setMode: (mode: PrototypeMode) => void;
}

const KEY = 'lfk-prototype-mode';
const ModeContext = createContext<ModeValue | null>(null);

export function PrototypeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<PrototypeMode>(() => {
    if (isDemoMode) return 'demo';
    const saved = localStorage.getItem(KEY);
    return saved === 'live' ? 'live' : 'demo';
  });

  useEffect(() => {
    localStorage.setItem(KEY, mode);
  }, [mode]);

  const value = useMemo<ModeValue>(
    () => ({
      mode,
      canLive: !isDemoMode,
      setMode: (next) => setModeState(isDemoMode ? 'demo' : next),
    }),
    [mode],
  );

  return <ModeContext.Provider value={value}>{children}</ModeContext.Provider>;
}

export function usePrototypeMode(): ModeValue {
  const value = useContext(ModeContext);
  if (!value) throw new Error('usePrototypeMode вне PrototypeModeProvider');
  return value;
}
