# Ayuda de búsqueda (F4)

La **ayuda de búsqueda** ofrece los valores posibles de un campo con la tecla <kbd>F4</kbd>. Un campo que la tiene muestra un botón a la derecha y, al lado del valor, su texto descriptivo (`CEN  Depósito central`).

## Buscar un valor {#buscar}

1. Con el foco en el campo, presione <kbd>F4</kbd> o elija el botón de la ayuda.
2. En **Restricciones**, escriba parte de un valor: la lista de abajo se filtra mientras escribe.
3. Tome el valor con <kbd>Enter</kbd> o doble clic sobre la fila. Si las restricciones dejan un único resultado, <kbd>Enter</kbd> en una restricción lo toma directamente.

<kbd>Esc</kbd> o **Cancelar** cierran la ayuda sin cambiar el valor. Al cerrar, el foco vuelve al campo.

La lista es una [lista](./listas) completa: se ordena y se filtra por columna.

::: tip
Si el campo tiene un valor válido, la ayuda abre con el foco sobre esa fila. Si tiene algo escrito que no existe, abre con ese texto en la primera restricción.
:::

::: info
El botón de la ayuda no recibe el foco con <kbd>Tab</kbd>: con el teclado se usa <kbd>F4</kbd>, y <kbd>Tab</kbd> pasa directamente al campo siguiente.
:::

## Verificación del valor {#verificacion}

El campo verifica lo escrito contra la lista de valores posibles. Convierte los códigos a mayúsculas y, al confirmar con <kbd>Enter</kbd> o al salir del campo, marca un valor inexistente y lo informa con el mensaje E [`VALUE_NOT_FOUND`](/referencia/mensajes#value-not-found). La pantalla no graba mientras un campo tenga un valor inexistente.

Si los valores posibles todavía se están leyendo (por ejemplo, las zonas del depósito recién elegido), el campo espera a tenerlos para verificar lo escrito.

## Campos con muchos valores {#busqueda-en-servidor}

En los campos con miles de valores posibles, como **Ubicación**, la ayuda no carga la lista entera: busca en el servidor lo que contiene el texto de la restricción y muestra los resultados por páginas. En esos campos el valor no se verifica al salir del campo, sino al continuar, cuando la pantalla lee el registro.

La ayuda de **Ubicación** muestra siempre las columnas **Depósito**, **Zona**, **Ubicación** y **Estado**.

## Campos que dependen de otros {#campos-dependientes}

Algunos campos dependen del valor de otro campo de la misma pantalla o de la misma fila:

| Campo | Depende de | Qué ofrece la ayuda |
| - | - | - |
| **Zona** | **Depósito** | Las zonas de los depósitos elegidos |
| **Ubicación** | **Depósito** y **Zona** | Las ubicaciones de esos depósitos y, si hay zona, solo de esa zona |

En un formulario o en un campo de un solo valor:

- Mientras el **Depósito** está vacío, el campo que depende de él está inhabilitado.
- La ayuda y la verificación usan el depósito escrito: con el depósito `CENTRAL`, la **Zona** ofrece y acepta solo las zonas de `CENTRAL`.
- Si cambia el **Depósito** y lo cargado ya no existe en el depósito nuevo, el campo se vacía. Una **Ubicación** se vacía siempre que cambia el depósito o la zona.

En una [pantalla de selección](./pantallas-de-seleccion), el **Depósito** puede tener varios valores o un rango: la ayuda ofrece lo de todos los depósitos que abarca. Si el **Depósito** está vacío, ofrece lo de todos los depósitos que el usuario puede consultar.

## Campo Depósito {#deposito}

El campo **Depósito** de las pantallas que operan o modifican datos acepta solo los depósitos asignados al usuario, pero <kbd>F4</kbd> ofrece todos los que puede consultar, con la columna **Opera** (**Sí** o **No**) para ver de un vistazo dónde opera. Elegir o escribir un depósito en el que no opera marca el campo y se informa con [`WAREHOUSE_NOT_ASSIGNED`](/referencia/mensajes#warehouse-not-assigned); la pantalla no continúa hasta corregirlo. El parámetro [`LGN`](../datos-de-usuario/parametros-de-usuario#lgn) ofrece solo los depósitos asignados. En las consultas, como [Visualizar ubicación](/estructura-del-deposito/visualizar-ubicacion) o la [Lista de ubicaciones](/estructura-del-deposito/lista-de-ubicaciones), ofrece todos los que el usuario puede consultar. Las pantallas lo completan con el parámetro de usuario [`LGN`](../datos-de-usuario/parametros-de-usuario#lgn), si ese depósito sigue entre los asignados.
