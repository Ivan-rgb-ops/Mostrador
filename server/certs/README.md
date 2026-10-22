# Certificado público de Supabase

`supabase-ca.crt` es el certificado raíz público de Supabase; no contiene contraseñas ni una clave privada.

Descarga HTTPS del proveedor: https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt

Titular/emisor: Supabase Root 2021 CA, Supabase Inc. Vencimiento: 26 de abril de 2031. Huella SHA-1 de identificación: `A4518A0933AF6949482CCA3014C007C369DF9F6F`.

La aplicación exige la validación del certificado y del nombre del servidor. No usar `rejectUnauthorized: false`. Si Supabase cambia su cadena de confianza, descargar el certificado desde Database Settings → SSL Configuration y volver a verificar la conexión.

Guía: https://supabase.com/docs/guides/database/connecting-to-postgres
