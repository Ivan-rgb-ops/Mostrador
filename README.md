# Mostrador

Esta guía prepara la aplicación completa para Render Free, conservando Supabase y Groq. La marca pública es **Mostrador**. El número del paquete se usa sólo como referencia técnica interna.

## Archivos de despliegue

- `render.yaml`: un Web Service Node en el plan `free`, región Virginia, sin base adicional, discos ni servicios pagos. Auto-deploy desactivado para controlar los cambios de esta beta de una sola instancia.
- `.node-version`: versión de Node verificada localmente.
- `scripts/render-build.mjs`: instalación reproducible de paquetes del servidor y cliente; compilación de React. No abre la base de datos.
- `scripts/render-start.mjs`: toma la URL HTTPS asignada por Render, valida la configuración requerida y arranca la aplicación con el puerto de Render.

## Crear el servicio

Subir el código a un repositorio privado de GitHub, sin `.env`, `server/data`, respaldos ni `node_modules`. Conectar Render sólo a ese repositorio.

Crear un **Web Service**, no un Static Site. Elegir:

| Campo | Valor |
| --- | --- |
| Nombre | mostrador |
| Runtime | Node |
| Plan | Free, USD 0 |
| Región | Virginia |
| Build command | `node scripts/render-build.mjs` |
| Start command | `node scripts/render-start.mjs` |
| Health check | `/api/health` |
| Auto-deploy | Off |

Los valores públicos y los nombres de variables requeridas también están declarados en `render.yaml`. No crear otra base PostgreSQL en Render: ya se usa Supabase. No agregar tarjeta, discos o add-ons para esta prueba.

## Entorno privado

Copiar al entorno de Render, no al repositorio:

- JWT_SECRET: **el mismo secreto actual**, para conservar los tokens cifrados existentes.
- DATABASE_URL: URI completa del Session pooler Supabase en puerto 5432.
- SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY.
- GROQ_API_KEY.
- BETA_ALLOWED_EMAILS: correos autorizados para entrar a esta prueba.
- SUPPORT_ADMIN_USER_IDS: IDs internos de quienes atenderán soporte. No se deducen permisos por correo.

Aplicar los valores de `render.yaml`, entre ellos NODE_ENV=production, TRUST_PROXY=1, DATABASE_SSL=true y DATABASE_CA_FILE=server/certs/supabase-ca.crt. PUBLIC_URL puede omitirse: el arranque usa RENDER_EXTERNAL_URL. Para usar después un dominio propio, establecer PUBLIC_URL a su URL HTTPS exacta y actualizar los callbacks.

Esta primera configuración ofrece Google y desactiva contraseña con AUTH_EMAIL_ENABLED=false, porque todavía no se verificó SMTP de confirmación/recuperación. No se cambia la autenticación local de desarrollo salvo que se configure esa variable.

La beta tiene un máximo inicial de diez cuentas por invitación y cien respuestas de prueba por cuenta. Las cuotas diarias y simultáneas del proveedor se conservan en el servidor.

## Pasar del servidor local al alojado

La base admite **un solo servidor activo**. Antes de iniciar Render, guardar un respaldo cifrado y detener la aplicación local que usa el mismo PostgreSQL. No ejecutar simultáneamente la PC y Render contra esa base. Para desarrollo posterior, usar otra base separada.

La migración inicial a Supabase ya se ejecutó en esta instancia. No importar de nuevo el JSON, ejecutar restauraciones ni mover datos como parte del build.

Una vez conocida la URL real de Render, configurar en Supabase Authentication → URL Configuration:

- Site URL: la URL HTTPS exacta de Render.
- Redirect URLs: esa URL seguida de `/api/auth/callback`.

El callback de Google Cloud al proveedor Supabase sigue siendo `https://TU-PROYECTO.supabase.co/auth/v1/callback`. No introducir claves de Google en GitHub o en el frontend.

Comprobar `/api/health` (ok=true, storage=postgres, proveedor configurado), completar un ingreso real con Google y probar un bot. La URL de servicio sólo se confirma después de que Render informe un despliegue exitoso. La pantalla pública conserva el nombre Mostrador.

## Actualizaciones y límites

Render usa por defecto despliegues solapados. Esta beta mantiene un bloqueo de un escritor y **no permite dos servidores simultáneos**. Dejar auto-deploy en Off. Para actualizar, coordinar la detención de la instancia anterior y el inicio de la nueva, sin cambiar la base ni forzar la liberación de conexiones ajenas. Antes de hacer cambios frecuentes, preparar y ensayar ese procedimiento en un servicio y una base de prueba. No se promete actualización sin interrupción.

Render Free se duerme después de quince minutos sin tráfico y tarda aproximadamente un minuto en despertar. El disco es temporal: las copias de seguridad deben hacerse desde la herramienta local contra Supabase y conservarse fuera de Render. No hay un respaldo automático externo configurado todavía. La base y las sesiones se mantienen en Supabase al dormir o reiniciar.

El plan gratuito tiene límites de horas, transferencia y compilación. Sin un medio de pago, Render suspende el servicio o los builds al exceder ciertos límites; no garantiza operación continua para clientes. Esta es una prueba pequeña por invitación.

Los textos legales siguen en borrador hasta completar domicilio, revisión y atención de solicitudes. Esta configuración no declara esa revisión como terminada ni habilita pagos.

Fuentes: https://render.com/docs/free · https://render.com/docs/deploys · https://render.com/docs/blueprint-spec
