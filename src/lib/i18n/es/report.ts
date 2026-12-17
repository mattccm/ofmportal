/**
 * The pay report the team sends a creator (src/app/report/pay): their pay
 * for one payday, the late requests behind what came off it, and every
 * request that was due.
 */
const report: Readonly<Record<string, string>> = {
  "Pay report": "Informe de pago",
  "Payday {day}": "Pago del {day}",
  "For {from} to {to}": "Del {from} al {to}",
  "This period isn't over yet. These are the figures as of {day}.":
    "Este período todavía no termina. Estas son las cifras al {day}.",
  "Salary for this payday": "Sueldo de este pago",
  "Taken off for late requests": "Descuento por solicitudes atrasadas",
  "To be paid, so far": "A pagar, hasta ahora",
  "To be paid": "A pagar",
  "Late requests, week by week": "Solicitudes atrasadas, semana a semana",
  "No week ends in this period.": "Ninguna semana termina en este período.",
  "Week of {range}": "Semana {range}",
  "Nothing late": "Nada atrasado",
  "Held at the {percent} weekly limit.": "Se queda en el límite semanal de {percent}.",
  "Was due {day}": "Vencía el {day}",
  "Over the weekly limit": "Pasó el límite semanal",
  "Requests due in this period": "Solicitudes que vencían en este período",
  "{onTime} on time, {late} late, {open} not submitted yet": "{onTime} a tiempo, {late} con atraso, {open} sin entregar todavía",
  "No requests were due in this period.": "Ninguna solicitud vencía en este período.",
  Request: "Solicitud",
  Sent: "Enviada",
  Due: "Vencimiento",
  Result: "Resultado",
  "On time": "A tiempo",
  "1 day late": "1 día de atraso",
  "{n} days late": "{n} días de atraso",
  "Not submitted yet": "Sin entregar todavía",
  "Not submitted, 1 day late so far": "Sin entregar, 1 día de atraso hasta ahora",
  "Not submitted, {n} days late so far": "Sin entregar, {n} días de atraso hasta ahora",
  "Short notice, so it doesn't count": "Se envió con poco aviso, así que no cuenta",
  "How late requests are counted": "Cómo se cuentan las solicitudes atrasadas",
  "A week's percent is taken from a week's pay, on the first payday after the week ends.":
    "El porcentaje de cada semana se calcula sobre el pago de una semana y se descuenta el primer día de pago después de que termina esa semana.",
  "Made on {day}. Days are in your time zone ({zone}).": "Hecho el {day}. Los días están en tu zona horaria ({zone}).",
};

export default report;
