# ADR-016: Interfaz inspirada en SAP GUI

- Estado: Aceptado
- Fecha: 23/11/2026 (aceptado el 24/11/2026, al cerrar E2.00, E2.17 y E2.18)
- Relacionados: ADR-009, ADR-010, ADR-014

## Contexto

SAP es la referencia funcional del sistema (movimientos, reversiones y estados de documentos, ADR-014). Quien opera un depósito con SAP trabaja con un conjunto de mecánicas de interfaz que resuelven bien el uso intensivo con teclado: un árbol de transacciones, códigos para abrir cada pantalla sin pasar por el menú, grillas de datos con orden, filtros y totales, ayudas de búsqueda sobre cada campo y una barra de estado que informa el resultado de cada acción.

La interfaz necesita una dirección visual y de interacción común antes de que E2 agregue las primeras pantallas de datos maestros. Sin ella, cada pantalla resuelve por su cuenta la navegación, las tablas y la selección de valores.

## Decisión

### Mecánicas que se toman de SAP GUI

| Pieza | En SAP | En el WMS |
| - | - | - |
| Árbol de transacciones | SAP Easy Access, con carpeta de favoritos y la opción de mostrar nombres técnicos | Panel lateral con el árbol por área funcional, favoritos y opción de mostrar los códigos. Desde E2 se filtra por los permisos del usuario |
| Campo de comando | Código de transacción, `/nXXXX` en la misma ventana, `/oXXXX` en una ventana nueva, `/n` para salir de la transacción | Las mismas formas, con historial y sugerencias. Desviación: un código sin prefijo abre la transacción también desde dentro de otra, sin exigir `/n` |
| Rutas | No aplica | Cada transacción es una ruta (`/t/MIGO`): el botón atrás del navegador, los enlaces y las pestañas funcionan |
| Barra de herramientas estándar | Confirmar, grabar, atrás, finalizar, cancelar | Confirmar, grabar, atrás, finalizar y agregar a favoritos. Cada transacción habilita las acciones que admite |
| Barra de estado | Mensajes tipo S (éxito), W (advertencia), E (error) e I (información), con clase y número de mensaje | Mismos tipos. El identificador del mensaje es el `code` del Problem Details (ADR-010). A la derecha muestra transacción, depósito por defecto, usuario e idioma |
| Parámetros de usuario | SU3, con IDs de parámetro (`LGN` número de almacén, `WRK` centro) que completan los campos de las pantallas iniciales | Transacción `SU3` con el idioma (valores fijos), el parámetro `LGN` (depósito por defecto) y el cambio voluntario de contraseña. Desde E2.21 parámetros, favoritos, idioma y mostrar códigos se guardan en el servidor (DM-24); el historial del campo de comando queda en el navegador, como en SAP GUI. El selector ofrece solo los idiomas que la interfaz tiene traducidos |
| Selección de depósito | Campo en la pantalla inicial de cada transacción, completado desde el parámetro, con F4 | Igual: no existe un depósito activo global. Cada pantalla muestra el depósito sobre el que opera y F4 ofrece solo los asignados al usuario (REG-005) |
| F4 | Ayuda de búsqueda con criterios y lista de resultados | Componente genérico de campo con ayuda de búsqueda (E2.17): depósito, producto, ubicación, código de movimiento; ver "Ayuda de búsqueda (F4)" |
| ALV | Grilla con orden, filtro, totales, subtotales, selección de columnas, layouts y exportación | Grilla sobre TanStack Table 9 (E2.00), con modo servidor y modo local; ver "Grilla ALV". Los layouts guardados quedan para después del MVP |
| Pantalla de selección | Campos con desde/hasta, selección múltiple, exclusiones y variantes | Parámetros y criterios con rango y selección múltiple (E2.18); ver "Pantalla de selección". El modelo y la API ya admiten exclusiones; su edición en pantalla y las variantes, después del MVP |
| F1 | Ayuda del campo (Performance Assistant), en una ventana que se reutiliza | La wiki de usuario en una pestaña con nombre fijo que se reutiliza, en la explicación del campo con foco, de la transacción o en el inicio (E2.16); ver "Ayuda F1" |
| Menú contextual | Clic secundario en el árbol (ejecutar, agregar a favoritos) y en la pantalla (funciones disponibles con su tecla) | Igual en el árbol (ejecutar, abrir en ventana nueva, favoritos, expandir y contraer, mostrar códigos) y en el área de trabajo (grabar, atrás, finalizar, ejecutar y favorito, con la disponibilidad de la barra). Se abre también con Mayús+F10 o la tecla de menú. Los campos editables, los enlaces del área de trabajo y el texto seleccionado conservan el menú del navegador. Toda acción del menú existe también en otro control, así que no hace falta un botón visible para pantallas táctiles. Desde E2.00 la grilla suma el suyo (ordenar, filtrar, columnas) |

### Teclas

| Tecla | Acción | Nota |
| - | - | - |
| Enter | Confirmar | En el campo de comando ejecuta el código |
| F1 | Ayuda | También con un popup abierto. Se intercepta: el navegador no abre su propia ayuda |
| F3 | Atrás | El navegador usa F3 para buscar; se intercepta |
| Mayús+F3 | Finalizar: vuelve al menú | |
| F4 | Ayuda de búsqueda del campo | Desde E2.17 |
| F8 | Ejecutar | En pantallas de selección |
| Ctrl+S | Grabar | Se intercepta el guardado de página del navegador |

Con un popup modal abierto (F4, filtro de la grilla, datos sin grabar) F3, Mayús+F3, F8 y Ctrl+S no actúan sobre la pantalla de abajo; F3 y Ctrl+S igual se cancelan para el navegador.

F5, F11 y F12 no se interceptan: recargar, pantalla completa y herramientas de desarrollo son del navegador y no se pueden capturar de forma confiable. Cancelar (F12 en SAP) queda como botón.

