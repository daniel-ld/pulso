# Cuenta y seguridad

**Ajustes de Pulso** reúne la meta diaria, apariencia, avisos, respaldos e integraciones. **Mi perfil** se abre al pulsar el avatar o nombre en la barra lateral. Ahí están la contraseña, la recuperación, la autenticación de dos factores y el cierre de sesión.

Para cambiar la contraseña desde el perfil, introduce la contraseña actual y confirma la nueva. Si tienes dos factores, indica también un código vigente. El cambio cierra las demás sesiones web.

Para preparar la recuperación, genera un código desde **Mi perfil → Seguridad** y guárdalo fuera de Pulso. Solo se muestra al generarlo. Generar otro invalida el anterior. En el inicio de sesión, **¿Olvidaste tu contraseña?** permite usarlo junto con el correo de la cuenta. El código se consume, se cierran todas las sesiones web y se desactivan los dos factores. Tras entrar con la contraseña nueva, genera otro código y configura de nuevo la autenticación. Esta instalación no envía correos de restablecimiento. El código de instalación no sirve para recuperar una cuenta existente.

Para activar dos factores, primero guarda el código de recuperación. Añade la clave que muestra el perfil a una app autenticadora como cuenta basada en tiempo y confirma con un código de seis dígitos. Los inicios de sesión de Pulso y de conexión MCP piden ese segundo factor. La activación o desactivación cierran las demás sesiones web. Las conexiones MCP que ya autorizaste se administran en **Ajustes de Pulso → Integraciones**.

La migración 4 agrega las columnas de seguridad. No requiere variables nuevas de Coolify. Protege PostgreSQL y sus respaldos: contienen las claves TOTP necesarias para validar los códigos.
