# Visualizar documento de ajuste (MB123)

La transacción `MB123` muestra un **documento de ajuste** completo: su cabecera y todas sus posiciones, cada una con su estado. Cualquier usuario con sesión la puede abrir, para los documentos de los depósitos que puede [consultar](/referencia/reglas-de-negocio#alcance-por-deposito), y está en el menú en **Logística ▸ Inventario**.

Un documento de ajuste se registra con [Ajustar stock](./ajustar-stock): tiene una dirección, un motivo y una o varias **posiciones**, cada una con un artículo, una ubicación y una cantidad. Se identifica por su número de diez dígitos (`5100000007`). Las posiciones que superan el umbral de aprobación de su artículo quedan pendientes hasta que otro usuario las decide, así que un mismo documento puede tener posiciones contabilizadas, pendientes, aprobadas y rechazadas. Esta transacción solo consulta: las posiciones pendientes se aprueban o se rechazan en la [Lista de solicitudes de ajuste](./lista-de-solicitudes-de-ajuste).

## Pantalla inicial {#pantalla-inicial}

### Documento de ajuste {#adjustment}

El número del documento. Se puede escribir sin los ceros de la izquierda: `5100000007` y `0005100000007` abren el mismo. <kbd>F8</kbd> abre el documento; si no existe, o es de un depósito que el usuario no consulta, se informa **El documento de ajuste … no existe.** ([`ADJUSTMENT_NOT_FOUND`](/referencia/mensajes#adjustment-not-found)).

El documento también se abre desde el **Documento origen** de [Visualizar operación](./visualizar-operacion#cabecera) y con doble clic en una fila de la [Lista de solicitudes de ajuste](./lista-de-solicitudes-de-ajuste). <kbd>F3</kbd> vuelve a la pantalla inicial con el número cargado.

## Cabecera {#cabecera}

| Dato | Contenido |
| - | - |
| **Documento de ajuste** | El número del documento |
| **Depósito** | El depósito del ajuste |
| **Dirección** | **Entrada** (suma stock) o **Salida** (lo resta) |
| **Motivo** | **Daño**, **Pérdida**, **Sobrante** o **Corrección**, uno para todo el documento |
| **Solicitante** y **Fecha de solicitud** | Quién registró el documento y cuándo |
| **Notas** | El texto que se escribió al registrarlo, si lo hay |

## Posiciones {#posiciones}

La [lista](/primeros-pasos/listas) muestra todas las posiciones del documento, una por fila:

| Columna | Contenido |
| - | - |
| **Posición** | El número de la posición, de diez en diez (`0010`, `0020`) |
| **Estado** | El estado de la posición ([estados de una posición de ajuste](/referencia/estados#adjustment-item)) |
| **SKU**, **Nombre** y **Ubicación** | Qué artículo se ajusta y dónde |
| **Cantidad** y **UM** | Las unidades del ajuste, en la unidad base del artículo |
| **Umbral** | El umbral de aprobación del artículo para la dirección del documento en el momento de registrarlo; vacío si el artículo no tenía umbral |
| **Operación** | La operación que contabilizó la posición, con enlace a [Visualizar operación](./visualizar-operacion); vacía mientras la posición está pendiente o si se rechazó |
| **Decidido por**, **Fecha de decisión** y **Notas de la decisión** | En una posición aprobada o rechazada, quién la decidió, cuándo y con qué notas; en un rechazo, las notas son el motivo |

Por ejemplo, un ajuste de salida por daño con tres posiciones puede mostrar la `0010` **Contabilizada** con su operación, la `0020` **Pendiente** y la `0030` **Rechazada** con el usuario que la rechazó y el motivo.