### Registro de transacciones y acceso

Desde E2.20 cada transacción del registro (`frontend/src/app/transactions.ts`) declara el permiso de negocio que exige abrirla (`catalog.manage` para `MM01`, por ejemplo) o `null` si basta con tener sesión. No se usa un permiso propio por transacción como el objeto `S_TCODE` de SAP: en SAP abrir la pantalla y operar en ella son dos autorizaciones, lo que permite la combinación de abrir `MM01` y recibir un rechazo en cada grabación. Con un único permiso, lo que la interfaz muestra coincide con lo que el backend deja hacer.

- El árbol, las sugerencias del campo de comando y los favoritos muestran solo las transacciones permitidas según `me.permissions`; una carpeta sin transacciones permitidas no se muestra. Un favorito sin autorización se conserva por si el permiso vuelve.
- Como en SAP, una transacción inexistente y una sin autorización dan mensajes distintos en la barra de estado (tipo E). Una ruta `/t/CÓDIGO` sin autorización vuelve al menú con ese mensaje. Ocultar es usabilidad: el backend autoriza cada operación.
- Cada transacción se carga en diferido (`React.lazy` con `import()`) y las dependencias van en chunks propios (`codeSplitting` de Rolldown en `vite.config.ts`), que el navegador conserva en caché entre despliegues. Un chunk que no carga, por ejemplo en una pestaña abierta durante un despliegue, muestra un error con la opción de recargar sin romper el armazón.

### Alta, modificación, visualización y baja

Criterio decidido el 25/11/2026 (E2.24, opción 1 del usuario), escrito para que cada objeto nuevo siga el mismo patrón:

- Los datos maestros con volumen y con permisos distintos para consultar y editar (catálogo, proveedores, ubicaciones, usuarios) llevan el trío **Crear**, **Modificar** y **Visualizar** (las actividades 01, 02 y 03 de SAP), con pantalla inicial y ficha (`useInitialScreenFlow`), más su **Lista**. Visualizar no exige permiso de edición.
- Las tablas de configuración chicas (depósitos, zonas, categorías, unidades de medida) y los vínculos (catálogo del proveedor) llevan una transacción de gestión **Gestionar <objetos>**, con lista y ficha en visualizar, el botón Modificar y Crear en la barra de aplicación, como las vistas de tabla de SAP (SM30), y además, como en SAP, una transacción propia para cada acción: crear, modificar y visualizar (corrección del usuario del 25/11/2026: la gestión puede reunir varias acciones, pero cada acción tiene su transacción). Las individuales usan la misma ficha que la gestión, sin el paso de visualizar a modificar, y al grabar vuelven a su pantalla inicial.
- Un maestro con trío también puede tener su gestión, cuando conviene reunir las tres acciones en una pantalla para quien administra: **Gestionar <objetos>** con pantalla inicial (el registro) y **Crear**, **Modificar** y **Visualizar** en la barra de aplicación, como SU01 de SAP. Crear toma el código escrito y verifica que no exista; desde visualizar se pasa a modificar. Las individuales siguen existiendo. Primer caso: usuarios (`SU01` con `SU01-1`, `SU01-2` y `SU01-50`, E2.14), porque la ficha se mantiene con frecuencia y el código de usuario se elige en el alta.
- Códigos de esas familias según la sección "Códigos de transacción": una decena propia del prefijo del área, con la gestión en `x00` y crear, modificar y visualizar en `x01`, `x02` y `x03`, como el sufijo de actividad 01, 02 y 03 de SAP (`LS100` y `LS101` a `LS103` para depósitos, `LS110` y `LS111` a `LS113` para zonas, `XK100` y `XK101` a `XK103` para el catálogo del proveedor, `MM100` y `MM101` a `MM103` para categorías, `MM110` y `MM111` a `MM113` para unidades de medida). Cuando la gestión tiene código de SAP (`SU01`), las individuales son variantes con guion de ese código: `SU01-1`, `SU01-2` y `SU01-50` para usuarios.
- Las bajas son lógicas: un registro con historia se desactiva (o se discontinúa) desde Modificar o desde la ficha, con confirmación, y no se borra. Un bloqueo operativo que maneja otro permiso tiene transacción propia (`LS120`, `locations.block`).
- El identificador de negocio de cada maestro es propio y estable, nunca el `id` técnico: código en depósitos, zonas y ubicaciones, SKU en el catálogo, número interno asignado por una secuencia en proveedores (`suppliers_number_seq`, mostrado con seis dígitos). Las categorías no tienen código: se identifican por su ruta desde el primer nivel (`Ferretería / Tornillería`), porque el nombre solo es único entre hermanas; la ruta cambia si la categoría se renombra o se mueve, y las pantallas la recalculan desde la lista completa, que es chica.

### Documentos de stock: pantalla inicial y pantalla de trabajo

Enmienda del 30/11/2026 (decisiones D2 y D1 del usuario del mismo día; detalle en `.claude/rules/diseno-de-pantallas.md`). Un documento que mueve stock se carga en dos pantallas, como MB1C, MIGO o LT10 en SAP: la pantalla inicial con lo que vale para todo el documento (depósito y, según el documento, zona, dirección o motivo), que F8 valida, y la pantalla de trabajo con las notas y la grilla de posiciones, con lo fijo arriba en solo lectura. F3 vuelve a la pantalla inicial pasando por el aviso de datos sin grabar. Motivo: en una sola pantalla el depósito, las notas y las posiciones se mezclaban, y el F4 de la ubicación de cada posición no podía filtrarse por un depósito o una zona que todavía se podían cambiar.

