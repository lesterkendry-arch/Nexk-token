const view = String.raw`
<section id="fraudCenterView" class="fraud-center" aria-labelledby="fraudCenterTitle">
  <header class="fc-header">
    <button id="fraudCenterBack" class="fc-back" type="button" aria-label="Volver al inicio">Volver</button>
    <div class="fc-brandmark" aria-hidden="true">N</div>
    <div class="fc-heading">
      <p class="fc-eyebrow">ESPACIO PRIVADO · REVISIÓN DE INDICADORES</p>
      <h1 id="fraudCenterTitle">Alertas sobre nuevas modalidades de estafa</h1>
      <p>Consulta fuentes públicas y documenta señales con cautela.</p>
    </div>
    <span class="fc-local-badge"><span class="fc-status-dot"></span> Solo este dispositivo</span>
  </header>

  <main class="fc-content">
    <section class="fc-home" data-fraud-page="home" aria-labelledby="fcHomeTitle">
      <div class="fc-home-intro">
        <div>
          <p class="fc-eyebrow">CENTRO DE REVISIÓN</p>
          <h2 id="fcHomeTitle">Investiga con contexto.<br><em>Registra con cuidado.</em></h2>
          <p class="fc-intro-copy">Un espacio privado para revisar avisos públicos y señales técnicas, sin convertir indicios en acusaciones.</p>
        </div>
        <div class="fc-home-mark" aria-hidden="true">
          <div class="fc-mark-ring fc-mark-ring-outer"></div>
          <div class="fc-mark-ring fc-mark-ring-inner"></div>
          <span class="fc-mark-core"></span>
          <span class="fc-mark-cross fc-mark-cross-h"></span>
          <span class="fc-mark-cross fc-mark-cross-v"></span>
        </div>
      </div>

      <aside class="fc-notice" role="note">
        <span class="fc-notice-symbol" aria-hidden="true">i</span>
        <div>
          <strong>Investiga indicadores, no personas.</strong>
          <span>Las coincidencias no prueban culpabilidad y una revisión sin señales no garantiza que un sitio sea seguro.</span>
        </div>
      </aside>

      <div class="fc-dashboard-grid">
        <section class="fc-dash-card fc-overview-card" aria-labelledby="fcOverviewTitle">
          <div class="fc-card-topline">
            <div>
              <p class="fc-eyebrow">VISTA GENERAL</p>
              <h3 id="fcOverviewTitle">Actividad de revisión</h3>
            </div>
            <span class="fc-live-label"><span class="fc-status-dot"></span> Fuentes públicas</span>
          </div>
          <div class="fc-chart-placeholder" id="fraudOverviewChart" data-fraud-chart="overview" role="img" aria-label="Gráfico de actividad; se mostrará cuando haya datos disponibles">
            <div class="fc-chart-grid" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
            <div class="fc-chart-empty">
              <span class="fc-chart-glyph" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <strong>La actividad aparecerá aquí</strong>
              <span>Sin datos agregados disponibles todavía.</span>
            </div>
            <div class="fc-chart-axis" aria-hidden="true"><span>Sin periodo</span><span>Sin registros</span></div>
          </div>
          <p class="fc-card-footnote" id="fraudChartFootnote">Alertas oficiales agrupadas por fecha de publicación; no mide la cantidad de estafas.</p>
        </section>

        <section class="fc-dash-card fc-source-card" aria-labelledby="fcSourceTitle">
          <div class="fc-card-topline">
            <div>
              <p class="fc-eyebrow">FUENTES PÚBLICAS</p>
              <h3 id="fcSourceTitle">Señales verificables</h3>
            </div>
            <span class="fc-source-mark" aria-hidden="true">↗</span>
          </div>
          <p class="fc-source-summary">Avisos públicos sobre patrones y modalidades, directamente desde sus fuentes.</p>
          <div class="fc-source-line" aria-hidden="true"><span></span><span></span><span></span></div>
          <button class="fc-link-button" type="button" data-fraud-open="alerts" data-fraud-tab="alerts">Consultar alertas <span aria-hidden="true">→</span></button>
        </section>

        <section class="fc-dash-card fc-workspace-card" aria-labelledby="fcWorkspaceTitle">
          <div class="fc-card-topline">
            <div>
              <p class="fc-eyebrow">ESPACIO DE TRABAJO</p>
              <h3 id="fcWorkspaceTitle">Tus herramientas</h3>
            </div>
            <span class="fc-card-index">01 — 06</span>
          </div>
          <nav class="fc-module-grid" aria-label="Módulos de investigación">
            <button class="fc-module-tile tile-alerts" type="button" data-fraud-open="alerts" data-fraud-tab="alerts">
              <span class="fc-module-icon icon-radar" aria-hidden="true"><i></i></span>
              <span class="fc-module-copy"><strong>Alertas públicas</strong><small>Nuevas modalidades</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-search" type="button" data-fraud-open="search" data-fraud-tab="search">
              <span class="fc-module-icon icon-search" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Buscar indicador</strong><small>Dominio o URL</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-cases" type="button" data-fraud-open="cases" data-fraud-tab="cases">
              <span class="fc-module-icon icon-folder" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Expedientes</strong><small>Notas y evidencia local</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-network" type="button" data-fraud-open="network" data-fraud-tab="network">
              <span class="fc-module-icon icon-network" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="fc-module-copy"><strong>Conexiones</strong><small>Coincidencias exactas</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-photo" type="button" data-fraud-open="photo" data-fraud-tab="photo">
              <span class="fc-module-icon icon-image" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Metadatos de imagen</strong><small>Revisión en dispositivo</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-history" type="button" data-fraud-open="history" data-fraud-tab="history">
              <span class="fc-module-icon icon-history" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Historial local</strong><small>En este navegador</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
          </nav>
        </section>

        <section class="fc-dash-card fc-graph-card" aria-labelledby="fcGraphTitle">
          <div class="fc-card-topline">
            <div>
              <p class="fc-eyebrow">MAPA DE RELACIONES</p>
              <h3 id="fcGraphTitle">Indicadores conectados</h3>
            </div>
            <span class="fc-card-index">LOCAL</span>
          </div>
          <div class="fc-mini-map" id="fraudDashboardMap" data-fraud-chart="relationships" role="img" aria-label="Sin expedientes locales para mostrar en el mapa de relaciones">
            <div class="fc-mini-map-empty"><strong>Sin relaciones registradas</strong><span>El mapa usa coincidencias exactas de host.</span></div>
          </div>
          <button class="fc-link-button" type="button" data-fraud-open="network" data-fraud-tab="network">Abrir mapa <span aria-hidden="true">→</span></button>
        </section>
      </div>
      <footer class="fc-home-footer">
        <span><span class="fc-footer-lock" aria-hidden="true"></span> Privacidad local primero</span>
        <span>El análisis de dominios es heurístico; verifica cada fuente por separado.</span>
      </footer>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="alerts" data-fraud-panel="alerts" aria-labelledby="fraudCenterTitle" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> ALERTAS</span>
        <span class="fc-local-badge"><span class="fc-status-dot"></span> Fuentes públicas</span>
      </div>
      <div class="fc-panel-heading">
        <div><p class="fc-eyebrow">FUENTES OFICIALES</p><h2>Novedades de seguridad digital</h2><p>Boletines públicos de CERT.br y materiales de prevención. El contenido aparece en su idioma original.</p></div>
        <button id="fraudAlertsRefresh" class="fc-button fc-button-secondary" type="button"><span class="fc-refresh-icon" aria-hidden="true">↻</span> Actualizar alertas</button>
      </div>
      <div class="fc-module-note"><span class="fc-note-mark" aria-hidden="true">i</span><p>Una alerta describe información publicada por una fuente; no identifica ni acusa a personas.</p></div>
      <p id="fraudAlertsStatus" class="fc-status" role="status" aria-live="polite">Cargando fuentes oficiales…</p>
      <div id="fraudAlertsList" class="fc-alert-list" aria-live="polite"></div>
      <div class="fc-source-links">
        <a href="https://www.gov.br/cisc/pt-br/alertas-de-golpes-digitais" target="_blank" rel="noopener noreferrer">Alertas de golpes digitales · gov.br/CISC <span aria-hidden="true">↗</span></a>
        <a href="https://cert.br/" target="_blank" rel="noopener noreferrer">Centro de Estudios, Respuesta y Tratamiento de Incidentes · CERT.br <span aria-hidden="true">↗</span></a>
        <a href="https://cartilha.cert.br/" target="_blank" rel="noopener noreferrer">Cartilla de Seguridad para Internet <span aria-hidden="true">↗</span></a>
      </div>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="search" data-fraud-panel="search" aria-labelledby="fraudSearchHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> INDICADORES</span>
        <span class="fc-local-badge">Análisis local</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">COMPROBACIÓN DEFENSIVA</p><h2 id="fraudSearchHeading">Buscar un dominio o enlace</h2><p>Revisa señales técnicas y coincidencias con tus propios expedientes. La búsqueda global acepta únicamente dominios y URLs.</p></div></div>
      <form id="fraudSearchForm" class="fc-search-form">
        <label for="fraudSearchInput">Dominio o URL</label>
        <div class="fc-search-row"><div class="fc-input-wrap"><span aria-hidden="true">⌕</span><input id="fraudSearchInput" type="text" inputmode="url" autocomplete="url" maxlength="2048" placeholder="ejemplo.com o https://ejemplo.com" required></div><button class="fc-button" type="submit">Analizar indicador <span aria-hidden="true">→</span></button></div>
      </form>
      <div class="fc-search-scope"><span class="fc-scope-icon" aria-hidden="true">⌁</span><span>Solo dominios y enlaces públicos. No se buscan personas ni se consulta información privada.</span></div>
      <p id="fraudSearchStatus" class="fc-status" role="status" aria-live="polite"></p>
      <div id="fraudSearchResults" class="fc-results"></div>
      <p class="fc-disclaimer">El análisis de esta página es local. Si abres una fuente externa, el dominio o URL se compartirá con ese servicio; revisa sus políticas y sus resultados por separado.</p>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="cases" data-fraud-panel="cases" aria-labelledby="fraudCasesHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> EXPEDIENTES</span>
        <span class="fc-local-badge">Solo navegador</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">DOCUMENTACIÓN LOCAL</p><h2 id="fraudCasesHeading">Expedientes</h2><p>Conserva observaciones verificables, referencias públicas y una cronología en este navegador.</p></div></div>
      <p class="fc-privacy-note"><strong>Privacidad:</strong> los expedientes se guardan solo en este navegador. No agregues contraseñas, datos bancarios ni información personal de terceros.</p>
      <div class="fc-case-workspace">
        <div class="fc-case-create-pane">
          <div class="fc-subsection-heading"><span class="fc-step-index">01</span><div><h3>Nuevo expediente</h3><p>Describe hechos observables, sin atribuir responsabilidades.</p></div></div>
          <form id="fraudCaseForm" class="fc-case-form">
            <label for="fraudCaseTitle">Nombre del caso</label>
            <input id="fraudCaseTitle" type="text" maxlength="100" required placeholder="Ej.: sitio que imita una tienda">
            <label for="fraudCaseIndicator">Dominio o URL relacionado</label>
            <input id="fraudCaseIndicator" type="text" inputmode="url" maxlength="2048" required placeholder="tienda-ejemplo.com">
            <label for="fraudCaseSummary">Resumen de lo observado</label>
            <textarea id="fraudCaseSummary" rows="3" maxlength="1200" required placeholder="Hechos observables, fecha y fuente; evita conclusiones sobre personas."></textarea>
            <label for="fraudCaseEvidenceUrl">Enlace público de evidencia <span>(opcional)</span></label>
            <input id="fraudCaseEvidenceUrl" type="url" maxlength="2048" placeholder="https://…">
            <button class="fc-button" type="submit">Crear expediente <span aria-hidden="true">→</span></button>
          </form>
        </div>
        <div class="fc-case-review-pane">
          <div class="fc-subsection-heading"><span class="fc-step-index">02</span><div><h3>Revisión del caso</h3><p>Selecciona un registro para consultar sus notas y eventos.</p></div></div>
          <div class="fc-case-layout">
            <div id="fraudCaseList" class="fc-case-list" aria-label="Lista de expedientes"></div>
            <div id="fraudCaseDetail" class="fc-case-detail"><div id="fraudCaseEmpty" class="fc-empty"><span class="fc-empty-icon" aria-hidden="true">＋</span><strong>No hay un expediente seleccionado.</strong><span>Crea un caso para añadir notas, evidencia y eventos a su cronología.</span></div></div>
          </div>
        </div>
      </div>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="network" data-fraud-panel="network" aria-labelledby="fraudNetworkHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> CONEXIONES</span>
        <span class="fc-local-badge">Coincidencias exactas</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">RELACIONES ENTRE INDICADORES</p><h2 id="fraudNetworkHeading">Mapa de conexiones</h2><p>Una vista local de expedientes que comparten exactamente un dominio registrado.</p></div></div>
      <div class="fc-graph-legend" aria-label="Leyenda del mapa"><span><i class="legend-case"></i> Expediente local</span><span><i class="legend-host"></i> Host coincidente</span></div>
      <div id="fraudConnectionsEmpty" class="fc-empty fc-empty-graphic"><span class="fc-empty-illustration" aria-hidden="true"><i></i><i></i><i></i><b></b><b></b></span><strong>Aún no hay conexiones para mostrar.</strong><span>Agrega expedientes con dominios o URLs para crear el mapa local.</span></div>
      <div id="fraudConnectionMapWrap" class="fc-graph-wrap" hidden><svg id="fraudConnectionMap" viewBox="0 0 900 540" role="img" aria-label="Mapa local de casos y dominios"></svg></div>
      <p id="fraudConnectionCaption" class="fc-disclaimer">Las líneas muestran coincidencias exactas en tus expedientes; no confirman que dos sitios o casos tengan el mismo responsable.</p>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="photo" data-fraud-panel="photo" aria-labelledby="fraudPhotoHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> METADATOS</span>
        <span class="fc-local-badge">Procesamiento local</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">PRIVACIDAD DE IMÁGENES</p><h2 id="fraudPhotoHeading">Revisar metadatos de una foto</h2><p>Los metadatos se revisan en este dispositivo. La búsqueda pública es opcional, manual y no identifica rostros.</p></div></div>
      <div class="fc-photo-boundary"><span class="fc-photo-lock" aria-hidden="true"></span><div><strong>El archivo no se sube desde esta aplicación.</strong><span>Solo se comparte con un servicio externo si lo eliges y cargas manualmente allí.</span></div></div>
      <label class="fc-file-picker" for="fraudPhotoFile">
        <span class="fc-file-icon" aria-hidden="true">＋</span>
        <span class="fc-file-copy"><strong>Selecciona una imagen</strong><small>JPG, PNG o WebP · hasta 10 MB · solo análisis local</small></span>
        <span class="fc-file-action">Elegir archivo</span>
        <input id="fraudPhotoFile" type="file" accept="image/jpeg,image/png,image/webp">
      </label>
      <p id="fraudPhotoStatus" class="fc-status" role="status" aria-live="polite"></p>
      <div id="fraudPhotoResults" class="fc-photo-results" hidden>
        <div id="fraudPhotoMetadata" class="fc-metadata-list"></div>
        <button id="fraudStripMetadata" class="fc-button fc-button-secondary" type="button" disabled>Crear copia sin metadatos</button>
        <button id="fraudPhotoPublicSearch" class="fc-button fc-button-secondary fc-public-search" type="button" aria-haspopup="dialog" aria-controls="fraudPhotoSearchDialog" disabled>Buscar esta imagen en servicios externos</button>
        <p class="fc-disclaimer">La copia se genera localmente. La imagen original no se modifica.</p>
      </div>
      <dialog id="fraudPhotoSearchDialog" class="fc-photo-search-dialog" aria-labelledby="fraudPhotoSearchTitle" aria-describedby="fraudPhotoSearchNotice">
        <div class="fc-dialog-heading">
          <p class="fc-eyebrow">BÚSQUEDA EXTERNA OPCIONAL</p>
          <h3 id="fraudPhotoSearchTitle">Tú decides si continúas</h3>
        </div>
        <p id="fraudPhotoSearchNotice" class="fc-dialog-notice"><strong>Esta aplicación no sube el archivo.</strong> Si abres un proveedor, tendrás que elegir y subir la imagen manualmente allí. Ese proveedor puede procesar o almacenar la imagen conforme a sus propios términos y políticas.</p>
        <p class="fc-dialog-reminder">No uses la búsqueda pública de imágenes para identificar a personas privadas. Esta herramienta no identifica personas ni realiza reconocimiento facial.</p>
        <div class="fc-dialog-links">
          <a id="fraudGoogleLensLink" class="fc-button fc-button-secondary" href="https://lens.google.com/" target="_blank" rel="noopener noreferrer">Abrir Google Lens <span aria-hidden="true">↗</span></a>
          <a id="fraudTinEyeLink" class="fc-button fc-button-secondary" href="https://tineye.com/" target="_blank" rel="noopener noreferrer">Abrir TinEye <span aria-hidden="true">↗</span></a>
        </div>
        <form method="dialog" class="fc-dialog-close-form">
          <button class="fc-dialog-close" type="submit">Cerrar</button>
        </form>
      </dialog>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="history" data-fraud-panel="history" aria-labelledby="fraudHistoryHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> HISTORIAL</span>
        <span class="fc-local-badge">Almacenamiento local</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">EN ESTE DISPOSITIVO</p><h2 id="fraudHistoryHeading">Historial de investigaciones</h2><p>Consulta los expedientes guardados en el almacenamiento local de este navegador.</p></div><button id="fraudClearHistory" class="fc-button fc-button-danger" type="button">Borrar historial</button></div>
      <div class="fc-history-toolbar"><label for="fraudHistorySearch">Filtrar registros</label><div class="fc-history-search"><span aria-hidden="true">⌕</span><input id="fraudHistorySearch" type="search" maxlength="120" placeholder="Buscar por título o dominio"></div></div>
      <div id="fraudHistoryList" class="fc-history-list"></div>
      <p class="fc-disclaimer">El historial no se sincroniza con otras personas ni con otros dispositivos.</p>
    </section>
  </main>
</section>`;

export default view.trim();
