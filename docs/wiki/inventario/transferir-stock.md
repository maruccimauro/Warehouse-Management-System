# Transferir stock (LT10)

La transacción `LT10` mueve stock de una ubicación a otra del mismo depósito, por ejemplo para reacomodar mercadería o acercarla a la zona de preparación. Exige el permiso [`inventory.transfer`](/referencia/permisos#inventory-transfer), que tienen el operador, el supervisor y el administrador, y solo opera en los depósitos que el usuario [opera](/referencia/reglas-de-negocio#alcance-por-deposito). Está en el menú en **Logística ▸ Inventario**.

Una transferencia es un documento con una o varias **posiciones**. Cada posición mueve una cantidad de un artículo de una ubicación de origen a una de destino. **Contabilizar** es registrar el documento en forma definitiva: el stock cambia y queda una operación con su número en el [libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos). El documento se contabiliza completo o no se contabiliza: si una posición no se puede mover, no se mueve ninguna.

El documento se carga en dos pantallas: la **pantalla inicial**, con lo que vale para todas las posiciones, y la **pantalla de trabajo**, con las notas y las posiciones.

## Pantalla inicial {#pantalla-inicial}

Ingrese el depósito y presione <kbd>F8</kbd>. El sistema lo controla y abre la pantalla de trabajo.

### Depósito {#warehouse}

El depósito de la transferencia, entre los que el usuario opera. Origen y destino son siempre del mismo depósito. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn). Un depósito en el que el usuario no opera se informa con [`WAREHOUSE_NOT_ASSIGNED`](/referencia/mensajes#warehouse-not-assigned); uno inactivo, con [`WAREHOUSE_INACTIVE`](/referencia/mensajes#warehouse-inactive).

## Pantalla de trabajo {#pantalla-de-trabajo}

Arriba se ve el depósito, sin poder cambiarlo. Para cambiarlo, vuelva a la pantalla inicial con <kbd>F3</kbd>; si ya cargó posiciones o notas, el sistema pide confirmación antes de descartarlas ([datos sin grabar](/primeros-pasos/pantalla-principal#datos-sin-grabar)).

### Notas {#notes}

Opcional, de hasta 500 caracteres. Explica la transferencia y se ve en [Visualizar operación](./visualizar-operacion).

## Posiciones {#posiciones}

Las posiciones se cargan en una grilla. Cada fila es una posición, numerada de diez en diez en la columna **Pos.** (`0010`, `0020`, `0030`): así se guarda y así la nombran los mensajes, las listas y la reversión.

- La grilla muestra diez filas. Cada fila se habilita al completar todos los campos de la anterior; al completar la décima aparece la undécima, y la rueda del mouse recorre las filas. Un documento admite hasta 100 posiciones.
- Al ingresar el artículo, **Descripción** y **UM** (la unidad de medida base del artículo) se completan solas y no se editan.
- Para quitar una posición, vacíe sus campos. Las filas vacías no se contabilizan: al grabar se quitan y las demás se numeran de nuevo.
- Como en cualquier [lista](/primeros-pasos/listas), la grilla se puede ordenar, filtrar, cambiar de disposición y exportar.

Un mismo artículo en una misma ubicación de origen va en una sola posición: si se repite, el sistema lo informa con [`VALIDATION_FAILED`](/referencia/mensajes#validation-failed) y el número de la posición.

### Artículo {#sku}

El artículo que se mueve. Acepta el SKU o el código de barras exacto, por ejemplo leído con un lector; al grabar, el código de barras se reemplaza por el SKU del artículo. <kbd>F4</kbd> busca por SKU, por nombre o por código de barras. Un artículo inexistente se informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found); uno [bloqueado](/referencia/estados#product-blocked), con [`PRODUCT_NOT_OPERABLE`](/referencia/mensajes#product-not-operable).

### Ubicación de origen {#from-location}

La ubicación de donde sale el stock. <kbd>F4</kbd> busca las ubicaciones del depósito. Solo se mueve el **disponible**: el físico menos lo reservado y lo bloqueado ([cantidades del stock](/referencia/reglas-de-negocio#cantidades-del-stock)). Una ubicación que no existe en el depósito se informa con [`LOCATION_NOT_FOUND`](/referencia/mensajes#location-not-found).

### Ubicación de destino {#to-location}

La ubicación a donde llega el stock. Debe ser distinta del origen ([`SAME_SOURCE_AND_DESTINATION`](/referencia/mensajes#same-source-and-destination)) y no puede ser una ubicación de sistema, como RECEPCION, PACKING o DESPACHO ([`SYSTEM_LOCATION_NOT_ALLOWED`](/referencia/mensajes#system-location-not-allowed)). Si la ubicación tiene una capacidad máxima, la transferencia no puede superarla ([`LOCATION_CAPACITY_EXCEEDED`](/referencia/mensajes#location-capacity-exceeded)).

### Cantidad {#quantity}

Las unidades a mover, en la unidad base del artículo: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)).

## Contabilizar {#contabilizar}

1. Complete las posiciones y, si corresponde, las notas.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla controla los datos y muestra un resumen con cada posición: artículo, origen, destino, cantidad y el **Disponible en origen** en ese momento. El disponible es informativo: el sistema lo vuelve a controlar al contabilizar, porque otro usuario puede haberlo cambiado.
3. Elija **Contabilizar**. El sistema informa **Operación … contabilizada.** con el número de la operación, que se consulta en [Visualizar operación](./visualizar-operacion). El sistema vuelve a la pantalla inicial con el mismo depósito: <kbd>F8</kbd> abre un documento vacío para la transferencia siguiente.

**Cancelar** en el resumen vuelve al documento sin registrar nada.

Si una posición no se puede contabilizar, el mensaje empieza con su número (**Posición 0020: …**), la fila queda marcada y el foco va a su campo; no se registra ninguna posición. Corrija la fila y vuelva a grabar. Una cantidad mayor que el disponible se informa con [`INSUFFICIENT_STOCK`](/referencia/mensajes#insufficient-stock) o, si la diferencia está reservada, con [`RESERVED_STOCK_NOT_AVAILABLE`](/referencia/mensajes#reserved-stock-not-available). Una ubicación de origen o de destino bloqueada, en conteo o inactiva se informa con [`LOCATION_BLOCKED`](/referencia/mensajes#location-blocked); ese mensaje y los de capacidad y artículo bloqueado nombran la ubicación o el artículo en lugar de la posición.

## Si se corta la conexión {#sin-respuesta}

Cada documento viaja con una clave propia que el sistema reconoce: si recibe dos veces el mismo documento, lo registra una sola vez.

Si al contabilizar no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown) y deja los datos fijos, sin poder cambiarlos. Vuelva a grabar sin cambiar nada: si el documento ya se había contabilizado, el sistema no lo repite y muestra el número de la operación; si no, lo contabiliza. Si el primer envío todavía se está procesando, el mensaje es [`IDEMPOTENCY_REQUEST_IN_PROGRESS`](/referencia/mensajes#idempotency-request-in-progress): espere unos segundos y vuelva a grabar.

::: warning
Para cargar otro documento en lugar de reenviar el mismo, verifique primero en la [Lista de movimientos](./lista-de-movimientos) si el anterior quedó contabilizado y después salga de la transacción y vuelva a entrar. Así no se duplican los movimientos.
:::

## Movimientos que genera {#movimientos}

| Código | Dirección | Cuándo |
| - | - | - |
| [931](/referencia/movimientos#mov-931) | Salida | De la ubicación de origen, por cada posición |
| [931](/referencia/movimientos#mov-931) | Entrada | En la ubicación de destino, por cada posición |

Los dos movimientos de una posición llevan el mismo número de posición y la misma cantidad.
