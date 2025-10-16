import { servicioApi } from '@/lib/api';
import { createContext, useContext, type ReactNode, useState, useEffect } from 'react';

type EstadoSistema = 'en_linea' | 'desconectado' | 'verificando';

interface AppContextType {
  estadoSistema: EstadoSistema;
  setEstadoSistema: (estado: EstadoSistema) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [estadoSistema, setEstadoSistema] = useState<EstadoSistema>('verificando');

  // You can add any side effects or initialization logic here
  useEffect(() => {
    const verificarSistema = async () => {
      const estaEnLinea = await servicioApi.verificarSalud();
      setEstadoSistema(estaEnLinea ? "en_linea" : "desconectado");
    };

    verificarSistema();
    const intervalo = setInterval(verificarSistema, 30000);
    return () => clearInterval(intervalo);
  }, []);

  return (
    <AppContext.Provider value={{ estadoSistema, setEstadoSistema }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}