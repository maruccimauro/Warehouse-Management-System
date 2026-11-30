# Cargar stock inicial (MB1C)

La transacción `MB1C` registra el stock que ya existe físicamente cuando se empieza a usar el sistema en un depósito o en un sector nuevo. Exige el permiso [`inventory.initial_load`](/referencia/permisos#inventory-initial-load), que tienen el administrador, el gerente de operaciones y el jefe de operaciones, y solo opera en los depósitos que el usuario [opera](/referencia/reglas-de-negocio#alcance-por-deposito). Está en el menú en **Logística ▸ Inventario**.

Una carga inicial es un documento con una o varias **posiciones**. Cada posición suma una cantidad de un artículo en una ubicación. **Contabilizar** es registrar el documento en forma definitiva: el stock cambia y queda una operación con su número en el [libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos). La carga se contabiliza completa o no se contabiliza.

::: warning
La carga inicial no pasa por el umbral de aprobación de los ajustes: se contabiliza en el momento y queda auditada. Úsela solo para el stock de arranque; las diferencias posteriores se corrigen con [Ajustar stock](./ajustar-stock).
:::

El documento se carga en dos pantallas: la **pantalla inicial**, con lo que vale para todas las posiciones, y la **pantalla de trabajo**, con las notas y las posiciones. Una carga se hace por sector: todas sus posiciones son de una misma zona.

## Pantalla inicial {#pantalla-inicial}

Ingrese el depósito y la zona, y presione <kbd>F8</kbd>. El sistema los controla y abre la pantalla de trabajo.

### Depósito {#warehouse}

El depósito de la carga, entre los que el usuario opera. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn). Un depósito en el que el usuario no opera se informa con [`WAREHOUSE_NOT_ASSIGNED`](/referencia/mensajes#warehouse-not-assigned); uno inactivo, con [`WAREHOUSE_INACTIVE`](/referencia/mensajes#warehouse-inactive).

### Zona {#zone}

La zona donde se carga el stock, entre las del depósito; <kbd>F4</kbd> muestra solo esas. Las zonas de sistema, como recepción o despacho, no se ofrecen: sus ubicaciones solo las cargan sus documentos. Una zona que no existe en el depósito se informa con [`VALUE_NOT_FOUND`](/referencia/mensajes#value-not-found).

## Pantalla de trabajo {#pantalla-de-trabajo}

Arriba se ven el depósito y la zona, sin poder cambiarlos. Para cambiarlos, vuelva a la pantalla inicial con <kbd>F3</kbd>; si ya cargó posiciones o notas, el sistema pide confirmación antes de descartarlas ([datos sin grabar](/primeros-pasos/pantalla-principal#datos-sin-grabar)).

### Notas {#notes}

Opcional, de hasta 500 caracteres. Por ejemplo, el recuento del que salen las cantidades. Se ve en [Visualizar operación](./visualizar-operacion).

## Posiciones {#posiciones}

Las posiciones se cargan en una grilla. Cada fila es una posición, numerada de diez en diez en la columna **Pos.** (`0010`, `0020`, `0030`): así se guarda y así la nombran los mensajes, las listas y la reversión.

- La grilla muestra diez filas. Cada fila se habilita al completar todos los campos de la anterior; al completar la décima aparece la undécima, y la rueda del mouse recorre las filas. Un documento admite hasta 100 posiciones.
- Al ingresar el artículo, **Descripción** y **UM** (la unidad de medida base del artículo) se completan solas y no se editan.
- Para quitar una posición, vacíe sus campos. Las filas vacías no se contabilizan: al grabar se quitan y las demás se numeran de nuevo.
- Como en cualquier [lista](/primeros-pasos/listas), la grilla se puede ordenar, filtrar, cambiar de disposición y exportar.

Un mismo artículo en una misma ubicación va en una sola posición: si se repite, el sistema lo informa con [`VALIDATION_FAILED`](/referencia/mensajes#validation-failed) y el número de la posición.

### Artículo {#sku}

El artículo que se carga. Acepta el SKU o el código de barras exacto, por ejemplo leído con un lector; al grabar, el código de barras se reemplaza por el SKU del artículo. <kbd>F4</kbd> busca por SKU, por nombre o por código de barras. Un artículo inexistente se informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found); uno [bloqueado](/referencia/estados#product-blocked), con [`PRODUCT_NOT_OPERABLE`](/referencia/mensajes#product-not-operable).

### Ubicación {#location}

La ubicación donde está el stock. <kbd>F4</kbd> busca las ubicaciones de la zona del documento; una que no existe en el depósito se informa con [`LOCATION_NOT_FOUND`](/referencia/mensajes#location-not-found), y una de otra zona, con [`LOCATION_NOT_IN_ZONE`](/referencia/mensajes#location-not-in-zone). Solo se admiten ubicaciones de almacenamiento activas: una de sistema, como RECEPCION, PACKING o DESPACHO, se rechaza con [`SYSTEM_LOCATION_NOT_ALLOWED`](/referencia/mensajes#system-location-not-allowed), y una bloqueada, en conteo o inactiva, con [`LOCATION_BLOCKED`](/referencia/mensajes#location-blocked).

### Cantidad {#quantity}

Las unidades que hay, en la unidad base del artículo: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)). Se suman al stock que la ubicación ya tenga. Si la ubicación tiene una capacidad máxima, la carga no puede superarla ([`LOCATION_CAPACITY_EXCEEDED`](/referencia/mensajes#location-capacity-exceeded)).

## Contabilizar {#contabilizar}

1. Complete las posiciones y, si corresponde, las notas.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla controla los datos y muestra un resumen con cada posición: artículo, ubicación y cantidad.
3. Elija **Contabilizar**. El sistema informa **Operación … contabilizada.** con el número de la operación, que se consulta en [Visualizar operación](./visualizar-operacion). El sistema vuelve a la pantalla inicial con el mismo depósito y la misma zona: <kbd>F8</kbd> abre un documento vacío para la carga siguiente.

**Cancelar** en el resumen vuelve al documento sin registrar nada.

Si una posición no se puede contabilizar, el mensaje empieza con su número (**Posición 0020: …**), la fila queda marcada y el foco va a su campo; no se registra ninguna posición ([un documento se contabiliza completo](/referencia/reglas-de-negocio#documento-completo)). Corrija la fila y vuelva a grabar. Los mensajes de ubicación bloqueada, de capacidad y de artículo bloqueado nombran la ubicación o el artículo en lugar de la posición.

## Si se corta la conexión {#sin-respuesta}

Cada documento viaja con una clave propia que el sistema reconoce: si recibe dos veces el mismo documento, lo registra una sola vez.

Si al contabilizar no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown) y deja los datos fijos, sin poder cambiarlos. Vuelva a grabar sin cambiar nada: si la carga ya se había contabilizado, el sistema no la repite y muestra el número de la operación; si no, la contabiliza. Si el primer envío todavía se está procesando, el mensaje es [`IDEMPOTENCY_REQUEST_IN_PROGRESS`](/referencia/mensajes#idempotency-request-in-progress): espere unos segundos y vuelva a grabar.

::: warning
Para cargar otro documento en lugar de reenviar el mismo, verifique primero en la [Lista de movimientos](./lista-de-movimientos) si el anterior quedó contabilizado y después salga de la transacción y vuelva a entrar. Así no se duplica el stock.
:::

## Movimientos que genera {#movimientos}

| Código | Dirección | Cuándo | Se revierte con |
| - | - | - | - |
| [561](/referencia/movimientos#mov-561) | Entrada | Por cada posición | 562 |
