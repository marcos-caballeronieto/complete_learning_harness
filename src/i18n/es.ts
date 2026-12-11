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
        status: 'Pendiente (Paso 0.5)',
        detail: 'Preservación de enlaces [[Título]] entre edición y vista previa.',
      },
      {
        title: 'Grafo de conocimiento',
        status: 'Pendiente (Paso 0.6)',
        detail: 'Prueba de rendimiento con varios miles de nodos.',
      },
    ],
  },
} as const;
