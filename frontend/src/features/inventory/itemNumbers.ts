// Posiciones de un documento de stock: se numeran de diez en diez (0010, 0020, 0030) y así se
// guardan, para insertar una entre dos sin renumerar y que la pantalla, los mensajes, los
// listados y la reversión muestren siempre el mismo número (regla de diseño de pantallas,
// punto 5). El backend numera igual (StockLedger::itemNumber).
const itemStep = 10;

// Número de la posición en el lugar index (desde 0) de la grilla.
export function itemNumberAt(index: number): number {
  return (index + 1) * itemStep;
}

// Lugar en la grilla de la posición de un mensaje del servidor; undefined si no es un número
// de posición.
export function indexOfItem(item: unknown): number | undefined {
  return typeof item === 'number' && Number.isInteger(item) && item >= itemStep && item % itemStep === 0 ? item / itemStep - 1 : undefined;
}

// La posición como se muestra: 0010.
export function formatItemNumber(item: number): string {
  return String(item).padStart(4, '0');
}
