const express = require('express');
const mssql = require('mssql');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const CONFIG_PATH = path.join(__dirname, 'db_config.json');

// ─── Helpers de configuración ──────────────────────────────────────────────
function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function buildMssqlConfig(cfg) {
  return {
    server: cfg.server,
    port: parseInt(cfg.port) || 1433,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    options: {
      encrypt: cfg.encrypt === true || cfg.encrypt === 'true',
      trustServerCertificate: true,
      enableArithAbort: true,
      connectTimeout: 15000,
      requestTimeout: 30000,
    },
  };
}

// ─── Rutas de configuración ────────────────────────────────────────────────
app.get('/api/config', (req, res) => {
  const cfg = loadConfig();
  if (!cfg) return res.json({ configured: false });
  // No devolver la contraseña completa
  const safe = { ...cfg, password: cfg.password ? '***' : '', configured: true };
  res.json(safe);
});

app.post('/api/config', (req, res) => {
  const { server, port, database, user, password, encrypt } = req.body;
  if (!server || !database || !user || !password) {
    return res.status(400).json({ error: 'Faltan campos obligatorios.' });
  }
  const cfg = { server, port: port || 1433, database, user, password, encrypt: encrypt || false };
  saveConfig(cfg);
  res.json({ ok: true });
});

app.post('/api/config/test', async (req, res) => {
  const cfg = req.body;
  try {
    const pool = await mssql.connect(buildMssqlConfig(cfg));
    await pool.request().query('SELECT 1');
    await pool.close();
    res.json({ ok: true, message: 'Conexión exitosa.' });
  } catch (err) {
    res.json({ ok: false, message: err.message });
  }
});

