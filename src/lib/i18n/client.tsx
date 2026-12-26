"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { dictionary, type Locale } from "./index";

const LocaleContext = createContext<Locale>("vi");

export function LocaleProvider({ value, children }: { value: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useI18n() {
  const locale = useContext(LocaleContext);
  return useMemo(() => dictionary(locale), [locale]);
}
