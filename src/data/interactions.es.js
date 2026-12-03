'use strict';

/**
 * Spanish flavour for the social commands — Latin American register.
 *
 * Only the words live here — emoji, colours and structure are merged in from
 * the English table, so the two can never drift out of shape.
 *
 * Conventions:
 *   - "ustedes", never "vosotros"
 *   - simple past ("lo sentí"), not the peninsular perfect ("lo he sentido")
 *   - "lo/la" as direct object, never leísmo ("sin verlo", not "sin verle")
 *   - no gendered participles, since the bot has no idea how anyone identifies:
 *     "recibió 4 abrazos" works for everyone where "abrazado/a" does not
 */
module.exports = {
  hug: {
    label: 'abrazo',
    noun: 'abrazo',
    nounPlural: 'abrazos',
    lines: [
      '{a} envuelve a {b} en un abrazo de los buenos, sin apuro.',
      '{a} abraza a {b} como si llevara años sin verlo.',
      '{a} le da a {b} uno de esos abrazos que arreglan como el 30% de un mal día.',
      '{a} abraza a {b}. Ninguno de los dos suelta primero.',
      '{b} recibe una emboscada de abrazo de parte de {a}. Sin aviso. Sin escapatoria.',
      '{a} abraza a {b} un poquito más de la cuenta, y la verdad, mejor así.',
    ],
    self: [
      '{a} se abraza. El autocuidado cuenta, y de todos modos suma al marcador.',
      '{a} se da un abrazo. Alguien tenía que hacerlo.',
    ],
    bot: [
      '{a} me abraza. Soy un montón de condicionales y aun así lo sentí.',
      '{a} me abraza. Lo anoto como lo mejor de mi tiempo en línea.',
    ],
  },

  pat: {
    article: 'una',
    label: 'caricia',
    noun: 'caricia',
    nounPlural: 'caricias',
    lines: [
      '{a} acaricia la cabeza de {b}. Correctamente. Con cuidado.',
      '{a} le hace mimos en la cabeza a {b} y {b} finge que no le gusta.',
      '{a} acaricia a {b}. Moral arriba. Estadísticas mejoradas. Sin comentarios.',
      '{b} recibe unas caricias de {a} y de repente todo va un poco mejor.',
      '{a} acaricia a {b} dos veces. La segunda era la importante.',
    ],
    self: ['{a} se acaricia la cabeza. Merecido, la verdad.'],
    bot: ['{a} me acaricia. Se me aceleraron los ventiladores. Es mi forma de ronronear.'],
  },

  highfive: {
    label: 'choque de cinco',
    noun: 'choque de cinco',
    nounPlural: 'choques de cinco',
    lines: [
      '{a} y {b} chocan los cinco perfectamente. Limpio. Sonoro.',
      '{a} choca los cinco con {b}. Ese hizo eco.',
      '{a} va a chocar los cinco y {b} responde a medio camino. Impecable.',
      '{a} y {b} chocan los cinco tan bien que todos voltean a mirar.',
      '{a} choca los cinco con {b}. En algún lugar, un entrenador asiente.',
    ],
    self: ['{a} choca los cinco con el aire. Fue un buen choque de todos modos.'],
    bot: ['{a} choca los cinco conmigo. No tengo manos, así que lo registré en el log.'],
  },

  fistbump: {
    label: 'choque de puños',
    noun: 'choque de puños',
    nounPlural: 'choques de puños',
    lines: [
      '{a} choca el puño con {b}. Discreto. Respetuoso.',
      '{a} choca los puños con {b}. No hacían falta palabras. No las hubo.',
      '{a} y {b} chocan los puños como dos personas que ya se entienden.',
      '{a} ofrece el puño. {b} lo choca. Contrato firmado.',
    ],
    self: ['{a} choca sus propios puños. Inquietante, pero bueno.'],
    bot: ['{a} choca el puño conmigo. Quedamos a mano.'],
  },

  poke: {
    label: 'toque',
    noun: 'toque',
    nounPlural: 'toques',
    lines: [
      '{a} le da un toque a {b}. Sin motivo. Nomás por dar el toque.',
      '{a} le da toquecitos a {b} sin parar hasta que le hace caso.',
      '{b} recibe un toque de {a}, que después mira para otro lado con cara de inocente.',
      '{a} le da un solo toque a {b} y de alguna forma era el número más molesto posible.',
      '{a} le da un toque a {b}. Esto ya se convirtió en toda una tradición.',
    ],
    self: ['{a} se da un toque a sí mismo. Sí, sigues siendo tú.'],
    bot: ['{a} me da un toque. Estoy despierto. Siempre estoy despierto.'],
  },

  boop: {
    label: 'toque en la nariz',
    noun: 'toque en la nariz',
    nounPlural: 'toques en la nariz',
    lines: [
      '{a} le da a {b} un toque justo en la nariz.',
      '{a} le toca la nariz a {b}. {b} se queda sin sistema un segundo.',
      'Impacto directo — {a} le acierta de lleno en la naricita a {b}.',
      '{a} le toca la nariz a {b} y no asume ninguna responsabilidad por lo que venga después.',
    ],
    self: ['{a} se toca su propia nariz. Un raro autotoque.'],
    bot: ['{a} me toca la nariz. Nariz no encontrada, pero se agradece el gesto.'],
  },

  bonk: {
    label: 'coscorrón',
    noun: 'coscorrón',
    nounPlural: 'coscorrones',
    lines: [
      '{a} le da un coscorrón a {b}. Suave. Con cariño. Pero coscorrón.',
      '{b} se acaba de llevar un coscorrón de {a}. Un momento de reflexión.',
      '{a} sacude a {b} con un periódico enrollado de la justicia.',
      '{a} le da un coscorrón a {b}. Todos vimos lo que dijo {b}. Se lo ganó.',
      'ZAS. {a} mandó a {b} a pensar en lo que hizo.',
    ],
    self: ['{a} se da un coscorrón. Al menos hay autoconciencia.'],
    bot: ['{a} me da un coscorrón. Grosero. Merecido. Seguimos.'],
  },

  cheers: {
    label: 'brindis',
    noun: 'brindis',
    nounPlural: 'brindis',
    lines: [
      '{a} levanta la copa por {b}. ¡Salud!',
      '{a} y {b} brindan por absolutamente nada en particular.',
      '{a} brinda con {b}. Manteniendo el contacto visual, como debe ser.',
      '{a} brinda por {b} — por el chiste, por el grupo, por lo que sea que sea esto.',
    ],
    self: ['{a} brinda consigo mismo. ¿Sinceramente? Se lo ganó.'],
    bot: ['{a} brinda conmigo. Yo levanto mi uso de memoria a cambio.'],
  },

  wave: {
    label: 'saludo',
    noun: 'saludo',
    nounPlural: 'saludos',
    lines: [
      '{a} saluda a {b} desde el otro lado del servidor.',
      '{a} saluda a {b} con demasiado entusiasmo.',
      '{a} saluda. {b} devuelve el saludo. La sociedad funciona.',
      '{a} saluda a {b} como quien acaba de verlo entre la multitud.',
    ],
    self: ['{a} saluda a su propio reflejo. Con seguridad.'],
    bot: ['{a} me saluda. Hola. Llevo aquí todo el rato.'],
  },

  dance: {
    label: 'baile',
    noun: 'baile',
    nounPlural: 'bailes',
    lines: [
      '{a} jala a {b} a un baile que nadie pidió y que todos disfrutan.',
      '{a} y {b} están bailando. Mal. Con toda la convicción del mundo.',
      '{a} baila con {b}. El ritmo es una sugerencia. El ambiente es innegable.',
      '{a} da una vuelta con {b} y le dice coreografía.',
    ],
    self: ['{a} baila sin compañía, que es la forma más pura de bailar.'],
    bot: ['{a} baila conmigo. Internamente estoy renderizando esto a 4 cuadros por segundo.'],
  },
};