- MB1C pide depósito y zona; LT10, depósito (origen y destino van por posición); MB120, depósito, dirección y motivo, un motivo por documento.
- La grilla de posiciones es editable sobre `DataGrid`: Pos., Artículo con F4, Descripción y UM completadas al ingresar el artículo, Cantidad y las columnas de ubicación del documento. Muestra 10 filas, habilita cada fila al completar la anterior y suma una al completar la última; no hay botón para agregar filas.
- Las posiciones se numeran de diez en diez (0010, 0020) y se guardan así, como las posiciones de pedidos y entregas de SAP (`EBELP`, `POSNR`): se inserta entre dos sin renumerar y el número de la pantalla, los mensajes, los listados y la reversión coincide siempre.

### Datos sin grabar

Equivale a `POPUP_TO_CONFIRM_LOSS_OF_DATA` de SAP. La transacción declara si tiene cambios (`useUnsavedChanges`) y el armazón intercepta toda salida: F3, Mayús+F3, `/n`, el árbol, el botón Atrás del navegador (`useBlocker` del router), el cierre de sesión y el cierre o la recarga de la pestaña (`beforeunload`, con el aviso propio del navegador). El diálogo es un `<dialog>` modal nativo con dos acciones, "Salir sin grabar" y "Seguir editando"; el foco inicial va a la segunda, que es la acción segura. No se ofrece "Grabar y salir" como tercer botón: grabar puede fallar por validación y encadenar grabación y salida suma estados de error sin un formulario que lo necesite todavía. `/o` abre otra ventana y no pasa por el aviso. Desde E2.12, F3 con un Atrás propio de la transacción (de la ficha a la lista o a la pantalla inicial) también pasa por el aviso: descarta lo editado igual que salir al menú.

Desde E3.25 (D16.1 del plan E3, decisión del usuario del 26/11/2026), mientras la transacción declara cambios, el armazón muestra junto al título el indicador ámbar "Cambios sin grabar", que se apaga al grabar o al salir. El estado es el mismo del aviso, así que el indicador vale para toda transacción que declara sus cambios sin código propio.

### Vida del mensaje de la barra de estado

En SAP el mensaje queda hasta la próxima acción. Se enmienda en E3.25 (D16.2 del plan E3, decisión del usuario del 26/11/2026): el mensaje se borra solo al cambiar de contexto, nunca por tiempo, porque un error de la pantalla anterior que sigue visible en la pantalla nueva se lee como un error de lo que se está viendo (el error de un código inexistente en la pantalla inicial seguía visible en la ficha de otro usuario). Cambio de contexto: otra ruta de transacción (árbol, campo de comando, historial, F3 o Mayús+F3 al menú), detectada por el armazón, y otra pantalla de la misma transacción (pantalla inicial, ficha, selección, lista), que la transacción informa con `useScreenContext` (incluido en `useInitialScreenFlow`). Si la acción del usuario que provocó el cambio mostró su propio mensaje (grabar y volver a la pantalla inicial, una transacción rechazada que vuelve al menú), se conserva: `StatusBarProvider` registra, en captura, el número de mensaje vigente al empezar cada acción (`keydown`, `pointerdown`, `click`) y el cambio de contexto borra solo si no se mostró ninguno después. Se descartó borrar en el montaje de cada pantalla, porque el mensaje de la acción que la abre se mostraría antes y se perdería, y borrar por tiempo, porque un mensaje que desaparece solo no deja leerlo a quien vuelve a mirar la pantalla.

### Ayuda F1

La wiki de usuario (`docs/wiki/`, VitePress, servida en `/docs/` del mismo host) es la única fuente de las explicaciones (DM-11, E2.15 y E2.16). `frontend/src/shared/help/helpLinks.ts` declara las claves tipadas (`HelpKey`) y su destino `página#ancla`; las anclas son explícitas (`{#...}`) para que no cambien con el título.

- F1, el botón Ayuda de la barra estándar y el menú contextual del área de trabajo resuelven la clave desde un elemento, de lo más específico a lo más general: el `data-help-key` explícito más cercano, el campo de la transacción (`data-help-field`, que ponen `Field` de los bloques de formulario y las filas de la pantalla de selección, con la clave `field.<código>.<campo>`), el `helpKey` de la transacción en el registro y el inicio de la wiki. El botón usa el último elemento enfocado del área de trabajo y el menú, el del clic secundario.
- La ayuda de un campo se escribe en la página de cada transacción que lo usa, con un ancla por campo, aunque el campo se repita en otras pantallas: el diccionario de campos (enmienda del 30/11/2026) da la etiqueta, el F4 y el comportamiento del dato, pero su explicación depende de la pantalla.
- La ayuda abre en la pestaña con nombre `wms-help`, que se reutiliza como la ventana del Performance Assistant; la transacción conserva su estado. No se usa `noopener`: el nombre de la ventana es lo que permite reutilizarla y la wiki es propia y del mismo origen.
- El código de un mensaje de la barra de estado es un enlace a `referencia/mensajes#<code>` cuando la wiki lo documenta, como el texto largo del mensaje que SAP abre con doble clic (clave `message.<CODE>`). Desde E2.12 la página se llama Mensajes y no Errores: también los mensajes E y W que emite el cliente antes de llamar al servidor llevan código y explicación (`REQUIRED_FIELDS_MISSING`, `VALUE_NOT_FOUND`, `GRID_EXPORT_TRUNCATED`, `LOCATION_NOT_FOUND`, `LOCATION_BATCH_TOO_LARGE`, entre otros), para que el usuario sepa qué pasó, por qué y cómo seguir. `HelpLink` es el mismo enlace para estados y permisos en las pantallas.
- `docs/wiki/scripts/check-help-links.ts` importa `helpLinks.ts` con Node 26, sin compilar, y falla si una clave no tiene su página o su ancla; corre en el job Wiki del CI junto con el build, que falla con enlaces rotos entre páginas.

### Grilla ALV

Componente `DataGrid` en `frontend/src/shared/ui/grid/` (E2.00), sobre `@tanstack/react-table ~9.3.1`. Las pantallas declaran columnas (`GridColumn`) y una fuente de datos; TanStack Table queda como detalle interno.

