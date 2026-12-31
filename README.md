# STOK SUMMA IGNIS

Portal B2B minimalista para consultar existencias de almacén desde Google Sheets (`existencias`), supervisar alertas de stock bajo, configurar máximos/mínimos en el dashboard de porcentaje de almacén, visualizar imágenes de AppSheet desde Google Drive y exportar reportes en PDF y Excel.

## Despliegue en Netlify (desde GitHub)

El repositorio ya incluye `netlify.toml` y las funciones sin dependencias en `netlify/functions/`:

- `netlify/functions/existencias.mjs` → `/api/existencias` (lee la pestaña `existencias` sin pedir inicio de sesión)
- `netlify/functions/image.mjs` → `/api/image` (sirve miniaturas y fotos públicas de Google Drive sin bloqueos)

### Pasos en Netlify
1. Conecta tu repositorio de GitHub en Netlify (**Add new site → Import an existing project**).
2. Verifica que la configuración detectada sea:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
   - **Node version:** `22` (definida en `netlify.toml`)
3. Pulsa **Deploy site**. No se requieren variables de entorno adicionales para la consulta de existencias e imágenes públicas.

## Requisitos de la hoja e imágenes
- La hoja vinculada debe estar compartida como **Cualquier persona con el enlace → Lector**.
- Las imágenes referenciadas en la columna `URL Imagen` deben provenir de una carpeta compartida como **Cualquier persona con el enlace → Lector**.

## Desarrollo local
```bash
npm install
npm run dev
```
