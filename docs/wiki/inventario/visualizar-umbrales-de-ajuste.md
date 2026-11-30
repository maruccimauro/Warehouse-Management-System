# Visualizar umbrales de ajuste (MB113)

La transacción `MB113` muestra los umbrales de aprobación de ajustes de un artículo en un depósito sin modificarlos. Cualquier usuario con sesión la puede abrir y está en el menú en **Logística ▸ Inventario**.

## Pantalla inicial {#inicial}

Ingrese el **Depósito** y el **Artículo** y presione <kbd>F8</kbd>. Si el artículo no existe, la barra de estado lo informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found).

## Ficha {#ficha}

La ficha muestra los dos umbrales en solo lectura. Un umbral vacío indica que los ajustes de esa dirección no esperan aprobación. <kbd>F3</kbd> vuelve a la pantalla inicial.

<!--@include: ./partes/umbrales-de-ajuste-campos.md-->
