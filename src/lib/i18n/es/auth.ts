/** Spanish: Sign in, forgot and reset password, the two-step code page, error and not-found pages. English sentence → Spanish (see src/lib/i18n/index.ts). */
const es: Record<string, string> = {
  // The sign-in frame (src/app/(auth)/layout.tsx, auth-language.tsx) and its tab title
  "Requests, uploads and review for {brand} and its creators, in one place.":
    "Solicitudes, subidas y revisión para {brand} y sus creadores, en un solo lugar.",
  "Sign in": "Iniciar sesión",

  // Sign in (src/app/(auth)/login/page.tsx)
  "Signing you in...": "Iniciando sesión...",
  "Redirecting...": "Redirigiendo...",
  "Using your saved credentials": "Con tus datos guardados",
  "Please wait...": "Espera un momento...",
  "Welcome back": "Hola de nuevo",
  "Sign in to access your portal": "Inicia sesión para entrar a tu portal",
  "Email address": "Correo electrónico",
  Password: "Contraseña",
  "Forgot password?": "¿Olvidaste tu contraseña?",
  "Enter your password": "Escribe tu contraseña",
  "Stay signed in": "Mantener la sesión iniciada",
  "Recommended for app": "Recomendado para la app",
  "Two-Factor Authentication": "Verificación en dos pasos",
  "Enter the 6-digit code from your authenticator app, or a backup code":
    "Escribe el código de 6 dígitos de tu app de autenticación o un código de respaldo",
  "Verify & Sign In": "Verificar e iniciar sesión",
  "Sign In": "Iniciar sesión",
  "Need access? Contact your administrator.": "¿Necesitas acceso? Contacta a tu administrador.",
  "Couldn't sign you in. Check your details and try again.":
    "No pudimos iniciar tu sesión. Revisa tus datos e inténtalo de nuevo.",

  // Sign-in errors from the server (api/portal/login, the staff sign-in in lib/auth.ts)
  "Invalid email or password": "Correo o contraseña incorrectos",
  "Too many login attempts. Please try again later.":
    "Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde.",
  "Too many login attempts for this account. Please try again later.":
    "Demasiados intentos de inicio de sesión en esta cuenta. Inténtalo de nuevo más tarde.",
  "That code didn't work. Use the 6 digits your app shows now, or a backup code.":
    "Ese código no funcionó. Usa los 6 dígitos que muestra tu app ahora o un código de respaldo.",
  "Invalid 2FA code": "El código de verificación no es correcto",
  "Email and password required": "Escribe tu correo y tu contraseña",
  "Email required": "Escribe tu correo",
  "Invalid email address": "El correo no es válido",
  "Invalid request body": "No se pudo leer lo que enviaste. Inténtalo de nuevo.",
  "Failed to log in": "No se pudo iniciar sesión",

  // Forgot password (src/app/(auth)/forgot-password/page.tsx, api/portal/forgot-password)
  "Check your email": "Revisa tu correo",
  "If an account exists with {email}, you'll receive a password reset link shortly.":
    "Si hay una cuenta con {email}, pronto recibirás un enlace para restablecer tu contraseña.",
  "Back to sign in": "Volver a iniciar sesión",
  "Enter your email and we'll send you a reset link":
    "Escribe tu correo y te enviaremos un enlace para restablecer tu contraseña",
  "Send reset link": "Enviar enlace",
  "Couldn't send the reset link.": "No se pudo enviar el enlace.",
  "Couldn't send the reset link. Please try again.": "No se pudo enviar el enlace. Inténtalo de nuevo.",
  "Too many requests. Please try again later.": "Demasiados intentos. Inténtalo de nuevo más tarde.",
  "Email is required": "Escribe tu correo",
  "Failed to process request": "No se pudo completar. Inténtalo de nuevo.",

  // Reset password (src/app/(auth)/reset-password/page.tsx, api/portal/reset-password)
  "Validating reset link...": "Comprobando el enlace...",
  "Invalid reset link": "El enlace no es válido",
  "{reason}. Please request a new password reset.": "{reason}. Pide un nuevo enlace para restablecer tu contraseña.",
  "No reset token provided": "Al enlace le falta una parte",
  "Token is required": "Al enlace le falta una parte",
  "Reset link has expired": "El enlace ya venció",
  "Failed to validate reset link": "No se pudo comprobar el enlace",
  "Failed to validate token": "No se pudo comprobar el enlace",
  "Request new reset link": "Pedir un enlace nuevo",
  "Password reset!": "¡Contraseña restablecida!",
  "Your password has been reset. Taking you to sign in...":
    "Tu contraseña se restableció. Te llevamos a iniciar sesión...",
  "Sign in now": "Iniciar sesión ahora",
  "Reset your password": "Restablece tu contraseña",
  "Hi {name}, enter your new password below": "Hola, {name}. Escribe tu nueva contraseña abajo",
  "Enter your new password below": "Escribe tu nueva contraseña abajo",
  "New password": "Nueva contraseña",
  "Enter new password": "Escribe la nueva contraseña",
  "Hide password": "Ocultar contraseña",
  "Show password": "Mostrar contraseña",
  "Must be at least 8 characters": "Debe tener al menos 8 caracteres",
  "Confirm password": "Confirmar contraseña",
  "Confirm new password": "Confirma la nueva contraseña",
  "Reset password": "Restablecer contraseña",
  "Loading...": "Cargando...",
  "Passwords do not match": "Las contraseñas no coinciden",
  "Password must be at least 8 characters": "La contraseña debe tener al menos 8 caracteres",
  "Failed to reset password": "No se pudo restablecer la contraseña",
  "Couldn't reset your password. Please try again.": "No se pudo restablecer tu contraseña. Inténtalo de nuevo.",
  "Token and password are required": "Falta el enlace o la contraseña",
  "Invalid or expired reset link": "El enlace no es válido o ya venció",
  "Reset link has expired. Please request a new one.": "El enlace ya venció. Pide uno nuevo.",

  // The old portal sign-in address (src/app/portal/login/page.tsx)
  "Opening sign-in…": "Abriendo el inicio de sesión…",

  // Error and not-found pages (src/components/errors/error-shell.tsx, app/error.tsx, app/not-found.tsx, app/portal/error.tsx)
  "Error ID: {id}": "ID del error: {id}",
  "Still stuck? Email {email}": "¿Sigues con problemas? Escribe a {email}",
  "Something went wrong": "Algo salió mal",
  "This page hit an unexpected error. Your data is safe, so try again or head back home.":
    "Esta página tuvo un error inesperado. Tus datos están a salvo: inténtalo de nuevo o vuelve al inicio.",
  "This page couldn't be loaded. Don't worry, your uploads are safe.":
    "No se pudo cargar esta página. No te preocupes, tus archivos están a salvo.",
  "Try again": "Inténtalo de nuevo",
  "Go to my dashboard": "Ir a mi panel",
  "Go to dashboard": "Ir al panel",
  "Page not found": "Página no encontrada",
  "The page you're looking for doesn't exist or has been moved.": "La página que buscas no existe o se movió.",
  "Creator portal": "Portal de creadores",
  "Staff dashboard": "Panel del equipo",
  "Go back": "Volver",

  // Offline (src/app/offline/page.tsx)
  "View Cached Requests": "Ver solicitudes guardadas",
  "Browse requests you have previously viewed": "Revisa las solicitudes que ya abriste",
  "Queue Uploads": "Subidas en espera",
  "Save files to upload when back online": "Guarda archivos para subirlos cuando vuelvas a tener conexión",
  "Draft Messages": "Borradores de mensajes",
  "Write messages and comments to send later": "Escribe mensajes y comentarios para enviarlos después",
  "Background Sync": "Sincronización en segundo plano",
  "Automatic sync when connection returns": "Se sincroniza sola cuando vuelve la conexión",
  Back: "Volver",
  "Offline Mode": "Modo sin conexión",
  Settings: "Ajustes",
  Home: "Inicio",
  "You are offline": "Estás sin conexión",
  "You are online": "Estás en línea",
  "Some features are limited. Your changes will sync when connected.":
    "Algunas funciones están limitadas. Tus cambios se sincronizarán cuando tengas conexión.",
  "1 item pending sync": "1 elemento pendiente de sincronizar",
  "{n} items pending sync": "{n} elementos pendientes de sincronizar",
  "All changes are synced": "Todos los cambios están sincronizados",
  "Last synced: {time}": "Última sincronización: {time}",
  "Checking...": "Comprobando...",
  "Retry Connection": "Reintentar conexión",
  "Syncing...": "Sincronizando...",
  "Sync Now": "Sincronizar ahora",
  "Offline Settings": "Ajustes sin conexión",
  "Configure how offline mode works for you": "Elige cómo funciona el modo sin conexión",
  "Auto Sync": "Sincronización automática",
  "Automatically sync when connection returns": "Sincroniza automáticamente cuando vuelve la conexión",
  "Sync Notifications": "Avisos de sincronización",
  "Show notifications when sync completes": "Muestra un aviso cuando termina la sincronización",
  "Cache Size": "Almacenamiento",
  "{size} used": "{size} en uso",
  "Pruned {n}": "Eliminados: {n}",
  "Prune Expired": "Borrar vencidos",
  "Clear All": "Borrar todo",
  "Available Offline": "Disponible sin conexión",
  "Pending Items": "Pendientes",
  "Cached Requests": "Solicitudes guardadas",
  "How Offline Mode Works": "Cómo funciona el modo sin conexión",
  "Content you view while online is automatically cached for offline access.":
    "Lo que ves con conexión se guarda automáticamente para que puedas verlo sin conexión.",
  "Actions like uploads and messages are queued and will sync when you reconnect.":
    "Las subidas y los mensajes quedan en espera y se sincronizan cuando vuelves a conectarte.",
  "Cached content may be outdated. Always verify important information when online.":
    "Lo guardado puede estar desactualizado. Confirma siempre la información importante cuando tengas conexión.",
  "Install the app for the best offline experience with larger cache storage.":
    "Instala la app para usarla mejor sin conexión y con más espacio de almacenamiento.",

  // Creator verification guide (src/app/creatorverify/page.tsx)
  Copy: "Copiar",
  Copied: "Copiado",
  "Creator Verification": "Verificación de creadores",
  "Enter the access password Matt gave you to open your setup guide.":
    "Escribe la contraseña de acceso que te dio Matt para abrir tu guía de configuración.",
  "This keeps your setup details private.": "Así tus datos de configuración se mantienen privados.",
  "Access password": "Contraseña de acceso",
  "Checking…": "Revisando…",
  "Unlock guide": "Abrir la guía",
  "That password isn't right. Check with Matt.": "Esa contraseña no es correcta. Pregúntale a Matt.",
  "Connection problem. Try again.": "Hubo un problema de conexión. Inténtalo de nuevo.",
  Allow: "Permitir",
  ON: "ENCENDIDO",
  "Selfie Verification": "Verificación con selfie",
  "Set up the proxy, then do your selfie check. About 10 minutes.":
    "Configura el proxy y luego haz tu verificación con selfie. Toma unos 10 minutos.",
  "~10 minutes": "~10 minutos",
  "Just a quick selfie": "Solo una selfie rápida",
  "Good lighting": "Buena iluminación",
  "Keep the proxy ON the whole time": "Mantén el proxy ENCENDIDO todo el tiempo",
  "Install the proxy app": "Instala la app del proxy",
  "On the iPhone, open the {store} and install {app} (free). It lets the phone use a proxy.":
    "En el iPhone, abre la {store} e instala {app} (es gratis). Permite que el teléfono use un proxy.",
  Installed: "App instalada",
  "Add the proxy": "Agrega el proxy",
  "Open {app} and add a new proxy. Choose type {socks}, turn {auth}, and enter the details below. Tap Copy and paste each one.":
    "Abre {app} y agrega un proxy nuevo. Elige el tipo {socks}, {auth} y escribe los datos de abajo. Toca Copiar y pega cada uno.",
  "authentication on": "activa la autenticación",
  Type: "Tipo",
  Server: "Servidor",
  Port: "Puerto",
  Username: "Usuario",
  "Give it any name you like, then {save}.": "Ponle el nombre que quieras y luego toca {save}.",
  Save: "Guardar",
  "Proxy added": "Proxy agregado",
  "Turn it on": "Actívalo",
  "Select the proxy you just added and tap the {toggle} so it turns on.":
    "Selecciona el proxy que acabas de agregar y toca el {toggle} para activarlo.",
  "connect toggle": "interruptor de conexión",
  "The first time, iPhone asks to {add}. Tap {allow} and confirm with Face ID or your passcode.":
    "La primera vez, el iPhone te pide {add}. Toca {allow} y confirma con Face ID o tu código.",
  "Add VPN Configuration": "agregar configuraciones de VPN",
  "You’ll see a small {vpn} badge at the top of the screen. That means it’s on.":
    "Verás un pequeño ícono de {vpn} arriba en la pantalla. Eso significa que está activado.",
  "Connected (VPN badge showing)": "Conectado (se ve el ícono de VPN)",
  "Check it’s working": "Revisa que funcione",
  "Open {safari} and go to {site}. It should show this exact number:":
    "Abre {safari} y entra a {site}. Debe mostrar exactamente este número:",
  "You should see": "Deberías ver",
  "the IP Matt gave you": "la IP que te dio Matt",
  "If it shows a different number, the proxy isn’t on. Go back to step 3 and connect, then check again.":
    "Si muestra otro número, el proxy no está activado. Vuelve al paso 3, conéctalo y revisa de nuevo.",
  "Shows the right IP": "Muestra la IP correcta",
  "Get the verification link from Matt": "Pídele a Matt el enlace de verificación",
  "{ask} These links refresh within about {time}, so message him once the proxy is on and you’re ready.":
    "{ask} Estos enlaces se renuevan en unos {time}, así que escríbele cuando el proxy esté activado y tengas todo listo.",
  "Ask Matt for the verification link.": "Pídele a Matt el enlace de verificación.",
  "10 minutes": "10 minutos",
  "Make sure you’re {both} so he can send a fresh link and you can open it right away before it expires.":
    "Asegúrate de que {both} para que él te mande un enlace nuevo y puedas abrirlo enseguida, antes de que venza.",
  "both online at the same time": "los dos estén conectados al mismo tiempo",
  "Open the link he sends in {safari}, with the proxy still {on}.":
    "Abre el enlace que te mande en {safari}, con el proxy todavía {on}.",
  "Opened Matt's link in Safari": "Enlace de Matt abierto en Safari",
  "Allow the camera": "Permite el acceso a la cámara",
  "When Safari asks to use the {camera}, tap {allow}. The page needs it for your selfie.":
    "Cuando Safari pida usar la {camera}, toca {allow}. La página la necesita para tu selfie.",
  camera: "cámara",
  "Tapped Don’t Allow by accident? Go to {path}, then reopen the link.":
    "¿Tocaste No permitir por error? Ve a {path} y vuelve a abrir el enlace.",
  "Settings › Safari › Camera › Allow": "Configuración › Safari › Cámara › Permitir",
  "Camera allowed": "Cámara permitida",
  "Take the selfie": "Tómate la selfie",
  "It’s a quick {check} only. Center your face in the frame and follow the on-screen prompts (look straight at the camera, and move your head or blink if it asks).":
    "Es solo una {check} rápida. Centra tu cara en el recuadro y sigue las instrucciones en pantalla (mira directo a la cámara y mueve la cabeza o parpadea si te lo pide).",
  "selfie check": "verificación con selfie",
  "For the cleanest pass: bright, even light on your face; no hat, mask, or glasses glare; plain background; hold the phone steady at eye level.":
    "Para que pase sin problemas: luz clara y pareja en la cara; sin gorra, máscara ni reflejos en los lentes; fondo liso; sostén el teléfono firme a la altura de los ojos.",
  "Selfie submitted": "Selfie enviada",
  Finish: "Termina",
  "Wait for the page to say {submitted} or {complete}. Keep the proxy {on} until you see that.":
    "Espera a que la página diga {submitted} o {complete}. Mantén el proxy {on} hasta que lo veas.",
  submitted: "enviado",
  complete: "completado",
  "Once it’s confirmed, you can open {app} and {off}. Done.":
    "Cuando esté confirmado, puedes abrir {app} y {off}. Listo.",
  "toggle it off": "desactivarlo",
  "Confirmation received": "Confirmación recibida",
  "Something not working?": "¿Algo no funciona?",
  "The page won’t load or says verification failed": "La página no carga o dice que la verificación falló",
  "Check the proxy is on (VPN badge showing) and step 4 shows the right IP. Fully close Safari, reopen the link, and try again in a minute.":
    "Revisa que el proxy esté activado (se ve el ícono de VPN) y que el paso 4 muestre la IP correcta. Cierra Safari por completo, vuelve a abrir el enlace e inténtalo de nuevo en un minuto.",
  "Stay on one connection": "Usa una sola conexión",
  "Don’t switch between Wi-Fi and mobile data during the process. Pick one and keep it the whole time.":
    "No cambies entre Wi-Fi y datos móviles durante el proceso. Elige uno y mantenlo todo el tiempo.",
  "Camera is black or blocked": "La cámara se ve negra o está bloqueada",
  "Settings › Safari › Camera › Allow. Also close other apps that might be using the camera.":
    "Configuración › Safari › Cámara › Permitir. Cierra también otras apps que puedan estar usando la cámara.",
  "Keep this page and password private.": "No compartas esta página ni la contraseña.",
};

export default es;
