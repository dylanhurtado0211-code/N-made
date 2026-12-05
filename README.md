# Nómade `v2.0.0` — Plataforma Multiusuario (Web, iOS PWA y Android)

Aplicación comercial de finanzas personales con aislamiento por usuario (`user_id` + PostgreSQL RLS), sincronización registro por registro en 12 tablas, inicio de sesión con Correo/Contraseña y Google (Gmail OAuth), cumplimiento de protección de datos y base de suscripciones lista para monetizar.

## Activación rápida (Paso B)
1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. Ejecuta `supabase_schema_v2.sql` en **SQL Editor → Run**.
3. Activa el proveedor **Google** en **Authentication → Providers → Google** y añade como Redirect URLs:
   - `https://dylanhurtado0211-code.github.io/N-made/`
   - `com.misgastos.finanzas://auth-callback`
4. Coloca tu `url` y clave pública `anonKey` en `supabase-config.js`.