- Enmienda del 30/11/2026 (opción 3 del usuario del mismo día): las columnas salen del diccionario de campos (ver "Diccionario de campos"), como el catálogo de campos de la ALV se arma desde los elementos de datos de una estructura del diccionario de SAP. La pantalla da la lista de datos en su orden y solo declara excepciones puntuales. Se descartó inferir las columnas de la respuesta de la API: títulos técnicos sin traducir, sin tipo ni suma, y cualquier campo nuevo de la respuesta aparecería en pantalla sin decisión.

- Dos modos. En modo servidor, para los listados de datos maestros, orden, filtro y página se traducen a los parámetros de `ListRequest` (E2.10: `filter[campo]`, `filter[campo][]`, `sort`, `page`, `per_page`), y solo se ofrece ordenar y filtrar por las columnas que el listado del backend declara. En modo local, para el diálogo F4 y los informes con resultado acotado, la grilla ordena y filtra en el cliente, como la ALV sobre la tabla interna completa.
- Totales (Σ por columna) y subtotales (un nivel, por la columna elegida) existen solo en modo local. Sobre una página del servidor un total parece el general y no lo es. Solo se suman las columnas declaradas `summable`: sumar un nivel o un identificador no tiene sentido.
- Filtro como "Definir filtro" de la ALV: un diálogo por columna con el operador que corresponde al modo del backend (contiene, igual a, uno de varios). Los filtros activos quedan visibles sobre la grilla y se quitan de a uno.
- Exportación a CSV como "Exportar a hoja de cálculo": todo el resultado del filtro, con las columnas visibles y en el orden que se ve. En modo servidor recorre las páginas de 200, hasta 5.000 filas; si quedan filas afuera avisa con un mensaje W. Separador según el idioma (punto y coma con coma decimal), BOM UTF-8 y neutralización de fórmulas (un valor que empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro lleva un apóstrofo adelante). Volúmenes mayores piden un endpoint CSV en el backend, que llega con el libro de movimientos de E3.
- Teclado del patrón Grid de WAI-ARIA: una sola parada de Tab, flechas entre celdas, Inicio y Fin en la fila, Ctrl+Inicio y Ctrl+Fin en la grilla, RePág y AvPág; Enter y doble clic activan la fila (abrir la visualización, tomar el valor de un F4) y Espacio la selecciona cuando la pantalla habilita la selección múltiple. En un borde no se cancela la tecla y el navegador sigue desplazando la página.
- Menú contextual con `ContextMenu` sobre la celda o la cabecera, también con Mayús+F10: ordenar, filtrar, quitar filtro, total y subtotal, ocultar columna y modificar disposición. Las funciones de la barra de la grilla actúan sobre la columna de la celda con foco, como la columna marcada en la ALV.
- La disposición (columnas visibles y su orden) dura lo que la transacción abierta. Su forma (`GridLayout`, con ids de columna) ya admite persistirla; guardarla en el servidor es el layout de SAP y queda para después del MVP.

### Ayuda de búsqueda (F4)

Componente `SearchHelpField` en `frontend/src/shared/ui/searchHelp/` (E2.17). Cada ayuda se declara como `SearchHelp`: columnas de la lista, restricciones, valor que devuelve, texto descriptivo, normalización y mensaje de valor inexistente. `WarehouseField` (`features/warehouses/`) es la primera, sobre `me.warehouses`.

- F4 sin modificadores, o el botón al lado del campo, abre el popup: restricciones arriba que filtran en vivo y la grilla ALV en modo local abajo. Enter o doble clic en una fila toman el valor; Enter en una restricción con un único resultado también; Esc cancela. Al cerrar, el foco vuelve al campo. F4 lo maneja el campo y no el armazón: es la ayuda del campo con foco.
- Como en SAP, lo escrito que no es un valor válido restringe el primer criterio al abrir, y un valor válido abre la lista con el foco en su fila.
- El campo es también la tabla de verificación: normaliza lo escrito (mayúsculas en los códigos), informa valor y validez a la pantalla en cada cambio y, al confirmar con Enter o al salir del campo, marca un valor inexistente y emite un mensaje E. Informar en cada cambio hace que Ctrl+S con el foco en el campo vea lo escrito, como el PAI de SAP; la pantalla no graba con un valor inválido.
- A la derecha del valor se muestra su texto (`CEN  Depósito central`), asociado al campo con `aria-describedby`.
- El botón de la ayuda queda fuera del orden de Tab, como en SAP: con teclado se usa F4 (anunciada con `aria-keyshortcuts`) y Tab pasa al campo siguiente.
- Fuente local o de servidor (E2.12). La local verifica lo escrito contra sus filas; si las filas todavía se están leyendo (`loading`), no rechaza el valor y lo verifica al llegar. La de servidor, para las ayudas sobre miles de filas (ubicación, producto), traduce las restricciones a filtros del listado (`filtersOf`, la ubicación con `CP *fragmento*`) y pagina en el servidor; no tiene tabla de verificación en el campo: la pantalla valida el valor al leer el registro, como la pantalla inicial de una transacción de modificar o visualizar.
- `useDefaultWarehouse` devuelve el parámetro `LGN` si el depósito sigue entre los que el usuario opera; las pantallas operativas lo usan como valor inicial del campo Depósito.
- Enmienda del 30/11/2026: un F4 se filtra por los campos de los que depende su dato, en la misma pantalla o en la misma fila de la grilla, con uno o varios valores o rangos, como los parámetros de importación que una ayuda de búsqueda de SAP toma de los campos de la dynpro. El F4 de ubicación muestra siempre Depósito, Zona, Ubicación y Estado, filtrado por los depósitos y zonas presentes. Todo campo con un maestro detrás tiene F4 en toda pantalla donde aparece; no se elige un valor desde un panel lateral (se quita el árbol de zonas de LX03, que pasa a ser un criterio con F4).
- Enmendado en E3.26 (D16.3 del plan E3, decisión del usuario del 26/11/2026): el F4 de `WarehouseField` deja de ofrecer solo los depósitos operables y ofrece todos los visibles con la columna **Opera**, porque quien no ve un depósito en la lista no distingue entre "no existe" y "no me corresponde", y el `VALUE_NOT_FOUND` que recibía era falso. `SearchHelp.rejectionOf` permite que una fila existente se rechace con su propio mensaje (`WAREHOUSE_NOT_ASSIGNED`), que el campo informa al elegirla o escribirla y que la pantalla de selección y el formulario repiten al ejecutar o grabar. El backend responde el mismo código en el 403 (`Response::deny` con código, traducido por `ProblemDetailsRenderer`). `DefaultWarehouseField` (parámetro `LGN` de SU3) sigue con los depósitos operables: no modifica datos de un depósito.

