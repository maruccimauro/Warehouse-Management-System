# Ajustar stock (MB120)

La transacción `MB120` corrige el stock registrado para que coincida con el real: suma lo que apareció o resta lo que se dañó o se perdió. Exige el permiso [`inventory.adjust`](/referencia/permisos#inventory-adjust), que tienen el supervisor y el administrador, y solo opera en los depósitos que el usuario [opera](/referencia/reglas-de-negocio#alcance-por-deposito). Está en el menú en **Logística ▸ Inventario**.

Un ajuste es un **documento de ajuste** con una dirección, un motivo y una o varias **posiciones**. Cada posición ajusta la cantidad de un artículo en una ubicación. **Contabilizar** es registrar el documento en forma definitiva: el stock cambia y queda una operación con su número en el [libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos). Una posición que supera el umbral de aprobación de su artículo no se contabiliza en el momento: queda pendiente hasta que otro usuario la aprueba ([Cuando el ajuste espera aprobación](#aprobacion)).

El documento se carga en dos pantallas: la **pantalla inicial**, con lo que vale para todas las posiciones, y la **pantalla de trabajo**, con las notas y las posiciones.

## Pantalla inicial {#pantalla-inicial}

Ingrese el depósito, la dirección y el motivo, y presione <kbd>F8</kbd>. El sistema los controla y abre la pantalla de trabajo.

### Depósito {#warehouse}

El depósito del ajuste, entre los que el usuario opera. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn). Un depósito en el que el usuario no opera se informa con [`WAREHOUSE_NOT_ASSIGNED`](/referencia/mensajes#warehouse-not-assigned); uno inactivo, con [`WAREHOUSE_INACTIVE`](/referencia/mensajes#warehouse-inactive).

### Dirección {#direction}

**Entrada** suma stock; **Salida** lo resta. Al cambiar la dirección, el motivo se vacía si no corresponde a la nueva.

### Motivo {#reason}

Por qué se ajusta. Los motivos dependen de la dirección y deciden el [código de movimiento](/referencia/movimientos#ajustes) ([motivos de un ajuste](/referencia/reglas-de-negocio#motivos-de-ajuste)):

| Dirección | Motivo | Código |
| - | - | - |
| Entrada | **Sobrante** | [712](/referencia/movimientos#mov-712) |
| Entrada | **Corrección** | [712](/referencia/movimientos#mov-712) |
| Salida | **Daño** | [551](/referencia/movimientos#mov-551) |
| Salida | **Pérdida** | [711](/referencia/movimientos#mov-711) |
| Salida | **Corrección** | [711](/referencia/movimientos#mov-711) |

Un documento lleva un solo motivo para todas sus posiciones.

## Pantalla de trabajo {#pantalla-de-trabajo}

Arriba se ven el depósito, la dirección y el motivo, sin poder cambiarlos. Para cambiarlos, vuelva a la pantalla inicial con <kbd>F3</kbd>; si ya cargó posiciones o notas, el sistema pide confirmación antes de descartarlas ([datos sin grabar](/primeros-pasos/pantalla-principal#datos-sin-grabar)).

### Notas {#notes}

Opcional, de hasta 500 caracteres. Explica el ajuste y se ve en [Visualizar operación](./visualizar-operacion).

## Posiciones {#posiciones}

Las posiciones se cargan en una grilla. Cada fila es una posición, numerada de diez en diez en la columna **Pos.** (`0010`, `0020`, `0030`): así se guarda y así la nombran los mensajes, las listas y la reversión.

- La grilla muestra diez filas. Cada fila se habilita al completar todos los campos de la anterior; al completar la décima aparece la undécima, y la rueda del mouse recorre las filas. Un documento admite hasta 100 posiciones.
- Al ingresar el artículo, **Descripción** y **UM** (la unidad de medida base del artículo) se completan solas y no se editan.
- Para quitar una posición, vacíe sus campos. Las filas vacías no se contabilizan: al grabar se quitan y las demás se numeran de nuevo.
- Como en cualquier [lista](/primeros-pasos/listas), la grilla se puede ordenar, filtrar, cambiar de disposición y exportar.

Un mismo artículo en una misma ubicación va en una sola posición: si se repite, el sistema lo informa con [`VALIDATION_FAILED`](/referencia/mensajes#validation-failed) y el número de la posición.

### Artículo {#sku}

El artículo que se ajusta. Acepta el SKU o el código de barras exacto, por ejemplo leído con un lector; al grabar, el código de barras se reemplaza por el SKU del artículo. <kbd>F4</kbd> busca por SKU, por nombre o por código de barras. Un artículo inexistente se informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found). Un artículo [bloqueado](/referencia/estados#product-blocked) admite ajustes.

### Ubicación {#location}

La ubicación del ajuste. <kbd>F4</kbd> busca las ubicaciones del depósito; una que no existe en el depósito se informa con [`LOCATION_NOT_FOUND`](/referencia/mensajes#location-not-found). La ubicación debe estar activa ([`LOCATION_BLOCKED`](/referencia/mensajes#location-blocked)). Un ajuste de entrada no puede ir a una ubicación de sistema, como RECEPCION, PACKING o DESPACHO ([`SYSTEM_LOCATION_NOT_ALLOWED`](/referencia/mensajes#system-location-not-allowed)); uno de salida sí, porque registra una pérdida real.

### Cantidad {#quantity}

Las unidades a sumar o restar, en la unidad base del artículo: un número entero mayor que cero ([`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)). La dirección da el signo. En una salida, la cantidad no puede superar el **disponible** de la ubicación, que es el físico menos lo reservado y lo bloqueado ([`INSUFFICIENT_STOCK`](/referencia/mensajes#insufficient-stock), [`RESERVED_STOCK_NOT_AVAILABLE`](/referencia/mensajes#reserved-stock-not-available)). En una entrada, no puede superar la capacidad máxima de la ubicación ([`LOCATION_CAPACITY_EXCEEDED`](/referencia/mensajes#location-capacity-exceeded)).

## Contabilizar {#contabilizar}

1. Complete las posiciones y, si corresponde, las notas.
2. Grabe con <kbd>Ctrl</kbd>+<kbd>S</kbd>. La pantalla controla los datos y muestra un resumen con la dirección, el motivo y cada posición: artículo, ubicación y cantidad. En una salida muestra también el **Disponible en la ubicación** en ese momento, que es informativo: el sistema lo vuelve a controlar al contabilizar.
3. Elija **Contabilizar**. El mensaje depende de las posiciones:
   - Si ninguna supera su umbral: **Documento de ajuste … contabilizado en la operación ….**, con el número del documento y el de la operación, que se consulta en [Visualizar operación](./visualizar-operacion).
   - Si todas lo superan: **Documento de ajuste …: la posición espera aprobación.** o **Documento de ajuste …: las … posiciones esperan aprobación.** No se registra ninguna operación todavía.
   - Si algunas lo superan: **Documento de ajuste …: … de … posiciones esperan aprobación; el resto se contabilizó en la operación ….**

El sistema vuelve a la pantalla inicial con el mismo depósito, la misma dirección y el mismo motivo: <kbd>F8</kbd> abre un documento vacío para el ajuste siguiente. **Cancelar** en el resumen vuelve al documento sin registrar nada.

Si una posición no se puede contabilizar, el mensaje empieza con su número (**Posición 0020: …**), la fila queda marcada y el foco va a su campo; no se registra ninguna posición del documento, ni siquiera como pendiente ([un documento se contabiliza completo](/referencia/reglas-de-negocio#documento-completo)). Corrija la fila y vuelva a grabar. Los mensajes de ubicación bloqueada y de capacidad nombran la ubicación en lugar de la posición.

## Cuando el ajuste espera aprobación {#aprobacion}

Cada artículo tiene, en cada depósito, un umbral para los ajustes de entrada y otro para los de salida, que fija el control central en [Gestionar umbrales de ajuste](./umbrales-de-ajuste). Una posición cuya cantidad supera el umbral de su dirección no mueve stock: queda **pendiente**. Una cantidad igual al umbral se contabiliza, y un artículo sin umbral no pide aprobación ([ajustes que esperan aprobación](/referencia/reglas-de-negocio#ajuste-con-aprobacion)).

La posición pendiente la aprueba o la rechaza otro usuario con el permiso `inventory.adjust.approve`, en la [Lista de solicitudes de ajuste](./lista-de-solicitudes-de-ajuste): nadie decide sobre su propio ajuste. Quienes pueden decidirla reciben un aviso en su bandeja de entrada. Al aprobarla, el sistema la contabiliza con los mismos controles de disponibilidad, ubicación y capacidad; una rechazada no mueve stock. El estado de cada posición del documento se consulta en [Visualizar documento de ajuste](./visualizar-documento-de-ajuste).

## Si se corta la conexión {#sin-respuesta}

Cada documento viaja con una clave propia que el sistema reconoce: si recibe dos veces el mismo documento, lo registra una sola vez.

Si al contabilizar no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown) y deja los datos fijos, sin poder cambiarlos. Vuelva a grabar sin cambiar nada: si el documento ya se había registrado, el sistema no lo repite y muestra su número; si no, lo registra. Si el primer envío todavía se está procesando, el mensaje es [`IDEMPOTENCY_REQUEST_IN_PROGRESS`](/referencia/mensajes#idempotency-request-in-progress): espere unos segundos y vuelva a grabar.

::: warning
Para cargar otro documento en lugar de reenviar el mismo, verifique primero en la [Lista de movimientos](./lista-de-movimientos) si el anterior quedó contabilizado y después salga de la transacción y vuelva a entrar. Así no se duplican los movimientos.
:::

## Movimientos que genera {#movimientos}

| Código | Dirección | Cuándo | Se revierte con |
| - | - | - | - |
| [712](/referencia/movimientos#mov-712) | Entrada | Ajuste de entrada por sobrante o por corrección | 711 |
| [551](/referencia/movimientos#mov-551) | Salida | Ajuste de salida por daño | 552 |
| [711](/referencia/movimientos#mov-711) | Salida | Ajuste de salida por pérdida o por corrección | 712 |

Cada posición contabilizada genera un movimiento con su número de posición. Una posición pendiente genera su movimiento recién al aprobarse; una rechazada no genera ninguno.
