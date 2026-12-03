# Mensajes

La barra de estado informa el resultado de cada acción. Cuando una acción no se realiza (mensaje E) o se realiza con una observación (mensaje W), el mensaje lleva un código entre paréntesis, por ejemplo **El depósito está inactivo. (WAREHOUSE_INACTIVE)**. El código es un enlace a esta página, que explica qué significa cada uno y qué hacer. Los códigos son estables: el texto del mensaje puede cambiar, el código no.

Algunos mensajes los emite el servidor al rechazar una operación; otros, la propia pantalla, antes de enviar nada, cuando lo ingresado no puede funcionar (por ejemplo, una plantilla que supera el límite de un lote).

## Sesión y acceso {#sesion-y-acceso}

### `INVALID_CREDENTIALS` {#invalid-credentials}

El correo electrónico o la contraseña no son correctos. El mensaje es el mismo en los dos casos, para no revelar qué cuentas existen.

**Qué hacer:** verifique el correo y la contraseña. Si no la recuerda, pida al administrador que la resetee.

### `USER_INACTIVE` {#user-inactive}

La cuenta está desactivada. El mensaje aparece solo con la contraseña correcta.

**Qué hacer:** contacte al administrador para que reactive la cuenta.

### `PASSWORD_CHANGE_REQUIRED` {#password-change-required}

