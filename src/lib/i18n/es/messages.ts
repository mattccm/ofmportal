/**
 * Spanish: the fixed parts of emails, texts and notifications to creators
 * (the wording staff edit is in src/lib/message-copy.ts). English sentence →
 * Spanish (see src/lib/i18n/index.ts).
 */
const es: Record<string, string> = {
  // Email layout (src/lib/email-layout.ts)
  Overdue: "Atrasado",
  "Waiting for review": "En espera de revisión",
  "Button not working? Paste this link into your browser:": "¿El botón no funciona? Pega este enlace en tu navegador:",
  "Sent by {brand}": "Enviado por {brand}",
  "Need a hand? Email {email}.": "¿Necesitas ayuda? Escribe a {email}.",
  "You're getting this because you work with {agency}.": "Recibes esto porque trabajas con {agency}.",

  // Creator emails (src/lib/creator-emails.ts)
  "For your security, this link works once and expires in 7 days.": "Por tu seguridad, este enlace funciona una sola vez y vence en 7 días.",
  "Weren't expecting this? You can ignore this email.": "¿No esperabas este correo? Puedes ignorarlo.",
  "First due {day}": "La primera vence el {day}",
  "Due today": "Vence hoy",
  "A note from the team": "Una nota del equipo",
  "What to change": "Qué cambiar",

  // Reminder words (src/lib/reminder-copy.ts): fill {{due}}
  "1 day overdue": "lleva 1 día de atraso",
  "{n} days overdue": "lleva {n} días de atraso",
  "due today": "vence hoy",
  "due in 1 day": "vence en 1 día",
  "due in {n} days": "vence en {n} días",

  // Fill-ins looked up for the wording (src/lib/message-copy-server.ts)
  "the team": "el equipo",
  Low: "Baja",
  Normal: "Normal",
  High: "Alta",
  Urgent: "Urgente",

  // Password reset (src/lib/email.ts)
  "Reset your {brand} portal password": "Restablece la contraseña de tu portal de {brand}",
  "Reset your password": "Restablece tu contraseña",
  "Hi {name}, we got a request to reset the password for your portal account. Choose a new one here:":
    "Hola {name}, recibimos una solicitud para restablecer la contraseña de tu cuenta del portal. Elige una nueva aquí:",
  "Hi {name}, we got a request to reset the password for your portal account.":
    "Hola {name}, recibimos una solicitud para restablecer la contraseña de tu cuenta del portal.",
  "Reset password": "Restablecer contraseña",
  "Reset your password here: {link}": "Restablece tu contraseña aquí: {link}",
  "This link expires in 24 hours.": "Este enlace vence en 24 horas.",
  "Didn't ask for this? You can ignore this email; your password stays the same.":
    "¿No lo pediste? Puedes ignorar este correo; tu contraseña sigue igual.",

  // Several reminders in one email (src/lib/email.ts)
  "{n} due today": "{n} vencen hoy",
  "{n} coming up": "{n} por vencer",
  "Reminder: {n} content requests waiting ({summary})": "Recordatorio: {n} solicitudes de contenido pendientes ({summary})",
  "Due in 1 day": "Vence en 1 día",
  "Due in {n} days": "Vence en {n} días",
  "Hi {name}, here's what's waiting for you:": "Hola {name}, esto es lo que tienes pendiente:",
  "See all requests": "Ver todas las solicitudes",
  "{n} to wrap up": "{n} por terminar",

  // Several requests in one new-request email: "2 requests: Feed photos, Stories"
  "{n} requests: ": "{n} solicitudes: ",

  // Phone notifications (src/lib/push.ts)
  "You have a new content request.": "Tienes una nueva solicitud de contenido.",
  "Changes have been requested on your content.": "Te pedimos cambios en tu contenido.",
  "Your content has been approved. Thank you!": "Tu contenido fue aprobado. ¡Gracias!",
  "A reminder about your content.": "Un recordatorio sobre tu contenido.",
  "Your upload paused. Open CCM to finish it.": "Tu subida se pausó. Abre CCM para terminarla.",
  "You have content {due}.": "Tienes contenido que {due}.",

  // Texts (src/lib/sms.ts)
  "Hi {name}, you have {n} content requests pending. View all: {link}": "Hola {name}, tienes {n} solicitudes de contenido pendientes. Velas todas en: {link}",
};

export default es;
