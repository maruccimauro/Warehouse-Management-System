# Lista de stock (MMBE)

La transacción `MMBE` lista el stock por artículo y ubicación, con las cantidades física, reservada, bloqueada y disponible. Cualquier usuario con sesión la puede abrir, para los depósitos que puede [consultar](/referencia/reglas-de-negocio#alcance-por-deposito), y está en el menú en **Logística ▸ Inventario**.

Cada fila es una **existencia**: la cantidad de un artículo en una ubicación. La lista muestra solo las existencias con cantidad física; una ubicación que se vació no aparece.

## Selección {#seleccion}

La transacción empieza con una [pantalla de selección](/primeros-pasos/pantallas-de-seleccion). Todos los criterios son opcionales: sin criterios, <kbd>F8</kbd> lista el stock de todos los depósitos que el usuario consulta.

### Depósito {#warehouse}

Restringe los depósitos con un valor, un rango, varios valores o un patrón con `*`. La [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda) (<kbd>F4</kbd>) ofrece los depósitos que el usuario consulta. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn); bórrelo para ver todos los depósitos.

Un depósito que el usuario no puede consultar no devuelve filas, igual que uno sin stock.

### SKU {#sku}

Restringe los artículos por SKU con un valor, un rango, varios valores o un patrón con `*`:

| Entrada | Resultado |
| - | - |
| `TOR-M8` | Ese artículo |
| `TOR-M6` a `TOR-M8` | Los SKU del rango, en orden alfabético |
| `TOR*` | Los que empiezan con `TOR` |

Ver [patrones](/primeros-pasos/pantallas-de-seleccion#patrones). La [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda) (<kbd>F4</kbd>) busca en el catálogo por SKU, nombre o código de barras.

### Código de barras {#barcode}

El artículo con ese código de barras, escrito completo. Sirve para leerlo con un lector en lugar de escribir el SKU.

### Ubicación {#location}

Restringe las ubicaciones por código, con los mismos criterios que el SKU: `A-01*` son las ubicaciones que empiezan con `A-01` en cada depósito elegido. La ayuda de búsqueda (<kbd>F4</kbd>) muestra depósito, zona, ubicación y estado, y ofrece solo las ubicaciones de los depósitos y las zonas escritos en la selección; sin depósito, las de todos.

### Zona {#zone}

Restringe las zonas por código. Un código abarca la zona de ese código en cada depósito elegido: `ALM` con dos depósitos lista el stock de la zona `ALM` de los dos. La ayuda de búsqueda (<kbd>F4</kbd>) ofrece solo las zonas de los depósitos de la selección; sin depósito, las de todos.

### Categoría {#category}

Los artículos de esa categoría, elegida con <kbd>F4</kbd>. No incluye los de sus subcategorías. Una categoría que no existe no se acepta: al salir del campo se informa **La categoría … no existe.** y <kbd>F8</kbd> no ejecuta (**Categoría: el valor no existe.**, [`VALUE_NOT_FOUND`](/referencia/mensajes#value-not-found)).

## Resultado {#resultado}

La [lista](/primeros-pasos/listas) muestra una fila por existencia:

| Columna | Contenido |
| - | - |
| **Depósito**, **SKU**, **Nombre**, **Ubicación**, **Zona** | Dónde está y qué artículo es |
| **Físico** | La cantidad que está en la ubicación |
| **Reservado** | La parte del físico comprometida para un pedido |
| **Bloqueado** | La parte del físico en cuarentena, que no se puede usar. Se bloquea y se desbloquea con [Bloquear o desbloquear stock](./bloquear-o-desbloquear-stock) |
| **Disponible** | Lo que se puede usar: físico menos reservado menos bloqueado |
| **Unidad base** | La unidad de medida de todas las cantidades de la fila |
| **Último movimiento** | Fecha y hora del último movimiento de la existencia |

Las cantidades siguen la [regla de cantidades del stock](/referencia/reglas-de-negocio#cantidades-del-stock).

- Se ordena por depósito, SKU, ubicación, zona, físico o último movimiento. Sin otro orden, por SKU.
- La lista es paginada: no ofrece totales, porque sumarían solo la página visible ([totales](/primeros-pasos/listas#totales)).
- Doble clic o <kbd>Enter</kbd> en una fila abre la [lista de movimientos](./lista-de-movimientos) de esa existencia, con el depósito, el SKU y la ubicación ya cargados como criterios.
- <kbd>F3</kbd> vuelve a la selección con los criterios cargados.
