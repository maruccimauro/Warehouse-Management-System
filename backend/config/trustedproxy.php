<?php

/*
| Proxies de confianza (E8 S-01). El middleware TrustProxies de Laravel lee
| esta clave en cada petición: solo si REMOTE_ADDR pertenece a una de estas
| direcciones o subredes se toman las cabeceras X-Forwarded-* para obtener la
| IP real del cliente, el esquema y el host. Sin valor (desarrollo) no se
| confía en ningún proxy y las cabeceras se ignoran.
|
| Lista separada por comas (172.18.0.0/16,10.0.0.5). No usar "*" mientras el
| servidor de PHP sea alcanzable sin pasar por el proxy: cualquiera podría
| falsificar su IP y esquivar el límite de intentos de inicio de sesión.
*/

return [
    'proxies' => env('TRUSTED_PROXIES') ?: null,
];