### Pantalla de selección

Componentes en `frontend/src/shared/ui/selection/` (E2.18): `SelectionScreen` y el hook `useSelectionScreen`. La pantalla declara sus campos como `PARAMETERS` (un valor, opcionalmente obligatorio) o `SELECT-OPTIONS` (desde, hasta y selección múltiple); un campo con F4 se indica con `as` (`as: WarehouseField`).

- Cada criterio es la tabla de rangos de SAP: entradas con signo (`I` incluye, `E` excluye), operador (EQ, NE, GT, GE, LT, LE, BT, NB, CP, NP) y límites. Desde E2.12 (D3) CP y NP comparan con un patrón en el que `*` es cualquier texto, sin distinguir mayúsculas (`ILIKE` con el resto escapado); `+` y `#` de SAP no se admiten. Un valor individual con `*` pasa a CP (o NP), como en SAP; en un rango se rechaza (`PATTERN_IN_RANGE`), y en un criterio numérico el backend no acepta CP ni NP. El backend lo aplica con `FilterMode::Selection` de `ListRequest` (`filter[campo][i][sign|option|low|high]`): las entradas I se unen con O y las E se restan; una exclusión no descarta una fila con la columna nula. `selectionFilters` traduce los criterios a esos parámetros; los parámetros simples quedan a cargo de cada pantalla, porque suelen ser parte de la ruta.
- Desde E3.12, un criterio de fecha sobre una columna de fecha y hora (la fecha de un movimiento, por ejemplo) compara por día calendario, como la fecha de contabilización de SAP: los límites son `Y-m-d`, EQ es el día entero, LE incluye el día y BT incluye los dos extremos. Los días se cortan en la zona IANA del parámetro `timezone`, que la pantalla envía con la del navegador porque es la que usa para mostrar las horas; sin él, en la de la aplicación (UTC). No admite CP ni NP. El backend lo declara con `dateFilters()` de `ListRequest` y compara la columna con los límites calculados, de modo que usa su índice.
- Desde y hasta muestran la primera entrada que incluye un valor o un rango; las demás se ven en el diálogo de selección múltiple, con las cuatro pestañas de SAP. Las de exclusión están deshabilitadas hasta después del MVP. Una fila vacía al final agrega la entrada al escribir en ella. Desde el 25/11/2026 (E2.24) cada valor individual lleva su condición en palabras (igual a, distinto de, mayor que, mayor o igual que, menor que, menor o igual que), los rangos se leen "entre ... y ...", F8 o **Aplicar** toman las entradas, **Borrar pestaña** y **Borrar todo** vacían lo visible o todo, y desde y hasta de la pantalla quedan inhabilitados mientras haya entradas que no muestran. El botón de selección múltiple se rellena y muestra la cantidad de entradas cuando hay más de las que se ven, como la flecha verde de SAP: no se indica solo con color.
- Los límites ofrecen F4 sin tabla de verificación, como en SAP: un rango de A a M no exige que A exista. Los parámetros sí la usan.
- Se ejecuta con F8 (`useTransactionActions({ execute })`): `validate` exige los obligatorios, rechaza valores inexistentes, enteros mal escritos, un rango sin desde y, en enteros, un desde mayor que el hasta; emite un mensaje E y lleva el foco al campo, o al botón de selección múltiple si el error está en una entrada que no se ve. Los límites de texto no se comparan en el navegador: su orden depende de la intercalación de la base.
- El estado vive en el hook: la transacción muestra el resultado, registra Atrás y F3 vuelve a la selección con lo cargado, como en SAP. No va a la URL; compartir una selección es el caso de las variantes.
- La pantalla no es un `<form>`, sino un `<search>`: Enter confirma el campo y no ejecuta, y un `<form>` envolvería los de los popups F4 que se abren adentro.

### Diccionario de campos

Enmienda del 30/11/2026 (decisión del usuario del mismo día; detalle en `.claude/rules/diseno-de-pantallas.md`). Cada dato (artículo, depósito, zona, ubicación, cantidad, unidad, estado, usuario, proveedor) se define una sola vez en el frontend, como el elemento de datos de SAP: etiqueta, título de columna, tipo, formato, normalización, F4 con su verificación, clave F1, si se suma y de qué otros campos depende. Formularios, pantallas de selección, grillas y listas de F4 se refieren al dato por su identificador. Hasta ahora un campo con F4 se indicaba con `as` en cada pantalla y las columnas se escribían en cada una, así que el F4 faltaba donde nadie lo agregaba (MB51, MB52, LX03) y el mismo dato tenía títulos distintos.

Un campo dependiente reacciona a los valores de los campos de los que depende: filtra su F4 y su verificación, se deshabilita mientras falta el valor del que depende, se vacía cuando ese valor cambia y lo cargado deja de valer, y puede volverse obligatorio según otro campo (en LS10, la zona se ofrece y se verifica dentro del depósito escrito). La dependencia se declara en el diccionario y la pantalla solo ubica los campos. Reemplaza al contexto de depósito que cada pantalla armaba a mano para la ubicación y la zona, que admitía un solo depósito.

