# Guía de Mostrador

Creá un asistente con la información de tu negocio y sumalo a tu web. Esta guía describe las funciones disponibles en la versión de prueba de Mostrador. Actualizada el 23 de octubre de 2026.

## 1. Qué es Mostrador

Mostrador permite crear y administrar chatbots desde un panel. Cargás información, definís cómo responde el asistente, elegís su apariencia y copiás un código de instalación en tu sitio.

La IA puede equivocarse. Revisá las respuestas antes de publicar el bot y mantené un canal humano de contacto. No prometas que un chatbot puede confirmar pedidos, realizar pagos o modificar reservas: esas acciones no están implementadas en esta versión.

La demostración de la portada usa una panadería ficticia y respuestas de ejemplo. No consume el saldo de tu cuenta y no prueba la conexión real con la IA de tu bot.

## 2. Primeros pasos

1. Ingresá con tu cuenta de Google autorizada para la prueba.
2. En Mis chatbots, elegí Crear mi primer chatbot.
3. Seleccioná una plantilla y completá el nombre y las instrucciones.
4. Cargá información desde Conocimiento y guardá los cambios de configuración.
5. Probá preguntas reales, preguntas ambiguas y preguntas cuya respuesta no hayas cargado.
6. Personalizá el aspecto y autorizá la dirección de tu sitio en Instalar.
7. Copiá el código generado por el panel, publicá tu sitio y probá el chat desde allí.

No necesitás crear una API key de IA para usar Mostrador. La plataforma administra el proveedor desde el servidor. El identificador de tu bot en el código de instalación es público y no es una contraseña.

## 3. Tu cuenta y el acceso

Esta prueba funciona por invitación y utiliza Google. Si ves un mensaje de acceso restringido, escribí a bot.mostrador@gmail.com con el correo que querés usar; no envíes contraseñas ni claves.

Leé las condiciones, la política de privacidad y el acuerdo de datos que aparecen al ingresar. Los documentos legales están en revisión; no se presentan como una revisión legal terminada. La versión de prueba no habilita cobros automáticos.

Salir cierra tu sesión de Mostrador. No compartas tu cuenta para administrar negocios de otras personas. Cada cuenta debe administrar sus propios bots y documentos.

## 4. Crear tu primer chatbot

Las plantillas disponibles son Atención al cliente, Ventas, Preguntas frecuentes y En blanco. Son un punto de partida: revisá las instrucciones antes de crear el bot.

El nombre identifica al asistente. La descripción explica de qué trata el negocio. Las instrucciones indican el tono, los temas permitidos y qué hacer si falta información. Evitá pegar contraseñas, claves o información confidencial en cualquiera de esos campos.

Ejemplo de instrucciones: Sos el asistente de una panadería. Respondé de forma breve y amable usando la información cargada. No inventes precios ni confirmes pedidos. Si falta un dato, ofrecé el correo de contacto que figure en la información del negocio.

El modelo de IA es administrado por Mostrador. Esta versión no ofrece un selector de modelos por bot ni permite que cada usuario cargue una clave propia.

## 5. Cargar conocimiento

En Conocimiento podés agregar texto, archivos y una página web pública. Conviene separar horarios, productos, precios, envíos y políticas, con títulos claros y contenido actualizado.

Los archivos admitidos por el servidor son PDF, TXT, MD, CSV, JSON y HTML. El límite actual es 8 MB por archivo. Un PDF debe tener texto extraíble: esta versión no realiza reconocimiento de imágenes ni OCR de documentos escaneados.

La importación de una URL lee el contenido de esa página pública en ese momento. No inicia sesión en otros sitios, no recorre automáticamente todo el dominio y no mantiene una sincronización permanente. Si el contenido cambia, actualizá la fuente en Mostrador.

Las páginas importadas admiten hasta 2 MB de contenido descargado. La plataforma rechaza direcciones internas. Se permiten hasta 6 importaciones de páginas o archivos cada 10 minutos por cuenta, una simultánea por cuenta y dos en toda la plataforma. El conocimiento guardado tiene un tope de 40 fuentes por bot, 100 por cuenta y 2 millones de caracteres por cuenta.

No cargues datos personales que no tengas derecho a utilizar. El contenido relevante para responder puede enviarse al proveedor de IA. No uses esta prueba para documentos médicos, contraseñas o datos de pago.

## 6. Comportamiento y respuestas

En Comportamiento ajustás las instrucciones, el mensaje de bienvenida, el mensaje cuando falta información, el idioma y las preguntas sugeridas. Guardá los cambios antes de comprobar el resultado.

