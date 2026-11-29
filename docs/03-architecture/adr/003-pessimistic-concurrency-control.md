# ADR-003: Control de concurrencia pesimista con orden determinístico de bloqueo

- Estado: Propuesto
- Fecha: 22/11/2026
- Relacionados: ADR-002, ADR-004, ADR-013

## Contexto

Varios operadores modifican las mismas filas de stock al mismo tiempo (retiros, transferencias, reservas). Sin control, dos lecturas simultáneas de 10 unidades permiten retirar 16. Las transferencias cruzadas (A hacia B y B hacia A) pueden provocar deadlocks.

## Decisión

- Toda transacción bloquea en un orden global único: 0) fila del depósito (`FOR SHARE` en toda operación; `FOR NO KEY UPDATE` al desactivarlo, REG-015); 1) cabecera del documento raíz (`FOR UPDATE`); 2) documentos dependientes y líneas, por `id` ascendente; 3) ubicaciones involucradas, por `id` (`FOR SHARE` para mover, `FOR UPDATE` para cambiar su estado); 4) filas de `stocks` afectadas (`FOR UPDATE`), en una sola consulta y por `id` ascendente; 5) en una reversión, las líneas originales del libro, que bloquea el trigger `stock_movements_validate_reversal` al insertar cada línea de reversión (ADR-013). Por eso las líneas de una operación se insertan en orden ascendente de `id` de la línea original.
- Las ubicaciones se bloquean antes que las existencias. Con el orden inverso, la aprobación de un inventario físico (que bloquea ubicaciones y luego existencias) y un movimiento concurrente sobre esas ubicaciones forman un ciclo de espera; con un único orden jerárquico el ciclo no puede formarse.
- La disponibilidad se valida después de obtener el bloqueo, nunca antes.
- Las restricciones `CHECK` de la tabla actúan como última barrera.
- Las colas de trabajo, como la de picking, toman el siguiente elemento con `FOR UPDATE SKIP LOCKED`: dos operadores no esperan ni compiten por la misma tarea.

## Alternativas consideradas

| Alternativa | Motivo de descarte |
| - | - |
| Control optimista con columna `version` | En un depósito las filas calientes (muelle de recepción, productos de alta rotación) son la norma; los conflictos y reintentos serían frecuentes |
| Aislamiento `SERIALIZABLE` en toda la aplicación | Correcto pero con más abortos y menor previsibilidad; el bloqueo explícito documenta la intención en el código |
| Bloqueos distribuidos en Redis | Introduce una segunda fuente de coordinación fuera de la transacción de la base |

## Consecuencias

