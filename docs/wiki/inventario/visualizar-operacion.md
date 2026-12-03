# Visualizar operación (MB03)

La transacción `MB03` muestra una **operación** de stock: su cabecera, sus movimientos con lo revertido y lo vigente de cada uno, y las reversiones que se le hicieron. Cualquier usuario con sesión la puede abrir, para las operaciones de los depósitos que puede [consultar](/referencia/reglas-de-negocio#alcance-por-deposito), y está en el menú en **Logística ▸ Inventario**.

Una operación es el registro de un cambio de stock, por ejemplo una transferencia o un ajuste, y se identifica por su número de diez dígitos (`4900000012`). Cada operación tiene uno o varios [movimientos](/referencia/movimientos).

## Pantalla inicial {#pantalla-inicial}

### Operación {#operation}

El número de la operación. Se puede escribir sin los ceros de la izquierda: `4900000012` y `0004900000012` abren la misma. <kbd>F8</kbd> abre la operación; si no existe, o es de un depósito que el usuario no consulta, se informa **La operación … no existe.** ([`OPERATION_NOT_FOUND`](/referencia/mensajes#operation-not-found)).

La operación también se abre con doble clic o <kbd>Enter</kbd> en una línea de la [lista de movimientos](./lista-de-movimientos), o desde el número de otra operación en esta misma pantalla. <kbd>F3</kbd> vuelve a la pantalla inicial con el número cargado.

## Cabecera {#cabecera}

| Dato | Contenido |
| - | - |
| **Operación** | El número de la operación |
| **Tipo** | Qué operación es: **Transferencia**, **Ajuste positivo**, **Ajuste negativo** o **Reversión** |
| **Depósito** | El depósito de la operación |
| **Motivo** | En un ajuste, el motivo: **Daño**, **Pérdida**, **Sobrante**, **Corrección** o **Carga inicial** |
| **Documento origen** | El documento que generó la operación, cuando lo hay. Un ajuste se muestra como **Ajuste** y su número, con enlace a [Visualizar documento de ajuste](./visualizar-documento-de-ajuste) |
| **Revierte a** | En una reversión, la operación que revierte, con enlace para abrirla |
| **Usuario** y **Fecha y hora** | Quién registró la operación y cuándo |
| **Notas** | El texto que se escribió al registrarla, si lo hay |

## Movimientos {#movimientos}

La [lista](/primeros-pasos/listas) muestra un movimiento por fila, en el orden de las posiciones y con la salida antes que la entrada:

| Columna | Contenido |
| - | - |
| **Posición** | La posición de la operación a la que pertenece el movimiento, de diez en diez (`0010`, `0020`) |
| **Código** y **Texto** | El código de movimiento, con enlace a su explicación en la [referencia de movimientos](/referencia/movimientos), y su texto |
| **Dirección** | **Entrada** o **Salida** |
| **SKU**, **Nombre** y **Ubicación** | Qué artículo se movió y dónde |
| **Original** | Las unidades del movimiento |
| **Revertido** | Las unidades que ya se revirtieron |
| **Neto** | Las que siguen vigentes: original menos revertido |
| **Saldo** | El físico de la existencia después del movimiento |

Por ejemplo, una transferencia de 6 unidades de la que se revirtieron 2 muestra en cada movimiento original 6, revertido 2 y neto 4. La operación original no cambia al revertirse ([el libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos)).

La lista se carga completa: **Total** suma **Original**, **Revertido** o **Neto** ([totales](/primeros-pasos/listas#totales)).

## Reversiones {#reversiones}

Las operaciones que revirtieron a esta, con su número, fecha y usuario. Cada número abre su operación. Una operación sin reversiones lo indica con **La operación no tiene reversiones.**

## Revertir {#revertir}

El botón **Revertir** de la barra de la pantalla abre [Revertir operación](./revertir-operacion) con esta operación ya cargada. Aparece solo si el usuario tiene el permiso [`inventory.reverse`](/referencia/permisos#inventory-reverse) y la operación se puede revertir: es una transferencia, un ajuste o una carga inicial, y le queda saldo en alguna posición.