### Bloques de formulario

Las transacciones se diseñan una por una en JSX, como en el Screen Painter de SAP, y lo común sale de piezas compartidas, como el diccionario de datos que da a cada campo su etiqueta, su F4 y su tabla de verificación (E2.22). `useTransactionForm` (`frontend/src/app/shell/`), sobre TanStack Form y el esquema Zod de la pantalla, devuelve `Form`, `Section` y `Field`:

```tsx
const { Form, Section, Field } = useTransactionForm({ schema, defaultValues, namespace: 'su3', onSave, savedMessage, saveFailedMessage });

<Form>
  <Section name="settings">
    <Field name="locale" options={languageOptions} />
    <Field name="lgn" as={WarehouseField} />
  </Section>
</Form>
```

- `name` está tipado contra el esquema: un nombre inexistente no compila. La etiqueta sale de `fields.<nombre>` y el título del bloque de `sections.<nombre>` en el namespace de la pantalla. Un control especial se pasa con `as`; un control con F4 informa además si el valor existe en la tabla de verificación, y un valor inexistente bloquea la grabación.
- Los componentes se crean una sola vez por formulario: si se recrearan en cada render, React volvería a montar los campos y el foco se perdería al escribir. Cambiar `readOnly` (visualizar) los vuelve a crear, como cambiar de pantalla.
- El error de un campo se ve al salir de él después de editarlo y desde ahí en cada cambio, o al grabar; un campo vacío se marca solo al grabar o ejecutar (E2.24). Desde E2.24 se muestra como ícono en un espacio fijo entre la etiqueta y el control, con el texto en un globo al pasar el puntero o con el foco (`FieldErrorIndicator`), para que un error no corra los campos; el texto sigue en `aria-describedby` y el campo con `aria-invalid` y el primero va como mensaje E a la barra de estado, con la etiqueta y el foco en el campo, como el PAI de SAP.
- Ctrl+S graba con los valores ya transformados por el esquema; al grabar bien informa S y lo grabado pasa a ser el valor sin cambios, lo que apaga el aviso de datos sin grabar. Un 422 de Problem Details carga cada mensaje en su campo (`serverFields` traduce el nombre del backend cuando difiere) y se quita al corregir el valor.
- Enter confirma el campo y no graba. El `<form>` cancela su envío, también el de los formularios de los popups F4 que se abren adentro.
- Los formularios que no son transacciones (login, cambio de contraseña) usan TanStack Form directo con las mismas piezas visuales (`FormFieldLayout`, `FormActions`) y utilidades de errores (`shared/ui/form/`).

### Lo aprendido al construir la grilla, el F4 y la selección

- Un `<dialog>` modal abierto desde un campo no puede fijar su foco inicial con un efecto propio (corre antes del `showModal()` del padre): `GridDialog` recibe `initialFocus`.
- Las teclas del armazón (F3, Mayús+F3, F8, Ctrl+S) se suspenden con un popup abierto; dentro de un popup, F8 la maneja él (copiar en la selección múltiple).
- Los formularios no se anidan: un popup con `<form>` dentro de otro componente con `<form>` enviaría el de afuera con Enter. Las piezas que alojan F4 no usan `<form>`.
- `focusgroup` se usa donde existe, con respaldo propio para los navegadores sin soporte, en lugar del polyfill.

### Códigos de transacción

Se usa el código de SAP donde la transacción tiene equivalente. Una transacción propia, sin equivalente, toma el prefijo de la familia de SAP del área a la que pertenece, que es la carpeta del menú donde está, y no un rango aparte (enmienda del 30/11/2026, decisión del usuario del mismo día):

| Carpeta del menú | Prefijo |
| - | - |
| Logística ▸ Estructura del depósito | `LS` |
| Logística ▸ Inventario | `MB` |
| Logística ▸ Catálogo | `MM` |
| Compras ▸ Proveedores | `XK` |
| Compras (documentos de compra) | `ME` |
| Sistema | `SU` |

Hay dos formas, según dónde encaja la transacción:

1. **Subgrupo nuevo del área**: el prefijo con un número de tres cifras desde 100, una decena por subgrupo (`MB100`, `MB110`, `MB120`). Dentro de la decena, `x00` es la gestión si el subgrupo la tiene, `x01` a `x03` son crear, modificar y visualizar, y `x04` a `x09`, las demás. Un subgrupo sin gestión empieza en `x00`. SAP usa números de dos cifras en estas familias, así que el rango de tres cifras no choca con un código estándar.
2. **Otra pantalla sobre el objeto de una transacción existente**: el código de esa transacción con un guion y un número (`SU01-1`). `-1` es crear y `-2` modificar, `-3` a `-49` quedan para otras acciones y de `-50` en adelante van las distintas formas de visualizar. SAP no usa el guion en sus códigos, así que la variante no se confunde con una transacción estándar. Si el objeto es otro, aunque sea del mismo tema, va por la forma 1.

Los prefijos `Z` e `Y` quedan reservados para las transacciones que creen los usuarios: el sistema no los usa. Antes, las propias usaban el rango `ZW`, el espacio de nombres de cliente de SAP; se dejó porque estas no son personalizaciones de un cliente sino transacciones del sistema, porque el código `ZW` no decía el área y porque las decenas de una sola cifra se agotaban (los umbrales ya habían tenido que ir a `ZW35`). Se verificó en listas de códigos de SAP que no hay códigos estándar de tres cifras en estos prefijos; no hubo acceso a la tabla `TSTC` de un sistema.

La tabla es indicativa: cada etapa confirma sus códigos al implementar la pantalla. En qué se aparta cada transacción de su par de SAP se registra en este ADR o en la planificación, no en la wiki ni en la interfaz, que describen el sistema por sí mismo sin mencionar SAP.

