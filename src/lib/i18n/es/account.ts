/** Spanish: Messages, settings, first-time onboarding, portal setup from an invite, phone setup, two-step sign-in, device notifications. English sentence → Spanish (see src/lib/i18n/index.ts). */
const es: Record<string, string> = {
  // Messages (src/app/creator/messages)
  Messages: "Mensajes",
  Today: "Hoy",
  Yesterday: "Ayer",
  You: "Tú",
  "Your team": "Tu equipo",
  Open: "Abierta",
  "A request": "Una solicitud",
  "A file": "Un archivo",
  "Didn't send": "No se envió",
  "Sending…": "Enviando…",
  Send: "Enviar",
  "Your message didn't send. It's back in the box: check your connection and send it again.":
    "Tu mensaje no se envió. Volvió al cuadro de texto: revisa tu conexión y envíalo de nuevo.",
  "Your conversation with your team. {name} last wrote {day}.":
    "Tu conversación con tu equipo. {name} escribió por última vez el {day}.",
  "Your conversation with your team. Ask anything, any time.":
    "Tu conversación con tu equipo. Pregunta lo que quieras, cuando quieras.",
  "No messages yet. Write to your team below; they usually reply the same day.":
    "Aún no hay mensajes. Escríbele a tu equipo aquí abajo; suelen responder el mismo día.",
  "No messages about this request yet. Ask anything below.":
    "Aún no hay mensajes sobre esta solicitud. Pregunta lo que quieras aquí abajo.",
  "Loading messages": "Cargando mensajes",
  "Your messages didn't load. Check your connection, then try again.":
    "Tus mensajes no cargaron. Revisa tu conexión e inténtalo de nuevo.",
  "Your team, and notes on each request. Enter sends; Shift+Enter adds a new line.":
    "Tu equipo y notas sobre cada solicitud. Enter envía; Shift+Enter agrega una línea nueva.",
  Conversations: "Conversaciones",
  "No messages yet": "Aún no hay mensajes",
  "About a request": "Sobre una solicitud",
  "Loading requests": "Cargando solicitudes",
  "No open requests. When your team sends one, you can write about it here.":
    "No hay solicitudes abiertas. Cuando tu equipo te envíe una, podrás escribir sobre ella aquí.",
  "{status} · no messages yet": "{status} · aún sin mensajes",
  "Choose a request on the left.": "Elige una solicitud a la izquierda.",
  "Open the request": "Abrir la solicitud",
  "Message your team": "Escríbele a tu equipo",
  "Message your team about this request": "Escríbele a tu equipo sobre esta solicitud",
  "Message about this request": "Escribe sobre esta solicitud",
  "Notes on each request, between you and your team.": "Notas sobre cada solicitud, entre tú y tu equipo.",
  "All requests": "Todas las solicitudes",
  Requests: "Solicitudes",

  // Settings (src/app/creator/settings)
  "Loading your settings": "Cargando tus ajustes",
  "Your profile, time zone, language, notifications and sign-in.": "Tu perfil, zona horaria, idioma, notificaciones e inicio de sesión.",
  "CCM Portal uses one dark theme.": "CCM Portal usa un solo tema oscuro.",
  Profile: "Perfil",
  "Change your photo": "Cambiar tu foto",
  "Your photo": "Tu foto",
  "Only your team sees it. Use the camera button to change it.":
    "Solo tu equipo la ve. Usa el botón de la cámara para cambiarla.",
  Name: "Nombre",
  "Your name": "Tu nombre",
  Email: "Correo",
  "To change your email, message your team.": "Para cambiar tu correo, escríbele a tu equipo.",
  Phone: "Teléfono",
  "Include your country code, so texts reach you wherever you are.":
    "Incluye el código de tu país para que los mensajes de texto te lleguen donde estés.",
  "Save profile": "Guardar perfil",
  "Profile saved": "Perfil guardado",
  "Your profile didn't save. Try again.": "Tu perfil no se guardó. Inténtalo de nuevo.",
  "Invalid image": "Imagen no válida",
  "That photo couldn't be read. Try a JPG or PNG.": "No se pudo leer esa foto. Prueba con un JPG o PNG.",
  "That image is too large — please choose a smaller one": "Esa imagen es demasiado grande. Elige una más pequeña.",
  "Time zone": "Zona horaria",
  "Due dates and times show in this time zone.": "Las fechas y horas límite se muestran en esta zona horaria.",
  "Choose a time zone": "Elige una zona horaria",
  "Save time zone": "Guardar zona horaria",
  Appearance: "Apariencia",
  Notifications: "Notificaciones",
  "Two-step sign-in": "Verificación en dos pasos",
  "Current password": "Contraseña actual",
  "Type it again": "Escríbela de nuevo",
  "At least 8 characters.": "Al menos 8 caracteres.",
  "Change password": "Cambiar contraseña",
  "Password changed": "Contraseña cambiada",
  "The two new passwords don't match. Type them again.": "Las dos contraseñas nuevas no coinciden. Escríbelas de nuevo.",
  "Use at least 8 characters for your new password.": "Usa al menos 8 caracteres para tu nueva contraseña.",
  "Your password didn't change. Check your current password and try again.":
    "Tu contraseña no cambió. Revisa tu contraseña actual e inténtalo de nuevo.",
  "Sign out": "Cerrar sesión",
  "Signs you out on this device. You'll need your password to sign in again.":
    "Cierra tu sesión en este dispositivo. Necesitarás tu contraseña para volver a iniciar sesión.",

  // What /api/portal/profile and /api/portal/profile/password answer with
  "Add the country code, e.g. +44 7700 900123 or +54 9 11 2345 6789":
    "Agrega el código de país, p. ej. +44 7700 900123 o +54 9 11 2345 6789",
  "Choose a time zone from the list": "Elige una zona horaria de la lista",
  "Failed to update profile": "No se pudo actualizar tu perfil",
  "Current password is incorrect": "La contraseña actual no es correcta",
  "Unable to verify current password": "No se pudo verificar tu contraseña actual",
  "Current password is required": "Escribe tu contraseña actual",
  "Password must be at least 8 characters": "La contraseña debe tener al menos 8 caracteres",
  "Too many password change attempts. Please try again later.":
    "Demasiados intentos de cambiar la contraseña. Inténtalo de nuevo más tarde.",
  "Failed to change password": "No se pudo cambiar la contraseña",
  // ("Unauthorized" and "Invalid or expired session" are in request.ts)

  // Photo checks (src/lib/avatar.ts) and the photo picker (src/components/ui/avatar-upload.tsx)
  "Please upload a JPEG, PNG, GIF, or WebP image": "Sube una imagen JPEG, PNG, GIF o WebP",
  "Image must be less than 10MB": "La imagen debe pesar menos de 10 MB",
  "Crop your photo": "Recorta tu foto",
  "Cancel cropping": "Cancelar el recorte",
  "Drag to reposition. Scroll to zoom.": "Arrastra para moverla. Desplázate para acercar o alejar.",
  Cancel: "Cancelar",
  Apply: "Aplicar",
  "Invalid file": "Archivo no válido",
  "Failed to remove avatar": "No se pudo quitar la foto",
  "{name} profile photo": "Foto de perfil de {name}",
  "Upload photo": "Subir foto",
  Remove: "Quitar",
  "Drag and drop or click to upload. JPG, PNG, GIF or WebP. Max 10MB.":
    "Arrastra y suelta o haz clic para subir. JPG, PNG, GIF o WebP. Máx. 10 MB.",

  // First-time onboarding (src/app/portal/onboarding)
  "Welcome to {name}": "Te damos la bienvenida a {name}",
  "Hi {name}! We're excited to have you on board. Let's take a few minutes to set up your creator portal.":
    "¡Hola, {name}! Nos alegra mucho tenerte aquí. Tomemos unos minutos para configurar tu portal.",
  "Hi Creator! We're excited to have you on board. Let's take a few minutes to set up your creator portal.":
    "¡Hola! Nos alegra mucho tenerte aquí. Tomemos unos minutos para configurar tu portal.",
  "Set up your profile": "Configura tu perfil",
  "Choose your timezone": "Elige tu zona horaria",
  "Quick portal tutorial": "Un recorrido rápido por el portal",
  "Photo uploaded": "Foto subida",
  "Display Name": "Nombre visible",
  "This is how you'll appear to the agency team.": "Así te verá el equipo de la agencia.",
  "Short Bio": "Biografía corta",
  "(optional)": "(opcional)",
  "Tell the team a little about yourself...": "Cuéntale al equipo un poco sobre ti...",
  "Brief description about you": "Una breve descripción sobre ti",
  "Phone Number": "Número de teléfono",
  "Include your country code. Needed if you want texts from your team.":
    "Incluye el código de tu país. Lo necesitas si quieres recibir mensajes de texto de tu equipo.",
  "We detected your timezone": "Detectamos tu zona horaria",
  "Based on your browser settings: {zone}": "Según la configuración de tu navegador: {zone}",
  "Your time zone": "Tu zona horaria",
  "Choose your time zone": "Elige tu zona horaria",
  "Due dates and notifications will be shown in your local time.":
    "Las fechas límite y las notificaciones se mostrarán en tu hora local.",
  "Current time": "Hora actual",
  "Ready to explore?": "¿Todo listo para explorar?",
  "Take a quick interactive tour to learn how to navigate your creator portal and make the most of its features.":
    "Haz un recorrido interactivo rápido para aprender a moverte por tu portal y aprovechar al máximo sus funciones.",
  "Upload content": "Subir contenido",
  "View requests": "Ver solicitudes",
  Communicate: "Comunicarte",
  "Manage settings": "Administrar tus ajustes",
  "Start the tour": "Empezar el recorrido",
  "Skip for now": "Omitir por ahora",
  "Welcome aboard! Your portal is ready.": "¡Te damos la bienvenida! Tu portal está listo.",
  "Your profile didn't save. Check your connection and try again.":
    "Tu perfil no se guardó. Revisa tu conexión e inténtalo de nuevo.",
  "You can always update your settings later.": "Puedes cambiar tus ajustes cuando quieras.",
  "Something went wrong. Please try again.": "Algo salió mal. Inténtalo de nuevo.",
  "Great job! You're all set to start.": "¡Muy bien! Ya tienes todo listo para empezar.",
  "You can restart the tutorial anytime from settings.": "Puedes volver a ver el recorrido cuando quieras desde Ajustes.",
  "Your Dashboard": "Tu inicio",
  "This is your home base. Here you'll see an overview of your pending requests, recent activity, and quick stats.":
    "Esta es tu base. Aquí verás un resumen de tus solicitudes pendientes, la actividad reciente y algunas estadísticas rápidas.",
  "Content Requests": "Solicitudes de contenido",
  "View all your content requests here. You can filter by status, due date, and more.":
    "Mira aquí todas tus solicitudes de contenido. Puedes filtrarlas por estado, fecha límite y más.",
  "Upload Content": "Subir contenido",
  "Click here to upload files for a request. You can drag and drop multiple files at once.":
    "Haz clic aquí para subir archivos a una solicitud. Puedes arrastrar y soltar varios archivos a la vez.",
  "Communicate with your agency team here. Ask questions, get feedback, and collaborate on content.":
    "Comunícate aquí con el equipo de tu agencia. Haz preguntas, recibe comentarios y colabora en el contenido.",
  "Update your profile, notification preferences, and other account settings anytime.":
    "Actualiza tu perfil, tus preferencias de notificaciones y otros ajustes de tu cuenta cuando quieras.",
  Welcome: "Bienvenida",
  "Let's get you started": "Vamos a empezar",
  "Tell us about yourself": "Cuéntanos sobre ti",
  "Add the name CCM should call you.": "Agrega el nombre con el que CCM debe llamarte.",
  Timezone: "Zona horaria",
  "Set your local time": "Configura tu hora local",
  "Choose your time zone to continue.": "Elige tu zona horaria para continuar.",
  "Quick tour": "Recorrido rápido",
  "Learn the basics": "Aprende lo básico",
  Complete: "Terminar",
  "You're all set!": "¡Todo listo!",
  "Your profile is ready. You can now view your content requests and start uploading.":
    "Tu perfil está listo. Ya puedes ver tus solicitudes de contenido y empezar a subir.",
  "A few quick steps, then you'll see your requests.": "Unos pasos rápidos y luego verás tus solicitudes.",
  "Saving your profile...": "Guardando tu perfil...",

  // The onboarding wizard and tour (src/components/onboarding)
  "Step {n} of {total}": "Paso {n} de {total}",
  "{n}% complete": "{n}% completado",
  "Setup progress": "Progreso de la configuración",
  Skip: "Omitir",
  Next: "Siguiente",
  Done: "Listo",
  "Skip tutorial": "Omitir el recorrido",
  "Don't show this again": "No volver a mostrar",

  // Portal setup from an invite (src/app/portal/setup/[token])
  "Set up your portal": "Configura tu portal",
  "At least 8 characters": "Al menos 8 caracteres",
  "One uppercase letter": "Una letra mayúscula",
  "One lowercase letter": "Una letra minúscula",
  "One number": "Un número",
  "The two passwords don't match. Type them again.": "Las dos contraseñas no coinciden. Escríbelas de nuevo.",
  "Your password needs everything in the list under it.": "Tu contraseña necesita todo lo de la lista de abajo.",
  "Setup failed": "No se pudo completar la configuración",
  "You're all set": "Todo listo",
  "You're all set. Please sign in.": "Todo listo. Inicia sesión.",
  "Couldn't finish setting up your account. Please try again.":
    "No se pudo terminar de configurar tu cuenta. Inténtalo de nuevo.",
  "Checking your invite…": "Verificando tu invitación…",
  "This invite link has expired": "Este enlace de invitación expiró",
  "We couldn't check this invite": "No pudimos verificar esta invitación",
  "This invite link no longer works": "Este enlace de invitación ya no funciona",
  "Ask your team for a new link.": "Pídele un enlace nuevo a tu equipo.",
  "Already set up your account?": "¿Ya configuraste tu cuenta?",
  "Set up your {brand} account": "Configura tu cuenta de {brand}",
  "Hi {name}. Create a password to start sharing content with {agency}.":
    "Hola, {name}. Crea una contraseña para empezar a compartir contenido con {agency}.",
  "Create password": "Crea una contraseña",
  "Create a secure password": "Crea una contraseña segura",
  "Confirm your password": "Confirma tu contraseña",
  "Passwords match": "Las contraseñas coinciden",
  "Setting up…": "Configurando…",
  "Create account and sign in": "Crear cuenta e iniciar sesión",

  // What /api/portal/verify-invite and /api/portal/setup answer with (and the page's own fallbacks)
  "This invite link no longer works.": "Este enlace de invitación ya no funciona.",
  "We couldn't check this invite. Check your connection and reload the page.":
    "No pudimos verificar esta invitación. Revisa tu conexión y vuelve a cargar la página.",
  "It may have been used already, replaced by a newer link, or cancelled.":
    "Puede que ya se haya usado, que se haya reemplazado por un enlace más nuevo o que se haya cancelado.",
  "Invite links work for 7 days from when they're sent.":
    "Los enlaces de invitación funcionan durante 7 días desde que se envían.",
  "Invite token is required": "Falta el enlace de invitación",
  "Failed to verify invite": "No se pudo verificar la invitación",
  "This invite link has already been used, was replaced or was cancelled. Ask your team for a new link.":
    "Este enlace de invitación ya se usó, se reemplazó o se canceló. Pídele un enlace nuevo a tu equipo.",
  "This invite link has expired. Ask your team for a new link.":
    "Este enlace de invitación expiró. Pídele un enlace nuevo a tu equipo.",
  "Invalid or expired invite link": "El enlace de invitación no es válido o expiró",
  "Password must contain at least one uppercase letter": "La contraseña debe tener al menos una letra mayúscula",
  "Password must contain at least one lowercase letter": "La contraseña debe tener al menos una letra minúscula",
  "Password must contain at least one number": "La contraseña debe tener al menos un número",
  "Failed to set up account": "No se pudo configurar tu cuenta",

  // Set up your phone (src/components/portal/phone-setup.tsx). The bold words
  // are the phone's own menu items: Safari on an iPhone and Chrome on Android
  // in Spanish ("Compartir", "Agregar a inicio"; "Agregar a la pantalla principal", "Instalar app")
  "Set up your phone": "Configura tu teléfono",
  Later: "Más tarde",
  "Two quick steps so the portal works like an app.": "Dos pasos rápidos para que el portal funcione como una app.",
  "Add CCM to your home screen": "Agrega CCM a tu pantalla de inicio",
  "Done. You're using it from your home screen.": "Listo. Lo estás usando desde tu pantalla de inicio.",
  "Done. Open CCM from your home screen.": "Listo. Abre CCM desde tu pantalla de inicio.",
  "Add to home screen": "Agregar a la pantalla de inicio",
  "This ticks itself off the first time you open CCM from your home screen.":
    "Se marca sola la primera vez que abras CCM desde tu pantalla de inicio.",
  "Turn on notifications": "Activar notificaciones",
  "Done. You'll get a notification when there's something new.":
    "Listo. Recibirás una notificación cuando haya algo nuevo.",
  "They're on for another device already; turn them on here too.":
    "Ya están activadas en otro dispositivo; actívalas aquí también.",
  ": done": ": listo",
  ": to do": ": por hacer",
  "Tap {share} at the bottom of Safari, then {add}.": "Toca {share} en la parte de abajo de Safari y luego {add}.",
  Share: "Compartir",
  "Add to Home Screen": "Agregar a inicio",
  "Open your browser’s menu (⋮), then {add} or {install}.": "Abre el menú de tu navegador (⋮) y luego toca {add} o {install}.",
  "Add to Home screen": "Agregar a la pantalla principal",
  "Install app": "Instalar app",
  "Open the portal on your phone to add it to your home screen.":
    "Abre el portal en tu teléfono para agregarlo a tu pantalla de inicio.",
  "On an iPhone, notifications work once CCM is on your home screen. Open it from there, then turn them on.":
    "En un iPhone, las notificaciones funcionan cuando CCM está en tu pantalla de inicio. Ábrelo desde ahí y luego actívalas.",
  "Notifications are blocked for CCM. Turn them on in your phone's settings for CCM (or this browser), then come back.":
    "Las notificaciones de CCM están bloqueadas. Actívalas en la configuración de tu teléfono para CCM (o para este navegador) y luego vuelve.",
  "This browser can't show notifications. Try the portal on your phone.":
    "Este navegador no puede mostrar notificaciones. Prueba el portal en tu teléfono.",
  "Get a nudge on your phone when there's a new request, a reminder or feedback. Nothing private shows on the lock screen.":
    "Recibe un aviso en tu teléfono cuando haya una solicitud nueva, un recordatorio o comentarios. No se muestra nada privado en la pantalla bloqueada.",
  "Added. Open CCM from your home screen next time.": "Listo. La próxima vez, abre CCM desde tu pantalla de inicio.",
  "Notifications aren't set up on the portal yet. Ask your team.":
    "Las notificaciones aún no están configuradas en el portal. Pregúntale a tu equipo.",
  "Notifications didn't turn on": "No se activaron las notificaciones",
  "Notifications didn't turn on. Try again.": "No se activaron las notificaciones. Inténtalo de nuevo.",
  "Notifications are on. We just sent you one to check.":
    "Las notificaciones están activadas. Te acabamos de enviar una de prueba.",

  // Notifications in Settings (src/components/notifications/device-notifications.tsx)
  "Checking this phone…": "Revisando este teléfono…",
  "This browser can't show notifications. Open CCM on your phone to turn them on.":
    "Este navegador no puede mostrar notificaciones. Abre CCM en tu teléfono para activarlas.",
  "On an iPhone, notifications work in CCM added to your home screen: tap Share, then Add to Home Screen, open it from there, and turn them on here.":
    "En un iPhone, las notificaciones funcionan en CCM agregado a tu pantalla de inicio: toca Compartir y luego Agregar a inicio, ábrelo desde ahí y actívalas aquí.",
  "Notifications are blocked for CCM. Allow them in your phone's settings for CCM (or this browser), then come back.":
    "Las notificaciones de CCM están bloqueadas. Permítelas en la configuración de tu teléfono para CCM (o para este navegador) y luego vuelve.",
  "Off. Turn them on to get a nudge when there's a new request, a reminder or feedback. Nothing private shows on the lock screen.":
    "Desactivadas. Actívalas para recibir un aviso cuando haya una solicitud nueva, un recordatorio o comentarios. No se muestra nada privado en la pantalla bloqueada.",
  "On for this phone. You'll get a nudge when there's a new request, a reminder or feedback.":
    "Activadas en este teléfono. Recibirás un aviso cuando haya una solicitud nueva, un recordatorio o comentarios.",
  "Send a test": "Enviar una prueba",
  "Notifications aren't set up on the portal yet.": "Las notificaciones aún no están configuradas en el portal.",
  "Notifications are on. We just sent one to check.": "Las notificaciones están activadas. Acabamos de enviar una de prueba.",
  "Notifications are on for this device.": "Las notificaciones están activadas en este dispositivo.",
  "Sent. It should arrive in a moment.": "Enviada. Debería llegar en un momento.",
  "It didn't send. Turn notifications off and on again.": "No se envió. Desactiva las notificaciones y vuelve a activarlas.",
  "It didn't send. Try again.": "No se envió. Inténtalo de nuevo.",
  "Notifications are off on this phone.": "Las notificaciones están desactivadas en este teléfono.",
  "Something was missing.": "Faltaba algo.",

  // Two-step sign-in (src/components/portal/creator-two-step.tsx)
  "That didn't work. Try again.": "Eso no funcionó. Inténtalo de nuevo.",
  "Key copied": "Clave copiada",
  "Backup codes copied": "Códigos de respaldo copiados",
  "Couldn't copy. Select it and copy it instead.": "No se pudo copiar. Selecciónalo y cópialo tú.",
  "Checking…": "Revisando…",
  "Off. Turn it on and signing in with your password also needs a code from an authenticator app on your phone, so nobody gets in with just your password.":
    "Desactivada. Si la activas, para iniciar sesión con tu contraseña también necesitarás un código de una app de autenticación en tu teléfono, así nadie podrá entrar solo con tu contraseña.",
  "Turn on two-step sign-in": "Activar la verificación en dos pasos",
  "Add CCM to an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, or the Passwords app on an iPhone).":
    "Agrega CCM a una app de autenticación (Google Authenticator, Microsoft Authenticator, 1Password o la app Contraseñas en un iPhone).",
  "Add to my authenticator app": "Agregar a mi app de autenticación",
  "Copy the key": "Copiar la clave",
  "QR code to scan with an authenticator app": "Código QR para escanear con una app de autenticación",
  "On a computer? Scan this with the app on your phone.": "¿Estás en una computadora? Escanea esto con la app de tu teléfono.",
  "Type the 6-digit code the app shows for CCM.": "Escribe el código de 6 dígitos que muestra la app para CCM.",
  "Code from the app": "Código de la app",
  "Turn on": "Activar",
  "Not now": "Ahora no",
  "Two-step sign-in is on. Keep these backup codes somewhere safe.":
    "La verificación en dos pasos está activada. Guarda estos códigos de respaldo en un lugar seguro.",
  "If you lose your phone, each one signs you in once instead of a code from the app. You won’t see them again.":
    "Si pierdes tu teléfono, cada uno te deja iniciar sesión una vez en lugar de un código de la app. No volverás a verlos.",
  "Backup codes": "Códigos de respaldo",
  "Copy the codes": "Copiar los códigos",
  "I’ve saved them": "Ya los guardé",
  "To turn it off, type a code from your authenticator app (or a backup code).":
    "Para desactivarla, escribe un código de tu app de autenticación (o un código de respaldo).",
  "To get new backup codes, type a code from your authenticator app. The old backup codes stop working.":
    "Para obtener códigos de respaldo nuevos, escribe un código de tu app de autenticación. Los códigos de respaldo anteriores dejarán de funcionar.",
  Code: "Código",
  "Turn off": "Desactivar",
  "Get new codes": "Obtener códigos nuevos",
  "Two-step sign-in is off.": "La verificación en dos pasos está desactivada.",
  "On. Signing in with your password also needs a code from your authenticator app.":
    "Activada. Para iniciar sesión con tu contraseña también necesitas un código de tu app de autenticación.",
  "1 backup code left.": "Te queda 1 código de respaldo.",
  "{n} backup codes left.": "Te quedan {n} códigos de respaldo.",
  "No backup codes left: get new ones.": "No te quedan códigos de respaldo: obtén nuevos.",
  "New backup codes": "Códigos de respaldo nuevos",

  // What /api/portal/two-factor and /api/portal/phone answer with
  "Too many tries. Wait a few minutes and try again.": "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  "Something was missing. Try again.": "Faltaba algo. Inténtalo de nuevo.",
  "Not found": "No se encontró",
  "Two-step sign-in is already on.": "La verificación en dos pasos ya está activada.",
  "That code didn't match. Type the 6 digits your app shows now.":
    "Ese código no coincide. Escribe los 6 dígitos que muestra tu app ahora.",
  "That code didn't work. Use the 6 digits from your app, or a backup code.":
    "Ese código no funcionó. Usa los 6 dígitos de tu app o un código de respaldo.",
};

export default es;
