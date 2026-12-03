<?php

use App\Modules\Inventory\Http\Controllers\AdjustmentController;
use App\Modules\Inventory\Http\Controllers\InitialLoadController;
use App\Modules\Inventory\Http\Controllers\InventoryOperationController;
use App\Modules\Inventory\Http\Controllers\OperationReversalController;
use App\Modules\Inventory\Http\Controllers\StockBlockController;
use App\Modules\Inventory\Http\Controllers\StockController;
use App\Modules\Inventory\Http\Controllers\StockMovementController;
use App\Modules\Inventory\Http\Controllers\TransferController;
use App\Shared\Http\Idempotency\Idempotency;
use Illuminate\Support\Facades\Route;

// Identificadores BIGINT: un valor no numérico o fuera de rango responde 404
// en lugar de un error de conversión de PostgreSQL.
$id = '[1-9][0-9]{0,17}';

Route::middleware('auth:sanctum')->prefix('/inventory')->name('inventory.')->group(function () use ($id) {
    Route::get('/adjustments', [AdjustmentController::class, 'index'])->name('adjustments.index');
    Route::get('/adjustment-items', [AdjustmentController::class, 'items'])->name('adjustment-items.index');
    Route::get('/adjustments/{adjustment}', [AdjustmentController::class, 'show'])->where('adjustment', $id)->name('adjustments.show');
    Route::get('/blocks', [StockBlockController::class, 'index'])->name('blocks.index');
    Route::get('/movements', [StockMovementController::class, 'index'])->name('movements.index');
    Route::get('/operations', [InventoryOperationController::class, 'index'])->name('operations.index');
    Route::get('/operations/{operation}', [InventoryOperationController::class, 'show'])->where('operation', $id)->name('operations.show');
    Route::get('/stocks', [StockController::class, 'index'])->name('stocks.index');
});

// Las operaciones que modifican stock o deciden sobre él son idempotentes
// (ADR-007): el middleware va después de auth:sanctum y exige Idempotency-Key.
Route::middleware(['auth:sanctum', 'throttle:stock-postings', Idempotency::MIDDLEWARE])->prefix('/inventory')->name('inventory.')->group(function () use ($id) {
    Route::post('/adjustments', [AdjustmentController::class, 'store'])->name('adjustments.store');
    Route::post('/adjustments/{adjustment}/approve', [AdjustmentController::class, 'approve'])->where('adjustment', $id)->name('adjustments.approve');
    Route::post('/adjustments/{adjustment}/reject', [AdjustmentController::class, 'reject'])->where('adjustment', $id)->name('adjustments.reject');
    Route::post('/blocks', [StockBlockController::class, 'store'])->name('blocks.store');
    Route::post('/blocks/release', [StockBlockController::class, 'release'])->name('blocks.release');
    Route::post('/initial-loads', [InitialLoadController::class, 'store'])->name('initial-loads.store');
    Route::post('/operations/{operation}/reverse', [OperationReversalController::class, 'store'])->where('operation', $id)->name('operations.reverse');
    Route::post('/transfers', [TransferController::class, 'store'])->name('transfers.store');
});
