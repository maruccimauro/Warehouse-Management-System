# Lista de movimientos (MB51)

La transacción `MB51` lista los **movimientos** del stock: cada entrada o salida de un artículo en una ubicación, con su código de movimiento, la cantidad, el saldo que dejó y quién lo registró. Cualquier usuario con sesión la puede abrir, para los depósitos que puede [consultar](/referencia/reglas-de-negocio#alcance-por-deposito), y está en el menú en **Logística ▸ Inventario**.

Todo cambio de stock queda registrado como una **operación**, y cada operación tiene sus movimientos: una transferencia de una posición, por ejemplo, genera una salida de la ubicación de origen y una entrada en la de destino. Los movimientos no se modifican ni se borran ([el libro de movimientos](/referencia/reglas-de-negocio#libro-de-movimientos)).

## Selección {#seleccion}

La transacción empieza con una [pantalla de selección](/primeros-pasos/pantallas-de-seleccion). Todos los criterios son opcionales: sin criterios, <kbd>F8</kbd> lista los movimientos de todos los depósitos que el usuario consulta.

### Depósito {#warehouse}

Restringe los depósitos con un valor, un rango, varios valores o un patrón con `*`. La [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda) (<kbd>F4</kbd>) ofrece los depósitos que el usuario consulta. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn); bórrelo para ver todos los depósitos.

Un depósito que el usuario no puede consultar no devuelve filas, igual que uno sin movimientos.

### SKU {#sku}

Restringe los artículos por SKU con un valor, un rango, varios valores o un [patrón](/primeros-pasos/pantallas-de-seleccion#patrones) con `*`: `TOR*` son los artículos que empiezan con `TOR`. La [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda) (<kbd>F4</kbd>) busca en el catálogo por SKU, nombre o código de barras.

### Ubicación {#location}

Restringe las ubicaciones por código, con los mismos criterios que el SKU: `A-01*` son las ubicaciones que empiezan con `A-01` en cada depósito elegido. La ayuda de búsqueda (<kbd>F4</kbd>) muestra depósito, zona, ubicación y estado, y ofrece solo las ubicaciones de los depósitos escritos en la selección; sin depósito, las de todos.

### Código de movimiento {#movement-code}

Restringe por [código de movimiento](/referencia/movimientos), el número de tres dígitos que indica qué originó el movimiento: `931` son las transferencias y el rango `551` a `562` reúne las bajas por daño, las diferencias manuales y las cargas iniciales con sus anulaciones. El código es un número: no admite patrones con `*` (**Código de movimiento: ingresar un número entero.**, [`INTEGER_EXPECTED`](/referencia/mensajes#integer-expected)).

### Usuario {#user}

Restringe por el código del usuario que registró la operación del movimiento, con un valor, un rango, varios valores o un patrón con `*`. La ayuda de búsqueda (<kbd>F4</kbd>) busca usuarios por código, nombre o email.

### Fecha {#date}

Restringe por el día del movimiento, con una fecha o un rango de fechas. La fecha se escribe o se elige en el calendario con <kbd>F4</kbd>; cada día abarca de las 00:00 a las 24:00 en la zona horaria del navegador ([fechas](/primeros-pasos/pantallas-de-seleccion#fechas)). Un rango con el desde posterior al hasta no ejecuta ([`RANGE_INVERTED`](/referencia/mensajes#range-inverted)).

## Resultado {#resultado}

La [lista](/primeros-pasos/listas) muestra un movimiento por fila, del más reciente al más antiguo:

| Columna | Contenido |
| - | - |
| **Fecha y hora** | Cuándo se registró el movimiento |
| **Depósito** | El depósito del movimiento |
| **Operación** y **Posición** | El número de la operación y la posición dentro de ella, de diez en diez (`0010`, `0020`) |
| **Código** | El código de movimiento, con enlace a su explicación en la [referencia de movimientos](/referencia/movimientos) |
| **Texto** | El texto del código, por ejemplo **Transferencia, salida** |
| **SKU**, **Nombre** y **Ubicación** | Qué artículo se movió y dónde |
| **Cantidad** | Las unidades que entraron (positiva) o salieron (negativa) |
| **Unidad base** | La unidad de medida de la cantidad y del saldo |
| **Saldo** | El físico de la existencia después del movimiento |
| **Usuario** | Quién registró la operación |

- Se ordena solo por **Fecha y hora**, de la más reciente a la más antigua o al revés.
- La lista no cuenta el total de movimientos: se recorre por [páginas](/primeros-pasos/listas#paginas) hacia adelante y hacia atrás, y no ofrece totales.
- La [exportación](/primeros-pasos/listas#exportar) toma hasta 5.000 movimientos; para el resto, restrinja la selección, por ejemplo por fecha.
- Doble clic o <kbd>Enter</kbd> en una línea abre su operación en [Visualizar operación](./visualizar-operacion).
- <kbd>F3</kbd> vuelve a la selección con los criterios cargados.
