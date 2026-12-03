/**
 * Spanish for the shared helpers every creator screen uses: time left, due
 * days, field summaries, a request's next step and status words, and the
 * language picker. English sentence → Spanish (see src/lib/i18n/index.ts).
 */
const es: Record<string, string> = {
  // Time left (src/components/title-wall/time.ts)
  "{n} days": "{n} días",
  "{d} d {h} h": "{d} d {h} h",
  "{h} h": "{h} h",
  "under 1 h": "menos de 1 h",
  "{span} left": "quedan {span}",
  "{span} late": "{span} de retraso",
  left: "restantes",
  late: "de retraso",
  "Due {day}": "Vence el {day}",
  "No due date": "Sin fecha límite",
  "No specific due date": "Sin fecha límite",

  // Field summaries (src/components/title-wall/types.ts)
  "1 field approved": "1 campo aprobado",
  "{n} fields approved": "{n} campos aprobados",
  "{a} of {n} approved": "{a} de {n} aprobados",
  "{n} not sent yet": "{n} sin enviar",
  "{n} waiting for review": "{n} en espera de revisión",
  "{n} needs changes": "{n} necesita cambios",
  "{n} need changes": "{n} necesitan cambios",
  "{n} overdue": "{n} con atraso",
  "{n} to do": "{n} por hacer",

  // A request's next step (src/components/portal/creator-words.ts)
  "No fields listed": "No hay campos",
  "Sent {day}": "Enviado el {day}",
  "Next: a new take of {field}.": "Siguiente: una nueva toma de {field}.",
  "Next: a new take of {field}, and {n} more.": "Siguiente: una nueva toma de {field} y {n} más.",
  "Upload a new take": "Subir una nueva toma",
  "Next: {field}, the last thing to do.": "Siguiente: {field}, lo último que falta.",
  "Next: {field}, then 1 more field.": "Siguiente: {field} y luego 1 campo más.",
  "Next: {field}, then {n} more fields.": "Siguiente: {field} y luego {n} campos más.",
  "Write {field}": "Escribir {field}",
  "Upload {field}": "Subir {field}",
  "Everything is in. Submit it when you're happy with it.": "Ya está todo. Envíalo cuando te guste cómo quedó.",
  Submit: "Enviar",

  // Status words
  "To do": "Por hacer",
  "In progress": "En curso",
  "Needs changes": "Necesita cambios",
  "In review": "En revisión",
  Approved: "Aprobado",

  // The creator layout
  "Loading your portal": "Cargando tu portal",

  // The language picker (src/components/i18n/language-picker.tsx)
  Language: "Idioma",
  "Your portal, emails and texts will be in this language.": "Tu portal, correos y mensajes de texto estarán en este idioma.",
  "Language saved": "Idioma guardado",
  "Couldn't save your language. Try again.": "No se pudo guardar tu idioma. Inténtalo de nuevo.",
};

export default es;
