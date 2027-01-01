export const LABS_VERSION = '0.5.0 Alpha';
export const LABS_CHANGES = {
  added: [
    'Los firmantes de paquetes pueden marcarse como confiables o revocados localmente solo después de comprobar su huella SHA-256 por un canal independiente.',
    'Los paquetes firmados se pueden verificar e importar en otro proyecto web sin sobrescribir archivos existentes; la importación exige una firma válida y un firmante localmente confiable.',
    'Las comprobaciones de texto del proyecto se exportan e importan como suites JSON validadas; no ejecutan JavaScript arbitrario.',
    'Los perfiles locales reúnen proveedor, destino, entorno, canal y versión SemVer sin guardar tokens; la metadata de release queda cubierta por la firma del paquete.',
    'El historial local registra consultas explícitas del estado de publicaciones con estado resumido, detalle breve y enlace HTTPS; las credenciales se vuelven a solicitar y no se guardan.',
    'Cada proyecto tiene inventario de archivos, comprobación de escena, exportación de artefactos ZIP, duplicado local y acceso a Engine.'
  ],
  fixed: [
    'La publicación con metadatos de release bloquea la acción si el proveedor del perfil no coincide con el destino seleccionado.'
  ],
  issues: [
    'La auditoría es estática; la medición responsive es una comprobación visual de desbordamiento y no sustituye pruebas completas de dispositivo ni de accesibilidad.',
    'El historial y sus snapshots solo viven en el almacenamiento local de este navegador; no se sincronizan ni guardan tokens.',
    'La firma asocia el manifiesto con una clave, no demuestra por sí sola la identidad de su propietario ni que el contenido sea seguro; verifica la huella por un canal confiable.',
    'Las licencias firmadas son artefactos verificables y no se aplican como DRM o control de acceso infalible.',
    'Los firmantes confiables y revocados se almacenan solo en este dispositivo y no identifican por sí mismos a una persona u organización.',
    'Los perfiles no aíslan entornos del proveedor: producción, preproducción y previews necesitan destinos separados.',
    'Los paquetes solo se pueden importar como archivos de texto UTF-8 sin NUL en proyectos web; se rechazan rutas existentes y archivos binarios.',
    'El estado de publicación se consulta bajo demanda; no hay monitorización en segundo plano ni almacenamiento de credenciales.'
  ],
  progress: []
};
