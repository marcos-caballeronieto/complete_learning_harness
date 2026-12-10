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
  roadmap: {
    heading: 'Estado de prototipos (Fase 0)',
    cards: [
      {
        title: 'Bóveda y adaptador nativo',
        status: 'En curso (Paso 0.3)',
        detail: 'Acceso directo a carpetas, escrituras atómicas y pruebas sin interfaz.',
      },
      {
        title: 'Índice SQLite FTS5',
        status: 'Pendiente (Paso 0.4)',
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
