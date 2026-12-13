export const ES_STRINGS = {
  appTitle: 'Complete Learning Harness',
  appSubtitle: 'Bóveda de conocimiento local en Markdown',
  phaseBadge: 'Fase 0 · Cascarón nativo',
  statusBadges: {
    offline: 'Sin conexión',
    noAccountOrAi: 'Sin cuenta ni IA',
    language: 'Idioma: Español',
  },
  diagnostics: {
    heading: 'Diagnóstico del entorno',
    description:
      'La aplicación funciona localmente sin conexión a internet ni cuentas remotas. Las notas en Markdown permanecen como única fuente de verdad.',
    refreshButton: 'Actualizar diagnóstico',
    refreshingButton: 'Actualizando…',
    loading: 'Cargando información del sistema…',
    errorPrefix: 'No se pudo obtener el diagnóstico del sistema:',
    fields: {
      platform: 'Plataforma',
      version: 'Versión',
      runtime: 'Entorno',
      appLocalDataDir: 'Directorio de estado local (fuera de la bóveda)',
    },
    runtimeLabels: {
      tauri: 'Tauri nativo',
      browser: 'Navegador (sin capa nativa)',
    },
    stateNote:
      'El índice SQLite, las cachés y las copias de respaldo de conflictos se almacenan en esta ruta local del dispositivo y nunca dentro de las carpetas sincronizadas de tu bóveda.',
  },
  vault: {
    heading: 'Acceso directo a la bóveda (Paso 0.3)',
    description:
      'Selecciona una carpeta de bóveda en tu dispositivo. Los archivos Markdown se leen directamente y ningún metadato de la aplicación se escribe dentro de la bóveda.',
    pickButton: 'Seleccionar carpeta de bóveda',
    reopenButton: 'Reabrir última bóveda',
    closeButton: 'Cerrar bóveda',
    openingStatus: 'Abriendo bóveda…',
    noVaultOpen: 'No hay ninguna bóveda abierta actualmente.',
    noLastVaultFound: 'No se encontró ninguna bóveda abierta anteriormente.',
    errorPrefix: 'Error al acceder a la bóveda:',
    fields: {
      vaultRoot: 'Carpeta de bóveda activa',
      markdownCount: 'Notas Markdown (.md)',
      otherFilesCount: 'Otros archivos intactos',
      stateDir: 'Estado local de esta bóveda (aislado)',
    },
  },
  index: {
    heading: 'Índice SQLite FTS5 (Paso 0.4)',
    description:
      'Índice derivado y reconstruible desde Markdown. Puedes eliminar la base de datos local y regenerarla sin tocar tus notas.',
    rebuildButton: 'Reindexar bóveda',
    rebuildingButton: 'Reindexando…',
    deleteButton: 'Eliminar índice local',
    searchPlaceholder: 'Buscar en título y contenido…',
    searchButton: 'Buscar',
    searchingButton: 'Buscando…',
    errorPrefix: 'Error en el índice SQLite:',
    deletedNotice:
      'El índice SQLite local fue eliminado. Los archivos Markdown permanecen intactos.',
    noResults: 'No se encontraron notas para esa búsqueda.',
    fields: {
      sqliteVersion: 'Motor SQLite / FTS5',
      indexedNotes: 'Notas indexadas',
      elapsedMs: 'Última reindexación',
      warnings: 'Advertencias de análisis',
    },
    ftsReady: 'FTS5 activo',
    ftsMissing: 'FTS5 no disponible',
  },
  editor: {
    heading: 'Editor Markdown y Wikilinks (Paso 0.5)',
    description:
      'Prototipo con Milkdown (CommonMark + GFM), modo Markdown puro y vista previa segura. Los enlaces [[Título]] y el encabezado YAML se conservan intactos.',
    modeLabel: 'Modos del editor',
    modes: {
      wysiwyg: 'WYSIWYG (Milkdown)',
      raw: 'Markdown puro',
      preview: 'Vista previa',
    },
    rawAriaLabel: 'Contenido en Markdown puro',
    notePathLabel: 'Ruta relativa de la nota de prueba en la bóveda',
    saveButton: 'Guardar en bóveda (atómico)',
    reopenButton: 'Reabrir desde bóveda',
    savedPrefix: 'Guardado de forma atómica en',
    reopenedPrefix: 'Reabierto desde la bóveda:',
    saveErrorPrefix: 'Error al guardar la nota:',
    openErrorPrefix: 'Error al reabrir la nota:',
    wikilinksDetected: 'Wikilinks detectados',
    totalLinksDetected: 'Enlaces totales',
    selectedWikilink: 'Wikilink pulsado',
    vaultHint:
      'Abre una carpeta de bóveda arriba para probar el guardado atómico y la reapertura directa en disco.',
  },
  graph: {
    heading: 'Grafo de conocimiento a gran escala (Paso 0.6)',
    description:
      'Prototipo con Sigma.js (WebGL) y Graphology para renderizar miles de notas, filtrar por carpeta/categoría/etiqueta y alternar entre grafo completo y local.',
    nodesUnit: 'nodos',
    loadButton: 'Cargar grafo de prueba',
    reloadButton: 'Regenerar grafo',
    idleHint:
      'Pulsa «Cargar grafo de prueba» para generar 3000 o 5000 notas sintéticas y medir el renderizado WebGL sin ralentizar el arranque.',
    viewLabel: 'Vista del grafo',
    fullViewButton: 'Grafo completo',
    localViewButton: 'Grafo local (1 salto)',
    selectHubButton: 'Seleccionar nodo principal',
    canvasAriaLabel: 'Lienzo interactivo del grafo de notas',
    webglFallbackNote:
      'WebGL no está disponible en este entorno de prueba; selecciona un nodo de muestra para comprobar la vista local y el filtrado:',
    rendererWebgl: 'WebGL (Sigma.js)',
    rendererFallback: 'Respaldo sin WebGL',
    selectedNodeLabel: 'Nodo seleccionado',
    connectionsLabel: 'Conexiones',
    filters: {
      folder: 'Carpeta',
      category: 'Categoría',
      tag: 'Etiqueta',
      all: 'Todas',
      clear: 'Limpiar filtros',
    },
    metrics: {
      visibleNodes: 'Nodos visibles',
      edges: 'Enlaces',
      renderer: 'Motor gráfico',
      buildTime: 'Construcción + diseño',
      renderTime: 'Renderizado inicial',
      interactionTime: 'Último filtro / interacción',
    },
  },
  roadmap: {
    heading: 'Estado de prototipos (Fase 0)',
    cards: [
      {
        title: 'Bóveda y adaptador nativo',
        status: 'Completado (Paso 0.3)',
        detail: 'Acceso directo a carpetas, escrituras atómicas y pruebas sin interfaz.',
      },
      {
        title: 'Índice SQLite FTS5',
        status: 'Completado (Paso 0.4)',
        detail: 'Búsqueda de texto completo reconstruible desde los archivos Markdown.',
      },
      {
        title: 'Editor Markdown y Wikilinks',
        status: 'Completado (Paso 0.5)',
        detail: 'Preservación de enlaces [[Título]] entre edición y vista previa.',
      },
      {
        title: 'Grafo de conocimiento',
        status: 'Completado (Paso 0.6)',
        detail: 'Prueba de rendimiento con varios miles de nodos.',
      },
    ],
  },
} as const;
