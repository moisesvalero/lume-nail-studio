export function instructions(ua: string, touchPoints: number) {
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const embedded = /Instagram|FBAN|FBAV|TikTok|; wv\)/i.test(ua);
  if (apple) {
    const safari = /Version\/.*Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    return {
      device: /iPhone|iPod/.test(ua) ? 'iPhone' : 'iPad',
      steps: [
        ...(!safari || embedded
          ? [
              'Abre esta página en Safari. Si estás dentro de otra app, usa su menú para abrir el enlace en Safari.',
            ]
          : []),
        'Pulsa Compartir en Safari. Si no lo ves, abre el menú de los tres puntos.',
        'Elige «Añadir a pantalla de inicio». Si falta, pulsa «Editar acciones» para añadir esa opción.',
        'Activa «Abrir como app web» si aparece y toca «Añadir».',
      ],
    };
  }
  if (/Android/.test(ua))
    return {
      device: 'Android',
      steps: [
        ...(embedded ? ['Sal del navegador integrado y abre el enlace en Chrome.'] : []),
        /SamsungBrowser/.test(ua)
          ? 'Abre el menú de Samsung Internet y busca «Añadir página a».'
          : 'Abre el menú del navegador (⋮).',
        'Elige «Instalar aplicación» o «Añadir a pantalla de inicio».',
        'Confirma con «Instalar» o «Añadir». Si solo ofrece un acceso directo, prueba en Chrome.',
      ],
    };
  if (/Macintosh/.test(ua) && /Version\/.*Safari/.test(ua))
    return {
      device: 'Mac con Safari',
      steps: [
        'En Safari, abre el menú Archivo o pulsa Compartir.',
        'Selecciona «Añadir al Dock» y confirma con «Añadir».',
        'Si no aparece, usa macOS Sonoma o posterior, o abre la web en Chrome.',
      ],
    };
  const edge = /Edg\//.test(ua);
  return {
    device: edge ? 'Microsoft Edge' : /Chrome\//.test(ua) ? 'tu ordenador' : 'este navegador',
    steps: [
      ...(!/Chrome\//.test(ua)
        ? ['Si el navegador no ofrece instalación, abre esta web en Chrome o Edge.']
        : []),
      'Busca el icono de instalación en la barra de direcciones.',
      edge
        ? 'También puedes abrir el menú (…) y buscar «Aplicaciones» → «Instalar este sitio como una aplicación».'
        : 'En Chrome, abre el menú (⋮) y busca «Enviar, guardar y compartir» → «Instalar página como aplicación».',
      'Pulsa «Instalar». Si ya está instalada, busca Lumé entre tus aplicaciones.',
    ],
  };
}

type Prompt = Event & {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
declare global {
  interface Window {
    lumePrompt?: Prompt;
  }
}
