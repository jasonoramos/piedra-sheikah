# Publicar la Piedra Sheikah en GitHub Pages

La app tiene que estar en una dirección con HTTPS para que funcionen la instalación, el modo avión y la cámara. GitHub Pages lo da gratis.

## La primera vez

1. Entra a https://github.com e inicia sesión.
2. Arriba a la derecha: **+** → **New repository**.
   - Nombre: por ejemplo `piedra` (la dirección quedará `https://TU-USUARIO.github.io/piedra/`).
   - **Public** (Pages gratis solo funciona con repositorios públicos).
   - Marca **Add a README file**.
   - **Create repository**.
3. En el repositorio: **Add file** → **Upload files**.
4. Abre la carpeta `C:\fragmentos_de_la_trifuerza\app` en el Explorador, selecciona **todo lo que hay adentro** (no la carpeta `app` misma: `index.html`, `sw.js`, `manifest.webmanifest` y las carpetas `audio`, `css`, `fonts`, `img`, `js`; no hace falta subir este `PUBLICAR.md`) y arrástralo a la página.
5. Espera a que terminen de subir y aprieta **Commit changes**.
6. **Settings** → **Pages** (menú izquierdo). En *Build and deployment*: Source **Deploy from a branch**, Branch **main** y carpeta **/ (root)** → **Save**.
7. Espera 1 o 2 minutos y recarga esa página: arriba aparece *Your site is live at …*. Esa es la dirección de la app.

## Cada actualización

1. Claude sube el número en `js/version.js`.
2. Repite los pasos 3 a 5 con los archivos que cambiaron (o con todo; los que ya existen se reemplazan).
3. En el celular, con internet, abre la app, espera unos segundos y entra al panel de adultos: aparece **Usar la versión nueva**. Revisa que *Versión guardada* sea la nueva y que diga *Lista para modo avión*.

## Abrir el panel de adultos

Mantén presionada la **esquina superior derecha** de la pantalla durante 3 segundos.
