# Dashboard de Ventas por Sucursal

App web para consultar ventas diarias y mensuales por sucursal desde SQL Server, con comparativo vs año anterior.

## Requisitos
- Node.js 18+
- SQL Server accesible desde internet (o desde el servidor donde corra la app)

## Instalación local

```bash
npm install
node server.js
# Abre http://localhost:3000
```

## Deploy en Render.com (gratuito)

1. Sube el proyecto a un repositorio en GitHub (sin incluir `db_config.json`)
2. Entra a https://render.com y crea una cuenta gratuita
3. Haz clic en **New → Web Service**
4. Conecta tu repositorio de GitHub
5. Render detecta automáticamente el `render.yaml` — confirma y despliega
6. En ~2 minutos obtendrás una URL pública como `https://ventas-dashboard.onrender.com`
7. Abre la app, haz clic en **Configurar BD** e ingresa los datos de conexión

## ⚠️ Importante sobre el plan gratuito de Render

- Los servicios gratuitos se "duermen" tras 15 min de inactividad (la primera carga tarda ~30s)
- La config (`db_config.json`) se pierde si el servicio se reinicia en el plan gratuito
  → Para persistencia real de config, usa variables de entorno en Render (ver abajo)

## Config persistente en Render (recomendado)

En lugar de guardar `db_config.json` en disco (que se pierde), puedes agregar variables de entorno en el panel de Render:

```
DB_SERVER=tu_servidor
DB_PORT=1433
DB_DATABASE=tu_base
DB_USER=tu_usuario
DB_PASSWORD=tu_clave
DB_ENCRYPT=false
```

Y en `server.js` la función `loadConfig()` puede leer primero de variables de entorno.

## Estructura del proyecto

```
ventas-app/
├── server.js          # Backend Express + API SQL
├── package.json
├── render.yaml        # Config de deploy en Render
├── db_config.json     # Creado automáticamente al guardar config (no subir a git)
└── public/
    └── index.html     # Frontend completo
```

## Tablas utilizadas

- `dbo.ALBVENTACAB` — Cabecera de ventas (TOTALNETO, TIPODOC, FECHA)
- `dbo.ALBVENTALIN` — Líneas de ventas (join para obtener CODALMACEN)
- `dbo.ALMACEN`     — Nombres de sucursales
- `dbo.TIPOSDOC`    — Tipos de documento (filtro TIPODOC >= 5)
