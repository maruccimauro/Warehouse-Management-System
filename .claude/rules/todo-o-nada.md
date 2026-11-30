# Regla: una acción con varias posiciones se hace entera o no se hace

Decisión del usuario del 30/11/2026, al plantear el desbloqueo de varios bloqueos de stock.

Cuando el usuario confirma una acción que abarca varias posiciones, registros o bloqueos (desbloquear cinco bloqueos, revertir tres posiciones, contabilizar un documento, crear múltiples ubicaciones), el sistema la ejecuta entera o no ejecuta nada:

- Si una posición no se puede hacer, falla todo el paquete y no se graba ninguna.
- La pantalla señala qué posición falló y por qué (mensaje E con la posición, fila marcada) y conserva todo lo cargado, para que el usuario corrija o quite esa posición y vuelva a confirmar.
- No hay resultados a medias: nunca se informa "se hicieron estas y aquellas no".

## Cómo se aplica

- **Servidor:** la acción recibe todas las posiciones en una sola petición y las procesa en una sola transacción de base de datos, con el orden de bloqueo de ADR-003. No se arma una acción múltiple con varias peticiones de a una desde el cliente.
- **Cliente:** ante el error, no limpia el formulario ni la grilla; la clave de idempotencia sigue las reglas de ADR-007.
- **Confirmar sin nada que hacer:** si el usuario confirma sin haber indicado ninguna posición (ninguna cantidad a revertir, ningún bloqueo a liberar), no se hace nada y se avisa que no se ingresó nada para procesar.

Un resultado mixto que no es un fallo, sino una regla de negocio decidida en la misma transacción (por ejemplo, posiciones que se contabilizan y otras que quedan pendientes de aprobación por superar un umbral), no es un resultado a medias; aun así, se plantea al usuario antes de diseñar uno nuevo.
