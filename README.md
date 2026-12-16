# Lumé · Nail Studio

**Probador interactivo de manicura en 3D** · [Abrir la aplicación](https://manicura.moisesvalero.es/) · [Ver la versión móvil](docs/movil.png) · [Ejemplo de ficha para el salón](docs/ficha.png)

Elegir un esmalte a partir de una foto plantea una duda muy concreta. ¿Cómo quedará ese mismo diseño con otro tono de piel, una uña más corta o un acabado mate? Lumé permite comparar esas decisiones sobre una misma mano, combinar diseños por dedo y llevar una referencia visual a la cita.

[![Lumé en escritorio con una manicura roja, selector de tono de piel y catálogo de diseños](static/lume.png)](https://manicura.moisesvalero.es/)

## Una manicura en cuatro pasos

1. **Elige el tono de piel** entre nueve opciones. Arrastra para girar la mano y acerca la vista con la rueda o un pellizco.
2. **Busca una referencia** por nombre, estilo, paleta o colocación. Prueba «mármol» con la paleta Laguna y el dibujo en diagonal.
3. **Personaliza cada dedo.** Toca el anular y cambia solo su diseño. Vuelve a tocarlo o selecciona *Todas las uñas* para editar el conjunto. Puedes deshacer y rehacer los cambios.
4. **Guarda la combinación.** El corazón conserva la manicura completa en el navegador. *Guardar imagen* descarga un PNG con los detalles de cada dedo para enseñárselo a la persona que te hará la manicura.

Con el visor enfocado, las flechas giran la mano, las teclas `+` y `−` ajustan el zoom, `Inicio` restablece la vista y `Esc` cancela la selección. El selector de dedos también permite editar sin pulsar sobre la malla.

## Cómo funciona

### Cinco uñas independientes

El punto de partida es una mano en formato GLB. Cada uña tiene un anclaje, una dirección y una curvatura propios. [El generador de geometría](src/lib/nails.ts) construye la superficie superior, el reverso y los bordes a partir de esas medidas. Cambiar entre almendra, cuadrada, redonda y ataúd modifica el perfil. El largo cambia la extensión del borde libre y conserva la raíz en su sitio. Los dedos mantienen su geometría original.

### Un catálogo de 3.212 variantes

Los 12 diseños iniciales conviven con **40 motivos × 20 paletas × 4 colocaciones**. El [catálogo](src/lib/catalog.ts) identifica cada combinación y permite buscar sin distinguir mayúsculas ni tildes. Las funciones de [dibujo](src/lib/art.ts) y [esmaltado](src/lib/paint.ts) generan las miniaturas y los mapas de color con Canvas 2D. Una semilla reproducible mantiene el dibujo al volver a abrir una favorita.

El navegador solo necesita generar las muestras visibles y los esmaltes que se usan. El [visor](src/lib/studio.ts) limita la densidad de píxeles, reutiliza texturas, libera las que dejan de hacer falta y renderiza al cambiar la vista o la manicura. El módulo 3D se carga bajo demanda en el cliente.

### De la pantalla al salón

<table>
<tr>
<td width="30%"><img src="docs/movil.png" alt="Panel de Lumé bajo el visor 3D en una pantalla móvil"></td>
<td width="70%"><img src="docs/ficha.png" alt="PNG exportado con la vista de la mano y una fila por dedo con diseño, forma, largo y acabado"></td>
</tr>
</table>

La ficha es una guía visual. La iluminación, la pantalla y el producto físico pueden alterar la percepción del color. La aplicación no necesita cuenta. Las favoritas y el tono se guardan en `localStorage` y solo están disponibles en ese navegador y dominio. El historial de edición se reinicia al recargar.

## Stack técnico

| Capa | Tecnología y decisión |
| --- | --- |
| Interfaz | Svelte 5 con runas y TypeScript en modo estricto. SvelteKit 2 prerenderiza la página con `adapter-static`. |
| Diseño | Tailwind CSS 4 y CSS de componentes. Iconos de Lucide y fuentes locales Manrope y Cormorant Garamond mediante Fontsource. |
| Escena | Three.js y WebGL 2. `GLTFLoader` importa la mano, `OrbitControls` controla la cámara y `Raycaster` detecta la uña elegida. |
| Materiales | Canvas 2D, coordenadas UV y materiales físicos con rugosidad, metalicidad y capa transparente para el brillo. |
| Estado | Historial de cambios en memoria, favoritas locales y exportación PNG desde el navegador. |
| Desarrollo | Node.js 22, pnpm 12, Vite 7, Svelte Check, Oxlint, Prettier, Knip, Husky y lint-staged. |
| Pruebas | Node Test Runner y Vitest para la lógica de edición, la geometría y los filtros. |
| Publicación | Vercel sirve los archivos estáticos de `build/`. El proyecto no requiere base de datos ni claves de API. |

## Desarrollo local

Requisitos recomendados: Node.js 22.23, pnpm 12.5.1 y un navegador con WebGL 2.

```sh
git clone https://github.com/moisesvalero/lume-nail-studio.git
cd lume-nail-studio
pnpm install --frozen-lockfile
pnpm run dev
```

Abre la dirección que muestra Vite. El modelo, las fuentes y las texturas necesarias para la prueba están incluidos o se generan localmente.

| Comando | Resultado |
| --- | --- |
| `pnpm run verify` | Ejecuta los controles de calidad, las pruebas y la compilación. |
| `pnpm run test` | Comprueba edición individual y global, 60 combinaciones de dedo, forma y largo, y consistencia del catálogo. |
| `pnpm run check` | Comprueba tipos y diagnósticos de Svelte. |
| `pnpm run lint` · `pnpm run format:check` · `pnpm run knip` | Revisa código, formato y dependencias sin uso. |
| `pnpm run build` · `pnpm run preview` | Genera y sirve la versión de producción en local. |

La [configuración de Vercel](vercel.json) fija la instalación con lockfile y el directorio de salida. Para alojar la aplicación en otro dominio, actualiza la URL canónica y los metadatos de [src/app.html](src/app.html).

## Autoría y recursos

Desarrollo e integración por [Moisés Valero](https://moisesvalero.es/).

- **Modelo 3D** · [Female Hand, de Lola Stray](https://sketchfab.com/3d-models/female-hand-a374d0680fc047afac0e10ef9fea4c52), bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Archivo GLB obtenido de [Objaverse](https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-051/a374d0680fc047afac0e10ef9fea4c52.glb). Se adaptó el material a un flujo de metalicidad y rugosidad. Lumé modifica el tono de piel y sustituye las geometrías de las cinco uñas durante la ejecución. Las capturas muestran esta adaptación.
- **Tipografía, iconos y motor 3D** · [Manrope](static/licencias/manrope.txt), [Cormorant Garamond](static/licencias/cormorant.txt), [Lucide](static/licencias/lucide.txt) y [Three.js](static/licencias/three.txt) conservan sus licencias respectivas.
