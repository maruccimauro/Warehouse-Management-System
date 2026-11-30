# Revertir operación (MBST)

La transacción `MBST` corrige una operación de stock registrada por error: devuelve, por posición y por la cantidad que se indique, lo que movió una [transferencia](./transferir-stock), un [ajuste](./ajustar-stock) o una [carga inicial](./cargar-stock-inicial). Exige el permiso [`inventory.reverse`](/referencia/permisos#inventory-reverse), que tienen el supervisor y el administrador, y solo opera en los depósitos que el usuario [opera](/referencia/reglas-de-negocio#alcance-por-deposito). Está en el menú en **Logística ▸ Inventario**.

Una **reversión** es otra operación, con su propio número, cuyos movimientos tienen el sentido contrario a los del original. La operación original no cambia: en [Visualizar operación](./visualizar-operacion) muestra cuánto se revirtió de cada movimiento y cuánto sigue vigente. Una posición se puede revertir en varias veces, por una parte de la cantidad cada vez, hasta agotar su **saldo**: lo original menos lo ya revertido ([reversión por posición y cantidad](/referencia/reglas-de-negocio#reversion)).

La transacción tiene dos pantallas: la **pantalla inicial**, con el número de la operación, y la **pantalla de trabajo**, con las posiciones de esa operación.

## Pantalla inicial {#pantalla-inicial}

### Operación {#operation}

El número de la operación a revertir, con o sin los ceros a la izquierda. Ingréselo y presione <kbd>F8</kbd>. También se llega desde [Visualizar operación](./visualizar-operacion#revertir), con el botón **Revertir**, que abre esta transacción con la operación ya cargada.

La pantalla de trabajo no se abre si:

- la operación no existe en los depósitos que el usuario consulta ([`OPERATION_NOT_FOUND`](/referencia/mensajes#operation-not-found));
- es una operación que no se revierte desde esta transacción: una reversión, o una operación de un documento que se revierte desde el propio documento ([`OPERATION_NOT_REVERSIBLE`](/referencia/mensajes#operation-not-reversible));
- ya está revertida por completo: no le queda saldo en ninguna posición ([`OPERATION_FULLY_REVERSED`](/referencia/mensajes#operation-fully-reversed)).

## Pantalla de trabajo {#pantalla-de-trabajo}

Arriba se ven la operación, su tipo y su depósito. <kbd>F3</kbd> vuelve a la pantalla inicial; si ya cargó cantidades, el sistema pide confirmación antes de descartarlas ([datos sin grabar](/primeros-pasos/pantalla-principal#datos-sin-grabar)).

### Motivo {#reason}

Obligatorio, de hasta 500 caracteres: por qué se revierte. Se guarda como notas de la reversión y se ve en [Visualizar operación](./visualizar-operacion).

## Posiciones {#posiciones}

La grilla muestra una fila por posición de la operación original, con su número (**Pos.**), el artículo, su descripción y su ubicación. En una transferencia, cada fila muestra la **Ubicación de origen** y la **Ubicación de destino**: las dos partes de la posición se revierten juntas y por la misma cantidad. No se agregan ni se quitan filas.

| Columna | Qué muestra |
| - | - |
| **Original** | La cantidad que movió la posición |
| **Revertido** | Lo que ya revirtieron reversiones anteriores |
| **Saldo** | Lo que todavía se puede revertir: original menos revertido |
| **Cantidad a revertir** | Lo que revierte esta reversión. Es lo único que se edita |
| **UM** | La unidad de medida base del artículo |

Como en cualquier [lista](/primeros-pasos/listas), la grilla se puede ordenar, filtrar, cambiar de disposición y exportar.

### Cantidad a revertir {#reverse-quantity}

Las unidades a revertir de la posición, en la unidad base del artículo: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)) que no supere el saldo ([`REVERSAL_EXCEEDS_REMAINING`](/referencia/mensajes#reversal-exceeds-remaining)). Una posición sin cantidad no se revierte. Una posición con saldo cero no admite cantidad.

El botón **Revertir saldo completo** de la barra de la pantalla completa cada posición con su saldo. Después se puede cambiar o borrar la cantidad de cualquier posición antes de grabar.

## Contabilizar {#contabilizar}

**Contabilizar** es registrar la reversión en forma definitiva: el stock cambia y queda una operación nueva en el [libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos).

1. Escriba el motivo y la cantidad a revertir en las posiciones que corresponda.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla controla las cantidades y muestra un resumen con cada posición a revertir: artículo, ubicación, lo que **Se revierte** y el **Saldo que queda** después.
3. Elija **Contabilizar**. La barra de estado informa **Operación … contabilizada.**, con el número de la reversión.

El sistema vuelve a la pantalla inicial con el mismo número de operación. **Cancelar** en el resumen vuelve a la pantalla de trabajo sin registrar nada.

Si no escribió ninguna cantidad, grabar no registra nada y la barra de estado lo avisa ([`NOTHING_TO_REVERSE`](/referencia/mensajes#nothing-to-reverse)).

Si una posición no se puede revertir, el mensaje empieza con su número (**Posición 0020: …**), la fila queda marcada y el foco va a su cantidad; no se revierte ninguna posición ([un documento se contabiliza completo](/referencia/reglas-de-negocio#documento-completo)). Las cantidades cargadas quedan como estaban: corrija la posición y vuelva a grabar. Puede pasar si:

- otro usuario revirtió parte de la posición mientras tanto y el saldo ya no alcanza ([`REVERSAL_EXCEEDS_REMAINING`](/referencia/mensajes#reversal-exceeds-remaining));
- revertir una entrada retira stock de la ubicación, y lo que queda disponible ahí no alcanza porque ya se usó, se reservó o se bloqueó ([`INSUFFICIENT_STOCK`](/referencia/mensajes#insufficient-stock), [`RESERVED_STOCK_NOT_AVAILABLE`](/referencia/mensajes#reserved-stock-not-available));
- una de las ubicaciones no está activa ([`LOCATION_BLOCKED`](/referencia/mensajes#location-blocked)).

## Si se corta la conexión {#sin-respuesta}

Cada reversión viaja con una clave propia que el sistema reconoce: si la recibe dos veces, la registra una sola vez. Si al contabilizar no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown) y deja los datos fijos. Vuelva a grabar sin cambiar nada: si la reversión ya se había registrado, el sistema no la repite y muestra su número.

## Movimientos que genera {#movimientos}

Cada posición revertida genera los movimientos contrarios a los del original, con el mismo número de posición:

| Original | Reversión | Dirección de la reversión |
| - | - | - |
| [931](/referencia/movimientos#mov-931) Transferencia | [932](/referencia/movimientos#mov-932) | Entrada en el origen y salida del destino |
| [551](/referencia/movimientos#mov-551) Baja por daño | [552](/referencia/movimientos#mov-552) | Entrada |
| [711](/referencia/movimientos#mov-711) Diferencia manual, salida | [712](/referencia/movimientos#mov-712) | Entrada |
| [712](/referencia/movimientos#mov-712) Diferencia manual, entrada | [711](/referencia/movimientos#mov-711) | Salida |
| [561](/referencia/movimientos#mov-561) Carga inicial de stock | [562](/referencia/movimientos#mov-562) | Salida |

Una reversión no se revierte: para deshacerla, se vuelve a registrar la operación original.
