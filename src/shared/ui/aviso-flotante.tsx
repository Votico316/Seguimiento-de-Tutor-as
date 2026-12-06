"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Contexto = (texto: string) => void;
const AvisoContexto = createContext<Contexto>(() => {});

/** Aviso flotante de confirmación (toast del prototipo). */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [texto, setTexto] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mostrar = useCallback((t: string) => {
    setTexto(t);
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setTexto(null), 3200);
  }, []);
  return (
    <AvisoContexto.Provider value={mostrar}>
      {children}
      <div
        role="status"
        aria-live="polite"
        hidden={!texto}
        className="fixed right-[22px] bottom-[22px] z-20 max-w-[calc(100%-44px)] rounded-xl bg-dark px-[17px] py-[13px] text-sm text-white shadow-[0_8px_21px_#1f264e40]"
      >
        {texto}
      </div>
    </AvisoContexto.Provider>
  );
}

export function useAviso() {
  return useContext(AvisoContexto);
}