// ─── Ruta principal de ventas ──────────────────────────────────────────────
app.get('/api/ventas', async (req, res) => {
  const cfg = loadConfig();
  if (!cfg) return res.status(400).json({ error: 'Base de datos no configurada.' });

  const { fecha } = req.query; // formato YYYY-MM-DD
  if (!fecha) return res.status(400).json({ error: 'Falta parámetro fecha.' });

  const fechaDate = new Date(fecha + 'T00:00:00');
  if (isNaN(fechaDate)) return res.status(400).json({ error: 'Fecha inválida.' });

  // Calcular fechas del año anterior
  const fechaAnterior = new Date(fechaDate);
  fechaAnterior.setFullYear(fechaAnterior.getFullYear() - 1);

  const mesInicio = `${fechaDate.getFullYear()}-${String(fechaDate.getMonth() + 1).padStart(2, '0')}-01`;
  const mesInicioAnterior = `${fechaAnterior.getFullYear()}-${String(fechaAnterior.getMonth() + 1).padStart(2, '0')}-01`;

  const fechaStr = fecha;                                          // YYYY-MM-DD
  const fechaAntStr = fechaAnterior.toISOString().slice(0, 10);   // YYYY-MM-DD
  const mesInicioStr = mesInicio;
  const mesInicioAntStr = mesInicioAnterior;

  const sql = `
    -- ── VENTAS DEL DÍA ACTUAL ─────────────────────────────────────────────
    SELECT
      'dia_actual'        AS periodo,
      ALM.CODALMACEN,
      ALM.NOMBREALMACEN,
      ISNULL(SUM(CAB.TOTALNETO), 0) AS total
    FROM dbo.ALMACEN ALM
    LEFT JOIN (
      SELECT DISTINCT LIN.CODALMACEN, LIN.NUMSERIE, LIN.NUMALBARAN
      FROM dbo.ALBVENTALIN LIN
    ) LIN ON LIN.CODALMACEN = ALM.CODALMACEN
    LEFT JOIN dbo.ALBVENTACAB CAB
      ON  CAB.NUMSERIE  = LIN.NUMSERIE
      AND CAB.NUMALBARAN = LIN.NUMALBARAN
      AND CAST(CAB.FECHA AS DATE) = @fechaActual
      AND CAB.TIPODOC >= 5
    GROUP BY ALM.CODALMACEN, ALM.NOMBREALMACEN

    UNION ALL

    -- ── ACUMULADO MES ACTUAL ──────────────────────────────────────────────
    SELECT
      'mes_actual'        AS periodo,
      ALM.CODALMACEN,
      ALM.NOMBREALMACEN,
      ISNULL(SUM(CAB.TOTALNETO), 0) AS total
    FROM dbo.ALMACEN ALM
    LEFT JOIN (
      SELECT DISTINCT LIN.CODALMACEN, LIN.NUMSERIE, LIN.NUMALBARAN
      FROM dbo.ALBVENTALIN LIN
    ) LIN ON LIN.CODALMACEN = ALM.CODALMACEN
    LEFT JOIN dbo.ALBVENTACAB CAB
      ON  CAB.NUMSERIE  = LIN.NUMSERIE
      AND CAB.NUMALBARAN = LIN.NUMALBARAN
      AND CAST(CAB.FECHA AS DATE) >= @mesInicio
      AND CAST(CAB.FECHA AS DATE) <= @fechaActual
      AND CAB.TIPODOC >= 5
    GROUP BY ALM.CODALMACEN, ALM.NOMBREALMACEN

    UNION ALL

    -- ── VENTAS DEL DÍA AÑO ANTERIOR ──────────────────────────────────────
    SELECT
      'dia_anterior'      AS periodo,
      ALM.CODALMACEN,
      ALM.NOMBREALMACEN,
      ISNULL(SUM(CAB.TOTALNETO), 0) AS total
    FROM dbo.ALMACEN ALM
    LEFT JOIN (
      SELECT DISTINCT LIN.CODALMACEN, LIN.NUMSERIE, LIN.NUMALBARAN
      FROM dbo.ALBVENTALIN LIN
    ) LIN ON LIN.CODALMACEN = ALM.CODALMACEN
    LEFT JOIN dbo.ALBVENTACAB CAB
      ON  CAB.NUMSERIE  = LIN.NUMSERIE
      AND CAB.NUMALBARAN = LIN.NUMALBARAN
      AND CAST(CAB.FECHA AS DATE) = @fechaAnterior
      AND CAB.TIPODOC >= 5
    GROUP BY ALM.CODALMACEN, ALM.NOMBREALMACEN

    UNION ALL

    -- ── ACUMULADO MES AÑO ANTERIOR ───────────────────────────────────────
    SELECT
      'mes_anterior'      AS periodo,
      ALM.CODALMACEN,
      ALM.NOMBREALMACEN,
      ISNULL(SUM(CAB.TOTALNETO), 0) AS total
    FROM dbo.ALMACEN ALM
    LEFT JOIN (
      SELECT DISTINCT LIN.CODALMACEN, LIN.NUMSERIE, LIN.NUMALBARAN
      FROM dbo.ALBVENTALIN LIN
    ) LIN ON LIN.CODALMACEN = ALM.CODALMACEN
    LEFT JOIN dbo.ALBVENTACAB CAB
      ON  CAB.NUMSERIE  = LIN.NUMSERIE
      AND CAB.NUMALBARAN = LIN.NUMALBARAN
      AND CAST(CAB.FECHA AS DATE) >= @mesInicioAnterior
      AND CAST(CAB.FECHA AS DATE) <= @fechaAnterior
      AND CAB.TIPODOC >= 5
    GROUP BY ALM.CODALMACEN, ALM.NOMBREALMACEN

    ORDER BY ALM.CODALMACEN, periodo
  `;

  let pool;
  try {
    pool = await mssql.connect(buildMssqlConfig(cfg));
    const request = pool.request();
    request.input('fechaActual',      mssql.Date, fechaStr);
    request.input('fechaAnterior',    mssql.Date, fechaAntStr);
    request.input('mesInicio',        mssql.Date, mesInicioStr);
    request.input('mesInicioAnterior',mssql.Date, mesInicioAntStr);

    const result = await request.query(sql);

    // Pivotear en objeto indexado por sucursal
    const sucursales = {};
    for (const row of result.recordset) {
      const key = row.CODALMACEN;
      if (!sucursales[key]) {
        sucursales[key] = {
          codigo: row.CODALMACEN,
          nombre: row.NOMBREALMACEN,
          dia_actual: 0,
          mes_actual: 0,
          dia_anterior: 0,
          mes_anterior: 0,
        };
      }
      sucursales[key][row.periodo] = Number(row.total);
    }

    const lista = Object.values(sucursales).sort((a, b) => a.codigo.localeCompare(b.codigo));
    res.json({
      fecha_consulta: fechaStr,
      fecha_anterior: fechaAntStr,
      mes_inicio: mesInicioStr,
      mes_inicio_anterior: mesInicioAntStr,
      sucursales: lista,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    if (pool) await pool.close().catch(() => {});
  }
});

// ─── Fallback SPA ──────────────────────────────────────────────────────────
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor corriendo en puerto ${PORT}`));
