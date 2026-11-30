import type { Operation } from './movementApi';

// Posición de una operación a revertir (ADR-013): una fila por posición, no por línea. En una
// transferencia la posición tiene dos líneas (salida del origen y entrada en el destino) que se
// revierten juntas por la misma cantidad, así que se muestran como una sola fila con las dos
// ubicaciones; en un ajuste o una carga inicial, una línea y una ubicación.
export interface ReversalPosition {
  itemNumber: number;
  productId: number;
  sku: string;
  productName: string;
  // Ubicación de la línea, o de origen y destino en una transferencia.
  location: string;
  fromLocation: string;
  toLocation: string;
  original: number;
  reversed: number;
  // Saldo revertible: lo original menos lo ya revertido.
  net: number;
}

export function reversalPositions(operation: Operation): ReversalPosition[] {
  const byItem = new Map<number, ReversalPosition>();

  for (const line of operation.movements) {
    const current = byItem.get(line.item_number);
    const code = line.location_code ?? String(line.location_id);

    if (current === undefined) {
      byItem.set(line.item_number, {
        itemNumber: line.item_number,
        productId: line.product_id,
        sku: line.sku ?? String(line.product_id),
        productName: line.product_name ?? '',
        location: code,
        fromLocation: line.direction === 'out' ? code : '',
        toLocation: line.direction === 'in' ? code : '',
        original: Math.abs(line.delta),
        reversed: line.quantity_reversed,
        net: line.quantity_net,
      });
    } else if (line.direction === 'out') {
      current.fromLocation = code;
    } else {
      current.toLocation = code;
    }
  }

  return [...byItem.values()].sort((left, right) => left.itemNumber - right.itemNumber);
}

// La operación tiene saldo para revertir en alguna posición.
export function hasReversibleBalance(positions: readonly ReversalPosition[]): boolean {
  return positions.some((position) => position.net > 0);
}
