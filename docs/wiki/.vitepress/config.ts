import { defineConfig } from 'vitepress';

// Wiki de usuario del WMS (DM-11). Se sirve en /docs/ del mismo host que la aplicación:
// en desarrollo, Nginx reenvía /docs/ al servicio wiki de docker-compose; en producción,
// Caddy sirve el build estático (E8.12). La arquitectura de la información y el estilo
// están en la skill generar-wiki-wms.
//
// En desarrollo el navegador habla con Nginx (WEB_PORT): el cliente de HMR abre el
// WebSocket contra ese puerto, como el servidor de Vite del frontend.
const publicPort = Number(process.env.WEB_PORT ?? 8080);

export default defineConfig({
  lang: 'es',
  title: 'WMS',
  description: 'Manual de usuario del sistema de gestión de depósitos.',
  base: '/docs/',
  cleanUrls: true,
  // Sin lastUpdated: necesita el historial de git, que el contenedor no ve, y con el
  // checkout superficial del CI daría la misma fecha a todas las páginas.
  // Los enlaces rotos hacen fallar el build: la ayuda F1 y los enlaces de la aplicación
  // apuntan a estas páginas.
  ignoreDeadLinks: false,
  // Fragmentos que varias páginas incluyen con <!--@include: ...-->: una sola fuente para la
  // ayuda de campos que comparten transacciones (los de la ficha de ubicación). No son
  // páginas propias.
  srcExclude: ['**/partes/**'],
  head: [['meta', { name: 'theme-color', content: '#1f4e79' }]],
  vite: {
    server: {
      host: '0.0.0.0',
      port: 5174,
      strictPort: true,
      allowedHosts: ['localhost'],
      hmr: { clientPort: publicPort },
      // Los eventos de archivos no atraviesan el montaje de Windows o macOS hacia el
      // contenedor: sin polling, VitePress no detecta los cambios.
      watch: { usePolling: true, interval: 300 },
    },
  },
  themeConfig: {
    nav: [
      { text: 'Primeros pasos', link: '/primeros-pasos/ingreso' },
      { text: 'Logística', link: '/inventario/lista-de-stock' },
      { text: 'Compras', link: '/proveedores/crear-proveedor' },
      { text: 'Sistema', link: '/usuarios/usuarios' },
      { text: 'Referencia', link: '/referencia/transacciones' },
    ],
    sidebar: [
      {
        text: 'Primeros pasos',
        items: [
          { text: 'Ingreso al sistema', link: '/primeros-pasos/ingreso' },
          { text: 'La pantalla principal', link: '/primeros-pasos/pantalla-principal' },
          { text: 'Formularios', link: '/primeros-pasos/formularios' },
          { text: 'Ayuda de búsqueda (F4)', link: '/primeros-pasos/ayuda-de-busqueda' },
          { text: 'Pantallas de selección', link: '/primeros-pasos/pantallas-de-seleccion' },
          { text: 'Listas', link: '/primeros-pasos/listas' },
          { text: 'Bandeja de entrada (SBWP)', link: '/primeros-pasos/bandeja-de-entrada' },
        ],
      },
      {
        text: 'Logística',
        items: [
          {
            text: 'Estructura del depósito',
            items: [
              { text: 'Gestionar depósitos (LS100)', link: '/estructura-del-deposito/depositos' },
              { text: 'Crear depósito (LS101)', link: '/estructura-del-deposito/crear-deposito' },
              { text: 'Modificar depósito (LS102)', link: '/estructura-del-deposito/modificar-deposito' },
              { text: 'Visualizar depósito (LS103)', link: '/estructura-del-deposito/visualizar-deposito' },
              { text: 'Gestionar zonas (LS110)', link: '/estructura-del-deposito/zonas' },
              { text: 'Crear zona (LS111)', link: '/estructura-del-deposito/crear-zona' },
              { text: 'Modificar zona (LS112)', link: '/estructura-del-deposito/modificar-zona' },
              { text: 'Visualizar zona (LS113)', link: '/estructura-del-deposito/visualizar-zona' },
              { text: 'Crear ubicación (LS01N)', link: '/estructura-del-deposito/crear-ubicacion' },
              { text: 'Modificar ubicación (LS02N)', link: '/estructura-del-deposito/modificar-ubicacion' },
              { text: 'Visualizar ubicación (LS03N)', link: '/estructura-del-deposito/visualizar-ubicacion' },
              { text: 'Crear múltiples ubicaciones (LS10)', link: '/estructura-del-deposito/crear-multiples-ubicaciones' },
              { text: 'Lista de ubicaciones (LX03)', link: '/estructura-del-deposito/lista-de-ubicaciones' },
              { text: 'Bloqueo de ubicaciones (LS120)', link: '/estructura-del-deposito/bloqueo-de-ubicaciones' },
            ],
          },
          {
            text: 'Inventario',
            items: [
              { text: 'Lista de stock (MMBE)', link: '/inventario/lista-de-stock' },
              { text: 'Lista de movimientos (MB51)', link: '/inventario/lista-de-movimientos' },
              { text: 'Visualizar operación (MB03)', link: '/inventario/visualizar-operacion' },
              { text: 'Lista de auditoría (SCU3)', link: '/inventario/lista-de-auditoria' },
              { text: 'Transferir stock (LT10)', link: '/inventario/transferir-stock' },
              { text: 'Ajustar stock (MB120)', link: '/inventario/ajustar-stock' },
              { text: 'Lista de solicitudes de ajuste (MB121)', link: '/inventario/lista-de-solicitudes-de-ajuste' },
              { text: 'Visualizar documento de ajuste (MB123)', link: '/inventario/visualizar-documento-de-ajuste' },
              { text: 'Cargar stock inicial (MB1C)', link: '/inventario/cargar-stock-inicial' },
              { text: 'Revertir operación (MBST)', link: '/inventario/revertir-operacion' },
              { text: 'Bloquear o desbloquear stock (MB130)', link: '/inventario/bloquear-o-desbloquear-stock' },
              { text: 'Gestionar stock mínimo (MB100)', link: '/inventario/stock-minimo' },
              { text: 'Modificar stock mínimo (MB102)', link: '/inventario/modificar-stock-minimo' },
              { text: 'Visualizar stock mínimo (MB103)', link: '/inventario/visualizar-stock-minimo' },
              { text: 'Gestionar umbrales de ajuste (MB110)', link: '/inventario/umbrales-de-ajuste' },
              { text: 'Modificar umbrales de ajuste (MB112)', link: '/inventario/modificar-umbrales-de-ajuste' },
              { text: 'Visualizar umbrales de ajuste (MB113)', link: '/inventario/visualizar-umbrales-de-ajuste' },
            ],
          },
          {
            text: 'Catálogo',
            items: [
              { text: 'Crear catálogo (MM01)', link: '/catalogo/crear-catalogo' },
              { text: 'Modificar catálogo (MM02)', link: '/catalogo/modificar-catalogo' },
              { text: 'Visualizar catálogo (MM03)', link: '/catalogo/visualizar-catalogo' },
              { text: 'Lista del catálogo (MM60)', link: '/catalogo/lista-del-catalogo' },
              { text: 'Gestionar categorías (MM100)', link: '/catalogo/categorias' },
              { text: 'Crear categoría (MM101)', link: '/catalogo/crear-categoria' },
              { text: 'Modificar categoría (MM102)', link: '/catalogo/modificar-categoria' },
              { text: 'Visualizar categoría (MM103)', link: '/catalogo/visualizar-categoria' },
              { text: 'Gestionar unidades de medida (MM110)', link: '/catalogo/unidades-de-medida' },
              { text: 'Crear unidad de medida (MM111)', link: '/catalogo/crear-unidad-de-medida' },
              { text: 'Modificar unidad de medida (MM112)', link: '/catalogo/modificar-unidad-de-medida' },
              { text: 'Visualizar unidad de medida (MM113)', link: '/catalogo/visualizar-unidad-de-medida' },
            ],
          },
        ],
      },
      {
        text: 'Compras',
        items: [
          {
            text: 'Proveedores',
            items: [
              { text: 'Crear proveedor (XK01)', link: '/proveedores/crear-proveedor' },
              { text: 'Modificar proveedor (XK02)', link: '/proveedores/modificar-proveedor' },
              { text: 'Visualizar proveedor (XK03)', link: '/proveedores/visualizar-proveedor' },
              { text: 'Gestionar catálogo del proveedor (XK100)', link: '/proveedores/catalogo-del-proveedor' },
              { text: 'Crear artículo del proveedor (XK101)', link: '/proveedores/crear-articulo-del-proveedor' },
              { text: 'Modificar artículo del proveedor (XK102)', link: '/proveedores/modificar-articulo-del-proveedor' },
              { text: 'Visualizar artículo del proveedor (XK103)', link: '/proveedores/visualizar-articulo-del-proveedor' },
            ],
          },
        ],
      },
      {
        text: 'Sistema',
        items: [
          {
            text: 'Datos de usuario',
            items: [
              { text: 'Gestionar parámetros de usuario (SU3)', link: '/datos-de-usuario/parametros-de-usuario' },
            ],
          },
          {
            text: 'Usuarios',
            items: [
              { text: 'Gestionar usuarios (SU01)', link: '/usuarios/usuarios' },
              { text: 'Crear usuario (SU01-1)', link: '/usuarios/crear-usuario' },
              { text: 'Modificar usuario (SU01-2)', link: '/usuarios/modificar-usuario' },
              { text: 'Visualizar usuario (SU01-50)', link: '/usuarios/visualizar-usuario' },
              { text: 'Lista de usuarios (SUIM)', link: '/usuarios/lista-de-usuarios' },
            ],
          },
          {
            text: 'Roles',
            items: [
              { text: 'Visualizar rol (PFCG)', link: '/roles/visualizar-rol' },
            ],
          },
        ],
      },
      {
        text: 'Referencia',
        items: [
          { text: 'Transacciones', link: '/referencia/transacciones' },
          { text: 'Teclas', link: '/referencia/teclas' },
          { text: 'Estados', link: '/referencia/estados' },
          { text: 'Movimientos', link: '/referencia/movimientos' },
          { text: 'Mensajes', link: '/referencia/mensajes' },
          { text: 'Permisos y roles', link: '/referencia/permisos' },
          { text: 'Reglas de negocio', link: '/referencia/reglas-de-negocio' },
        ],
      },
    ],
    outline: { level: 'deep', label: 'En esta página' },
    editLink: {
      pattern: 'https://github.com/maruccimauro/Warehouse-Management-System/edit/main/docs/wiki/:path',
      text: 'Editar esta página en GitHub',
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/maruccimauro/Warehouse-Management-System' }],
    docFooter: { prev: 'Anterior', next: 'Siguiente' },
    darkModeSwitchLabel: 'Apariencia',
    lightModeSwitchTitle: 'Cambiar a modo claro',
    darkModeSwitchTitle: 'Cambiar a modo oscuro',
    sidebarMenuLabel: 'Menú',
    returnToTopLabel: 'Volver arriba',
    langMenuLabel: 'Idioma',
    notFound: {
      title: 'Página no encontrada',
      quote: 'La dirección no existe o la página fue movida.',
      linkLabel: 'Ir al inicio',
      linkText: 'Ir al inicio',
    },
    footer: {
      message: 'Sistema de gestión de depósitos.',
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: 'Buscar', buttonAriaLabel: 'Buscar' },
          modal: {
            displayDetails: 'Mostrar la lista detallada',
            resetButtonTitle: 'Borrar la búsqueda',
            backButtonTitle: 'Cerrar la búsqueda',
            noResultsText: 'Sin resultados para',
            footer: {
              selectText: 'para elegir',
              selectKeyAriaLabel: 'Enter',
              navigateText: 'para moverse',
              navigateUpKeyAriaLabel: 'Flecha arriba',
              navigateDownKeyAriaLabel: 'Flecha abajo',
              closeText: 'para cerrar',
              closeKeyAriaLabel: 'Escape',
            },
          },
        },
      },
    },
  },
});
