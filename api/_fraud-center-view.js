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
              <span class="fc-card-index">01 — 10</span>
          </div>
          <nav class="fc-module-grid" aria-label="Módulos de investigación">
            <button class="fc-module-tile tile-alerts" type="button" data-fraud-open="alerts" data-fraud-tab="alerts">
              <span class="fc-module-icon icon-radar" aria-hidden="true"><i></i></span>
              <span class="fc-module-copy"><strong>Inteligencia de amenazas</strong><small>Alertas e indicadores</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-search" type="button" data-fraud-open="search" data-fraud-tab="search">
              <span class="fc-module-icon icon-search" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Buscar indicador</strong><small>Dominio o URL</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-site" type="button" data-fraud-open="site">
              <span class="fc-module-icon icon-site" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Analizar página</strong><small>HTML aportado, local</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-authorized" type="button" data-fraud-open="authorized">
              <span class="fc-module-icon icon-key" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Verificación autorizada</strong><small>Prueba DNS antes de revisar</small></span>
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
              <span class="fc-module-copy"><strong>Laboratorio de metadatos</strong><small>Imágenes y documentos</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-reputation" type="button" data-fraud-open="reputation">
              <span class="fc-module-icon icon-shield" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Reputación y dominios</strong><small>Fuentes y comparación local</small></span>
              <span class="fc-module-arrow" aria-hidden="true">↗</span>
            </button>
            <button class="fc-module-tile tile-timeline" type="button" data-fraud-open="timeline">
              <span class="fc-module-icon icon-timeline" aria-hidden="true"></span>
              <span class="fc-module-copy"><strong>Reconstruir acontecimientos</strong><small>Cronología de pruebas aportadas</small></span>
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
        <div><p class="fc-eyebrow">FUENTES ABIERTAS</p><h2>Centro de inteligencia de amenazas</h2><p>Consulta alertas públicas y registra indicadores que tú aportes, sin visitar dominios ni ejecutar archivos.</p></div>
        <button id="fraudAlertsRefresh" class="fc-button fc-button-secondary" type="button"><span class="fc-refresh-icon" aria-hidden="true">↻</span> Actualizar alertas</button>
      </div>
      <div class="fc-module-note"><span class="fc-note-mark" aria-hidden="true">i</span><p>Una alerta describe información publicada por una fuente; no identifica ni acusa a personas.</p></div>
      <p id="fraudAlertsStatus" class="fc-status" role="status" aria-live="polite">Cargando fuentes oficiales…</p>
      <div id="fraudAlertsList" class="fc-alert-list" aria-live="polite"></div>
      <section class="fc-intel-workspace" aria-labelledby="fraudIntelHeading">
        <div class="fc-subsection-heading"><span class="fc-step-index">+</span><div><h3 id="fraudIntelHeading">Registrar indicadores de un boletín</h3><p>Analiza texto público que pegues aquí. Solo guarda dominios y URLs detectados.</p></div></div>
        <form id="fraudIntelForm" class="fc-case-form">
          <label for="fraudIntelCampaign">Campaña o alerta</label>
          <input id="fraudIntelCampaign" type="text" maxlength="120" required placeholder="Nombre publicado por la fuente">
          <label for="fraudIntelSource">Enlace HTTPS de la fuente</label>
          <input id="fraudIntelSource" type="url" maxlength="2048" required placeholder="https://fuente.example/alerta">
          <label for="fraudIntelText">Extracto público aportado</label>
          <textarea id="fraudIntelText" rows="5" maxlength="8000" required placeholder="Pega solo el fragmento público que quieres revisar."></textarea>
          <button class="fc-button" type="submit">Extraer indicadores <span aria-hidden="true">→</span></button>
        </form>
        <div id="fraudIntelStatus" class="fc-status" role="status" aria-live="polite"></div>
        <div id="fraudIntelList" class="fc-alert-list"></div>
      </section>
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

    <section class="fc-panel" role="tabpanel" data-fraud-page="site" aria-labelledby="fraudSiteHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> HTML LOCAL</span>
        <span class="fc-local-badge">Sin conexión al dominio</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">ANÁLISIS PASIVO</p><h2 id="fraudSiteHeading">Analizar una página aportada</h2><p>Revisa tecnologías visibles, enlaces, redirecciones declaradas, contactos empresariales, redes sociales y señales técnicas del HTML que pegues o selecciones.</p></div></div>
      <div class="fc-photo-boundary"><span class="fc-photo-lock" aria-hidden="true"></span><div><strong>El dominio no se visita.</strong><span>El archivo se procesa en este dispositivo; no hacemos rastreo, pruebas activas ni lectura de cabeceras remotas.</span></div></div>
      <form id="fraudSiteForm" class="fc-case-form">
        <label for="fraudSiteUrl">URL pública de referencia</label>
        <input id="fraudSiteUrl" type="url" maxlength="2048" required placeholder="https://ejemplo.com">
        <label for="fraudSiteHtmlFile">Seleccionar un archivo HTML guardado</label>
        <input id="fraudSiteHtmlFile" class="fc-native-file" type="file" accept=".html,.htm,text/html">
        <label for="fraudSiteSource">Código HTML guardado o pegado <span>(máximo 1 MB)</span></label>
        <textarea id="fraudSiteSource" rows="9" maxlength="1000000" required placeholder="Pega aquí el código fuente que tú guardaste; no incluyas contraseñas ni datos privados."></textarea>
        <button class="fc-button" type="submit">Analizar HTML localmente <span aria-hidden="true">→</span></button>
      </form>
      <p id="fraudSiteStatus" class="fc-status" role="status" aria-live="polite"></p>
      <div id="fraudSiteReport" class="fc-analysis-report"></div>
      <p class="fc-disclaimer">Las señales son orientativas. Las redirecciones declaradas no prueban la cadena real; la seguridad del servidor requiere una revisión autorizada por separado.</p>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="authorized" aria-labelledby="fraudAuthorizedHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> VERIFICACIÓN AUTORIZADA</span>
        <span class="fc-local-badge">Solo dominio verificado</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">CONTROL DE DOMINIO</p><h2 id="fraudAuthorizedHeading">Verificación autorizada</h2><p>Primero demuestra control del DNS. Solo después se permite una petición HTTPS HEAD a la raíz del dominio.</p></div></div>
      <div class="fc-photo-boundary"><span class="fc-photo-lock" aria-hidden="true"></span><div><strong>Comprobación de bajo impacto.</strong><span>No se escanean puertos ni rutas, no se descargan páginas y no se siguen redirecciones. Solo se leen TLS y algunas cabeceras públicas.</span></div></div>
      <form id="fraudAuthorizedForm" class="fc-case-form">
        <label for="fraudAuthorizedDomain">Dominio HTTPS que controlas</label>
        <input id="fraudAuthorizedDomain" type="url" maxlength="2048" required placeholder="https://ejemplo.com">
        <button class="fc-button" type="submit">Generar prueba DNS TXT <span aria-hidden="true">→</span></button>
      </form>
      <section id="fraudDnsChallenge" class="fc-subtool" aria-labelledby="fraudDnsChallengeHeading" hidden>
        <h3 id="fraudDnsChallengeHeading">Publica este registro DNS temporal</h3>
        <p>Añade un registro TXT en el proveedor DNS. La verificación consulta DNS; no visita el sitio.</p>
        <dl class="fc-dns-record">
          <div><dt>Nombre</dt><dd id="fraudDnsRecordName"></dd></div>
          <div><dt>Valor</dt><dd id="fraudDnsRecordValue"></dd></div>
        </dl>
        <div class="fc-action-row">
          <button id="fraudVerifyDnsRecord" class="fc-button fc-button-secondary" type="button">Verificar registro TXT</button>
          <button id="fraudCopyDnsRecord" class="fc-button fc-button-secondary" type="button">Copiar registro</button>
        </div>
        <p id="fraudDnsStatus" class="fc-status" role="status" aria-live="polite"></p>
      </section>
      <section id="fraudAuthorizedCheck" class="fc-subtool" aria-labelledby="fraudAuthorizedCheckHeading" hidden>
        <h3 id="fraudAuthorizedCheckHeading">Comprobación HTTPS limitada</h3>
        <p>El servidor valida el TXT otra vez, resuelve solo IPv4 pública, fija esa dirección y envía un único HEAD sin cookies. No lee el cuerpo ni sigue redirecciones.</p>
        <button id="fraudRunAuthorizedCheck" class="fc-button" type="button" disabled>Comprobar HTTPS ahora <span aria-hidden="true">→</span></button>
        <p id="fraudAuthorizedCheckStatus" class="fc-status" role="status" aria-live="polite"></p>
        <div id="fraudAuthorizedCheckReport" class="fc-analysis-report"></div>
      </section>
      <p class="fc-disclaimer">Tras terminar, elimina el TXT temporal desde tu proveedor DNS. Los resultados técnicos son indicios, no una auditoría completa ni una conclusión sobre culpabilidad.</p>
    </section>

    <section class="fc-panel" role="tabpanel" data-fraud-page="reputation" aria-labelledby="fraudReputationHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> REPUTACIÓN</span>
        <span class="fc-local-badge">Consultas manuales</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">FUENTES PÚBLICAS</p><h2 id="fraudReputationHeading">Reputación y comparación local</h2><p>Abre fuentes públicas por decisión propia o compara dos archivos HTML aportados.</p></div></div>
      <section class="fc-subtool" aria-labelledby="fraudReputationCheckHeading">
        <h3 id="fraudReputationCheckHeading">Consultar reputación del dominio</h3>
        <p>Los proveedores reciben el dominio solo cuando tú abres su enlace. Esta página no envía consultas automáticamente.</p>
        <form id="fraudReputationForm" class="fc-search-form">
          <label for="fraudReputationDomain">Dominio público</label>
          <div class="fc-search-row"><div class="fc-input-wrap"><span aria-hidden="true">⌕</span><input id="fraudReputationDomain" type="text" inputmode="url" maxlength="253" placeholder="ejemplo.com" required></div><button class="fc-button" type="submit">Ver fuentes <span aria-hidden="true">→</span></button></div>
        </form>
        <div id="fraudReputationLinks" class="fc-source-links"></div>
        <p class="fc-disclaimer">Los resultados pueden ser incompletos o estar desactualizados; revisa la fecha, metodología y políticas de cada proveedor.</p>
      </section>
      <section class="fc-subtool" aria-labelledby="fraudCompareHeading">
        <h3 id="fraudCompareHeading">Comparar dos archivos HTML</h3>
        <p>Compara tecnologías visibles y hosts de recursos enlazados. No consulta DNS, direcciones IP ni infraestructura.</p>
        <form id="fraudCompareForm" class="fc-compare-form">
          <div class="fc-compare-grid">
            <fieldset>
              <legend>Primer dominio</legend>
              <label for="fraudCompareUrlA">URL de referencia</label>
              <input id="fraudCompareUrlA" type="url" maxlength="2048" required placeholder="https://primero.example">
              <label for="fraudCompareFileA">HTML guardado</label>
              <input id="fraudCompareFileA" class="fc-native-file" type="file" accept=".html,.htm,text/html" required>
            </fieldset>
            <fieldset>
              <legend>Segundo dominio</legend>
              <label for="fraudCompareUrlB">URL de referencia</label>
              <input id="fraudCompareUrlB" type="url" maxlength="2048" required placeholder="https://segundo.example">
              <label for="fraudCompareFileB">HTML guardado</label>
              <input id="fraudCompareFileB" class="fc-native-file" type="file" accept=".html,.htm,text/html" required>
            </fieldset>
          </div>
          <button class="fc-button" type="submit">Comparar localmente <span aria-hidden="true">→</span></button>
        </form>
        <p id="fraudCompareStatus" class="fc-status" role="status" aria-live="polite"></p>
        <div id="fraudCompareReport" class="fc-analysis-report"></div>
        <p class="fc-disclaimer">Una coincidencia técnica visible no demuestra que los dominios tengan el mismo propietario o servidor.</p>
      </section>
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
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">PRIVACIDAD DE ARCHIVOS</p><h2 id="fraudPhotoHeading">Laboratorio de metadatos</h2><p>Consulta fechas, dispositivo y software en imágenes, además de propiedades disponibles en PDF y DOCX.</p></div></div>
      <div class="fc-photo-boundary"><span class="fc-photo-lock" aria-hidden="true"></span><div><strong>Los archivos se analizan localmente.</strong><span>No se suben ni se guardan. La búsqueda externa está disponible solo para imágenes y requiere que tú las cargues manualmente.</span></div></div>
      <label class="fc-file-picker" for="fraudPhotoFile">
        <span class="fc-file-icon" aria-hidden="true">＋</span>
        <span class="fc-file-copy"><strong>Selecciona una imagen o documento</strong><small>JPG, PNG, WebP, PDF o DOCX · hasta 10 MB · análisis local</small></span>
        <span class="fc-file-action">Elegir archivo</span>
        <input id="fraudPhotoFile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.docx">
      </label>
      <p id="fraudPhotoStatus" class="fc-status" role="status" aria-live="polite"></p>
      <div id="fraudPhotoResults" class="fc-photo-results" hidden>
        <div id="fraudPhotoMetadata" class="fc-metadata-list"></div>
        <button id="fraudStripMetadata" class="fc-button fc-button-secondary" type="button" disabled hidden>Crear copia sin metadatos</button>
        <button id="fraudPhotoPublicSearch" class="fc-button fc-button-secondary fc-public-search" type="button" aria-haspopup="dialog" aria-controls="fraudPhotoSearchDialog" disabled hidden>Buscar esta imagen en servicios externos</button>
        <p id="fraudStripMetadataNote" class="fc-disclaimer">La copia limpia solo está disponible para imágenes compatibles; el documento original no se modifica.</p>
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

    <section class="fc-panel" role="tabpanel" data-fraud-page="timeline" aria-labelledby="fraudTimelineHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-back aria-label="Volver al centro">← <span>Centro</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> CRONOLOGÍA</span>
        <span class="fc-local-badge">Solo este dispositivo</span>
      </div>
      <div class="fc-panel-heading"><div><p class="fc-eyebrow">RECONSTRUCCIÓN LOCAL</p><h2 id="fraudTimelineHeading">Reconstruir acontecimientos</h2><p>Ordena mensajes con fechas visibles y fechas de archivos que tú aportes.</p></div></div>
      <div class="fc-privacy-note"><strong>Privacidad:</strong> el contenido no se envía ni se conserva completo. No hay OCR; las capturas usan su fecha de archivo o EXIF disponible. Revisa manualmente cada fecha.</div>
      <section class="fc-subtool" aria-labelledby="fraudTimelineMessageHeading">
        <h3 id="fraudTimelineMessageHeading">Extraer fechas de texto aportado</h3>
        <p>Pega mensajes o notas con una fecha por línea (AAAA-MM-DD o DD/MM/AAAA). Solo se guardan las líneas con fecha detectada.</p>
        <form id="fraudTimelineTextForm" class="fc-case-form">
          <label for="fraudTimelineMessages">Mensajes o notas</label>
          <textarea id="fraudTimelineMessages" rows="6" maxlength="20000" placeholder="2026-12-22 14:30 — Mensaje de ejemplo aportado"></textarea>
          <button class="fc-button fc-button-secondary" type="submit">Extraer fechas <span aria-hidden="true">→</span></button>
        </form>
        <p id="fraudTimelineTextStatus" class="fc-status" role="status" aria-live="polite"></p>
      </section>
      <section class="fc-subtool" aria-labelledby="fraudTimelineFileHeading">
        <h3 id="fraudTimelineFileHeading">Añadir fechas de archivos</h3>
        <p>Lee metadatos locales de imágenes y PDF/DOCX, o la fecha de modificación de otros archivos. No extrae texto de capturas.</p>
        <label for="fraudTimelineFiles">Archivos aportados</label>
        <input id="fraudTimelineFiles" class="fc-native-file" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.docx,.txt,.eml">
        <button id="fraudTimelineImportFiles" class="fc-button fc-button-secondary" type="button">Agregar fechas de archivos</button>
        <p id="fraudTimelineFileStatus" class="fc-status" role="status" aria-live="polite"></p>
      </section>
      <section class="fc-subtool" aria-labelledby="fraudTimelineManualHeading">
        <h3 id="fraudTimelineManualHeading">Corregir o añadir un acontecimiento</h3>
        <form id="fraudTimelineManualForm" class="fc-case-form">
          <label for="fraudTimelineDate">Fecha y hora</label>
          <input id="fraudTimelineDate" type="datetime-local" required>
          <label for="fraudTimelineTitle">Acontecimiento</label>
          <input id="fraudTimelineTitle" type="text" maxlength="120" required placeholder="Qué ocurrió">
          <label for="fraudTimelineDetail">Detalles verificables</label>
          <textarea id="fraudTimelineDetail" rows="3" maxlength="1200" required placeholder="Describe el hecho sin atribuir culpabilidad."></textarea>
          <button class="fc-button" type="submit">Añadir a la cronología <span aria-hidden="true">→</span></button>
        </form>
      </section>
      <div class="fc-panel-heading fc-reconstructed-heading"><div><p class="fc-eyebrow">ORDEN CRONOLÓGICO</p><h2>Cronología reconstruida</h2></div><button id="fraudTimelineClear" class="fc-button fc-button-danger" type="button">Borrar cronología</button></div>
      <div id="fraudReconstructedTimeline" class="fc-reconstructed-timeline"></div>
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

    <section class="fc-panel" role="tabpanel" data-fraud-page="tool-f" aria-labelledby="fraudToolFHeading" hidden>
      <div class="fc-module-topbar">
        <button class="fc-page-back" type="button" data-fraud-exit aria-label="Volver a las opciones">← <span>Volver</span></button>
        <span class="fc-breadcrumb">HERRAMIENTAS <b>/</b> HERRAMIENTA F</span>
        <span class="fc-local-badge">Solo este navegador</span>
      </div>
      <div class="fc-panel-heading">
        <div>
          <p class="fc-eyebrow">ESPACIO PERSONAL</p>
          <h2 id="fraudToolFHeading">Herramienta F</h2>
          <p>Pega tu HTML y pulsa Probar para abrirlo en un marco aislado. Solo podrá cargar recursos y conectar con dominios propios verificados.</p>
        </div>
      </div>
      <div class="fc-module-note" role="note">
        <span class="fc-note-mark" aria-hidden="true">i</span>
        <p>El código se guarda en este navegador y no se envía al servidor. El marco no puede leer la sesión ni el contenido del Centro Antifraude.</p>
      </div>
      <section class="fc-subtool fc-tool-domain-access" aria-labelledby="fraudToolFDomainsHeading">
        <h3 id="fraudToolFDomainsHeading">Dominios con acceso web</h3>
        <p>Agrega solo dominios que controles. Tendrás que publicar un TXT para probar el control. El marco limita conexiones y recursos a esta lista, bloquea ventanas emergentes y no puede leer el Centro Antifraude.</p>
        <form id="fraudToolFDomainForm" class="fc-inline-form">
          <label for="fraudToolFDomain">Dominio HTTPS propio</label>
          <input id="fraudToolFDomain" type="url" inputmode="url" autocomplete="url" maxlength="2048" placeholder="https://misitio.com" required>
          <button class="fc-button fc-button-secondary" type="submit">Preparar TXT</button>
        </form>
        <div id="fraudToolFDnsChallenge" class="fc-tool-dns-challenge" hidden>
          <p>Añade este registro TXT a tu DNS:</p>
          <dl><dt>Nombre</dt><dd id="fraudToolFDnsName"></dd><dt>Valor</dt><dd id="fraudToolFDnsValue"></dd></dl>
          <button id="fraudToolFCopyDns" class="fc-button fc-button-secondary" type="button">Copiar registro</button>
          <button id="fraudToolFVerifyDns" class="fc-button" type="button">Verificar y agregar</button>
        </div>
        <p id="fraudToolFDnsStatus" class="fc-status" role="status" aria-live="polite">No se permite el dominio de esta aplicación ni dominios compartidos de alojamiento.</p>
        <div id="fraudToolFDomainList" class="fc-tool-domain-list" aria-label="Dominios permitidos"></div>
      </section>
      <div class="fc-code-editor">
        <label for="fraudToolFSource">Código HTML <span>Máximo 1.000.000 caracteres</span></label>
        <textarea id="fraudToolFSource" maxlength="1000000" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Pega tu código HTML aquí."></textarea>
        <div class="fc-code-actions">
          <button id="fraudToolFSave" class="fc-button" type="button">Guardar en este navegador</button>
          <button id="fraudToolFRun" class="fc-button fc-button-secondary" type="button">Probar código</button>
          <button id="fraudToolFClear" class="fc-button fc-button-danger" type="button">Borrar contenido guardado</button>
        </div>
        <p id="fraudToolFStatus" class="fc-status" role="status" aria-live="polite">Pega o escribe HTML y pulsa Probar código. No uses este marco como navegador general.</p>
        <iframe id="fraudToolFPreview" class="fc-tool-preview" title="Vista de prueba aislada" sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" loading="lazy" hidden></iframe>
      </div>
    </section>
  </main>
</section>`;

export default view.trim();
