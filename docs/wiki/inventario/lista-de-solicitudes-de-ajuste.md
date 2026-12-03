# Lista de solicitudes de ajuste (MB121)

La transacción `MB121` lista las **solicitudes de ajuste**: las posiciones de ajuste que superaron el umbral de aprobación de su artículo y esperan, o ya tuvieron, la decisión de otro usuario. Desde esta lista se **aprueban** o se **rechazan**. Cualquier usuario con sesión la puede abrir para consultar las solicitudes de los depósitos que puede [consultar](/referencia/reglas-de-negocio#alcance-por-deposito), por ejemplo para seguir el estado de un ajuste propio; aprobar y rechazar exige el permiso [`inventory.adjust.approve`](/referencia/permisos#inventory-adjust-approve). Está en el menú en **Logística ▸ Inventario**.

Un ajuste se registra con [Ajustar stock](./ajustar-stock) como un **documento de ajuste** con una o varias **posiciones**. Una posición cuya cantidad supera el umbral de aprobación de su artículo no mueve stock: queda **pendiente** ([ajustes que esperan aprobación](/referencia/reglas-de-negocio#ajuste-con-aprobacion)). Las posiciones que se contabilizaron al registrar el documento no son solicitudes y no aparecen en esta lista: se ven en [Visualizar documento de ajuste](./visualizar-documento-de-ajuste).

## Pantalla de selección {#seleccion}

Los criterios acotan la lista; un criterio vacío no restringe ([pantallas de selección](/primeros-pasos/pantallas-de-seleccion)). <kbd>F8</kbd> muestra la lista.

### Depósito {#warehouse}

Los depósitos de las solicitudes. Parte del depósito de los parámetros de usuario, si tiene uno.

### Estado de la posición {#adjustment-status}

**Pendiente** (`pending`), **Aprobada** (`approved`) o **Rechazada** (`rejected`), con <kbd>F4</kbd>. Parte de **Pendiente**, que es la bandeja de quien aprueba. Vacío, lista las tres ([estados de una posición de ajuste](/referencia/estados#adjustment-item)).

### SKU {#sku}

El artículo de la posición, con <kbd>F4</kbd>.

### Solicitante {#requester}

El usuario que registró el ajuste, con <kbd>F4</kbd>.

### Documento de ajuste {#adjustment}

El número de uno o varios documentos de ajuste.

## Lista {#lista}

La [lista](/primeros-pasos/listas) muestra una fila por posición, del documento más reciente al más antiguo:

| Columna | Contenido |
| - | - |
| **Documento** | El número del documento de ajuste, con enlace a [Visualizar documento de ajuste](./visualizar-documento-de-ajuste) |
| **Posición** y **Estado** | El número de la posición en su documento (`0020`) y su estado |
| **Depósito**, **Dirección** y **Motivo** | Los datos del documento: **Entrada** o **Salida**, y el motivo del ajuste |
| **SKU**, **Nombre** y **Ubicación** | Qué artículo se ajusta y dónde |
| **Cantidad** y **UM** | Las unidades de la posición, en la unidad base del artículo |
| **Disponible** | El disponible actual del artículo en la ubicación. En una salida pendiente, indica si todavía alcanza para aprobarla |
| **Umbral** | El umbral de aprobación vigente al registrar el ajuste |
| **Solicitante** y **Fecha de solicitud** | Quién registró el ajuste y cuándo |
| **Decidido por**, **Fecha de decisión** y **Notas de la decisión** | En una posición aprobada o rechazada, quién la decidió, cuándo y con qué notas |
| **Operación** | En una posición aprobada, la operación que la contabilizó, con enlace a [Visualizar operación](./visualizar-operacion) |

Doble clic o <kbd>Enter</kbd> en una fila abre su documento en [Visualizar documento de ajuste](./visualizar-documento-de-ajuste). <kbd>F3</kbd> vuelve a la pantalla de selección.

## Aprobar o rechazar {#decidir}

Con el permiso [`inventory.adjust.approve`](/referencia/permisos#inventory-adjust-approve), la lista tiene una casilla por fila y los botones **Aprobar** y **Rechazar** en la barra de la pantalla:

1. Marque las posiciones pendientes que quiere decidir. Todas tienen que ser del mismo documento de ajuste.
2. Pulse **Aprobar** o **Rechazar**. El diálogo muestra las posiciones con su cantidad y el disponible de su ubicación.
3. En **Notas de la decisión** escriba el motivo. Al rechazar es obligatorio y el botón **Rechazar** del diálogo se habilita recién con el texto; al aprobar es opcional. El texto se guarda en cada posición decidida.
4. Confirme con **Aprobar** o **Rechazar**. **Cancelar** cierra el diálogo sin decidir nada.

Al aprobar, el sistema contabiliza las posiciones juntas en una operación nueva del documento, con los mismos controles de disponibilidad, ubicación y capacidad que cualquier movimiento, y lo informa con **Documento de ajuste …: … posiciones aprobadas y contabilizadas en la operación ….** Al rechazar, las posiciones no mueven stock y el mensaje es **Documento de ajuste …: … posiciones rechazadas.** La lista se actualiza con el estado nuevo.

La decisión se aplica a todas las posiciones marcadas o a ninguna ([una acción con varias posiciones se hace entera](/referencia/reglas-de-negocio#documento-completo)). Si una no se puede contabilizar, por ejemplo porque el disponible ya no alcanza, el mensaje empieza con **Posición … del documento de ajuste …:** y explica el motivo ([`INSUFFICIENT_STOCK`](/referencia/mensajes#insufficient-stock)); todas siguen pendientes. Corrija la causa o desmarque esa posición y vuelva a decidir.

### Notas de la decisión {#decision-notes}

El motivo de la decisión, hasta 500 caracteres. Obligatorio al rechazar, opcional al aprobar. Se guarda en cada posición decidida y se ve en la columna **Notas de la decisión** de esta lista y de [Visualizar documento de ajuste](./visualizar-documento-de-ajuste#posiciones).

::: info
Una posición pendiente no aparta stock: entre la solicitud y la aprobación, el disponible puede cambiar. El sistema lo vuelve a controlar al aprobar.
:::

### Cuándo no se puede decidir {#no-se-puede-decidir}

Antes de abrir el diálogo, la pantalla controla lo marcado y explica por qué no sigue:

| Situación | Mensaje |
| - | - |
| No hay ninguna posición marcada | [`NOTHING_TO_DECIDE`](/referencia/mensajes#nothing-to-decide) |
| Las posiciones son de varios documentos | [`ADJUSTMENT_ITEMS_FROM_SEVERAL_DOCUMENTS`](/referencia/mensajes#adjustment-items-from-several-documents) |
| Una posición ya está aprobada o rechazada | [`ADJUSTMENT_ITEM_NOT_PENDING`](/referencia/mensajes#adjustment-item-not-pending) |
| El documento lo registró el propio usuario | [`SELF_APPROVAL_NOT_ALLOWED`](/referencia/mensajes#self-approval-not-allowed) |

El sistema aplica los mismos controles al recibir la decisión: si otro usuario decidió la posición un instante antes, la respuesta es [`ADJUSTMENT_ITEM_NOT_PENDING`](/referencia/mensajes#adjustment-item-not-pending) y no se decide ninguna.

## Desde la bandeja de entrada {#bandeja}

Cuando un ajuste deja posiciones pendientes, quienes pueden aprobarlas en ese depósito reciben un aviso en la [bandeja de entrada](/primeros-pasos/bandeja-de-entrada#avisos). Abrir el aviso abre esta lista directamente con las posiciones pendientes de ese documento, sin pasar por la pantalla de selección.

## Si no llega la respuesta {#reenvio}

Cada decisión viaja con una clave propia que el sistema reconoce: si recibe dos veces la misma decisión, la registra una sola vez. Si no llega la respuesta del servidor, la pantalla informa [`POSTING_RESULT_UNKNOWN`](/referencia/mensajes#posting-result-unknown): vuelva a confirmar la misma decisión sin cambiar nada.
