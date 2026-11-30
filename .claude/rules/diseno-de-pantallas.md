# Regla: diseño de pantallas, campos y grillas

Cómo se arma toda pantalla nueva o modificada: qué va en cada pantalla, cómo se declaran los campos, cómo se ayudan entre sí y cómo se muestran los datos en grilla. Decisiones del usuario del 30/11/2026, tomadas al probar MB1C; amplían ADR-016.

La regla no es bloqueante. Si una pantalla necesita apartarse, se plantea antes de implementarla diciendo con qué punto choca, por qué conviene apartarse y qué alternativa respeta la regla. No se aparta en silencio.

## 1. Pantalla inicial y pantalla de trabajo

Un documento que mueve stock se carga en dos pantallas, como MB1C o LT10 en SAP:

- **Pantalla inicial**: lo fijo del documento, lo que vale para todas sus posiciones (depósito, zona, dirección, motivo). Se valida con F8, que abre la pantalla de trabajo.
- **Pantalla de trabajo**: las notas del documento y la grilla de posiciones. Lo fijo se muestra arriba como solo lectura; para cambiarlo se vuelve con F3 (con el aviso de datos sin grabar si hay posiciones).

| Transacción | Pantalla inicial | Por posición |
| - | - | - |
| MB1C Cargar stock inicial | Depósito y zona, obligatorios | Artículo, cantidad y ubicación (el F4 muestra solo la zona elegida) |
| LT10 Transferir stock | Depósito | Artículo, cantidad, ubicación de origen y de destino |
| MB120 Ajustar stock | Depósito, dirección y motivo (un motivo por documento) | Artículo, cantidad y ubicación |
| MB130 Bloquear o desbloquear stock | Depósito, acción (bloquear o desbloquear) y, al bloquear, motivo propuesto | Al bloquear: artículo, ubicación, cantidad, motivo y notas. Al desbloquear: los bloqueos activos del depósito, con la cantidad a desbloquear |

Un dato va en uno de tres lugares, según cómo varía en el documento:

- **Fijo del documento** (igual para todas las posiciones): solo en la pantalla inicial, sin repetirse en las posiciones.
- **Propio de cada posición**: solo en la grilla, sin pedirse en la pantalla inicial.
- **Propuesto en la cabecera y modificable por posición** (como el motivo de MB130): la pantalla inicial pide un valor propuesto; cada posición nueva lo toma y se puede cambiar en su fila. Se graba siempre en la posición, completo aunque coincida con el propuesto, para que la posición se lea sola sin combinarla con la cabecera. Cambiar el propuesto no altera las posiciones ya cargadas (decisión del usuario del 30/11/2026).

Las transacciones que vengan (MB130, MBST, recepción, despacho, inventario) nacen con este patrón.

## 2. Diccionario de campos

Cada dato de la aplicación (artículo, depósito, zona, ubicación, cantidad, unidad de medida, estado, usuario, proveedor) se define **una sola vez**, como el elemento de datos de SAP. La definición reúne:

- etiqueta del campo y título de columna;
- tipo, formato y normalización (mayúsculas en los códigos);
- ayuda de búsqueda (F4) y verificación del valor escrito;
- clave de ayuda F1;
- dependencias de otros campos (punto 3);
- si la columna se puede sumar.

Los formularios, las pantallas de selección, las grillas y las listas de los F4 se refieren al dato por su identificador y toman todo de la definición. Una pantalla declara solo lo que es propio de ella (un título distinto, una celda especial, una columna oculta) como excepción puntual. Un dato que todavía no está en el diccionario se agrega al diccionario, no a la pantalla.

Consecuencia directa: un campo con un maestro detrás tiene F4 en toda pantalla donde aparece, porque el F4 viene con el dato y no hay que acordarse de ponerlo. Para elegir un valor no se usan paneles laterales ni árboles aparte (como el panel de zonas que tenía LX03): el valor es un campo con su F4.

## 3. Campos que dependen de otros

Un campo conoce los valores de los campos de los que depende, en la misma pantalla o en la misma fila de una grilla, y reacciona a ellos (pedido del usuario del 30/11/2026, al plantear LS10):

- **Qué ofrece:** el F4 y la verificación se filtran por esos valores. En LS10, con el depósito `CENTRAL`, el F4 de zona muestra solo las zonas de CENTRAL y una zona escrita a mano que no existe en CENTRAL da error. Si el campo del que depende tiene varios valores o un rango (pantalla de selección), el F4 ofrece lo de todos.
- **Cómo se comporta:** se deshabilita mientras falta el valor del que depende (la zona sin depósito), se vacía cuando ese valor cambia y lo cargado deja de valer, y puede volverse obligatorio u opcional según otro campo.

La dependencia se declara en el diccionario (la zona depende del depósito; la ubicación, del depósito y de la zona) y la pantalla solo ubica los campos. No se arma a mano en cada pantalla.

El F4 de ubicación muestra siempre las columnas **Depósito**, **Zona**, **Ubicación** y **Estado**, filtradas por los depósitos y zonas de la pantalla o de la fila.

## 4. Grillas armadas desde el diccionario

Toda tabla (listas, informes como MB51 y MB52, el resultado de un F4, la grilla de posiciones) usa `DataGrid`, y sus columnas se declaran como una lista de datos del diccionario en el orden en que se muestran (`['warehouse', 'zone', 'location', 'status']`). El título, el tipo, el formato y la suma salen de la definición, así que el mismo dato se titula y se ve igual en toda la aplicación. Una consulta nueva arma su tabla con esa lista, sin escribir columnas.

No se infieren las columnas de lo que devuelve la API: los títulos serían nombres técnicos sin traducir, no se sabría qué se suma ni cómo se formatea y cualquier campo nuevo de la respuesta aparecería en pantalla sin que nadie lo decida.

## 5. Grilla de posiciones

Las posiciones de un documento se cargan en una grilla editable sobre `DataGrid`, con filtro, orden, disposición y exportación como cualquier grilla:

- Columnas: **Pos.**, **Artículo** (con F4), **Descripción**, **Cantidad**, **UM** y las de ubicación que pida el documento. Descripción y UM se completan solas al ingresar el artículo y son de solo lectura.
- Se ven 10 filas. Cada fila se habilita al completar la anterior; al completar la décima aparece la undécima, y la rueda del mouse recorre las filas. No hay botón para agregar filas.
- Las posiciones se numeran de diez en diez (0010, 0020, 0030), y así se guardan en la base, como las posiciones de los pedidos y las entregas de SAP: se puede insertar una posición entre dos sin renumerar, y el número que muestran la pantalla, los mensajes, los listados y la reversión es siempre el mismo.

## 6. Cómo se aplica

- Antes de diseñar o modificar una pantalla, revisar esta regla, ADR-016 y `nomenclatura.md`.
- Las pantallas existentes se adaptan cuando se tocan; no se reescriben todas de una vez. Al adaptar una, se migran sus campos y columnas al diccionario.
- La wiki de cada pantalla que cambia se actualiza en el mismo lote (`wiki.md`).
