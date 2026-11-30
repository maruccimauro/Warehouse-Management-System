import { useState } from 'react';
import { useScreenContext } from '@/app/shell/useScreenContext';

// Pantallas de un documento de stock (regla de diseño de pantallas, punto 1): la inicial con
// lo fijo de todas las posiciones (F8) y la de trabajo con las notas y la grilla de
// posiciones, donde lo fijo queda en solo lectura. F3 y la contabilización vuelven a la
// inicial con lo último ingresado, como el trío de los datos maestros.
export interface DocumentScreens<THeader> {
  // En la pantalla de trabajo.
  working: boolean;
  // Valores por defecto del formulario: lo último ingresado o, al abrir, los iniciales. Al
  // pasar a la pantalla de trabajo lo ingresado es el nuevo valor por defecto, así que el aviso
  // de datos sin grabar depende solo de las notas y las posiciones.
  defaultValues: THeader;
  // F8 válido: pasa a la pantalla de trabajo con lo ingresado.
  enter: (header: THeader) => void;
  // F3 o documento contabilizado: vuelve a la pantalla inicial.
  back: () => void;
}

export function useDocumentScreens<THeader>(initial: THeader): DocumentScreens<THeader> {
  const [last, setLast] = useState<THeader>();
  const [working, setWorking] = useState(false);

  useScreenContext(working ? 'work' : 'initial');

  return {
    working,
    defaultValues: last ?? initial,
    enter: (header) => {
      setLast(header);
      setWorking(true);
    },
    back: () => {
      setWorking(false);
    },
  };
}
