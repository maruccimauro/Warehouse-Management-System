<?php

namespace App\Modules\Warehouse\Contracts;

/**
 * Consulta de stock físico que necesitan las bajas lógicas de la estructura
 * del depósito (REG-015). La define Warehouse y la implementa Inventory, dueño
 * de la tabla stocks: Warehouse es el módulo base y no depende de Inventory
 * (ADR-001), y los modelos de Inventory no se usan fuera de él
 * (ModuleBoundariesTest).
 *
 * Responde sin bloquear las existencias. Quien la llama ya tiene el bloqueo
 * que la excluye de los movimientos concurrentes (ADR-003): la fila del
 * depósito con FOR NO KEY UPDATE, que espera al FOR SHARE de toda operación
 * (nivel 0), o la de la ubicación con FOR UPDATE, que espera al FOR SHARE o
 * FOR NO KEY UPDATE de todo movimiento sobre ella (nivel 3). En READ
 * COMMITTED, la consulta posterior a ese bloqueo ve lo que esas operaciones
 * confirmaron.
 */
interface StockPresence
{
    /**
     * Si alguna existencia del depósito tiene stock físico.
     */
    public function inWarehouse(int $warehouseId): bool;

    /**
     * Si alguna existencia de la ubicación tiene stock físico.
     */
    public function inLocation(int $locationId): bool;
}
