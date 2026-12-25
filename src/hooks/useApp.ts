import { createContext, useContext } from "react";
import type { Settings } from "../utils/postureClassifier";
export const AppContext = createContext<{
  settings: Settings;
  setSettings: (config: Settings) => void;
  user: string | null;
  setUser: (name: string | null) => void;
  openSettings: () => void;
}>(null);
export const useApp = () => useContext(AppContext);
