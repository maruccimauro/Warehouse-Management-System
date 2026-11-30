# Bloquear o desbloquear stock (MB130)

La transacción `MB130` pone en cuarentena una cantidad de un artículo en una ubicación, o la devuelve al uso. Exige el permiso [`inventory.block`](/referencia/permisos#inventory-block), que tienen el supervisor y el administrador, y solo opera en los depósitos que el usuario [opera](/referencia/reglas-de-negocio#alcance-por-deposito). Está en el menú en **Logística ▸ Inventario**.

Un **bloqueo** aparta una cantidad del **disponible** de una existencia, por ejemplo 20 cajas con sospecha de humedad, sin moverla: la mercadería sigue en su ubicación, cuenta en el físico y aparece como **Bloqueado** en la [Lista de stock](./lista-de-stock), pero no se puede retirar, transferir ni reservar hasta que se desbloquea. **Desbloquear** devuelve la cantidad al disponible, toda o una parte. Bloquear stock es distinto de [bloquear una ubicación](/estructura-del-deposito/bloqueo-de-ubicaciones): la ubicación sigue operando y el resto de su stock se mueve con normalidad ([stock en cuarentena](/referencia/reglas-de-negocio#stock-en-cuarentena)).

Bloquear y desbloquear son dos acciones distintas. Se elige una en la **pantalla inicial**, junto con el depósito, y la **pantalla de trabajo** muestra lo que corresponde a esa acción.

## Pantalla inicial {#pantalla-inicial}

Ingrese el depósito y la acción y, para bloquear, el motivo propuesto. Presione <kbd>F8</kbd>: el sistema los controla y abre la pantalla de trabajo.

### Depósito {#warehouse}

El depósito, entre los que el usuario opera. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn). Un depósito en el que el usuario no opera se informa con [`WAREHOUSE_NOT_ASSIGNED`](/referencia/mensajes#warehouse-not-assigned); uno inactivo, con [`WAREHOUSE_INACTIVE`](/referencia/mensajes#warehouse-inactive).

### Acción {#action}

**Bloquear** aparta cantidades nuevas; **Desbloquear** devuelve al disponible cantidades bloqueadas.

### Motivo propuesto {#proposed-reason}

Solo para bloquear, y obligatorio. Es el motivo que toma cada posición nueva; en cada fila se puede cambiar. Los motivos son:

| Motivo | Cuándo |
| - | - |
| **Cuarentena** | Mercadería apartada hasta decidir qué hacer con ella |
| **Revisión de daño** | Mercadería con un daño posible que hay que revisar |
| **Retención de calidad** | Mercadería retenida por un control de calidad |
| **Otro** | Cualquier otro motivo; exige notas que lo expliquen |

Con **Desbloquear**, el campo queda deshabilitado.

## Bloquear {#bloquear}

Arriba se ven el depósito, la acción y el motivo propuesto, sin poder cambiarlos. Para cambiarlos, vuelva a la pantalla inicial con <kbd>F3</kbd>; si ya cargó posiciones, el sistema pide confirmación antes de descartarlas ([datos sin grabar](/primeros-pasos/pantalla-principal#datos-sin-grabar)).

Las cantidades a bloquear se cargan en una grilla de posiciones. Cada fila es una posición, numerada de diez en diez en la columna **Pos.** (`0010`, `0020`), y se graba como un bloqueo propio, con su número.

- La grilla muestra diez filas. Cada fila se habilita al completar artículo, ubicación y cantidad de la anterior; al completar la décima aparece la undécima. Admite hasta 100 posiciones.
- Al ingresar el artículo, **Descripción** y **UM** se completan solas.
- Para quitar una posición, vacíe artículo, ubicación y cantidad. Las filas vacías no se bloquean.
- Un mismo artículo en una misma ubicación puede ir en varias posiciones, por ejemplo con motivos distintos.

### Artículo {#sku}

El artículo a bloquear, por SKU o por código de barras exacto. <kbd>F4</kbd> busca por SKU, por nombre o por código de barras. Un artículo inexistente se informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found). Un artículo [bloqueado](/referencia/estados#product-blocked) admite bloqueos de stock.

### Ubicación {#location}

La ubicación donde está la mercadería. <kbd>F4</kbd> busca las ubicaciones del depósito; una que no existe se informa con [`LOCATION_NOT_FOUND`](/referencia/mensajes#location-not-found). Como bloquear no mueve stock, se admite cualquier ubicación, también una bloqueada o en conteo.

### Cantidad {#quantity}

Las unidades a bloquear, en la unidad base del artículo: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)). Solo se bloquea lo disponible: lo reservado para pedidos y lo ya bloqueado no se vuelven a bloquear ([`INSUFFICIENT_STOCK`](/referencia/mensajes#insufficient-stock), [`RESERVED_STOCK_NOT_AVAILABLE`](/referencia/mensajes#reserved-stock-not-available)). Si varias posiciones bloquean la misma existencia, entre todas no pueden superar su disponible.

### Motivo {#block-reason}

El motivo de la posición. Empieza con el motivo propuesto y se puede cambiar en cada fila.

### Notas {#block-notes}

Opcional, de hasta 500 caracteres, salvo con el motivo **Otro**, que las exige para explicar el bloqueo ([`REQUIRED_FIELDS_MISSING`](/referencia/mensajes#required-fields-missing)).

### Grabar el bloqueo {#grabar-bloqueo}

1. Complete las posiciones.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla controla los datos y muestra un resumen con cada posición: artículo, ubicación, cantidad, el **Disponible en la ubicación** en ese momento, motivo y notas. El disponible es informativo: el sistema lo vuelve a controlar al grabar.
3. Elija **Bloquear**. La barra de estado informa **Bloqueo … grabado.** o **Bloqueos … grabados.**, con el número de cada bloqueo.

El sistema vuelve a la pantalla inicial con los mismos datos. **Cancelar** en el resumen vuelve a la grilla sin bloquear nada.

## Desbloquear {#desbloquear}

La grilla muestra los bloqueos activos del depósito, del más antiguo al más reciente, con su número (**Bloqueo**), artículo, ubicación, motivo, notas y fecha. Se puede ordenar, filtrar y exportar como cualquier [lista](/primeros-pasos/listas).

| Columna | Qué muestra |
| - | - |
| **Bloqueado** | La cantidad que se bloqueó |
| **Desbloqueado** | Lo que ya se devolvió al disponible |
| **Pendiente** | Lo que sigue bloqueado |
| **Cantidad a desbloquear** | Lo que devuelve este desbloqueo. Es lo único que se edita |

Si el depósito no tiene bloqueos activos, la pantalla lo indica con **El depósito no tiene bloqueos activos.**

### Cantidad a desbloquear {#release-quantity}

Las unidades a devolver al disponible: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)) que no supere lo pendiente del bloqueo ([`STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING`](/referencia/mensajes#stock-block-release-exceeds-remaining)). Un bloqueo sin cantidad no cambia. Un bloqueo se puede desbloquear en varias veces; cuando no le queda nada pendiente, pasa a [liberado](/referencia/estados#stock-block-released) y deja de aparecer en la grilla.

El botón **Desbloquear todo lo pendiente** de la barra de la pantalla completa cada bloqueo con lo pendiente. Después se puede cambiar o borrar cualquier cantidad antes de grabar.

### Grabar el desbloqueo {#grabar-desbloqueo}

1. Escriba la cantidad a desbloquear en los bloqueos que corresponda.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla muestra un resumen con cada bloqueo, lo que **Se desbloquea** y lo que **Queda bloqueado**.
3. Elija **Desbloquear**. La barra de estado informa **Se desbloqueó stock del bloqueo ….** o **Se desbloqueó stock de los bloqueos ….**

Si no escribió ninguna cantidad, grabar no registra nada y la barra de estado lo avisa ([`NOTHING_TO_UNBLOCK`](/referencia/mensajes#nothing-to-unblock)).

Desbloquear siempre se admite, también en una ubicación bloqueada o en conteo. Lo que se haga después con lo que sigue bloqueado, por ejemplo darlo de baja por daño con [Ajustar stock](./ajustar-stock), es otra operación.

## Si una posición falla {#si-falla}

Bloquear y desbloquear son todo o nada: si una posición o un bloqueo no se puede grabar, no se graba ninguno ([un documento se contabiliza completo](/referencia/reglas-de-negocio#documento-completo)). La fila queda marcada, el foco va a su campo y lo cargado queda como estaba: corrija la fila, o vacíela para no procesarla, y vuelva a grabar. Al bloquear, el mensaje empieza con el número de la posición (**Posición 0020: …**); al desbloquear, nombra el bloqueo. Un bloqueo que otro usuario desbloqueó por completo mientras tanto se informa con [`STOCK_BLOCK_NOT_ACTIVE`](/referencia/mensajes#stock-block-not-active).

Si al grabar no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown) y deja los datos fijos. Vuelva a grabar sin cambiar nada: si ya se había grabado, el sistema no lo repite.

## Movimientos {#movimientos}

Bloquear y desbloquear no generan movimientos en el [libro](/referencia/reglas-de-negocio#libro-de-movimientos): el físico no cambia, solo la parte bloqueada y el disponible. Cada bloqueo y cada desbloqueo quedan auditados con el usuario y la fecha.