El modo estricto ayuda a limitar las respuestas a la información recuperada. No garantiza que todas las respuestas sean correctas. Para mejorar resultados, usá información concreta y eliminá fuentes contradictorias.

Las preguntas sugeridas son accesos rápidos del chat, no una herramienta de reserva o de pago. Si quitás del conocimiento un dato, revisá también las sugerencias que lo mencionen.

## 7. Probar el chatbot

La vista previa del editor usa el conocimiento de tu bot y, cuando genera una respuesta con IA, puede consumir tu saldo igual que el widget de tu sitio.

Probá al menos una pregunta respondida por cada fuente, una que no tenga respuesta y una que combine temas. Comprobá que el bot no invente precios, descuentos, disponibilidad ni acciones que tu negocio no ofrece.

Si una respuesta falla o se interrumpe, Mostrador devuelve la unidad reservada al saldo de la cuenta. El intento al proveedor puede seguir contando para los topes globales de la plataforma.

## 8. Apariencia

En Apariencia elegís el color, el ícono, el título, el tema claro u oscuro y la posición del widget. Revisá el contraste del texto y usá un título que identifique a tu negocio.

Guardá y recargá la página donde instalaste el widget para verificar los cambios. Probalo también en un celular: el espacio disponible y el tamaño del texto pueden ser distintos.

## 9. Autorizar tu sitio

En Instalar agregá la dirección del sitio donde aparecerá el bot. No necesitás comprar un dominio .com: podés usar sitios alojados en Vercel, Cloudflare Pages, GitHub Pages, Netlify u otro servicio compatible.

Usá la dirección real del sitio, por ejemplo https://mi-negocio.vercel.app. Agregá por separado las variantes que utilices, como el dominio con www y el dominio sin www. Una URL de vista previa distinta también necesita autorización.

Sin sitios permitidos, el widget público queda bloqueado. Autorizar un dominio reduce el uso accidental desde otros sitios, pero no convierte el identificador público del bot en una clave secreta ni sustituye las cuotas contra abuso.

## 10. Instalar en HTML

Copiá el código real que genera la pestaña Instalar y pegalo antes de la etiqueta de cierre body de tu página. Publicá los cambios; abrir un archivo local no equivale a usar el dominio autorizado.

```html
<!-- Ejemplo: reemplazá el identificador por el de tu bot -->
<script src="https://mostrador-axj3.onrender.com/widget.js" data-bot="ID_DE_TU_BOT" defer></script>
```

El código carga el widget desde Mostrador. No agregues GROQ_API_KEY, DATABASE_URL ni secretos en HTML, JavaScript público, repositorios o capturas.

## 11. React, Next.js y otros servicios

En una aplicación React, podés colocar el script generado una sola vez en el HTML principal, antes de cerrar body. Evitá insertarlo en cada render de un componente para no crear widgets duplicados.

En Next.js, cargá el script en el navegador una sola vez usando la herramienta de scripts del framework y conservá data-bot. Consultá la documentación correspondiente a tu versión de Next.js; no ejecutes el widget durante el render del servidor.

En un constructor de sitios, buscá la opción de código personalizado o scripts del pie. El plan del constructor debe permitir scripts externos. GitHub Pages sirve para alojar tu web e incluir el widget; el backend de Mostrador sigue alojado por la plataforma.

## 12. Saldo, cuotas y pausas

La prueba entrega 100 respuestas por cuenta una sola vez, compartidas entre todos sus bots. Podés consultar el saldo en Consumo. La configuración inicial permite hasta 10 bots por cuenta y no incluye compras ni renovación automática.

Antes de generar una respuesta, el servidor reserva una unidad. Si la generación termina correctamente, confirma el uso. Si falla, devuelve la unidad. Al agotarse el saldo, se bloquean nuevas respuestas de IA; los bots, sus fuentes y sus conversaciones no se eliminan por quedarse sin saldo.

También hay límites globales de Mostrador: 300 intentos al proveedor por día UTC, 3 consultas simultáneas en la plataforma y 2 por cuenta. Un tope acumulado de 1.000 intentos pausa nuevas llamadas hasta una revisión del administrador; no se renueva cada día ni cada mes. Las herramientas MCP pueden necesitar más de una llamada de IA por respuesta.

Estos topes son controles de uso de la aplicación, no un cálculo de la factura de Groq ni una promesa de capacidad disponible. El proveedor aplica además sus propios límites. El administrador puede pausar la IA sin borrar bots. No hay pagos automáticos dentro de Mostrador.