- Ninguna carrera puede producir stock negativo ni actualizaciones perdidas.
- El orden global y el orden por `id` dentro de cada nivel eliminan los deadlocks entre operaciones de este motor y con las transiciones de documentos; los residuales se tratan según ADR-004.
- Corregido el 23/11/2026 durante E0.08: la versión inicial bloqueaba existencias antes que ubicaciones (ver [database-design.md](../database-design.md#concurrencia)).
- Contención en filas calientes: límite conocido, a medir con pruebas de carga.
- Enmendado el 23/11/2026 en E0.09: nivel 5 del orden por el bloqueo de la línea original en las reversiones parciales y uso de `SKIP LOCKED` en colas de trabajo.
- Enmendado el 23/11/2026 con el ABM de depósitos: nivel 0 por REG-015. Sin él, una desactivación y un movimiento simultáneos verían el depósito activo y dejarían stock en un depósito inactivo. `FOR SHARE` no se excluye entre operaciones, que siguen en paralelo; `FOR NO KEY UPDATE` se excluye con `FOR SHARE` pero no con el `FOR KEY SHARE` de las claves foráneas, de modo que la desactivación no frena las altas de zonas y ubicaciones.
- Enmendado el 23/11/2026 con el catálogo (E2.05). Estado del producto (REG-017): las operaciones leen el producto con `FOR SHARE` y `UpdateProduct` lo cambia con `FOR NO KEY UPDATE`, con la misma semántica que el nivel 0. No ocupa un nivel del orden, porque `FOR SHARE` es compatible consigo mismo y quien toma el bloqueo excluyente no tiene otro bloqueo tomado. Jerarquía de categorías (REG-016): un recorrido del árbol no detecta el ciclo que forman dos movimientos simultáneos, y no hay una fila que bloquear para el árbol completo, así que los cambios de estructura toman el bloqueo consultivo de transacción `pg_advisory_xact_lock(205001)`. Es el primer bloqueo consultivo del sistema; las claves se registran en esta lista para que no se repitan: `205001`, árbol de categorías.
- Enmendado el 24/11/2026 con los proveedores (E2.06). La orden de compra lee el proveedor (REG-018) y el vínculo producto proveedor (REG-019) con `FOR SHARE`; `UpdateSupplier` toma el proveedor con `FOR NO KEY UPDATE`, y el alta, la edición y la baja del vínculo toman su fila en modo excluyente con una sola sentencia. Sigue el criterio del estado del producto: no ocupa un nivel del orden.
- Enmendado el 24/11/2026 con la gestión de usuarios (E2.09). La continuidad del administrador (REG-022) protege un conjunto, los administradores activos, que no es una fila que se pueda bloquear: `UpdateUser` toma el bloqueo consultivo de transacción `pg_advisory_xact_lock(209001)` antes que la fila del usuario cuando cambia roles o desactiva, y cuenta lo que queda después de aplicar el cambio. Claves registradas: `205001`, árbol de categorías; `209001`, administradores activos; `999001`, barrera de inicio de las pruebas de concurrencia (E3.14), y `999002` y `999003`, deadlock forzado de E3.19, las tres solo en el entorno de pruebas.
- Enmendado el 25/11/2026 con `StockLedger` (E3.03, D4 del plan de E3). Capacidad (REG-010): la ubicación que recibe unidades y tiene `max_units` se toma con `FOR NO KEY UPDATE` en lugar de `FOR SHARE`, dentro del nivel 3 y por `id`, de modo que dos entradas simultáneas suman la capacidad una después de la otra; las salidas siguen con `FOR SHARE` y no esperan. El modo se elige con una lectura previa sin bloqueo; si `max_units` aparece entre esa lectura y el bloqueo, se toma el modo excluyente antes de validar (un ascenso de `FOR SHARE` puede formar un deadlock residual, que se reintenta según ADR-004). La reversión no valida la capacidad y no toma el modo excluyente. Las reservas que consume una operación se bloquean con `FOR UPDATE` por `id` después de sus existencias (nivel 4); `ReserveStock` y `ReleaseReservation` (E3.07) siguen el mismo orden.
- Enmendado el 29/11/2026 con las reservas (E3.07). `StockLedger::reserve` toma el depósito con `FOR SHARE` (0), las ubicaciones con `FOR SHARE` por `id` (3) y las existencias con `FOR UPDATE` por `id` en una sola consulta (4), y valida el disponible bajo bloqueo: dos pedidos simultáneos por las mismas unidades se ordenan en la fila de stock y el segundo ve lo que reservó el primero. No bloquea el producto, porque una reserva no es un movimiento y REG-017 lo aplica el documento. `StockLedger::release` lee las reservas sin bloqueo solo para conocer sus existencias (`stock_id` no cambia), toma el depósito, las existencias por `id` y después las reservas por `id`, y recién entonces exige que sigan activas. Los dos métodos trabajan en lote, para que un documento con varias líneas no bloquee sus existencias en el orden de sus líneas.
- Enmendado el 26/11/2026 con la aprobación de ajustes (E3.23, D13 del plan de E3). La decisión sobre posiciones de un documento de ajuste sigue el orden sin excepciones: depósito con `FOR SHARE` (0, solo al aprobar, porque el rechazo no mueve stock ni exige depósito activo), cabecera `stock_adjustments` con `FOR UPDATE` (1), posiciones `stock_adjustment_items` con `FOR UPDATE` por `id` (2) y después `StockLedger`, que vuelve a tomar el depósito ya bloqueado y sigue con los niveles 3 y 4. La cabecera serializa dos decisiones simultáneas sobre el mismo documento: la segunda ve lo que decidió la primera y responde 409. `FOR UPDATE` no dispara el trigger de solo inserción de la cabecera.
