# Control de consumo de Mostrador

Revisión: 23/10/2026. En la organización Personal de Groq se verificó visualmente Free, USD 0, Current Plan. No se cambió el plan ni se agregó un medio de pago. Mantener la clave de Mostrador en esa organización. Esta comprobación es puntual; la aplicación no tiene una API que detecte cambios futuros del plan de facturación.

En Free, Groq rechaza solicitudes al exceder límites. No se debe activar Developer ni introducir una clave de una organización paga si el presupuesto autorizado es cero. Los límites monetarios para planes pagos tienen seguimiento con demora; no garantizan un corte exacto en USD 0.

Controles del servidor:

- AI_ENABLED=false: bloquea llamadas nuevas al proveedor. Guardar y reiniciar el servicio mediante el procedimiento de mantenimiento. No detiene una llamada que ya fue enviada.
- AI_MAX_REQUESTS_TOTAL=1000: tope acumulado de intentos desde el historial existente. Incluye fallos y llamadas adicionales por herramientas. No se renueva solo. 0 bloquea todos los intentos nuevos. El saldo de los usuarios se devuelve si la respuesta no se genera.
- AI_MAX_REQUESTS_PER_DAY=300: límite diario UTC adicional.
- AI_MAX_CONCURRENT=3 y AI_MAX_CONCURRENT_PER_ACCOUNT=2: control de concurrencia.
- TRIAL_RESPONSES=100: saldo por cuenta, separado del contador global.

La reserva global se persiste antes de enviar la petición. Los límites globales requieren una sola instancia y conservar aiUsage en PostgreSQL. No borrar ese historial para recuperar capacidad. Al alcanzar el tope acumulado, el corte sigue vigente tras reinicios y cambios de día; sólo una revisión del administrador puede justificar aumentarlo.

Los contadores miden solicitudes, no tokens ni dólares. No bloquean uso de la clave desde otros programas. No controlan servicios externos MCP, pagos de otros proveedores ni un cambio de plan realizado por el dueño de la cuenta. La protección frente a cargos de Groq depende de conservar Free.

Los bots y las fuentes no se eliminan por la pausa. No hay actualización automática a un plan pago ni un proveedor de IA alternativo como fallback. La gestión de bots y la guía siguen disponibles durante un corte de IA.

Fuentes oficiales:

- https://console.groq.com/docs/rate-limits
- https://console.groq.com/docs/spend-limits
- https://community.groq.com/t/free-tier/419