## 13. Movimientos y conversaciones

Movimientos permite revisar la entrega inicial, las reservas, los consumos y las devoluciones. Una devolución de saldo de prueba no representa un reembolso monetario.

En Conversaciones del bot podés revisar los intercambios guardados del widget y detectar información que falta. Usá esa información para mejorar las fuentes; evitá copiar datos personales innecesarios a nuevos documentos.

La beta conserva hasta 100 conversaciones por bot, 200 por cuenta y 1.000 en toda la plataforma. Cada cuenta tiene un tope de 2.000 mensajes guardados. Al alcanzar un límite, el chat muestra un aviso; no borra automáticamente conversaciones anteriores. Podés revisar y eliminar tus conversaciones desde el panel. Las solicitudes fallidas no crean conversaciones vacías.

## 14. Conexiones MCP

MCP permite que un bot consulte herramientas de un servidor externo compatible. Es una función opcional: podés usar Mostrador sin configurar ninguna conexión MCP.

Desde Conexiones MCP agregá un nombre, la URL HTTPS pública de un servidor con transporte Streamable HTTP y, si corresponde, un token de autenticación. No es la dirección de cualquier página web: debe ser un endpoint MCP compatible.

El token se guarda cifrado en el servidor. Revisá y seleccioná las herramientas disponibles; después vinculalas desde Herramientas MCP de tu bot. Esta versión utiliza Groq para las consultas con herramientas, admite herramientas de lectura y no implementa OAuth de MCP ni acciones de escritura como cobrar o confirmar pedidos.

Elegí servidores confiables: las consultas y sus argumentos pueden enviarse al servicio externo. Una conexión rota o una herramienta que demora puede hacer fallar la respuesta. Desvinculala y probá el bot sin herramientas para aislar el problema.

## 15. Problemas frecuentes

No puedo ingresar: comprobá que la cuenta de Google sea la autorizada para esta prueba y escribí a soporte si necesitás acceso.

El widget no aparece: comprobá el identificador, que el script esté publicado una sola vez y que la dirección exacta del sitio esté autorizada. Revisá si un bloqueador o la política de seguridad de tu sitio impide cargar scripts externos.

El bot responde que no tiene información: revisá el texto extraído de las fuentes y agregá el dato faltante. Un PDF escaneado o una web que requiere JavaScript puede aportar poco contenido útil.

La IA no responde: comprobá tu saldo y esperá si hay consultas simultáneas. Puede haberse alcanzado un límite global, un límite de Groq o una pausa del administrador. No intentes solucionarlo creando más cuentas.

La primera carga tarda: la beta usa Render Free, que duerme durante períodos sin uso. Esperá aproximadamente un minuto y volvé a intentar. No se promete disponibilidad continua ni respuesta inmediata.

## 16. Privacidad y contacto

Mostrador procesa información de cuentas y conversaciones. Consultá Privacidad, Uso de IA, Términos y condiciones y el acuerdo de datos en el pie de la web. Esta guía no sustituye esos documentos ni una revisión profesional de las obligaciones de tu negocio.

Para ayuda, acceso, cierre de cuenta o solicitudes sobre tus datos, utilizá Contacto o Solicitudes sobre tus datos. También podés escribir a bot.mostrador@gmail.com. Incluí qué ocurrió y el identificador del bot cuando corresponda; nunca envíes claves o contraseñas.

Enviar una solicitud no borra automáticamente los datos. Se registra para su atención y puede requerir verificar tu identidad. La beta todavía no ofrece un plazo garantizado de soporte.

## 17. Lista antes de publicar

1. Las fuentes contienen información vigente y no incluyen secretos.
2. Probaste respuestas correctas, datos ausentes y preguntas ambiguas.
3. Guardaste el comportamiento y la apariencia.
4. Autorizaste el sitio y comprobaste el widget desde su dirección pública.
5. Revisaste el saldo y explicaste a tu negocio que la beta puede pausarse.
6. Ofrecés una forma de contacto humano y revisaste la información de privacidad necesaria para tus visitantes.

## 18. Alcance de esta guía

Esta guía corresponde a Mostrador. No incluye los planes, los cupones, los modelos por agente, el router de subagentes ni las funciones de otros productos. Si una opción no aparece en tu panel, no se considera disponible.

El alojamiento, las credenciales de IA, la base de datos y las copias de seguridad de la plataforma son responsabilidad del administrador. Usar el servicio no requiere descargar el código ni instalar un servidor propio.