| Etapa | Código | Transacción | Equivalente SAP |
| - | - | - | - |
| E1 | `SU3` | Parámetros de usuario | SU3 |
| E2 | `SU01`; `SU01-1`, `SU01-2`, `SU01-50` | Gestionar usuarios; crear, modificar y visualizar usuario | SU01 (actividades 01, 02 y 03 en una pantalla). Código de usuario propio (`users.username`), hasta 12 caracteres, inmutable; el ingreso sigue con el email (D1 de E2.14). Contraseña inicial con diálogo en modificar (D5) |
| E2 | `SUIM` | Lista de usuarios | SUIM (sistema de información de usuarios), reducido a la lista por usuario, nombre, rol, depósito y estado |
| E2 | `PFCG` | Visualizar rol | PFCG en visualizar: permisos del rol por módulo y usuarios asignados. Los roles los define el código y no se editan (D4 de E2.14) |
| E2 | `LS100`; `LS101`, `LS102`, `LS103` | Gestionar depósitos; crear, modificar y visualizar depósito | Configuración (sin transacción de usuario) |
| E2 | `LS110`; `LS111`, `LS112`, `LS113` | Gestionar zonas; crear, modificar y visualizar zona | Tipos de almacén en configuración |
| E2 | `LS01N`, `LS02N`, `LS03N` | Crear, modificar y visualizar ubicación | LS01N, LS02N, LS03N |
| E2 | `LS10` | Crear múltiples ubicaciones | LS10 |
| E2 | `LX03` | Lista de ubicaciones | LX03 (informe de estado de ubicaciones) |
| E2 | `LS120` | Bloquear o desbloquear ubicación | Indicadores de bloqueo de LS02N; transacción propia por permiso (D2 de E2.12) |
| E2 | `MM01`, `MM02`, `MM03` | Crear, modificar y visualizar catálogo | MM01, MM02, MM03, solo con los datos generales. El depósito opcional de la pantalla inicial (D4 de E2.13) se quitó el 26/11/2026: los datos de centro pasaron a `MB100` y `MB110` |
| E2 | `MM60` | Lista del catálogo | MM60 (lista de materiales) |
| E2 | `XK01`, `XK02`, `XK03` | Crear, modificar y visualizar proveedor | XK01 a XK03 (BP en S/4HANA). `XK01` sin pantalla inicial: el proveedor no tiene un código propio que verificar antes, como la numeración interna (D1 de E2.13) |
| E2 | `XK100`; `XK101`, `XK102`, `XK103` | Gestionar catálogo del proveedor; crear, modificar y visualizar artículo del proveedor | Registro info (ME11 a ME13) con lista de fuentes obligatoria; transacción propia para no mezclar grabaciones por fila con la ficha del proveedor (D5 de E2.13) |
| E3 | `MMBE` | Lista de stock | MMBE |
| E3 | `MB51` | Lista de movimientos | MB51 |
| E3 | `MB03` | Visualizar operación | MB03 |
| E3 | `LT10` | Transferir stock | LT10, con varias posiciones por documento como MIGO 311 |
| E3 | `MB1C` | Cargar stock inicial | MB1C con movimiento 561 |
| E3 | `MBST` | Revertir operación | MBST |
| E3 | `MB120` | Ajustar stock | Sin transacción directa (diferencias de almacén 711 y 712) |
| E3 | `MB130` | Bloquear o desbloquear stock | Sin equivalente directo: SAP pasa el stock a bloqueado con 344 |
| E3 | `SCU3` | Lista de auditoría | SCU3 (registro de cambios) |
| E3 | `MB121` | Lista de solicitudes de ajuste | Sin equivalente directo: aprobación del ajuste por encima del umbral del artículo |
| E3 | `MB123` | Visualizar documento de ajuste | Visualizar documento de material (MB03 sobre el documento de MIGO); `x03` de la decena `MB120`, solo consulta. MB03 lo abre desde el documento origen de la operación |
| E3 | `MB100`; `MB102`, `MB103` | Gestionar stock mínimo; modificar y visualizar stock mínimo | Punto de pedido (`MINBE`) de la vista de planificación por centro de MM02, en transacción propia porque lo mantiene el supervisor del depósito y no el área de maestros |
| E3 | `MB110`; `MB112`, `MB113` | Gestionar umbrales de ajuste; modificar y visualizar umbrales de ajuste | Sin equivalente directo: control central del umbral de REG-024 |
| E4 | `ME21N`, `ME22N`, `ME23N` | Crear, modificar y visualizar orden de compra | ME21N a ME23N |
| E4 | `MIGO` | Entrada de mercadería | MIGO |
| E4 | `LT06` | Ubicación de lo recibido | LT06 |
| E5 | `VA01`, `VA02`, `VA03` | Crear, modificar y visualizar pedido | VA01 a VA03 |
| E5 | `LT03` | Picking de un pedido | LT03 |
| E5 | Por asignar | Empaque | Embalaje en VL02N |
| E5 | `VL02N`, `VL09` | Despacho y su reversión | VL02N, VL09 |
| E6 | `MI01`, `MI04`, `MI07`, `MI20` | Inventario físico: documento, conteo, contabilización de diferencias, lista de diferencias | MI01, MI04, MI07, MI20 |
| E7 | `MB52`, `MB5B` | Stock por depósito y stock a una fecha | MB52, MB5B |

### Apariencia

- Tailwind CSS 4 con los tokens del tema en `@theme` (colores, densidad, alturas de fila) y componentes base que concentran las clases.
- Densidad alta: filas de 24 a 28 px y campos compactos, con objetivos táctiles de al menos 24 px y mayores con puntero grueso.
- Campos de solo lectura con el fondo `--color-readonly` y el borde suave, distintos de un vistazo de los editables, como en SAP GUI (E2.24). Las guías de pantalla van en `InfoNotice`, con barra superior de información.
- Paleta propia en la línea del tema claro de SAP y fuente IBM Plex Sans (OFL-1.1). No se usan el nombre, el logo ni la fuente "72" de SAP: la interfaz se inspira en las mecánicas, no reproduce la marca.

