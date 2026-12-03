'use strict';

/**
 * Spanish strings — Latin American register. Anything missing here falls back
 * to English automatically, so a partial translation is safe to ship.
 *
 * Conventions:
 *   - "tú" for one person, "ustedes" for a group — never "vosotros"
 *   - simple past ("olvidé"), not the peninsular perfect ("he olvidado")
 *   - neutral vocabulary that reads naturally across the region
 */
module.exports = {
  errors: {
    guildOnly: 'Ese comando solo funciona dentro de un servidor.',
    moduleOffline: '{module} está desactivado en este servidor. Un admin puede activarlo con /setup.',
    ownerOnly: 'Ese comando está reservado para el dueño del bot.',
    userPermissions: 'Necesitas estos permisos: **{perms}**.',
    botPermissions: 'Necesito estos permisos: **{perms}**.',
    cooldown: 'Más despacio — inténtalo de nuevo en **{seconds}s**.',
    unexpectedTitle: 'Error inesperado',
    unexpected: 'Algo salió mal con ese comando. Los detalles están en la consola del bot.',
    slashOnly: 'Para ese usa `/{command}`.',
  },

  help: {
    tagline: 'Música, travesuras y memoria de todo lo que dijiste.',
    startHere: 'Empieza acá',
    startBlurb: 'Pon algo con {play}, échate una partida en {dungeon}, mira cómo vas con {rank} — o simplemente **menciónname** y te respondo.',
    rightNow: 'Ahora mismo',
    nowPlaying: 'Sonando **{track}**',
    inDungeon: 'Vas en el piso **{floor}** de una partida',
    isAfk: 'Estás marcado como AFK',
    listening: 'Escuchando en {channel}',
    yourLine: 'nivel **{level}** · **{coins}** monedas · **{given}** dados, **{received}** recibidos',
    newHere: 'Todavía no empiezas — {daily} son monedas gratis y {rank} lleva la cuenta del resto.',
    more: '+{count} más',
    details: '{prefix}help <comando> para ver detalles',
    browse: 'Ir a una categoría',
    quiet: 'Todo tranquilo por acá.',
  },

  categories: {
    music: 'Música',
    musicBlurb: 'Reproduce desde YouTube, Spotify y SoundCloud.',
    moderation: 'Moderación',
    moderationBlurb: 'Mantén el servidor en orden.',
    utility: 'Utilidades',
    utilityBlurb: 'Herramientas del día a día.',
    fun: 'Diversión',
    funBlurb: 'Dados, monedas y tonterías.',
    levels: 'Niveles y monedas',
    levelsBlurb: 'XP del chat, rangos y la economía de monedas.',
    social: 'Social',
    socialBlurb: 'Abrazos, chocar los cinco y tonterías entre amigos.',
    config: 'Configuración',
    configBlurb: 'Mensajes de bienvenida, roles y registros.',
  },

  language: {
    name: 'idioma',
    description: 'Cambia el idioma que habla este servidor',
    optionName: 'idioma',
    optionDescription: 'Qué idioma usar',
    current: 'Este servidor está en **{language}**.',
    changed: 'Este servidor ahora habla **{language}**.',
    unchanged: 'Ya estaba en **{language}**.',
    note: 'Las descripciones de los comandos siguen el idioma de Discord de cada persona automáticamente.',
  },

  social: {
    give: 'Dale {article} {label} a alguien {emoji}',
    target: 'A quién',
    tally: '{name} lleva {count} {noun}.',
    tallyPair: 'Ya van {pair} veces — {name} lleva {count} {noun} en total.',
  },

  markov: {
    name: 'imitar',
    description: 'Combina cosas que el servidor ya dijo',
    notEnough: 'Todavía no escuché lo suficiente por acá. Sigan hablando y menciónenme de nuevo.',
    notEnoughFrom: 'Todavía no tengo suficiente de {name} — llevo {have} de los {need} mensajes que necesito.',
    overheard: 'Escuchado en {server}',
    soundsLike: 'Suena a {name}',
    forgot: 'Olvidé **{count}** líneas.',
    forgotNothing: 'No había nada suyo que olvidar.',
    corpusStats: 'Tengo **{lines}** líneas y **{words}** palabras para trabajar, de una memoria de {capacity} líneas.',
    privacy: 'Solo recuerdo la conversación normal — nunca comandos, enlaces ni menciones.',
  },

  tts: {
    name: 'tts',
    description: 'Leo en voz alta lo que escribas en tu canal de voz',
    optionText: 'texto',
    optionTextDescription: '¿Qué quieres que diga?',
    speaking: 'Hablando en {channel}.',
    tooLong: 'Que no pase de {max} caracteres — eso es mucho para leer.',
    empty: 'Dame algo que decir.',
    busy: 'Ya estoy hablando. Dame un momento.',
    failed: 'El servicio de voz no respondió. Inténtalo en un momento.',
    musicPaused: 'Pausé la música mientras hablaba y la retomé después.',
  },
};
