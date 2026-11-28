// ================================================================
// LifeOS — configuração do Google Agenda
// Passo a passo para obter o ID do cliente: GOOGLE-AGENDA.md
// ================================================================
window.LIFEOS_GCAL = {
  // Cole aqui o "ID do cliente" OAuth (termina em .apps.googleusercontent.com)
  clientId: '340412767817-ng36p5eru21n4aauu9ddu1ddt8ng4srs.apps.googleusercontent.com',

  // Agenda usada. 'primary' = a agenda principal da sua conta Google.
  calendarId: 'primary',

  // Duração do evento criado para cada tarefa, em minutos.
  eventMinutes: 30,

  // De quanto em quanto tempo sincronizar com a página aberta, em minutos.
  syncEveryMinutes: 5,

  // Quantos dias pra frente sincronizar, além de hoje (0 = só hoje).
  daysAhead: 7,
};