## Alternativas consideradas

| Alternativa | Motivo de descarte |
| - | - |
| SAP Fiori con UI5 Web Components (Apache 2.0) | Fiori organiza el acceso en un launchpad de tiles, sin árbol ni códigos de transacción, que son lo que se busca. La biblioteca es pesada y su sistema de temas no convive bien con Tailwind |
| Selector global de depósito activo en el encabezado | El contexto queda fuera de la pantalla: quien cambia de depósito y lo olvida registra operaciones en el depósito equivocado. Tampoco permite reportes sobre varios depósitos |
| Códigos propios para todas las transacciones | Pierden el reconocimiento inmediato de quien viene de SAP |
| Biblioteca de componentes genérica (MUI, Mantine) | Aspecto genérico y acoplamiento a su sistema de temas; no aporta árbol de transacciones, ALV ni ayudas de búsqueda con el comportamiento de SAP |
| CSS propio sin framework | Viable, pero Tailwind 4 resuelve los tokens y la densidad con menos código propio |

## Consecuencias

- Toda pantalla nueva es una transacción registrada con código, título, carpeta del árbol, clave de ayuda y, desde E2, permiso requerido.
- Las pantallas de E2 en adelante usan los componentes de E2.00, E2.17, E2.18 y E2.22 (grilla, campo con F4, pantalla de selección y bloques de formulario) y no tablas, selectores ni formularios propios.
- El depósito es un campo de cada pantalla operativa; las consultas del frontend incluyen el depósito en su clave de caché.
- Los parámetros de usuario, los favoritos, el idioma y mostrar códigos se guardan en el servidor desde E2.21 (DM-24). Lo guardado en el navegador en E1 se sube una sola vez: cada preferencia solo completa lo que el servidor tiene vacío.
- Una contraseña inicial o reseteada reemplaza el armazón por la pantalla de cambio, sin ruta propia, como el diálogo de clave inicial de SAP (REG-021). Un 403 `PASSWORD_CHANGE_REQUIRED` a mitad de la sesión vuelve a esa pantalla.
- Aceptado al cerrar E2.00, E2.17 y E2.18; lo aprendido queda en la sección correspondiente.
- Enmendado el 30/11/2026 con el diseño de pantallas (decisiones del usuario del mismo día, `.claude/rules/diseno-de-pantallas.md`): diccionario de campos con dependencias, columnas de grilla y de F4 desde el diccionario, documentos de stock en pantalla inicial y pantalla de trabajo, grilla de posiciones editable y posiciones de diez en diez. Las pantallas existentes se adaptan cuando se tocan; en el mismo bloque, antes de E3.20, se adaptan LX03, MB51, MB52, la lista del catálogo, la de stock mínimo y umbrales, LT10, MB120 y MB1C.
- Enmendado el 03/12/2026 (A12 de E3.24, decisión del usuario del 01/12/2026): `MB123` **Visualizar documento de ajuste** como transacción propia, `x03` de la decena `MB120`, en lugar de una ficha dentro de la lista de solicitudes. La abre cualquier sesión dentro de su alcance de consulta y la enlaza el documento origen de `MB03`; aprobar y rechazar quedan en `MB121`, porque una transacción Visualizar no modifica.
- Enmendado el 30/11/2026 (decisión del usuario del mismo día): las transacciones propias dejan el rango `ZW` y toman el prefijo de la familia de SAP de su carpeta del menú, con decenas de tres cifras para los subgrupos y variantes con guion de una transacción existente (sección "Códigos de transacción"). `Z` e `Y` quedan para las transacciones de los usuarios. Las existentes se renombran: `ZW01` y `ZW11` a `ZW13` pasan a `LS100` a `LS103`; `ZW02` y `ZW21` a `ZW23`, a `LS110` a `LS113`; `ZW05`, a `LS120`; `ZW04`, `ZW42` y `ZW43`, a `MB100`, `MB102` y `MB103`; `ZW35` a `ZW37`, a `MB110`, `MB112` y `MB113`; `ZW06` y `ZW61` a `ZW63`, a `XK100` a `XK103`; `ZW07` y `ZW71` a `ZW73`, a `MM100` a `MM103`; `ZW08` y `ZW81` a `ZW83`, a `MM110` a `MM113`; `ZW91` a `ZW93`, a `SU01-1`, `SU01-2` y `SU01-50`. Las pendientes de E3 nacen con el esquema nuevo: `MB120` Ajustar stock, `MB121` Lista de solicitudes de ajuste, `MB130` Bloquear o desbloquear stock y `SCU3` Lista de auditoría, que tiene equivalente. Los favoritos guardados con un código viejo se migran al nuevo.
- Enmendado el 26/11/2026 con la separación de los datos del depósito del catálogo (decisión del usuario del mismo día, `.claude/rules/responsabilidades-por-transaccion.md`): `ZW04` con `ZW42` y `ZW43` para el stock mínimo y `ZW35` a `ZW37` para los umbrales de ajuste, en la carpeta nueva **Logística ▸ Inventario**. Ninguna de las dos familias tiene Crear: el dato existe para todo artículo con su valor por defecto y la gestión lista el catálogo completo con su valor en el depósito, así que no hay alta que separar (excepción al trío de las tablas de configuración). Los umbrales usan el grupo `ZW3x` de inventario y no una familia `ZW0N`, porque las familias libres se agotaron; `ZW04` deja de estar reservado para Empaque.
- Enmendado el 25/11/2026 al planificar E3: las transacciones de inventario sin gestión propia se agrupan en `ZW31` a `ZW34`. `ZW03`, asignado antes al ajuste, rompía el esquema `ZW0N` para gestión y `ZWN1` a `ZWN3` para sus acciones. Se suman `MB03`, `MB1C`, `MBST`, la lista de auditoría y la lista de solicitudes de ajuste, con títulos Verbo + objeto.
