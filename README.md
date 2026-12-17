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

## Mi mano

**Luz IA** adapta los reflejos de cada extensión a la foto. El navegador analiza una muestra de 12 × 12 píxeles por uña y genera mapas de luz para brillo y mate. Solo se aplica el sombreado dentro del contorno del gel. El dibujo procede del catálogo y la foto se procesa en el dispositivo. Si la detección falla, revisa el contorno con **Ajustar**. Puedes desactivar Luz IA para comparar con la iluminación clásica, que también se usa si falla la descarga del modelo.

Los [pesos de iluminación](static/photo/gel-light-v1.bin) ocupan 50 304 bytes. Para regenerarlos desde la raíz del proyecto ejecuta `python scripts/train_gel.py` con Python 3.11, PyTorch 2.8 y NumPy. El entrenamiento utiliza ejemplos sintéticos y es opcional. La aplicación ejecuta la inferencia en TypeScript sin servicios de pago.

Pulsa **Mi mano** y elige una fotografía o abre la cámara del móvil. Usa luz difusa, separa los dedos y deja espacio por encima de las puntas. Elige la forma de gel (almendra, cuadrada, redonda o ataúd) y el largo (corto, medio o largo). La guía pide una sola mano abierta, vista desde arriba, con la muñeca visible. Si la postura o el encuadre no son adecuados, indica cómo repetir la foto. El editor utiliza los dedos como referencia y permite revisar los contornos estimados. Toca una uña para personalizarla o elige todas. **Antes** muestra la foto original. **Guardar imagen** exporta la foto con las extensiones de gel en PNG, sin controles y con un máximo de 2048 píxeles en el lado mayor.

**Ajustar** permite mover el contorno, arrastrar sus puntos, orientar la punta con el control de dirección o invertirla 180° y corregir uñas omitidas o sobrantes. Con la foto enfocada puedes usar las flechas y las teclas de suma y resta para mover y redimensionar el contorno. En **Añadir**, pulsa Intro para crear uno en el centro. Los reflejos intensos, las oclusiones y las uñas pequeñas pueden requerir retoques. La extensión se ajusta a la cutícula y se proyecta sobre la foto. En poses con dedos cruzados o en los bordes de la imagen, la punta puede solaparse con otro dedo o quedar recortada. Al volver al estudio se restaura la manicura anterior. Guarda el resultado antes de salir.

La foto se procesa en memoria en el dispositivo. [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) localiza 21 puntos. Lumé estima la postura a partir de sus distancias y de su profundidad relativa. El modelo U-Net de [NailVirtuoso](https://huggingface.co/nngeek195/nail-segmentation-v1) se ejecuta en un Web Worker mediante ONNX Runtime Web y WebAssembly. Se combinan cuatro predicciones de 128 × 128 con distintas orientaciones. El editor estima la dirección de cada dedo, calcula el perfil del gel y aplica la textura con sombreado, reflejos y sombra de contacto. La primera detección descarga los modelos y sus motores desde el mismo dominio, unos 36 MB antes de compresión. La PWA puede reutilizarlos sin red mientras conserve la caché. Si se detectan menos de dos uñas junto a las puntas de los dedos, Lumé pide repetir la foto. Si faltan entre una y tres, aproxima sus bases a partir de los puntos de la mano y muestra un aviso.

## Instalar Lumé

Abre [manicura.moisesvalero.es](https://manicura.moisesvalero.es/) y pulsa **Instalar**. Cuando el navegador habilita la instalación nativa, el botón abre el diálogo del sistema. En los demás casos muestra una [guía según el dispositivo](docs/instalacion.png). La decisión final corresponde a quien usa el dispositivo. Al abrir Lumé desde su icono en modo independiente, el botón se oculta.

- **iPhone y iPad** · En Safari, abre Compartir, elige *Añadir a pantalla de inicio* y activa *Abrir como app web* si aparece.
- **Android** · Si no aparece el aviso nativo, busca *Instalar aplicación* o *Añadir a pantalla de inicio* en el menú del navegador.
- **Mac** · Con Safari en macOS Sonoma o posterior, usa *Archivo → Añadir al Dock*.
- **Chrome y Edge de escritorio** · Usa el botón de Lumé o el icono de instalación de la barra de direcciones si está disponible.

El [manifiesto](static/manifest.webmanifest) define el nombre, los iconos y el modo de apertura. El [service worker](src/service-worker/index.ts) prepara la página, el modelo 3D, las fuentes y el código del editor durante la primera visita con conexión. Una vez completada la descarga, el visor funciona sin red mientras el dispositivo conserve la caché. Los datos locales pueden estar separados entre la app instalada y el navegador.

Para comprobar el modo sin conexión en local, usa `pnpm run build` y `pnpm run preview`. Abre la URL de localhost, espera a que el service worker esté activo, desconecta la red y recarga la página.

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
| Interfaz | Svelte 5 con runas y TypeScript en modo estricto. SvelteKit 3 prerenderiza la página con `adapter-static`. |
| Diseño | Tailwind CSS 4 y CSS de componentes. Iconos de Lucide y fuentes locales Manrope y Cormorant Garamond mediante Fontsource. |
| Escena | Three.js y WebGL 2. `GLTFLoader` importa la mano, `OrbitControls` controla la cámara y `Raycaster` detecta la uña elegida. |
| Materiales | Canvas 2D, coordenadas UV y materiales físicos con rugosidad, metalicidad y capa transparente para el brillo. |
| Estado | Historial de cambios en memoria, favoritas locales y exportación PNG desde el navegador. |
| Desarrollo | Node.js 22, pnpm 12, Vite 8, Svelte Check, Oxlint, Prettier, Knip, Husky y lint-staged. |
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

- **Mi mano** · [NailVirtuoso](static/licencias/nailvirtuoso.txt) convertido a ONNX y [ONNX Runtime Web](static/licencias/onnxruntime.txt), ambos bajo licencia MIT.
- **Postura de la mano** · [MediaPipe Tasks Vision](static/licencias/mediapipe.txt) y [Hand Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) de Google.
