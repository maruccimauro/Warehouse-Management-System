# Visualizar stock mínimo (MB103)

La transacción `MB103` muestra el stock mínimo de un artículo en un depósito sin modificarlo. Cualquier usuario con sesión la puede abrir y está en el menú en **Logística ▸ Inventario**.

## Pantalla inicial {#inicial}

Ingrese el **Depósito** y el **Artículo** y presione <kbd>F8</kbd>. El campo **Depósito** ofrece todos los depósitos que el usuario puede consultar. Si el artículo no existe, la barra de estado lo informa con [`PRODUCT_NOT_FOUND`](/referencia/mensajes#product-not-found).

## Ficha {#ficha}

La ficha muestra el stock mínimo en solo lectura. <kbd>F3</kbd> vuelve a la pantalla inicial.

<!--@include: ./partes/stock-minimo-campos.md-->