La contraseña es inicial o fue reseteada por el administrador, y hay que cambiarla antes de continuar. El sistema muestra la pantalla de [cambio de contraseña](/primeros-pasos/ingreso#cambio-obligatorio).

**Qué hacer:** elija una contraseña nueva.

### `UNAUTHENTICATED` {#unauthenticated}

La sesión expiró, se cerró desde otro lugar (por ejemplo, al cambiar la contraseña en otro equipo) o no se inició.

**Qué hacer:** vuelva a ingresar. Los datos que no se grabaron antes de expirar la sesión se pierden.

### `FORBIDDEN` {#forbidden}

El usuario no tiene el permiso que la acción exige. Un depósito no asignado se informa con [`WAREHOUSE_NOT_ASSIGNED`](#warehouse-not-assigned).

**Qué hacer:** si la tarea corresponde a su puesto, pida al administrador el rol que falta. La [referencia de permisos](./permisos) indica qué rol tiene cada permiso.

### `WAREHOUSE_NOT_ASSIGNED` {#warehouse-not-assigned}

El usuario consulta el depósito, pero no opera en él: no está entre sus depósitos asignados y no tiene [`warehouses.operate_all`](./permisos#warehouses-operate-all). Lo informa la pantalla al elegir el depósito, por ejemplo **No opera en el depósito NORTE.**, y también el servidor si la acción llega a enviarse. No se graba nada.

**Qué hacer:** elija un depósito con **Sí** en la columna **Opera** de la [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda#deposito). Si la tarea corresponde a ese depósito, pida al administrador que se lo asigne.

### `TOO_MANY_REQUESTS` {#too-many-requests}

Se hicieron demasiadas peticiones en poco tiempo y el sistema las frena por un momento. Pasa con los intentos de ingreso con una contraseña incorrecta, con un uso de la aplicación mucho más intenso que el normal y con muchas contabilizaciones de stock seguidas del mismo usuario, por ejemplo un documento enviado una y otra vez. El límite es por usuario: no afecta a los demás. Lo que se rechazó con este mensaje no se registró.

**Qué hacer:** espere el tiempo indicado, o un minuto, antes de volver a intentar. Un documento de stock se puede volver a grabar sin cambios: se registra una sola vez.

### `CSRF_TOKEN_MISMATCH` {#csrf-token-mismatch}

La página estuvo inactiva demasiado tiempo y su clave de seguridad expiró.

**Qué hacer:** recargue la página e intente de nuevo.

### `SESSION_REQUIRED` {#session-required}

El ingreso se intentó sin una sesión del navegador, por ejemplo desde un programa externo. No ocurre al usar la aplicación.

**Qué hacer:** ingrese desde la pantalla de inicio de sesión.

## Datos maestros {#datos-maestros}

### `VALIDATION_FAILED` {#validation-failed}

Uno o más datos no son válidos. Cada campo con error muestra el motivo debajo y el primero aparece en la barra de estado ([formularios](/primeros-pasos/formularios#errores)).

**Qué hacer:** corrija los campos marcados y vuelva a grabar.

### `VALUE_ALREADY_EXISTS` {#value-already-exists}

El valor ya está registrado y debe ser único: el código de un depósito, de una zona o de una ubicación dentro del depósito, el código o el email de un usuario, el SKU o el código de barras de un artículo, el identificador fiscal de un proveedor o el código del proveedor entre sus artículos. También se informa al vincular a un proveedor un artículo que ya tiene vinculado.

**Qué hacer:** use otro valor o busque el registro existente.

### `INVALID_STATE_TRANSITION` {#invalid-state-transition}

El cambio de estado no está permitido desde el estado actual. Por ejemplo, una ubicación bloqueada no se desactiva: primero se desbloquea. Los cambios posibles de cada objeto están en la [referencia de estados](./estados).

**Qué hacer:** lleve el objeto a un estado desde el que el cambio esté permitido.

### `WAREHOUSE_INACTIVE` {#warehouse-inactive}

El depósito está inactivo y no admite operaciones, como bloquear o desbloquear ubicaciones. Sí admite la consulta y el mantenimiento de sus zonas y ubicaciones.

**Qué hacer:** opere sobre otro depósito o pida su reactivación a quien administra los depósitos.

### `WAREHOUSE_NOT_EMPTY` {#warehouse-not-empty}

El depósito no se desactivó porque alguna de sus ubicaciones todavía tiene stock físico. Un depósito inactivo no admite movimientos, así que ese stock no podría salir.

**Qué hacer:** saque el stock de todas las ubicaciones del depósito y vuelva a desactivarlo. El nombre y la dirección se pueden modificar igual mientras el depósito tiene stock.

### `LOCATION_NOT_EMPTY` {#location-not-empty}

La ubicación no se desactivó porque todavía tiene stock físico de algún artículo. Una ubicación inactiva no admite movimientos, así que ese stock no podría salir.

**Qué hacer:** saque el stock de la ubicación y vuelva a desactivarla. Las coordenadas, la zona y la capacidad se pueden modificar igual mientras la ubicación tiene stock.

### `CATEGORY_HIERARCHY_CYCLE` {#category-hierarchy-cycle}

La categoría padre elegida es la propia categoría o una de sus subcategorías: el cambio cerraría un ciclo en la jerarquía.

**Qué hacer:** elija como padre una categoría que no dependa de la que está modificando.

### `CATEGORY_HIERARCHY_TOO_DEEP` {#category-hierarchy-too-deep}

La jerarquía de categorías superaría los 5 niveles, contando la raíz. Al mover una categoría se mueven también sus subcategorías, que cuentan para el límite.

**Qué hacer:** elija un padre de un nivel más alto o reorganice la rama.

### `LAST_ADMINISTRATOR` {#last-administrator}

El cambio dejaría el sistema sin ningún administrador activo, al quitar el rol o desactivar la cuenta.

**Qué hacer:** asigne antes el rol Administrador a otro usuario activo.

### `CRITICAL_ROLE_CONFIRMATION_REQUIRED` {#critical-role-confirmation-required}

La grabación asigna un [rol crítico](/referencia/reglas-de-negocio#roles-criticos) (Administrador, Gerente de operaciones o Jefe de operaciones) sin su confirmación. La ficha del usuario pide la confirmación antes de grabar; este mensaje aparece si la confirmación no llegó al servidor, por ejemplo porque otro usuario cambió los roles mientras tanto.

**Qué hacer:** vuelva a grabar y escriba la frase de confirmación que pide el diálogo.

### `SELF_DEACTIVATION_NOT_ALLOWED` {#self-deactivation-not-allowed}

Un usuario no puede desactivar su propia cuenta.

**Qué hacer:** si la cuenta debe desactivarse, pídalo a otro administrador.

## Inventario {#inventario}

### `ADJUSTMENT_ITEM_NOT_PENDING` {#adjustment-item-not-pending}

Una de las posiciones que se quieren aprobar o rechazar ya no está pendiente: se contabilizó al registrar el ajuste, o ya la aprobó o la rechazó otro usuario. El mensaje indica el número de la posición. No se decide ninguna de las posiciones marcadas.

**Qué hacer:** actualice la [lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste) con <kbd>F3</kbd> y <kbd>F8</kbd>, desmarque esa posición y vuelva a decidir las demás.

### `SELF_APPROVAL_NOT_ALLOWED` {#self-approval-not-allowed}

El documento de ajuste lo registró el mismo usuario que quiere aprobarlo o rechazarlo. Nadie decide sobre su propio ajuste, aunque tenga el permiso de aprobar ([ajustes que esperan aprobación](./reglas-de-negocio#ajuste-con-aprobacion)). No se decide ninguna posición.

**Qué hacer:** la decisión la toma otro usuario con el permiso [`inventory.adjust.approve`](./permisos#inventory-adjust-approve) en ese depósito, que recibe el aviso en su bandeja de entrada.

### `SYSTEM_LOCATION_NOT_ALLOWED` {#system-location-not-allowed}

Una posición tiene como destino una ubicación de sistema (RECEPCION, PACKING o DESPACHO). Esas ubicaciones solo las cargan sus propios procesos, así que no admiten una transferencia, un ajuste positivo ni una carga inicial. El mensaje indica el número de la posición y la ubicación. No se registra ninguna posición de la operación.

**Qué hacer:** cambie la ubicación de esa posición por una de almacenamiento y vuelva a enviar la operación. Los [movimientos](./movimientos) explican qué operación admite cada ubicación.

### `SAME_SOURCE_AND_DESTINATION` {#same-source-and-destination}

Una posición de una [transferencia](/inventario/transferir-stock) tiene la misma ubicación como origen y como destino. El mensaje indica el número de la posición y la ubicación. No se registra ninguna posición.

**Qué hacer:** cambie la ubicación de destino de esa posición.

### `INSUFFICIENT_STOCK` {#insufficient-stock}

La cantidad que se quiere retirar de una ubicación supera el disponible del artículo en ella. El mensaje indica el artículo, la ubicación, el disponible y la cantidad pedida, y en un documento con posiciones, el número de la posición. No se registra ninguna posición.

**Qué hacer:** baje la cantidad al disponible o retire de otra ubicación. La [Lista de stock](/inventario/lista-de-stock) muestra el disponible de cada ubicación.

### `RESERVED_STOCK_NOT_AVAILABLE` {#reserved-stock-not-available}

El físico de la ubicación alcanza, pero una parte está reservada para pedidos y lo que queda disponible no cubre la cantidad pedida. Lo reservado no se mueve ni se retira ([cantidades del stock](./reglas-de-negocio#cantidades-del-stock)). No se registra ninguna posición.

**Qué hacer:** mueva solo el disponible que informa el mensaje, o retire de otra ubicación.

### `LOCATION_BLOCKED` {#location-blocked}

La ubicación de origen o de destino no está activa: está [bloqueada](./estados#location-blocked), en conteo o inactiva, y no admite movimientos. El mensaje indica la ubicación. No se registra ninguna posición.

**Qué hacer:** use otra ubicación o pida que la desbloqueen en [Bloquear o desbloquear ubicación](/estructura-del-deposito/bloqueo-de-ubicaciones).

### `LOCATION_CAPACITY_EXCEEDED` {#location-capacity-exceeded}

La ubicación de destino tiene una capacidad máxima y lo que llega la supera. El mensaje indica la capacidad, lo que tiene y lo que agrega la operación. No se registra ninguna posición.

**Qué hacer:** reparta la cantidad entre varias ubicaciones de destino.

### `PRODUCT_NOT_OPERABLE` {#product-not-operable}

El artículo está [bloqueado](./estados#product-blocked): admite solo ajustes, inventario físico y reversiones, no una transferencia. El mensaje indica el artículo. No se registra ninguna posición.

**Qué hacer:** quite el artículo del documento; quien administra el catálogo decide si se desbloquea.

### `OPERATION_NOT_REVERSIBLE` {#operation-not-reversible}

La operación no se revierte desde [Revertir operación](/inventario/revertir-operacion): es una reversión, es de un documento que se revierte desde el propio documento, o tiene una posición que tomó stock reservado para un pedido. No se registra nada.

**Qué hacer:** para deshacer una reversión, vuelva a registrar la operación original; para una operación de un documento, revierta desde el documento.

### `REVERSAL_EXCEEDS_REMAINING` {#reversal-exceeds-remaining}

La cantidad a revertir de una posición supera su saldo: lo original menos lo que ya revirtieron reversiones anteriores. Puede pasar porque otro usuario revirtió la posición mientras tanto. El mensaje indica la posición y el saldo. No se revierte ninguna posición.

**Qué hacer:** baje la cantidad al saldo que informa el mensaje. [Visualizar operación](/inventario/visualizar-operacion) muestra lo revertido de cada movimiento.

### `STOCK_BLOCK_NOT_ACTIVE` {#stock-block-not-active}

El bloqueo ya está liberado por completo: otro usuario desbloqueó lo que le quedaba. El mensaje indica el bloqueo. No se desbloquea ninguno de los bloqueos del envío.

**Qué hacer:** vuelva a la pantalla inicial con <kbd>F3</kbd> y abra de nuevo los bloqueos activos con <kbd>F8</kbd>; el bloqueo liberado ya no aparece.

### `STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING` {#stock-block-release-exceeds-remaining}

La cantidad a desbloquear supera lo que el bloqueo tiene pendiente. Puede pasar porque otro usuario desbloqueó una parte mientras tanto. El mensaje indica el bloqueo, lo pendiente y lo pedido. No se desbloquea ninguno de los bloqueos del envío.

**Qué hacer:** baje la cantidad a lo pendiente que informa el mensaje.

## Mensajes de las pantallas {#mensajes-de-pantallas}

La pantalla los emite al verificar lo ingresado, antes de consultar o grabar.

### `REQUIRED_FIELDS_MISSING` {#required-fields-missing}

Falta completar un campo obligatorio de una [pantalla de selección](/primeros-pasos/pantallas-de-seleccion) o de una posición de un documento, o el documento no tiene ninguna posición. El mensaje indica el campo y, en un documento, el número de la posición. El foco va al campo.

**Qué hacer:** complete el campo y vuelva a ejecutar o a grabar.

### `VALUE_NOT_FOUND` {#value-not-found}

El valor escrito en un campo con [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda#verificacion) no está entre los valores posibles: no existe o no está disponible para el usuario, por ejemplo un depósito no asignado o una zona de sistema donde solo se admiten zonas propias.

**Qué hacer:** elija el valor con <kbd>F4</kbd> o corrija lo escrito.

### `INTEGER_EXPECTED` {#integer-expected}

Un criterio numérico de una pantalla de selección o la cantidad de una posición tiene un valor que no es un número entero, o la cantidad no es mayor que cero.

**Qué hacer:** escriba un número entero, sin decimales ni letras.

### `RANGE_LOW_MISSING` {#range-low-missing}

Un rango tiene el valor **hasta** pero no el **desde**.

**Qué hacer:** complete el desde, o pase el valor al desde si busca un único valor.

### `RANGE_INVERTED` {#range-inverted}

En un rango numérico o de fechas, el desde es mayor que el hasta.

**Qué hacer:** intercambie los límites.

### `PATTERN_IN_RANGE` {#pattern-in-range}

Un rango tiene el comodín `*`. Los [patrones](/primeros-pasos/pantallas-de-seleccion#patrones) solo se admiten en valores individuales.

**Qué hacer:** use un valor individual con `*`, por ejemplo `A-01*`, o quite el comodín del rango.

### `GRID_EXPORT_TRUNCATED` {#grid-export-truncated}

Mensaje W. La [exportación](/primeros-pasos/listas#exportar) de una lista paginada se detuvo en las primeras 5.000 filas: el archivo no tiene todo el resultado.

**Qué hacer:** restrinja la selección o los filtros y exporte por partes.

### `LOCATION_NOT_FOUND` {#location-not-found}

La ubicación indicada no existe en el depósito. La ficha no se abre o, en un documento, el mensaje indica el número de la posición y no se contabiliza.

**Qué hacer:** verifique el depósito y el código, o busque la ubicación con <kbd>F4</kbd>.

### `LOCATION_NOT_IN_ZONE` {#location-not-in-zone}

La ubicación de una posición de [Cargar stock inicial](/inventario/cargar-stock-inicial#location) existe en el depósito pero no es de la zona elegida en la pantalla inicial. El mensaje indica el número de la posición, la ubicación y la zona; no se contabiliza ninguna posición.

**Qué hacer:** corrija la ubicación o búsquela con <kbd>F4</kbd>, que ofrece solo las de la zona. Si la carga es de otra zona, vuelva a la pantalla inicial con <kbd>F3</kbd> y elíjala.

### `LOCATION_BATCH_TOO_LARGE` {#location-batch-too-large}

La plantilla de [Crear múltiples ubicaciones](/estructura-del-deposito/crear-multiples-ubicaciones#limite) crea más ubicaciones que el máximo por lote (2.000). El mensaje indica la cantidad calculada y el máximo; no se crea ninguna ubicación.

**Qué hacer:** divida la estructura en varios lotes, por ejemplo uno por grupo de pasillos.

### `PRODUCT_NOT_FOUND` {#product-not-found}

No existe un artículo con el SKU indicado, ni con ese código de barras en los campos que lo aceptan. La ficha no se abre, al vincular un artículo a un proveedor el vínculo no se graba y, en un documento, el mensaje indica el número de la posición y no se contabiliza.

**Qué hacer:** verifique el SKU o busque el artículo con <kbd>F4</kbd>, por nombre o por código de barras.

### `SUPPLIER_NOT_FOUND` {#supplier-not-found}

No existe un proveedor con el número indicado. La ficha no se abre.

**Qué hacer:** verifique el número o busque el proveedor con <kbd>F4</kbd> por nombre o identificador fiscal.


### `USER_NOT_FOUND` {#user-not-found}

No existe un usuario con el código indicado. La ficha no se abre.

**Qué hacer:** verifique el código o busque el usuario con <kbd>F4</kbd> por nombre o email. Para darlo de alta, use [Crear usuario](/usuarios/crear-usuario).

### `OPERATION_NOT_FOUND` {#operation-not-found}

No existe una operación con el número indicado en los depósitos que el usuario consulta. La operación no se abre.

**Qué hacer:** verifique el número, o búsquela en la [lista de movimientos](/inventario/lista-de-movimientos) por artículo, ubicación o fecha.

### `ADJUSTMENT_NOT_FOUND` {#adjustment-not-found}

No existe un documento de ajuste con el número indicado en los depósitos que el usuario consulta. El documento no se abre.

**Qué hacer:** verifique el número. El número del documento lo informa [Ajustar stock](/inventario/ajustar-stock) al contabilizarlo, y aparece como **Documento origen** en [Visualizar operación](/inventario/visualizar-operacion#cabecera).

### `OPERATION_FULLY_REVERSED` {#operation-fully-reversed}

La operación ya está revertida por completo: ninguna posición tiene saldo para revertir. [Revertir operación](/inventario/revertir-operacion) no abre la pantalla de trabajo.

**Qué hacer:** verifique el número. Las reversiones de la operación se ven en [Visualizar operación](/inventario/visualizar-operacion#reversiones).

### `NOTHING_TO_REVERSE` {#nothing-to-reverse}

Se grabó en [Revertir operación](/inventario/revertir-operacion) sin escribir ninguna cantidad a revertir. No se registra nada.

**Qué hacer:** escriba la cantidad en las posiciones que quiere revertir, o use **Revertir saldo completo** para completar todas con su saldo.

### `NOTHING_TO_UNBLOCK` {#nothing-to-unblock}

Se grabó en [Bloquear o desbloquear stock](/inventario/bloquear-o-desbloquear-stock) con la acción **Desbloquear** sin escribir ninguna cantidad a desbloquear. No se registra nada.

**Qué hacer:** escriba la cantidad en los bloqueos que quiere desbloquear, o use **Desbloquear todo lo pendiente**.

### `NOTHING_TO_DECIDE` {#nothing-to-decide}

Se pulsó **Aprobar** o **Rechazar** en la [lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste) sin marcar ninguna posición. No se decide nada.

**Qué hacer:** marque la casilla de las posiciones pendientes que quiere decidir y vuelva a pulsar el botón.

### `ADJUSTMENT_ITEMS_FROM_SEVERAL_DOCUMENTS` {#adjustment-items-from-several-documents}

Las posiciones marcadas en la [lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste) son de más de un documento de ajuste. Una aprobación o un rechazo decide posiciones de un solo documento. No se decide nada.

**Qué hacer:** deje marcadas solo las posiciones de un documento, decídalas, y repita con el documento siguiente.

### `SUPPLIER_PRODUCT_NOT_FOUND` {#supplier-product-not-found}

El artículo existe, pero no está vinculado al proveedor indicado. La ficha no se abre.

**Qué hacer:** verifique el proveedor y el artículo, o vincúlelos con [Crear artículo del proveedor](/proveedores/crear-articulo-del-proveedor).

## Errores técnicos {#errores-tecnicos}

Estos errores no dependen de los datos ingresados. Si se repiten, informe el código y la hora al administrador.

### `NETWORK_ERROR` {#network-error}

No fue posible conectar con el servidor: sin conexión de red o servidor no disponible. Lo informa la aplicación, sin respuesta del servidor.

**Qué hacer:** verifique la conexión e intente de nuevo.

### `SERVICE_UNAVAILABLE` {#service-unavailable}

El servidor no puede atender la solicitud en este momento, por ejemplo durante un mantenimiento.

**Qué hacer:** intente de nuevo en unos minutos.

### `CONCURRENCY_CONFLICT` {#concurrency-conflict}

Otra operación modificaba los mismos datos al mismo tiempo y el servidor no pudo completar la suya después de varios intentos. La operación no se realizó y no quedó ningún cambio a medias.

**Qué hacer:** repita la operación en unos segundos. Si el mensaje se repite, contacte al administrador.

### `INTERNAL_ERROR` {#internal-error}

Ocurrió un error inesperado en el servidor. La operación no se realizó.

**Qué hacer:** intente de nuevo; si continúa, contacte al administrador.

### `INVALID_RESPONSE` {#invalid-response}

La respuesta del servidor no tiene el formato que la aplicación espera. Suele ocurrir con una pestaña abierta durante la publicación de una versión nueva.

**Qué hacer:** recargue la página.

### `NOT_FOUND` {#not-found}

El recurso no existe, o pertenece a un depósito que el usuario no puede consultar.

**Qué hacer:** verifique el código o la dirección.

### `IDEMPOTENCY_REQUEST_IN_PROGRESS` {#idempotency-request-in-progress}

El mismo documento ya se está procesando: el primer envío todavía no terminó, por ejemplo después de una conexión lenta. El sistema no lo registra dos veces.

**Qué hacer:** espere unos segundos y vuelva a grabar sin cambiar los datos. Si el documento ya se contabilizó, la pantalla muestra su número.

### `IDEMPOTENCY_KEY_REQUIRED` {#idempotency-key-required}

Una operación que modifica stock llegó sin la clave que la protege de ejecutarse dos veces ante un reenvío. La operación no se realizó. Lo evita la aplicación; no debería verse al usarla.

**Qué hacer:** informe el error al administrador.

### `IDEMPOTENCY_KEY_REUSED` {#idempotency-key-reused}

El sistema ya recibió y registró un documento enviado desde la misma pantalla, y el envío nuevo trae otros datos. Pasa cuando se perdió la respuesta del primer envío: el documento nuevo no se registra, para no duplicar movimientos.

**Qué hacer:** verifique en la [Lista de movimientos](/inventario/lista-de-movimientos) si el documento anterior quedó contabilizado. Para cargar uno nuevo, salga de la transacción y vuelva a entrar.

### `POSTING_RESULT_UNKNOWN` {#posting-result-unknown}

Al contabilizar un documento no llegó la respuesta del servidor, por un corte de red o un servidor que no respondió a tiempo, y no se sabe si el documento quedó registrado. Lo informa la pantalla. Los datos del documento quedan fijos hasta saberlo.

**Qué hacer:** vuelva a grabar sin cambiar los datos. Si el documento ya se había contabilizado, el sistema no lo repite y muestra el número de la operación; si no, lo contabiliza. Para cargar otro documento en su lugar, verifique primero en la [Lista de movimientos](/inventario/lista-de-movimientos) que el anterior no se haya registrado y después salga de la transacción y vuelva a entrar.

## Errores de la solicitud {#errores-de-solicitud}

Los siguientes códigos indican una solicitud que el servidor no acepta por su forma. La aplicación no las genera en el uso normal.

**Qué hacer:** recargue la página; si continúa, informe el código al administrador.

### `BAD_REQUEST` {#bad-request}

La solicitud está mal formada.

### `METHOD_NOT_ALLOWED` {#method-not-allowed}

La operación no existe para ese recurso.

### `CONFLICT` {#conflict}

La solicitud entra en conflicto con el estado actual del recurso.

### `PAYLOAD_TOO_LARGE` {#payload-too-large}

Los datos enviados superan el tamaño máximo admitido.

### `UNSUPPORTED_MEDIA_TYPE` {#unsupported-media-type}

Los datos se enviaron en un formato que el servidor no admite.

### `HTTP_ERROR` {#http-error}

Error del servidor sin un código más específico.
